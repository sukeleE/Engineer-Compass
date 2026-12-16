// 小组协作接口：进度任务对齐 / 进度汇报 / 讨论 / 资料共享 / 设备预约
import { Router } from 'express';
import db from '../db/database.js';
import { authRequired, teamCtx, requirePerm, hasPerm, logAudit, mutedGuard } from './middleware.js';
import { ensureDefaultGroup } from '../lib/teamChat.js';
import { normalizePlan } from './schedule.js';
import { ensureShareToken, RESOURCE_DIR } from './resource.js';
import { existsSync } from 'node:fs';
import { configured as feishuConfigured, feishu as feishuApi, feishuError, tenantToken, userToken, wikiNode } from '../lib/feishuClient.js';
import { blocksToMarkdown } from '../lib/feishuConvert.js';
import { mdToHtml } from '../lib/mdHtml.js';
import { join, basename } from 'node:path';

const r = Router();
r.use(authRequired);

const MAX_FILE = 20 * 1024 * 1024; // 单文件上限 20MB（base64 后约 27MB）
const MAX_ATTACH = 25 * 1024 * 1024; // 单次附件总 base64 上限（留 json 30mb limit 余量）

// 校验并归一化附件数组：[{name,size,mime,data}] 或引用型 [{name,size,mime,url}] → 只留合法项；超限抛错
// 导出供 checkin 路由复用（周期打卡提交与自由汇报同口径）
export function sanitizeAttachments(attachments) {
  if (attachments === undefined || attachments === null) return [];
  if (!Array.isArray(attachments)) throw new Error('attachments 需为数组');
  let total = 0;
  const out = [];
  for (const a of attachments) {
    const name = String(a?.name || '').trim();
    const mime = String(a?.mime || '').trim() || 'application/octet-stream';
    if (!name) continue;
    // 引用型：url 必须是本站分享白名单格式（防任意外链注入），或飞书域链接（docx/file/sheet/wiki，飞书云盘引用）；无 data 不计入总量
    const url = String(a?.url || '');
    if (/^\/api\/resource\/share\/[0-9a-f]{32}$/.test(url) || /^https?:\/\/[^/]*(feishu\.cn|larksuite\.com)\//.test(url)) {
      out.push({ name, size: Number(a?.size) || 0, mime, url });
      continue;
    }
    const data = String(a?.data || '');
    if (!data) continue;
    total += data.length;
    if (total > MAX_ATTACH) throw new Error(`附件过大（总计 ≤${Math.floor(MAX_ATTACH / 1024 / 1024)}MB）`);
    out.push({ name, size: Number(a.size) || 0, mime, data });
  }
  return out;
}

const parseAtt = (s) => { try { return JSON.parse(s || '[]'); } catch { return []; } };
// 时间线先传附件元数据；点击附件时再按 log id 取原文，避免列表响应携带数十 MB base64。
export function publicAttachments(value) {
  const list = Array.isArray(value) ? value : parseAtt(value);
  return list.map((a) => {
    const { data, ...rest } = a || {};
    const raw = String(data || '');
    return {
      ...rest,
      size: Number(rest.size) || (raw ? Math.floor(raw.length * 3 / 4) : 0),
      lazy: !!raw,
    };
  });
}

// 元数据接口只返回轻量附件信息；内联附件通过受鉴权直链接入，避免客户端处理超长 base64。
export function withAttachmentUrls(list, teamId, logId) {
  return (Array.isArray(list) ? list : []).map((a, idx) => {
    if (!a || a.url || (!a.data && !a.lazy)) return a;
    return {
      ...a,
      url: `/api/team/${teamId}/log/${logId}/attachment/${idx}`,
    };
  });
}
// 旧版前端把 {content, attachments} 整个对象存库串化为 "[object Object]"（文字已不可恢复），读取时清洗为空串
export const cleanContent = (s) => (String(s || '') === '[object Object]' ? '' : String(s || ''));

// 批量挂评论：把 type（log/message）目标的评论按 target_id 分组附加
export function attachComments(teamId, type, targets) {
  const ids = targets.map((t) => t.id);
  if (!ids.length) return targets.map((t) => ({ ...t, comments: [] }));
  const rows = db.prepare(
    `SELECT c.id, c.target_id, c.user_id, c.content, c.create_time, COALESCE(u.nickname, u.username) AS nickname
     FROM comment c JOIN user u ON u.id = c.user_id
     WHERE c.team_id = ? AND c.target_type = ? AND c.target_id IN (${ids.map(() => '?').join(',')})
     ORDER BY c.create_time`
  ).all(teamId, type, ...ids);
  const byTarget = {};
  for (const c of rows) (byTarget[c.target_id] ||= []).push(c);
  return targets.map((t) => ({ ...t, comments: byTarget[t.id] || [] }));
}

// POST /api/team/:id/comment — 评论（log 或 message，全体成员可评论）
r.post('/:id/comment/:type/:tid', mutedGuard, (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const type = req.params.type === 'log' ? 'log' : req.params.type === 'message' ? 'message' : null;
  if (!type) return res.status(400).json({ error: '评论目标类型非法' });
  const tid = Number(req.params.tid);
  const targetTable = type === 'log' ? 'progress_log' : 'team_message';
  const target = db.prepare(`SELECT id FROM ${targetTable} WHERE id = ? AND team_id = ?`).get(tid, ctx.team.id);
  if (!target) return res.status(404).json({ error: '评论目标不存在' });
  const content = String((req.body || {}).content || '').trim();
  if (!content) return res.status(400).json({ error: '评论内容必填' });
  if (content.length > 500) return res.status(400).json({ error: '评论最长 500 字' });
  const rr = db.prepare('INSERT INTO comment (team_id, target_type, target_id, user_id, content) VALUES (?,?,?,?,?)')
    .run(ctx.team.id, type, tid, req.user.id, content);
  logAudit(req, 'comment-team', ctx.team.name, { type, target_id: tid });
  res.status(201).json({ id: rr.lastInsertRowid, message: '已评论' });
});

// DELETE /api/team/:id/comment/:cid — 删除评论（本人或组长/成员管理员）
r.delete('/:id/comment/:cid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const c = db.prepare('SELECT * FROM comment WHERE id = ? AND team_id = ?').get(Number(req.params.cid), ctx.team.id);
  if (!c) return res.status(404).json({ error: '评论不存在' });
  const canMod = ctx.isOwner || requirePerm(ctx, res, 'member') === null || c.user_id === req.user.id;
  if (!canMod) return res.status(403).json({ error: '仅本人或管理员可删除' });
  db.prepare('DELETE FROM comment WHERE id = ?').run(c.id);
  res.json({ message: '已删除' });
});

// ==================== 进度对齐 ====================

// POST /api/team/:id/task — 创建任务（task 权限）
r.post('/:id/task', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'task');
  if (deny) return deny;
  const { title, desc, deadline, assignee_id, progress, status } = req.body || {};
  if (!String(title || '').trim()) return res.status(400).json({ error: '任务标题必填' });
  if (assignee_id) {
    const m = db.prepare('SELECT id FROM team_member WHERE team_id = ? AND user_id = ?').get(ctx.team.id, Number(assignee_id));
    if (!m) return res.status(400).json({ error: '负责人不是小组成员' });
  }
  const rr = db.prepare(
    'INSERT INTO team_task (team_id, title, desc, deadline, assignee_id, status, progress) VALUES (?,?,?,?,?,?,?)'
  ).run(ctx.team.id, String(title).trim(), (desc || '').trim() || null, deadline || null,
    assignee_id ? Number(assignee_id) : null, status || 'todo', Math.max(0, Math.min(100, Number(progress) || 0)));
  res.status(201).json({ id: rr.lastInsertRowid, message: '任务已创建' });
});

// PUT /api/team/:id/task/:tid — 更新任务（负责人本人或 task 权限）
r.put('/:id/task/:tid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const task = db.prepare('SELECT * FROM team_task WHERE id = ? AND team_id = ?').get(Number(req.params.tid), ctx.team.id);
  if (!task) return res.status(404).json({ error: '任务不存在' });
  const canEdit = task.assignee_id === req.user.id || requirePerm(ctx, res, 'task') === null;
  if (!canEdit) return res.status(403).json({ error: '仅负责人或「任务管理」权限可修改' });

  const { title, desc, deadline, assignee_id, status, progress } = req.body || {};
  db.prepare(
    'UPDATE team_task SET title = ?, desc = ?, deadline = ?, assignee_id = ?, status = ?, progress = ? WHERE id = ?'
  ).run(
    title !== undefined ? String(title).trim() : task.title,
    desc !== undefined ? ((desc || '').trim() || null) : task.desc,
    deadline !== undefined ? deadline : task.deadline,
    assignee_id !== undefined ? (assignee_id ? Number(assignee_id) : null) : task.assignee_id,
    status || task.status,
    progress !== undefined ? Math.max(0, Math.min(100, Number(progress))) : task.progress,
    task.id
  );
  res.json({ message: '任务已更新' });
});

// DELETE /api/team/:id/task/:tid — 删除任务（task 权限）
r.delete('/:id/task/:tid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'task');
  if (deny) return deny;
  const rr = db.prepare('DELETE FROM team_task WHERE id = ? AND team_id = ?').run(Number(req.params.tid), ctx.team.id);
  if (rr.changes === 0) return res.status(404).json({ error: '任务不存在' });
  res.json({ message: '任务已删除' });
});

// POST /api/team/:id/log — 成员进度汇报（progress 权限；富文本 + 附件）
r.post('/:id/log', mutedGuard, (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'progress');
  if (deny) return deny;
  const { content, attachments } = req.body || {};
  if (content !== undefined && typeof content !== 'string') {
    return res.status(400).json({ error: '汇报内容格式错误' });
  }
  if (!String(content || '').replace(/<[^>]*>/g, '').trim() && !(attachments || []).length) {
    return res.status(400).json({ error: '汇报内容或附件至少填写一项' });
  }
  let att = [];
  try { att = sanitizeAttachments(attachments); } catch (e) { return res.status(413).json({ error: e.message }); }
  const rr = db.prepare('INSERT INTO progress_log (team_id, user_id, content, attachments) VALUES (?,?,?,?)')
    .run(ctx.team.id, req.user.id, String(content || ''), JSON.stringify(att));
  res.status(201).json({ id: rr.lastInsertRowid, message: '进度已汇报' });
});

// GET /api/team/:id/logs — 进度汇报时间线
r.get('/:id/logs', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const limit = Math.min(500, Math.max(1, Math.trunc(Number(req.query.limit || 100)) || 100));
  const metaOnly = String(req.query.meta || '') === '1';
  const rows = db.prepare(
    `SELECT l.id, l.content, l.attachments, l.create_time, u.id AS user_id,
            COALESCE(u.nickname, u.username) AS nickname, u.avatar,
            l.schedule_id, l.period_key, l.self_progress, l.self_rating,
            l.score, l.review, l.featured, l.is_late,
            cs.title AS schedule_title, cs.freq AS schedule_freq,
            ru.nickname AS reviewer_name,
            m.doc_url AS feishu_url
     FROM progress_log l JOIN user u ON u.id = l.user_id
     LEFT JOIN user ru ON ru.id = l.reviewer_id
     LEFT JOIN checkin_schedule cs ON cs.id = l.schedule_id
     LEFT JOIN feishu_doc_map m ON m.biz_type = 'progress_log' AND m.biz_id = l.id
     WHERE l.team_id = ? ORDER BY l.create_time DESC LIMIT ?`
  ).all(ctx.team.id, limit).map((l) => {
    const attachments = metaOnly ? publicAttachments(l.attachments) : parseAtt(l.attachments);
    return {
      ...l,
      content: cleanContent(l.content),
      attachments: withAttachmentUrls(attachments, ctx.team.id, l.id),
      featured: !!l.featured,
      is_late: !!l.is_late,
    };
  });
  res.json(attachComments(ctx.team.id, 'log', rows));
});

// GET /api/team/:id/log/:lid/attachment/:idx — 成员可读取汇报内联图片/文件
r.get('/:id/log/:lid/attachment/:idx', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const log = db.prepare('SELECT attachments FROM progress_log WHERE id = ? AND team_id = ?')
    .get(Number(req.params.lid), ctx.team.id);
  if (!log) return res.status(404).json({ error: '汇报不存在' });
  const list = parseAtt(log.attachments);
  const att = list[Number(req.params.idx)];
  if (!att?.data) return res.status(404).json({ error: '附件不存在' });
  const buffer = Buffer.from(String(att.data), 'base64');
  const filename = basename(String(att.name || `attachment_${req.params.idx}`));
  res.set('Content-Type', String(att.mime || 'application/octet-stream'));
  res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.set('Cache-Control', 'private, max-age=300');
  res.send(buffer);
});

// PUT /api/team/:id/log/:lid — 编辑进度汇报（本人或组长）
r.put('/:id/log/:lid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const log = db.prepare('SELECT * FROM progress_log WHERE id = ? AND team_id = ?').get(Number(req.params.lid), ctx.team.id);
  if (!log) return res.status(404).json({ error: '汇报不存在' });
  if (log.user_id !== req.user.id && !ctx.isOwner) return res.status(403).json({ error: '仅本人或组长可编辑' });
  const { content, attachments } = req.body || {};
  if (content !== undefined && typeof content !== 'string') return res.status(400).json({ error: '汇报内容格式错误' });
  // 附件不传时保留原附件；传入则重新校验归一化
  let attJson = log.attachments;
  if (attachments !== undefined) {
    try { attJson = JSON.stringify(sanitizeAttachments(attachments)); }
    catch (e) { return res.status(413).json({ error: e.message }); }
  }
  db.prepare('UPDATE progress_log SET content = ?, attachments = ? WHERE id = ?')
    .run(content !== undefined ? content : log.content, attJson, log.id);
  res.json({ message: '汇报已更新' });
});

// DELETE /api/team/:id/log/:lid — 删除进度汇报（本人或组长）
r.delete('/:id/log/:lid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const log = db.prepare('SELECT * FROM progress_log WHERE id = ? AND team_id = ?').get(Number(req.params.lid), ctx.team.id);
  if (!log) return res.status(404).json({ error: '汇报不存在' });
  if (log.user_id !== req.user.id && !ctx.isOwner) return res.status(403).json({ error: '仅本人或组长可删除' });
  db.prepare('DELETE FROM progress_log WHERE id = ?').run(log.id);
  res.json({ message: '汇报已删除' });
});

// ==================== 计划同步（成员备赛计划 + 学习日程，供小组对齐） ====================

// GET /api/team/:id/plans — 小组成员的竞赛备赛计划与学习日程
r.get('/:id/plans', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const members = db.prepare(
    `SELECT u.id, u.nickname, u.real_name FROM team_member tm JOIN user u ON u.id = tm.user_id
     WHERE tm.team_id = ? ORDER BY tm.join_time`
  ).all(ctx.team.id);
  // 多角色聚合：user_id → 角色名数组（最高 level 优先）
  const roleMap = {};
  for (const x of db.prepare(
    `SELECT tmr.user_id, tr.name AS role_name FROM team_member_role tmr
     JOIN team_role tr ON tr.id = tmr.role_id
     WHERE tmr.team_id = ? ORDER BY tr.level DESC, tr.id`
  ).all(ctx.team.id)) (roleMap[x.user_id] ||= []).push(x.role_name);

  const rows = members.map((m) => {
    const schedules = db.prepare(
      `SELECT s.id, s.plan_json, s.create_time, c.name AS comp_name, c.short_name
       FROM user_schedule s LEFT JOIN competition c ON c.id = s.comp_id WHERE s.user_id = ? ORDER BY s.create_time DESC`
    ).all(m.id).map((s) => {
      const plan = normalizePlan(JSON.parse(s.plan_json || '{}'));
      const all = plan.phases.flatMap((p) => p.tasks || []);
      return {
        id: s.id, comp_name: s.comp_name || '未知竞赛', short_name: s.short_name,
        phaseCount: plan.phases.length,
        done: all.filter((t) => t.done).length, total: all.length,
        phases: plan.phases.map((p) => ({ phase: p.phase, date: p.date, done: p.tasks.filter((t) => t.done).length, total: p.tasks.length })),
      };
    });
    const studies = db.prepare(
      `SELECT id, topic, level, goal, hours, plan_json, create_time FROM user_study WHERE user_id = ? ORDER BY create_time DESC`
    ).all(m.id).map((s) => {
      const plan = normalizePlan(JSON.parse(s.plan_json || '{}'));
      const all = plan.phases.flatMap((p) => p.tasks || []);
      return {
        id: s.id, topic: s.topic, level: s.level,
        phaseCount: plan.phases.length,
        done: all.filter((t) => t.done).length, total: all.length,
        phases: plan.phases.map((p) => ({ phase: p.phase, date: p.date, done: p.tasks.filter((t) => t.done).length, total: p.tasks.length })),
      };
    });
    return { user_id: m.id, nickname: m.nickname, real_name: m.real_name || '', role_names: roleMap[m.id] || [], role_name: (roleMap[m.id] || [])[0] || null, is_owner: m.id === ctx.team.owner_id, schedules, studies };
  });
  res.json(rows);
});

// ==================== 讨论 ====================

// GET /api/team/:id/messages — 讨论消息
r.get('/:id/messages', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  // 旧版客户端兜底：消息统一归属默认群「小组讨论」
  const dg = ensureDefaultGroup(ctx.team.id, ctx.team.owner_id);
  const rows = db.prepare(
    `SELECT m.id, m.content, m.attachments, m.create_time, u.id AS user_id,
            COALESCE(u.nickname, u.username) AS nickname
     FROM team_message m JOIN user u ON u.id = m.user_id
     WHERE m.chat_group_id = ? ORDER BY m.create_time DESC LIMIT 200`
  ).all(dg.id).map((m) => ({ ...m, content: cleanContent(m.content), attachments: parseAtt(m.attachments) }));
  res.json(attachComments(ctx.team.id, 'message', rows));
});

// POST /api/team/:id/message — 发消息（message 权限；可附图片）
r.post('/:id/message', mutedGuard, (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'message');
  if (deny) return deny;
  const { content, attachments } = req.body || {};
  if (content !== undefined && typeof content !== 'string') {
    return res.status(400).json({ error: '消息内容格式错误' });
  }
  if (!String(content || '').trim() && !(attachments || []).length) {
    return res.status(400).json({ error: '消息内容或图片至少填写一项' });
  }
  let att = [];
  try { att = sanitizeAttachments(attachments); } catch (e) { return res.status(413).json({ error: e.message }); }
  const dg = ensureDefaultGroup(ctx.team.id, ctx.team.owner_id);
  const rr = db.prepare('INSERT INTO team_message (team_id, chat_group_id, user_id, content, attachments) VALUES (?,?,?,?,?)')
    .run(ctx.team.id, dg.id, req.user.id, String(content || ''), JSON.stringify(att));
  res.status(201).json({ id: rr.lastInsertRowid, message: '已发送' });
});

// DELETE /api/team/:id/message/:mid — 删除（本人或 task 权限持有者——用 message 权限管理员）
r.delete('/:id/message/:mid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const msg = db.prepare('SELECT * FROM team_message WHERE id = ? AND team_id = ?').get(Number(req.params.mid), ctx.team.id);
  if (!msg) return res.status(404).json({ error: '消息不存在' });
  // 原写法 requirePerm 副作用先发 403 导致本人也删不了；改用 hasPerm 无副作用短路判断
  const canMod = ctx.isOwner || msg.user_id === req.user.id || hasPerm(ctx, 'task');
  if (!canMod) return res.status(403).json({ error: '仅本人或管理员可删除' });
  db.prepare("DELETE FROM comment WHERE target_type = 'message' AND target_id = ?").run(msg.id);
  db.prepare('DELETE FROM team_message WHERE id = ?').run(msg.id);
  res.json({ message: '已删除' });
});

// PUT /api/team/:id/message/:mid — 编辑讨论消息（本人或组长/管理员）
r.put('/:id/message/:mid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const msg = db.prepare('SELECT * FROM team_message WHERE id = ? AND team_id = ?').get(Number(req.params.mid), ctx.team.id);
  if (!msg) return res.status(404).json({ error: '消息不存在' });
  // 注意：requirePerm 无权限时会副作用式先发 403，故本人/组长判断必须在前（短路）；改用无副作用的 hasPerm
  const canMod = ctx.isOwner || msg.user_id === req.user.id || hasPerm(ctx, 'task');
  if (!canMod) return res.status(403).json({ error: '仅本人或管理员可编辑' });
  const { content, attachments } = req.body || {};
  if (content !== undefined && typeof content !== 'string') return res.status(400).json({ error: '消息内容格式错误' });
  // 附件不传时保留原附件；传入则重新校验归一化
  let attJson = msg.attachments;
  if (attachments !== undefined) {
    try { attJson = JSON.stringify(sanitizeAttachments(attachments)); }
    catch (e) { return res.status(413).json({ error: e.message }); }
  }
  db.prepare('UPDATE team_message SET content = ?, attachments = ? WHERE id = ?')
    .run(content !== undefined ? content : msg.content, attJson, msg.id);
  res.json({ message: '消息已更新' });
});

// ==================== 资料共享 ====================

// GET /api/team/:id/files — 文件列表（引用型附带 share_url：分享被撤销后为 null，前端显示失效）
r.get('/:id/files', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const rows = db.prepare(
    `SELECT f.id, f.user_id, f.file_name, f.file_size, f.file_type, f.create_time, u.nickname AS uploader, f.resource_ref, f.external_url,
            CASE WHEN f.resource_ref IS NOT NULL AND ur.share_token IS NOT NULL
                 THEN '/api/resource/share/' || ur.share_token END AS share_url
     FROM team_file f JOIN user u ON u.id = f.user_id
     LEFT JOIN user_resource ur ON ur.id = f.resource_ref
     WHERE f.team_id = ? ORDER BY f.create_time DESC`
  ).all(ctx.team.id);
  res.json(rows);
});

// POST /api/team/:id/file — 上传资料（file_upload 权限；base64 JSON，零依赖）
r.post('/:id/file', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'file_upload');
  if (deny) return deny;
  const { file_name, file_type, data } = req.body || {};
  const name = String(file_name || '').trim();
  if (!name) return res.status(400).json({ error: '文件名必填' });
  if (!data) return res.status(400).json({ error: '文件内容为空' });
  const buf = Buffer.from(String(data), 'base64');
  if (buf.length > MAX_FILE) return res.status(413).json({ error: `文件过大（≤${MAX_FILE / 1024 / 1024}MB）` });
  const rr = db.prepare('INSERT INTO team_file (team_id, user_id, file_name, file_size, file_type, data) VALUES (?,?,?,?,?,?)')
    .run(ctx.team.id, req.user.id, name, buf.length, (file_type || '').trim() || null, buf.toString('base64'));
  res.status(201).json({ id: rr.lastInsertRowid, file_name: name, file_size: buf.length, message: '已上传' });
});

// POST /api/team/:id/file/ref — 从「我的资源」引用（file_upload 权限；不复制文件，只存引用 +
// 复用资源分享 token；撤销分享后组内引用即失效——公开链接语义的必然）
r.post('/:id/file/ref', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'file_upload');
  if (deny) return deny;
  const rid = Number(req.body?.resource_id);
  if (!Number.isInteger(rid) || rid <= 0) return res.status(400).json({ error: '飞书导入逻辑已更新，请按 Ctrl+F5 强制刷新页面后重试' });
  const src = db.prepare('SELECT * FROM user_resource WHERE id = ?').get(rid);
  if (!src) return res.status(404).json({ error: '资源不存在' });
  if (src.user_id !== req.user.id) return res.status(403).json({ error: '只能引用自己「我的资源」里的文件' });
  const share = ensureShareToken(src.id);
  const rr = db.prepare('INSERT INTO team_file (team_id, user_id, file_name, file_size, file_type, resource_ref, data) VALUES (?,?,?,?,?,?,NULL)')
    .run(ctx.team.id, req.user.id, src.file_name, src.file_size, src.file_type, src.id);
  res.status(201).json({ id: rr.lastInsertRowid, file_name: src.file_name, file_size: src.file_size, share_url: share.url, message: '已引用' });
});


const FEISHU_DOC_IMAGE_MAX = 18 * 1024 * 1024; // 文档内嵌图片总量上限：给 HTML/base64/DB 留余量，整体仍受 team_file 20MB 约束
const FEISHU_TYPE_PATH = {
  docx: 'docx', doc: 'docs', sheet: 'sheets', sheets: 'sheets', slides: 'slides',
  file: 'file', wiki: 'wiki', wikis: 'wiki', base: 'base', bitable: 'base',
  mindnote: 'mindnotes', mindnotes: 'mindnotes', folder: 'drive/folder',
};

async function pickFeishuToken(userId) {
  try {
    const u = await userToken(userId);
    if (u) return u;
  } catch { /* 用户 token 失效时尝试应用身份 */ }
  return tenantToken();
}

function normalizeFeishuPickUrl(card) {
  const raw = String(card?.url || '').trim();
  const direct = safeFeishuUrl(raw);
  if (direct) return direct;
  const token = String(card?.token || '').trim();
  const type = String(card?.feishu_type || card?.type || '').toLowerCase();
  const seg = FEISHU_TYPE_PATH[type];
  if (!token || !seg) return null;
  const base = (process.env.FEISHU_URL_BASE || 'https://feishu.cn').replace(/\/+$/, '');
  return safeFeishuUrl(`${base}/${seg}/${encodeURIComponent(token)}`);
}

async function feishuRawDownload(urlPath, token, label) {
  const up = await feishuApi(urlPath, { token, raw: true });
  const ct = String(up.headers.get('content-type') || '');
  if (ct.includes('application/json')) {
    const j = await up.json().catch(() => ({}));
    throw new Error(j.msg || j.error || `${label}失败（code=${j.code ?? ''}）`);
  }
  if (!up.ok) throw new Error(`${label}失败（HTTP ${up.status}）`);
  const buf = Buffer.from(await up.arrayBuffer());
  return { buf, contentType: ct.split(';')[0].trim() || 'application/octet-stream' };
}

async function fetchDocxBlocks(docId, token) {
  const items = [];
  let pageToken = '';
  do {
    const q = `/open-apis/docx/v1/documents/${encodeURIComponent(docId)}/blocks?page_size=500${pageToken ? `&page_token=${encodeURIComponent(pageToken)}` : ''}`;
    const { ok, data } = await feishuApi(q, { token });
    if (!ok) throw feishuError(data, '文档 Block 读取失败');
    items.push(...(data.data?.items || []));
    pageToken = data.data?.has_more ? data.data?.page_token || '' : '';
  } while (pageToken);
  return items;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeGeneratedDocHtml(body) {
  // Markdown 正文已由 mdToHtml 转义；这里再约束链接和图片协议，文档在前端沙箱 iframe 中展示。
  return body
    .replace(/<a\s+([^>]*?)href="([^"]*)"([^>]*)>/gi, (m, pre, url, post) => {
      const safe = /^(https?:|mailto:|#|\/)/i.test(url);
      return `<a ${pre}href="${safe ? url : '#'}"${post}>`;
    })
    .replace(/<img\s+([^>]*?)src="([^"]*)"([^>]*)>/gi, (m, pre, url, post) => {
      if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(url)) return m;
      return '<span class="missing-image">外部图片未内嵌</span>';
    });
}

async function buildFeishuDocArchive(docId, fallbackName, token) {
  const [items, meta] = await Promise.all([
    fetchDocxBlocks(docId, token),
    feishuApi(`/open-apis/docx/v1/documents/${encodeURIComponent(docId)}`, { token }).catch(() => ({ ok: false })),
  ]);
  const title = meta.ok ? (meta.data?.data?.document?.title || fallbackName || '飞书文档') : (fallbackName || '飞书文档');

  const imageTokens = [...new Set(items
    .filter((b) => b.image && (b.image.token || b.image.file_token))
    .map((b) => b.image.token || b.image.file_token))];
  const imageData = new Map();
  let imageBytes = 0;
  for (const mediaToken of imageTokens) {
    const d = await feishuRawDownload(`/open-apis/drive/v1/medias/${encodeURIComponent(mediaToken)}/download`, token, '飞书图片下载');
    if (!d.contentType.startsWith('image/')) throw new Error('飞书图片返回了非图片内容');
    imageBytes += d.buf.length;
    if (imageBytes > FEISHU_DOC_IMAGE_MAX) throw new Error('文档图片总量超过 18MB，已改为保存飞书链接');
    imageData.set(mediaToken, `data:${d.contentType};base64,${d.buf.toString('base64')}`);
  }

  let md = blocksToMarkdown(items);
  let embedded = 0;
  md = md.replace(/^>\s*📎\s*\[(.*?)\]\s*file_token:\s*(\S+)\s*$/gm, (m, label, mediaToken) => {
    const data = imageData.get(mediaToken);
    if (!data) return m;
    embedded += 1;
    const alt = (label || '飞书图片').replace(/[\r\n\[\]]/g, '').trim() || '飞书图片';
    return `![${alt}](${data})`;
  });

  const body = safeGeneratedDocHtml(mdToHtml(md));
  const safeTitle = escapeHtml(title || '飞书文档');
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.75;color:#1f2937;max-width:900px;margin:0 auto;padding:32px 28px;background:#fff}
h1,h2,h3,h4{line-height:1.35;color:#111827;margin:1.2em 0 .55em}p{margin:.55em 0}img{max-width:100%;height:auto;border-radius:8px;margin:8px 0}
table{border-collapse:collapse;width:100%;display:block;overflow-x:auto;margin:12px 0}th,td{border:1px solid #d1d5db;padding:7px 10px}th{background:#f3f4f6}
pre{background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto}code{font-family:Consolas,monospace}
blockquote{margin:8px 0;padding:8px 14px;border-left:4px solid #93c5fd;background:#eff6ff;color:#1e3a8a}.archive-note{font-size:12px;color:#6b7280;border-bottom:1px solid #e5e7eb;padding-bottom:12px;margin-bottom:22px}
</style></head><body><div class="archive-note">由飞书文档导入 · 图片已内嵌，组内预览不依赖飞书权限</div>${body}</body></html>`;
  return {
    file_name: title || fallbackName || '飞书文档',
    file_type: 'text/html;charset=utf-8',
    data: Buffer.from(html, 'utf8').toString('base64'),
    file_size: Buffer.byteLength(html, 'utf8'),
    images: embedded,
  };
}

function insertFeishuLinkRow(ctx, req, card, url, extra = {}) {
  const name = String(extra.file_name || card.file_name || card.name || '飞书资源').trim().slice(0, 150) || '飞书资源';
  const fileType = String(extra.file_type || card.file_type || card.mime || '').trim().slice(0, 100);
  const size = Math.max(0, Math.min(Number(extra.file_size || card.file_size || card.size) || 0, 1024 * 1024 * 1024));
  const rr = db.prepare(
    'INSERT INTO team_file (team_id, user_id, file_name, file_size, file_type, resource_ref, external_url, data) VALUES (?,?,?,?,?,NULL,?,NULL)'
  ).run(ctx.team.id, req.user.id, name, size, fileType, url);
  logAudit(req, 'team-file-feishu-ref', ctx.team.name, { team_file_id: rr.lastInsertRowid, name, url, reason: extra.reason || '' });
  return { id: rr.lastInsertRowid, file_name: name, file_size: size, external_url: url };
}
function safeFeishuUrl(u) {
  try {
    const url = new URL(String(u || '').trim());
    if (url.protocol !== 'https:') return null;
    if (!/(^|\.)(feishu\.cn|larksuite\.com)$/.test(url.hostname)) return null;
    const okPrefix = ['/docx/', '/docs/', '/doc/', '/sheet/', '/sheets/', '/file/', '/files/', '/wiki/', '/wikis/', '/slides/', '/base/', '/bitable/', '/mindnotes/', '/drive/folder/'];
    if (!okPrefix.some((x) => url.pathname.startsWith(x))) return null;
    return url.toString();
  } catch { return null; }
}

// POST /api/team/:id/file/feishu-ref — 从飞书云盘引用文档/文件链接（file_upload 权限；不复制文件，权限由飞书侧控制）
r.post('/:id/file/feishu-ref', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'file_upload');
  if (deny) return deny;
  const url = safeFeishuUrl(req.body?.url);
  if (!url) return res.status(400).json({ error: '仅支持飞书/Lark 文档、表格或云盘文件链接' });
  const name = String(req.body?.file_name || req.body?.name || '').trim().slice(0, 150);
  if (!name) return res.status(400).json({ error: '文件名必填' });
  const fileType = String(req.body?.file_type || '').trim().slice(0, 100);
  const size = Math.max(0, Math.min(Number(req.body?.file_size) || 0, 1024 * 1024 * 1024));
  const rr = db.prepare(
    'INSERT INTO team_file (team_id, user_id, file_name, file_size, file_type, resource_ref, external_url, data) VALUES (?,?,?,?,?,NULL,?,NULL)'
  ).run(ctx.team.id, req.user.id, name, size, fileType, url);
  logAudit(req, 'team-file-feishu-ref', ctx.team.name, { team_file_id: rr.lastInsertRowid, name, url });
  res.status(201).json({ id: rr.lastInsertRowid, file_name: name, external_url: url, message: '已引用飞书资源' });
});

// POST /api/team/:id/file/feishu-import — 小组资料一站式导入飞书资源（前端只发选择卡，复制与兜底都在服务端完成）
r.post('/:id/file/feishu-import', async (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'file_upload');
  if (deny) return deny;

  const card = req.body || {};
  const type = String(card.feishu_type || card.type || '').toLowerCase();
  const token = String(card.token || '').trim();
  const fallbackUrl = normalizeFeishuPickUrl(card);
  const linkResponse = (reason) => {
    if (!fallbackUrl) return res.status(400).json({ error: '无法复制飞书资源，且飞书链接不受支持' });
    const row = insertFeishuLinkRow(ctx, req, card, fallbackUrl, { reason });
    return res.status(201).json({ ...row, mode: 'link', message: reason || '已引用飞书链接' });
  };

  let tok = '';
  try {
    if (!feishuConfigured() || !token) return linkResponse('该类型暂不支持复制，已引用飞书链接');
    tok = await pickFeishuToken(req.user.id);
    if (!tok) return linkResponse('飞书授权不可用，已引用飞书链接');

    if (type === 'docx' || type === 'wiki' || type === 'wikis') {
      let docId = token;
      if (type === 'wiki' || type === 'wikis') {
        const node = await wikiNode(token, tok);
        if (node?.obj_type !== 'docx') return linkResponse('该知识库节点不是新版文档，已引用飞书链接');
        docId = node.obj_token;
      }
      const archive = await buildFeishuDocArchive(docId, card.name || card.file_name, tok);
      if (archive.file_size > MAX_FILE) return linkResponse('文档网页归档超过 20MB，已引用飞书链接');
      const rr = db.prepare(
        'INSERT INTO team_file (team_id, user_id, file_name, file_size, file_type, resource_ref, external_url, data) VALUES (?,?,?,?,?,NULL,?,?)'
      ).run(ctx.team.id, req.user.id, ensureFileExt(archive.file_name, 'html'), archive.file_size, archive.file_type, '', archive.data);
      logAudit(req, 'team-file-feishu-import', ctx.team.name, { mode: 'doc_html', team_file_id: rr.lastInsertRowid, images: archive.images });
      return res.status(201).json({
        id: rr.lastInsertRowid, mode: 'doc_html', file_name: ensureFileExt(archive.file_name, 'html'),
        file_size: archive.file_size, images: archive.images,
        message: `已导入为可直接预览的网页文档（内嵌 ${archive.images} 张图片）`,
      });
    }

    if (type === 'file') {
      const d = await feishuRawDownload(`/open-apis/drive/v1/files/${encodeURIComponent(token)}/download`, tok, '飞书文件下载');
      if (d.buf.length > MAX_FILE) return linkResponse('原文件超过 20MB，已引用飞书链接');
      const name = String(card.name || card.file_name || '飞书文件').trim() || '飞书文件';
      const rr = db.prepare(
        'INSERT INTO team_file (team_id, user_id, file_name, file_size, file_type, resource_ref, external_url, data) VALUES (?,?,?,?,?,NULL,?,?)'
      ).run(ctx.team.id, req.user.id, name, d.buf.length, d.contentType, '', d.buf.toString('base64'));
      logAudit(req, 'team-file-feishu-import', ctx.team.name, { mode: 'file_copy', team_file_id: rr.lastInsertRowid, size: d.buf.length });
      return res.status(201).json({ id: rr.lastInsertRowid, mode: 'file_copy', file_name: name, file_size: d.buf.length, message: '已复制到小组资料' });
    }

    return linkResponse('该飞书类型暂不支持复制，已引用飞书链接');
  } catch (e) {
    console.error(`[team] feishu import failed user=${req.user.id} type=${type}: ${e.message}`);
    return linkResponse(`无法复制原文件（${e.message}），已引用飞书链接`);
  }
});

function ensureFileExt(name, ext) {
  const base = String(name || '未命名').trim();
  return new RegExp(`\\.${ext}$`, 'i').test(base) ? base : `${base}.${ext}`;
}

// GET /api/team/file/:fid/text — 小组网页/Markdown 资料预览（成员权限；仅读站内文本型资料）
r.get('/file/:fid/text', (req, res) => {
  const f = db.prepare('SELECT * FROM team_file WHERE id = ?').get(Number(req.params.fid));
  if (!f) return res.status(404).json({ error: '文件不存在' });
  const ctx = teamCtx(f.team_id, req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  if (f.external_url || f.resource_ref) return res.status(400).json({ error: '该资料不是站内文本归档' });
  if (!/^text\/(html|markdown|plain)\b/.test(f.file_type || '')) return res.status(415).json({ error: '该文件类型不支持在线预览' });
  res.json({ id: f.id, file_name: f.file_name, file_type: f.file_type, content: Buffer.from(f.data || '', 'base64').toString('utf8') });
});
// GET /api/team/file/:fid/download — 下载（返回原始字节流；引用型走资源磁盘文件）
r.get('/file/:fid/download', (req, res) => {
  const f = db.prepare('SELECT * FROM team_file WHERE id = ?').get(Number(req.params.fid));
  if (!f) return res.status(404).json({ error: '文件不存在' });
  const ctx = teamCtx(f.team_id, req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  if (f.external_url) return res.redirect(302, f.external_url);
  if (f.resource_ref) {
    // 引用型：从 user_resource 磁盘取（token 在则资源可用；撤销分享 = 引用失效）
    const src = db.prepare('SELECT * FROM user_resource WHERE id = ?').get(f.resource_ref);
    if (!src || !src.share_token) return res.status(410).json({ error: '该引用已失效（分享已被撤销）' });
    if (basename(src.store_path) !== src.store_path) return res.status(404).json({ error: '文件不存在' }); // 防路径穿越
    const abs = join(RESOURCE_DIR, String(src.user_id), src.store_path);
    if (!existsSync(abs)) return res.status(404).json({ error: '文件已丢失，请联系管理员' });
    return res.download(abs, src.file_name);
  }
  res.setHeader('Content-Type', f.file_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.file_name)}`);
  res.send(Buffer.from(f.data, 'base64'));
});

// DELETE /api/team/:id/file/:fid — 删除（上传者本人或 file_delete 权限）
r.delete('/:id/file/:fid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const f = db.prepare('SELECT * FROM team_file WHERE id = ? AND team_id = ?').get(Number(req.params.fid), ctx.team.id);
  if (!f) return res.status(404).json({ error: '文件不存在' });
  const canDel = f.user_id === req.user.id || requirePerm(ctx, res, 'file_delete') === null;
  if (!canDel) return res.status(403).json({ error: '仅上传者或「删除资料」权限可删除' });
  db.prepare('DELETE FROM team_file WHERE id = ?').run(f.id);
  res.json({ message: '已删除' });
});

// ==================== 设备预约 ====================

// POST /api/team/:id/device — 添加设备（device 权限）
r.post('/:id/device', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'device');
  if (deny) return deny;
  const { name, spec } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: '设备名必填' });
  const rr = db.prepare('INSERT INTO team_device (team_id, name, spec) VALUES (?,?,?)')
    .run(ctx.team.id, String(name).trim(), (spec || '').trim() || null);
  res.status(201).json({ id: rr.lastInsertRowid, message: '设备已添加' });
});

// DELETE /api/team/:id/device/:did — 删除设备（device 权限）
r.delete('/:id/device/:did', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'device');
  if (deny) return deny;
  const rr = db.prepare('DELETE FROM team_device WHERE id = ? AND team_id = ?').run(Number(req.params.did), ctx.team.id);
  if (rr.changes === 0) return res.status(404).json({ error: '设备不存在' });
  res.json({ message: '设备已删除' });
});

// GET /api/team/:id/bookings — 预约列表（含预约人与审批状态）
r.get('/:id/bookings', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const mine = String(req.query.mine || '') === '1';
  const rows = db.prepare(
    `SELECT b.*, u.nickname AS user_name, d.name AS device_name
     FROM device_booking b JOIN user u ON u.id = b.user_id JOIN team_device d ON d.id = b.device_id
     WHERE b.team_id = ?${mine ? ' AND b.user_id = ?' : ''}
     ORDER BY b.create_time DESC LIMIT 200`
  ).all(...(mine ? [ctx.team.id, req.user.id] : [ctx.team.id]));
  res.json(rows);
});

// POST /api/team/:id/booking — 提交预约（全体成员；时间段冲突检测）
r.post('/:id/booking', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const { device_id, start_time, end_time, purpose } = req.body || {};
  const device = db.prepare('SELECT * FROM team_device WHERE id = ? AND team_id = ?').get(Number(device_id), ctx.team.id);
  if (!device) return res.status(404).json({ error: '设备不存在' });
  if (!start_time || !end_time || start_time >= end_time) {
    return res.status(400).json({ error: '时间区间非法（需 start < end）' });
  }
  const clash = db.prepare(
    `SELECT id FROM device_booking WHERE device_id = ? AND status = 'approved' AND start_time < ? AND end_time > ? LIMIT 1`
  ).get(device.id, end_time, start_time);
  if (clash) return res.status(409).json({ error: '该时段已有已批准的预约，请更换时间' });
  const rr = db.prepare(
    'INSERT INTO device_booking (team_id, device_id, user_id, start_time, end_time, purpose) VALUES (?,?,?,?,?,?)'
  ).run(ctx.team.id, device.id, req.user.id, start_time, end_time, (purpose || '').trim() || null);
  res.status(201).json({ id: rr.lastInsertRowid, message: '预约已提交，等待审批' });
});

// PUT /api/team/:id/booking/:bid — 审批（device_approve 权限）或本人取消
r.put('/:id/booking/:bid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const booking = db.prepare('SELECT * FROM device_booking WHERE id = ? AND team_id = ?').get(Number(req.params.bid), ctx.team.id);
  if (!booking) return res.status(404).json({ error: '预约不存在' });
  const { status } = req.body || {};
  if (status) { // 审批
    const deny = requirePerm(ctx, res, 'device_approve');
    if (deny) return deny;
    if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: '状态需为 approved / rejected' });
    if (status === 'approved') {
      const clash = db.prepare(
        `SELECT id FROM device_booking WHERE id != ? AND device_id = ? AND status = 'approved' AND start_time < ? AND end_time > ? LIMIT 1`
      ).get(booking.id, booking.device_id, booking.end_time, booking.start_time);
      if (clash) return res.status(409).json({ error: '审批失败：该时段已有批准的预约' });
    }
    db.prepare("UPDATE device_booking SET status = ? WHERE id = ?").run(status, booking.id);
    res.json({ message: status === 'approved' ? '已批准' : '已驳回' });
  } else { // 本人取消
    if (booking.user_id !== req.user.id && !ctx.isOwner) return res.status(403).json({ error: '仅本人或组长可取消' });
    db.prepare("UPDATE device_booking SET status = 'rejected' WHERE id = ?").run(booking.id);
    res.json({ message: '已取消预约' });
  }
});

export default r;
