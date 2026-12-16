// 荣誉墙（前台只读挂在 /api/honor，后台管理挂在 /api/admin/honors）
//
// 口径：内容**只有管理员能维护**，前台**公开免登录**（荣誉墙是门面页；也正因如此出图不需要
// token —— 全站硬规矩是 session token 绝不进 URL，公开出图天然绕开 access_log 记录 originalUrl 的坑）。
//
// 元数据走 JSON、图片走独立的 multipart 端点（POST/DELETE /:id/image），**不混在一个请求里**：
//   ① multipart 里 `is_active` 这类字段一律是字符串（'true' → Number('true') = NaN），JSON 有真类型；
//   ② 「没选文件」与「传了个空的」在 multipart 里长得一模一样，拿 '' 兼职表示"删除图片"必然歧义；
//   ③ 混装会让"图传上去了但标题校验失败"变成一个说不清的中间态；拆开后第二步失败是显式可重试的。
// 于是图片三态落成三个动作：不动 = 不调 image 端点 / 删除 = DELETE / 新增替换 = POST。
import { Router } from 'express';
import multer from 'multer';
import { existsSync, readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { randomBytes } from 'node:crypto';
import * as XLSX from 'xlsx';
import db from '../db/database.js';
import { optionalAuth, authRequired, adminPermRequired, hasAdminPerm, logAudit } from './middleware.js';
import { isInlineOk, discardUploads } from '../lib/shareFiles.js';
import { buildZip } from '../lib/zipStore.js';
import {
  HONOR_DIR, MAX_IMAGE, MAX_FILE as MAX_ARCHIVE_FILE, BULK_MAX, HONOR_QUOTA, ALLOW_MIME, ALLOW_FILE_MIME,
  absPathOf, absPathByName, extOf, sniffImage, sniffHonorFile, setImageOf, clearImageOf, purgeHonor, unlinkQuiet,
} from '../lib/honorFiles.js';

const IMG_HINT = '仅支持 JPG/PNG/WebP/GIF/BMP 图片';

const up = multer({
  storage: multer.diskStorage({
    destination: (_q, _f, cb) => cb(null, HONOR_DIR),
    filename: (_q, f, cb) => cb(null, `${Date.now()}_${randomBytes(6).toString('hex')}${extOf(f.originalname)}`),
  }),
  // limits 用 MAX+1：busboy 在**等值**处就触发 limit，写等值会把正好 MAX 的文件误伤（resource.js/expense.js 同注释）
  limits: { fileSize: MAX_IMAGE + 1 },
  defParamCharset: 'utf8', // 不设则 multipart 里的中文文件名按 latin1 解 → originalname 乱码
});

const archiveUp = multer({
  storage: multer.diskStorage({
    destination: (_q, _f, cb) => cb(null, HONOR_DIR),
    filename: (_q, f, cb) => cb(null, `award_${Date.now()}_${randomBytes(6).toString('hex')}${extOf(f.originalname)}`),
  }),
  limits: { fileSize: MAX_ARCHIVE_FILE + 1, files: 1 },
  fileFilter: (_q, f, cb) => {
    const mime = String(f.mimetype || '').toLowerCase();
    if (mime === 'application/pdf' || mime.startsWith('image/')) return cb(null, true);
    cb(new Error('仅支持图片或 PDF 材料'));
  },
  defParamCharset: 'utf8',
});

// 路由级上传错误处理：全局 handler（server.js）把 LIMIT_FILE_SIZE 硬编码成「单文件 ≤128MB」，
// 那是资源分享的额度，对 8MB 的奖状图是错的提示。fileFilter 抛的普通 Error 也会落到这里。
function uploadErr(err, _req, res, next) {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `图片过大（单张 ≤${MAX_IMAGE / 1024 / 1024}MB）` });
    if (err.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: `一次最多上传 ${BULK_MAX} 张图片` });
    return res.status(400).json({ error: `上传失败：${err.message}` });
  }
  res.status(400).json({ error: err.message || '上传失败' });
}

function archiveUploadErr(err, _req, res, next) {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `材料过大（单文件 ≤${MAX_ARCHIVE_FILE / 1024 / 1024}MB）` });
    return res.status(400).json({ error: `上传失败：${err.message}` });
  }
  res.status(400).json({ error: err.message || '上传失败' });
}

// 唯一的出参口：**绝不包含 store_name / image_name**（磁盘文件名不外泄）。
// image_url 里的 ?v= 是缓存键（image_ver）—— 换图后 URL 变，浏览器才会去取新图。
// 四类标签：award_level=授予级别、prize_rank=奖等（单选，直接存行）；
//   event_name=赛项名快照（comp_id 命中竞赛库时服务端回填，手填时 comp_id 为 NULL）；
//   class_tags=班级（多值，走 honor_tag/honor_tag_link 字典表，由 decorateList 批量挂上）。
const ARCHIVE_FILE_KINDS = new Set(['certificate', 'official_list', 'score', 'support', 'other']);
const VERIFY_STATES = new Set(['draft', 'pending', 'verified']);

function membersOfHonor(id) {
  return db.prepare(
    `SELECT id, user_id, name, member_role AS role, sort_order
     FROM honor_member WHERE honor_id = ? ORDER BY sort_order, id`
  ).all(Number(id));
}

function filesOfHonor(id) {
  return db.prepare(
    `SELECT id, honor_id, kind, orig_name, mime, size, sort_order, create_time
     FROM honor_file WHERE honor_id = ? ORDER BY sort_order, id`
  ).all(Number(id)).map((f) => ({
    ...f,
    url: `/api/honor/archive/${f.honor_id}/file/${f.id}`,
  }));
}

function primaryArchiveImage(id) {
  return db.prepare(
    `SELECT id, store_name, mime FROM honor_file
     WHERE honor_id = ? AND mime LIKE 'image/%'
     ORDER BY CASE kind WHEN 'certificate' THEN 0 WHEN 'official_list' THEN 1 ELSE 2 END, sort_order, id
     LIMIT 1`
  ).get(Number(id)) || null;
}

function publicHonor(h, withArchive = false) {
  const imageFile = h.store_name ? null : primaryArchiveImage(h.id);
  const archiveFiles = withArchive ? filesOfHonor(h.id) : null;
  const hasCertificate = !!h.store_name || (archiveFiles
    ? archiveFiles.some((f) => f.kind === 'certificate')
    : !!db.prepare("SELECT 1 FROM honor_file WHERE honor_id = ? AND kind = 'certificate' LIMIT 1").get(h.id));
  return {
    id: h.id,
    title: h.title,
    winner: h.winner || '',
    award_level: h.award_level || '',
    prize_rank: h.prize_rank || '',
    comp_id: h.comp_id ?? null,
    event_name: h.event_name || '',
    competition_year: h.competition_year || String(h.award_date || '').slice(0, 4),
    award_category: h.award_category || '个人',
    project_name: h.project_name || '',
    issuing_org: h.issuing_org || '',
    certificate_no: h.certificate_no || '',
    team_id: h.team_id ?? null,
    team_name: h.team_name || '',
    class_tags: [],
    award_date: h.award_date || '',
    description: h.description || '',
    sort_order: h.sort_order || 0,
    verification_status: h.verification_status || 'verified',
    show_on_wall: !!(h.is_active && h.show_on_wall),
    material_complete: hasCertificate,
    has_image: !!h.store_name || !!imageFile,
    image_size: h.image_size || 0,
    image_url: h.store_name
      ? `/api/honor/${h.id}/image?v=${h.image_ver || 0}`
      : imageFile ? `/api/honor/${h.id}/image?v=${imageFile.id}` : '',
    ...(withArchive ? {
      created_by: h.created_by ?? h.admin_id ?? null,
      create_time: h.create_time,
      update_time: h.update_time,
      members: membersOfHonor(h.id),
      files: archiveFiles,
    } : {}),
  };
}

// 列表统一出参：一次性把整批荣誉的班级标签取全再分组
function decorateList(rows, withArchive = false) {
  const tagMap = new Map(rows.map((h) => [h.id, []]));
  if (rows.length) {
    const links = db.prepare(
      `SELECT l.honor_id, t.name FROM honor_tag_link l
       JOIN honor_tag t ON t.id = l.tag_id AND t.kind = 'class'
       WHERE l.honor_id IN (${rows.map(() => '?').join(',')})
       ORDER BY l.tag_id`
    ).all(...rows.map((h) => h.id));
    for (const row of links) tagMap.get(row.honor_id)?.push(row.name);
  }
  return rows.map((h) => ({ ...publicHonor(h, withArchive), class_tags: tagMap.get(h.id) || [] }));
}

const LIMITS = {
  winner: 40, award_level: 20, prize_rank: 20, award_date: 20,
  description: 200, event_name: 60, class_name: 20,
};
const MAX_CLASS_TAGS = 6; // 一条荣誉最多挂 6 个班级（团队奖跨班兜底，再多就是录错了）
const TAG_KINDS = new Set(['class']);
const strField = (v, max) => String(v ?? '').trim().slice(0, max);
const maxSort = () => db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM honor').get().m;

// 班级标签规范化（同 share.js normTags 口径）：去空/去重/截断；超限返回 null 让调用方报 400
function normClassTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const t of raw) {
    const name = strField(t, LIMITS.class_name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out.length > MAX_CLASS_TAGS ? null : out;
}

// 整组替换一条荣誉的班级标签（写法同 share.js: INSERT OR IGNORE 字典 + 重绑桥表），
// 顺手清掉零引用标签 —— 打错的班级不该在字典里常驻
function replaceClassTags(id, names) {
  db.prepare('DELETE FROM honor_tag_link WHERE honor_id = ?').run(id);
  const insTag = db.prepare("INSERT OR IGNORE INTO honor_tag (kind, name) VALUES ('class', ?)");
  const tagId = db.prepare("SELECT id FROM honor_tag WHERE kind = 'class' AND name = ?");
  const insLink = db.prepare('INSERT OR IGNORE INTO honor_tag_link (honor_id, tag_id) VALUES (?, ?)');
  for (const name of names) {
    insTag.run(name);
    insLink.run(id, tagId.get(name).id);
  }
  db.prepare(
    `DELETE FROM honor_tag WHERE kind = 'class'
     AND id NOT IN (SELECT DISTINCT tag_id FROM honor_tag_link)`
  ).run();
}

// 赛项解析：comp_id 命中竞赛库就**由服务端**回填名称快照（客户端传的名不可信）；
// 没选库中竞赛（null/非法/对不上）则退化成手填 event_name、comp_id 置 NULL
function resolveEvent(b) {
  const cid = Number(b?.comp_id);
  if (Number.isInteger(cid) && cid > 0) {
    const c = db.prepare('SELECT id, name, short_name FROM competition WHERE id = ?').get(cid);
    if (c) return { comp_id: c.id, event_name: strField(c.short_name || c.name, LIMITS.event_name) };
  }
  return { comp_id: null, event_name: strField(b?.event_name, LIMITS.event_name) };
}

function isHonorAdmin(req) {
  return hasAdminPerm(req.user, 'honor');
}

function canEditArchive(req, row) {
  if (!req.user || !row) return false;
  return isHonorAdmin(req) || Number(row.created_by || row.admin_id) === Number(req.user.id);
}

function archiveEditGate(req, res, next) {
  const row = db.prepare('SELECT * FROM honor WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: '荣誉记录不存在' });
  if (!canEditArchive(req, row)) return res.status(403).json({ error: '只能修改自己登记的荣誉记录' });
  req.honor = row;
  next();
}

function normalizeMembers(raw) {
  const source = Array.isArray(raw)
    ? raw
    : String(raw || '').split(/[\n、,，;；]+/).map((name) => ({ name }));
  return source
    .map((item, index) => ({
      user_id: Number.isInteger(Number(item?.user_id)) && Number(item?.user_id) > 0 ? Number(item.user_id) : null,
      name: strField(item?.name ?? item, 40),
      role: strField(item?.role ?? item?.member_role ?? (index === 0 ? '第一作者' : '成员'), 20) || '成员',
      sort_order: index,
    }))
    .filter((item) => item.name)
    .slice(0, 30);
}

function replaceHonorMembers(honorId, members) {
  db.prepare('DELETE FROM honor_member WHERE honor_id = ?').run(Number(honorId));
  const ins = db.prepare(
    'INSERT INTO honor_member (honor_id, user_id, name, member_role, sort_order) VALUES (?,?,?,?,?)'
  );
  for (const m of members || []) {
    ins.run(Number(honorId), m.user_id || null, m.name, m.role || '成员', Number(m.sort_order) || 0);
  }
}

function archiveFields(b, existing = null) {
  const text = (key, max, fallback = '') => (
    b[key] !== undefined ? strField(b[key], max) : (existing?.[key] ?? fallback)
  );
  const awardDate = text('award_date', 20, '');
  let competitionYear = text('competition_year', 10, '');
  if (!competitionYear && /^\d{4}/.test(awardDate)) competitionYear = awardDate.slice(0, 4);
  let event = existing ? { comp_id: existing.comp_id ?? null, event_name: existing.event_name || '' } : { comp_id: null, event_name: '' };
  if (!existing || b.comp_id !== undefined || b.event_name !== undefined) event = resolveEvent(b);
  const admin = !!b.__admin;
  const requestedVerify = String(b.verification_status || '');
  const verification = admin
    ? (VERIFY_STATES.has(requestedVerify) ? requestedVerify : (existing?.verification_status || 'verified'))
    : (existing?.verification_status || 'pending');
  let showOnWall = Number(existing?.show_on_wall || 0);
  if (admin && b.show_on_wall !== undefined) showOnWall = b.show_on_wall ? 1 : 0;
  let sortOrder = existing?.sort_order;
  if (b.sort_order !== undefined && b.sort_order !== null && b.sort_order !== '') sortOrder = Number(b.sort_order);
  if (!Number.isInteger(sortOrder)) sortOrder = existing ? 0 : maxSort() + 10;
  const teamIdRaw = b.team_id !== undefined ? Number(b.team_id) : Number(existing?.team_id);
  return {
    title: text('title', 60, ''),
    award_level: text('award_level', 20, ''),
    prize_rank: text('prize_rank', 20, ''),
    comp_id: event.comp_id,
    event_name: event.event_name,
    competition_year: competitionYear,
    award_category: text('award_category', 20, '个人') || '个人',
    project_name: text('project_name', 80, ''),
    issuing_org: text('issuing_org', 80, ''),
    certificate_no: text('certificate_no', 80, ''),
    team_id: Number.isInteger(teamIdRaw) && teamIdRaw > 0 ? teamIdRaw : null,
    team_name: text('team_name', 40, ''),
    award_date: awardDate,
    description: text('description', 500, ''),
    verification_status: verification,
    show_on_wall: showOnWall,
    is_active: showOnWall,
    sort_order: sortOrder,
  };
}

function archiveRows(req, rows) {
  return decorateList(rows, true).map((item) => ({
    ...item,
    can_edit: canEditArchive(req, rows.find((row) => Number(row.id) === Number(item.id))),
    can_review: isHonorAdmin(req),
  }));
}

function honorWorkbook(rows) {
  const summary = rows.map((h, index) => ({
    序号: index + 1,
    竞赛: h.event_name || '',
    年份: h.competition_year || '',
    奖项名称: h.title || '',
    级别: h.award_level || '',
    奖等: h.prize_rank || '',
    类型: h.award_category || '',
    项目或作品: h.project_name || '',
    获奖成员: (h.members || []).map((m) => `${m.name}${m.role ? '（' + m.role + '）' : ''}`).join('、'),
    团队: h.team_name || '',
    颁奖单位: h.issuing_org || '',
    证书编号: h.certificate_no || '',
    获奖日期: h.award_date || '',
    班级: (h.class_tags || []).join('、'),
    材料状态: h.material_complete ? '完整' : '缺奖状',
    核验状态: h.verification_status === 'verified' ? '已归档' : h.verification_status === 'draft' ? '草稿' : '待核验',
    公开展示: h.show_on_wall ? '是' : '否',
    材料数量: (h.files || []).length + (h.has_image && !(h.files || []).length ? 1 : 0),
    备注: h.description || '',
  }));
  const members = [];
  rows.forEach((h, hi) => {
    (h.members || []).forEach((m, mi) => {
      members.push({
        序号: hi + 1,
        奖项名称: h.title || '',
        竞赛: h.event_name || '',
        成员姓名: m.name || '',
        身份: m.role || '',
        顺序: mi + 1,
      });
    });
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), '获奖汇总');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(members.length ? members : [{ 说明: '暂无成员明细' }]), '成员明细');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function safeSegment(value, fallback = '未命名') {
  return String(value || fallback).replace(/[\\/:*?"<>|\r\n]+/g, '_').trim().slice(0, 48) || fallback;
}

function queryIds(req) {
  return String(req.query.ids || '')
    .split(',')
    .map((x) => Number(x))
    .filter((x) => Number.isInteger(x) && x > 0);
}

// ============ 前台只读（/api/honor） ============
const r = Router();
r.use(optionalAuth);

// GET /api/honor —— 上架列表（sort_order 大的在前，同值按 id 新的在前）
r.get('/', (_req, res) => {
  const rows = db.prepare(
    `SELECT * FROM honor
     WHERE is_active = 1 AND show_on_wall = 1 AND verification_status = 'verified'
     ORDER BY sort_order DESC, id DESC`
  ).all();
  res.json({ list: decorateList(rows) });
});

// GET /api/honor/tags?kind=class —— 班级字典（按上架荣誉数降序，只统计 is_active=1 的公开口径）。
// 放在 /:id/image 前面仅为可读性；段数不同，Express 不会误匹配。
r.get('/tags', (req, res) => {
  const kind = String(req.query.kind || 'class');
  if (!TAG_KINDS.has(kind)) return res.status(400).json({ error: '不支持的标签维度' });
  const tags = db.prepare(
    `SELECT t.name AS name, COUNT(l.honor_id) AS count
     FROM honor_tag t
     JOIN honor_tag_link l ON l.tag_id = t.id
     JOIN honor h ON h.id = l.honor_id
       AND h.is_active = 1 AND h.show_on_wall = 1 AND h.verification_status = 'verified'
     WHERE t.kind = ? GROUP BY t.id ORDER BY count DESC, t.id`
  ).all(kind);
  res.json(tags);
});

// ============ 荣誉档案（登录后登记、检索、核验与导出） ============
r.get('/archive', authRequired, (req, res) => {
  const allRows = db.prepare(
    `SELECT * FROM honor
     ORDER BY COALESCE(NULLIF(competition_year, ''), substr(award_date, 1, 4)) DESC, id DESC`
  ).all();
  const all = archiveRows(req, allRows);
  const stats = {
    total: all.length,
    verified: all.filter((x) => x.verification_status === 'verified').length,
    pending: all.filter((x) => x.verification_status === 'pending').length,
    incomplete: all.filter((x) => !x.material_complete).length,
    public: all.filter((x) => x.show_on_wall && x.verification_status === 'verified').length,
  };
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim();
  const year = String(req.query.year || '').trim();
  const level = String(req.query.level || '').trim();
  const comp = String(req.query.comp_id || '').trim();
  const list = all.filter((h) => {
    if (status === 'incomplete' && h.material_complete) return false;
    if (status === 'pending' && h.verification_status !== 'pending') return false;
    if (status === 'verified' && h.verification_status !== 'verified') return false;
    if (status === 'public' && !(h.show_on_wall && h.verification_status === 'verified')) return false;
    if (year && String(h.competition_year || '') !== year) return false;
    if (level && String(h.award_level || '') !== level) return false;
    if (comp && String(h.comp_id ?? '') !== comp) return false;
    if (!q) return true;
    const haystack = [
      h.title, h.event_name, h.winner, h.project_name, h.issuing_org, h.certificate_no,
      ...(h.members || []).map((m) => `${m.name} ${m.role}`),
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  });
  const unique = (items) => [...new Set(items.filter(Boolean))];
  res.json({
    list,
    stats,
    facets: {
      years: unique(all.map((h) => h.competition_year)).sort().reverse(),
      levels: unique(all.map((h) => h.award_level)),
      competitions: unique(all.map((h) => h.event_name)).sort((a, b) => a.localeCompare(b, 'zh-CN')),
    },
  });
});

function exportRows(req) {
  const ids = queryIds(req).slice(0, 100);
  const rows = ids.length
    ? db.prepare(`SELECT * FROM honor WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id DESC`).all(...ids)
    : db.prepare('SELECT * FROM honor ORDER BY COALESCE(NULLIF(competition_year, \'\'), substr(award_date, 1, 4)) DESC, id DESC LIMIT 500').all();
  return { ids, rows, list: archiveRows(req, rows) };
}

r.get('/archive/export.xlsx', authRequired, (req, res) => {
  const { list } = exportRows(req);
  const buf = honorWorkbook(list);
  const fname = `荣誉档案_${new Date().toISOString().slice(0, 10)}.xlsx`;
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="honors.xlsx"; filename*=UTF-8''${encodeURIComponent(fname)}`);
  res.send(buf);
});

r.get('/archive/export.zip', authRequired, (req, res) => {
  const { rows, list } = exportRows(req);
  const entries = [{ name: '获奖汇总.xlsx', data: honorWorkbook(list) }];
  const rowMap = new Map(rows.map((row) => [Number(row.id), row]));
  for (const h of list) {
    const folder = [
      safeSegment(h.competition_year, '未填年份'),
      safeSegment(h.event_name, '未填比赛'),
      safeSegment(h.title, `荣誉${h.id}`),
    ].join('/');
    for (const f of h.files || []) {
      const fileRow = db.prepare('SELECT store_name, orig_name FROM honor_file WHERE id = ? AND honor_id = ?').get(f.id, h.id);
      if (!fileRow?.store_name) continue;
      const abs = absPathByName(fileRow.store_name);
      if (!abs || !existsSync(abs)) continue;
      entries.push({
        name: `${folder}/${safeSegment(fileRow.orig_name, `material_${f.id}`)}`,
        data: readFileSync(abs),
      });
    }
    const row = rowMap.get(Number(h.id));
    if (!(h.files || []).length && row?.store_name) {
      const abs = absPathOf(row);
      if (abs && existsSync(abs)) {
        entries.push({
          name: `${folder}/${safeSegment(row.image_name, `certificate_${h.id}.jpg`)}`,
          data: readFileSync(abs),
        });
      }
    }
  }
  const zip = buildZip(entries);
  const fname = `荣誉档案_${new Date().toISOString().slice(0, 10)}.zip`;
  res.type('application/zip');
  res.set('Content-Disposition', `attachment; filename="honors.zip"; filename*=UTF-8''${encodeURIComponent(fname)}`);
  res.send(zip);
});

r.post('/archive', authRequired, (req, res) => {
  const b = req.body || {};
  const members = normalizeMembers(b.members ?? b.winner ?? '');
  const admin = isHonorAdmin(req);
  const fields = archiveFields({ ...b, __admin: admin }, null);
  if (!fields.title) return res.status(400).json({ error: '奖项名称必填' });
  if (!fields.event_name) return res.status(400).json({ error: '比赛名称必填' });
  if (!fields.award_level || !fields.prize_rank) return res.status(400).json({ error: '请填写获奖级别和奖等' });
  if (!fields.award_date) return res.status(400).json({ error: '请填写获奖日期' });
  if (!members.length) return res.status(400).json({ error: '至少添加一名获奖成员' });
  const classes = normClassTags(b.class_tags);
  if (classes === null) return res.status(400).json({ error: `班级最多 ${MAX_CLASS_TAGS} 个` });
  const winner = members.map((m) => m.name).join('、');
  const info = db.prepare(
    `INSERT INTO honor (
       title, winner, award_level, prize_rank, comp_id, event_name, competition_year,
       award_category, project_name, issuing_org, certificate_no, team_id, team_name,
       award_date, description, is_active, show_on_wall, verification_status,
       sort_order, admin_id, created_by
     ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    fields.title, winner, fields.award_level, fields.prize_rank, fields.comp_id, fields.event_name,
    fields.competition_year, fields.award_category, fields.project_name, fields.issuing_org,
    fields.certificate_no, fields.team_id, fields.team_name, fields.award_date, fields.description,
    fields.is_active, fields.show_on_wall, fields.verification_status, fields.sort_order,
    req.user.id, req.user.id
  );
  const id = Number(info.lastInsertRowid);
  replaceHonorMembers(id, members);
  replaceClassTags(id, classes);
  logAudit(req, 'honor-archive-create', fields.title, { id, comp_id: fields.comp_id, members: members.length });
  const row = db.prepare('SELECT * FROM honor WHERE id = ?').get(id);
  res.status(201).json({ id, item: archiveRows(req, [row])[0], message: '荣誉已登记' });
});

r.put('/archive/:id', authRequired, archiveEditGate, (req, res) => {
  const h = req.honor;
  const b = req.body || {};
  const admin = isHonorAdmin(req);
  const fields = archiveFields({ ...b, __admin: admin }, h);
  if (!fields.title) return res.status(400).json({ error: '奖项名称必填' });
  if (!fields.event_name) return res.status(400).json({ error: '比赛名称必填' });
  let nextMembers = null;
  if (b.members !== undefined) nextMembers = normalizeMembers(b.members);
  else if (b.winner !== undefined) nextMembers = normalizeMembers(b.winner);
  if (nextMembers && !nextMembers.length) return res.status(400).json({ error: '至少添加一名获奖成员' });
  const winner = nextMembers ? nextMembers.map((m) => m.name).join('、') : h.winner;
  const classes = b.class_tags !== undefined ? normClassTags(b.class_tags) : null;
  if (classes === null && b.class_tags !== undefined) return res.status(400).json({ error: `班级最多 ${MAX_CLASS_TAGS} 个` });
  db.prepare(
    `UPDATE honor SET
       title = ?, winner = ?, award_level = ?, prize_rank = ?, comp_id = ?, event_name = ?,
       competition_year = ?, award_category = ?, project_name = ?, issuing_org = ?, certificate_no = ?,
       team_id = ?, team_name = ?, award_date = ?, description = ?, is_active = ?, show_on_wall = ?,
       verification_status = ?, sort_order = ?, update_time = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(
    fields.title, winner, fields.award_level, fields.prize_rank, fields.comp_id, fields.event_name,
    fields.competition_year, fields.award_category, fields.project_name, fields.issuing_org,
    fields.certificate_no, fields.team_id, fields.team_name, fields.award_date, fields.description,
    fields.is_active, fields.show_on_wall, fields.verification_status, fields.sort_order, h.id
  );
  if (nextMembers) replaceHonorMembers(h.id, nextMembers);
  if (classes) replaceClassTags(h.id, classes);
  logAudit(req, 'honor-archive-update', fields.title, { id: h.id, verification_status: fields.verification_status });
  const row = db.prepare('SELECT * FROM honor WHERE id = ?').get(h.id);
  res.json({ item: archiveRows(req, [row])[0], message: '荣誉档案已更新' });
});

r.delete('/archive/:id', authRequired, archiveEditGate, (req, res) => {
  const h = req.honor;
  purgeHonor(h);
  db.prepare('DELETE FROM honor WHERE id = ?').run(h.id);
  db.prepare(
    `DELETE FROM honor_tag WHERE kind = 'class'
     AND id NOT IN (SELECT DISTINCT tag_id FROM honor_tag_link)`
  ).run();
  logAudit(req, 'honor-archive-delete', h.title, { id: h.id });
  res.json({ message: '荣誉档案已删除' });
});

r.post('/archive/:id/file', authRequired, archiveEditGate, archiveUp.single('file'), archiveUploadErr, (req, res) => {
  if (!req.file) return res.status(400).json({ error: '请选择要上传的材料' });
  const mime = sniffHonorFile(req.file.path);
  if (!mime || !ALLOW_FILE_MIME.has(mime)) {
    discardUploads([req.file]);
    return res.status(400).json({ error: '材料不是有效的图片或 PDF 文件' });
  }
  const count = db.prepare('SELECT COUNT(*) AS n FROM honor_file WHERE honor_id = ?').get(req.honor.id).n;
  if (count >= 20) {
    discardUploads([req.file]);
    return res.status(400).json({ error: '每条荣誉最多保存 20 份材料' });
  }
  const used = db.prepare(
    `SELECT COALESCE((SELECT SUM(image_size) FROM honor), 0)
          + COALESCE((SELECT SUM(size) FROM honor_file), 0) AS n`
  ).get().n;
  if (used + Number(req.file.size || 0) > HONOR_QUOTA) {
    discardUploads([req.file]);
    return res.status(413).json({ error: '荣誉材料总量已达上限' });
  }
  const kind = ARCHIVE_FILE_KINDS.has(String(req.body.kind || '')) ? String(req.body.kind) : 'certificate';
  const sort = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM honor_file WHERE honor_id = ?').get(req.honor.id).n;
  const info = db.prepare(
    `INSERT INTO honor_file (honor_id, kind, orig_name, store_name, mime, size, sort_order)
     VALUES (?,?,?,?,?,?,?)`
  ).run(req.honor.id, kind, String(req.file.originalname || 'material'), basename(req.file.filename), mime, Number(req.file.size) || 0, sort);
  logAudit(req, 'honor-file-upload', req.honor.title, { honor_id: req.honor.id, kind, mime });
  const row = db.prepare('SELECT * FROM honor WHERE id = ?').get(req.honor.id);
  res.status(201).json({ id: Number(info.lastInsertRowid), item: archiveRows(req, [row])[0], message: '材料已上传' });
});

r.get('/archive/:id/file/:fid', (req, res) => {
  const h = db.prepare('SELECT * FROM honor WHERE id = ?').get(Number(req.params.id));
  if (!h) return res.status(404).json({ error: '材料不存在' });
  const publicOk = !!(h.is_active && h.show_on_wall && h.verification_status === 'verified');
  if (!publicOk && !req.user) return res.status(404).json({ error: '材料不存在' });
  const f = db.prepare('SELECT * FROM honor_file WHERE id = ? AND honor_id = ?').get(Number(req.params.fid), h.id);
  if (!f) return res.status(404).json({ error: '材料不存在' });
  const abs = absPathByName(f.store_name);
  if (!abs || !existsSync(abs)) return res.status(404).json({ error: '材料文件已丢失' });
  res.type(ALLOW_FILE_MIME.has(f.mime) ? f.mime : 'application/octet-stream');
  res.sendFile(abs);
});

r.delete('/archive/:id/file/:fid', authRequired, archiveEditGate, (req, res) => {
  const f = db.prepare('SELECT * FROM honor_file WHERE id = ? AND honor_id = ?').get(Number(req.params.fid), req.honor.id);
  if (!f) return res.status(404).json({ error: '材料不存在' });
  unlinkQuiet(absPathByName(f.store_name));
  db.prepare('DELETE FROM honor_file WHERE id = ?').run(f.id);
  logAudit(req, 'honor-file-delete', req.honor.title, { honor_id: req.honor.id, file_id: f.id });
  const row = db.prepare('SELECT * FROM honor WHERE id = ?').get(req.honor.id);
  res.json({ item: archiveRows(req, [row])[0], message: '材料已删除' });
});

// GET /api/honor/:id/image —— 公开出图
// 「公开 / 需登录」的全部差别就是下面这一行闸门：想改成登录可见，
// 把 `!h.is_active && !hasAdminPerm(req.user, 'honor')` 换成 `!req.user` 即可（前端需同步改成 blob 取图）。
r.get('/:id/image', (req, res) => {
  const h = db.prepare(
    'SELECT id, title, store_name, image_mime, is_active, show_on_wall, verification_status FROM honor WHERE id = ?'
  ).get(Number(req.params.id));
  if (!h) return res.status(404).json({ error: '图片不存在' });
  const publicOk = !!(h.is_active && h.show_on_wall && h.verification_status === 'verified');
  if (!publicOk && !req.user) return res.status(404).json({ error: '图片不存在' });
  let abs = absPathOf(h);
  let mime = h.image_mime;
  if (!abs) {
    const image = primaryArchiveImage(h.id);
    if (image) {
      abs = absPathByName(image.store_name);
      mime = image.mime;
    }
  }
  if (!abs || !existsSync(abs)) return res.status(404).json({ error: '图片文件已丢失，请在后台重新上传' });
  // 用嗅探时定下的 mime，不按扩展名猜；image_ver 变了 URL 才变，故可以放心 immutable
  res.type(ALLOW_MIME.has(mime) ? mime : 'image/jpeg');
  res.sendFile(abs, { maxAge: '365d', immutable: true });
});

// ============ 后台管理（/api/admin/honors） ============
// 鉴权自包含：两行写在文件内，将来谁挂这个 router 都不会漏
export const adminR = Router();
adminR.use(authRequired);
adminR.use(adminPermRequired('honor'));

// GET /api/admin/honors —— 全量（含下架）
adminR.get('/', (_req, res) => {
  const rows = db.prepare(
    `SELECT h.*, u.username AS admin_name FROM honor h
     LEFT JOIN user u ON u.id = h.admin_id ORDER BY h.sort_order DESC, h.id DESC`
  ).all();
  // decorateList 保序且等长，后台私有字段按同下标从原行补回
  const list = decorateList(rows).map((p, i) => ({
    ...p,
    is_active: !!rows[i].is_active,
    image_name: rows[i].image_name || '', // 原始文件名，只给后台看（不是磁盘名）
    admin_name: rows[i].admin_name || '',
    create_time: rows[i].create_time,
  }));
  res.json({ list });
});

// POST /api/admin/honors —— 新建（只建元数据，图片另行 POST /:id/image）
adminR.post('/', (req, res) => {
  const b = req.body || {};
  const title = strField(b.title, 60);
  if (!title) return res.status(400).json({ error: '奖项名称必填（≤60 字）' });
  let sort_order;
  if (b.sort_order === undefined || b.sort_order === null || b.sort_order === '') {
    sort_order = maxSort() + 10; // 缺省排最前（DESC 口径）
  } else {
    sort_order = Number(b.sort_order);
    if (!Number.isInteger(sort_order)) return res.status(400).json({ error: '排序值必须是整数' });
  }
  const is_active = b.is_active !== undefined ? (b.is_active ? 1 : 0) : 1;
  const classes = normClassTags(b.class_tags);
  if (classes === null) {
    return res.status(400).json({ error: `班级最多 ${MAX_CLASS_TAGS} 个，每个 ≤${LIMITS.class_name} 字` });
  }
  const ev = resolveEvent(b);
  const info = db.prepare(
    `INSERT INTO honor (title, winner, award_level, prize_rank, comp_id, event_name,
       award_date, description, sort_order, is_active, admin_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(title, strField(b.winner, LIMITS.winner), strField(b.award_level, LIMITS.award_level),
    strField(b.prize_rank, LIMITS.prize_rank), ev.comp_id, ev.event_name,
    strField(b.award_date, LIMITS.award_date), strField(b.description, LIMITS.description),
    sort_order, is_active, req.user.id, req.user.id);
  const id = Number(info.lastInsertRowid);
  replaceClassTags(id, classes);
  logAudit(req, 'honor-create', title, { id, sort_order, is_active, comp_id: ev.comp_id, classes });
  res.status(201).json({ id, message: '荣誉已添加' });
});

// PUT /api/admin/honors/:id —— 部分更新（`!== undefined` 口径：没传的字段一律不动）
adminR.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const h = db.prepare('SELECT * FROM honor WHERE id = ?').get(id);
  if (!h) return res.status(404).json({ error: '荣誉不存在' });
  const b = req.body || {};
  const title = b.title !== undefined ? strField(b.title, 60) : h.title;
  if (!title) return res.status(400).json({ error: '奖项名称必填（≤60 字）' });
  const pick = (k) => (b[k] !== undefined ? strField(b[k], LIMITS[k]) : (h[k] || ''));
  // ★ is_active / sort_order 必须显式判 undefined：写成 `b.is_active || h.is_active` 会让"下架"永远失败
  //  （0 是 falsy），与 share.js 的 tags / gitee_repo 是同一类「一个值兼职表示缺省与非法」的病
  const is_active = b.is_active !== undefined ? (b.is_active ? 1 : 0) : h.is_active;
  let sort_order = h.sort_order;
  if (b.sort_order !== undefined && b.sort_order !== null && b.sort_order !== '') {
    sort_order = Number(b.sort_order);
    if (!Number.isInteger(sort_order)) return res.status(400).json({ error: '排序值必须是整数' });
  }
  // 赛项沿用部分更新口径：这一键里两个字段都没传就不动；传了任一就整体 resolve（清空=显式 null）
  let { comp_id, event_name } = h;
  comp_id = comp_id ?? null;
  event_name = event_name || '';
  if (b.comp_id !== undefined || b.event_name !== undefined) {
    ({ comp_id, event_name } = resolveEvent(b));
  }
  // 班级：传了 class_tags 才整组替换；不传不动（与图片字段缺省=不动同口径）
  let classes = null;
  if (b.class_tags !== undefined) {
    classes = normClassTags(b.class_tags);
    if (classes === null) {
      return res.status(400).json({ error: `班级最多 ${MAX_CLASS_TAGS} 个，每个 ≤${LIMITS.class_name} 字` });
    }
  }
  db.prepare(
    `UPDATE honor SET title = ?, winner = ?, award_level = ?, prize_rank = ?, comp_id = ?, event_name = ?,
       award_date = ?, description = ?, sort_order = ?, is_active = ?, update_time = CURRENT_TIMESTAMP WHERE id = ?`
  ).run(title, pick('winner'), pick('award_level'), pick('prize_rank'), comp_id, event_name,
    pick('award_date'), pick('description'), sort_order, is_active, id);
  if (classes) replaceClassTags(id, classes);
  logAudit(req, 'honor-update', title, { id, is_active, sort_order, comp_id, classes });
  res.json({ message: '荣誉已更新' });
});

// POST /api/admin/honors/bulk —— 批量建条（每张图一条，标题取文件名，之后再逐条补信息）
adminR.post('/bulk', up.array('images', BULK_MAX), uploadErr, (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: '请选择要上传的图片' });
  const used = db.prepare('SELECT COALESCE(SUM(image_size),0) AS n FROM honor').get().n;
  if (used + files.reduce((s, f) => s + (f.size || 0), 0) > HONOR_QUOTA) {
    discardUploads(files);
    return res.status(413).json({ error: '荣誉墙图片总量已达上限，请先删除一些旧图' });
  }
  // 先全部验完再落库：有任何一个不是图片就整体拒（避免"传 10 张成功 7 张"的半成功态）
  const mimes = files.map((f) => sniffImage(f.path));
  const bad = mimes.filter((m) => !m || !ALLOW_MIME.has(m) || !isInlineOk(m)).length;
  if (bad) {
    discardUploads(files);
    return res.status(400).json({ error: `有 ${bad} 个文件不是有效的图片（${IMG_HINT}）` });
  }
  let base = maxSort();
  files.forEach((f, i) => {
    base += 10;
    const raw = String(f.originalname || '');
    const title = basename(raw, extname(raw)).trim().slice(0, 60) || `荣誉 ${base}`;
    const info = db.prepare(
      'INSERT INTO honor (title, sort_order, is_active, admin_id) VALUES (?,?,1,?)'
    ).run(title, base, req.user.id);
    setImageOf(Number(info.lastInsertRowid), f, mimes[i]);
  });
  logAudit(req, 'honor-bulk', `${files.length} 张奖状`, { count: files.length });
  res.status(201).json({ count: files.length, message: `已创建 ${files.length} 条荣誉，请逐条补充奖项信息` });
});

// POST /api/admin/honors/:id/image —— 上传/替换奖状图（新增与替换同一个动作）
adminR.post('/:id/image', up.single('image'), uploadErr, (req, res) => {
  const id = Number(req.params.id);
  const h = db.prepare('SELECT id, title, store_name FROM honor WHERE id = ?').get(id);
  if (!h) { discardUploads([req.file]); return res.status(404).json({ error: '荣誉不存在' }); }
  if (!req.file) return res.status(400).json({ error: '请选择要上传的图片' });
  const mime = sniffImage(req.file.path);
  // 魔数不认就拒：SVG 是 XML 文本、没有魔数，天然死在这（它能在本站源下执行脚本）；
  // isInlineOk 是第二道 —— 将来有人放宽 ALLOW_MIME 时它还在
  if (!mime || !ALLOW_MIME.has(mime) || !isInlineOk(mime)) {
    discardUploads([req.file]);
    return res.status(400).json({ error: `这不是有效的图片文件（${IMG_HINT}；改了扩展名的文本/SVG 会被拒）` });
  }
  const used = db.prepare('SELECT COALESCE(SUM(image_size),0) AS n FROM honor').get().n;
  if (used + req.file.size > HONOR_QUOTA) {
    discardUploads([req.file]);
    return res.status(413).json({ error: '荣誉墙图片总量已达上限，请先删除一些旧图' });
  }
  const image_ver = setImageOf(id, req.file, mime);
  logAudit(req, 'honor-image-set', h.title, { id, mime, size: req.file.size });
  res.json({ message: '奖状图片已更新', image_ver });
});

// DELETE /api/admin/honors/:id/image —— 删除奖状图（行本身保留，退化成纯文字荣誉）
adminR.delete('/:id/image', (req, res) => {
  const id = Number(req.params.id);
  const h = db.prepare('SELECT id, title, store_name FROM honor WHERE id = ?').get(id);
  if (!h) return res.status(404).json({ error: '荣誉不存在' });
  if (!h.store_name) return res.status(400).json({ error: '这条荣誉本来就没有图片' });
  clearImageOf(id);
  logAudit(req, 'honor-image-clear', h.title, { id });
  res.json({ message: '奖状图片已删除' });
});

// DELETE /api/admin/honors/:id —— 删行 + 删盘（磁盘文件不随 DB 级联）
adminR.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const h = db.prepare('SELECT * FROM honor WHERE id = ?').get(id);
  if (!h) return res.status(404).json({ error: '荣誉不存在' });
  purgeHonor(h);
  db.prepare('DELETE FROM honor WHERE id = ?').run(id); // 桥表靠 ON DELETE CASCADE 自清
  db.prepare(
    `DELETE FROM honor_tag WHERE kind = 'class'
     AND id NOT IN (SELECT DISTINCT tag_id FROM honor_tag_link)`
  ).run(); // 顺手清掉失去引用的班级字典
  logAudit(req, 'honor-delete', h.title, { id });
  res.json({ message: '荣誉已删除' });
});

export default r;
