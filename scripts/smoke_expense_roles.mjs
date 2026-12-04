// 报销整理：共同负责人 / 组员自建小队 / 队长添加成员 角色冒烟。
import { DEFAULT_API, openProbeDb } from './lib/probeDb.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const XLSX = require('../backend/node_modules/xlsx');

const BASE = process.env.PROBE_API || DEFAULT_API;
const stamp = Date.now().toString().slice(-8);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => cond
  ? (pass++, console.log(`✅ ${name}`))
  : (fail++, console.log(`❌ ${name}${extra ? ` ← ${extra}` : ''}`));

const req = async (path, opts = {}) => {
  const res = await fetch(BASE + path, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
};
const api = async (path, opts = {}) => {
  const out = await req(path, opts);
  if (!out.res.ok) throw new Error(`${opts.method || 'GET'} ${path} → ${out.res.status} ${JSON.stringify(out.data)}`);
  return out.data;
};
const expect = (path, status, opts = {}) => req(path, opts)
  .then((out) => ({ ok: out.res.status === status, got: out.res.status, data: out.data }));

let db;
let got;
try {
  const register = async (key, nick, real) => {
    const user = await api('/auth/register', {
      method: 'POST',
      body: { email: `exp_role_${key}_${stamp}@test.dev`, password: 'pass123456', nickname: nick },
    });
    const named = await api('/auth/real-name', {
      method: 'PUT', token: user.token, body: { real_name: real },
    });
    return { ...user, user: named.user };
  };
  const primary = await register('primary', '主负责人', '赵主');
  const manager = await register('manager', '共同负责人', '钱共');
  const leader = await register('leader', '自建队长', '孙队');
  const outsider = await register('outsider', '无关人员', '李外');

  const project = await api('/expense', {
    method: 'POST', token: primary.token,
    body: { name: `角色冒烟${stamp}`, event: '角色测试' },
  });
  const pid = Number(project.id);
  const code = project.code;
  ok('创建报销项目，默认不允许组员自建小队', project.code && !project.allow_member_teams);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['姓名'], ['成员甲'], ['成员乙、成员丙'],
  ]), '导入一队');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['姓名'], ['成员丁'],
  ]), '导入二队');
  const rosterBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const fd = new FormData();
  fd.append('file', new Blob([rosterBuffer]), '分队名单.xlsx');
  const previewRes = await fetch(`${BASE}/expense/roster/preview`, {
    method: 'POST', headers: { Authorization: `Bearer ${primary.token}` }, body: fd,
  });
  const preview = await previewRes.json();
  ok('多工作表 Excel 可预览为分队伍名单',
    previewRes.ok && preview.total_teams === 2 && preview.total_members === 4
      && preview.teams.some((t) => t.name === '导入一队' && t.members.length === 3),
    JSON.stringify(preview));

  const wb2 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([
    ['小队', '姓名'], ['红队', '张三'], ['红队', '李四'], ['蓝队', '王五'],
  ]), '总表');
  const fd2 = new FormData();
  fd2.append('file', new Blob([XLSX.write(wb2, { type: 'buffer', bookType: 'xlsx' })]), '单表分队.xlsx');
  const preview2Res = await fetch(`${BASE}/expense/roster/preview`, {
    method: 'POST', headers: { Authorization: `Bearer ${primary.token}` }, body: fd2,
  });
  const preview2 = await preview2Res.json();
  ok('单表“小队+姓名”两列可自动分组',
    preview2Res.ok && preview2.total_teams === 2 && preview2.total_members === 3
      && preview2.teams.find((t) => t.name === '红队')?.members.length === 2,
    JSON.stringify(preview2));

  const wb3 = XLSX.utils.book_new();
  const wsMerge = XLSX.utils.aoa_to_sheet([
    ['队伍', '姓名'], ['红队', '张三'], ['', '李四'], ['蓝队', '王五'],
  ]);
  wsMerge['!merges'] = [XLSX.utils.decode_range('A2:A3'), XLSX.utils.decode_range('A4:A4')];
  XLSX.utils.book_append_sheet(wb3, wsMerge, '合并单元格');
  const fd3 = new FormData();
  fd3.append('file', new Blob([XLSX.write(wb3, { type: 'buffer', bookType: 'xlsx' })]), '合并队伍.xlsx');
  const preview3Res = await fetch(`${BASE}/expense/roster/preview`, {
    method: 'POST', headers: { Authorization: `Bearer ${primary.token}` }, body: fd3,
  });
  const preview3 = await preview3Res.json();
  ok('合并单元格的队伍列会向下继承',
    preview3Res.ok && preview3.total_teams === 2 && preview3.total_members === 3
      && preview3.teams.find((t) => t.name === '红队')?.members.length === 2,
    JSON.stringify(preview3));

  const wb4 = XLSX.utils.book_new();
  const wsWide = XLSX.utils.aoa_to_sheet([
    ['队伍', '成员', '', '', ''],
    [1, '甲一', '甲二', '甲三', '甲四'],
    [2, '乙一', '乙二', '乙三', '乙四'],
  ]);
  wsWide['!merges'] = [XLSX.utils.decode_range('B1:E1')];
  XLSX.utils.book_append_sheet(wb4, wsWide, '横向成员表');
  const fd4 = new FormData();
  fd4.append('file', new Blob([XLSX.write(wb4, { type: 'buffer', bookType: 'xlsx' })]), '横向成员.xlsx');
  const preview4Res = await fetch(`${BASE}/expense/roster/preview`, {
    method: 'POST', headers: { Authorization: `Bearer ${primary.token}` }, body: fd4,
  });
  const preview4 = await preview4Res.json();
  ok('横向合并的多个成员列会全部读取',
    preview4Res.ok && preview4.total_teams === 2 && preview4.total_members === 8
      && preview4.teams.find((t) => t.name === '1队')?.members.length === 4,
    JSON.stringify(preview4));

  const imported = await api('/expense', {
    method: 'POST', token: primary.token,
    body: { name: `导入名单${stamp}`, event: '导入测试', teams: preview.teams },
  });
  const importedPayload = await api(`/expense/o/${imported.code}`, { token: primary.token });
  ok('创建项目时一次写入队伍与成员，导入队伍不自动指定队长',
    importedPayload.teams.length === 2 && importedPayload.members.length === 4
      && importedPayload.teams.every((t) => t.leader_user_id == null && !t.leader_name));
  await api(`/expense/${imported.id}`, { method: 'DELETE', token: primary.token });

  const customProject = await api('/expense', {
    method: 'POST', token: primary.token,
    body: {
      name: `自定义模板${stamp}`, event: '模板测试',
      template: {
        preset: 'custom',
        categories: [{ name: '签证费', fields: ['date', 'item', 'note'], slots: ['invoice', 'payProof'] }],
      },
    },
  });
  await api(`/expense/${customProject.id}`, {
    method: 'PATCH', token: primary.token,
    body: { template: { preset: 'travel', categories: [{ key: 'train' }, { key: 'hotel' }, { key: 'mail' }] } },
  });
  const travelPayload = await api(`/expense/o/${customProject.code}`, { token: primary.token });
  ok('项目无费用记录时可在设置中切换报销模板',
    travelPayload.project.template.preset === 'travel'
      && travelPayload.categories.map((c) => c.key).join(',') === 'train,hotel,mail');

  await api(`/expense/${customProject.id}`, {
    method: 'PATCH', token: primary.token,
    body: {
      template: {
        preset: 'custom',
        categories: [{ name: '签证费', fields: ['date', 'item', 'note'], slots: ['invoice', 'payProof'] }],
      },
    },
  });
  const customPayload = await api(`/expense/o/${customProject.code}`, { token: primary.token });
  const customCategory = customPayload.categories.find((c) => c.name === '签证费');
  ok('自定义模板可在项目设置中配置费用类别和字段', !!customCategory
    && customCategory.fields.some((f) => f.key === '日期')
    && customCategory.fields.some((f) => f.key === '事项')
    && customCategory.slots.length === 2);
  const customRow = await api(`/expense/o/${customProject.code}/row`, {
    method: 'POST', token: primary.token,
    body: {
      project_pay: true, category: customCategory.key, owner_name: '主负责人',
      data: { 金额: 88, 日期: '2026-12-04', 事项: '签证办理', 备注: '测试' },
    },
  });
  ok('自定义费用类别可写入动态字段', Number(customRow.row.data.金额) === 88 && customRow.row.data.事项 === '签证办理');
  got = await expect(`/expense/o/${customProject.code}/row`, 400, {
    method: 'POST', token: primary.token,
    body: { project_pay: true, category: 'reg', owner_name: '主负责人', data: { 金额: 1 } },
  });
  ok('未启用的内置类别会被模板拦截', got.ok);
  got = await expect(`/expense/${customProject.id}`, 409, {
    method: 'PATCH', token: primary.token,
    body: { template: { preset: 'travel', categories: [{ key: 'train' }] } },
  });
  ok('已有费用记录后不能修改模板', got.ok);
  const customExport = await fetch(`${BASE}/expense/o/${customProject.code}/export/xlsx`);
  ok('自定义模板仍可导出 Excel', customExport.ok && (await customExport.arrayBuffer()).byteLength > 3000);
  await api(`/expense/${customProject.id}`, { method: 'DELETE', token: primary.token });

  got = await expect(`/expense/o/${code}/team`, 403, {
    method: 'POST', token: outsider.token, body: { name: '越权小队' },
  });
  ok('未开放自建时，组员不能创建小队', got.ok);

  const searchBefore = await api(`/expense/users/search?q=${encodeURIComponent('共同负责人')}&project_id=${pid}`, {
    token: primary.token,
  });
  ok('主负责人可搜索需添加的负责人', searchBefore.users.some((u) => Number(u.id) === Number(manager.user.id)));

  const added = await api(`/expense/${pid}/managers`, {
    method: 'POST', token: primary.token, body: { user_id: manager.user.id },
  });
  ok('主负责人可添加共同负责人', added.managers.some((m) => Number(m.id) === Number(manager.user.id)));
  const searchAfter = await api(`/expense/users/search?q=${encodeURIComponent('共同负责人')}&project_id=${pid}`, {
    token: primary.token,
  });
  ok('负责人搜索会排除已添加成员', !searchAfter.users.some((u) => Number(u.id) === Number(manager.user.id)));

  const managerList = await api('/expense', { token: manager.token });
  const managedProject = managerList.find((p) => Number(p.id) === pid);
  ok('共同负责人项目列表包含该项目且标记非创建者', managedProject && managedProject.is_primary === 0);

  const managerPayload = await api(`/expense/${pid}`, { token: manager.token });
  ok('共同负责人进入 owner 管理态但非主负责人',
    managerPayload.me.role === 'owner' && managerPayload.me.canManage === true && managerPayload.me.isPrimary === false);

  got = await expect(`/expense/${pid}/managers`, 403, {
    method: 'POST', token: manager.token, body: { user_id: leader.user.id },
  });
  ok('共同负责人不能继续添加负责人', got.ok);

  await api(`/expense/${pid}`, {
    method: 'PATCH', token: manager.token, body: { allow_member_teams: true },
  });
  const enabled = await api(`/expense/o/${code}`, { token: primary.token });
  ok('共同负责人可开启组员自建小队', enabled.project.allow_member_teams === true);

  const managedTeam = await api(`/expense/${pid}/team`, {
    method: 'POST', token: manager.token, body: { name: '负责人小队' },
  });
  const managedTeamRow = (await api(`/expense/o/${code}`, { token: manager.token }))
    .teams.find((t) => Number(t.id) === Number(managedTeam.id));
  ok('共同负责人创建小队后自动成为队长',
    managedTeamRow && Number(managedTeamRow.leader_user_id) === Number(manager.user.id) && managedTeamRow.isLeader);

  const selfTeam = await api(`/expense/o/${code}/team`, {
    method: 'POST', token: leader.token, body: { name: '组员自建小队' },
  });
  const leaderView = await api(`/expense/o/${code}`, { token: leader.token });
  const selfTeamRow = leaderView.teams.find((t) => Number(t.id) === Number(selfTeam.team.id));
  ok('组员自建小队后成为队长且拥有加成员权限',
    selfTeamRow && selfTeamRow.isLeader === true && selfTeamRow.canAddMember === true && selfTeamRow.canManage === false);

  const ownMember = await api(`/expense/${pid}/team/${selfTeam.team.id}/member`, {
    method: 'POST', token: leader.token, body: { name: '队长添加成员甲' },
  });
  ok('队长可向自己的小队添加成员', Number(ownMember.team_id) === Number(selfTeam.team.id));

  got = await expect(`/expense/${pid}/team/${managedTeam.id}/member`, 403, {
    method: 'POST', token: leader.token, body: { name: '越权添加成员' },
  });
  ok('队长不能向其他小队添加成员', got.ok);

  const managerMember = await api(`/expense/${pid}/team/${managedTeam.id}/member`, {
    method: 'POST', token: manager.token, body: { name: '负责人添加成员乙' },
  });
  ok('共同负责人可向任意小队添加成员', Number(managerMember.team_id) === Number(managedTeam.id));

  const removed = await api(`/expense/${pid}/managers/${manager.user.id}`, {
    method: 'DELETE', token: primary.token,
  });
  ok('主负责人可移除共同负责人', !removed.managers.some((m) => Number(m.id) === Number(manager.user.id)));
  got = await expect(`/expense/${pid}`, 403, { token: manager.token });
  ok('被移除后立即失去项目管理权', got.ok);

  await api(`/expense/${pid}`, { method: 'DELETE', token: primary.token });
  db = openProbeDb(BASE);
  const ids = [primary.user.id, manager.user.id, leader.user.id, outsider.user.id].map(Number);
  for (const id of ids) db.prepare('DELETE FROM user WHERE id = ?').run(id);
  ok('测试项目与用户已清理', true);
} catch (error) {
  fail++;
  console.error('❌ 异常中断:', error.stack || error.message);
} finally {
  try { db?.close(); } catch { /* ignore */ }
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
