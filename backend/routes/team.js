// 小组接口：建组/加入/详情、自定义角色（高自由度权限）、成员管理、小组 AI 备赛计划
import { Router } from 'express';
import db from '../db/database.js';
import { authRequired, teamCtx, hasPerm, requirePerm, genInviteCode, PERM_KEYS, logAudit, displayNameOf } from './middleware.js';
import { callDeepSeek } from './ai.js';
import { findPhases } from './schedule.js';
import { sanitizeStars, sanitizeLinks, sanitizeTarget, sanitizeCompletions, deriveMultiDone } from './taskMeta.js';
import { ensureDefaultGroup, addUserToDefaultGroup, removeUserFromTeamGroups } from '../lib/teamChat.js';
import { pushToUsers } from '../lib/wechatPush.js';

const r = Router();
r.use(authRequired); // 以下接口全部需要登录

const DEFAULT_MEMBER_PERMS = ['progress', 'message', 'file_upload']; // 默认"组员"角色
const DEPT_COLORS = ['#285fc7', '#16836b', '#d57a16', '#c84b45', '#5b6f91', '#7c5bb3'];

// 某成员的角色名数组（桥表，level 降序）
const roleNamesOf = (teamId, userId) => db.prepare(
  `SELECT tr.name FROM team_member_role tmr JOIN team_role tr ON tr.id = tmr.role_id
   WHERE tmr.team_id = ? AND tmr.user_id = ? ORDER BY tr.level DESC, tr.id`
).all(teamId, userId).map((x) => x.name);

// 全组成员角色聚合：{ userId: [角色行] }（批量，避免 N+1）
const roleMapOf = (teamId) => {
  const rows = db.prepare(
    `SELECT tmr.user_id, tr.id AS role_id, tr.name AS role_name, tr.level AS role_level
     FROM team_member_role tmr JOIN team_role tr ON tr.id = tmr.role_id
     WHERE tmr.team_id = ? ORDER BY tr.level DESC, tr.id`
  ).all(teamId);
  const m = {};
  for (const rr of rows) (m[rr.user_id] ||= []).push(rr);
  return m;
};

const departmentRowsOf = (teamId) => db.prepare(
  `SELECT d.*,
          COALESCE(NULLIF(u.real_name, ''), u.nickname, u.username, '') AS leader_name,
          (SELECT COUNT(*) FROM team_member tm WHERE tm.department_id = d.id) AS member_count,
          (SELECT COUNT(*) FROM team_task tt WHERE tt.department_id = d.id AND tt.status <> 'done') AS open_task_count
   FROM team_department d
   LEFT JOIN user u ON u.id = d.leader_user_id
   WHERE d.team_id = ?
   ORDER BY d.sort_order, d.id`
).all(teamId);

const normalizeDeptColor = (value) => {
  const color = String(value || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#285fc7';
};

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const phaseEndDate = (dateText) => {
  const matches = String(dateText || '').match(/\d{4}-\d{1,2}-\d{1,2}/g) || [];
  if (matches.length < 2) return null;
  const [year, month, day] = matches[1].split('-');
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

// POST /api/team — 创建小组（组长=创建者，自动建默认"组员"角色）
// 可选 comp_id：AI 按竞赛智能拆分部门（team_role）并生成备赛计划（team_plan）；AI 失败时用子赛项模板兜底
// 对话式建组：直接传 departments [{name,duty}] + plan {phases}（来自 /api/plan-chat team-create 对话），跳过 AI
r.post('/', async (req, res) => {
  const { name, desc, comp_id, departments, plan: planBody } = req.body || {};
  const tname = String(name || '').trim();
  if (!tname) return res.status(400).json({ error: '小组名称必填' });
  if (tname.length > 30) return res.status(400).json({ error: '小组名称过长（≤30字）' });

  let invite = genInviteCode();
  while (db.prepare('SELECT id FROM team WHERE invite_code = ?').get(invite)) invite = genInviteCode();
  let teamId;
  db.exec('BEGIN');
  try {
    const t = db.prepare('INSERT INTO team (name, desc, invite_code, owner_id) VALUES (?,?,?,?)')
      .run(tname, (desc || '').trim() || null, invite, req.user.id);
    teamId = Number(t.lastInsertRowid);
    // 默认组员角色
    db.prepare('INSERT INTO team_role (team_id, name, level, permissions) VALUES (?,?,?,?)')
      .run(teamId, '组员', 0, JSON.stringify(DEFAULT_MEMBER_PERMS));
    // 组长入组（role_id NULL = 组长身份，恒全权限）
    db.prepare('INSERT INTO team_member (team_id, user_id, role_id) VALUES (?,?,NULL)')
      .run(teamId, req.user.id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  // 自动创建默认公开群「小组讨论」（失败不阻断建组，启动迁移兜底）
  try { ensureDefaultGroup(teamId, req.user.id); } catch { /* 迁移兜底 */ }

  // —— 部门与计划：对话结果（departments+plan）优先，否则 AI 智能拆解（部门 + 备赛计划）——
  const aiDepts = []; // 新部门角色 [{id, name}]
  let plan = null, template = false;
  const comp = comp_id ? db.prepare('SELECT * FROM competition WHERE id = ? AND status = ?').get(Number(comp_id), 'active') : null;
  if (Array.isArray(departments) && departments.length) {
    // 对话式建组：按对话确认的部门建角色（level 递增，默认组员权限；「通用」是任务标签不是部门角色）
    let lv = 0;
    for (const d of departments.slice(0, 8)) {
      const dn = String(d?.name || '').trim();
      if (!dn || dn === '通用') continue;
      lv += 1;
      const rr = db.prepare('INSERT INTO team_role (team_id, name, level, permissions) VALUES (?,?,?,?)')
        .run(teamId, dn, lv, JSON.stringify(DEFAULT_MEMBER_PERMS));
      aiDepts.push({ id: rr.lastInsertRowid, name: dn });
    }
  }
  if (planBody && typeof planBody === 'object') {
    const norm = normTeamPlan(planBody, aiDepts);
    if (norm.phases.length) {
      const planJson = { ...(comp ? { comp_id: comp.id, comp_name: comp.name } : {}), ...norm };
      const rr = db.prepare('INSERT INTO team_plan (team_id, comp_id, title, plan_json) VALUES (?,?,?,?)')
        .run(teamId, comp?.id ?? null, comp?.name ?? tname, JSON.stringify(planJson));
      plan = { id: rr.lastInsertRowid, plan: planJson };
    }
  } else if (comp) {
    try {
      const now = new Date();
      const system = `你是工科竞赛团队组建顾问，为竞赛小组设计部门与备赛计划。
竞赛名称:${comp.name}
子赛项:${comp.national_time || comp.timeline_raw || '以官网为准'}
官方比赛时间:${comp.national_time || comp.timeline_raw || '以官网为准'}
当前日期:${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}
要求输出严格 JSON，禁止多余文字，顶级键两个：
1. departments 数组，建议 3-6 个部门，每项 {"name": "部门名", "duty": "职责"}
2. phases 数组，每阶段含 阶段名称、起止日期、任务清单、本阶段硬性达标要求、每周最低学习时长。
   任务每项为对象 {"text": "任务描述", "dept": "部门名"}，dept 必须从 departments 中选；公共任务 dept 用"通用"。
   同一阶段任务按部门拆分、多部门并行推进。`;
      const raw = await callDeepSeek([
        { role: 'system', content: system },
        { role: 'user', content: `为「${comp.name}」设计小组部门分工与备赛计划` },
      ]);
      const parsed = JSON.parse(raw.replace(/^```json\s*|```$/g, '').trim());
      const depts = (parsed.departments || []).map((d) => ({
        name: String(d.name || d.部门名 || '').trim(), duty: String(d.duty || d.职责 || '').trim(),
      })).filter((d) => d.name);
      if (!depts.length) throw new Error('AI 未返回部门');

      // 建部门角色（level 递增，默认组员权限 —— 部门成员可汇报进度/讨论/传资料）
      for (let i = 0; i < depts.length; i++) {
        const rr = db.prepare('INSERT INTO team_role (team_id, name, level, permissions) VALUES (?,?,?,?)')
          .run(teamId, depts[i].name, i + 1, JSON.stringify(DEFAULT_MEMBER_PERMS));
        aiDepts.push({ id: rr.lastInsertRowid, name: depts[i].name });
      }
      // 按新部门生成备赛计划
      const norm = normTeamPlan(parsed, aiDepts);
      if (!norm.phases.length) throw new Error('AI 未返回阶段');
      const planJson = { comp_id: comp.id, comp_name: comp.name, ...norm };
      const rr = db.prepare('INSERT INTO team_plan (team_id, comp_id, title, plan_json) VALUES (?,?,?,?)')
        .run(teamId, comp.id, comp.name, JSON.stringify(planJson));
      plan = { id: rr.lastInsertRowid, plan: planJson };
    } catch {
      // 兜底：模板计划（任务 dept=通用，不建部门）
      const tpl = normTeamPlan(teamTemplatePlan(comp), []);
      tpl.template = true;
      const rr = db.prepare('INSERT INTO team_plan (team_id, comp_id, title, plan_json) VALUES (?,?,?,?)')
        .run(teamId, comp.id, comp.name, JSON.stringify({ comp_id: comp.id, comp_name: comp.name, ...tpl }));
      plan = { id: rr.lastInsertRowid, plan: { ...tpl, comp_name: comp.name } };
      template = true;
    }
  }

  aiDepts.forEach((dept, index) => {
    db.prepare(
      'INSERT OR IGNORE INTO team_department (team_id, name, color, sort_order) VALUES (?,?,?,?)'
    ).run(teamId, dept.name, DEPT_COLORS[index % DEPT_COLORS.length], index);
  });

  const roles = [
    { id: db.prepare('SELECT id FROM team_role WHERE team_id = ? AND name = ?').get(teamId, '组员').id, name: '组员', level: 0, permissions: DEFAULT_MEMBER_PERMS },
    ...aiDepts.map((d) => ({ id: d.id, name: d.name, level: aiDepts.indexOf(d) + 1, permissions: DEFAULT_MEMBER_PERMS })),
  ];
  res.status(201).json({
    id: teamId, name: tname, invite_code: invite, owner_id: req.user.id,
    roles, ai_depts: aiDepts.map((d) => d.name), plan_id: plan?.id ?? null, template,
  });
});

// POST /api/team/join — 邀请码加入
r.post('/join', (req, res) => {
  const code = String((req.body || {}).invite_code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: '邀请码必填' });
  const team = db.prepare('SELECT * FROM team WHERE invite_code = ?').get(code);
  if (!team) return res.status(404).json({ error: '邀请码无效' });
  const exists = db.prepare('SELECT id FROM team_member WHERE team_id = ? AND user_id = ?').get(team.id, req.user.id);
  if (exists) return res.status(409).json({ id: team.id, name: team.name, error: '你已在该小组中' });
  const defaultRole = db.prepare("SELECT id FROM team_role WHERE team_id = ? AND name = '组员' ORDER BY level LIMIT 1").get(team.id);
  db.prepare('INSERT INTO team_member (team_id, user_id, role_id) VALUES (?,?,NULL)')
    .run(team.id, req.user.id);
  if (defaultRole) db.prepare('INSERT INTO team_member_role (team_id, user_id, role_id) VALUES (?,?,?)')
    .run(team.id, req.user.id, defaultRole.id);
  addUserToDefaultGroup(team.id, req.user.id);
  logAudit(req, 'team-join', team.name);
  res.status(201).json({ id: team.id, name: team.name, message: `已加入「${team.name}」` });
});

// GET /api/team/peek?code= — 邀请链接落地前预览（组名/简介/人数/组长/是否已在组）
// 登录即可查（邀请码本身即入组钥匙），不返回成员名单等敏感信息；必须注册在 GET /:id 之前
r.get('/peek', (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: '邀请码必填' });
  const team = db.prepare('SELECT * FROM team WHERE invite_code = ?').get(code);
  if (!team) return res.status(404).json({ error: '邀请码无效' });
  const memberCount = db.prepare('SELECT COUNT(*) AS n FROM team_member WHERE team_id = ?').get(team.id).n;
  const owner = db.prepare('SELECT COALESCE(nickname, username) AS name FROM user WHERE id = ?').get(team.owner_id);
  const isMember = !!db.prepare('SELECT 1 FROM team_member WHERE team_id = ? AND user_id = ?').get(team.id, req.user.id);
  res.json({
    id: team.id, name: team.name, desc: team.desc || '',
    member_count: memberCount, owner_name: owner?.name || '', is_member: isMember,
  });
});

// GET /api/team/users/search?q=&team_id= — 组长拉人用全站搜人（登录即可；排除自己/封禁，
// 带 team_id 时再排除已在组的成员）。⚠️ 必须注册在 GET /:id 之前，否则 'users' 会被当 :id
r.get('/users/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ users: [] });
  const teamId = Number(req.query.team_id) || null;
  // 带 team_id 时必须是该组成员才可拿「排除已在组」的结果，防借搜索枚举某组都有谁
  if (teamId) {
    const ctx = teamCtx(teamId, req.user.id);
    if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  }
  const like = `%${q}%`;
  const users = db.prepare(
    `SELECT id, username, nickname, real_name, avatar FROM user
     WHERE id != ? AND status != 1
       ${teamId ? 'AND id NOT IN (SELECT user_id FROM team_member WHERE team_id = ?)' : ''}
       AND (username LIKE ? OR nickname LIKE ? OR real_name LIKE ?)
     ORDER BY id LIMIT 10`
  ).all(...(teamId ? [req.user.id, teamId] : [req.user.id]), like, like, like);
  res.json({ users });
});

// GET /api/team/my-tasks — 我的小组任务（个人日程页聚合：我所有小组的完整备赛计划，与小组页同一份 plan_json）
// 返回全部部门任务（含 dept/done/done_by）与原始 phase_idx/task_idx（前端回写定位用）；
// 勾选限权由前端按 role_name/is_owner 禁用、后端 POST plan/:pid/task 强制校验（越权 403）
// ⚠️ 必须注册在 GET /:id 之前，否则 'my-tasks' 会被 :id 吞掉
r.get('/my-tasks', (req, res) => {
  const myTeams = db.prepare(
    `SELECT t.id AS team_id, t.name AS team_name, t.owner_id
     FROM team_member tm JOIN team t ON t.id = tm.team_id
     WHERE tm.user_id = ? ORDER BY t.create_time DESC`
  ).all(req.user.id);
  const out = [];
  for (const mt of myTeams) {
    const rows = db.prepare('SELECT id, title, plan_json, update_time FROM team_plan WHERE team_id = ? ORDER BY update_time DESC').all(mt.team_id);
    const plans = [];
    for (const row of rows) {
      let plan;
      try { plan = JSON.parse(row.plan_json || '{}'); } catch { continue; }
      const phases = (plan.phases || []).map((ph, pi) => ({
        phase: ph.phase || '备赛阶段',
        date: ph.date || '',
        phase_idx: pi,
        tasks: (ph.tasks || []).map((t, ti) => {
          const completions = sanitizeCompletions(t.completions);
          return {
            text: t.text, done: !!t.done, dept: t.dept || '通用',
            done_by: t.done_by || null, done_at: t.done_at || null, task_idx: ti,
            stars: sanitizeStars(t.stars), links: sanitizeLinks(t.links),
            mode: t.mode === 'multi' ? 'multi' : 'once',
            target: sanitizeTarget(t.target), completions, count: completions.length,
          };
        }),
      }));
      if (phases.length) plans.push({ id: row.id, title: row.title, comp_name: plan.comp_name || null, update_time: row.update_time, phases });
    }
    if (plans.length) {
      const myRoles = roleNamesOf(mt.team_id, req.user.id);
      out.push({ team_id: mt.team_id, team_name: mt.team_name, role_name: myRoles[0] || null, role_names: myRoles, is_owner: mt.owner_id === req.user.id, plans });
    }
  }
  res.json(out);
});

// GET /api/team/:id — 组详情（成员+角色+统计）
// GET /api/team/:id/departments — 部门与负责人
r.get('/:id/departments', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  res.json(departmentRowsOf(ctx.team.id));
});

// POST /api/team/:id/department — 新建部门
r.post('/:id/department', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'team');
  if (deny) return deny;
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: '部门名称必填' });
  if (name.length > 20) return res.status(400).json({ error: '部门名称不能超过 20 字' });
  const dup = db.prepare('SELECT id FROM team_department WHERE team_id = ? AND name = ?').get(ctx.team.id, name);
  if (dup) return res.status(409).json({ error: '部门名称已存在' });
  const leaderId = Number(req.body?.leader_user_id) || null;
  if (leaderId && !db.prepare('SELECT 1 FROM team_member WHERE team_id = ? AND user_id = ?').get(ctx.team.id, leaderId)) {
    return res.status(400).json({ error: '部门负责人必须是当前小组成员' });
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS n FROM team_department WHERE team_id = ?').get(ctx.team.id).n;
  const result = db.prepare(
    'INSERT INTO team_department (team_id, name, leader_user_id, color, sort_order) VALUES (?,?,?,?,?)'
  ).run(ctx.team.id, name, leaderId, normalizeDeptColor(req.body?.color), maxOrder + 1);
  res.status(201).json({ id: result.lastInsertRowid, name, leader_user_id: leaderId });
});

// PUT /api/team/:id/department/:did — 编辑部门
r.put('/:id/department/:did', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'team');
  if (deny) return deny;
  const did = Number(req.params.did);
  const current = db.prepare('SELECT * FROM team_department WHERE id = ? AND team_id = ?').get(did, ctx.team.id);
  if (!current) return res.status(404).json({ error: '部门不存在' });
  const name = req.body?.name !== undefined ? String(req.body.name).trim() : current.name;
  if (!name) return res.status(400).json({ error: '部门名称不能为空' });
  const leaderId = req.body?.leader_user_id !== undefined ? (Number(req.body.leader_user_id) || null) : current.leader_user_id;
  if (leaderId && !db.prepare('SELECT 1 FROM team_member WHERE team_id = ? AND user_id = ?').get(ctx.team.id, leaderId)) {
    return res.status(400).json({ error: '部门负责人必须是当前小组成员' });
  }
  db.prepare(
    'UPDATE team_department SET name = ?, leader_user_id = ?, color = ?, sort_order = ? WHERE id = ? AND team_id = ?'
  ).run(
    name,
    leaderId,
    req.body?.color !== undefined ? normalizeDeptColor(req.body.color) : current.color,
    req.body?.sort_order !== undefined ? Number(req.body.sort_order) || 0 : current.sort_order,
    did,
    ctx.team.id
  );
  res.json({ id: did, message: '部门已更新' });
});

// DELETE /api/team/:id/department/:did — 非空部门必须先迁移
r.delete('/:id/department/:did', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'team');
  if (deny) return deny;
  const did = Number(req.params.did);
  const dept = db.prepare('SELECT * FROM team_department WHERE id = ? AND team_id = ?').get(did, ctx.team.id);
  if (!dept) return res.status(404).json({ error: '部门不存在' });
  const members = db.prepare('SELECT COUNT(*) AS n FROM team_member WHERE department_id = ? AND team_id = ?').get(did, ctx.team.id).n;
  const tasks = db.prepare('SELECT COUNT(*) AS n FROM team_task WHERE department_id = ? AND team_id = ?').get(did, ctx.team.id).n;
  if (members || tasks) {
    return res.status(409).json({
      error: '部门仍有成员或任务，请先迁移后再删除',
      member_count: members,
      task_count: tasks,
    });
  }
  db.prepare('DELETE FROM team_department WHERE id = ? AND team_id = ?').run(did, ctx.team.id);
  res.json({ message: '部门已删除' });
});

// POST /api/team/:id/member/department — 设置成员主部门
r.post('/:id/member/department', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'team');
  if (deny) return deny;
  const userId = Number(req.body?.user_id);
  const departmentId = Number(req.body?.department_id) || null;
  const member = db.prepare('SELECT * FROM team_member WHERE team_id = ? AND user_id = ?').get(ctx.team.id, userId);
  if (!member) return res.status(404).json({ error: '成员不存在' });
  if (departmentId && !db.prepare('SELECT 1 FROM team_department WHERE id = ? AND team_id = ?').get(departmentId, ctx.team.id)) {
    return res.status(400).json({ error: '部门不存在' });
  }
  db.prepare('UPDATE team_member SET department_id = ? WHERE team_id = ? AND user_id = ?')
    .run(departmentId, ctx.team.id, userId);
  res.json({ message: '成员部门已更新' });
});

// GET /api/team/:id/members — 大团队成员目录，支持搜索、部门筛选和分页
r.get('/:id/members', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const q = String(req.query.q || '').trim();
  const departmentId = Number(req.query.department_id) || null;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.max(1, Math.min(50, Number(req.query.page_size) || 15));
  const roleMap = roleMapOf(ctx.team.id);
  const all = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.real_name, u.avatar, tm.join_time,
            tm.department_id, d.name AS department_name
     FROM team_member tm
     JOIN user u ON u.id = tm.user_id
     LEFT JOIN team_department d ON d.id = tm.department_id
     WHERE tm.team_id = ?
     ORDER BY tm.join_time`
  ).all(ctx.team.id).map((m) => {
    const rs = roleMap[m.id] || [];
    return {
      ...m,
      role_ids: rs.map((x) => x.role_id),
      role_names: rs.map((x) => x.role_name),
      is_owner: m.id === ctx.team.owner_id,
      is_me: m.id === req.user.id,
    };
  }).filter((m) => {
    if (departmentId && m.department_id !== departmentId) return false;
    if (!q) return true;
    return `${m.nickname || ''} ${m.username || ''} ${m.real_name || ''} ${m.department_name || ''} ${(m.role_names || []).join(' ')}`
      .toLowerCase().includes(q.toLowerCase());
  });
  const start = (page - 1) * pageSize;
  res.json({
    total: all.length,
    page,
    page_size: pageSize,
    items: all.slice(start, start + pageSize),
  });
});

// GET /api/team/:id/workbench — 协作首页聚合数据
r.get('/:id/workbench', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const today = todayKey();
  const departments = departmentRowsOf(ctx.team.id);
  const departmentByName = new Map(departments.map((d) => [d.name, d]));
  const roleMap = roleMapOf(ctx.team.id);
  const members = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.real_name, u.avatar, tm.join_time,
            tm.department_id, d.name AS department_name
     FROM team_member tm
     JOIN user u ON u.id = tm.user_id
     LEFT JOIN team_department d ON d.id = tm.department_id
     WHERE tm.team_id = ? ORDER BY tm.join_time`
  ).all(ctx.team.id).map((m) => {
    const rs = roleMap[m.id] || [];
    return {
      ...m,
      role_ids: rs.map((x) => x.role_id),
      role_names: rs.map((x) => x.role_name),
      is_owner: m.id === ctx.team.owner_id,
      is_me: m.id === req.user.id,
    };
  });
  const myMember = members.find((m) => m.id === req.user.id);
  const latestPlan = db.prepare(
    'SELECT * FROM team_plan WHERE team_id = ? ORDER BY update_time DESC, id DESC LIMIT 1'
  ).get(ctx.team.id);
  let plan = null;
  try { plan = latestPlan ? JSON.parse(latestPlan.plan_json || '{}') : null; } catch { plan = null; }
  const planTasks = [];
  (plan?.phases || []).forEach((phase, phaseIndex) => {
    (phase.tasks || []).forEach((task, taskIndex) => {
      const dept = departmentByName.get(task.dept || '');
      const end = phaseEndDate(phase.date);
      planTasks.push({
        id: `plan:${latestPlan.id}:${phaseIndex}:${taskIndex}`,
        source: 'plan',
        plan_id: latestPlan.id,
        phase,
        phase_index: phaseIndex,
        task_index: taskIndex,
        title: task.text,
        done: !!task.done,
        done_at: task.done_at || null,
        department_name: task.dept || '通用',
        department_id: dept?.id || null,
        assignee_id: null,
        assignee_name: task.dept && task.dept !== '通用' ? `${task.dept}负责人` : '全队',
        deadline: end,
        status: task.done ? 'done' : (end && end < today ? 'overdue' : 'todo'),
        blocked: false,
      });
    });
  });
  const standaloneTasks = db.prepare(
    `SELECT t.*, u.nickname AS assignee_name, d.name AS department_name
     FROM team_task t LEFT JOIN user u ON u.id = t.assignee_id
     LEFT JOIN team_department d ON d.id = t.department_id
     WHERE t.team_id = ? ORDER BY t.deadline, t.id`
  ).all(ctx.team.id).map((task) => ({
    ...task,
    id: `task:${task.id}`,
    source: 'task',
    title: task.title,
    department_name: task.department_name || '未分部门',
    status: task.status === 'done' ? 'done' : (task.status === 'blocked' ? 'blocked' : (task.deadline && task.deadline < today ? 'overdue' : task.status || 'todo')),
    blocked: task.status === 'blocked',
  }));
  const tasks = [...planTasks, ...standaloneTasks];
  const myTasks = tasks.filter((task) => {
    if (task.source === 'task') return task.assignee_id === req.user.id && task.status !== 'done';
    return task.status !== 'done' && (
      task.department_name === '通用'
      || (myMember?.department_name && task.department_name === myMember.department_name)
      || ctx.isOwner
    );
  });
  const openTasks = tasks.filter((task) => task.status !== 'done');
  const activeCheckins = db.prepare(
    `SELECT COUNT(*) AS n FROM checkin_schedule
     WHERE team_id = ? AND active = 1
       AND (start_date IS NULL OR start_date <= ?)
       AND (end_date IS NULL OR end_date >= ?)`
  ).get(ctx.team.id, today, today).n;
  const todayReports = db.prepare(
    `SELECT COUNT(DISTINCT user_id) AS n FROM progress_log
     WHERE team_id = ? AND (period_key = ? OR substr(create_time, 1, 10) = ?)`
  ).get(ctx.team.id, today, today).n;
  const activity = db.prepare(
    `SELECT p.id, p.content, p.create_time, COALESCE(NULLIF(u.real_name, ''), u.nickname, u.username, '') AS user_name
     FROM progress_log p JOIN user u ON u.id = p.user_id
     WHERE p.team_id = ? ORDER BY p.create_time DESC, p.id DESC LIMIT 5`
  ).all(ctx.team.id).map((row) => ({
    ...row,
    summary: String(row.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120),
  }));
  const milestonePhase = (plan?.phases || []).find((phase) => (phase.tasks || []).some((task) => !task.done));
  const milestoneTasks = (milestonePhase?.tasks || []).filter((task) => !task.done).length;
  const memberLoad = members.map((member) => {
    const assigned = standaloneTasks.filter((task) => task.assignee_id === member.id && task.status !== 'done').length;
    const deptTasks = planTasks.filter((task) => task.status !== 'done' && task.department_name === member.department_name).length;
    return {
      user_id: member.id,
      task_count: assigned + (member.department_name ? deptTasks : 0),
    };
  });
  res.json({
    team: { ...ctx.team, member_count: members.length, department_count: departments.length },
    me: {
      user_id: req.user.id,
      is_owner: ctx.isOwner,
      department_id: myMember?.department_id || null,
      department_name: myMember?.department_name || null,
      role_names: myMember?.role_names || [],
    },
    perms: {
      team: ctx.isOwner || hasPerm(ctx, 'team'),
      member: ctx.isOwner || hasPerm(ctx, 'member'),
      role: ctx.isOwner || hasPerm(ctx, 'role'),
      task: ctx.isOwner || hasPerm(ctx, 'task'),
      progress: ctx.isOwner || hasPerm(ctx, 'progress'),
      checkin: ctx.isOwner || hasPerm(ctx, 'task'),
      attendance: ctx.isOwner || hasPerm(ctx, 'attendance'),
      message: ctx.isOwner || hasPerm(ctx, 'message'),
      file_upload: ctx.isOwner || hasPerm(ctx, 'file_upload'),
      device: ctx.isOwner || hasPerm(ctx, 'device'),
    },
    stats: {
      plan_total: planTasks.length,
      plan_done: planTasks.filter((task) => task.status === 'done').length,
      open_tasks: openTasks.length,
      my_open_tasks: myTasks.length,
      overdue_tasks: openTasks.filter((task) => task.status === 'overdue').length,
      blocked_tasks: openTasks.filter((task) => task.blocked).length,
      checkin_required: activeCheckins ? members.length : 0,
      checkin_done: activeCheckins ? todayReports : 0,
      reports_required: members.length,
      reports_submitted: todayReports,
    },
    pending_tasks: myTasks.slice(0, 8),
    tasks,
    members: members.map((member) => ({
      ...member,
      load: memberLoad.find((row) => row.user_id === member.id)?.task_count || 0,
    })),
    departments,
    milestone: milestonePhase ? {
      phase: milestonePhase.phase || '当前阶段',
      date: milestonePhase.date || '',
      remaining: milestoneTasks,
    } : null,
    activity,
  });
});

r.get('/:id', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx) return res.status(404).json({ error: '小组不存在' });
  if (!ctx.member) return res.status(403).json({ error: '不是小组成员' });

  const roleMap = roleMapOf(ctx.team.id);
  const members = db.prepare(
    `SELECT u.id, u.username, u.nickname, u.real_name, u.avatar, tm.join_time,
            tm.department_id, d.name AS department_name
     FROM team_member tm JOIN user u ON u.id = tm.user_id
     LEFT JOIN team_department d ON d.id = tm.department_id
     WHERE tm.team_id = ? ORDER BY tm.join_time`
  ).all(ctx.team.id).map((m) => {
    const rs = roleMap[m.id] || [];
    return {
      ...m,
      role_id: rs[0]?.role_id ?? null, role_name: rs[0]?.role_name ?? null, role_level: rs[0]?.role_level ?? null,
      role_ids: rs.map((x) => x.role_id), role_names: rs.map((x) => x.role_name),
      is_owner: m.id === ctx.team.owner_id, is_me: m.id === req.user.id,
    };
  }).sort((a, b) => (b.is_owner - a.is_owner) || ((b.role_level ?? -1) - (a.role_level ?? -1)) || (a.join_time < b.join_time ? -1 : 1));

  const roles = db.prepare('SELECT id, name, level, permissions FROM team_role WHERE team_id = ? ORDER BY level DESC, id').all(ctx.team.id)
    .map((r2) => ({ ...r2, permissions: JSON.parse(r2.permissions || '[]') }));

  const tasks = db.prepare(
    `SELECT t.*, u.nickname AS assignee_name FROM team_task t LEFT JOIN user u ON u.id = t.assignee_id
     WHERE t.team_id = ? ORDER BY t.deadline, t.id`
  ).all(ctx.team.id);

  const devices = db.prepare(
    `SELECT d.*, (SELECT COUNT(*) FROM device_booking b WHERE b.device_id = d.id AND b.status = 'approved'
       AND b.start_time <= datetime('now','localtime') AND b.end_time > datetime('now','localtime')) AS in_use
     FROM team_device d WHERE d.team_id = ? ORDER BY d.id`
  ).all(ctx.team.id);

  res.json({
    team: ctx.team,
    me: {
      user_id: req.user.id, is_owner: ctx.isOwner,
      role: ctx.role ? { id: ctx.role.id, name: ctx.role.name, level: ctx.role.level, permissions: JSON.parse(ctx.role.permissions || '[]') } : null,
      roles: ctx.roles.map((r2) => ({ id: r2.id, name: r2.name, level: r2.level, permissions: JSON.parse(r2.permissions || '[]') })),
    },
    perms: {
      task: hasPerm(ctx, 'task'), progress: hasPerm(ctx, 'progress'), message: hasPerm(ctx, 'message'),
      file_upload: hasPerm(ctx, 'file_upload'), file_delete: hasPerm(ctx, 'file_delete'),
      device: hasPerm(ctx, 'device'), device_approve: hasPerm(ctx, 'device_approve'),
      attendance: hasPerm(ctx, 'attendance'),
      member: hasPerm(ctx, 'member'), role: hasPerm(ctx, 'role'), team: hasPerm(ctx, 'team'),
    },
    members, roles, tasks, devices, departments: departmentRowsOf(ctx.team.id),
  });
});

// PUT /api/team/:id — 小组设置（改名/介绍）
r.put('/:id', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'team');
  if (deny) return deny;
  const { name, desc } = req.body || {};
  if (name !== undefined && !String(name).trim()) return res.status(400).json({ error: '名称不能为空' });
  db.prepare('UPDATE team SET name = ?, desc = ? WHERE id = ?')
    .run(name !== undefined ? String(name).trim() : ctx.team.name, desc !== undefined ? (desc || '').trim() : ctx.team.desc, ctx.team.id);
  res.json({ message: '已更新' });
});

// GET /api/team/:id/invite — 邀请码（member 权限即可，方便拉人）
r.get('/:id/invite', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  logAudit(req, 'team-invite', ctx.team.name);
  res.json({ invite_code: ctx.team.invite_code });
});

// POST /api/team/:id/role — 创建/更新自定义角色（role 权限）
r.post('/:id/role', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'role');
  if (deny) return deny;
  const { name, level, permissions, id } = req.body || {};
  const rname = String(name || '').trim();
  if (!rname) return res.status(400).json({ error: '角色名必填' });
  const perms = Array.isArray(permissions) ? permissions.filter((p) => PERM_KEYS[p]) : [];
  const lv = Math.max(0, Math.min(100, Number(level) || 0));

  if (id) { // 更新
    const role = db.prepare('SELECT * FROM team_role WHERE id = ? AND team_id = ?').get(id, ctx.team.id);
    if (!role) return res.status(404).json({ error: '角色不存在' });
    db.prepare('UPDATE team_role SET name = ?, level = ?, permissions = ? WHERE id = ?')
      .run(rname, lv, JSON.stringify(perms), id);
    res.json({ id, name: rname, level: lv, permissions: perms });
  } else { // 新建
    const dup = db.prepare('SELECT id FROM team_role WHERE team_id = ? AND name = ?').get(ctx.team.id, rname);
    if (dup) return res.status(409).json({ error: '角色名已存在' });
    const rr = db.prepare('INSERT INTO team_role (team_id, name, level, permissions) VALUES (?,?,?,?)')
      .run(ctx.team.id, rname, lv, JSON.stringify(perms));
    res.status(201).json({ id: rr.lastInsertRowid, name: rname, level: lv, permissions: perms });
  }
});

// DELETE /api/team/:id/role/:rid — 删除角色（role 权限；引用该角色的成员降为无角色）
r.delete('/:id/role/:rid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'role');
  if (deny) return deny;
  const role = db.prepare('SELECT * FROM team_role WHERE id = ? AND team_id = ?').get(Number(req.params.rid), ctx.team.id);
  if (!role) return res.status(404).json({ error: '角色不存在' });
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM team_member_role WHERE team_id = ? AND role_id = ?').run(ctx.team.id, role.id);
    db.prepare('UPDATE team_member SET role_id = NULL WHERE team_id = ? AND role_id = ?').run(ctx.team.id, role.id);
    db.prepare('DELETE FROM team_role WHERE id = ?').run(role.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ message: `已删除角色「${role.name}」` });
});

// 校验角色 id 列表都属于本组且 ≤3 个（返回规范化后的数组，非法返回 null + 响应已发出）
function checkRoleIds(ctx, res, ids) {
  if (ids.length > 3) { res.status(400).json({ error: '每个成员最多 3 个角色' }); return null; }
  for (const rid of [...new Set(ids)]) {
    if (!db.prepare('SELECT id FROM team_role WHERE id = ? AND team_id = ?').get(rid, ctx.team.id)) {
      res.status(404).json({ error: '角色不存在' }); return null;
    }
  }
  return [...new Set(ids)];
}

// POST /api/team/:id/member — 调整成员角色（member 权限；role_ids 数组替换全部角色，兼容旧 role_id 单值；组长也可被分配多角色）
r.post('/:id/member', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'member');
  if (deny) return deny;
  const { user_id, role_ids, role_id } = req.body || {};
  const target = db.prepare('SELECT * FROM team_member WHERE team_id = ? AND user_id = ?').get(ctx.team.id, Number(user_id));
  if (!target) return res.status(404).json({ error: '成员不存在' });
  const ids = checkRoleIds(ctx, res, Array.isArray(role_ids) ? role_ids.map(Number) : (role_id != null ? [Number(role_id)] : []));
  if (!ids) return;
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM team_member_role WHERE team_id = ? AND user_id = ?').run(ctx.team.id, target.user_id);
    for (const rid of ids) db.prepare('INSERT INTO team_member_role (team_id, user_id, role_id) VALUES (?,?,?)').run(ctx.team.id, target.user_id, rid);
    db.prepare('UPDATE team_member SET role_id = ? WHERE id = ?').run(ids[0] ?? null, target.id); // 旧字段同步首角色
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ message: '已更新成员角色' });
});

// POST /api/team/:id/member/add — 有「成员管理」权限者（组长恒可）直接把用户拉进组
// body: { user_ids: number[] }（兼容单值 user_id）。不存在/封禁 → 400；已在组 → 跳过并在响应里列名。
// 新成员默认挂「组员」角色（与邀请码加入同口径），入组后发 personal_notice 告知。
r.post('/:id/member/add', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'member');
  if (deny) return deny;
  const raw = req.body || {};
  const ids = (Array.isArray(raw.user_ids) ? raw.user_ids : (raw.user_id != null ? [raw.user_id] : []))
    .map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0);
  if (!ids.length) return res.status(400).json({ error: '请选择要拉入的用户' });
  if (ids.length > 50) return res.status(400).json({ error: '单次最多拉入 50 人' });

  const uniq = [...new Set(ids)];
  const users = db.prepare(`SELECT id, username, nickname, real_name, status FROM user WHERE id IN (${uniq.map(() => '?').join(',')})`).all(...uniq);
  const byId = new Map(users.map((u) => [u.id, u]));
  const bad = uniq.filter((uid) => !byId.has(uid) || byId.get(uid).status === 1);
  if (bad.length) return res.status(400).json({ error: '包含不存在或已封禁的用户，已取消操作' });

  const inTeam = new Set(db.prepare(`SELECT user_id FROM team_member WHERE team_id = ? AND user_id IN (${uniq.map(() => '?').join(',')})`)
    .all(ctx.team.id, ...uniq).map((x) => x.user_id));
  const targets = uniq.filter((uid) => !inTeam.has(uid));
  const skipped = users.filter((u) => inTeam.has(u.id)).map((u) => displayNameOf(u));
  if (!targets.length) return res.status(409).json({ error: '所选用户都已在小组中', skipped });

  const defaultRole = db.prepare("SELECT id FROM team_role WHERE team_id = ? AND name = '组员' ORDER BY level LIMIT 1").get(ctx.team.id);
  db.exec('BEGIN');
  try {
    for (const uid of targets) {
      // role_id 旧字段恒写 NULL，与邀请码加入同口径（角色以桥表为准）
      db.prepare('INSERT INTO team_member (team_id, user_id, role_id) VALUES (?,?,NULL)')
        .run(ctx.team.id, uid);
      if (defaultRole) db.prepare('INSERT INTO team_member_role (team_id, user_id, role_id) VALUES (?,?,?)')
        .run(ctx.team.id, uid, defaultRole.id);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }

  // 新成员同步进默认公开群
  for (const uid of targets) addUserToDefaultGroup(ctx.team.id, uid);

  // 入组通知（COMMIT 后发，失败不影响入组）：同一小组的同类未读通知去重，避免反复拉入刷通知
  const actor = displayNameOf(req.user);
  const link = `/team?team=${ctx.team.id}`;
  try {
    const exists = db.prepare('SELECT 1 FROM personal_notice WHERE user_id = ? AND type = ? AND link = ? AND is_read = 0');
    const ins = db.prepare('INSERT INTO personal_notice (user_id, type, title, content, link) VALUES (?,?,?,?,?)');
    const inserted = [];
    for (const uid of targets) {
      if (exists.get(uid, 'team_add', link)) continue;
      ins.run(uid, 'team_add', '你被加入小组', `${actor} 将你加入了小组「${ctx.team.name}」`, link);
      inserted.push(uid);
    }
    if (inserted.length) pushToUsers(inserted, 'team', {
      title: ctx.team.name, status: '已加入', remark: `${actor} 将你加入了小组`,
    }, 'pages/team/main');
  } catch { /* 通知失败静默 */ }
  logAudit(req, 'team-member-add', ctx.team.name, { added: targets });
  res.status(201).json({
    message: skipped.length ? `已拉入 ${targets.length} 人，${skipped.length} 人已在组内跳过` : `已拉入 ${targets.length} 人`,
    added_count: targets.length, skipped,
  });
});

// POST /api/team/:id/member/self-role — 成员自选角色（≤3，仅限自己；组长也可自选多角色）
r.post('/:id/member/self-role', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const { role_ids } = req.body || {};
  const ids = checkRoleIds(ctx, res, Array.isArray(role_ids) ? role_ids.map(Number) : []);
  if (!ids) return;
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM team_member_role WHERE team_id = ? AND user_id = ?').run(ctx.team.id, req.user.id);
    for (const rid of ids) db.prepare('INSERT INTO team_member_role (team_id, user_id, role_id) VALUES (?,?,?)').run(ctx.team.id, req.user.id, rid);
    db.prepare('UPDATE team_member SET role_id = ? WHERE team_id = ? AND user_id = ?').run(ids[0] ?? null, ctx.team.id, req.user.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ message: '已更新我的角色' });
});

// DELETE /api/team/:id/member/:uid — 移除成员（member 权限；组长不可被移除）
r.delete('/:id/member/:uid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'member');
  if (deny) return deny;
  const uid = Number(req.params.uid);
  if (uid === ctx.team.owner_id) return res.status(400).json({ error: '不能移除组长' });
  const r2 = db.prepare('DELETE FROM team_member WHERE team_id = ? AND user_id = ?').run(ctx.team.id, uid);
  if (r2.changes === 0) return res.status(404).json({ error: '成员不存在' });
  db.prepare('DELETE FROM team_member_role WHERE team_id = ? AND user_id = ?').run(ctx.team.id, uid);
  removeUserFromTeamGroups(ctx.team.id, uid);
  res.json({ message: '已移除成员' });
});

// POST /api/team/:id/transfer — 转让组长（组长本人）
r.post('/:id/transfer', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx) return res.status(404).json({ error: '小组不存在' });
  if (!ctx.isOwner) return res.status(403).json({ error: '仅组长可转让' });
  const { user_id } = req.body || {};
  const target = db.prepare('SELECT * FROM team_member WHERE team_id = ? AND user_id = ?').get(ctx.team.id, Number(user_id));
  if (!target) return res.status(404).json({ error: '目标成员不存在' });
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE team SET owner_id = ? WHERE id = ?').run(Number(user_id), ctx.team.id);
    // 角色保留：组长也可承担部门角色，转让只换组长身份不清角色（旧字段同步各自首个角色）
    for (const uid of [Number(user_id), ctx.team.owner_id]) {
      db.prepare(`UPDATE team_member SET role_id = (SELECT t.role_id FROM team_member_role t
                   WHERE t.team_id = ? AND t.user_id = ? ORDER BY t.role_id LIMIT 1)
                 WHERE team_id = ? AND user_id = ?`).run(ctx.team.id, uid, ctx.team.id, uid);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ message: '已转让组长' });
});

// DELETE /api/team/:id — 解散小组（组长）
r.delete('/:id', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx) return res.status(404).json({ error: '小组不存在' });
  if (!ctx.isOwner) return res.status(403).json({ error: '仅组长可解散小组' });
  db.prepare('DELETE FROM team WHERE id = ?').run(ctx.team.id);
  res.json({ message: '小组已解散' });
});

// ========== 小组 AI 备赛计划（部门拆分 / 任务分配 / 组长修改 / 全员跟进） ==========
// plan_json: { comp_id, comp_name, phases:[{phase,date,check_standard,week_hours,tasks:[{text,done,dept,role_id}]}] }
// dept=部门（角色名），role_id=对应 team_role id（角色删除后 dept 名仍可展示）
const canEditPlan = (ctx) => ctx.isOwner || hasPerm(ctx, 'team');

// 归一化：任意 AI 结构 → 统一 phases（任务带 dept/role_id；dept 匹配不到角色 → '通用'）
// 计划说明（desc）：编辑弹窗手输或飞书文档导入（mdToHtml 渲染的 HTML 片段）。
// 展示端 v-html —— 手输原始 HTML 可能带 script/事件属性，存库前白名单消毒（mdToHtml 产物本身安全）
function sanitizeHtmlFragment(s) {
  return String(s || '').slice(0, 20000)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(javascript|vbscript):/gi, '');
}

function normTeamPlan(plan, roles) {
  const phases = findPhases(plan).map((ph) => ({
    phase: ph.phase || ph.阶段名称 || '备赛阶段',
    date: ph.date || ph.起止日期 || '',
    check_standard: ph.check_standard || ph.达标要求 || '',
    week_hours: ph.week_hours || 0,
    tasks: (ph.tasks || ph.任务清单 || []).map((t) => {
      const raw = typeof t === 'string' ? { text: t } : t || {};
      const text = String(raw.text ?? raw.任务名称 ?? '').trim();
      if (!text) return null;
      const dept = String(raw.dept || raw.部门 || '').trim();
      const role = roles.find((x) => x.name === dept);
      // done_by/done_at 必须保留（老任务无该字段 → null），否则组长编辑保存会抹掉完成人与完成日期（月历按完成日聚合）
      const task = {
        text, done: !!raw.done, dept: role ? role.name : (dept || '通用'), role_id: role?.id ?? null,
        done_by: raw.done_by || null, done_at: raw.done_at || null,
        stars: sanitizeStars(raw.stars), links: sanitizeLinks(raw.links),
        mode: raw.mode === 'multi' ? 'multi' : 'once',
        target: sanitizeTarget(raw.target),
        completions: sanitizeCompletions(raw.completions),
      };
      deriveMultiDone(task); // 多次任务完成度校正（count>=target → done，任何读入口一致）
      return task;
    }).filter(Boolean),
  })).filter((p) => p.tasks.length);
  return { phases, desc: sanitizeHtmlFragment(plan.desc) };
}

// 兜底模板：无 DeepSeek key / AI 结构异常 → 子赛项生成基础计划（任务标记通用）
function teamTemplatePlan(comp) {
  const subs = db.prepare('SELECT phase_name, check_standard FROM competition_process WHERE comp_id = ? ORDER BY sub_event_order').all(comp.id);
  return {
    phases: subs.map((s, i) => ({
      phase: s.phase_name,
      date: comp.start_month ? `${comp.start_month}月` : '',
      tasks: [
        { text: '熟悉规则与往届作品', dept: '通用' },
        { text: '按达标要求逐项练习', dept: '通用' },
      ],
      check_standard: s.check_standard,
      week_hours: 10,
      order: i + 1,
    })),
  };
}

// GET /api/team/:id/plan — 小组备赛计划列表（成员可见）
r.get('/:id/plan', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const rows = db.prepare('SELECT * FROM team_plan WHERE team_id = ? ORDER BY update_time DESC').all(ctx.team.id);
  res.json(rows.map((row) => ({ ...row, plan: JSON.parse(row.plan_json || '{}') })));
});

// POST /api/team/:id/plan/generate — AI 按小组部门拆分生成备赛计划（组长/小组设置权限）
r.post('/:id/plan/generate', async (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  if (!canEditPlan(ctx)) return res.status(403).json({ error: '仅组长可生成小组计划' });
  const { comp_id } = req.body || {};
  const comp = db.prepare('SELECT * FROM competition WHERE id = ? AND status = ?').get(Number(comp_id), 'active');
  if (!comp) return res.status(404).json({ error: '竞赛不存在或未转正' });

  const roles = db.prepare('SELECT id, name FROM team_role WHERE team_id = ? ORDER BY level DESC, id').all(ctx.team.id);
  const roleNames = roles.map((x) => x.name);

  let plan;
  try {
    const now = new Date();
    const system = `你是工科竞赛备赛规划师，为团队制定分工计划。
竞赛名称:${comp.name}
当前日期:${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}
官方比赛时间:${comp.national_time || comp.timeline_raw || '以官网为准'}
团队部门:${roleNames.join('、') || '（未设置部门，任务标记为通用）'}
要求：
1. 输出严格 JSON：顶级键 phases（数组），每阶段含 阶段名称、起止日期、任务清单、本阶段硬性达标要求、每周最低学习时长。
2. 任务清单每项为对象 {"text": "任务描述", "dept": "部门名"}，dept 必须从团队部门中选；公共任务 dept 用"通用"。
3. 同一阶段任务按部门拆分、多部门并行推进，避免单人串行依赖。
禁止多余文字，直接返回json。`;
    const raw = await callDeepSeek([
      { role: 'system', content: system },
      { role: 'user', content: `为「${comp.name}」制定团队备赛计划，按部门拆分任务` },
    ]);
    const parsed = JSON.parse(raw.replace(/^```json\s*|```$/g, '').trim());
    plan = normTeamPlan(parsed, roles);
    if (!plan.phases.length) throw new Error('AI 返回结构异常（无阶段数据）');
  } catch {
    plan = normTeamPlan(teamTemplatePlan(comp), roles);
    plan.template = true; // 兜底模板标记（前端提示「无 AI 服务，已用模板」）
  }
  const planJson = { comp_id: comp.id, comp_name: comp.name, ...plan };
  const rr = db.prepare('INSERT INTO team_plan (team_id, comp_id, title, plan_json) VALUES (?,?,?,?)')
    .run(ctx.team.id, comp.id, comp.name, JSON.stringify(planJson));
  res.status(201).json({ id: rr.lastInsertRowid, title: comp.name, template: !!plan.template, plan: planJson });
});

// POST /api/team/:id/plan — 新建/保存小组计划（组长/小组设置权限；任务级勾选走 :pid/task）
r.post('/:id/plan', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  if (!canEditPlan(ctx)) return res.status(403).json({ error: '仅组长可修改小组计划' });
  const { id, title, plan_json, comp_id } = req.body || {};
  if (!plan_json || typeof plan_json !== 'object') return res.status(400).json({ error: 'plan_json 必填（计划对象）' });
  const roles = db.prepare('SELECT id, name FROM team_role WHERE team_id = ?').all(ctx.team.id);
  const norm = normTeamPlan(plan_json, roles);
  if (!norm.phases.length) return res.status(400).json({ error: '计划至少包含一个阶段和任务' });
  const t = String(title || '').trim();

  if (id) {
    const p = db.prepare('SELECT * FROM team_plan WHERE id = ? AND team_id = ?').get(Number(id), ctx.team.id);
    if (!p) return res.status(404).json({ error: '计划不存在' });
    const merged = { ...JSON.parse(p.plan_json || '{}'), ...norm };
    db.prepare('UPDATE team_plan SET title = ?, plan_json = ?, comp_id = ?, update_time = CURRENT_TIMESTAMP WHERE id = ?')
      .run(t || p.title, JSON.stringify(merged), comp_id ? Number(comp_id) : p.comp_id, p.id);
    logAudit(req, 'team-plan', ctx.team.name, { action: 'update' });
    return res.json({ id: p.id, message: '已保存' });
  }
  const rr = db.prepare('INSERT INTO team_plan (team_id, comp_id, title, plan_json) VALUES (?,?,?,?)')
    .run(ctx.team.id, comp_id ? Number(comp_id) : null, t || '小组备赛计划', JSON.stringify({ ...norm, comp_id: comp_id ? Number(comp_id) : null }));
  logAudit(req, 'team-plan', ctx.team.name, { action: 'create' });
  res.status(201).json({ id: rr.lastInsertRowid, message: '已创建' });
});

// POST /api/team/:id/plan/:pid/task — 勾选任务 / 更新评星与暂存链接（本部门成员操作本部门任务；通用任务全员；组长/小组设置权限可操作一切）
// 勾选记录完成人 done_by（取消勾选清空）——与个人日程页共用此接口，天然双向同步
// 面板只改评星/链接时不传 done（undefined 守卫：不得改动完成状态/完成人）
r.post('/:id/plan/:pid/task', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const { phase_idx, task_idx, done, stars, links } = req.body || {};
  const p = db.prepare('SELECT * FROM team_plan WHERE id = ? AND team_id = ?').get(Number(req.params.pid), ctx.team.id);
  if (!p) return res.status(404).json({ error: '计划不存在' });
  const plan = JSON.parse(p.plan_json || '{}');
  const task = plan.phases?.[Number(phase_idx)]?.tasks?.[Number(task_idx)];
  if (!task) return res.status(400).json({ error: '任务不存在' });
  // 部门限权：dept 为空按通用；组长（is_owner）或「小组设置」权限可操作任何任务
  const dept = task.dept || '通用';
  const allowed = canEditPlan(ctx) || dept === '通用' || ctx.roles.some((rr) => rr.name === dept);
  if (!allowed) return res.status(403).json({ error: `仅「${dept}」成员可勾选该任务` });
  // 多次任务禁止直接勾选（完成/撤销走 /task/complete 端点，done 为达标派生）
  if (task.mode === 'multi' && done !== undefined) {
    return res.status(400).json({ error: '多次任务请使用「完成一次 / 撤销」操作' });
  }
  if (done !== undefined) {
    task.done = !!done;
    task.done_by = task.done ? (req.user.nickname || req.user.username) : null;
    // 完成日期（本地时区 YYYY-MM-DD）：月历视图按完成日聚合；取消勾选清空
    const d = new Date();
    task.done_at = task.done ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
  }
  if (stars !== undefined) {
    const s = sanitizeStars(stars);
    if (s === null && stars !== null) return res.status(400).json({ error: 'stars 必须为 0-5 整数或 null' });
    task.stars = s;
  }
  if (links !== undefined) {
    if (!Array.isArray(links)) return res.status(400).json({ error: 'links 必须为数组' });
    task.links = sanitizeLinks(links);
  }
  db.prepare('UPDATE team_plan SET plan_json = ?, update_time = CURRENT_TIMESTAMP WHERE id = ?')
    .run(JSON.stringify(plan), p.id);
  res.json({ phase_idx: Number(phase_idx), task_idx: Number(task_idx), done: task.done, done_by: task.done_by, done_at: task.done_at, stars: task.stars ?? null, links: task.links ?? [], message: '已更新' });
});

// POST /api/team/:id/plan/:pid/task/split — 原子拆分任务（仅组长/小组设置权限）
// 原位替换 tasks[task_idx] 为多个子任务，继承原任务部门；不走全量保存（聚合视图缺 check_standard/week_hours，全量保存会抹掉阶段达标）
r.post('/:id/plan/:pid/task/split', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  if (!canEditPlan(ctx)) return res.status(403).json({ error: '仅组长可拆分任务' });
  const { phase_idx, task_idx, subtasks } = req.body || {};
  const p = db.prepare('SELECT * FROM team_plan WHERE id = ? AND team_id = ?').get(Number(req.params.pid), ctx.team.id);
  if (!p) return res.status(404).json({ error: '计划不存在' });
  const plan = JSON.parse(p.plan_json || '{}');
  const tasks = plan.phases?.[Number(phase_idx)]?.tasks;
  const task = tasks?.[Number(task_idx)];
  if (!task) return res.status(400).json({ error: '任务不存在' });
  const subs = (Array.isArray(subtasks) ? subtasks : [])
    .map((s) => String(s ?? '').trim()).filter(Boolean).slice(0, 12);
  if (!subs.length) return res.status(400).json({ error: 'subtasks 至少一项' });
  tasks.splice(Number(task_idx), 1, ...subs.map((text) => ({
    text, done: false, dept: task.dept || '通用', role_id: task.role_id ?? null,
  })));
  db.prepare('UPDATE team_plan SET plan_json = ?, update_time = CURRENT_TIMESTAMP WHERE id = ?')
    .run(JSON.stringify(plan), p.id);
  logAudit(req, 'team-plan', ctx.team.name, { action: 'task-split' });
  res.json({ phase_idx: Number(phase_idx), task_idx: Number(task_idx), count: subs.length, message: '已拆分子任务' });
});

// POST /api/team/:id/plan/:pid/task/complete — 多次任务：设定模式/目标次数、完成一次、撤销完成记录
// mode/target 设定仅组长（canEditPlan）；complete=true 完成一次（权限同勾选：组长/通用/本部门）；
// undo=index 撤销第 index 条记录（仅本人记录或组长）。任何操作后重算派生 done/done_at/done_by 落库：
// done = 完成记录数 >= 目标次数，达标时间/完成人为第 target 条记录（月历/统计/导出消费派生值，逻辑不变）
r.post('/:id/plan/:pid/task/complete', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  const { phase_idx, task_idx, mode, target, complete, undo } = req.body || {};
  const p = db.prepare('SELECT * FROM team_plan WHERE id = ? AND team_id = ?').get(Number(req.params.pid), ctx.team.id);
  if (!p) return res.status(404).json({ error: '计划不存在' });
  const plan = JSON.parse(p.plan_json || '{}');
  const task = plan.phases?.[Number(phase_idx)]?.tasks?.[Number(task_idx)];
  if (!task) return res.status(400).json({ error: '任务不存在' });
  const dept = task.dept || '通用';
  const allowed = canEditPlan(ctx) || dept === '通用' || ctx.roles.some((rr) => rr.name === dept);
  if (!allowed) return res.status(403).json({ error: `仅「${dept}」成员可操作该任务` });

  // 1) 设定模式/目标次数（仅组长/小组设置权限）
  if (mode !== undefined || target !== undefined) {
    if (!canEditPlan(ctx)) return res.status(403).json({ error: '仅组长可设定任务类型' });
    const newMode = mode === undefined ? task.mode : (mode === 'multi' ? 'multi' : 'once');
    if (newMode === 'multi') {
      const t = target !== undefined ? sanitizeTarget(target) : task.target;
      if (target !== undefined && t === null) return res.status(400).json({ error: '目标次数必须为 1-100 整数' });
      task.target = t || 3;
      if (task.mode !== 'multi') {
        task.mode = 'multi';
        // once→multi 迁移历史完成：原任务已完成且有完成信息 → 生成一条记录（保留旧完成记录）
        if (task.done && (task.done_by || task.done_at)) {
          const d = new Date();
          task.completions = [{
            by: task.done_by || '已完成',
            at: task.done_at || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
            uid: null,
          }];
        } else {
          task.completions = [];
        }
      }
    } else {
      // multi→once：清空完成记录与目标，done/done_at/done_by 保持现状
      task.mode = 'once';
      task.target = null;
      task.completions = [];
    }
  }

  // 2) 完成一次（权限同勾选）
  if (complete) {
    if (task.mode !== 'multi') return res.status(400).json({ error: '该任务为一次任务，请直接勾选完成' });
    const d = new Date();
    task.completions = (task.completions || []).concat([{
      by: req.user.nickname || req.user.username,
      at: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      uid: req.user.id,
    }]);
  }

  // 3) 撤销完成记录（本人或组长）
  if (undo !== undefined) {
    const i = Number(undo);
    const list = task.completions || [];
    if (!Number.isInteger(i) || i < 0 || i >= list.length) return res.status(400).json({ error: '完成记录不存在' });
    const rec = list[i];
    if (!canEditPlan(ctx) && rec.uid !== req.user.id) return res.status(403).json({ error: '仅本人或组长可撤销该记录' });
    task.completions.splice(i, 1);
  }

  // 4) 派生重算：done = count >= target；达标时间/完成人为第 target 条记录
  task.completions = sanitizeCompletions(task.completions || []);
  if (task.mode === 'multi') {
    const count = task.completions.length;
    task.done = count >= (task.target || 3);
    const reach = task.completions[(task.target || 3) - 1];
    task.done_at = reach ? reach.at : null;
    task.done_by = reach ? reach.by : null;
  }

  db.prepare('UPDATE team_plan SET plan_json = ?, update_time = CURRENT_TIMESTAMP WHERE id = ?')
    .run(JSON.stringify(plan), p.id);
  logAudit(req, 'team-plan', ctx.team.name, { action: 'task-complete' });
  res.json({
    phase_idx: Number(phase_idx), task_idx: Number(task_idx),
    mode: task.mode, target: task.target, done: task.done,
    done_by: task.done_by, done_at: task.done_at,
    stars: task.stars ?? null, links: task.links ?? [],
    completions: task.completions, count: task.completions.length,
  });
});

// DELETE /api/team/:id/plan/:pid — 删除小组计划（组长/小组设置权限）
r.delete('/:id/plan/:pid', (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  if (!ctx || !ctx.member) return res.status(403).json({ error: '不是小组成员' });
  if (!canEditPlan(ctx)) return res.status(403).json({ error: '仅组长可删除小组计划' });
  const r2 = db.prepare('DELETE FROM team_plan WHERE id = ? AND team_id = ?').run(Number(req.params.pid), ctx.team.id);
  if (r2.changes === 0) return res.status(404).json({ error: '计划不存在' });
  res.json({ message: '已删除' });
});

// ========== AI 智能分组（成员与角色页）：按成员信息+部门+竞赛建议分组 ==========
// 仅返回建议（assignments），不写入；前端确认后逐个调用 POST /:id/member 应用（member 权限）
r.post('/:id/ai-grouping', async (req, res) => {
  const ctx = teamCtx(Number(req.params.id), req.user.id);
  const deny = requirePerm(ctx, res, 'member');
  if (deny) return deny;

  const members = db.prepare(
    `SELECT u.id, u.nickname, u.username
     FROM team_member tm JOIN user u ON u.id = tm.user_id
     WHERE tm.team_id = ? AND u.id <> ?` // 组长不可被改角色，不参与分组
  ).all(ctx.team.id, ctx.team.owner_id);
  const memberRoles = roleMapOf(ctx.team.id); // user_id → [{role_id,role_name,role_level}]
  for (const m of members) m.role_names = (memberRoles[m.id] || []).map((x) => x.role_name);
  const roles = db.prepare(`SELECT id, name FROM team_role WHERE team_id = ? AND name <> '组员' ORDER BY level DESC, id`).all(ctx.team.id);
  if (!members.length) return res.json({ message: '暂无其他成员', assignments: [] });
  if (!roles.length) return res.json({ message: '还没有部门角色，先创建部门（如：机械组/电控组/软件组）', assignments: [] });

  const compName = db.prepare(`SELECT plan_json FROM team_plan WHERE team_id = ? ORDER BY update_time DESC LIMIT 1`)
    .get(ctx.team.id)?.plan_json || '';
  const compTitle = (() => { try { return JSON.parse(compName).comp_name; } catch { return ''; } })();

  let assignments = [];
  try {
    const system = `你是竞赛小组管理助手，为成员智能分组。
竞赛:${compTitle || '（未关联具体竞赛）'}
部门:${roles.map((x) => x.name).join('、')}
成员:${JSON.stringify(members.map((m) => ({ user_id: m.id, nickname: m.nickname || m.username, current_role: (m.role_names || []).join('、') || '无' })))}
要求输出严格 JSON：{"assignments":[{"user_id":12,"role_name":"机械组"}]}，role_name 必须从部门中选择。
根据成员昵称/当前角色判断最合适部门；无法判断时归入最贴近的部门；不要遗漏任何成员。禁止多余文字。`;
    const raw = await callDeepSeek([{ role: 'system', content: system }, { role: 'user', content: '请给出分组建议' }]);
    const parsed = JSON.parse(raw.replace(/^```json\s*|```$/g, '').trim());
    const suggest = Array.isArray(parsed.assignments) ? parsed.assignments : [];
    for (const a of suggest) {
      const m = members.find((x) => x.id === Number(a.user_id));
      const role = roles.find((x) => x.name === String(a.role_name || '').trim());
      if (m && role && !m.suggested) {
        m.suggested = true;
        assignments.push({ user_id: m.id, nickname: m.nickname || m.username, current_role: (m.role_names || []).join('、') || '无', suggest_role: role.name, suggest_role_id: role.id });
      }
    }
    // 补漏：AI 遗漏的成员 → 不强制分配（交给前端展示）
  } catch {
    return res.json({ message: 'AI 服务不可用，无法生成分组建议', assignments: [] });
  }

  if (!assignments.length) return res.json({ message: 'AI 未给出有效分组建议，请稍后再试', assignments: [] });
  res.json({ message: `AI 建议将 ${assignments.length} 名成员分组`, assignments });
});

export default r;
