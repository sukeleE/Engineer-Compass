// 资源预约模块路由（挂载 /api/booking，整路由需登录）
// 与小组域 team_device/device_booking 设备预约完全独立，互不影响。
// 身份三层：建档者=主负责人（不可被移除），booking_project_manager 内为协同负责人（同等资源/组队/审批/设置管理权），超级管理员全权；任何登录用户可建档/浏览开放项目/下单。
// 审批为**资源级**开关：approve_mode=first_come 创建即确认（冲突即拒）；approval 走 pending→confirmed/rejected。
// 时间口径：start_time/end_time 为北京时间朴素串 'YYYY-MM-DD HH:MM'，定宽字符串直接半开区间字典序比较，
//   全链路禁止 toLocal 补 Z（否则再差 8 小时）。30 分钟一格，每日开放 07:00–22:00，可跨天连续占用（最长 7 天）。
import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { randomBytes } from 'node:crypto';
import { basename, extname } from 'node:path';
import db from '../db/database.js';
import {
  authRequired, optionalAuth, logAudit, realNameRequired, displayNameOf, isSuperAdmin, hasAdminPerm, clientIp,
} from './middleware.js';
import {
  BookingImportError, recognizeBookingXlsx, recognizeBookingCsv, buildBookingTemplate,
  BOOKING_IMPORT_LIMIT_BYTES, BOOKING_IMPORT_MAX,
} from '../lib/bookingImport.js';
import { aiParseMixedBooking, autoParseMixedBooking } from '../lib/bookingAiImport.js';
import { pushToUsers, templateKeyForNotice } from '../lib/wechatPush.js';
import { publishBookingProject, subscribeBookingProject } from '../lib/bookingEvents.js';

const r = Router();
r.use(authRequired);
// 实名硬门禁：未实名整个预约模块不可用（管理员也不豁免）。
// 唯一例外 POST /projects/:id/conflicts：弹窗内 400ms 防抖的实时冲突校验，只回时间冲突不泄密，
// 避免任何边界场景下未实名页面刷出 403 噪音。
r.use((req, res, next) => (
  req.method === 'POST' && /^\/projects\/\d+\/conflicts\/?$/.test(req.path)
    ? next()
    : realNameRequired(req, res, next)
));

class HttpError extends Error {
  constructor(status, error) { super(error); this.status = status; }
}
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

const tx = (fn) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* 连接已回滚 */ }
    throw e;
  }
};

// ==================== 常量 ====================
const KIND_META = {
  item: { label: '物品资源', space: false, icon: '📦' },
  space: { label: '空间资源', space: true, icon: '🏢' },
};
const KINDS = new Set(Object.keys(KIND_META));
const SPACE_KINDS = new Set(['space']);
const MODES = new Set(['approval', 'first_come']);
const BLOCKING = ['pending', 'confirmed']; // pending 即占位
const OPEN_MIN = 7 * 60;          // 07:00
const CLOSE_MIN = 22 * 60;        // 22:00
const SLOT_MS = 30 * 60 * 1000;
const MAX_SPAN_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_HEADCOUNT = 100;
const MAX_TEAM_MEMBERS = 30;
const PUBLIC_SITE_URL = String(process.env.PUBLIC_SITE_URL || 'https://gkjsdh.xyz').replace(/\/+$/, '');
const PUBLIC_FIELD_KEYS = ['phone', 'org', 'purpose'];
const GUEST_USE_HOURS = 24;
const publicBooking = Router();

// 表格导入：内存缓冲（不落盘），单文件 ≤100MB（BOOKING_IMPORT_LIMIT_BYTES）
const importMem = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: BOOKING_IMPORT_LIMIT_BYTES, files: 1 },
  defParamCharset: 'utf8',
}).single('file');

function handleBookingImportUploadError(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: '文件过大（表格文件 ≤100MB）' });
    return res.status(400).json({ error: `上传失败：${err.message}` });
  }
  if (err instanceof BookingImportError) return res.status(400).json({ error: err.message });
  next(err);
}

const p2 = (n) => String(n).padStart(2, '0');
const nowSlot = () => {
  const n = new Date();
  return `${n.getFullYear()}-${p2(n.getMonth() + 1)}-${p2(n.getDate())} ${p2(n.getHours())}:${p2(n.getMinutes())}`;
};

// ==================== 时间窗（UTC Date 仅做墙上时钟算术，不做任何时区换算） ====================
const SLOT_RE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/;
function parseSlot(s) {
  const m = SLOT_RE.exec(String(s ?? ''));
  if (!m) return null;
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  // 拒绝 2026-02-30 这类自动进位的假日期
  if (dt.getUTCFullYear() !== +m[1] || dt.getUTCMonth() !== +m[2] - 1 || dt.getUTCDate() !== +m[3]
    || dt.getUTCHours() !== +m[4] || dt.getUTCMinutes() !== +m[5]) return null;
  return dt;
}
const fmtSlot = (dt) =>
  `${dt.getUTCFullYear()}-${p2(dt.getUTCMonth() + 1)}-${p2(dt.getUTCDate())} ${p2(dt.getUTCHours())}:${p2(dt.getUTCMinutes())}`;
function* slotIter(start, end) {
  for (let t = start.getTime(); t < end.getTime(); t += SLOT_MS) yield new Date(t);
}

// 校验并返回 {start:Date, end:Date}；非法一律 400 且带具体原因
function validateSlotWindow(startStr, endStr) {
  const start = parseSlot(startStr);
  const end = parseSlot(endStr);
  if (!start || !end) throw new HttpError(400, '时间格式应为 YYYY-MM-DD HH:MM');
  for (const s of [startStr, endStr]) {
    const min = s.slice(14);
    if (min !== '00' && min !== '30') throw new HttpError(400, '时间须为 30 分钟整数倍');
  }
  if (!(end.getTime() > start.getTime())) throw new HttpError(400, '结束时间必须晚于开始时间');
  if (startStr < nowSlot()) throw new HttpError(400, '开始时间不能早于当前时间');
  if (end.getTime() - start.getTime() > MAX_SPAN_MS) throw new HttpError(400, '最长连续预约 7 天');

  const sMin = start.getUTCHours() * 60 + start.getUTCMinutes();
  const eMin = end.getUTCHours() * 60 + end.getUTCMinutes();
  const sameDay = start.toDateString() === end.toDateString();
  if (sameDay) {
    if (sMin < OPEN_MIN) throw new HttpError(400, '开放时段为每天 07:00–22:00');
    if (eMin > CLOSE_MIN) throw new HttpError(400, '结束时间不能晚于 22:00');
  } else {
    // 跨天连续占用：首日 07:00–21:30 起，末日 07:00–22:00 止，中间完整自然日 24h 不限
    if (sMin < OPEN_MIN || sMin > CLOSE_MIN - 30) throw new HttpError(400, '首日开始时间须在 07:00–21:30 之间');
    if (eMin < OPEN_MIN || eMin > CLOSE_MIN) throw new HttpError(400, '末日结束时间须在 07:00–22:00 之间');
  }
  return { start, end };
}

// ==================== 通用查询/权限 ====================
const getProject = (id) => db.prepare('SELECT * FROM booking_project WHERE id = ?').get(Number(id));
const getResource = (id) => db.prepare('SELECT * FROM booking_resource WHERE id = ?').get(Number(id));
const getBooking = (id) => db.prepare('SELECT * FROM booking WHERE id = ?').get(Number(id));
const getTeam = (id) => db.prepare('SELECT * FROM booking_team WHERE id = ?').get(Number(id));

// 协同负责人 ID 集合按请求缓存（项目列表等热点路径避免逐行查库）
function managerIdSet(req, projectId) {
  if (!req._bkManagerCache) req._bkManagerCache = new Map();
  let set = req._bkManagerCache.get(projectId);
  if (!set) {
    set = new Set(
      db.prepare('SELECT user_id FROM booking_project_manager WHERE project_id = ?').all(projectId).map((x) => x.user_id),
    );
    req._bkManagerCache.set(projectId, set);
  }
  return set;
}
const canManageProject = (req, p) => !!isSuperAdmin(req.user)
  || p.created_by === req.user.id
  || managerIdSet(req, p.id).has(req.user.id);
// 开放项目所有登录用户可见；关闭项目仅负责人/管理员/在该项目有预约者可见
function canViewProject(req, p) {
  if (!p) return false;
  if (p.status === 'open') return true;
  if (canManageProject(req, p)) return true;
  return !!db.prepare(
    `SELECT 1 FROM booking b WHERE b.project_id = ?
      AND (b.booker_id = ? OR EXISTS (SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?))
     LIMIT 1`
  ).get(p.id, req.user.id, req.user.id);
}
function requireViewProject(req, p) {
  if (!canViewProject(req, p)) throw new HttpError(404, '项目不存在');
}

const resourceStock = (rs) => Math.max(0, Number(rs.quantity || 0) - Number(rs.consumed_qty || 0));
function parsePublicFields(value) {
  try {
    const list = JSON.parse(value || '[]');
    return Array.isArray(list) ? [...new Set(list.filter((x) => PUBLIC_FIELD_KEYS.includes(x)))] : [];
  } catch {
    return [];
  }
}
const publicGuestUrl = (token) => `${PUBLIC_SITE_URL}/resource-use.html?token=${encodeURIComponent(token)}`;
const guestExpireSlot = () => fmtSlot(new Date(parseSlot(nowSlot()).getTime() + GUEST_USE_HOURS * 60 * 60 * 1000));

const resourceOut = (rs) => {
  let params = {};
  try { params = JSON.parse(rs.params || '{}'); } catch { params = {}; }
  const usageKind = rs.is_space ? 'space' : (rs.usage_kind || 'tool');
  return {
    id: rs.id, project_id: rs.project_id, kind: rs.kind, is_space: !!rs.is_space,
    kind_label: KIND_META[rs.kind]?.label || rs.kind, icon: KIND_META[rs.kind]?.icon || '📦',
    name: rs.name, spec: rs.spec || '', location: rs.location || '', group_name: rs.group_name || '',
    capacity: rs.capacity, quantity: rs.quantity, unit: rs.unit || '',
    image: rs.image || '', damaged_qty: rs.damaged_qty || 0,
    usage_kind: usageKind,
    allow_temporary: rs.is_space || usageKind !== 'consumable' ? !!rs.allow_temporary : false,
    consumed_qty: rs.consumed_qty || 0,
    available_qty: resourceStock(rs),
    public_qr_token: rs.public_qr_token || '',
    public_use_enabled: !!rs.public_use_enabled,
    public_form_fields: parsePublicFields(rs.public_form_fields),
    params, approve_mode: rs.approve_mode, status: rs.status,
    is_carrier: !!rs.is_carrier,
    created_by: rs.created_by, create_time: rs.create_time, update_time: rs.update_time,
  };
};

// 项目级“此刻占用”快照：与 findConflicts/findCurrentConflicts 使用同一口径。
// pending 预约同样占位；临时借用 start=end 但在归还前持续有效。
function projectOccupancy(projectId, now = nowSlot()) {
  const currentRows = db.prepare(
    `SELECT b.id, b.resource_id, b.status, COALESCE(b.use_mode, 'scheduled') AS use_mode,
            b.start_time, b.end_time, b.qty, b.headcount, b.booker_name, b.purpose
       FROM booking b
      WHERE b.project_id = ? AND COALESCE(b.item_kind, '') = ''
        AND b.status IN ('pending','confirmed')
        AND (
          (COALESCE(b.use_mode, 'scheduled') = 'temporary' AND b.start_time <= ?)
          OR (COALESCE(b.use_mode, 'scheduled') = 'scheduled' AND b.start_time <= ? AND b.end_time > ?)
        )
      ORDER BY CASE b.status WHEN 'confirmed' THEN 0 ELSE 1 END, b.start_time, b.id`
  ).all(projectId, now, now, now);
  const nextRows = db.prepare(
    `SELECT b.id, b.resource_id, b.status, COALESCE(b.use_mode, 'scheduled') AS use_mode,
            b.start_time, b.end_time, b.qty, b.headcount, b.booker_name, b.purpose
       FROM booking b
      WHERE b.project_id = ? AND COALESCE(b.item_kind, '') = ''
        AND b.status IN ('pending','confirmed')
        AND COALESCE(b.use_mode, 'scheduled') = 'scheduled'
        AND b.start_time > ?
      ORDER BY b.start_time, b.id`
  ).all(projectId, now);
  const current = new Map();
  const next = new Map();
  let nextBoundary = '';
  for (const row of currentRows) {
    if (!current.has(row.resource_id)) current.set(row.resource_id, []);
    current.get(row.resource_id).push(row);
    if (row.use_mode !== 'temporary' && row.end_time > now && (!nextBoundary || row.end_time < nextBoundary)) {
      nextBoundary = row.end_time;
    }
  }
  for (const row of nextRows) {
    if (!next.has(row.resource_id)) next.set(row.resource_id, row);
    if (!nextBoundary || row.start_time < nextBoundary) nextBoundary = row.start_time;
  }
  return { server_now: now, current, next, next_boundary_at: nextBoundary };
}

function bookingBrief(row) {
  if (!row) return null;
  return {
    id: row.id, status: row.status, use_mode: row.use_mode,
    start_time: row.start_time, end_time: row.end_time,
    qty: row.qty, headcount: row.headcount,
    booker_name: row.booker_name || '', purpose: row.purpose || '',
  };
}

function withAvailability(rs, occupancy) {
  const rows = occupancy.current.get(rs.id) || [];
  const stock = resourceStock(rs);
  const occupied = rs.is_space
    ? (rows.length ? 1 : 0)
    : rows.reduce((sum, row) => sum + Number(row.qty || 0), 0);
  const availableNow = rs.is_space
    ? (rows.length ? 0 : Math.max(0, Number(rs.capacity || 1)))
    : Math.max(0, stock - occupied);
  const confirmed = rows.some((row) => row.status === 'confirmed');
  const pending = rows.some((row) => row.status === 'pending');
  let currentStatus = 'free';
  if (confirmed) currentStatus = availableNow <= 0 ? 'occupied' : 'partial';
  else if (pending) currentStatus = 'pending';
  else if (!rs.is_space && stock <= 0) currentStatus = 'empty';
  return {
    ...resourceOut(rs),
    current_occupied: occupied,
    current_available: availableNow,
    current_status: currentStatus,
    current_pending: pending,
    current_booking: bookingBrief(rows[0]),
    next_booking: bookingBrief(occupancy.next.get(rs.id)),
  };
}

// 资源列表附带当前用户尚未归还、且可立即登记归还的借用记录。
function resourceListOut(rows, p, req, occupancy = projectOccupancy(p.id)) {
  const active = db.prepare(
    `SELECT b.id, b.resource_id, b.use_mode, b.start_time, b.end_time
     FROM booking b
     WHERE b.project_id = ? AND b.status = 'confirmed' AND COALESCE(b.item_kind, '') = ''
       AND (b.booker_id = ? OR EXISTS (
         SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?
       ))
       AND (b.use_mode = 'temporary' OR (b.start_time <= ? AND b.end_time > ?))
     ORDER BY b.start_time DESC, b.id DESC`
  ).all(p.id, req.user.id, req.user.id, occupancy.server_now, occupancy.server_now);
  const mine = new Map();
  for (const row of active) {
    if (!mine.has(row.resource_id)) mine.set(row.resource_id, row);
  }
  return rows.map((rs) => ({
    ...withAvailability(rs, occupancy),
    my_active_booking: mine.get(rs.id) || null,
  }));
}

function projectOut(p, req) {
  const resourceCount = db.prepare(
    "SELECT COUNT(*) AS n FROM booking_resource WHERE project_id = ? AND status = 'active' AND is_carrier = 0"
  ).get(p.id).n;
  const pendingCount = db.prepare(
    "SELECT COUNT(*) AS n FROM booking WHERE project_id = ? AND status = 'pending'"
  ).get(p.id).n;
  const myCount = db.prepare(
    `SELECT COUNT(*) AS n FROM booking b WHERE b.project_id = ?
      AND (b.booker_id = ? OR EXISTS (SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?))`
  ).get(p.id, req.user.id, req.user.id).n;
  const creator = p.created_by
    ? db.prepare('SELECT id, nickname, username, real_name, avatar FROM user WHERE id = ?').get(p.created_by)
    : null;
  // 协同负责人名单：主负责人（created_by）始终排首位且不可移除，其后为追加的协同负责人
  const coRows = db.prepare(
    `SELECT u.id, u.nickname, u.username, u.real_name, u.avatar
     FROM booking_project_manager m JOIN user u ON u.id = m.user_id
     WHERE m.project_id = ? ORDER BY m.add_time, m.user_id`
  ).all(p.id);
  const managers = [];
  if (creator) managers.push({ id: creator.id, name: displayNameOf(creator), avatar: creator.avatar || '', is_owner: true });
  for (const u of coRows) {
    if (creator && u.id === creator.id) continue;
    managers.push({ id: u.id, name: displayNameOf(u), avatar: u.avatar || '', is_owner: false });
  }
  return {
    id: p.id, name: p.name, description: p.description || '',
    default_approve_mode: p.default_approve_mode, status: p.status,
    created_by: p.created_by, creator_name: creator ? displayNameOf(creator) : '',
    managers,
    create_time: p.create_time, close_time: p.close_time,
    myRole: p.created_by === req.user.id ? 'owner' : (canManageProject(req, p) ? 'manager' : null),
    canManage: canManageProject(req, p),
    resource_count: resourceCount, pending_count: pendingCount, my_booking_count: myCount,
  };
}

// ==================== 入参归一 ====================
const trim = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
function normMode(v, fallback) {
  if (v === undefined || v === null || v === '') return fallback || 'approval';
  if (!MODES.has(String(v))) throw new HttpError(400, '审批模式不合法');
  return String(v);
}
function normResourceBody(kind, body, fallbackMode) {
  if (!KINDS.has(String(kind))) throw new HttpError(400, '资源类型不合法（物品资源/空间资源）');
  const isSpace = SPACE_KINDS.has(kind);
  const name = trim(body.name);
  if (!name) throw new HttpError(400, '资源名称不能为空');
  if (name.length > 30) throw new HttpError(400, '资源名称过长（≤30 字）');
  if (name === REGISTRATION_CARRIER_NAME) throw new HttpError(400, '「借用登记」是系统占位名称，请换一个资源名称');
  const spec = trim(body.spec).slice(0, 40);
  const location = trim(body.location).slice(0, 60);
  // 导入分组（工作表名）：空串=未分组；同组内名称唯一，不同组允许同名
  const group_name = trim(body.group_name).slice(0, 30);
  const approve_mode = normMode(body.approve_mode, fallbackMode);

  let capacity = null, quantity = 1, unit = '', usage_kind = isSpace ? 'space' : 'tool';
  let allow_temporary = 1;
  let damaged_qty = 0;
  const params = {};
  // 物品/空间都可拍一张实物/现场照（可选）；损坏数量仍是物品专属
  const image = typeof body.image === 'string' ? body.image.slice(0, 400000) : '';
  if (isSpace) {
    capacity = Number(body.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 9999)
      throw new HttpError(400, '空间资源须填写可容纳人数（1–9999 整数）');
    if (Array.isArray(body.params?.equipment) || Array.isArray(body.equipment)) {
      const list = (body.params?.equipment ?? body.equipment ?? [])
        .map((x) => trim(x)).filter(Boolean).slice(0, 20);
      for (const e of list) if (e.length > 20) throw new HttpError(400, '单项设备名称过长（≤20 字）');
      if (list.length) params.equipment = list;
    }
  } else {
    quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999)
      throw new HttpError(400, '物品库存须为 1–9999 的整数');
    unit = trim(body.unit).slice(0, 8);
    damaged_qty = body.damaged_qty === undefined || body.damaged_qty === '' ? 0 : Number(body.damaged_qty);
    if (!Number.isInteger(damaged_qty) || damaged_qty < 0 || damaged_qty > quantity)
      throw new HttpError(400, `损坏数量须为 0–${quantity} 的整数`);
    usage_kind = String(body.usage_kind || 'tool');
    if (!['tool', 'consumable'].includes(usage_kind)) throw new HttpError(400, '物品用途类型不合法');
    allow_temporary = usage_kind === 'consumable' ? 0 : (body.allow_temporary === false || Number(body.allow_temporary) === 0 ? 0 : 1);
  }
  return {
    kind, isSpace: isSpace ? 1 : 0, name, spec, location, group_name, capacity, quantity, unit, image,
    damaged_qty, usage_kind, allow_temporary, params: JSON.stringify(params), approve_mode,
  };
}

// 取参与人：solo=仅本人；team=本人为队长的组队当前成员展开；custom=临时 id 列表（本人强制并入）
// 返回 {source, team_id, users:[{id,user_name}], headcount}
function normParticipants(projectId, body, me) {
  const source = ['solo', 'team', 'custom'].includes(body.source) ? body.source : 'solo';
  const idSet = new Set([me.id]);
  let teamId = null;
  if (source === 'team') {
    teamId = Number(body.team_id);
    if (!teamId) throw new HttpError(400, '请选择固定组队');
    const team = getTeam(teamId);
    if (!team || team.project_id !== projectId) throw new HttpError(400, '组队不存在或不属于本项目');
    if (team.owner_id !== me.id && !isSuperAdmin(me)) throw new HttpError(403, '只有队长可以用该组队预约');
    for (const m of db.prepare('SELECT user_id FROM booking_team_member WHERE team_id = ?').all(teamId)) idSet.add(m.user_id);
  } else if (source === 'custom') {
    if (!Array.isArray(body.participant_ids)) throw new HttpError(400, '请选择参与人');
    for (const x of body.participant_ids) {
      const id = Number(x);
      if (Number.isInteger(id) && id > 0) idSet.add(id);
    }
  }
  if (idSet.size > MAX_HEADCOUNT) throw new HttpError(400, `单次预约最多 ${MAX_HEADCOUNT} 人`);

  const ids = [...idSet];
  const users = db.prepare(
    `SELECT id, username, nickname, real_name, status FROM user WHERE id IN (${ids.map(() => '?').join(',')})`
  ).all(...ids);
  if (users.length !== ids.length) throw new HttpError(400, '参与人中包含不存在的账号');
  if (users.some((u) => u.status === 1)) throw new HttpError(400, '参与人中包含已封禁账号');
  return {
    source, team_id: teamId, headcount: users.length,
    users: users.map((u) => ({ id: u.id, user_name: displayNameOf(u) })),
  };
}

// ==================== 冲突检测（必须在 BEGIN IMMEDIATE 事务内调用） ====================
// 返回冲突数组：空间为重叠单（capacity=1），物品为首个超库存的格
function findConflicts(resource, startStr, endStr, needQty, excludeId = 0) {
  const conflicts = [];
  if (resource.is_space) {
    const rows = db.prepare(
      `SELECT id, start_time, end_time, booker_name, headcount FROM booking
        WHERE resource_id = ? AND status IN ('pending','confirmed') AND id IS NOT ?
          AND (
            (use_mode = 'temporary' AND start_time < ?)
            OR (COALESCE(use_mode, 'scheduled') = 'scheduled' AND start_time < ? AND end_time > ?)
          )
        ORDER BY start_time LIMIT 5`
    ).all(resource.id, excludeId, endStr, endStr, startStr);
    for (const row of rows) {
      conflicts.push({ booking_id: row.id, start_time: row.start_time, end_time: row.end_time,
        booker_name: row.booker_name, used: 1, capacity: 1, headcount: row.headcount });
    }
  } else {
    const stock = resourceStock(resource);
    const q = db.prepare(
      `SELECT COALESCE(SUM(qty), 0) AS used FROM booking
        WHERE resource_id = ? AND status IN ('pending','confirmed') AND id IS NOT ?
          AND (
            (use_mode = 'temporary' AND start_time < ?)
            OR (COALESCE(use_mode, 'scheduled') = 'scheduled' AND start_time < ? AND end_time > ?)
          )`
    );
    const { start, end } = validateSlotWindow(startStr, endStr);
    for (const t of slotIter(start, end)) {
      const ts = fmtSlot(t);
      const te = fmtSlot(new Date(t.getTime() + SLOT_MS));
      const used = q.get(resource.id, excludeId, te, te, ts).used;
      if (used + needQty > stock) {
        conflicts.push({ start_time: ts, end_time: te, used, capacity: stock });
        break;
      }
    }
  }
  return conflicts;
}

// 即时借用只看“此刻”：正在临时使用的单，以及已开始且未结束的定时预约。
function findCurrentConflicts(resource, needQty = 1) {
  const now = nowSlot();
  if (resource.is_space) {
    return db.prepare(
      `SELECT id, start_time, end_time, booker_name, headcount FROM booking
        WHERE resource_id = ? AND status IN ('pending','confirmed')
          AND (
            (use_mode = 'temporary' AND start_time <= ?)
            OR (COALESCE(use_mode, 'scheduled') = 'scheduled' AND start_time <= ? AND end_time > ?)
          )
        ORDER BY start_time LIMIT 1`
    ).all(resource.id, now, now, now);
  }
  const used = db.prepare(
    `SELECT COALESCE(SUM(qty),0) AS n FROM booking
      WHERE resource_id = ? AND status IN ('pending','confirmed')
        AND (
          (use_mode = 'temporary' AND start_time <= ?)
          OR (COALESCE(use_mode, 'scheduled') = 'scheduled' AND start_time <= ? AND end_time > ?)
        )`
  ).get(resource.id, now, now, now).n;
  const stock = resourceStock(resource);
  return used + needQty > stock
    ? [{ used, capacity: stock, start_time: now, end_time: now }]
    : [];
}

// 资源容量/库存下调复检：只看尚未结束的占用单
function shrinkCheck(resource, newCap, newQty) {
  const now = nowSlot();
  const rows = db.prepare(
    `SELECT id, start_time, end_time, qty, headcount, use_mode FROM booking
      WHERE resource_id = ? AND status IN ('pending','confirmed')
        AND (use_mode = 'temporary' OR end_time > ?)`
  ).all(resource.id, now);
  if (resource.is_space) {
    const maxHead = rows.reduce((m, x) => Math.max(m, x.headcount), 0);
    if (newCap < maxHead) throw new HttpError(409, `容量不能低于现存预约的最大人数（${maxHead} 人），请先处理相关预约`);
  } else {
    const consumed = Number(resource.consumed_qty || 0);
    const tempUsed = rows.filter((x) => x.use_mode === 'temporary').reduce((n, x) => n + Number(x.qty || 0), 0);
    if (newQty < consumed + tempUsed) {
      throw new HttpError(409,
        `库存不能低于已使用 ${consumed} + 正在临时借用 ${tempUsed}（共 ${consumed + tempUsed} ${resource.unit || '件'}），请先处理`);
    }
    for (const row of rows) {
      if (row.use_mode === 'temporary') continue;
      const start = parseSlot(row.start_time);
      const end = parseSlot(row.end_time);
      for (const t of slotIter(start, end)) {
        const ts = fmtSlot(t), te = fmtSlot(new Date(t.getTime() + SLOT_MS));
        const used = db.prepare(
          `SELECT COALESCE(SUM(qty),0) AS u FROM booking
            WHERE resource_id = ? AND status IN ('pending','confirmed')
              AND start_time < ? AND end_time > ?`
        ).get(resource.id, te, ts).u;
        if (used + consumed > newQty) {
          throw new HttpError(409,
            `库存不能低于已使用 ${consumed} + 现存预约峰值 ${used}（共 ${used + consumed} ${resource.unit || '件'}），请先处理相关预约`);
        }
      }
    }
  }
}

// ==================== 通知（personal_notice；COMMIT 之后调用，失败不影响主流程） ====================
// push：可选微信订阅消息语义字段 { title, time, status, remark }；page：订阅消息点击跳转的小程序页面
function notify(userIds, type, title, content, link, push, page) {
  const ids = [...new Set(userIds.filter((x) => x))];
  if (!ids.length) return;
  const inserted = [];
  try {
    const exists = db.prepare('SELECT 1 FROM personal_notice WHERE user_id = ? AND type = ? AND is_read = 0');
    const ins = db.prepare('INSERT INTO personal_notice (user_id, type, title, content, link) VALUES (?,?,?,?,?)');
    for (const uid of ids) {
      if (exists.get(uid, type)) continue; // 同单同动作未读去重
      ins.run(uid, type, title, content, link);
      inserted.push(uid);
    }
  } catch { /* 通知失败不影响预约主流程 */ }
  const key = templateKeyForNotice(type);
  if (key && push && inserted.length) pushToUsers(inserted, key, push, page);
}
const bookingLink = (pId, b) => `/booking/${pId}?bid=${b.id}&date=${b.start_time.slice(0, 10)}`;

// ==================== 临时借用（任意预约项目通用：即时使用设备 / 教室，不预定时段） ====================
// 没有台账的物品/教室只做一次性登记：拍照 + 名称（物品名 / 教室编号）+ 姓名 + 学号，时间按提交时刻记录。
// 登记写 booking（item_kind/item_name/item_image，start=end=now，confirmed），由每项目一个的占位资源
// 承载 resource_id 非空约束；占位资源 is_carrier=1，不进资源列表 / 甘特 / 统计，也不参与库存与冲突检测。
const REGISTRATION_CARRIER_NAME = '借用登记';
const REG_KINDS = {
  device: { label: '设备', nameRequired: '请填写所借物品名称', nameOverflow: '物品名称过长（≤40 字）', imageRequired: '请拍摄或上传所借物品照片', action: '设备临时借用' },
  room: { label: '教室', nameRequired: '请填写所借教室编号', nameOverflow: '教室编号过长（≤40 字）', imageRequired: '请拍摄或上传教室内环境照片', action: '教室临时借用' },
};

// 幂等取得本项目的登记占位资源（老库按名兜底，并补打 is_carrier 标记）
function ensureRegistrationCarrier(p) {
  let rs = db.prepare('SELECT * FROM booking_resource WHERE project_id = ? AND is_carrier = 1').get(p.id);
  if (!rs) rs = db.prepare('SELECT * FROM booking_resource WHERE project_id = ? AND name = ?').get(p.id, REGISTRATION_CARRIER_NAME);
  if (rs && !rs.is_carrier) {
    db.prepare('UPDATE booking_resource SET is_carrier = 1 WHERE id = ?').run(rs.id);
    rs = getResource(rs.id);
  }
  if (!rs) {
    const info = db.prepare(
      `INSERT INTO booking_resource (project_id, kind, is_space, name, quantity, unit, approve_mode, params, is_carrier, created_by)
       VALUES (?,?,?,?,?,?,?,?,1,?)`
    ).run(p.id, 'item', 0, REGISTRATION_CARRIER_NAME, 999999, '件', 'first_come', '{}', p.created_by);
    rs = getResource(info.lastInsertRowid);
  }
  return rs;
}

const assertNotCarrier = (rs) => {
  if (rs?.is_carrier) throw new HttpError(400, '该资源是借用登记的系统占位资源，不能修改或删除');
};

r.post('/projects/:id/borrow-registrations', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  if (p.status === 'closed') throw new HttpError(403, '项目已关闭，暂时不能登记');
  const kind = REG_KINDS[String(req.body?.kind || '')] ? String(req.body.kind) : 'device';
  const meta = REG_KINDS[kind];
  const itemName = trim(req.body?.item_name);
  if (!itemName) throw new HttpError(400, meta.nameRequired);
  if (itemName.length > 40) throw new HttpError(400, meta.nameOverflow);
  const image = String(req.body?.item_image || '');
  if (!image.startsWith('data:image/')) throw new HttpError(400, meta.imageRequired);
  if (image.length > 400000) throw new HttpError(400, '照片过大，请重新拍摄');
  // 缩略图只用于列表展示（原图最大 40 万字符），缺失时留空不影响登记
  const thumb = String(req.body?.item_thumb || '');
  const itemThumb = thumb.startsWith('data:image/') && thumb.length <= 60000 ? thumb : '';
  const now = nowSlot();
  const purpose = trim(req.body?.purpose).slice(0, 200);

  const bId = tx(() => {
    const rs = ensureRegistrationCarrier(p);
    const info = db.prepare(
      `INSERT INTO booking (project_id, resource_id, start_time, end_time, qty, headcount, purpose,
         status, use_mode, source, booker_id, booker_name, booker_student_no, item_kind, item_name, item_image, item_thumb)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(p.id, rs.id, now, now, 1, 1, purpose, 'confirmed', 'temporary', 'solo',
      req.user.id, displayNameOf(req.user), req.user.student_no || '', kind, itemName, image, itemThumb);
    db.prepare('INSERT INTO booking_participant (booking_id, user_id, user_name, is_booker, ord) VALUES (?,?,?,?,?)')
      .run(info.lastInsertRowid, req.user.id, displayNameOf(req.user), 1, 0);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(info.lastInsertRowid, 'created', req.user.id, displayNameOf(req.user), meta.action);
    return info.lastInsertRowid;
  });
  logAudit(req, 'booking-borrow-register', `${p.name}/${itemName}`, { booking_id: bId, kind });
  publishBookingProject(p.id, 'borrow-registered', [], { booking_id: bId });
  res.status(201).json({ booking: bookingOut(getBooking(bId), req), message: `${meta.label}临时借用成功，使用完成后请登记归还` });
}));

// ==================== 借用记录（统一资源使用台账：预约 + 临时借用） ====================
// 预约使用与临时借用（含游客扫码、旧拍照登记）统一从 booking 表输出，需「借用记录」权限。
const REC_STATUS = { pending: '待审批', confirmed: '使用中', completed: '使用完成', rejected: '已驳回', canceled: '已取消' };
const USAGE_TYPE_SQL = `CASE
  WHEN b.item_kind IN ('device','room') OR COALESCE(b.use_mode, 'scheduled') = 'temporary' THEN 'temporary'
  ELSE 'scheduled' END`;

// 不看 canManageProject —— 登记分散在学生自建的任意项目里，项目建档者不等于借用管理员
function requireLabAdmin(req) {
  if (!hasAdminPerm(req.user, 'lab')) throw new HttpError(403, '需要「借用记录」管理权限');
}

// 全局筛选：project_id / mode（预约/临时）/ status / from~to / q（资源、姓名、学号、项目、用途、编号）
function borrowRecordsWhere(req) {
  const where = ['1 = 1'];
  const vals = [];
  const projectId = Number(req.query.project_id) || 0;
  if (projectId) { where.push('b.project_id = ?'); vals.push(projectId); }
  const mode = String(req.query.mode || req.query.usage_type || '');
  if (mode === 'scheduled') where.push(`${USAGE_TYPE_SQL} = 'scheduled'`);
  else if (mode === 'temporary') where.push(`${USAGE_TYPE_SQL} = 'temporary'`);
  const status = String(req.query.status || '');
  if (REC_STATUS[status]) { where.push('b.status = ?'); vals.push(status); }
  const from = String(req.query.from || ''), to = String(req.query.to || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) { where.push('b.start_time >= ?'); vals.push(from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) { where.push('b.start_time <= ?'); vals.push(`${to} 23:59`); }
  const q = trim(req.query.q).slice(0, 40);
  if (q) {
    const like = `%${q}%`;
    where.push(`(CAST(b.id AS TEXT) = ? OR COALESCE(br.name, '') LIKE ? OR COALESCE(b.item_name, '') LIKE ?
      OR COALESCE(b.booker_name, '') LIKE ? OR COALESCE(b.booker_student_no, '') LIKE ?
      OR p.name LIKE ? OR COALESCE(b.purpose, '') LIKE ?)`);
    vals.push(q, like, like, like, like, like, like);
  }
  return { where: where.join(' AND '), vals };
}

// 列表只回缩略图（原图最大 40 万字符，几十条就传不动）；点开单条再取原图
const borrowRecordOut = (b) => {
  const usageType = b.usage_type || (b.item_kind ? 'temporary' : (b.use_mode === 'temporary' ? 'temporary' : 'scheduled'));
  return {
    id: b.id,
    usage_type: usageType,
    use_mode: b.use_mode || (usageType === 'temporary' ? 'temporary' : 'scheduled'),
    kind: b.resource_kind || b.item_kind || '',
    item_kind: b.item_kind || '',
    resource_id: b.resource_id || 0,
    resource_name: b.resource_name || '',
    item_name: b.resource_name || b.item_name || '',
    unit: b.unit || '',
    is_space: !!b.is_space,
    qty: Number(b.qty || 1),
    headcount: Number(b.headcount || 1),
    source: b.source || 'solo',
    item_thumb: b.item_thumb || '',
    has_image: !!b.item_image,
    return_thumb: b.return_thumb || '',
    has_return_image: !!b.return_image,
    start_time: b.start_time,
    end_time: b.end_time || '',
    return_time: b.return_time || '',
    project_id: b.project_id,
    project_name: b.project_name || '',
    booker_id: b.booker_id,
    booker_name: b.booker_name || '',
    booker_student_no: b.booker_student_no || '',
    status: b.status,
    purpose: b.purpose || '',
  };
};

const borrowRecordSelect = `SELECT b.*, p.name AS project_name, br.name AS resource_name,
  br.unit AS unit, br.is_space AS is_space, br.kind AS resource_kind,
  (${USAGE_TYPE_SQL}) AS usage_type
  FROM booking b
  JOIN booking_project p ON p.id = b.project_id
  LEFT JOIN booking_resource br ON br.id = b.resource_id`;

r.get('/borrow-records', ah((req, res) => {
  requireLabAdmin(req);
  const { where, vals } = borrowRecordsWhere(req);
  const rows = db.prepare(
    `${borrowRecordSelect} WHERE ${where} ORDER BY b.start_time DESC, b.id DESC LIMIT 500`
  ).all(...vals);
  const matched = db.prepare(
    `SELECT COUNT(*) AS n FROM booking b
       JOIN booking_project p ON p.id = b.project_id
       LEFT JOIN booking_resource br ON br.id = b.resource_id
      WHERE ${where}`
  ).get(...vals).n;

  const all = db.prepare(
    `${borrowRecordSelect} WHERE ${where}`
  ).all(...vals);
  const now = nowSlot();
  const today = now.slice(0, 10);
  const active = all.filter((x) => (
    x.status === 'confirmed' && (
      x.usage_type === 'temporary' || (x.start_time <= now && x.end_time > now)
    )
  )).length;
  const stats = {
    total: all.length,
    active,
    scheduled: all.filter((x) => x.usage_type === 'scheduled').length,
    temporary: all.filter((x) => x.usage_type === 'temporary').length,
    device: all.filter((x) => x.item_kind === 'device').length,
    room: all.filter((x) => x.item_kind === 'room').length,
    today: all.filter((x) => x.start_time.slice(0, 10) === today).length,
    people: new Set(all.map((x) => x.booker_student_no || `uid:${x.booker_id}`)).size,
  };
  res.json({ records: rows.map(borrowRecordOut), stats, matched });
}));

// 导出 Excel：与列表同一套筛选，列固定（照片是附件，不塞进表格，避免文件几十 MB）
r.get('/borrow-records/export', ah((req, res) => {
  requireLabAdmin(req);
  const { where, vals } = borrowRecordsWhere(req);
  const rows = db.prepare(
    `${borrowRecordSelect} WHERE ${where} ORDER BY b.start_time DESC, b.id DESC LIMIT 5000`
  ).all(...vals);

  const aoa = [['序号', '所属项目', '使用方式', '资源 / 物品', '姓名', '学号', '开始时间', '预约结束时间', '实际归还时间', '数量 / 人数', '状态', '备注']];
  rows.forEach((b, i) => aoa.push([
    i + 1,
    b.project_name || '',
    b.usage_type === 'temporary' ? '临时借用' : '预约使用',
    b.resource_name || b.item_name || '',
    b.booker_name || '',
    b.booker_student_no || '',
    b.start_time || '',
    b.end_time || '',
    b.return_time || '',
    b.is_space ? `${b.headcount || 1} 人` : `×${b.qty || 1}${b.unit || ''}`,
    REC_STATUS[b.status] || b.status,
    b.purpose || '',
  ]));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 6 }, { wch: 18 }, { wch: 10 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 24 }];
  ws['!autofilter'] = { ref: `A1:L${aoa.length}` };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '借用记录');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const fname = `借用记录-${nowSlot().slice(0, 10)}.xlsx`;
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="borrow-records.xlsx"; filename*=UTF-8''${encodeURIComponent(fname)}`);
  res.send(buf);
}));

r.get('/projects', ah((req, res) => {
  const scope = ['mine', 'managed'].includes(String(req.query.scope)) ? String(req.query.scope) : 'all';
  let ps = db.prepare('SELECT * FROM booking_project ORDER BY id DESC LIMIT 500').all();
  if (scope === 'managed') ps = ps.filter((p) => canManageProject(req, p));
  else if (scope === 'mine') {
    const partIds = new Set(db.prepare(
      `SELECT DISTINCT b.project_id FROM booking b
        WHERE b.booker_id = ? OR EXISTS (SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?)`
    ).all(req.user.id, req.user.id).map((x) => x.project_id));
    const coManaged = new Set(
      db.prepare('SELECT project_id FROM booking_project_manager WHERE user_id = ?').all(req.user.id).map((x) => x.project_id),
    );
    ps = ps.filter((p) => p.created_by === req.user.id || coManaged.has(p.id) || partIds.has(p.id));
  } else {
    ps = ps.filter((p) => canViewProject(req, p));
  }
  res.json({ projects: ps.map((p) => projectOut(p, req)) });
}));

r.post('/projects', ah((req, res) => {
  const name = trim(req.body?.name);
  if (!name) throw new HttpError(400, '项目名称不能为空');
  if (name.length > 40) throw new HttpError(400, '项目名称过长（≤40 字）');
  const description = trim(req.body?.description).slice(0, 500);
  const default_approve_mode = normMode(req.body?.default_approve_mode, 'approval');
  if (db.prepare('SELECT 1 FROM booking_project WHERE name = ?').get(name)) throw new HttpError(409, '项目名称已存在');

  const info = tx(() => db.prepare(
    `INSERT INTO booking_project (name, description, default_approve_mode, created_by) VALUES (?,?,?,?)`
  ).run(name, description, default_approve_mode, req.user.id));
  const p = getProject(info.lastInsertRowid);
  logAudit(req, 'booking-project-create', name, { project_id: p.id });
  res.status(201).json({ project: projectOut(p, req), message: '项目已创建' });
}));

r.get('/projects/:id', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  res.json({ project: projectOut(p, req) });
}));

r.put('/projects/:id', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以修改项目设置');

  const fields = [];
  const vals = [];
  if (req.body?.name !== undefined) {
    const name = trim(req.body.name);
    if (!name) throw new HttpError(400, '项目名称不能为空');
    if (name.length > 40) throw new HttpError(400, '项目名称过长（≤40 字）');
    const dup = db.prepare('SELECT 1 FROM booking_project WHERE name = ? AND id IS NOT ?').get(name, p.id);
    if (dup) throw new HttpError(409, '项目名称已存在');
    fields.push('name = ?'); vals.push(name);
  }
  if (req.body?.description !== undefined) fields.push('description = ?'), vals.push(trim(req.body.description).slice(0, 500));
  if (req.body?.default_approve_mode !== undefined) fields.push('default_approve_mode = ?'), vals.push(normMode(req.body.default_approve_mode, 'approval'));
  if (req.body?.status !== undefined) {
    const status = String(req.body.status);
    if (!['open', 'closed'].includes(status)) throw new HttpError(400, '项目状态不合法');
    fields.push('status = ?'); vals.push(status);
    fields.push(status === 'closed' ? 'close_time = datetime(\'now\',\'localtime\')' : 'close_time = NULL');
  }
  if (!fields.length) return res.json({ project: projectOut(p, req) });
  fields.push('update_time = datetime(\'now\',\'localtime\')');
  tx(() => db.prepare(`UPDATE booking_project SET ${fields.join(', ')} WHERE id = ?`).run(...vals, p.id));
  logAudit(req, 'booking-project-update', p.name, { project_id: p.id, body: req.body });
  res.json({ project: projectOut(getProject(p.id), req), message: '已保存（模式调整只影响新预约，历史单不追溯）' });
}));

// 删除整个预约项目：负责人（含协同负责人）/超管可用。booking 与 booking_resource 对项目是 RESTRICT 外键，
// 不能直接删项目行，必须在事务内按「预约轨迹/参与人 → 预约 → 组队成员/组队 → 资源 → 协同负责人 → 项目」显式清表。
r.delete('/projects/:id', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以删除项目');

  const bookingIds = db.prepare('SELECT id FROM booking WHERE project_id = ?').all(p.id).map((x) => x.id);
  const teamIds = db.prepare('SELECT id FROM booking_team WHERE project_id = ?').all(p.id).map((x) => x.id);
  const resourceCount = db.prepare('SELECT COUNT(*) AS n FROM booking_resource WHERE project_id = ?').get(p.id).n;
  const bookingCount = bookingIds.length;
  const delIn = (table, col, ids) => {
    if (!ids.length) return;
    const ph = ids.map(() => '?').join(',');
    db.prepare(`DELETE FROM ${table} WHERE ${col} IN (${ph})`).run(...ids);
  };

  tx(() => {
    delIn('booking_log', 'booking_id', bookingIds);
    delIn('booking_participant', 'booking_id', bookingIds);
    delIn('booking', 'id', bookingIds);
    delIn('booking_team_member', 'team_id', teamIds);
    delIn('booking_team', 'id', teamIds);
    db.prepare('DELETE FROM booking_resource WHERE project_id = ?').run(p.id);
    db.prepare('DELETE FROM booking_project_manager WHERE project_id = ?').run(p.id);
    const info = db.prepare('DELETE FROM booking_project WHERE id = ?').run(p.id);
    if (!info.changes) throw new HttpError(404, '项目不存在');
  });
  logAudit(req, 'booking-project-delete', p.name, { project_id: p.id, resources: resourceCount, bookings: bookingCount });
  res.json({ ok: true, message: `已删除项目「${p.name}」及其 ${resourceCount} 项资源、${bookingCount} 条预约记录` });
}));
// ==================== 协同负责人（主负责人 created_by 不可移除；副负责人拥有同等管理权） ====================
r.post('/projects/:id/managers', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理协同负责人');
  const userId = Number(req.body?.user_id);
  if (!Number.isInteger(userId)) throw new HttpError(400, '缺少用户 ID');
  if (userId === p.created_by) throw new HttpError(400, '项目创建者本就是主负责人，无需添加');
  const u = db.prepare('SELECT id, status, username FROM user WHERE id = ?').get(userId);
  if (!u) throw new HttpError(404, '用户不存在');
  if (u.status === 1) throw new HttpError(400, '该用户已被封禁，不能设为协同负责人');
  if (db.prepare('SELECT 1 FROM booking_project_manager WHERE project_id = ? AND user_id = ?').get(p.id, userId))
    throw new HttpError(409, '该用户已是协同负责人');
  const n = db.prepare('SELECT COUNT(*) AS n FROM booking_project_manager WHERE project_id = ?').get(p.id).n;
  if (n >= 20) throw new HttpError(400, '协同负责人最多 20 人');
  tx(() => db.prepare('INSERT INTO booking_project_manager (project_id, user_id) VALUES (?,?)').run(p.id, userId));
  logAudit(req, 'booking-manager-add', u.username || String(userId), { project: p.id, user_id: userId });
  res.status(201).json({ project: projectOut(getProject(p.id), req), message: '已添加协同负责人' });
}));

r.delete('/projects/:id/managers/:userId', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理协同负责人');
  const userId = Number(req.params.userId);
  if (userId === p.created_by) throw new HttpError(400, '主负责人（项目创建者）不可移除');
  const info = tx(() => db.prepare('DELETE FROM booking_project_manager WHERE project_id = ? AND user_id = ?').run(p.id, userId));
  if (!info.changes) throw new HttpError(404, '该用户不是本项目的协同负责人');
  logAudit(req, 'booking-manager-remove', String(userId), { project: p.id, user_id: userId });
  res.json({ project: projectOut(getProject(p.id), req), message: '已移除协同负责人' });
}));

// ==================== 用户搜索（全站可搜，排自己/封禁；仿 purchase users/search） ====================
r.get('/users/search', ah((req, res) => {
  const q = trim(req.query.q);
  if (!q) return res.json({ users: [] });
  const like = `%${q}%`;
  const users = db.prepare(
    `SELECT id, username, nickname, real_name, avatar FROM user
     WHERE id != ? AND status != 1 AND (username LIKE ? OR nickname LIKE ? OR real_name LIKE ?) ORDER BY id LIMIT 10`
  ).all(req.user.id, like, like, like);
  res.json({ users });
}));

// ==================== 资源 ====================
r.get('/projects/:id/resources', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const status = ['active', 'archived', 'all'].includes(String(req.query.status)) ? String(req.query.status) : 'active';
  const kind = String(req.query.kind || '');
  let rows = db.prepare('SELECT * FROM booking_resource WHERE project_id = ? ORDER BY group_name, is_space DESC, kind, id').all(p.id);
  rows = rows.filter((x) => !x.is_carrier); // 借用登记占位资源不进台账
  if (status !== 'all') rows = rows.filter((x) => x.status === status);
  if (KINDS.has(kind)) rows = rows.filter((x) => x.kind === kind);
  const occupancy = projectOccupancy(p.id);
  res.json({
    resources: resourceListOut(rows, p, req, occupancy),
    canManage: canManageProject(req, p),
    realtime: {
      server_now: occupancy.server_now,
      next_boundary_at: occupancy.next_boundary_at,
    },
  });
}));

r.get('/projects/:id/events', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
  res.write('retry: 3000\nevent: ready\ndata: {"ok":true}\n\n');
  const unsubscribe = subscribeBookingProject(p.id, res);
  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* 连接已断开，交给 close 清理 */ }
  }, 20_000);
  heartbeat.unref?.();
  const cleanup = () => {
    clearInterval(heartbeat);
    unsubscribe();
  };
  req.on('close', cleanup);
  req.on('aborted', cleanup);
  res.on('error', cleanup);
}));

r.post('/projects/:id/resources', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const norm = normResourceBody(req.body?.kind, req.body || {}, p.default_approve_mode);
  if (db.prepare('SELECT 1 FROM booking_resource WHERE project_id = ? AND group_name = ? AND name = ?').get(p.id, norm.group_name, norm.name))
    throw new HttpError(409, norm.group_name ? `分组「${norm.group_name}」内已存在同名资源` : '同项目内已存在同名资源');

  const info = tx(() => db.prepare(
    `INSERT INTO booking_resource (project_id, kind, is_space, name, spec, location, group_name, capacity, quantity, unit, image, damaged_qty, usage_kind, allow_temporary, params, approve_mode, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(p.id, norm.kind, norm.isSpace, norm.name, norm.spec, norm.location, norm.group_name, norm.capacity, norm.quantity, norm.unit, norm.image, norm.damaged_qty, norm.usage_kind, norm.allow_temporary, norm.params, norm.approve_mode, req.user.id));
  publishBookingProject(p.id, 'resource-created', [info.lastInsertRowid]);
  res.status(201).json({ resource: resourceOut(getResource(info.lastInsertRowid)), message: '资源已添加' });
}));

// 资源表格解析结果统一做重名/字段校验；解析阶段不落库，确认后仍走 bulk 事务。
function enrichBookingImportItems(out, project) {
  // 唯一性作用域为 (分组, 名称)：不同工作表（房间）允许同名设备
  const dupKey = (g, n) => `${g || ''}\u0000${n}`;
  const existing = new Map(
    db.prepare('SELECT group_name, name FROM booking_resource WHERE project_id = ?').all(project.id)
      .map((x) => [dupKey(x.group_name, x.name), 1])
  );
  const seen = new Set();
  const items = (Array.isArray(out.items) ? out.items : []).slice(0, BOOKING_IMPORT_MAX).map((it) => {
    const issues = Array.isArray(it.issues) ? [...it.issues] : [];
    const name = String(it.name || '').trim();
    // 分组优先取入参 group_name，回落解析出的工作表名 _sheet
    const group_name = String(it.group_name ?? it._sheet ?? '').trim().slice(0, 30);
    if (name) {
      const key = dupKey(group_name, name);
      if (seen.has(key)) issues.push('同组内存在同名资源（组内资源名不可重复）');
      seen.add(key);
      if (existing.has(key)) issues.push(group_name ? '该分组内已存在同名资源' : '项目内已存在同名资源');
    }
    try {
      normResourceBody(it.kind, { ...it, group_name }, project.default_approve_mode);
    } catch (e) {
      issues.push(e.message);
    }
    return {
      kind: it.kind,
      name,
      group_name,
      spec: String(it.spec || ''),
      quantity: it.quantity ?? '',
      unit: String(it.unit || ''),
      location: String(it.location || ''),
      capacity: it.capacity ?? '',
      equipment: Array.isArray(it.equipment) ? it.equipment : [],
      approve_mode: it.approve_mode || '',
      confidence: ['high', 'medium', 'low'].includes(it.confidence) ? it.confidence : 'medium',
      warnings: Array.isArray(it.warnings) ? it.warnings : [],
      reason: String(it.reason || ''),
      issues: [...new Set(issues)],
      _sheet: it._sheet || group_name,
      _sheet_index: Number.isInteger(Number(it._sheet_index)) ? Number(it._sheet_index) : 0,
      _row: Number(it._row || 0),
    };
  }).map((it) => ({ ...it, valid: it.issues.length === 0 }));
  const skipped = Array.isArray(out.skipped) ? out.skipped : [];
  // 分组摘要：与原表工作表一一对应，前端按组折叠展示/整组排除
  const groupMap = new Map();
  for (const it of items) {
    const key = it.group_name || '';
    if (!groupMap.has(key)) groupMap.set(key, { name: key, sheet_index: it._sheet_index, items: 0, invalid: 0, skipped: 0, excluded: false });
    const g = groupMap.get(key);
    g.items += 1;
    if (!it.valid) g.invalid += 1;
  }
  for (const s of skipped) {
    const key = String(s.sheet || '');
    if (!groupMap.has(key)) groupMap.set(key, { name: key, sheet_index: Number(s.sheet_index) || 0, items: 0, invalid: 0, skipped: 0, excluded: false });
    groupMap.get(key).skipped += 1;
  }
  // 解析器的 groups 覆盖全部工作表（含纯空 Sheet：无 item 也无 skipped），补齐 0 条分组，
  // 让前端标签与原表工作表一一对应；AI 通道不返回 groups 时保持按 items/skipped 重建的行为
  if (Array.isArray(out.groups)) {
    for (const pg of out.groups) {
      const key = String(pg.name || '');
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          name: key,
          sheet_index: Number.isInteger(Number(pg.sheet_index)) ? Number(pg.sheet_index) : 0,
          items: 0, invalid: 0, skipped: pg.skipped || 0, excluded: false,
        });
      }
    }
  }
  const groups = [...groupMap.values()].sort((a, b) => a.sheet_index - b.sheet_index);
  return {
    items,
    groups,
    skipped,
    warnings: Array.isArray(out.warnings) ? out.warnings : [],
    stats: {
      total: items.length,
      item: items.filter((x) => x.kind === 'item').length,
      space: items.filter((x) => x.kind === 'space').length,
      invalid: items.filter((x) => !x.valid).length,
      low_confidence: items.filter((x) => x.confidence === 'low').length,
      skipped: skipped.length,
      truncated: Boolean(out.truncated),
    },
  };
}

// 类型表单批量导入：任一坏行整体回滚，错误带行号
r.post('/projects/:id/resources/bulk', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const arr = req.body?.items;
  if (!Array.isArray(arr) || !arr.length) throw new HttpError(400, '导入内容为空（需要 items 数组）');
  if (arr.length > BOOKING_IMPORT_MAX) throw new HttpError(400, `一次最多导入 ${BOOKING_IMPORT_MAX} 条资源`);

  const norms = arr.map((x, i) => {
    try {
      const n = normResourceBody(x?.kind, x || {}, p.default_approve_mode);
      n._row = i + 1;
      return n;
    } catch (e) {
      throw new HttpError(e.status || 400, `第 ${i + 1} 行：${e.message}`);
    }
  });
  const created = tx(() => {
    const ins = db.prepare(
      `INSERT INTO booking_resource (project_id, kind, is_space, name, spec, location, group_name, capacity, quantity, unit, image, damaged_qty, usage_kind, allow_temporary, params, approve_mode, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    );
    const ids = [];
    for (const n of norms) {
      if (db.prepare('SELECT 1 FROM booking_resource WHERE project_id = ? AND group_name = ? AND name = ?').get(p.id, n.group_name, n.name))
        throw new HttpError(409, `第 ${n._row} 行：${n.group_name ? `分组「${n.group_name}」内` : '项目内'}已存在同名资源「${n.name}」`);
      const info = ins.run(p.id, n.kind, n.isSpace, n.name, n.spec, n.location, n.group_name, n.capacity, n.quantity, n.unit, n.image, n.damaged_qty, n.usage_kind, n.allow_temporary, n.params, n.approve_mode, req.user.id);
      ids.push(info.lastInsertRowid);
    }
    return ids;
  });
  publishBookingProject(p.id, 'resources-imported', created);
  res.status(201).json({ created: created.length, message: `已导入 ${created.length} 条资源` });
}));

// 表格导入模板下载（xlsx，仅表头；权限与 bulk 同）
r.get('/projects/:id/resources/import-template', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const kind = String(req.query.kind || '');
  const isMixedTpl = kind === 'mixed';
  if (!KINDS.has(kind) && !isMixedTpl) throw new HttpError(400, '资源类型不合法（物品资源/空间资源/混合）');
  const buf = buildBookingTemplate(kind);
  const fname = isMixedTpl ? '资源导入模板_混合.xlsx' : `资源导入模板_${kind === 'space' ? '空间' : '物品'}.xlsx`;
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="template.xlsx"; filename*=UTF-8''${encodeURIComponent(fname)}`);
  res.send(buf);
}));

// 表格文件解析（multipart；只解析不落库，预览核对后仍走 bulk）
r.post('/projects/:id/resources/parse-import', importMem, ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const kind = String(req.body?.kind || '');
  if (!KINDS.has(kind)) throw new HttpError(400, '资源类型不合法（物品资源/空间资源）');
  const file = req.file;
  if (!file) throw new HttpError(400, '未收到文件（字段名 file，multipart/form-data）');
  const ext = extname(basename(file.originalname || '')).slice(1).toLowerCase();
  let out;
  if (ext === 'xlsx' || ext === 'xls') out = recognizeBookingXlsx(kind, file.buffer);
  else if (ext === 'csv') out = recognizeBookingCsv(kind, file.buffer);
  else throw new HttpError(400, '仅支持 .xlsx/.xls/.csv 表格文件');
  res.json(out);
}), (err, req, res, next) => {
  // multer 超限在此转中文 413（BookingImportError 交下方统一中间件）
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: '文件过大（表格文件 ≤100MB）' });
    return res.status(400).json({ error: `上传失败：${err.message}` });
  }
  next(err);
});

// AI 混合表格解析（兼容旧入口；新前端使用 auto-parse）
r.post('/projects/:id/resources/ai-parse-import', importMem, ah(async (req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const mode = String(req.body?.mode || 'mixed');
  if (!['mixed', 'auto', 'item', 'space'].includes(mode)) throw new HttpError(400, '导入模式不合法');
  const file = req.file;
  if (!file) throw new HttpError(400, '未收到文件（字段名 file，multipart/form-data）');
  const ext = extname(basename(file.originalname || '')).slice(1).toLowerCase();
  if (!['xlsx', 'xls', 'csv'].includes(ext)) throw new HttpError(400, '仅支持 .xlsx/.xls/.csv 表格文件');

  let out;
  if (mode === 'mixed' || mode === 'auto') {
    out = await aiParseMixedBooking(file.buffer, ext);
  } else {
    out = ext === 'csv' ? recognizeBookingCsv(mode, file.buffer) : recognizeBookingXlsx(mode, file.buffer);
    out.items = (out.items || []).map((x) => ({ ...x, confidence: 'high', warnings: [] }));
    out.skipped = [];
    out.source = `rule_${mode}`;
  }

  res.json({ source: out.source || 'ai', ...enrichBookingImportItems(out, p) });
}), handleBookingImportUploadError);

// 统一资源表格导入：标准表格不走 AI；非标准表格才调用 AI。本接口只解析/校验，不直接落库。
r.post('/projects/:id/resources/auto-parse', importMem, ah(async (req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const file = req.file;
  if (!file) throw new HttpError(400, '未收到文件（字段名 file，multipart/form-data）');
  const ext = extname(basename(file.originalname || '')).slice(1).toLowerCase();
  if (!['xlsx', 'xls', 'csv'].includes(ext)) throw new HttpError(400, '仅支持 .xlsx/.xls/.csv 表格文件');

  const out = await autoParseMixedBooking(file.buffer, ext);
  const enriched = enrichBookingImportItems(out, p);
  const source = out.source || 'rules_fallback';
  const standard = source.startsWith('standard_');
  const can_auto_import = standard
    && !out.truncated
    && enriched.items.length > 0
    && enriched.skipped.length === 0
    && enriched.items.every((x) => x.valid && x.confidence === 'high');

  res.json({
    strategy: source,
    source,
    ai_used: Boolean(out.ai_used),
    can_auto_import: can_auto_import,
    ...enriched,
  });
}), handleBookingImportUploadError);

// 分组重命名：批量修改同项目下某分组的 group_name（多 Sheet 导入后的组名维护）
r.post('/projects/:id/resource-groups/rename', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const from = trim(req.body?.from);
  const to = trim(req.body?.to);
  if (!to || to.length > 30) throw new HttpError(400, '新分组名称不能为空且不超过 30 字');
  if (from === to) return res.json({ updated: 0, message: '分组名未变化' });
  const rows = db.prepare('SELECT id, name FROM booking_resource WHERE project_id = ? AND group_name = ?').all(p.id, from);
  if (!rows.length) throw new HttpError(404, '分组不存在或分组内已无资源');
  const clash = rows.find((x) => db.prepare(
    'SELECT 1 FROM booking_resource WHERE project_id = ? AND group_name = ? AND name = ? AND id IS NOT ?'
  ).get(p.id, to, x.name, x.id));
  if (clash) throw new HttpError(409, `目标分组内已存在同名资源「${clash.name}」，请先处理后再重命名`);
  const info = tx(() => db.prepare(
    "UPDATE booking_resource SET group_name = ?, update_time = datetime('now','localtime') WHERE project_id = ? AND group_name = ?"
  ).run(to, p.id, from));
  logAudit(req, 'booking-group-rename', to, { project: p.id, from, count: info.changes });
  publishBookingProject(p.id, 'resource-group-renamed', rows.map((x) => x.id));
  res.json({ updated: info.changes, message: `已重命名分组（${info.changes} 条资源）` });
}));

// 分组性质：批量设置组内全部物品资源为工具或一次性耗材。
r.put('/projects/:id/resource-groups/usage', ah((req, res) => {
  const p = getProject(req.params.id);
  if (!p) throw new HttpError(404, '项目不存在');
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以管理资源');
  const groupName = trim(req.body?.group_name);
  if (!groupName || groupName.length > 30) throw new HttpError(400, '分组名称不能为空且不超过 30 字');
  const usageKind = String(req.body?.usage_kind || '');
  if (!['tool', 'consumable'].includes(usageKind)) throw new HttpError(400, '物品用途类型不合法');
  const allowTemporary = usageKind === 'tool'
    && !(req.body?.allow_temporary === false || Number(req.body?.allow_temporary) === 0);
  const rows = db.prepare(
    "SELECT id, name FROM booking_resource WHERE project_id = ? AND group_name = ? AND is_space = 0 AND is_carrier = 0"
  ).all(p.id, groupName);
  if (!rows.length) throw new HttpError(404, '分组内没有物品资源');
  if (usageKind === 'consumable') {
    const ids = rows.map((x) => x.id);
    const active = db.prepare(
      `SELECT 1 FROM booking WHERE status IN ('pending','confirmed') AND resource_id IN (${ids.map(() => '?').join(',')}) LIMIT 1`
    ).get(...ids);
    if (active) throw new HttpError(409, '分组内仍有待审批或使用中的预约，不能统一改为一次性耗材');
  }
  const info = tx(() => db.prepare(
    `UPDATE booking_resource SET usage_kind = ?, allow_temporary = ?,
       public_use_enabled = CASE WHEN ? = 1 THEN public_use_enabled ELSE 0 END,
       update_time = datetime('now','localtime')
     WHERE project_id = ? AND group_name = ? AND is_space = 0 AND is_carrier = 0`
  ).run(usageKind, allowTemporary ? 1 : 0, allowTemporary && usageKind === 'tool' ? 1 : 0, p.id, groupName));
  logAudit(req, 'booking-group-usage', groupName, {
    project: p.id, usage_kind: usageKind, allow_temporary: allowTemporary, count: info.changes,
  });
  publishBookingProject(p.id, 'resource-group-updated', rows.map((x) => x.id));
  res.json({
    updated: info.changes,
    message: `已将分组内 ${info.changes} 项物品设为${usageKind === 'consumable' ? '一次性耗材' : '工具'}`,
  });
}));

r.post('/resources/:rid/public-qr', ah(async (req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs) throw new HttpError(404, '资源不存在');
  assertNotCarrier(rs);
  const p = getProject(rs.project_id);
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以生成资源二维码');
  if (!rs.is_space && ((rs.usage_kind || 'tool') !== 'tool' || !rs.allow_temporary)) {
    throw new HttpError(400, '只有允许临时借用的工具或空间可以开放游客扫码使用');
  }
  const enabled = req.body?.enabled === undefined
    ? true
    : !(req.body.enabled === false || Number(req.body.enabled) === 0);
  const fields = parsePublicFields(JSON.stringify(Array.isArray(req.body?.fields) ? req.body.fields : []));
  let token = rs.public_qr_token || '';
  if (enabled && (!token || req.body?.rotate === true)) token = randomBytes(18).toString('base64url');
  tx(() => db.prepare(
    `UPDATE booking_resource SET public_qr_token = ?, public_use_enabled = ?, public_form_fields = ?,
       update_time = datetime('now','localtime') WHERE id = ?`
  ).run(token || null, enabled ? 1 : 0, JSON.stringify(fields), rs.id));
  const url = token ? publicGuestUrl(token) : '';
  const qrDataUrl = enabled && url
    ? await QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: 'M' })
    : '';
  logAudit(req, 'booking-public-qr-update', `${p.name}/${rs.name}`, {
    resource_id: rs.id, enabled, fields, rotated: !!req.body?.rotate,
  });
  publishBookingProject(p.id, 'resource-qr-updated', [rs.id]);
  res.json({
    public_use_enabled: enabled,
    public_form_fields: fields,
    public_qr_token: token,
    public_url: url,
    qr_data_url: qrDataUrl,
    message: enabled ? '游客扫码入口已启用' : '游客扫码入口已关闭',
  });
}));

r.put('/resources/:rid', ah((req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs) throw new HttpError(404, '资源不存在');
  assertNotCarrier(rs);
  const p = getProject(rs.project_id);
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以修改资源');
  const b = req.body || {};

  const fields = [];
  const vals = [];
  if (b.name !== undefined) {
    const name = trim(b.name);
    if (!name || name.length > 30) throw new HttpError(400, '资源名称不合法（1–30 字）');
    const groupName = b.group_name !== undefined ? trim(b.group_name).slice(0, 30) : (rs.group_name || '');
    if (db.prepare('SELECT 1 FROM booking_resource WHERE project_id = ? AND group_name = ? AND name = ? AND id IS NOT ?').get(p.id, groupName, name, rs.id))
      throw new HttpError(409, groupName ? `分组「${groupName}」内已存在同名资源` : '同项目内已存在同名资源');
    fields.push('name = ?'); vals.push(name);
  }
  if (b.spec !== undefined) fields.push('spec = ?'), vals.push(trim(b.spec).slice(0, 40));
  if (b.location !== undefined) fields.push('location = ?'), vals.push(trim(b.location).slice(0, 60));
  if (b.group_name !== undefined) fields.push('group_name = ?'), vals.push(trim(b.group_name).slice(0, 30));
  if (b.approve_mode !== undefined) fields.push('approve_mode = ?'), vals.push(normMode(b.approve_mode, rs.approve_mode));
  // 物品/空间都可更新照片（空串=移除照片）
  if (b.image !== undefined) fields.push('image = ?'), vals.push(typeof b.image === 'string' ? b.image.slice(0, 400000) : '');

  if (rs.is_space) {
    if (b.capacity !== undefined) {
      const capacity = Number(b.capacity);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 9999) throw new HttpError(400, '容量须为 1–9999 的整数');
      shrinkCheck(rs, capacity, rs.quantity);
      fields.push('capacity = ?'); vals.push(capacity);
    }
    if (b.params?.equipment !== undefined || b.equipment !== undefined) {
      const list = (b.params?.equipment ?? b.equipment ?? []).map((x) => trim(x)).filter(Boolean).slice(0, 20);
      for (const e of list) if (e.length > 20) throw new HttpError(400, '单项设备名称过长（≤20 字）');
      fields.push('params = ?'); vals.push(JSON.stringify(list.length ? { equipment: list } : {}));
    }
  } else {
    if (b.quantity !== undefined) {
      const quantity = Number(b.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) throw new HttpError(400, '库存须为 1–9999 的整数');
      shrinkCheck(rs, rs.capacity, quantity);
      fields.push('quantity = ?'); vals.push(quantity);
    }
    if (b.unit !== undefined) fields.push('unit = ?'), vals.push(trim(b.unit).slice(0, 8));
    if (b.damaged_qty !== undefined) {
      const damaged = Number(b.damaged_qty);
      if (!Number.isInteger(damaged) || damaged < 0 || damaged > 9999) throw new HttpError(400, '损坏数量须为 0–9999 的整数');
      fields.push('damaged_qty = ?'); vals.push(damaged);
    }
    const currentUsage = rs.usage_kind || 'tool';
    const nextUsage = b.usage_kind === undefined ? currentUsage : String(b.usage_kind);
    if (!['tool', 'consumable'].includes(nextUsage)) throw new HttpError(400, '物品用途类型不合法');
    if (b.usage_kind !== undefined) {
      if (nextUsage !== currentUsage && nextUsage === 'consumable'
        && db.prepare("SELECT 1 FROM booking WHERE resource_id = ? AND status IN ('pending','confirmed') LIMIT 1").get(rs.id)) {
        throw new HttpError(409, '该资源仍有待审批或使用中的预约，不能改为一次性耗材');
      }
      fields.push('usage_kind = ?'); vals.push(nextUsage);
    }
    if (nextUsage === 'consumable') {
      fields.push('allow_temporary = 0');
      fields.push('public_use_enabled = 0');
    } else if (b.allow_temporary !== undefined) {
      const allowed = !(b.allow_temporary === false || Number(b.allow_temporary) === 0);
      fields.push('allow_temporary = ?'); vals.push(allowed ? 1 : 0);
      if (!allowed) fields.push('public_use_enabled = 0');
    }
  }
  if (!fields.length) return res.json({ resource: resourceOut(rs) });
  fields.push('update_time = datetime(\'now\',\'localtime\')');
  tx(() => db.prepare(`UPDATE booking_resource SET ${fields.join(', ')} WHERE id = ?`).run(...vals, rs.id));
  publishBookingProject(p.id, 'resource-updated', [rs.id]);
  res.json({ resource: resourceOut(getResource(rs.id)), message: '已保存' });
}));

// 一次性耗材直接使用：不建预约、不占时段、不需要归还，仅扣减累计消耗并留流水。
r.post('/resources/:rid/consume', ah((req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs) throw new HttpError(404, '资源不存在');
  assertNotCarrier(rs);
  const p = getProject(rs.project_id);
  requireViewProject(req, p);
  if (p.status === 'closed') throw new HttpError(403, '项目已关闭，暂时不能使用耗材');
  if (rs.status !== 'active') throw new HttpError(400, '资源已归档，不能使用');
  if (rs.is_space || (rs.usage_kind || 'tool') !== 'consumable') {
    throw new HttpError(400, '只有一次性耗材可以直接使用');
  }
  const qty = Number(req.body?.qty);
  const stock = resourceStock(rs);
  if (!Number.isInteger(qty) || qty < 1 || qty > stock) {
    throw new HttpError(400, stock ? `使用数量须为 1–${stock} 的整数` : '耗材库存已用完');
  }
  const actorName = displayNameOf(req.user);
  tx(() => {
    const upd = db.prepare(
      `UPDATE booking_resource SET consumed_qty = consumed_qty + ?, update_time = datetime('now','localtime')
       WHERE id = ? AND consumed_qty + ? <= quantity`
    ).run(qty, rs.id, qty);
    if (!upd.changes) throw new HttpError(409, '耗材库存已变化，请刷新后重试');
    db.prepare(
      'INSERT INTO booking_consumable_use (project_id, resource_id, user_id, user_name, qty) VALUES (?,?,?,?,?)'
    ).run(p.id, rs.id, req.user.id, actorName, qty);
  });
  logAudit(req, 'booking-consumable-use', `${p.name}/${rs.name}`, { resource_id: rs.id, qty });
  publishBookingProject(p.id, 'resource-consumed', [rs.id]);
  res.status(201).json({ resource: resourceOut(getResource(rs.id)), message: `已登记使用 ${qty} ${rs.unit || '件'}` });
}));

r.delete('/resources/:rid', ah((req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs) throw new HttpError(404, '资源不存在');
  assertNotCarrier(rs);
  const p = getProject(rs.project_id);
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以删除资源');
  const used = db.prepare('SELECT COUNT(*) AS n FROM booking WHERE resource_id = ?').get(rs.id).n;
  const consumed = db.prepare('SELECT COUNT(*) AS n FROM booking_consumable_use WHERE resource_id = ?').get(rs.id).n;
  if (used || consumed) throw new HttpError(409, '该资源已有预约或使用记录，不能删除，请改用归档');
  tx(() => db.prepare('DELETE FROM booking_resource WHERE id = ?').run(rs.id));
  publishBookingProject(p.id, 'resource-deleted', [rs.id]);
  res.json({ message: '资源已删除' });
}));

r.post('/resources/:rid/archive', ah((req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs) throw new HttpError(404, '资源不存在');
  assertNotCarrier(rs);
  const p = getProject(rs.project_id);
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以归档资源');
  tx(() => db.prepare("UPDATE booking_resource SET status = 'archived', update_time = datetime('now','localtime') WHERE id = ?").run(rs.id));
  publishBookingProject(p.id, 'resource-archived', [rs.id]);
  res.json({ resource: resourceOut(getResource(rs.id)), message: '已归档（不再接受新预约，历史预约保留）' });
}));

r.post('/resources/:rid/restore', ah((req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs) throw new HttpError(404, '资源不存在');
  const p = getProject(rs.project_id);
  if (!canManageProject(req, p)) throw new HttpError(403, '只有项目负责人可以恢复资源');
  tx(() => db.prepare("UPDATE booking_resource SET status = 'active', update_time = datetime('now','localtime') WHERE id = ?").run(rs.id));
  publishBookingProject(p.id, 'resource-restored', [rs.id]);
  res.json({ resource: resourceOut(getResource(rs.id)), message: '已恢复' });
}));

// ==================== 固定组队 ====================
function teamOut(t, req) {
  // owner_name/member.user_name 均为建队/改队时的署名快照（displayNameOf 文本），直接返回供前端原样渲染，
  // 不再 JOIN 当前 real_name —— 快照文本已是「真名（昵称）」，再组合一次会叠成双层。
  const members = db.prepare(
    `SELECT m.user_id, m.user_name
       FROM booking_team_member m
      WHERE m.team_id = ? ORDER BY m.ord, m.user_id`
  ).all(t.id);
  const p = getProject(t.project_id);
  return {
    id: t.id, project_id: t.project_id, name: t.name,
    owner_id: t.owner_id, owner_name: t.owner_name,
    create_time: t.create_time,
    members: members.map((m) => ({ user_id: m.user_id, user_name: m.user_name })),
    canManage: !!isSuperAdmin(req.user) || t.owner_id === req.user.id || canManageProject(req, p),
    isOwner: t.owner_id === req.user.id,
  };
}
// 成员 id 列表归一（不含队长本人；存在/未封禁/≤30）
function normMemberIds(ids, me, projectId) {
  const set = new Set();
  for (const x of ids || []) {
    const id = Number(x);
    if (Number.isInteger(id) && id > 0 && id !== me.id) set.add(id);
  }
  if (set.size > MAX_TEAM_MEMBERS) throw new HttpError(400, `每队最多 ${MAX_TEAM_MEMBERS} 名成员（不含队长）`);
  const list = [...set];
  if (!list.length) return [];
  const users = db.prepare(
    `SELECT id, username, nickname, real_name, status FROM user WHERE id IN (${list.map(() => '?').join(',')})`
  ).all(...list);
  if (users.length !== list.length) throw new HttpError(400, '成员中包含不存在的账号');
  if (users.some((u) => u.status === 1)) throw new HttpError(400, '成员中包含已封禁账号');
  // 不允许把同一项目别的队的成员？允许多队复用，不做排他
  return users.map((u) => ({ id: u.id, user_name: displayNameOf(u) }));
}

r.get('/projects/:id/teams', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const teams = db.prepare('SELECT * FROM booking_team WHERE project_id = ? ORDER BY id').all(p.id);
  res.json({ teams: teams.map((t) => teamOut(t, req)), canManage: canManageProject(req, p) });
}));

r.post('/projects/:id/teams', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const name = trim(req.body?.name);
  if (!name || name.length > 20) throw new HttpError(400, '队伍名称不合法（1–20 字）');
  if (db.prepare('SELECT 1 FROM booking_team WHERE project_id = ? AND name = ?').get(p.id, name))
    throw new HttpError(409, '本项目内已有同名队伍');
  const members = normMemberIds(req.body?.member_ids, req.user, p.id);

  const teamId = tx(() => {
    const info = db.prepare(
      'INSERT INTO booking_team (project_id, name, owner_id, owner_name) VALUES (?,?,?,?)'
    ).run(p.id, name, req.user.id, displayNameOf(req.user));
    const ins = db.prepare('INSERT INTO booking_team_member (team_id, user_id, user_name, ord) VALUES (?,?,?,?)');
    members.forEach((m, i) => ins.run(info.lastInsertRowid, m.id, m.user_name, i));
    return info.lastInsertRowid;
  });
  res.status(201).json({ team: teamOut(getTeam(teamId), req), message: '组队已创建' });
}));

r.put('/teams/:tid', ah((req, res) => {
  const t = getTeam(req.params.tid);
  if (!t) throw new HttpError(404, '队伍不存在');
  const p = getProject(t.project_id);
  if (!isSuperAdmin(req.user) && t.owner_id !== req.user.id && !canManageProject(req, p))
    throw new HttpError(403, '只有队长或项目负责人可以管理该组队');
  tx(() => {
    if (req.body?.name !== undefined) {
      const name = trim(req.body.name);
      if (!name || name.length > 20) throw new HttpError(400, '队伍名称不合法（1–20 字）');
      if (db.prepare('SELECT 1 FROM booking_team WHERE project_id = ? AND name = ? AND id IS NOT ?').get(t.project_id, name, t.id))
        throw new HttpError(409, '本项目内已有同名队伍');
      db.prepare('UPDATE booking_team SET name = ? WHERE id = ?').run(name, t.id);
    }
    if (Array.isArray(req.body?.member_ids)) {
      const members = normMemberIds(req.body.member_ids, req.user, t.project_id);
      db.prepare('DELETE FROM booking_team_member WHERE team_id = ?').run(t.id);
      const ins = db.prepare('INSERT INTO booking_team_member (team_id, user_id, user_name, ord) VALUES (?,?,?,?)');
      members.forEach((m, i) => ins.run(t.id, m.id, m.user_name, i));
    }
  });
  res.json({ team: teamOut(getTeam(t.id), req), message: '已保存（历史预约的参与人快照不变）' });
}));

r.delete('/teams/:tid', ah((req, res) => {
  const t = getTeam(req.params.tid);
  if (!t) throw new HttpError(404, '队伍不存在');
  const p = getProject(t.project_id);
  if (!isSuperAdmin(req.user) && t.owner_id !== req.user.id && !canManageProject(req, p))
    throw new HttpError(403, '只有队长或项目负责人可以删除该组队');
  // booking.team_id ON DELETE SET NULL 自动解绑，历史参与人快照保留
  tx(() => db.prepare('DELETE FROM booking_team WHERE id = ?').run(t.id));
  res.json({ message: '组队已删除（历史预约保留）' });
}));

// ==================== 预约 ====================
// user_name 是下单瞬间的署名快照（displayNameOf 文本），原样返回；avatar 仍取实时值
const participantRows = (bookingId) => db.prepare(
  `SELECT bp.user_id, bp.user_name, bp.is_booker, u.avatar
   FROM booking_participant bp LEFT JOIN user u ON u.id = bp.user_id
   WHERE bp.booking_id = ? ORDER BY bp.ord, bp.id`
).all(bookingId).map((x) => ({
  user_id: x.user_id, user_name: x.user_name,
  avatar: x.avatar || null, is_booker: !!x.is_booker,
}));

// fullImage：列表/我的预约不带原图（dataURL 最大 40 万字符），仅单条详情回原图
const bookingOut = (b, req, { fullImage = false } = {}) => {
  const rs = getResource(b.resource_id);
  const p = getProject(b.project_id);
  // booker_name/approver_name/cancel_by_name 均为落库署名快照（displayNameOf 文本），前端原样渲染即可，
  // 不再附实时 real_name —— 快照已含「真名（昵称）」，再与实时真名组合只会叠成双层。
  return {
    ...b,
    item_image: fullImage ? (b.item_image || '') : '',
    return_image: fullImage ? (b.return_image || '') : '',
    is_space: !!rs?.is_space, kind: rs?.kind, resource_name: rs?.name || '',
    resource_status: rs?.status, approve_mode: rs?.approve_mode,
    project_name: p?.name || '',
    participants: participantRows(b.id),
    mine: b.booker_id === req.user.id || participantRows(b.id).some((x) => x.user_id === req.user.id),
    perm: bookingPerm(b, req, p),
  };
};

const timelineBookingOut = (b, req) => ({
  id: b.id, resource_id: b.resource_id, start_time: b.start_time, end_time: b.end_time,
  qty: b.qty, headcount: b.headcount, status: b.status, source: b.source, team_id: b.team_id,
  use_mode: b.use_mode || 'scheduled', booker_id: b.booker_id, booker_name: b.booker_name,
  purpose: b.purpose || '',
  mine: b.booker_id === req.user.id || !!db.prepare(
    'SELECT 1 FROM booking_participant WHERE booking_id = ? AND user_id = ?'
  ).get(b.id, req.user.id),
  participants: participantRows(b.id),
});

function bookingPerm(b, req, p) {
  const manager = canManageProject(req, p || getProject(b.project_id));
  const active = b.status === 'pending' || b.status === 'confirmed';
  const mine = b.booker_id === req.user.id || !!db.prepare(
    'SELECT 1 FROM booking_participant WHERE booking_id = ? AND user_id = ?'
  ).get(b.id, req.user.id);
  return {
    canApprove: manager && b.status === 'pending' && (!!isSuperAdmin(req.user) || b.booker_id !== req.user.id),
    canReject: manager && b.status === 'pending' && (!!isSuperAdmin(req.user) || b.booker_id !== req.user.id),
    canCancel: active && (b.booker_id === req.user.id || manager),
    canComplete: b.status === 'confirmed' && (mine || manager),
    isManager: manager,
  };
}

// 核心建单事务（conflictsOnly=true 时只检不写，供实时校验端点复用）
function createBooking(req, p, body, { conflictsOnly = false, excludeId = 0 } = {}) {
  if (p.status === 'closed' && !conflictsOnly) throw new HttpError(403, '项目已关闭，不能新建预约');
  const rs = getResource(Number(body.resource_id));
  if (!rs || rs.project_id !== p.id) throw new HttpError(400, '资源不存在或不属于本项目');
  if (rs.status !== 'active' && !conflictsOnly) throw new HttpError(400, '资源已归档，不能预约');
  if (rs.is_carrier) throw new HttpError(400, '不能直接预约借用登记占位资源');
  if (!rs.is_space && (rs.usage_kind || 'tool') === 'consumable') {
    throw new HttpError(400, '一次性耗材无需预约，请直接使用');
  }

  const { start, end } = validateSlotWindow(body.start_time, body.end_time);
  const startStr = fmtSlot(start), endStr = fmtSlot(end);
  const part = normParticipants(p.id, body, req.user);
  const qty = rs.is_space ? 1 : Number(body.qty);
  const stock = resourceStock(rs);
  if (!rs.is_space && (!Number.isInteger(qty) || qty < 1 || qty > stock))
    throw new HttpError(400, stock ? `借用数量须为 1–${stock} 的整数` : '该资源库存已用完');
  if (rs.is_space && part.headcount > rs.capacity)
    throw new HttpError(400, `人数 ${part.headcount} 超过该空间容量 ${rs.capacity} 人`);
  const purpose = trim(body.purpose).slice(0, 200);

  const status = rs.approve_mode === 'first_come' ? 'confirmed' : 'pending';
  // 冲突检测 + 插入必须同一事务（BEGIN IMMEDIATE 已把写操作串行化，堵 TOCTOU）
  const bId = tx(() => {
    const conflicts = findConflicts(rs, startStr, endStr, qty, excludeId);
    if (conflicts.length) {
      const e = new HttpError(409, rs.is_space ? '该时段已被预约（空间同一时段只能一单）' : '该时段库存不足');
      e.conflicts = conflicts;
      throw e;
    }
    if (conflictsOnly) return 0;
    const info = db.prepare(
      `INSERT INTO booking (project_id, resource_id, start_time, end_time, qty, headcount, purpose,
         status, source, team_id, booker_id, booker_name, booker_student_no)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(p.id, rs.id, startStr, endStr, qty, part.headcount, purpose,
      status, part.source, part.team_id, req.user.id, displayNameOf(req.user), req.user.student_no || '');
    const insP = db.prepare('INSERT INTO booking_participant (booking_id, user_id, user_name, is_booker, ord) VALUES (?,?,?,?,?)');
    part.users.forEach((u, i) => insP.run(info.lastInsertRowid, u.id, u.user_name, u.id === req.user.id ? 1 : 0, i));
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(info.lastInsertRowid, 'created', req.user.id, displayNameOf(req.user), '');
    return info.lastInsertRowid;
  });
  if (conflictsOnly) {
    return { ok: true, conflicts: [], headcount: part.headcount, qty,
      would_status: status };
  }
  const b = getBooking(bId);
  logAudit(req, 'booking-create', `${p.name}/${rs.name}`, { booking_id: bId, status, start: startStr, end: endStr });
  publishBookingProject(p.id, 'booking-created', [rs.id], { booking_id: bId, status });

  // 通知（COMMIT 后）
  const link = bookingLink(p.id, b);
  const span = `${b.start_time} ~ ${b.end_time}`;
  if (status === 'pending') {
    // 待审批提醒发给全体负责人（主负责人 created_by + 协同负责人），提交者本人在名单内则不打扰自己
    const approverIds = [...new Set([p.created_by, ...managerIdSet(req, p.id)])]
      .filter((uid) => uid && uid !== req.user.id);
    if (approverIds.length) {
      notify(approverIds, `bk_submit_${bId}`, `📋 新预约待审批：${rs.name}`,
        `${b.booker_name} 申请预约 ${span}（${b.headcount} 人${rs.is_space ? '' : `，借 ${b.qty} ${rs.unit || '件'}`}）`, link,
        { title: rs.name, time: b.start_time, status: '待审批', remark: `${b.booker_name} 申请预约` },
        `packageOps/pages/booking/detail?id=${p.id}`);
    }
  } else {
    notify(part.users.filter((u) => u.id !== req.user.id).map((u) => u.id), `bk_confirm_${bId}`,
      `📅 预约已确认：${rs.name}`, `${b.booker_name} 预约了 ${span}，你在参与人名单中`, link,
      { title: rs.name, time: b.start_time, status: '已确认', remark: '你参与的预约已确认' },
      `packageOps/pages/booking/detail?id=${p.id}`);
  }
  return { booking: bookingOut(b, req), message: status === 'confirmed' ? '预约成功，已确认' : '已提交，待项目负责人审批' };
}

r.post('/projects/:id/conflicts', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const excludeId = Number(req.body?.exclude_id) || 0;
  const result = createBooking(req, p, req.body || {}, { conflictsOnly: true, excludeId });
  res.json(result);
}));

// 对台账中的具体资源即时借用：用户从资源卡片直接发起，不选时间，立即进入使用中。
r.post('/projects/:id/temporary-borrow', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  if (p.status === 'closed') throw new HttpError(403, '项目已关闭，暂时不能临时借用');
  const rs = getResource(Number(req.body?.resource_id));
  if (!rs || rs.project_id !== p.id) throw new HttpError(400, '资源不存在或不属于本项目');
  if (rs.status !== 'active') throw new HttpError(400, '资源已归档，不能借用');
  if (rs.is_carrier) throw new HttpError(400, '请从资源列表选择具体资源');
  if (!rs.is_space && (rs.usage_kind || 'tool') === 'consumable') {
    throw new HttpError(400, '一次性耗材无需借用，请直接使用');
  }
  if (!rs.is_space && !rs.allow_temporary) throw new HttpError(400, '该资源不允许临时借用');
  const qty = rs.is_space ? 1 : Number(req.body?.qty);
  const stock = resourceStock(rs);
  if (!rs.is_space && (!Number.isInteger(qty) || qty < 1 || qty > stock)) {
    throw new HttpError(400, stock ? `借用数量须为 1–${stock} 的整数` : '该资源库存已用完');
  }
  const conflicts = findCurrentConflicts(rs, qty);
  if (conflicts.length) {
    throw new HttpError(409, rs.is_space ? '该资源正在使用中，请使用完成后再借用' : '当前库存不足，请稍后再试');
  }
  const now = nowSlot();
  const purpose = trim(req.body?.purpose).slice(0, 200);
  const bId = tx(() => {
    const info = db.prepare(
      `INSERT INTO booking (project_id, resource_id, start_time, end_time, qty, headcount, purpose,
         status, use_mode, source, booker_id, booker_name, booker_student_no)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(p.id, rs.id, now, now, qty, 1, purpose, 'confirmed', 'temporary', 'solo',
      req.user.id, displayNameOf(req.user), req.user.student_no || '');
    db.prepare('INSERT INTO booking_participant (booking_id, user_id, user_name, is_booker, ord) VALUES (?,?,?,?,?)')
      .run(info.lastInsertRowid, req.user.id, displayNameOf(req.user), 1, 0);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(info.lastInsertRowid, 'created', req.user.id, displayNameOf(req.user), '临时借用，立即使用');
    return info.lastInsertRowid;
  });
  logAudit(req, 'booking-temporary-borrow', `${p.name}/${rs.name}`, { booking_id: bId, qty });
  publishBookingProject(p.id, 'temporary-borrowed', [rs.id], { booking_id: bId });
  res.status(201).json({
    booking: bookingOut(getBooking(bId), req),
    message: '临时借用成功，使用完成后请登记归还',
  });
}));

r.post('/projects/:id/bookings', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const out = createBooking(req, p, req.body || {});
  res.status(201).json(out);
}));

r.get('/projects/:id/bookings', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const where = ['b.project_id = ?'];
  const vals = [p.id];
  const from = String(req.query.from || '');
  const to = String(req.query.to || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) where.push('b.end_time > ?'), vals.push(`${from} 00:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) where.push('b.start_time < ?'), vals.push(`${to} 23:59`);
  if (req.query.resource_id) where.push('b.resource_id = ?'), vals.push(Number(req.query.resource_id));
  if (['pending', 'confirmed', 'completed', 'rejected', 'canceled'].includes(String(req.query.status)))
    where.push('b.status = ?'), vals.push(String(req.query.status));
  if (String(req.query.mine) === '1')
    where.push('(b.booker_id = ? OR EXISTS (SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?))'),
      vals.push(req.user.id, req.user.id);
  const q = trim(req.query.q).slice(0, 60);
  if (q) {
    const like = `%${q}%`;
    where.push(`(
      CAST(b.id AS TEXT) = ? OR br.name LIKE ? OR COALESCE(b.item_name, '') LIKE ?
      OR COALESCE(b.booker_name, '') LIKE ? OR COALESCE(b.booker_student_no, '') LIKE ?
      OR COALESCE(b.purpose, '') LIKE ?
      OR EXISTS (SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_name LIKE ?)
    )`);
    vals.push(q, like, like, like, like, like, like);
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.page_size, 10) || 50));
  const fromSql = 'FROM booking b LEFT JOIN booking_resource br ON br.id = b.resource_id';
  const total = db.prepare(`SELECT COUNT(*) AS n ${fromSql} WHERE ${where.join(' AND ')}`).get(...vals).n;
  const rows = db.prepare(
    `SELECT b.* ${fromSql} WHERE ${where.join(' AND ')}
      ORDER BY b.start_time DESC, b.id DESC LIMIT ? OFFSET ?`
  ).all(...vals, pageSize, (page - 1) * pageSize);
  res.json({
    bookings: rows.map((b) => bookingOut(b, req)),
    total, page, page_size: pageSize,
  });
}));

// 甘特数据：窗口 [from 07:00, from+days 日 22:00)；默认本周一起 7 天
r.get('/projects/:id/timeline', ah((req, res) => {
  const p = getProject(req.params.id);
  requireViewProject(req, p);
  const days = Math.min(14, Math.max(1, Number(req.query.days) || 7));
  let from = String(req.query.from || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    const n = new Date();
    const dow = (n.getDay() + 6) % 7; // 周一=0
    n.setDate(n.getDate() - dow);
    from = `${n.getFullYear()}-${p2(n.getMonth() + 1)}-${p2(n.getDate())}`;
  }
  const winStart = `${from} 07:00`;
  const endDate = parseSlot(`${from} 07:00`);
  endDate.setUTCDate(endDate.getUTCDate() + days);
  const winEnd = fmtSlot(endDate).slice(0, 10) + ' 22:00';

  const includeAll = String(req.query.all) === '1';
  let resources = db.prepare('SELECT * FROM booking_resource WHERE project_id = ? ORDER BY is_space DESC, kind, id').all(p.id);
  resources = resources.filter((x) => !x.is_carrier); // 借用登记占位资源不画进甘特
  resources = resources.filter((x) => x.is_space || (x.usage_kind || 'tool') !== 'consumable'); // 耗材不进入预约甘特
  if (!includeAll) resources = resources.filter((x) => x.status === 'active');

  const statusCond = includeAll ? '' : "AND b.status IN ('pending','confirmed')";
  const bookings = db.prepare(
    `SELECT b.* FROM booking b
      WHERE b.project_id = ? AND b.start_time < ? AND b.end_time > ?
        AND COALESCE(b.item_kind, '') = ''
        AND COALESCE(b.use_mode, 'scheduled') = 'scheduled' ${statusCond}
     ORDER BY b.start_time`
  ).all(p.id, winEnd, winStart).map((b) => timelineBookingOut(b, req));
  const occupancy = projectOccupancy(p.id);

  res.json({
    from, days, win_start: winStart, win_end: winEnd,
    slot_minutes: 30, open: '07:00', close: '22:00', slots_per_day: 30,
    resources: resources.map((rs) => withAvailability(rs, occupancy)),
    bookings,
    realtime: {
      server_now: occupancy.server_now,
      next_boundary_at: occupancy.next_boundary_at,
    },
  });
}));

// 单资源使用时间节点：只列正在使用和已经实际发生的预约/临时借用，不铺空白日期。
r.get('/resources/:rid/timeline', ah((req, res) => {
  const rs = getResource(req.params.rid);
  if (!rs || rs.is_carrier) throw new HttpError(404, '资源不存在');
  const p = getProject(rs.project_id);
  requireViewProject(req, p);
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(req.query.page_size, 10) || 20));
  const mode = ['scheduled', 'temporary'].includes(String(req.query.mode || '')) ? String(req.query.mode) : '';
  const now = nowSlot();
  const where = [
    'b.project_id = ?', 'b.resource_id = ?', "COALESCE(b.item_kind, '') = ''",
    `(b.status = 'completed' OR (
      b.status = 'confirmed'
      AND (COALESCE(b.use_mode, 'scheduled') = 'temporary' OR b.start_time <= ?)
    ))`,
  ];
  const vals = [p.id, rs.id, now];
  if (mode) {
    where.push("COALESCE(NULLIF(b.use_mode, ''), 'scheduled') = ?");
    vals.push(mode);
  }
  const total = db.prepare(
    `SELECT COUNT(*) AS n FROM booking b WHERE ${where.join(' AND ')}`
  ).get(...vals).n;
  const rows = db.prepare(
    `SELECT b.* FROM booking b
      WHERE ${where.join(' AND ')}
      ORDER BY CASE WHEN b.status = 'confirmed' THEN 0 ELSE 1 END,
               COALESCE(NULLIF(b.return_time, ''), b.start_time) DESC, b.id DESC
      LIMIT ? OFFSET ?`
  ).all(...vals, pageSize, (page - 1) * pageSize);
  const nodes = rows.map((b) => ({
    ...timelineBookingOut(b, req),
    usage_type: (b.use_mode || 'scheduled') === 'temporary' ? 'temporary' : 'scheduled',
    active: b.status === 'confirmed',
    event_time: b.return_time || b.start_time,
    return_time: b.return_time || '',
  }));
  const occupancy = projectOccupancy(p.id);
  res.json({
    resource: withAvailability(rs, occupancy),
    nodes,
    total, page, page_size: pageSize, has_more: page * pageSize < total, mode,
    realtime: {
      server_now: occupancy.server_now,
      next_boundary_at: occupancy.next_boundary_at,
    },
  });
}));

// /bookings/mine 必须在 /bookings/:id 之前
r.get('/bookings/mine', ah((req, res) => {
  const status = ['pending', 'confirmed', 'completed', 'rejected', 'canceled'].includes(String(req.query.status))
    ? String(req.query.status) : null;
  const where = [
    '(b.booker_id = ? OR EXISTS (SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?))',
  ];
  const vals = [req.user.id, req.user.id];
  if (status) where.push('b.status = ?'), vals.push(status);
  const from = String(req.query.from || '');
  const to = String(req.query.to || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) where.push('b.end_time > ?'), vals.push(`${from} 00:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) where.push('b.start_time < ?'), vals.push(`${to} 23:59`);
  const q = trim(req.query.q).slice(0, 60);
  if (q) {
    const like = `%${q}%`;
    where.push(`(
      CAST(b.id AS TEXT) = ? OR COALESCE(p.name, '') LIKE ? OR COALESCE(br.name, '') LIKE ?
      OR COALESCE(b.item_name, '') LIKE ? OR COALESCE(b.booker_name, '') LIKE ?
      OR COALESCE(b.booker_student_no, '') LIKE ? OR COALESCE(b.purpose, '') LIKE ?
    )`);
    vals.push(q, like, like, like, like, like, like);
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.page_size, 10) || 50));
  const fromSql = `FROM booking b
    LEFT JOIN booking_project p ON p.id = b.project_id
    LEFT JOIN booking_resource br ON br.id = b.resource_id`;
  const total = db.prepare(`SELECT COUNT(*) AS n ${fromSql} WHERE ${where.join(' AND ')}`).get(...vals).n;
  const rows = db.prepare(
    `SELECT b.* ${fromSql} WHERE ${where.join(' AND ')}
      ORDER BY b.start_time DESC, b.id DESC LIMIT ? OFFSET ?`
  ).all(...vals, pageSize, (page - 1) * pageSize);
  const summary = db.prepare(
    `SELECT
       SUM(CASE WHEN b.status IN ('pending','confirmed') THEN 1 ELSE 0 END) AS active,
       COUNT(*) AS involved
     FROM booking b
     WHERE (b.booker_id = ? OR EXISTS (
       SELECT 1 FROM booking_participant bp WHERE bp.booking_id = b.id AND bp.user_id = ?
     ))`
  ).get(req.user.id, req.user.id);
  res.json({
    bookings: rows.map((b) => bookingOut(b, req)),
    total, page, page_size: pageSize,
    summary: {
      active: Number(summary.active || 0),
      involved: Number(summary.involved || 0),
    },
  });
}));

r.get('/bookings/:id', ah((req, res) => {
  const b = getBooking(req.params.id);
  if (!b) throw new HttpError(404, '预约不存在');
  const p = getProject(b.project_id);
  // 借用记录管理员可跨项目打开登记行（全局记录页点开看原图）；其他单仍按项目可见性
  if (!canViewProject(req, p) && !(b.item_kind && hasAdminPerm(req.user, 'lab')))
    throw new HttpError(404, '预约不存在');
  // actor_name 为操作时的署名快照，原样返回
  const logs = db.prepare(
    `SELECT bl.* FROM booking_log bl
      WHERE bl.booking_id = ? ORDER BY bl.id`
  ).all(b.id);
  res.json({ booking: bookingOut(b, req, { fullImage: true }), logs });
}));

// 审批通过：事务内复检冲突（pending 期间可能有管理员直插/资源变化）
r.post('/bookings/:id/approve', ah((req, res) => {
  const b = getBooking(req.params.id);
  if (!b) throw new HttpError(404, '预约不存在');
  const p = getProject(b.project_id);
  if (!canManageProject(req, p)) throw new HttpError(404, '预约不存在');
  if (b.status !== 'pending') throw new HttpError(400, '该预约已结案，无需审批');
  if (b.booker_id === req.user.id && !isSuperAdmin(req.user)) throw new HttpError(403, '不能审批自己提交的预约');
  const rs = getResource(b.resource_id);

  tx(() => {
    const conflicts = findConflicts(rs, b.start_time, b.end_time, b.qty, b.id);
    if (conflicts.length) {
      throw new HttpError(409, '复检发现时段冲突（可能有已确认预约），请驳回或协调后再审');
    }
    db.prepare(
      `UPDATE booking SET status = 'confirmed', approver_id = ?, approver_name = ?, approve_time = datetime('now','localtime'),
         reject_reason = '', update_time = datetime('now','localtime') WHERE id = ?`
    ).run(req.user.id, displayNameOf(req.user), b.id);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(b.id, 'approved', req.user.id, displayNameOf(req.user), trim(req.body?.comment));
  });
  const fresh = getBooking(b.id);
  logAudit(req, 'booking-approve', `${p.name}/${rs.name}`, { booking_id: b.id });
  publishBookingProject(p.id, 'booking-approved', [rs.id], { booking_id: b.id });
  const link = bookingLink(p.id, b);
  notify(participantRows(b.id).map((x) => x.user_id).filter((uid) => uid !== req.user.id),
    `bk_approve_${b.id}`, `✅ 预约已通过：${rs.name}`,
    `${b.booker_name} 的预约 ${b.start_time} ~ ${b.end_time} 已通过审批`, link,
    { title: rs.name, time: b.start_time, status: '已通过', remark: '预约审批已通过' },
    `packageOps/pages/booking/detail?id=${p.id}`);
  res.json({ booking: bookingOut(fresh, req), message: '已通过' });
}));

r.post('/bookings/:id/reject', ah((req, res) => {
  const b = getBooking(req.params.id);
  if (!b) throw new HttpError(404, '预约不存在');
  const p = getProject(b.project_id);
  if (!canManageProject(req, p)) throw new HttpError(404, '预约不存在');
  if (b.status !== 'pending') throw new HttpError(400, '该预约已结案，无需审批');
  if (b.booker_id === req.user.id && !isSuperAdmin(req.user)) throw new HttpError(403, '不能审批自己提交的预约');
  const reason = trim(req.body?.reason);
  if (!reason) throw new HttpError(400, '驳回必须填写理由');
  if (reason.length > 200) throw new HttpError(400, '驳回理由过长（≤200 字）');
  const rs = getResource(b.resource_id);

  tx(() => {
    db.prepare(
      `UPDATE booking SET status = 'rejected', approver_id = ?, approver_name = ?, approve_time = datetime('now','localtime'),
         reject_reason = ?, update_time = datetime('now','localtime') WHERE id = ?`
    ).run(req.user.id, displayNameOf(req.user), reason, b.id);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(b.id, 'rejected', req.user.id, displayNameOf(req.user), reason);
  });
  logAudit(req, 'booking-reject', `${p.name}/${rs.name}`, { booking_id: b.id });
  publishBookingProject(p.id, 'booking-rejected', [rs.id], { booking_id: b.id });
  const link = bookingLink(p.id, b);
  notify(participantRows(b.id).map((x) => x.user_id).filter((uid) => uid !== req.user.id),
    `bk_reject_${b.id}`, `❌ 预约未通过：${rs.name}`,
    `${b.booker_name} 的预约 ${b.start_time} ~ ${b.end_time} 未通过：${reason}`, link,
    { title: rs.name, time: b.start_time, status: '已驳回', remark: reason },
    `packageOps/pages/booking/detail?id=${p.id}`);
  res.json({ booking: bookingOut(getBooking(b.id), req), message: '已驳回' });
}));

// 使用完成并登记归还：临时借用与长期预约共用。
// 完成后状态为 completed，立即退出冲突占用；归还照片可选，预约者/参与人/负责人均可提交。
r.post('/bookings/:id/complete', ah((req, res) => {
  const b = getBooking(req.params.id);
  if (!b) throw new HttpError(404, '预约不存在');
  const p = getProject(b.project_id);
  if (!canViewProject(req, p)) throw new HttpError(404, '预约不存在');
  if (b.status !== 'confirmed') throw new HttpError(400, '只有使用中的预约可以登记归还');
  const manager = canManageProject(req, p);
  const mine = b.booker_id === req.user.id || !!db.prepare(
    'SELECT 1 FROM booking_participant WHERE booking_id = ? AND user_id = ?'
  ).get(b.id, req.user.id);
  if (!mine && !manager) throw new HttpError(403, '只有预约参与者或项目负责人可以登记归还');
  const image = String(req.body?.return_image || '');
  if (image && !image.startsWith('data:image/')) throw new HttpError(400, '归还照片格式不正确');
  if (image.length > 400000) throw new HttpError(400, '归还照片过大，请重新拍摄');
  const thumb = String(req.body?.return_thumb || '');
  const returnThumb = image && thumb.startsWith('data:image/') && thumb.length <= 60000 ? thumb : '';
  const actorName = displayNameOf(req.user);
  const rs = getResource(b.resource_id);

  tx(() => {
    db.prepare(
      `UPDATE booking SET status = 'completed', return_image = ?, return_thumb = ?, return_time = datetime('now','localtime'),
         return_by_id = ?, return_by_name = ?, update_time = datetime('now','localtime') WHERE id = ?`
    ).run(image, returnThumb, req.user.id, actorName, b.id);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(b.id, 'completed', req.user.id, actorName, image ? '使用完成，已登记归还并上传照片' : '使用完成，已登记归还（未上传照片）');
  });
  logAudit(req, 'booking-complete', `${p.name}/${rs?.name || b.item_name || ''}`, {
    booking_id: b.id, temporary: !!b.item_kind,
  });
  publishBookingProject(p.id, 'booking-completed', rs ? [rs.id] : [], { booking_id: b.id });

  const link = bookingLink(p.id, b);
  const managerIds = [...new Set([p.created_by, ...managerIdSet(req, p.id)])]
    .filter((uid) => uid && uid !== req.user.id);
  if (managerIds.length) {
    notify(managerIds, `bk_complete_${b.id}`, `✅ 已登记归还：${rs?.name || b.item_name}`,
      `${actorName} 已完成「${rs?.name || b.item_name}」的归还登记`,
      link,
      { title: rs?.name || b.item_name, time: nowSlot(), status: '使用完成', remark: image ? '已上传归还照片' : '未上传归还照片' },
      `packageOps/pages/booking/detail?id=${p.id}`);
  }
  res.json({ booking: bookingOut(getBooking(b.id), req, { fullImage: true }), message: '使用完成，归还登记成功' });
}));

r.post('/bookings/:id/cancel', ah((req, res) => {
  const b = getBooking(req.params.id);
  if (!b) throw new HttpError(404, '预约不存在');
  const p = getProject(b.project_id);
  if (!canViewProject(req, p)) throw new HttpError(404, '预约不存在');
  if (['completed', 'rejected', 'canceled'].includes(b.status)) throw new HttpError(400, '该预约已结束，不能取消');
  const manager = canManageProject(req, p);
  if (b.booker_id !== req.user.id && !manager) throw new HttpError(403, '只有预约者或项目负责人可以取消');
  const forced = b.booker_id !== req.user.id && manager;
  // 预约者自己取消 confirmed 单：开始后不允许；负责人/管理员可随时强取消。
  // 借用登记是零时长记录（start=end=登记时刻），本人可随时取消
  if (!forced && !b.item_kind && b.status === 'confirmed' && nowSlot() >= b.start_time)
    throw new HttpError(400, '预约已开始，如需取消请联系项目负责人');
  const rs = getResource(b.resource_id);
  const actorName = displayNameOf(req.user);

  tx(() => {
    db.prepare(
      `UPDATE booking SET status = 'canceled', cancel_by_id = ?, cancel_by_name = ?, cancel_time = datetime('now','localtime'),
         update_time = datetime('now','localtime') WHERE id = ?`
    ).run(req.user.id, actorName, b.id);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(b.id, 'canceled', req.user.id, actorName, trim(req.body?.comment));
  });
  logAudit(req, forced ? 'booking-force-cancel' : 'booking-cancel', `${p.name}/${rs.name}`, { booking_id: b.id });
  publishBookingProject(p.id, 'booking-canceled', [rs.id], { booking_id: b.id, forced });
  const link = bookingLink(p.id, b);
  const others = participantRows(b.id).map((x) => x.user_id)
    .filter((uid) => uid !== req.user.id);
  notify(others, forced ? `bk_force_cancel_${b.id}` : `bk_cancel_${b.id}`,
    forced ? `🚫 预约被负责人取消：${rs.name}` : `🚫 预约已取消：${rs.name}`,
    forced
      ? `${actorName} 取消了 ${b.booker_name} 的预约 ${b.start_time} ~ ${b.end_time}`
      : `${b.booker_name} 取消了预约 ${b.start_time} ~ ${b.end_time}`,
    link,
    { title: rs.name, time: b.start_time, status: '已取消', remark: forced ? '负责人取消了预约' : '预约已取消' },
    `packageOps/pages/booking/detail?id=${p.id}`);
  res.json({ booking: bookingOut(getBooking(b.id), req), message: forced ? '已强制取消' : '预约已取消' });
}));

// ==================== 游客扫码临时使用（公开，不走登录与实名门禁） ====================
const publicRateBuckets = new Map();
function publicUseRateLimit(req, res, next) {
  const key = clientIp(req) || 'unknown';
  const now = Date.now();
  const bucket = publicRateBuckets.get(key);
  if (!bucket || now - bucket.start > 60_000) {
    publicRateBuckets.set(key, { start: now, count: 1 });
  } else {
    bucket.count += 1;
    if (bucket.count > 40) return res.status(429).json({ error: '操作过于频繁，请稍后再试' });
  }
  if (publicRateBuckets.size > 5000) {
    for (const [ip, item] of publicRateBuckets) {
      if (now - item.start > 120_000) publicRateBuckets.delete(ip);
    }
  }
  next();
}
publicBooking.use(optionalAuth);
publicBooking.use(publicUseRateLimit);

function getPublicResource(token) {
  const row = db.prepare(
    `SELECT rs.*, p.name AS project_name, p.status AS project_status, p.default_approve_mode
     FROM booking_resource rs JOIN booking_project p ON p.id = rs.project_id
     WHERE rs.public_qr_token = ? AND rs.public_use_enabled = 1 AND rs.is_carrier = 0`
  ).get(String(token || ''));
  if (!row || row.status !== 'active' || row.project_status !== 'open') return null;
  if (!row.is_space && ((row.usage_kind || 'tool') !== 'tool' || !row.allow_temporary)) return null;
  return row;
}
function publicResourceOut(rs) {
  const occupancy = projectOccupancy(rs.project_id);
  const live = withAvailability(rs, occupancy);
  const publicBooking = (b) => (b ? {
    status: b.status, use_mode: b.use_mode,
    start_time: b.start_time, end_time: b.end_time,
  } : null);
  return {
    project_id: rs.project_id,
    project_name: rs.project_name,
    resource_id: rs.id,
    name: rs.name,
    spec: rs.spec || '',
    location: rs.location || '',
    unit: rs.unit || '件',
    is_space: !!rs.is_space,
    quantity: rs.quantity,
    available_qty: live.available_qty,
    current_available: live.current_available,
    current_status: live.current_status,
    current_booking: publicBooking(live.current_booking),
    next_booking: publicBooking(live.next_booking),
    form_fields: parsePublicFields(rs.public_form_fields),
    expire_hours: GUEST_USE_HOURS,
  };
}
function publicGuestBookingOut(b, rs, token = '') {
  return {
    id: b.id,
    project_id: b.project_id,
    resource_id: b.resource_id,
    resource_name: rs?.name || '',
    guest_name: b.booker_name,
    guest_student_no: b.booker_student_no || '',
    qty: b.qty,
    status: b.status,
    start_time: b.start_time,
    expire_time: b.guest_expire_time || '',
    return_time: b.return_time || '',
    session_token: token || b.guest_session_token || '',
  };
}
function normalizeGuest(body) {
  return {
    name: trim(body?.name).slice(0, 30),
    studentNo: trim(body?.student_no).slice(0, 40),
    phone: trim(body?.phone).slice(0, 30),
    org: trim(body?.org).slice(0, 60),
    purpose: trim(body?.purpose).slice(0, 200),
    sessionToken: trim(body?.guest_session_token).slice(0, 128),
  };
}
function requireGuestIdentity(body) {
  const guest = normalizeGuest(body);
  if (!guest.name || !guest.studentNo) throw new HttpError(400, '姓名和学号必填');
  return guest;
}
function findActiveGuestBooking(rs, body) {
  const guest = requireGuestIdentity(body);
  if (guest.sessionToken) {
    const byToken = db.prepare(
      `SELECT * FROM booking WHERE resource_id = ? AND source = 'guest'
        AND status = 'confirmed' AND guest_session_token = ? LIMIT 1`
    ).get(rs.id, guest.sessionToken);
    if (byToken) return { booking: byToken, guest };
  }
  const byIdentity = db.prepare(
    `SELECT * FROM booking WHERE resource_id = ? AND source = 'guest'
      AND status = 'confirmed' AND booker_name = ? AND booker_student_no = ?
      ORDER BY id DESC LIMIT 1`
  ).get(rs.id, guest.name, guest.studentNo);
  return byIdentity ? { booking: byIdentity, guest } : null;
}
function notifyGuestManagers(rs, booking, action, actorName) {
  const ids = [...new Set([
    rs.created_by,
    ...db.prepare('SELECT user_id FROM booking_project_manager WHERE project_id = ?').all(rs.project_id).map((x) => x.user_id),
  ])].filter(Boolean);
  if (!ids.length) return;
  notify(ids, `bk_guest_${action}_${booking.id}`,
    action === 'start' ? `📱 游客开始使用：${rs.name}` : `✅ 游客已结束使用：${rs.name}`,
    `${actorName}（学号 ${booking.booker_student_no}）${action === 'start' ? '开始使用' : '已完成使用'}「${rs.name}」`,
    `/booking/${rs.project_id}?bid=${booking.id}`,
    null, null);
}

publicBooking.get('/resource-use/:token', ah((req, res) => {
  const rs = getPublicResource(req.params.token);
  if (!rs) throw new HttpError(404, '二维码已失效或该资源暂不开放临时使用');
  res.set('Cache-Control', 'no-store');
  res.json({
    resource: publicResourceOut(rs),
    authenticated: !!req.user,
    redirect: req.user ? `/booking/${rs.project_id}?resource=${rs.id}&use=1` : '',
  });
}));

publicBooking.post('/resource-use/:token/start', ah((req, res) => {
  const rs = getPublicResource(req.params.token);
  if (!rs) throw new HttpError(404, '二维码已失效或该资源暂不开放临时使用');
  if (req.user) {
    return res.status(409).json({
      code: 'USE_AUTHENTICATED_FLOW',
      error: '你已登录，请按网站预约/借用规则办理',
      redirect: `/booking/${rs.project_id}?resource=${rs.id}&use=1`,
    });
  }
  const guest = requireGuestIdentity(req.body);
  const registered = db.prepare(
    'SELECT id FROM user WHERE status != 1 AND real_name = ? AND student_no = ? LIMIT 1'
  ).get(guest.name, guest.studentNo);
  if (registered) {
    return res.status(409).json({
      code: 'REGISTERED_USER_USE_LOGIN',
      error: '该姓名和学号对应网站用户，请登录后使用网站预约/借用',
      redirect: `/login?redirect=${encodeURIComponent(`/booking/${rs.project_id}?resource=${rs.id}&use=1`)}`,
    });
  }
  const qty = rs.is_space ? 1 : Number(req.body?.qty || 1);
  const stock = resourceStock(rs);
  if (!rs.is_space && (!Number.isInteger(qty) || qty < 1 || qty > stock)) {
    throw new HttpError(400, stock ? `使用数量须为 1–${stock} 的整数` : '该资源暂无可使用库存');
  }
  const fields = new Set(parsePublicFields(rs.public_form_fields));
  const phone = fields.has('phone') ? guest.phone : '';
  const org = fields.has('org') ? guest.org : '';
  const purpose = fields.has('purpose') ? guest.purpose : '';
  const sessionToken = randomBytes(24).toString('base64url');
  const expireTime = guestExpireSlot();
  const now = nowSlot();
  let bookingId = 0;
  tx(() => {
    if (db.prepare(
      `SELECT 1 FROM booking WHERE resource_id = ? AND source = 'guest'
        AND status = 'confirmed' AND booker_name = ? AND booker_student_no = ? LIMIT 1`
    ).get(rs.id, guest.name, guest.studentNo)) {
      throw new HttpError(409, '你已有进行中的使用记录，请再次扫码后填写相同姓名和学号完成使用');
    }
    const conflicts = findCurrentConflicts(rs, qty);
    if (conflicts.length) {
      throw new HttpError(409, rs.is_space ? '该资源正在使用中，请稍后再试' : '当前库存不足，请稍后再试');
    }
    const info = db.prepare(
      `INSERT INTO booking (
         project_id, resource_id, start_time, end_time, qty, headcount, purpose, status, use_mode, source,
         booker_id, booker_name, booker_student_no, guest_session_token, guest_phone, guest_org,
         guest_ip, guest_user_agent, guest_expire_time
       ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      rs.project_id, rs.id, now, now, qty, 1, purpose, 'confirmed', 'temporary', 'guest',
      null, guest.name, guest.studentNo, sessionToken, phone, org,
      clientIp(req), String(req.headers['user-agent'] || '').slice(0, 300), expireTime,
    );
    bookingId = Number(info.lastInsertRowid);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(bookingId, 'created', null, guest.name, '游客扫码临时使用');
  });
  const booking = getBooking(bookingId);
  logAudit(req, 'booking-guest-start', `${rs.project_name}/${rs.name}`, {
    booking_id: bookingId, student_no: guest.studentNo, qty,
  });
  publishBookingProject(rs.project_id, 'guest-use-started', [rs.id], { booking_id: bookingId });
  notifyGuestManagers(rs, booking, 'start', guest.name);
  res.status(201).json({
    booking: publicGuestBookingOut(booking, rs, sessionToken),
    message: '临时使用已开始，使用完成后请再次扫描二维码',
  });
}));

publicBooking.post('/resource-use/:token/lookup', ah((req, res) => {
  const rs = getPublicResource(req.params.token);
  if (!rs) throw new HttpError(404, '二维码已失效或该资源暂不开放临时使用');
  const found = findActiveGuestBooking(rs, req.body);
  if (!found) throw new HttpError(404, '未找到匹配的进行中使用记录，请核对姓名和学号');
  res.json({ booking: publicGuestBookingOut(found.booking, rs, found.booking.guest_session_token) });
}));

publicBooking.post('/resource-use/:token/complete', ah((req, res) => {
  const rs = getPublicResource(req.params.token);
  if (!rs) throw new HttpError(404, '二维码已失效或该资源暂不开放临时使用');
  const found = findActiveGuestBooking(rs, req.body);
  if (!found) throw new HttpError(404, '未找到匹配的进行中使用记录，请核对姓名和学号');
  const image = String(req.body?.return_image || '');
  if (image && !image.startsWith('data:image/')) throw new HttpError(400, '照片格式不正确');
  if (image.length > 400000) throw new HttpError(400, '照片过大，请重新拍摄');
  const thumb = String(req.body?.return_thumb || '');
  const returnThumb = image && thumb.startsWith('data:image/') && thumb.length <= 60000 ? thumb : '';
  tx(() => {
    db.prepare(
      `UPDATE booking SET status = 'completed', return_image = ?, return_thumb = ?,
         return_time = datetime('now','localtime'), return_by_name = ?, update_time = datetime('now','localtime')
       WHERE id = ? AND status = 'confirmed'`
    ).run(image, returnThumb, found.guest.name, found.booking.id);
    db.prepare('INSERT INTO booking_log (booking_id, action, actor_id, actor_name, comment) VALUES (?,?,?,?,?)')
      .run(found.booking.id, 'completed', null, found.guest.name,
        image ? '游客扫码完成使用并上传照片' : '游客扫码完成使用（未上传照片）');
  });
  const booking = getBooking(found.booking.id);
  logAudit(req, 'booking-guest-complete', `${rs.project_name}/${rs.name}`, {
    booking_id: booking.id, student_no: booking.booker_student_no,
  });
  publishBookingProject(rs.project_id, 'guest-use-completed', [rs.id], { booking_id: booking.id });
  notifyGuestManagers(rs, booking, 'complete', found.guest.name);
  res.json({
    booking: publicGuestBookingOut(booking, rs, booking.guest_session_token),
    message: '使用已完成，感谢登记',
  });
}));

// HttpError → JSON（含冲突明细，供前端格条标红；其余交 server.js 全局兜底）
r.use((err, req, res, next) => {
  if (err instanceof BookingImportError) return res.status(400).json({ error: err.message });
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.conflicts ? { conflicts: err.conflicts } : {}) });
  }
  next(err);
});
publicBooking.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code });
  next(err);
});

export default r;
export { publicBooking };
