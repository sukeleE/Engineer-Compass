// 报销整理模块路由（挂载 /api/expense）：
// 身份三层 —— owner（登录且是项目负责人）/ member（X-Claim-Token 认领，token 仅走请求头，
//   永不进 URL/query —— access_log 会记录 originalUrl）/ guest（code 即钥匙，只读）
// 负责人可能同时是队员（expense_member.is_owner=1 条目）：登录即占用该队员身份 ——
//   identity owner 分支带 member=自己条目、他人 claim 该名 403（防伪冒）、录入自己费用归属此名
// 路由顺序：开放组 /o/:code… 全部先声明；owner 组 /:id… 后声明（数值守卫 + authRequired）
// 文件落盘 backend/uploads/expense/{code}/{rowId}/{slot}/，DB 只存元数据
import { Router } from 'express';
import multer from 'multer';
import { mkdirSync, existsSync, readFileSync, rmSync, unlinkSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import db from '../db/database.js';
import { authRequired, optionalAuth, logAudit, genInviteCode, realNameRequired, displayNameOf } from './middleware.js';

// 负责人本人的账号别名集合：真实姓名 / 昵称 / 用户名 / 「真名（昵称）」任一命中即视为本人
// （花名册姓名是自由文本，负责人可在实名后用组合名给自己记账/入册）
const selfAliases = (u) => new Set(
  [u?.username, u?.nickname, u?.real_name, displayNameOf(u)].filter(Boolean).map((x) => String(x).trim())
);
import {
  CAT_KEYS, SLOTS, safeParseData, sanitizeName, mimeByExt, isInlineMime, catMeta,
  categoriesOfProject, categoryOf, fieldsOfCategory, normalizeExpenseTemplate, expenseTemplateOfProject,
  normDataForCategory, slotsOfCategory, sumMoneyForCategory,
} from '../lib/expenseMeta.js';
import { buildZip } from '../lib/zipStore.js';
import { buildExpenseWorkbook } from '../lib/expenseExcel.js';
import { ExpenseRosterImportError, autoParseExpenseRosterWorkbook, normalizeRosterTeams } from '../lib/expenseRosterImport.js';
import { callVision, callVisionText, VisionError } from '../lib/vision.js';
import { pdfToRecognizeInput, PdfInputError, textUsable } from '../lib/pdfDoc.js';
import { callGlmOcr, OcrError } from '../lib/ocr.js';
import { callDeepSeek } from './ai.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const EXPENSE_ROOT = join(__dirname, '..', 'uploads', 'expense');
const MAX_FILE = 25 * 1024 * 1024;                                       // 单附件 ≤25MB（发票 PDF/截图够用）
const QUOTA = Number(process.env.EXPENSE_PROJECT_QUOTA) || 3 * 1024 * 1024 * 1024; // 每项目附件软配额 3GB（env 可调）
mkdirSync(EXPENSE_ROOT, { recursive: true });

const r = Router();
const intParam = (v) => { const n = Number(v); return Number.isInteger(n) ? n : null; };
const dirs = {
  row: (code, rid) => join(EXPENSE_ROOT, String(code), String(rid)),
  slot: (code, rid, slot) => join(EXPENSE_ROOT, String(code), String(rid), String(slot)),
};
const rmDir = (p) => { try { rmSync(p, { recursive: true, force: true }); } catch {} };
const unlinkQuiet = (p) => { try { if (existsSync(p)) unlinkSync(p); } catch {} };

const safeInt = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0);

// ==================== 开放组：/o/:code（code 即邀请码，可匿名只读） ====================
const o = Router();
o.use(optionalAuth);

// 项目 + 请求身份
function loadProject(code) {
  const p = db.prepare('SELECT * FROM expense_project WHERE code = ?').get(String(code || ''));
  return p || null;
}
// 负责人本人的队员身份（is_owner 条目：负责人可能同时是队员——登录即占用，无 claim token）
function selfMember(p, user = null) {
  const primary = db.prepare('SELECT * FROM expense_member WHERE project_id = ? AND is_owner = 1').get(p.id);
  if (primary || !user) return primary || null;
  const names = [...selfAliases(user)].filter(Boolean);
  if (!names.length) return null;
  return db.prepare(
    `SELECT * FROM expense_member WHERE project_id = ? AND name IN (${names.map(() => '?').join(',')}) LIMIT 1`
  ).get(p.id, ...names) || null;
}
function projectManagerRow(p, userId) {
  if (!userId) return null;
  return db.prepare('SELECT * FROM expense_project_manager WHERE project_id = ? AND user_id = ?')
    .get(p.id, Number(userId)) || null;
}
function isProjectManager(p, userId) {
  return !!userId && (String(p.owner) === String(userId) || !!projectManagerRow(p, userId));
}
function managersOf(p) {
  const owner = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.real_name, u.avatar
       FROM user u WHERE u.id = CAST(? AS INTEGER)`
  ).get(p.owner);
  const rows = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.real_name, u.avatar, m.create_time
       FROM expense_project_manager m JOIN user u ON u.id = m.user_id
      WHERE m.project_id = ? ORDER BY m.id`
  ).all(p.id);
  return [
    ...(owner ? [{ ...owner, is_primary: true, display_name: displayNameOf(owner), create_time: p.create_time }] : []),
    ...rows.map((u) => ({ ...u, is_primary: false, display_name: displayNameOf(u) })),
  ];
}
function identity(req, p) {
  // 主负责人和共同负责人统一使用 owner 管理态；isPrimary 仅用于负责人列表/删除项目等主负责人专属操作。
  if (req.user && isProjectManager(p, req.user.id)) {
    return {
      role: 'owner',
      member: selfMember(p, req.user),
      userId: Number(req.user.id),
      isPrimary: String(req.user.id) === String(p.owner),
    };
  }
  const tok = String(req.headers['x-claim-token'] || '');
  if (tok && tok.length <= 128) {
    const m = db.prepare(
      `SELECT m.*, t.name AS team_name FROM expense_member m
       JOIN expense_team t ON t.id = m.team_id
       WHERE m.claim_token = ? AND t.project_id = ?`
    ).get(tok, p.id);
    if (m) return { role: 'member', member: m, userId: req.user ? Number(req.user.id) : null, isPrimary: false };
  }
  return { role: 'guest', member: null, userId: req.user ? Number(req.user.id) : null, isPrimary: false };
}
// member 可写行校验：返回 null=放行，否则 {status,error}
// 2026-09-06 收紧（第三波）：成员只能新增/改/删/传附件「自己名下」的行 —— 队伍行与项目级行
//   （team_id 空=全项目统一支付）一视同仁：出钱人=行归属人，各人自理各人的账；
//   本队队友行、公用（"队伍"）行、跨队行、他人名下项目级行一律仅负责人可动（他人已填的费用信息非负责人不可删改）。
//   项目内姓名唯一（新增/改名 409），owner_name 即精确归属，无重名歧义。
//   403 优先级：owner 放行 → guest 先认领 → closed 成员只读 → 非本人名下（队级/项目级统一拦截）
function rowWriteError(ctx, p, row) {
  if (ctx.role === 'owner') return null;
  if (ctx.role === 'guest') return { status: 403, error: '请先认领你的身份（打开链接后选自己姓名）' };
  if (String(p.status) !== 'open') return { status: 403, error: '该项目已截止填报，如需修改请联系负责人' };
  if (row && String(row.owner_name) !== String(ctx.member.name)) {
    return { status: 403, error: '只能操作自己名下的记录 —— 他人已填的费用信息仅负责人可删改（代垫付/公用开销/纠错请联系负责人）' };
  }
  return null;
}
// 审计（匿名成员动作 user 字段为空照记，detail 带 code 便于排查）
const audit = (req, action, target, detail) => logAudit(req, action, target, { code: req.params.code, ...(detail || {}) });

function rowOut(row, atts = []) {
  return { id: row.id, team_id: row.team_id, category: row.category, owner_name: row.owner_name,
           data: safeParseData(row.data), update_time: row.update_time, atts };
}
function attsOf(rowId) {
  return db.prepare('SELECT id, row_id, slot, orig_name, mime, size, create_time FROM expense_attach WHERE row_id = ? ORDER BY id').all(rowId);
}

// 完整只读 payload（owner 工具列表页复用）；ctx = identity() 返回值 {role, member}
function projectPayload(code, ctx = null) {
  const p = loadProject(code);
  if (!p) return null;
  const template = expenseTemplateOfProject(p);
  const categories = template.categories;
  const teams = db.prepare(
    'SELECT id, name, ord, leader_user_id, leader_name FROM expense_team WHERE project_id = ? ORDER BY ord, id'
  ).all(p.id);
  const members = db.prepare('SELECT * FROM expense_member WHERE project_id = ? ORDER BY ord, id').all(p.id);
  const rows = db.prepare('SELECT * FROM expense_row WHERE project_id = ? ORDER BY id').all(p.id);
  const atts = db.prepare('SELECT * FROM expense_attach WHERE project_id = ? ORDER BY id').all(p.id);
  const attsByRow = new Map();
  for (const a of atts) {
    if (!attsByRow.has(a.row_id)) attsByRow.set(a.row_id, []);
    attsByRow.get(a.row_id).push({ id: a.id, slot: a.slot, orig_name: a.orig_name, mime: a.mime, size: a.size, create_time: a.create_time });
  }
  const perMember = new Map();
  for (const x of rows) perMember.set(x.owner_name, (perMember.get(x.owner_name) || 0) + 1);
  return {
    project: {
      id: p.id, name: p.name, event: p.event, code: p.code, status: p.status,
      allow_member_teams: !!p.allow_member_teams, template, create_time: p.create_time,
    },
    categories,
    me: {
      role: ctx?.role || 'guest',
      member: ctx?.member || null,
      isPrimary: !!ctx?.isPrimary,
      canManage: (ctx?.role || 'guest') === 'owner',
    },
    managers: managersOf(p),
    teams: teams.map((team) => ({
      ...team,
      leader_name: team.leader_name || '',
      isLeader: !!(ctx?.userId && Number(team.leader_user_id) === Number(ctx.userId)),
      canManage: (ctx?.role || 'guest') === 'owner',
      canAddMember: (ctx?.role || 'guest') === 'owner'
        || !!(ctx?.userId && Number(team.leader_user_id) === Number(ctx.userId)),
    })),
    members: members.map((m) => ({
      id: m.id, team_id: m.team_id, name: m.name,
      isOwner: !!m.is_owner,           // 负责人本人的队员身份（登录占用、不可认领）
      claimed: !!(m.claim_token || m.is_owner), // is_owner 条目恒为已认领（占用权=负责人登录态）
      rowCount: perMember.get(m.name) || 0,
      me: !!(ctx && ctx.member && m.id === ctx.member.id),
    })),
    rows: rows.map((x) => rowOut(x, attsByRow.get(x.id) || [])),
  };
}

// GET /o/:code —— 完整只读快照（含认领态与文件元数据）
o.get('/:code', (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在，请核对链接或联系负责人' });
  const ctx = identity(req, p);
  res.json(projectPayload(p.code, ctx));
});

// POST /o/:code/claim —— 认领身份：一个账户（X-Claim-Token，浏览器存 expense_claim_{code}）在同一项目内只占一个名字。
// 已认领者再 claim 他人 = 换名：事务内释放旧行、目标行复用同一 token（前端存储无需变）；全新设备首认领发新 token。
// 跨项目互不影响（token 按项目行查询，属别的项目的 token 在此视为无身份）。
o.post('/:code/claim', (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在' });
  const name = String((req.body || {}).name || '').trim().slice(0, 20);
  if (!name) return res.status(400).json({ error: '请填写姓名' });
  const m = db.prepare('SELECT * FROM expense_member WHERE project_id = ? AND name = ?').get(p.id, name);
  if (!m) return res.status(404).json({ error: '名单里没有这个名字，请检查姓名或联系负责人添加' });
  // 负责人本人的队员身份：登录即占用（identity owner 分支），无需也绝不能由队员认领/代领 —— 防伪冒其名下记录
  if (m.is_owner) {
    return res.status(403).json({ error: `「${name}」是负责人本人的队员身份（负责人登录即可填报自己费用），队员不能认领或代领；你的开销请认领自己的姓名` });
  }
  if (m.claim_token) {
    const mine = String(req.headers['x-claim-token'] || '') === String(m.claim_token);
    return res.status(409).json({ error: mine ? `你已经认领「${name}」了` : `「${name}」已被他人认领（若认领错了或重复姓名，找负责人重置或区分）` });
  }
  const curTok = String(req.headers['x-claim-token'] || '');
  const old = curTok ? db.prepare('SELECT * FROM expense_member WHERE project_id = ? AND claim_token = ?').get(p.id, curTok) : null;
  if (old) {
    // 换名：释放旧名字 → 认领新名字（同一 token 复用，原设备身份不间断）
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE expense_member SET claim_token = NULL, claim_at = NULL WHERE id = ?').run(old.id);
      db.prepare("UPDATE expense_member SET claim_token = ?, claim_at = datetime('now','localtime') WHERE id = ?").run(curTok, m.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    audit(req, 'expense-claim-switch', m.name, { mid: m.id, fromMid: old.id, fromName: old.name });
    res.status(201).json({ token: curTok, member: { id: m.id, team_id: m.team_id, name: m.name }, switchedFrom: old.name });
    return;
  }
  const token = randomBytes(16).toString('hex');
  db.prepare("UPDATE expense_member SET claim_token = ?, claim_at = datetime('now','localtime') WHERE id = ?").run(token, m.id);
  audit(req, 'expense-claim', m.name, { mid: m.id });
  res.status(201).json({ token, member: { id: m.id, team_id: m.team_id, name: m.name } });
});

// POST /o/:code/release —— 放弃认领（换身份入口：先放弃才能认领别的名字；负责人本人的身份不可放弃）
o.post('/:code/release', (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在' });
  const tok = String(req.headers['x-claim-token'] || '');
  if (!tok) return res.status(400).json({ error: '未认领任何身份' });
  const m = db.prepare('SELECT * FROM expense_member WHERE project_id = ? AND claim_token = ?').get(p.id, tok);
  if (!m) return res.status(404).json({ error: '身份已失效（可能已被负责人重置），刷新页面重新认领即可' });
  if (m.is_owner) return res.status(403).json({ error: '负责人本人的身份由登录占用，无需也不可放弃' });
  db.prepare('UPDATE expense_member SET claim_token = NULL, claim_at = NULL WHERE id = ?').run(m.id);
  audit(req, 'expense-claim-release', m.name, { mid: m.id });
  res.json({ message: `已放弃「${m.name}」，可重新认领其他名字` });
});

// POST /o/:code/team —— 组员凭邀请码自建小队；创建者即队长。
o.post('/:code/team', authRequired, realNameRequired, (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在' });
  if (!p.allow_member_teams) return res.status(403).json({ error: '项目负责人尚未开放组员自建小队' });
  if (String(p.status) !== 'open') return res.status(403).json({ error: '该项目已截止，不能新建小队' });
  const name = String((req.body || {}).name || '').trim().slice(0, 30);
  if (!name) return res.status(400).json({ error: '请填写小队名称' });
  if (db.prepare('SELECT id FROM expense_team WHERE project_id = ? AND name = ?').get(p.id, name)) {
    return res.status(409).json({ error: '已有同名小队' });
  }
  const mx = db.prepare('SELECT COALESCE(MAX(ord),0) AS n FROM expense_team WHERE project_id = ?').get(p.id).n;
  const leaderName = displayNameOf(req.user).slice(0, 40);
  const ins = db.prepare(
    'INSERT INTO expense_team (project_id, name, ord, leader_user_id, leader_name) VALUES (?,?,?,?,?)'
  ).run(p.id, name, mx + 1, Number(req.user.id), leaderName);
  touch(p);
  audit(req, 'expense-team-self-create', name, { pid: p.id, tid: Number(ins.lastInsertRowid), leader: req.user.id });
  res.status(201).json({
    team: {
      id: Number(ins.lastInsertRowid), project_id: p.id, name, leader_user_id: Number(req.user.id),
      leader_name: leaderName, isLeader: true, canManage: false, canAddMember: true,
    },
    message: '小队已创建，你是队长',
  });
});

// 行写操作通用装配：查项目/行/身份 → 校验 → 返回 ctx,row 或已响应
function loadRowForWrite(req, res, needRow = true) {
  const p = loadProject(req.params.code);
  if (!p) { res.status(404).json({ error: '邀请码不存在' }); return null; }
  const ctx = identity(req, p);
  let row = null;
  if (needRow) {
    const rid = intParam(req.params.rid);
    row = rid ? db.prepare('SELECT * FROM expense_row WHERE id = ? AND project_id = ?').get(rid, p.id) : null;
    if (!row) { res.status(404).json({ error: '记录不存在' }); return null; }
  }
  return { p, ctx, row };
}
function touch(p) {
  db.prepare("UPDATE expense_project SET update_time = datetime('now','localtime') WHERE id = ?").run(p.id);
}

// POST /o/:code/row —— 新增费用行
// 队伍行：member 服务端强制归属=本人（空默认自己、填他人 403、prop 购买人=自己）——2026-09-06 取消本队代录；
//   prop 公用行（归属"队伍"）仅负责人可建
// project_pay 项目级行：全项目统一支付（不属任何队伍，标签页第一块）——owner 可记任一名单成员/本人；
//   member 同样只能记自己名下（服务端强制：空默认自己、填他人 403、prop 购买人=自己）；misc ⑥零散票据同为项目级
o.post('/:code/row', (req, res) => {
  const got = loadRowForWrite(req, res, false);
  if (!got) return;
  const { p, ctx } = got;
  const body = req.body || {};
  const category = String(body.category || '');
  const categoryConfig = categoryOf(categoriesOfProject(p), category);
  if (!categoryConfig) return res.status(400).json({ error: '费用类别不正确或当前模板未启用' });
  const norm = normDataForCategory(categoryConfig, body.data);
  if (!norm.ok) return res.status(400).json({ error: norm.error });
  const data = norm.data;

  // ---- 全项目统一支付/零散票据（team_id = NULL；范围=勾选名单或'全体成员'，不必全含；misc/其他可留空） ----
  if (body.project_pay) {
    // 出钱人（行归属）：owner 白名单=全项目名单或本人；member 服务端强制=自己（空默认本人；填他人/'队伍' 403）
    let owner_name;
    if (ctx.role === 'member') {
      if (String(p.status) !== 'open') {
        return res.status(403).json({ error: '该项目已截止填报，如需修改请联系负责人' });
      }
      const given = String(body.owner_name || '').trim().slice(0, 20);
      if (given && given !== String(ctx.member.name)) {
        return res.status(403).json({ error: `全项目区只能记自己名下 —— 出钱人须是「${ctx.member.name}」本人；代他人垫付或公用开销请找负责人录入` });
      }
      owner_name = String(ctx.member.name);
      if (category === 'prop' && String(data.购买人 || '') !== owner_name) {
        return res.status(403).json({ error: '耗材道具的购买人需与归属成员一致（你只能录自己名下的项目级行；公用物品请找负责人）' });
      }
    } else {
      if (ctx.role !== 'owner') {
        return res.status(403).json({ error: '请先认领你的身份（打开链接后选自己姓名）' });
      }
      const rawName = String(body.owner_name || '').trim();
      owner_name = rawName.slice(0, 20);
      const inRoster = db.prepare('SELECT id FROM expense_member WHERE project_id = ? AND name = ?').get(p.id, owner_name);
      const aliases = selfAliases(req.user);
      const isMe = owner_name && (aliases.has(owner_name) || aliases.has(rawName));
      if (!owner_name || owner_name === '队伍' || (!inRoster && !isMe)) {
        return res.status(400).json({ error: '出钱人需是项目名单成员或负责人本人（跨队成员也可）' });
      }
    }
    // 涵盖范围（2026-09-03 放开）：'全体成员' 关键词或勾选名单（⊆ 全项目名单，可跨队）；可留空
    // 项目级行没有"本队"概念，'全部成员' 在此无意义 → 明确拒绝（owner/member 一致）
    const payScope = String(data['统一支付范围'] || '').trim();
    if (payScope === '全部成员') {
      return res.status(400).json({ error: '项目级记录没有"本队"概念 —— 选「整个项目全体成员」，或直接勾选包含的成员' });
    }
    if (payScope && payScope !== '全体成员') {
      const want = payScope.split(/[、,，\s]+/).map((s) => s.trim()).filter(Boolean);
      const have = new Set(db.prepare('SELECT name FROM expense_member WHERE project_id = ?').all(p.id).map((r) => r.name));
      const bad = want.find((n) => !have.has(n));
      if (bad) return res.status(400).json({ error: `包含的「${bad}」不是本项目名单成员（跨队也须先在各队名单预录）` });
    }
    const ins = db.prepare('INSERT INTO expense_row (project_id, team_id, category, owner_name, data) VALUES (?,?,?,?,?)')
      .run(p.id, null, category, owner_name, JSON.stringify(data));
    touch(p);
    audit(req, 'expense-row-create', owner_name, { cat: category, rid: Number(ins.lastInsertRowid), projPay: 1 });
    const row = db.prepare('SELECT * FROM expense_row WHERE id = ?').get(Number(ins.lastInsertRowid));
    return res.status(201).json({ row: rowOut(row, attsOf(row.id)), warnings: norm.warnings });
  }

  // ---- 队伍行 ----
  if (category === 'misc') {
    return res.status(400).json({ error: '零散票据（⑥）仅可在「全项目统一支付」区添加 —— 它不属任何队伍，含多人/跨队票据放那里' });
  }
  const team_id = safeInt(body.team_id);
  const team = db.prepare('SELECT id FROM expense_team WHERE id = ? AND project_id = ?').get(team_id, p.id);
  if (!team) return res.status(400).json({ error: '请选择正确的队伍' });
  if (ctx.role === 'guest') return res.status(403).json({ error: '请先认领你的身份' });
  if (ctx.role === 'member' && String(p.status) !== 'open') return res.status(403).json({ error: '该项目已截止填报' });
  if (ctx.role === 'member' && Number(team_id) !== Number(ctx.member.team_id)) {
    return res.status(403).json({ error: '只能给自己所在的队伍录入' });
  }
  // 服务端注入归属，payload 无法伪装 —— member 只能记自己名下（2026-09-06 收紧：取消本队代录，各人各账）
  let owner_name;
  if (ctx.role === 'member') {
    const given = String(body.owner_name || '').trim().slice(0, 20);
    if (given && given !== String(ctx.member.name)) {
      return res.status(403).json({ error: `队内记录只能记自己名下 —— 出钱人须是「${ctx.member.name}」本人；替队友垫付或公用开销请找负责人录入` });
    }
    owner_name = String(ctx.member.name);
    if (category === 'prop' && String(data.购买人 || '') !== owner_name) {
      return res.status(403).json({ error: '耗材道具的购买人须是你本人（公用物品请找负责人录入）' });
    }
  } else {
    owner_name = String(body.owner_name || '').trim().slice(0, 20);
    const inRoster = db.prepare('SELECT id FROM expense_member WHERE project_id = ? AND name = ? AND team_id = ?').get(p.id, owner_name, team_id);
    const isTeamProp = category === 'prop' && owner_name === '队伍' && String(data.购买人 || '') === '队伍';
    if (!inRoster && !isTeamProp) {
      return res.status(400).json({ error: '归属成员需是该队名单中的一员（公用耗材购买人填“队伍”）' });
    }
  }
  // 统一支付范围（仅创建校验；更新时属文本快照不再追溯）：
  // '全部成员'=本队全体 / '全体成员'=整个项目全体（关键词免校验）；分隔名单可跨队（垫付他队成员），都须在本项目名单内
  const payScope = String(data['统一支付范围'] || '').trim();
  if (payScope && payScope !== '全部成员' && payScope !== '全体成员') {
    const want = payScope.split(/[、,，\s]+/).map((s) => s.trim()).filter(Boolean);
    const have = new Set(db.prepare('SELECT name FROM expense_member WHERE project_id = ?').all(p.id).map((r) => r.name));
    const bad = want.find((n) => !have.has(n));
    if (bad) return res.status(400).json({ error: `统一支付包含的「${bad}」不是本项目名单成员（跨队也须先在各队名单预录）` });
  }
  const ins = db.prepare('INSERT INTO expense_row (project_id, team_id, category, owner_name, data) VALUES (?,?,?,?,?)')
    .run(p.id, team_id, category, owner_name, JSON.stringify(data));
  touch(p);
  audit(req, 'expense-row-create', owner_name, { cat: category, rid: Number(ins.lastInsertRowid) });
  const row = db.prepare('SELECT * FROM expense_row WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ row: rowOut(row, attsOf(row.id)), warnings: norm.warnings });
});

// PUT /o/:code/row/:rid —— 改行（类别与归属不可改；member 仅自己名下、队级与项目级统一口径，仅 data；负责人可移队）
o.put('/:code/row/:rid', (req, res) => {
  const got = loadRowForWrite(req, res);
  if (!got) return;
  const { p, ctx, row } = got;
  const err = rowWriteError(ctx, p, row);
  if (err) return res.status(err.status).json({ error: err.error });
  const categoryConfig = categoryOf(categoriesOfProject(p), row.category);
  if (!categoryConfig) return res.status(400).json({ error: '该记录的费用类别已不在当前模板中' });
  const norm = normDataForCategory(categoryConfig, (req.body || {}).data);
  if (!norm.ok) return res.status(400).json({ error: norm.error });
  const data = norm.data;
  if (row.category === 'prop') {
    // member 只能改自己名下行 → 购买人不可改归属：须=自己（即行归属）；公用“队伍”行成员到不了这里（rowWriteError 已拦）
    if (ctx.role === 'member' && String(data.购买人 || '') !== String(row.owner_name)) {
      return res.status(403).json({ error: '耗材道具的购买人须是你本人（公用物品请找负责人录入）' });
    }
    if (ctx.role === 'owner' && String(row.owner_name) === '队伍' && String(data.购买人 || '') !== '队伍') {
      return res.status(403).json({ error: '公用物品行的购买人应为“队伍”' });
    }
  }
  let team_id = row.team_id;
  if (row.team_id == null) {
    // 项目级行（全项目统一支付/零散票据）：固定不属任何队伍、不可移入队伍；
    // 涵盖范围=文本快照随客户端保存（2026-09-03 下午起允许勾选子集/留空，不再强制'全体成员'）
  } else if (ctx.role === 'owner') {
    const t2 = safeInt((req.body || {}).team_id);
    if (t2 && db.prepare('SELECT id FROM expense_team WHERE id = ? AND project_id = ?').get(t2, p.id)) team_id = t2;
  }
  db.prepare("UPDATE expense_row SET data = ?, team_id = ?, update_time = datetime('now','localtime') WHERE id = ?")
    .run(JSON.stringify(data), team_id, row.id);
  touch(p);
  audit(req, 'expense-row-update', row.owner_name, { cat: row.category, rid: row.id });
  const fresh = db.prepare('SELECT * FROM expense_row WHERE id = ?').get(row.id);
  res.json({ row: rowOut(fresh, attsOf(fresh.id)), warnings: norm.warnings });
});

// DELETE /o/:code/row/:rid —— 删行（先清磁盘附件目录再删 DB，级联清元数据）
o.delete('/:code/row/:rid', (req, res) => {
  const got = loadRowForWrite(req, res);
  if (!got) return;
  const { p, ctx, row } = got;
  const err = rowWriteError(ctx, p, row);
  if (err) return res.status(err.status).json({ error: err.error });
  rmDir(dirs.row(p.code, row.id));
  db.prepare('DELETE FROM expense_row WHERE id = ?').run(row.id);
  touch(p);
  audit(req, 'expense-row-delete', row.owner_name, { cat: row.category, rid: row.id });
  res.json({ message: '记录已删除' });
});

// ---- 附件上传（身份预检在 multer 之前：guest 不落盘） ----
const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) {
      cb(null, req.attDir); // 已由 gate 校验并建目录
    },
    filename(req, file, cb) {
      const ext = extname(basename(String(file.originalname || ''))).slice(0, 16).toLowerCase();
      cb(null, `${Date.now()}_${randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: MAX_FILE + 1 }, // busboy 等值即触发 limit → +1（同 resource.js 注释）
  defParamCharset: 'utf8',             // 中文文件名防 latin1 乱码
});
const slotsOfCat = (project, cat) => slotsOfCategory(categoryOf(categoriesOfProject(project), cat)).map((s) => s.key);
// 身份 + 行归属 + 槽位合法性预检（乘数层 error mw 负责 multer 错误文案）
function gateUpload(req, res, next) {
  const got = loadRowForWrite(req, res);
  if (!got) return;
  const { p, ctx, row } = got;
  const err = rowWriteError(ctx, p, row);
  if (err) return res.status(err.status).json({ error: err.error });
  const slot = String(req.query.slot || '');
  if (!slotsOfCat(p, row.category).includes(slot)) return res.status(400).json({ error: '附件槽位不正确或当前模板已停用' });
  req.p = p; // 上传 handler 解构 {p, ctx, row, attSlot, attDir}
  req.ctx = ctx;
  req.row = row;
  req.attSlot = slot;
  req.attDir = dirs.slot(p.code, row.id, slot);
  mkdirSync(req.attDir, { recursive: true });
  next();
}
// 本路由的 multer 错误处理（覆盖 server.js 全局"≤128MB"文案；其余透传）
function uploadErr(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: '附件过大（单文件 ≤25MB）' });
    return res.status(400).json({ error: `上传失败：${err.message}` });
  }
  next(err);
}

// POST /o/:code/row/:rid/file?slot= — 统一支付行每槽可多份：追加（同槽多份独立管理，份数不限、配额兜底）；
// 单人常规记录（队员个人行且无统一支付范围）仍每槽一份：重传=替换（先删旧盘再插新元数据）
o.post('/:code/row/:rid/file', gateUpload, upload.single('file'), (req, res, next) => {
  try {
    const { p, ctx, row, attSlot, attDir } = req;
    const file = req.file;
    if (!file) return res.status(400).json({ error: '未收到文件（字段名 file，multipart/form-data）' });
    const abs = file.path;
    if (file.size === 0) { unlinkQuiet(abs); return res.status(400).json({ error: '文件为空' }); }
    const used = db.prepare('SELECT COALESCE(SUM(size),0) AS n FROM expense_attach WHERE project_id = ?').get(p.id).n;
    if (used + file.size > QUOTA) {
      unlinkQuiet(abs); rmDir(attDir);
      return res.status(413).json({ error: '该项目附件空间不足，请联系负责人扩容或删除旧附件' });
    }
    // 统一支付行 = 项目级行（team_id 空 = 全项目统一支付区/⑥零散票据）或 统一支付范围 非空（一人垫付多人，
    // 一张票据盖多人/多张原件）→ 该行附件只增不替、每槽可多份（同槽多份独立管理，配额兜底）
    // 单人常规记录（个人行且无范围）→ 维持每槽一份：重传=替换（先删旧盘再插新元数据）
    const payScope = String(safeParseData(row.data)['统一支付范围'] || '').trim();
    const multiOk = row.team_id === null || !!payScope;
    if (!multiOk) {
      const old = db.prepare('SELECT * FROM expense_attach WHERE row_id = ? AND slot = ?').get(row.id, attSlot);
      if (old) {
        unlinkQuiet(join(attDir, old.store_name));
        db.prepare('DELETE FROM expense_attach WHERE id = ?').run(old.id);
      }
    }
    const orig = sanitizeName(file.originalname, 120);
    const mime = mimeByExt(orig);
    const ins = db.prepare('INSERT INTO expense_attach (project_id, row_id, slot, orig_name, store_name, mime, size) VALUES (?,?,?,?,?,?,?)')
      .run(p.id, row.id, attSlot, orig, basename(file.filename), mime, file.size);
    touch(p);
    audit(req, 'expense-att-upload', row.owner_name, { cat: row.category, rid: row.id, slot: attSlot, fid: Number(ins.lastInsertRowid), size: file.size });
    const att = db.prepare('SELECT id, row_id, slot, orig_name, mime, size FROM expense_attach WHERE id = ?').get(Number(ins.lastInsertRowid));
    res.status(201).json({ att, message: '上传成功' });
  } catch (e) {
    if (req.file) unlinkQuiet(req.file.path);
    next(e);
  }
}, uploadErr);

// DELETE /o/:code/row/:rid/file/:fid —— 删除某附件
o.delete('/:code/row/:rid/file/:fid', (req, res) => {
  const got = loadRowForWrite(req, res);
  if (!got) return;
  const { p, ctx, row } = got;
  const err = rowWriteError(ctx, p, row);
  if (err) return res.status(err.status).json({ error: err.error });
  const fid = intParam(req.params.fid);
  const att = fid ? db.prepare('SELECT * FROM expense_attach WHERE id = ? AND row_id = ?').get(fid, row.id) : null;
  if (!att) return res.status(404).json({ error: '附件不存在' });
  unlinkQuiet(join(dirs.slot(p.code, row.id, att.slot), att.store_name));
  db.prepare('DELETE FROM expense_attach WHERE id = ?').run(att.id);
  touch(p);
  audit(req, 'expense-att-delete', row.owner_name, { rid: row.id, slot: att.slot, fid: att.id });
  res.json({ message: '附件已删除' });
});

// GET /o/:code/file/:fid/download —— 开放下载（code 即钥匙）：图片/PDF 默认内联预览，?dl=1 强转附件
o.get('/:code/file/:fid/download', (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在' });
  const fid = intParam(req.params.fid);
  const att = fid ? db.prepare('SELECT * FROM expense_attach WHERE id = ? AND project_id = ?').get(fid, p.id) : null;
  if (!att) return res.status(404).json({ error: '附件不存在' });
  const abs = join(dirs.slot(p.code, att.row_id, att.slot), att.store_name);
  if (!existsSync(abs)) return res.status(404).json({ error: '文件已丢失' });
  if (isInlineMime(att.mime) && req.query.dl !== '1') {
    // 内联预览：sendFile 自动带 Content-Type（store_name 保留安全扩展名），不暴露 store 名
    return res.sendFile(abs);
  }
  res.download(abs, att.orig_name);
});

// GET /o/:code/export/zip?team_id= —— 按队伍打包全部附件；team_id=0 = 全项目统一支付行（store-only 零依赖）
o.get('/:code/export/zip', (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在' });
  const tid = intParam(req.query.team_id);
  let scopeName = ''; // zip 命名与文案用：队伍名 / 「全项目统一支付」
  let atts;
  if (tid === 0) {
    scopeName = '全项目统一支付';
    atts = db.prepare(
      `SELECT a.*, rr.category, rr.owner_name FROM expense_attach a
       JOIN expense_row rr ON rr.id = a.row_id
       WHERE a.project_id = ? AND rr.team_id IS NULL ORDER BY a.row_id, a.id`
    ).all(p.id);
  } else {
    const team = db.prepare('SELECT * FROM expense_team WHERE id = ? AND project_id = ?').get(tid, p.id);
    if (!team) return res.status(400).json({ error: '队伍不存在' });
    scopeName = team.name;
    atts = db.prepare(
      `SELECT a.*, rr.category, rr.owner_name FROM expense_attach a
       JOIN expense_row rr ON rr.id = a.row_id
       WHERE a.project_id = ? AND rr.team_id = ? ORDER BY a.row_id, a.id`
    ).all(p.id, team.id);
  }
  if (!atts.length) return res.status(404).json({ error: tid === 0 ? '全项目统一支付暂无附件' : '该队暂无附件' });
  const entries = [];
  let total = 0;
  for (const a of atts) {
    const abs = join(dirs.slot(p.code, a.row_id, a.slot), a.store_name);
    if (!existsSync(abs)) continue; // 磁盘缺失的跳过（附件清单页可核对）
    const buf = readFileSync(abs);
    total += buf.length;
    if (total > 400 * 1024 * 1024) {
      return res.status(413).json({ error: '附件总量过大，请逐个下载' });
    }
    const category = categoryOf(categoriesOfProject(p), a.category);
    const cat = slotsOfCategory(category).find((s) => s.key === a.slot)?.label || a.slot;
    // ZIP 目录按分类文件夹（CATEGORIES.folder 驱动：01报名费…06零散票据 —— ⑥仅项目级行会出现）
    const folder = catMeta(a.category)?.folder || `${category?.num || ''}${category?.name || '其他费用'}`;
    entries.push({
      name: `${sanitizeName(folder, 30)}/${a.row_id}-${sanitizeName(cat, 40)}-${sanitizeName(a.owner_name, 20)}-${sanitizeName(a.orig_name, 90)}`,
      data: buf,
    });
  }
  if (!entries.length) return res.status(404).json({ error: '附件文件均已丢失' });
  const zip = buildZip(entries);
  const fname = sanitizeName(`${p.name}-${scopeName}-报销附件`, 80) + '.zip';
  res.set('Content-Type', 'application/zip');
  res.set('Content-Disposition', `attachment; filename="download.zip"; filename*=UTF-8''${encodeURIComponent(fname)}`);
  res.send(zip);
});

// GET /o/:code/export/xlsx —— 汇总 + 每队 sheet + 附件清单
o.get('/:code/export/xlsx', (req, res) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在' });
  const teams = db.prepare('SELECT id, name FROM expense_team WHERE project_id = ? ORDER BY ord, id').all(p.id);
  const members = db.prepare('SELECT id, team_id, name FROM expense_member WHERE project_id = ? ORDER BY ord, id').all(p.id);
  const rows = db.prepare('SELECT id, team_id, category, owner_name, data FROM expense_row WHERE project_id = ? ORDER BY team_id, id').all(p.id);
  const atts = db.prepare('SELECT row_id, slot, orig_name, size FROM expense_attach WHERE project_id = ?').all(p.id);
  const buf = buildExpenseWorkbook({
    project: p, teams, members, rows, atts, categories: categoriesOfProject(p),
  });
  const fname = sanitizeName(`${p.name}-报销汇总`, 80) + '.xlsx';
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="download.xlsx"; filename*=UTF-8''${encodeURIComponent(fname)}`);
  res.send(buf);
});

// ---- 票据识别（2026-09-10，只读：识别→结构化 JSON，不落库不写行，不记审计）----
// 输入两类：图片（jpg/png/webp/gif/bmp）与 PDF（电子发票的标准交付形式，2026-09-10 增）
// 校验顺序约定（冒烟离线断言依赖）：404(码/行/附件) → 身份 gate 403 → 类别/格式 400 → 无 key/服务错误 502
//   —— 先于 VISION_API_KEY 的 400/403 排最前，没配 key 也能离线全测
const IMG_MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp',
};
// 按文件名取识别输入类型：'image' | 'pdf' | ''（不支持）
const recognizeKindOf = (name, mime = '') => {
  const ext = extname(basename(String(name || ''))).slice(1).toLowerCase();
  if ((mime || '').startsWith('image/') || IMG_MIME[ext]) return 'image';
  // mime 列历史数据可能为空（schema 默认 ''）→ 以扩展名兜底判定 PDF
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  return '';
};
// memoryStorage 峰值内存 = 并发数×单文件(≤25MB)，单人低并发可接受（注释留痕：如需收紧只改本实例 limits，不动全站语义）
const visionMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE + 1 }, defParamCharset: 'utf8' });
// 与 rowWriteError 同口径的「无行」闸门：owner 放行 → guest 先认领 → closed 时 member 拦、owner 放（纠错通道）
function visionGate(ctx, p) {
  if (ctx.role === 'owner') return null;
  if (ctx.role === 'guest') return { status: 403, error: '请先认领你的身份（打开链接后选自己姓名）' };
  if (String(p.status) !== 'open') return { status: 403, error: '该项目已截止填报，如需修改请联系负责人' };
  return null;
}
function visionErr(err, req, res, next) {
  if (err instanceof VisionError) return res.status(502).json({ error: err.message, hint: err.hint });
  // PDF 自身的问题（损坏/加密/取不到页）是「这份文件不能识别」，用户换一份即可 → 400，区别于 502 的服务端故障
  if (err instanceof PdfInputError) return res.status(400).json({ error: err.message, hint: err.hint });
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: '附件过大（单文件 ≤25MB）' });
    return res.status(400).json({ error: `上传失败：${err.message}` });
  }
  next(err);
}

// PDF → 识别结果，三级递进（2026-09-14 加 OCR 级）：
//   ① PDF 自带可用文字层（数字版电子发票常态）→ DeepSeek 文本抽取，最快最省
//   ② 无文字层/字体未嵌入 → GLM-OCR 服务端渲染取全文（Foxit 残票/扫描件都能读，~2s 厘元级）→ DeepSeek 抽取
//   ③ OCR 未配置/限流/读不出 → pdf.js 本地光栅化 → 对话式视觉模型（最终兜底）
// 字体未嵌入时 pdfToRecognizeInput 抛 PDF_FONT_MISSING：先试 OCR，OCR 也读不出才把 400 指引交给用户
async function recognizePdf(category, buf) {
  let input;
  try {
    input = await pdfToRecognizeInput(buf);
  } catch (e) {
    if (e instanceof PdfInputError && e.code === 'PDF_FONT_MISSING') {
      const viaOcr = await recognizeViaOcr(category, buf);
      if (viaOcr) return viaOcr; // OCR 救回（GLM-OCR 服务端有完整字体环境）
    }
    throw e;
  }
  if (input.kind === 'text') return callVisionText(category, input.text, { callModel: callDeepSeek });

  const viaOcr = await recognizeViaOcr(category, buf);
  if (viaOcr) return viaOcr; // OCR 默认读全部页，不存在本地光栅化的「仅前 N 页」截断

  const out = await callVision(category, input.images, { source: 'pdf-image' });
  const warnings = input.truncated
    ? [`该 PDF 共 ${input.pageCount} 页，本次仅识别了前 ${input.images.length} 页`, ...out.warnings]
    : out.warnings;
  return { ...out, warnings };
}

// ②级：GLM-OCR 取全文 → DeepSeek 抽字段。OCR 未配置/限流/文本不可用一律返回 null 交调用方回落
//   （OCR 是优选通道不是唯一通道，它的故障不该直接变成用户错误）
async function recognizeViaOcr(category, buf) {
  let ocr;
  try {
    ocr = await callGlmOcr(buf);
  } catch (e) {
    if (e instanceof OcrError) return null;
    throw e;
  }
  if (!textUsable(ocr.text)) return null;
  const out = await callVisionText(category, ocr.text, { callModel: callDeepSeek });
  return { ...out, source: 'pdf-ocr' }; // 覆盖 callVisionText 的 'pdf-text' 标记，便于测试区分通道
}

// A. 弹窗「传图识别预填」：multipart(file + category) → {fields, extra, warnings, source}，图片/PDF 识别后前端回填表单待确认
o.post('/:code/vision/upload', (req, res, next) => {
  const p = loadProject(req.params.code);
  if (!p) return res.status(404).json({ error: '邀请码不存在，请核对链接或联系负责人' });
  const err = visionGate(identity(req, p), p);
  if (err) return res.status(err.status).json({ error: err.error });
  next();
}, visionMem.single('file'), (req, res, next) => {
  (async () => {
    const p = loadProject(req.params.code);
    const category = String((req.body || {}).category || '');
    const categoryConfig = categoryOf(categoriesOfProject(p), category);
    if (!categoryConfig) return res.status(400).json({ error: '费用类别不正确或当前模板未启用' });
    if (categoryConfig.schema !== 'builtin') {
      return res.status(400).json({ error: '自定义费用类别暂不支持票面识别，请手动填写' });
    }
    if (!req.file) return res.status(400).json({ error: '未收到文件（multipart 字段名 file）' });
    const kind = recognizeKindOf(req.file.originalname);
    if (!kind) return res.status(400).json({ error: '仅支持图片（jpg/png/webp/gif/bmp）或 PDF 识别' });
    if (kind === 'pdf') return res.json(await recognizePdf(category, req.file.buffer));
    const mime = IMG_MIME[extname(basename(String(req.file.originalname || ''))).slice(1).toLowerCase()];
    res.json(await callVision(category, [{ mime, b64: req.file.buffer.toString('base64') }]));
  })().catch(next);
}, visionErr);

// B. 行卡片已传图片/PDF 附件「一键识别」：服务端读盘识别（不经前端回传文件）→ 前端打开编辑弹窗预填、人工确认后照常 PUT
o.post('/:code/row/:rid/file/:fid/recognize', (req, res, next) => {
  (async () => {
    const got = loadRowForWrite(req, res); // 404 码/行（与上传/删附件同装配）
    if (!got) return;
    const { p, ctx, row } = got;
    const err = rowWriteError(ctx, p, row); // 行归属口径与上传完全一致：member 仅自己名下；closed 成员拦、owner 放
    if (err) return res.status(err.status).json({ error: err.error });
    const categoryConfig = categoryOf(categoriesOfProject(p), row.category);
    if (!categoryConfig || categoryConfig.schema !== 'builtin') {
      return res.status(400).json({ error: '自定义费用类别暂不支持票面识别，请手动填写' });
    }
    const fid = intParam(req.params.fid);
    const att = fid
      ? db.prepare('SELECT * FROM expense_attach WHERE id = ? AND row_id = ? AND project_id = ?').get(fid, row.id, p.id)
      : null;
    if (!att) return res.status(404).json({ error: '附件不存在' });
    const kind = recognizeKindOf(att.orig_name, att.mime);
    if (!kind) return res.status(400).json({ error: '该附件既不是图片也不是 PDF（仅 jpg/png/webp/gif/bmp/PDF 可识别）' });
    const abs = join(dirs.slot(p.code, row.id, att.slot), att.store_name);
    if (!existsSync(abs)) return res.status(404).json({ error: '文件已丢失' });
    const buf = readFileSync(abs);
    if (kind === 'pdf') return res.json(await recognizePdf(row.category, buf));
    const mime = (att.mime || '').startsWith('image/')
      ? att.mime
      : IMG_MIME[extname(String(att.orig_name || '')).slice(1).toLowerCase()];
    res.json(await callVision(row.category, [{ mime, b64: buf.toString('base64') }]));
  })().catch(next);
}, visionErr);

r.use('/o', o);

// ==================== 负责人组：/:id…（需登录） ====================
r.use(authRequired);
r.use(realNameRequired);   // 实名硬门禁：负责人建项/录入需实名（管理员不豁免）；/o 邀请码匿名只读链路在其之前挂载，不受影响

const rosterUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

// POST /api/expense/roster/preview —— 创建项目前解析 Excel 分队名单，不落库
r.post('/roster/preview', rosterUpload.single('file'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: '请选择 Excel 名单文件' });
  const ext = String(req.file.originalname || '').split('.').pop().toLowerCase();
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    return res.status(400).json({ error: '仅支持 .xlsx / .xls / .csv 名单文件' });
  }
  try {
    const out = await autoParseExpenseRosterWorkbook(req.file.buffer, {
      deep: String((req.body || {}).mode || '') === 'deep',
    });
    res.json({ ...out, file_name: req.file.originalname });
  } catch (error) {
    if (error instanceof ExpenseRosterImportError) {
      return res.status(400).json({ error: error.message, hint: error.hint });
    }
    next(error);
  }
});

// 项目主负责人和共同负责人都进入 owner 管理态；主负责人专属操作另行校验。
function ownProject(req, res) {
  const id = intParam(req.params.id);
  const p = id ? db.prepare('SELECT * FROM expense_project WHERE id = ?').get(id) : null;
  if (!p) return res.status(404).json({ error: '项目不存在' });
  if (!isProjectManager(p, req.user.id)) return res.status(403).json({ error: '仅项目负责人可操作' });
  return p;
}
function primaryProject(req, res) {
  const p = ownProject(req, res);
  if (!p) return null;
  if (String(p.owner) !== String(req.user.id)) {
    res.status(403).json({ error: '仅项目创建者可执行此操作' });
    return null;
  }
  return p;
}
const ownerAudit = (req, action, target, detail) => logAudit(req, action, target, detail);

// POST /api/expense —— 建项目（8 位邀请码唯一循环重试）
r.post('/', (req, res) => {
  const name = String((req.body || {}).name || '').trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: '请填写项目名称' });
  const event = String((req.body || {}).event || '').trim().slice(0, 60);
  const template = normalizeExpenseTemplate((req.body || {}).template);
  const roster = normalizeRosterTeams((req.body || {}).teams);
  const leaderName = displayNameOf(req.user).slice(0, 40);
  const aliases = selfAliases(req.user);
  let ownerMemberMarked = false;
  for (let i = 0; i < 20; i++) {
    const code = genInviteCode();
    db.exec('BEGIN');
    try {
      const ins = db.prepare('INSERT INTO expense_project (owner, name, event, code, template_json) VALUES (?,?,?,?,?)')
        .run(String(req.user.id), name, event, code, JSON.stringify(template));
      const pid = Number(ins.lastInsertRowid);
      const teamInsert = db.prepare(
        'INSERT INTO expense_team (project_id, name, ord, leader_user_id, leader_name) VALUES (?,?,?,?,?)'
      );
      const memberInsert = db.prepare(
        'INSERT INTO expense_member (project_id, team_id, name, ord, is_owner) VALUES (?,?,?,?,?)'
      );
      let memberOrd = 0;
      for (let ti = 0; ti < roster.teams.length; ti++) {
        const team = roster.teams[ti];
        const teamInfo = teamInsert.run(pid, team.name, ti + 1, null, '');
        const tid = Number(teamInfo.lastInsertRowid);
        for (const member of team.members) {
          memberOrd += 1;
          const markOwner = !ownerMemberMarked && (aliases.has(member) || aliases.has(member.trim()));
          if (markOwner) ownerMemberMarked = true;
          memberInsert.run(pid, tid, member, memberOrd, markOwner ? 1 : 0);
        }
      }
      db.exec('COMMIT');
      ownerAudit(req, 'expense-create', name, {
        pid, code, teams: roster.teams.length, members: roster.total_members,
      });
      return res.status(201).json({
        id: pid, code, name, event, status: 'open',
        template,
        categories: template.categories,
        teams: roster.teams.map((team, index) => ({
          id: undefined, name: team.name, ord: index + 1, leader_user_id: null, leader_name: '',
        })),
        roster: {
          total_teams: roster.teams.length,
          total_members: roster.total_members,
          warnings: roster.warnings,
          truncated: roster.truncated,
        },
      });
    } catch (e) {
      db.exec('ROLLBACK');
      if (!String(e.message || '').includes('UNIQUE')) throw e; // 撞码重试；真错误上抛
      ownerMemberMarked = false;
    }
  }
  res.status(500).json({ error: '邀请码生成失败，请重试' });
});

// GET /api/expense —— 我负责/共同负责的项目列表（含队伍数/条数概览）
r.get('/', (req, res) => {
  const list = db.prepare(
    `SELECT ep.*,
            CASE WHEN ep.owner = ? THEN 1 ELSE 0 END AS is_primary,
            (SELECT COUNT(*) FROM expense_team et WHERE et.project_id = ep.id) AS team_count,
            (SELECT COUNT(*) FROM expense_project_manager pm WHERE pm.project_id = ep.id) AS manager_count,
            (SELECT COUNT(*) FROM expense_member em WHERE em.project_id = ep.id) AS member_count,
            (SELECT COUNT(*) FROM expense_member em2 WHERE em2.project_id = ep.id AND em2.claim_token IS NOT NULL) AS claimed_count,
            (SELECT COUNT(*) FROM expense_row er WHERE er.project_id = ep.id) AS row_count
     FROM expense_project ep
     WHERE ep.owner = ? OR EXISTS (
       SELECT 1 FROM expense_project_manager pm WHERE pm.project_id = ep.id AND pm.user_id = ?
     )
     ORDER BY ep.id DESC`
  ).all(String(req.user.id), String(req.user.id), Number(req.user.id));
  res.json(list);
});

// GET /api/expense/users/search —— 添加共同负责人时搜索站内实名用户
r.get('/users/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ users: [] });
  const projectId = intParam(req.query.project_id) || 0;
  if (projectId) {
    const project = db.prepare('SELECT * FROM expense_project WHERE id = ?').get(projectId);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    if (!isProjectManager(project, req.user.id)) return res.status(403).json({ error: '仅项目负责人可搜索' });
  }
  const like = `%${q}%`;
  const rows = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.real_name, u.avatar
       FROM user u
      WHERE COALESCE(u.status,0) = 0
        AND (u.username LIKE ? OR u.nickname LIKE ? OR u.real_name LIKE ?)
        AND (? = 0 OR u.id != (SELECT owner FROM expense_project WHERE id = ?))
        AND (? = 0 OR NOT EXISTS (
          SELECT 1 FROM expense_project_manager pm WHERE pm.project_id = ? AND pm.user_id = u.id
        ))
      ORDER BY CASE WHEN u.real_name = ? THEN 0 ELSE 1 END, u.id
      LIMIT 20`
  ).all(like, like, like, projectId, projectId, projectId, projectId, q);
  res.json({ users: rows.map((u) => ({ ...u, display_name: displayNameOf(u) })) });
});

// GET /api/expense/:id/managers —— 主负责人 + 共同负责人
r.get('/:id/managers', (req, res) => {
  const p = ownProject(req, res);
  if (!p) return;
  res.json({
    managers: managersOf(p),
    can_edit: String(req.user.id) === String(p.owner),
  });
});

// POST /api/expense/:id/managers —— 仅主负责人可添加共同负责人
r.post('/:id/managers', (req, res) => {
  const p = primaryProject(req, res);
  if (!p) return;
  const userId = intParam((req.body || {}).user_id);
  if (!userId) return res.status(400).json({ error: '请选择用户' });
  const user = db.prepare('SELECT id, username, nickname, real_name, avatar FROM user WHERE id = ?').get(userId);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  if (String(userId) === String(p.owner)) return res.status(409).json({ error: '该用户是项目创建者，无需重复添加' });
  if (projectManagerRow(p, userId)) return res.status(409).json({ error: '该用户已经是项目负责人' });
  const n = db.prepare('SELECT COUNT(*) AS n FROM expense_project_manager WHERE project_id = ?').get(p.id).n;
  if (n >= 20) return res.status(400).json({ error: '共同负责人最多 20 人' });
  db.prepare('INSERT INTO expense_project_manager (project_id, user_id, add_by) VALUES (?,?,?)')
    .run(p.id, userId, Number(req.user.id));
  ownerAudit(req, 'expense-manager-add', displayNameOf(user), { pid: p.id, uid: userId });
  res.status(201).json({ message: '已添加项目负责人', managers: managersOf(p) });
});

// DELETE /api/expense/:id/managers/:uid —— 仅主负责人可移除共同负责人
r.delete('/:id/managers/:uid', (req, res) => {
  const p = primaryProject(req, res);
  if (!p) return;
  const userId = intParam(req.params.uid);
  if (!userId) return res.status(400).json({ error: '用户参数不正确' });
  if (String(userId) === String(p.owner)) return res.status(400).json({ error: '项目创建者不可移除' });
  const row = projectManagerRow(p, userId);
  if (!row) return res.status(404).json({ error: '该用户不是项目负责人' });
  db.prepare('DELETE FROM expense_project_manager WHERE id = ?').run(row.id);
  ownerAudit(req, 'expense-manager-remove', `user#${userId}`, { pid: p.id, uid: userId });
  res.json({ message: '已移除项目负责人', managers: managersOf(p) });
});

// GET /api/expense/:id —— 完整 payload（与 /o/:code 同构，负责人视角 member=自己 is_owner 条目或 null）
r.get('/:id', (req, res) => {
  const p = ownProject(req, res);
  if (!p) return;
  res.json(projectPayload(p.code, {
    role: 'owner',
    member: selfMember(p, req.user),
    userId: Number(req.user.id),
    isPrimary: String(req.user.id) === String(p.owner),
  }));
});

// PATCH /api/expense/:id —— 改名/竞赛名/截止与重开
r.patch('/:id', (req, res) => {
  const p = ownProject(req, res);
  if (!p) return;
  const body = req.body || {};
  let name = p.name, event = p.event, status = p.status, allowMemberTeams = !!p.allow_member_teams;
  let templateJson = p.template_json || '';
  if (body.name !== undefined) {
    name = String(body.name).trim().slice(0, 40);
    if (!name) return res.status(400).json({ error: '项目名称不能为空' });
  }
  if (body.event !== undefined) event = String(body.event).trim().slice(0, 60);
  if (body.status !== undefined) {
    if (!['open', 'closed'].includes(body.status)) return res.status(400).json({ error: '状态只能为 open / closed' });
    status = body.status;
  }
  if (body.allow_member_teams !== undefined) {
    if (typeof body.allow_member_teams !== 'boolean') return res.status(400).json({ error: 'allow_member_teams 需为布尔值' });
    allowMemberTeams = body.allow_member_teams;
  }
  if (body.template !== undefined) {
    const rowCount = db.prepare('SELECT COUNT(*) AS n FROM expense_row WHERE project_id = ?').get(p.id).n;
    if (rowCount > 0) return res.status(409).json({ error: '项目已有费用记录，不能修改费用模板' });
    templateJson = JSON.stringify(normalizeExpenseTemplate(body.template));
  }
  db.prepare(`UPDATE expense_project
      SET name = ?, event = ?, status = ?, allow_member_teams = ?, template_json = ?, update_time = datetime('now','localtime')
      WHERE id = ?`)
    .run(name, event, status, allowMemberTeams ? 1 : 0, templateJson, p.id);
  ownerAudit(req, 'expense-update', name, { pid: p.id, status, allow_member_teams: allowMemberTeams, template_changed: body.template !== undefined });
  res.json({
    id: p.id, name, event, status, allow_member_teams: allowMemberTeams,
    template: normalizeExpenseTemplate(JSON.parse(templateJson || 'null')),
  });
});

// DELETE /api/expense/:id —— 删项目（清整目录 + DB 级联）
r.delete('/:id', (req, res) => {
  const p = primaryProject(req, res);
  if (!p) return;
  rmDir(join(EXPENSE_ROOT, p.code));
  db.prepare('DELETE FROM expense_project WHERE id = ?').run(p.id);
  ownerAudit(req, 'expense-delete', p.name, { pid: p.id, code: p.code });
  res.json({ message: '项目已删除' });
});

// POST /api/expense/:id/team —— 加队伍（同名 409）
r.post('/:id/team', (req, res) => {
  const p = ownProject(req, res);
  if (!p) return;
  const name = String((req.body || {}).name || '').trim().slice(0, 30);
  if (!name) return res.status(400).json({ error: '请填写队伍名称' });
  if (db.prepare('SELECT id FROM expense_team WHERE project_id = ? AND name = ?').get(p.id, name)) {
    return res.status(409).json({ error: '已有同名队伍' });
  }
  const mx = db.prepare('SELECT COALESCE(MAX(ord),0) AS n FROM expense_team WHERE project_id = ?').get(p.id).n;
  const leaderName = displayNameOf(req.user).slice(0, 40);
  const ins = db.prepare(
    'INSERT INTO expense_team (project_id, name, ord, leader_user_id, leader_name) VALUES (?,?,?,?,?)'
  ).run(p.id, name, mx + 1, Number(req.user.id), leaderName);
  ownerAudit(req, 'expense-team-create', name, { pid: p.id, tid: Number(ins.lastInsertRowid), leader: req.user.id });
  res.status(201).json({
    id: Number(ins.lastInsertRowid), name, leader_user_id: Number(req.user.id),
    leader_name: leaderName, isLeader: true, canManage: true, canAddMember: true,
  });
});

// 通用：查本人项目下的队伍/成员
function ownTeam(req, res, tid, { allowLeader = false } = {}) {
  const t = db.prepare(
    `SELECT t.*, p.code, p.owner, p.status AS project_status
       FROM expense_team t JOIN expense_project p ON p.id = t.project_id WHERE t.id = ?`
  ).get(tid);
  if (!t) return res.status(404).json({ error: '队伍不存在' });
  const asManager = isProjectManager({ id: t.project_id, owner: t.owner }, req.user.id);
  const asLeader = allowLeader && Number(t.leader_user_id) === Number(req.user.id);
  if (!asManager && !asLeader) {
    return res.status(403).json({ error: allowLeader ? '仅项目负责人或本队队长可操作' : '仅项目负责人可操作' });
  }
  return t;
}
function ownMember(req, res, mid) {
  const m = db.prepare(
    `SELECT m.*, p.code, p.owner, p.name AS project_name FROM expense_member m
     JOIN expense_project p ON p.id = m.project_id WHERE m.id = ?`
  ).get(mid);
  if (!m) return res.status(404).json({ error: '成员不存在' });
  if (!isProjectManager({ id: m.project_id, owner: m.owner }, req.user.id)) {
    return res.status(403).json({ error: '仅项目负责人可操作' });
  }
  return m;
}

// PATCH /api/expense/team/:tid — 改名（同名 409）
r.patch('/team/:tid', (req, res) => {
  const t = ownTeam(req, res, intParam(req.params.tid));
  if (!t) return;
  const name = String((req.body || {}).name || '').trim().slice(0, 30);
  if (!name) return res.status(400).json({ error: '请填写队伍名称' });
  if (db.prepare('SELECT id FROM expense_team WHERE project_id = ? AND name = ? AND id != ?').get(t.project_id, name, t.id)) {
    return res.status(409).json({ error: '已有同名队伍' });
  }
  db.prepare('UPDATE expense_team SET name = ? WHERE id = ?').run(name, t.id);
  ownerAudit(req, 'expense-team-rename', name, { pid: t.project_id, tid: t.id });
  res.json({ id: t.id, name });
});

// DELETE /api/expense/team/:tid — 删队伍（级联删名单/记录，先清附件磁盘）
r.delete('/team/:tid', (req, res) => {
  const t = ownTeam(req, res, intParam(req.params.tid));
  if (!t) return;
  const rows = db.prepare('SELECT id FROM expense_row WHERE project_id = ? AND team_id = ?').all(t.project_id, t.id);
  for (const x of rows) rmDir(dirs.row(t.code, x.id));
  db.prepare('DELETE FROM expense_team WHERE id = ?').run(t.id);
  ownerAudit(req, 'expense-team-delete', t.name, { pid: t.project_id, tid: t.id, rows: rows.length });
  res.json({ message: '队伍已删除', rows: rows.length });
});

// POST /api/expense/:id/team/:tid/member — 预录名单成员（项目内重名 409）
// 负责人可能同时是队员：姓名=本人昵称/用户名时自动标 is_owner（登录占用，队员不可认领该名，防止伪冒）
r.post('/:id/team/:tid/member', (req, res) => {
  const tid = intParam(req.params.tid);
  const t = ownTeam(req, res, tid, { allowLeader: true });
  if (!t) return;
  if (String(t.project_status) !== 'open') return res.status(403).json({ error: '该项目已截止，不能添加成员' });
  const p = db.prepare('SELECT * FROM expense_project WHERE id = ?').get(t.project_id);
  const rawName = String((req.body || {}).name || '').trim();
  const name = rawName.slice(0, 20);
  if (!name) return res.status(400).json({ error: '请填写姓名' });
  if (db.prepare('SELECT id FROM expense_member WHERE project_id = ? AND name = ?').get(p.id, name)) {
    return res.status(409).json({ error: '项目内已有同名成员（重名者请加队名后缀区分）' });
  }
  const mx = db.prepare('SELECT COALESCE(MAX(ord),0) AS n FROM expense_member WHERE project_id = ?').get(p.id).n;
  const ins = db.prepare('INSERT INTO expense_member (project_id, team_id, name, ord) VALUES (?,?,?,?)')
    .run(p.id, tid, name, mx + 1);
  // 本人快捷标记：姓名命中负责人账号别名（真名/昵称/用户名/组合名）→ 互斥置 is_owner（项目内仅一个负责人条目）
  const aliases = selfAliases(req.user);
  const isMe = String(req.user.id) === String(p.owner) && (aliases.has(name) || aliases.has(rawName));
  if (isMe) {
    db.prepare('UPDATE expense_member SET is_owner = 0 WHERE project_id = ? AND id != ?').run(p.id, Number(ins.lastInsertRowid));
    db.prepare('UPDATE expense_member SET is_owner = 1 WHERE id = ?').run(Number(ins.lastInsertRowid));
  }
  ownerAudit(req, 'expense-member-create', name, { pid: p.id, tid, mid: Number(ins.lastInsertRowid), isOwner: isMe ? 1 : 0 });
  res.status(201).json({ id: Number(ins.lastInsertRowid), team_id: tid, name, is_owner: isMe ? 1 : 0 });
});

// PATCH /api/expense/member/:mid — 改名（同步其记录 owner_name 与 prop 购买人）/ 转队 / 标记负责人本人
r.patch('/member/:mid', (req, res) => {
  const m = ownMember(req, res, intParam(req.params.mid));
  if (!m) return;
  const body = req.body || {};
  const out = { name: m.name, team_id: m.team_id };
  if (body.is_owner !== undefined) {
    const v = body.is_owner === true ? 1 : body.is_owner === false ? 0 : null; // 严格布尔，防字符串脏值
    if (v === null) return res.status(400).json({ error: 'is_owner 需为布尔值' });
    if (v) {
      // 置为负责人本人的队员身份：项目内互斥（仅一个负责人条目）+ 收回被抢先认领的 token（该名登录即占用）
      db.prepare('UPDATE expense_member SET is_owner = 0 WHERE project_id = ? AND id != ?').run(m.project_id, m.id);
      db.prepare('UPDATE expense_member SET claim_token = NULL, claim_at = NULL WHERE id = ?').run(m.id);
      out.claim_token = null;
    }
    db.prepare('UPDATE expense_member SET is_owner = ? WHERE id = ?').run(v, m.id);
    out.is_owner = v;
    ownerAudit(req, v ? 'expense-member-mark-owner' : 'expense-member-unmark-owner', m.name, { pid: m.project_id, mid: m.id });
  }
  if (body.name !== undefined) {
    const name = String(body.name).trim().slice(0, 20);
    if (!name) return res.status(400).json({ error: '姓名不能为空' });
    if (db.prepare('SELECT id FROM expense_member WHERE project_id = ? AND name = ? AND id != ?').get(m.project_id, name, m.id)) {
      return res.status(409).json({ error: '项目内已有同名成员' });
    }
    db.prepare('UPDATE expense_member SET name = ? WHERE id = ?').run(name, m.id);
    db.prepare('UPDATE expense_row SET owner_name = ? WHERE project_id = ? AND owner_name = ?')
      .run(name, m.project_id, m.name);
    // prop 行 data JSON 里的 购买人 字段同步改名
    const props = db.prepare("SELECT id, data FROM expense_row WHERE project_id = ? AND category = 'prop' AND owner_name = ?")
      .all(m.project_id, name);
    for (const x of props) {
      const d = safeParseData(x.data);
      if (d.购买人 === m.name) {
        d.购买人 = name;
        db.prepare("UPDATE expense_row SET data = ? WHERE id = ?").run(JSON.stringify(d), x.id);
      }
    }
    out.name = name;
    ownerAudit(req, 'expense-member-rename', name, { pid: m.project_id, mid: m.id, from: m.name });
  }
  if (body.team_id !== undefined) {
    const tid = intParam(body.team_id);
    if (!db.prepare('SELECT id FROM expense_team WHERE id = ? AND project_id = ?').get(tid, m.project_id)) {
      return res.status(404).json({ error: '目标队伍不存在' });
    }
    db.prepare('UPDATE expense_member SET team_id = ? WHERE id = ?').run(tid, m.id);
    out.team_id = tid;
    ownerAudit(req, 'expense-member-move', out.name, { pid: m.project_id, mid: m.id, to: tid });
  }
  res.json(out);
});

// DELETE /api/expense/member/:mid — 移出名单（确认文案含将删的记录数；先清其附件磁盘）
r.delete('/member/:mid', (req, res) => {
  const m = ownMember(req, res, intParam(req.params.mid));
  if (!m) return;
  const rows = db.prepare('SELECT id FROM expense_row WHERE project_id = ? AND owner_name = ?').all(m.project_id, m.name);
  for (const x of rows) rmDir(dirs.row(m.code, x.id));
  db.prepare('DELETE FROM expense_row WHERE project_id = ? AND owner_name = ?').run(m.project_id, m.name);
  db.prepare('DELETE FROM expense_member WHERE id = ?').run(m.id);
  ownerAudit(req, 'expense-member-delete', m.name, { pid: m.project_id, mid: m.id, rows: rows.length });
  res.json({ message: '成员已移出', rows: rows.length });
});

// POST /api/expense/member/:mid/reset-claim — 重置认领（旧 token 立即失效，本人可重新认领）
// is_owner 条目（负责人本人）不依赖认领 token：登录即占用，无可重置 —— 改由「标记/取消标记」控制
r.post('/member/:mid/reset-claim', (req, res) => {
  const m = ownMember(req, res, intParam(req.params.mid));
  if (!m) return;
  if (m.is_owner) {
    return res.status(400).json({ error: '「' + m.name + '」是负责人本人的队员身份（登录即占用，无认领 token 可重置）' });
  }
  db.prepare('UPDATE expense_member SET claim_token = NULL, claim_at = NULL WHERE id = ?').run(m.id);
  ownerAudit(req, 'expense-member-reset', m.name, { pid: m.project_id, mid: m.id });
  res.json({ message: '认领已重置，该成员可重新认领' });
});

export default r;
