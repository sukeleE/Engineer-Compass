// 资源预约后端冒烟（沙盒自起后端：临时库 + 临时上传目录 + 临时 cwd，端口 3107）
// 覆盖：项目/资源台账（两类 item/space·空间独占/物品库存）·批量导入回滚·表格导入
//   （xlsx/csv 解析预览·GBK·表头启发·坏值透传·截断·模板下载）·归档·组队·
//   时间窗（30 分对齐/07–22/跨天/7 天上限）·冲突（pending 占位/半开区间首尾相接）·
//   资源级审批（先到先得 vs 需审批/自审批禁令/审批复检）·取消口径·多人快照·timeline 契约·通知·外键级联。
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import process from 'node:process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const BACKEND = join(ROOT, 'backend');
const PORT = 3107;
const BASE = `http://localhost:${PORT}/api`;

// 造表/编码直接用后端自己的依赖（iconv-lite 是 xlsx 的传递依赖，已提升到 backend/node_modules）
const backendRequire = createRequire(join(BACKEND, 'server.js'));
const XLSX = backendRequire('xlsx');
const iconv = backendRequire('iconv-lite');

const xlsxBuffer = (aoa, sheetName = 'Sheet1') => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetName);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
const xlsxFirstRow = (buf) => {
  const wb = XLSX.read(buf, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false })[0];
};

const work = mkdtempSync(join(tmpdir(), 'smk-booking-'));
const serverEnv = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  PORT: String(PORT),
  DB_PATH: join(work, 'compass.db'),
  SHARE_UPLOAD_DIR: join(work, 'share'),
  HONOR_UPLOAD_DIR: join(work, 'honor'),
  PURCHASE_UPLOAD_DIR: join(work, 'purchase'),
};

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { cond ? (pass++, console.log(`✅ ${name}`)) : (fail++, console.log(`❌ ${name}${extra ? ` → ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`)); };

const req = async (path, opts = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) };
  const res = await fetch(BASE + path, {
    headers, method: opts.method || 'GET',
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { res, status: res.status, data };
};
const api = async (path, opts = {}) => {
  const { res, data } = await req(path, opts);
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${path} → ${res.status} ${JSON.stringify(data)}`);
  return data;
};
const expect = async (path, expected, opts = {}) => {
  const { data, status: got } = await req(path, opts);
  return { ok: got === expected, got, data };
};

// multipart 上传（表格解析专用）：不带 JSON 头，让 undici 自动补 multipart boundary
const upload = async (path, { token, kind, file, filename, field = 'file' } = {}) => {
  const fd = new FormData();
  if (kind !== undefined) fd.append('kind', kind);
  if (file !== undefined) fd.append(field, new Blob([file]), filename || 'upload.bin');
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  return { res, status: res.status, data };
};
// 二进制下载（模板）
const download = async (path, token) => {
  const res = await fetch(BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const buf = Buffer.from(await res.arrayBuffer());
  return { res, status: res.status, buf };
};

// 本地墙上时钟造朴素串（与服务端同机同时区）
const pad = (n) => String(n).padStart(2, '0');
function slot(dayOffset, hh, mm = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hh, mm, 0, 0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(hh)}:${pad(mm)}`;
}
const dateOf = (dayOffset) => slot(dayOffset, 7).slice(0, 10);

let server = null;
const serverLog = [];
let db = null;
try {
  server = spawn(process.execPath, [join(BACKEND, 'server.js')], {
    cwd: work, env: serverEnv, stdio: ['ignore', 'pipe', 'pipe'], shell: false,
  });
  server.stdout.on('data', (b) => String(b).split('\n').filter(Boolean).forEach((l) => serverLog.push(l)));
  server.stderr.on('data', (b) => String(b).split('\n').filter(Boolean).forEach((l) => serverLog.push(l)));

  const ready = await (async () => {
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(`http://localhost:${PORT}/api/health`)).ok) return true; } catch { /* 等 */ }
      await new Promise((s) => setTimeout(s, 250));
    }
    return false;
  })();
  if (!ready) throw new Error('临时后端 15s 内未就绪');

  const { DatabaseSync } = await import('node:sqlite');
  db = new DatabaseSync(serverEnv.DB_PATH);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');

  // ---------- 0. 三人 + 一个待封禁账号 ----------
  const stamp = Date.now().toString(36);
  const rA = await api('/auth/register', { method: 'POST', body: { email: `bka_${stamp}@x.dev`, password: 'pass123456', nickname: '冒烟负责人甲' } });
  const rB = await api('/auth/register', { method: 'POST', body: { email: `bkb_${stamp}@x.dev`, password: 'pass123456', nickname: '冒烟路人乙' } });
  const rC = await api('/auth/register', { method: 'POST', body: { email: `bkc_${stamp}@x.dev`, password: 'pass123456', nickname: '冒烟同学丙' } });
  const rD = await api('/auth/register', { method: 'POST', body: { email: `bkd_${stamp}@x.dev`, password: 'pass123456', nickname: '冒烟封禁丁' } });
  const [A, B, C, D] = [rA.user, rB.user, rC.user, rD.user];
  const [tA, tB, tC, tD] = [rA.token, rB.token, rC.token, rD.token];
  ok('注册四人（建号初始均未实名）', !![A, B, C, D].every((u) => u?.id) && [rA, rB, rC, rD].every((r) => r.user.real_name === ''));
  // 业务夹具：甲/乙/丙注册后立即实名（丁保持未实名，专供门禁断言）
  const setRn = (token, name) => api('/auth/real-name', { method: 'PUT', token, body: { real_name: name } });
  await setRn(tA, '王甲');
  await setRn(tB, '李乙');
  await setRn(tC, '赵丙');

  // ---------- 0b. 实名硬门禁：未实名整个预约模块不可用 ----------
  let g2 = await expect('/booking/projects', 403, { token: tD });
  ok('未实名 GET 项目列表 403 need_real_name', g2.ok && g2.data.code === 'need_real_name', g2.data);
  g2 = await req('/booking/projects', { method: 'POST', token: tD, body: { name: '丁偷建项目' } });
  ok('未实名写接口（建档）同样 403 need_real_name', g2.status === 403 && g2.data.code === 'need_real_name', g2.data);

  // ---------- 1. 项目 ----------
  let g = await expect('/booking/projects', 200, { token: tC });
  ok('未登录 401', (await expect('/booking/projects', 401)).ok);
  const pc = await api('/booking/projects', { method: 'POST', token: tA, body: { name: `预约主项目-${stamp}`, description: '冒烟用', default_approve_mode: 'approval' } });
  const P = pc.project;
  ok('建档 201，负责人即 owner', pc.project.id && pc.project.myRole === 'owner' && pc.project.canManage === true);
  g = await expect('/booking/projects', 409, { method: 'POST', token: tA, body: { name: `预约主项目-${stamp}` } });
  ok('项目重名 409', g.ok);
  g = await expect('/booking/projects', 400, { method: 'POST', token: tA, body: { name: `坏模式-${stamp}`, default_approve_mode: 'nope' } });
  ok('非法默认审批模式 400', g.ok);
  g = await expect(`/booking/projects/${P.id}`, 403, { method: 'PUT', token: tB, body: { description: '黑进来' } });
  ok('非负责人改项目设置 403', g.ok);

  // ---------- 1b. 多协同负责人（created_by 为主负责人，booking_project_manager 为协同负责人） ----------
  g = await req(`/booking/projects/${P.id}/managers`, { method: 'POST', token: tA, body: { user_id: B.id } });
  ok('甲添加乙为协同负责人 201，managers 主+副两人且主负责人置顶', g.status === 201
    && g.data.project.managers.length === 2
    && g.data.project.managers[0].is_owner === true && g.data.project.managers[0].id === A.id
    && g.data.project.managers[1].id === B.id && g.data.project.managers[1].is_owner === false, g.data);
  g = await expect(`/booking/projects/${P.id}/managers`, 409, { method: 'POST', token: tA, body: { user_id: B.id } });
  ok('重复添加协同负责人 409', g.ok);
  g = await expect(`/booking/projects/${P.id}/managers`, 400, { method: 'POST', token: tA, body: { user_id: A.id } });
  ok('添加主负责人自己 400（本就是主负责人）', g.ok);
  g = await req(`/booking/projects/${P.id}`, { token: tB });
  ok('乙视角 myRole=manager 且 canManage=true', g.data.project.myRole === 'manager' && g.data.project.canManage === true, g.data.project);
  g = await expect(`/booking/projects/${P.id}`, 200, { method: 'PUT', token: tB, body: { description: '乙协同维护' } });
  ok('协同负责人乙可改项目设置 200（原 403 反转）', g.ok);
  g = await expect(`/booking/projects/${P.id}/managers/${A.id}`, 400, { method: 'DELETE', token: tB });
  ok('乙不能移除主负责人甲 400', g.ok);
  g = await expect(`/booking/projects/${P.id}/managers`, 403, { method: 'POST', token: tC, body: { user_id: D.id } });
  ok('路人丙不能添加协同负责人 403', g.ok);
  g = await expect(`/booking/projects/${P.id}/managers/${B.id}`, 403, { method: 'DELETE', token: tC });
  ok('路人丙不能移除协同负责人 403', g.ok);
  g = await req('/booking/projects?scope=managed', { token: tB });
  ok('乙的 managed 列表包含协同管理项目', g.data.projects.some((x) => x.id === P.id));
  g = await req('/booking/projects?scope=mine', { token: tB });
  ok('乙的 mine 列表也包含协同管理项目', g.data.projects.some((x) => x.id === P.id));
  // 恢复初始状态：甲移除乙，保证后续「乙=路人」系列 403 断言不被污染
  g = await req(`/booking/projects/${P.id}/managers/${B.id}`, { method: 'DELETE', token: tA });
  ok('甲移除乙 200，managers 只剩主负责人', g.status === 200 && g.data.project.managers.length === 1, g.data);
  g = await expect(`/booking/projects/${P.id}/managers/${B.id}`, 404, { method: 'DELETE', token: tA });
  ok('重复移除协同负责人 404', g.ok);
  g = await expect(`/booking/projects/${P.id}`, 403, { method: 'PUT', token: tB, body: { description: '再黑一次' } });
  ok('移除后乙改设置重新 403', g.ok);
  g = await req('/booking/projects', { token: tC });
  ok('开放项目对所有登录用户可见', g.data.projects.some((x) => x.id === P.id));

  // 关闭项目：外人列表不可见、不能下单；重开
  await api(`/booking/projects/${P.id}`, { method: 'PUT', token: tA, body: { status: 'closed' } });
  g = await req('/booking/projects', { token: tC });
  ok('关闭项目对外人隐藏', !g.data.projects.some((x) => x.id === P.id));
  await api(`/booking/projects/${P.id}`, { method: 'PUT', token: tA, body: { status: 'open' } });

  // ---------- 2. 资源台账 ----------
  const resCreate = (token, body) => req(`/booking/projects/${P.id}/resources`, { method: 'POST', token, body });
  g = await resCreate(tA, { kind: 'space', name: '无容量教室' });
  ok('空间缺 capacity 400', g.status === 400, g.data);
  g = await resCreate(tA, { kind: 'item', name: '零库存道具', quantity: 0 });
  ok('物品 quantity=0 400', g.status === 400, g.data);
  g = await resCreate(tA, { kind: 'rocket', name: '火箭', capacity: 3 });
  ok('kind 白名单 400', g.status === 400);
  g = await resCreate(tB, { kind: 'space', name: '别人加的教室', capacity: 10 });
  ok('非负责人加资源 403', g.status === 403);

  const roomA = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '审批教室A', location: '工训 301', capacity: 30, equipment: ['投影仪', '白板'], approve_mode: 'approval' } })).resource;
  ok('教室建成：容量/设备 params 回显', roomA.capacity === 30 && roomA.is_space === true &&
    Array.isArray(roomA.params.equipment) && roomA.params.equipment[0] === '投影仪' && roomA.approve_mode === 'approval', roomA);
  const itemA = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '库存道具甲', quantity: 3, unit: '件', approve_mode: 'first_come' } })).resource;
  ok('道具建成：库存池/先到先得', itemA.quantity === 3 && itemA.is_space === false && itemA.approve_mode === 'first_come');
  const consumableA = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '一次性耗材丙', quantity: 5, unit: '包', usage_kind: 'consumable', allow_temporary: true } })).resource;
  ok('一次性耗材建成：忽略临时借用并返回可用库存',
    consumableA.usage_kind === 'consumable' && consumableA.allow_temporary === false &&
    consumableA.available_qty === 5 && consumableA.consumed_qty === 0, consumableA);
  const itemNoTemp = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '不可临时借用工具', quantity: 2, unit: '件', usage_kind: 'tool', allow_temporary: false } })).resource;
  ok('工具可关闭临时借用', itemNoTemp.usage_kind === 'tool' && itemNoTemp.allow_temporary === false, itemNoTemp);
  const groupTool1 = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '分组工具一', group_name: '批量性质组', quantity: 1, usage_kind: 'tool' } })).resource;
  const groupTool2 = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '分组工具二', group_name: '批量性质组', quantity: 1, usage_kind: 'tool' } })).resource;
  const groupSpace = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '批量性质教室', group_name: '批量性质组', capacity: 8 } })).resource;
  const publicTool = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '游客扫码工具', quantity: 2, unit: '台', usage_kind: 'tool', allow_temporary: true } })).resource;
  g = await expect(`/booking/projects/${P.id}/resource-groups/usage`, 403, {
    method: 'PUT', token: tC,
    body: { group_name: '批量性质组', usage_kind: 'consumable', allow_temporary: false },
  });
  ok('非负责人不能批量设置分组性质 403', g.ok, g.data);
  g = await expect(`/booking/projects/${P.id}/resource-groups/usage`, 200, {
    method: 'PUT', token: tA,
    body: { group_name: '批量性质组', usage_kind: 'consumable', allow_temporary: true },
  });
  ok('分组全部物品批量设为一次性耗材', g.ok && g.data.updated === 2, g.data);
  let groupedResources = (await req(`/booking/projects/${P.id}/resources?status=all`, { token: tA })).data.resources;
  const groupedItem1 = groupedResources.find((x) => x.id === groupTool1.id);
  const groupedItem2 = groupedResources.find((x) => x.id === groupTool2.id);
  const groupedSpaceAfter = groupedResources.find((x) => x.id === groupSpace.id);
  ok('分组批量性质命中全部物品并强制关闭临时借用',
    groupedItem1.usage_kind === 'consumable' && groupedItem2.usage_kind === 'consumable' &&
    groupedItem1.allow_temporary === false && groupedItem2.allow_temporary === false, [groupedItem1, groupedItem2]);
  ok('分组内空间资源性质不受批量设置影响',
    groupedSpaceAfter.usage_kind === 'space' && groupedSpaceAfter.allow_temporary === true, groupedSpaceAfter);
  g = await expect(`/booking/projects/${P.id}/resource-groups/usage`, 200, {
    method: 'PUT', token: tA,
    body: { group_name: '批量性质组', usage_kind: 'tool', allow_temporary: false },
  });
  ok('分组可批量改回工具并关闭临时借用', g.ok && g.data.updated === 2, g.data);
  g = await expect(`/booking/resources/${publicTool.id}/public-qr`, 403, {
    method: 'POST', token: tC, body: { enabled: true, fields: ['phone'] },
  });
  ok('非负责人不能生成游客二维码 403', g.ok, g.data);
  g = await expect(`/booking/resources/${publicTool.id}/public-qr`, 200, {
    method: 'POST', token: tA,
    body: { enabled: true, fields: ['phone', 'purpose', 'invalid'] },
  });
  const publicQr = g.data;
  ok('管理员生成游客二维码并过滤非法附加字段',
    g.ok && publicQr.public_use_enabled === true &&
    publicQr.qr_data_url.startsWith('data:image/png;base64,') &&
    publicQr.public_url.includes('/resource-use.html?token=') &&
    JSON.stringify(publicQr.public_form_fields) === JSON.stringify(['phone', 'purpose']), publicQr);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}`, 200);
  ok('游客公开资源信息无需登录可读取',
    g.ok && g.data.authenticated === false && g.data.resource.resource_id === publicTool.id &&
    JSON.stringify(g.data.resource.form_fields) === JSON.stringify(['phone', 'purpose']), g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}`, 200, { token: tB });
  ok('已登录用户扫码会返回网站办理跳转',
    g.ok && g.data.authenticated === true && /resource=/.test(g.data.redirect), g.data);
  db.prepare('UPDATE user SET student_no = ? WHERE id = ?').run('T2026001', A.id);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/start`, 409, {
    method: 'POST', body: { name: '王甲', student_no: 'T2026001', qty: 1 },
  });
  ok('姓名学号匹配到网站用户时拒绝匿名流程并要求登录',
    g.ok && g.data.code === 'REGISTERED_USER_USE_LOGIN', g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/start`, 400, {
    method: 'POST', body: { name: '游客甲' },
  });
  ok('游客姓名学号缺一不可 400', g.ok && /姓名和学号/.test(g.data.error), g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/start`, 201, {
    method: 'POST',
    body: { name: '游客甲', student_no: 'G2026001', phone: '13800000000', org: '不应保存', purpose: '测试使用', qty: 1 },
  });
  const guestUse1 = g.data.booking;
  ok('游客扫码开始临时使用并生成本地会话令牌',
    g.ok && guestUse1.status === 'confirmed' && !!guestUse1.session_token &&
    guestUse1.session_token.length > 20, g.data);
  const guestRow = db.prepare('SELECT * FROM booking WHERE id = ?').get(guestUse1.id);
  ok('游客记录复用预约表且只保存管理员启用的附加字段',
    guestRow.source === 'guest' && guestRow.booker_id === null &&
    guestRow.guest_phone === '13800000000' && guestRow.guest_org === '' &&
    guestRow.purpose === '测试使用', guestRow);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/start`, 409, {
    method: 'POST', body: { name: '游客甲', student_no: 'G2026001', qty: 1 },
  });
  ok('同一游客不能重复开始使用 409', g.ok, g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/start`, 409, {
    method: 'POST', body: { name: '游客乙', student_no: 'G2026002', qty: 2 },
  });
  ok('游客临时使用同样受实时库存约束 409', g.ok, g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/lookup`, 404, {
    method: 'POST', body: { name: '游客甲', student_no: '错误学号' },
  });
  ok('第二次扫码信息不一致不能查找记录', g.ok, g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/lookup`, 200, {
    method: 'POST',
    body: { guest_session_token: guestUse1.session_token, name: '游客甲', student_no: 'G2026001' },
  });
  ok('游客第二次扫码可匹配进行中的使用记录', g.ok && g.data.booking.id === guestUse1.id, g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/complete`, 200, {
    method: 'POST', body: { guest_session_token: guestUse1.session_token, name: '游客甲', student_no: 'G2026001' },
  });
  ok('游客第二次扫码完成使用并释放库存',
    g.ok && g.data.booking.status === 'completed' && !!g.data.booking.return_time, g.data);
  g = await expect(`/public/booking/resource-use/${publicQr.public_qr_token}/start`, 201, {
    method: 'POST', body: { name: '游客乙', student_no: 'G2026002', qty: 2 },
  });
  ok('前一位游客完成后库存释放，后续游客可继续使用',
    g.ok && g.data.booking.qty === 2, g.data);
  if (g.ok) {
    await api(`/public/booking/resource-use/${publicQr.public_qr_token}/complete`, {
      method: 'POST',
      body: { guest_session_token: g.data.booking.session_token, name: '游客乙', student_no: 'G2026002' },
    });
  }
  const roomT = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '时间窗教室', capacity: 10, approve_mode: 'approval' } })).resource;
  const roomS = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '小容量实验室', location: '实验楼 B201', capacity: 2, approve_mode: 'approval' } })).resource;
  g = await resCreate(tA, { kind: 'item', name: '库存道具甲', quantity: 1 });
  ok('同项目资源重名 409', g.status === 409);

  // bulk：3 条成功 + 坏行整体回滚
  const before = (await req(`/booking/projects/${P.id}/resources?status=all`, { token: tA })).data.resources.length;
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: {
    items: [
      { kind: 'item', name: '批量器材1', quantity: 2, unit: '台' },
      { kind: 'item', name: '批量器械2', quantity: 1 },
      { kind: 'item', name: '批量道具3', quantity: 5, unit: '套' },
    ] } });
  ok('bulk 导入 3 条', g.status === 201 && g.data.created === 3, g.data);
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: {
    items: [
      { kind: 'item', name: '不该出现的器材X', quantity: 1 },
      { kind: 'space', name: '坏行教室Y' }, // 缺容量
    ] } });
  ok('bulk 坏行带行号 400', g.status === 400 && /第 2 行/.test(g.data.error), g.data);
  const after = (await req(`/booking/projects/${P.id}/resources?status=all`, { token: tA })).data.resources.length;
  ok('bulk 坏行整体回滚（计数不变）', after === before + 3, [before, after]);

  // ---------- 2a2. 资源照片：物品/空间都可选拍照，编辑可改可删 ----------
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  g = await req(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '带照片教室', location: '工训 302', capacity: 10, image: PNG } });
  ok('空间资源带照片创建 201 且图片回显', g.status === 201 && g.data.resource.image === PNG, g.status);
  const photoRoom = g.data.resource;
  g = await req(`/booking/resources/${photoRoom.id}`, { method: 'PUT', token: tA, body: { image: '' } });
  ok('空间资源 PUT 可移除照片', g.status === 200 && g.data.resource.image === '', g.status);
  g = await req(`/booking/resources/${itemA.id}`, { method: 'PUT', token: tA, body: { image: PNG } });
  ok('物品资源 PUT 可补照片并回显', g.status === 200 && g.data.resource.image === PNG, g.status);
  g = await req(`/booking/resources/${itemA.id}`, { method: 'PUT', token: tA, body: { image: '' } });
  ok('物品资源 PUT 可移除照片', g.status === 200 && g.data.resource.image === '', g.status);

  // ---------- 2b. 表格导入（xlsx/csv 解析预览 → bulk 落库；模板下载） ----------
  const tplUrl = (kind) => `/booking/projects/${P.id}/resources/import-template?kind=${kind}`;
  const parseUrl = `/booking/projects/${P.id}/resources/parse-import`;

  // xlsx：表头前 2 行垃圾 + 别名表头；设备多分隔符；合计/序号残留行
  const spaceAoa = [
    ['XX实验室资源登记表（勿动）'],
    ['制表日期：2026 年'],
    ['空间名称', '房间号', '可容纳人数', '室内设备', '预约方式'],
    ['表格教室一', '工训 101', 40, '投影仪、白板；电脑/音箱', '需审批'],
    ['表格教室二', '工训 102', 8, '投影仪，电脑', '先到先得'],
    ['合计', '', '', '', ''],
    ['1', '', '', '', ''],
  ];
  g = await upload(parseUrl, { token: tA, kind: 'space', file: xlsxBuffer(spaceAoa, '空间一览'), filename: 'spaces.xlsx' });
  ok('xlsx 解析 200：垃圾行后定位表头、跳过合计/序号', g.status === 200 && g.data.source === 'xlsx' &&
    g.data.items.length === 2 && /第 3 行/.test(g.data.warnings.join()) && /跳过 2 行/.test(g.data.warnings.join()), g.data);
  const sp = g.data.items;
  ok('xlsx 行映射：数字字符串化、设备多分隔符切 4 项、审批归一',
    sp[0].name === '表格教室一' && sp[0].capacity === '40' && sp[0].location === '工训 101' &&
    sp[0].equipment.join('|') === '投影仪|白板|电脑|音箱' && sp[0].approve_mode === 'approval' &&
    sp[1].capacity === '8' && sp[1].approve_mode === 'first_come', sp);
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: { items: sp } });
  ok('解析结果直走 bulk 落库 201', g.status === 201 && g.data.created === 2, g.data);
  const listedSp = (await req(`/booking/projects/${P.id}/resources?status=all&kind=space`, { token: tA })).data.resources;
  const foundRoom = listedSp.find((x) => x.name === '表格教室一');
  ok('落库回读：容量 40 + 设备数组 4 项 + 审批模式', !!foundRoom && foundRoom.capacity === 40 &&
    Array.isArray(foundRoom.params.equipment) && foundRoom.params.equipment.length === 4 &&
    foundRoom.approve_mode === 'approval', foundRoom);

  // 坏数字原样透传：解析不兜底，bulk 报「第 N 行」
  const badAoa = [
    ['名称', '容量'],
    ['好教室', 10],
    ['坏教室', 'abc'],
  ];
  g = await upload(parseUrl, { token: tA, kind: 'space', file: xlsxBuffer(badAoa), filename: 'bad.xlsx' });
  ok('坏容量原样透传（不静默兜底）', g.status === 200 && g.data.items[1].capacity === 'abc', g.data.items);
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: { items: g.data.items } });
  ok('坏容量经 bulk 报第 2 行 400', g.status === 400 && /第 2 行/.test(g.data.error), g.data);

  // CSV：UTF-8 与 GBK 中文无损
  const csvUtf8 = ['资源名称,规格型号,库存数量,单位,存放位置,审批方式',
    '表格电阻包,1/4W 10Ω,100,袋,器材柜 A1,先到先得',
    '表格焊锡丝,0.8mm,20,卷,,需审批'].join('\n');
  const csvGbk = ['资源名称,规格型号,库存数量,单位,存放位置,审批方式',
    '表格电容排（GBK）,10uF,50,盒,器材柜 B2,先到先得',
    '表格转接板（GBK）,杜邦转接,30,块,,需审批'].join('\n');
  g = await upload(parseUrl, { token: tA, kind: 'item', file: Buffer.from(csvUtf8, 'utf8'), filename: 'items-utf8.csv' });
  ok('CSV(UTF-8) 解析：中文/Ω 无损、空位置透空串', g.status === 200 && g.data.source === 'csv' &&
    g.data.items[0].name === '表格电阻包' && g.data.items[0].spec === '1/4W 10Ω' &&
    g.data.items[0].quantity === '100' && g.data.items[1].location === '', g.data.items);
  const itemsUtf = g.data.items;
  g = await upload(parseUrl, { token: tA, kind: 'item', file: iconv.encode(csvGbk, 'gbk'), filename: 'items-gbk.csv' });
  ok('CSV(GBK) 解析：编码回落、中文无损', g.status === 200 &&
    g.data.items[0].name === '表格电容排（GBK）' && g.data.items[0].quantity === '50' &&
    g.data.items[1].approve_mode === 'approval', g.data.items);
  const itemsGbk = g.data.items;
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: { items: itemsUtf } });
  ok('UTF-8 CSV 批量落库 201', g.status === 201 && g.data.created === 2, g.data);
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: { items: itemsGbk } });
  ok('GBK CSV 批量落库 201', g.status === 201 && g.data.created === 2, g.data);

  // 2005 数据行截断 2000 + warning（只解析不落库；上限已随百兆导入提升到 2000）
  const bigAoa = [['名称', '容量'], ...Array.from({ length: 2005 }, (_, i) => [`截断教室${i + 1}`, 10])];
  g = await upload(parseUrl, { token: tA, kind: 'space', file: xlsxBuffer(bigAoa), filename: 'big2005.xlsx' });
  ok('2005 数据行截断为 2000 并告警', g.status === 200 && g.data.items.length === 2000 &&
    /截断后续 5 行/.test(g.data.warnings.join()), { n: g.data.items?.length, w: g.data.warnings });

  // 无表头 400；有表头无数据 200 items=[]
  g = await upload(parseUrl, { token: tA, kind: 'space', file: xlsxBuffer([['随便一列', '另一列'], ['foo', 'bar']]), filename: 'nohead.xlsx' });
  ok('无名称列表头：跳过该表并 200 返回空 items（多表容错）', g.status === 200 && g.data.items.length === 0 &&
    /未识别到有效表头/.test(g.data.warnings.join()), g.data);
  g = await upload(parseUrl, { token: tA, kind: 'space', file: xlsxBuffer([['名称', '位置', '容量']]), filename: 'headonly.xlsx' });
  ok('仅有表头 200：items 为空 + 提示', g.status === 200 && g.data.items.length === 0 &&
    /没有有效数据行/.test(g.data.warnings.join()), g.data);

  // 坏输入与权限闸门
  g = await upload(parseUrl, { token: tA, kind: 'space', file: Buffer.from('not a table'), filename: 'note.txt' });
  ok('.txt 扩展名 400', g.status === 400 && /\.xlsx\/\.xls\/\.csv/.test(g.data.error), g.data);
  g = await upload(parseUrl, { token: tA, kind: 'space' });
  ok('无 file 字段 400', g.status === 400 && /未收到文件/.test(g.data.error), g.data);
  g = await upload(parseUrl, { token: tA, kind: 'rocket', file: xlsxBuffer([['名称']]), filename: 'x.xlsx' });
  ok('坏 kind 400', g.status === 400, g.data);
  g = await upload(parseUrl, { token: tB, kind: 'space', file: xlsxBuffer([['名称']]), filename: 'x.xlsx' });
  ok('非负责人解析 403', g.status === 403, g.data);
  g = await upload(parseUrl, { kind: 'space', file: xlsxBuffer([['名称']]), filename: 'x.xlsx' });
  ok('匿名解析 401', g.status === 401);
  g = await upload('/booking/projects/99999999/resources/parse-import',
    { token: tA, kind: 'space', file: xlsxBuffer([['名称']]), filename: 'x.xlsx' });
  ok('不存在项目解析 404', g.status === 404);
  g = await upload(parseUrl, { token: tA, kind: 'space', file: Buffer.alloc(101 * 1024 * 1024), filename: 'huge.xlsx' });
  ok('101MB 文件 413 中文文案（上限 100MB）', g.status === 413 && /文件过大/.test(g.data.error), g.status);

  // 模板：两 kind 的 PK 魔数 + 表头精确断言；坏 kind/权限/404
  g = await download(tplUrl('space'), tA);
  ok('空间模板 200：xlsx(PK) + 表头精确', g.status === 200 && g.buf[0] === 0x50 && g.buf[1] === 0x4b &&
    JSON.stringify(xlsxFirstRow(g.buf)) === JSON.stringify(['名称', '位置', '容量', '室内设备（多个用逗号或顿号分隔）', '审批方式（需审批/先到先得，留空用项目默认）']),
    xlsxFirstRow(g.buf));
  g = await download(tplUrl('item'), tA);
  ok('物品模板 200：xlsx(PK) + 表头精确', g.status === 200 && g.buf[0] === 0x50 && g.buf[1] === 0x4b &&
    JSON.stringify(xlsxFirstRow(g.buf)) === JSON.stringify(['名称', '规格型号', '库存', '单位', '位置', '审批方式（需审批/先到先得，留空用项目默认）']),
    xlsxFirstRow(g.buf));
  g = await download(tplUrl('rocket'), tA);
  ok('模板坏 kind 400', g.status === 400);
  g = await download(tplUrl('space'), tB);
  ok('模板非负责人 403', g.status === 403);
  g = await download(tplUrl('space'));
  ok('模板匿名 401', g.status === 401);
  g = await download('/booking/projects/99999999/resources/import-template?kind=space', tA);
  ok('模板不存在项目 404', g.status === 404);

  // 重复导入：重名 409 带行号（表格教室一已落库）
  g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: { items: sp } });
  ok('重复导入同名 409 带行号', g.status === 409 && /第 1 行/.test(g.data.error), g.data);
  // ========== 多工作表分组导入（房间设备登记表形态：标题行+品名表头+分段标题+资产编号明细块） ==========
  {
    const gwb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(gwb, XLSX.utils.aoa_to_sheet([
      ['N2-113 机器人实验室'],
      ['品名', '规格型号', '登记数量', '备注'],
      ['组测机械臂', 'ARM-01', 6, ''],
      ['家具类', '', '', ''],
      ['组测工作台', 'TB-02', 4, ''],
      ['资产编号', '品名', '分类条目', '规格型号', '登记数量'],
      ['S001', '组测机械臂', '工业机器人', 'ARM-01', 1],
    ]), 'N2-113');
    XLSX.utils.book_append_sheet(gwb, XLSX.utils.aoa_to_sheet([
      ['仓库'],
      ['品名', '规格型号', '登记数量', '备注'],
      ['组测机械臂', 'ARM-01', 2, '不同房间同名设备'],
    ]), '仓库');
    XLSX.utils.book_append_sheet(gwb, XLSX.utils.aoa_to_sheet([['空表标题'], ['家具类', '', '']]), 'N2-208');
    XLSX.utils.book_append_sheet(gwb, XLSX.utils.aoa_to_sheet([]), '真空表'); // 无 item 无 skipped，靠 out.groups 合并保留
    const multiBuf = XLSX.write(gwb, { type: 'buffer', bookType: 'xlsx' });
    g = await upload(`/booking/projects/${P.id}/resources/auto-parse`, { token: tA, file: multiBuf, filename: 'multi.xlsx' });
    ok('多 Sheet 自动解析命中 standard_item 且不调 AI', g.status === 200 && g.data.strategy === 'standard_item' && g.data.ai_used === false, g.data);
    const gN113 = g.data.groups.find((x) => x.name === 'N2-113');
    const gCk = g.data.groups.find((x) => x.name === '仓库');
    const gEmpty = g.data.groups.find((x) => x.name === 'N2-208');
    const gVoid = g.data.groups.find((x) => x.name === '真空表');
    ok('分组摘要与工作表结构一致（2/1/0 条，空表保留 0 条分组）',
      gN113?.items === 2 && gCk?.items === 1 && gEmpty?.items === 0, g.data.groups);
    ok('纯空 Sheet 经路由合并 out.groups 后保留 0 条分组',
      !!gVoid && gVoid.items === 0 && g.data.groups.length === 4, g.data.groups.map((x) => x.name));
    ok('资产明细块与分段标题跳过，跨组同名设备都保留', g.data.items.length === 3 &&
      g.data.items.filter((x) => x.name === '组测机械臂').length === 2 &&
      g.data.items.every((x) => x.group_name === x._sheet), g.data.items);
    const parsedItems = g.data.items;
    g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA, body: { items: parsedItems } });
    ok('跨分组同名 bulk 整体落库 201', g.status === 201 && g.data.created === 3, g.data);
    g = await req(`/booking/projects/${P.id}/resources/bulk`, { method: 'POST', token: tA,
      body: { items: [{ kind: 'item', name: '组测机械臂', quantity: 1, group_name: '仓库' }] } });
    ok('同组同名 bulk 409 且提示分组', g.status === 409 && /仓库/.test(g.data.error), g.data);
    g = await req(`/booking/projects/${P.id}/resource-groups/rename`, { method: 'POST', token: tA,
      body: { from: '仓库', to: '中心仓库' } });
    ok('分组重命名 200 且批量生效', g.status === 200 && g.data.updated === 1, g.data);
    const afterRename = (await req(`/booking/projects/${P.id}/resources?status=all`, { token: tA })).data.resources;
    ok('重命名后资源挂到新分组且回显 group_name',
      afterRename.some((x) => x.name === '组测机械臂' && x.group_name === '中心仓库'),
      afterRename.map((x) => [x.name, x.group_name]));
    g = await req(`/booking/projects/${P.id}/resource-groups/rename`, { method: 'POST', token: tA,
      body: { from: 'N2-113', to: '中心仓库' } });
    ok('重命名到含同名资源的分组 409 预检', g.status === 409, g.data);
    g = await req(`/booking/projects/${P.id}/resource-groups/rename`, { method: 'POST', token: tB,
      body: { from: 'N2-113', to: 'X' } });
    ok('非负责人重命名 403', g.status === 403, g.status);
  }


  // 未引用资源可硬删
  const tmp = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '临时待删', quantity: 1 } })).resource;
  g = await expect(`/booking/resources/${tmp.id}`, 200, { method: 'DELETE', token: tA });
  ok('无引用资源硬删 200', g.ok);

  // 归档流程：有引用后不能硬删、归档后不能新约、历史单仍可取
  const roomArch = (await api(`/booking/projects/${P.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '将归档教室', capacity: 12, approve_mode: 'approval' } })).resource;
  const bArch = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tB,
    body: { resource_id: roomArch.id, start_time: slot(9, 9), end_time: slot(9, 10), source: 'solo', purpose: '归档前预约' } })).booking;
  g = await expect(`/booking/resources/${roomArch.id}`, 409, { method: 'DELETE', token: tA });
  ok('有预约引用硬删 409（引导归档）', g.ok);
  await api(`/booking/resources/${roomArch.id}/archive`, { method: 'POST', token: tA });
  g = await expect(`/booking/projects/${P.id}/bookings`, 400, { method: 'POST', token: tB,
    body: { resource_id: roomArch.id, start_time: slot(9, 14), end_time: slot(9, 15), source: 'solo' } });
  ok('归档资源不能新预约 400', g.ok);
  g = await expect(`/booking/bookings/${bArch.id}`, 200, { token: tB });
  ok('归档资源上的历史预约仍 200 可取', g.ok);
  await api(`/booking/resources/${roomArch.id}/restore`, { method: 'POST', token: tA });

  // 资源编辑：容量下调不能低于现存预约人头（bArch 仅 1 人，调到 1 可成，库存收缩在第 9 节后补测）
  g = await req(`/booking/resources/${roomArch.id}`, { method: 'PUT', token: tA, body: { capacity: 1 } });
  ok('空间容量下调至现存最大人头（1）可成功', g.status === 200, g.data);

  // ---------- 3. 固定组队 ----------
  const tm = (await api(`/booking/projects/${P.id}/teams`, { method: 'POST', token: tA,
    body: { name: '甲的固定队', member_ids: [B.id, C.id] } })).team;
  ok('组队建成：队长不在成员表，成员 2 人', tm.owner_id === A.id && tm.members.length === 2);
  g = await expect(`/booking/teams/${tm.id}`, 403, { method: 'PUT', token: tB, body: { name: '乙想改名' } });
  ok('非队长非负责人改队 403', g.ok);
  g = await expect(`/booking/projects/${P.id}/teams`, 409, { method: 'POST', token: tA, body: { name: '甲的固定队' } });
  ok('同项目队名重复 409', g.ok);

  // ---------- 4. 时间窗 ----------
  const book = (token, body) => req(`/booking/projects/${P.id}/bookings`, { method: 'POST', token, body });
  g = await book(tB, { resource_id: roomT.id, start_time: slot(1, 6, 30), end_time: slot(1, 7, 30), source: 'solo' });
  ok('06:30 早于开放时间 400', g.status === 400 && /07:00/.test(g.data.error), g.data.error);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(1, 21, 30), end_time: slot(1, 22, 30), source: 'solo' });
  ok('22:30 晚于关闭时间 400', g.status === 400 && /22:00/.test(g.data.error), g.data.error);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(1, 10, 7), end_time: slot(1, 11), source: 'solo' });
  ok('非 30 分钟整点 400', g.status === 400);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(-1, 10), end_time: slot(-1, 11), source: 'solo' });
  ok('开始时间在过去 400', g.status === 400);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(1, 21, 30), end_time: slot(1, 22), source: 'solo' });
  ok('[21:30,22:00) 合法（贴边收档）', g.status === 201, g.data);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(2, 20), end_time: slot(3, 8), source: 'solo' });
  ok('跨天 20:00→次日 08:00 合法', g.status === 201, g.data);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(3, 8), end_time: slot(3, 9), source: 'solo' });
  ok('跨天单与 [08:00,09:00) 首尾相接不冲突', g.status === 201, g.data);
  g = await book(tC, { resource_id: roomT.id, start_time: slot(3, 7, 30), end_time: slot(3, 8), source: 'solo' });
  ok('与跨天单 [07:30,08:00) 重叠 → 409 带 conflicts', g.status === 409 && Array.isArray(g.data.conflicts) && g.data.conflicts.length, g.data);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(4, 8), end_time: slot(12, 8), source: 'solo' });
  ok('跨度 8 天 400', g.status === 400 && /7 天/.test(g.data.error), g.data.error);
  g = await book(tB, { resource_id: roomT.id, start_time: slot(4, 8), end_time: slot(11, 8), source: 'solo' });
  ok('跨度整 7 天合法', g.status === 201, g.data);

  // ---------- 5. 空间独占 + 容量 ----------
  g = await book(tB, { resource_id: roomS.id, start_time: slot(5, 9), end_time: slot(5, 10),
    source: 'custom', participant_ids: [C.id, A.id] });
  ok('人头 3 > 容量 2 → 400', g.status === 400 && /容量/.test(g.data.error), g.data.error);
  const bs1 = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tB,
    body: { resource_id: roomS.id, start_time: slot(5, 9), end_time: slot(5, 10), source: 'custom', participant_ids: [C.id] } })).booking;
  ok('2 人约容量 2 空间成功（pending 占位）', bs1.id && bs1.headcount === 2 && bs1.status === 'pending');
  g = await book(tC, { resource_id: roomS.id, start_time: slot(5, 9), end_time: slot(5, 10), source: 'solo' });
  ok('空间同时段第二单 409（pending 也占位）', g.status === 409 && g.data.conflicts?.[0]?.booking_id === bs1.id, g.data);
  g = await book(tC, { resource_id: roomS.id, start_time: slot(5, 10), end_time: slot(5, 11), source: 'solo' });
  ok('空间首尾相接 201', g.status === 201);

  // ---------- 6. 物品库存池（先到先得） ----------
  const ib = (token, body) => req(`/booking/projects/${P.id}/bookings`, { method: 'POST', token,
    body: { resource_id: itemA.id, source: 'solo', ...body } });
  const i1 = await ib(tB, { start_time: slot(6, 9), end_time: slot(6, 10), qty: 2 });
  ok('道具 qty2 直接 confirmed', i1.status === 201 && i1.data.booking.status === 'confirmed', i1.data);
  const i1id = i1.data.booking.id;
  g = await ib(tC, { start_time: slot(6, 9), end_time: slot(6, 10), qty: 2 });
  ok('重叠再借 2 > 库存余 1 → 409 带格占用', g.status === 409 && g.data.conflicts?.[0]?.used === 2, g.data);
  const i2 = await ib(tC, { start_time: slot(6, 9), end_time: slot(6, 10), qty: 1 });
  ok('重叠借 1（恰好占满）201', i2.status === 201, i2.data);
  g = await ib(tC, { start_time: slot(6, 11), end_time: slot(6, 12), qty: 4 });
  ok('单次借用超过总库存 400', g.status === 400);
  await api(`/booking/bookings/${i1id}/cancel`, { method: 'POST', token: tB });
  g = await ib(tC, { start_time: slot(6, 9), end_time: slot(6, 10), qty: 2 });
  ok('取消释放后库存回归，可再借 2', g.status === 201);

  // conflicts 只检不写
  g = await req(`/booking/projects/${P.id}/conflicts`, { method: 'POST', token: tB,
    body: { resource_id: roomA.id, start_time: slot(8, 9), end_time: slot(8, 10), source: 'solo' } });
  ok('/conflicts 空闲返回 ok', g.status === 200 && g.data.ok === true, g.data);
  g = await req(`/booking/projects/${P.id}/conflicts`, { method: 'POST', token: tD,
    body: { resource_id: roomA.id, start_time: slot(8, 9), end_time: slot(8, 10), source: 'solo' } });
  ok('未实名用户 /conflicts 白名单放行（弹窗实时校验不泄密）', g.status === 200 && g.data.ok === true, g.data);
  g = await req('/auth/real-name', { method: 'PUT', token: tD, body: { real_name: '孙丁' } });
  ok('丁完成实名 200', g.status === 200 && g.data.user.real_name === '孙丁', g.data);
  g = await req('/booking/projects', { token: tD });
  ok('丁实名后预约模块立即可用 200', g.status === 200 && g.data.projects.some((x) => x.id === P.id), g.status);

  // ---------- 7. 资源级审批流 ----------
  const b1 = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tB,
    body: { resource_id: roomA.id, start_time: slot(7, 9), end_time: slot(7, 10), source: 'solo', purpose: '乙的申请' } })).booking;
  ok('审批资源上下单为 pending', b1.status === 'pending');
  ok('下单人快照署名为「真名（昵称）」（快照原样返回，不再附 *_real_name 二次组合）',
    b1.booker_name === '李乙（冒烟路人乙）' && !('booker_real_name' in b1),
    { name: b1.booker_name, keys: Object.keys(b1).filter((k) => k.includes('real')) });
  g = await book(tC, { resource_id: roomA.id, start_time: slot(7, 9), end_time: slot(7, 10), source: 'solo' });
  ok('pending 占位：他人重叠 409', g.status === 409);
  const b2 = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tC,
    body: { resource_id: roomA.id, start_time: slot(7, 10), end_time: slot(7, 11), source: 'solo' } })).booking;

  // 乙自建项目：自审批禁令 + 外人 404
  const PB = (await api('/booking/projects', { method: 'POST', token: tB, body: { name: `乙自己的项目-${stamp}` } })).project;
  const roomB = (await api(`/booking/projects/${PB.id}/resources`, { method: 'POST', token: tB,
    body: { kind: 'space', name: '乙的教室', capacity: 20, approve_mode: 'approval' } })).resource;
  const b3 = (await api(`/booking/projects/${PB.id}/bookings`, { method: 'POST', token: tB,
    body: { resource_id: roomB.id, start_time: slot(7, 14), end_time: slot(7, 15), source: 'solo' } })).booking;
  g = await expect(`/booking/bookings/${b3.id}/approve`, 403, { method: 'POST', token: tB, body: {} });
  ok('负责人不能审批自己的申请 403（管理员豁免在后验）', g.ok);
  g = await expect(`/booking/bookings/${b3.id}/approve`, 404, { method: 'POST', token: tC, body: {} });
  ok('外人审批他项目预约 → 统一 404 防探测', g.ok);

  // 驳回理由必填
  g = await expect(`/booking/bookings/${b1.id}/reject`, 400, { method: 'POST', token: tA, body: { reason: '' } });
  ok('驳回理由必填 400', g.ok);

  // 审批复检：直插一条同时段 confirmed 冲突 → 审批必须 409；拔走后通过
  db.prepare(
    `INSERT INTO booking (project_id, resource_id, start_time, end_time, qty, headcount, status, source, booker_id, booker_name)
     VALUES (?,?,?,?,1,1,'confirmed','solo',?,?)`
  ).run(P.id, roomA.id, slot(7, 9), slot(7, 10), C.id, C.nickname);
  const injectId = db.prepare('SELECT last_insert_rowid() AS id').get().id;
  g = await expect(`/booking/bookings/${b1.id}/approve`, 409, { method: 'POST', token: tA, body: {} });
  ok('审批时复检冲突 409', g.ok, g.data);
  db.prepare('DELETE FROM booking WHERE id = ?').run(injectId);
  await api(`/booking/bookings/${b1.id}/approve`, { method: 'POST', token: tA });
  g = await expect(`/booking/bookings/${b1.id}`, 200, { token: tB });
  ok('审批通过：confirmed + 轨迹 2 条（created/approved）',
    g.data.booking.status === 'confirmed' && g.data.logs.length === 2, [g.data.booking.status, g.data.logs?.length]);

  // 驳回释放：他人即可提交
  const b4 = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tB,
    body: { resource_id: roomA.id, start_time: slot(7, 11), end_time: slot(7, 12), source: 'solo' } })).booking;
  g = await book(tC, { resource_id: roomA.id, start_time: slot(7, 11), end_time: slot(7, 12), source: 'solo' });
  ok('驳回前 pending 占位 409', g.status === 409);
  await api(`/booking/bookings/${b4.id}/reject`, { method: 'POST', token: tA, body: { reason: '测试驳回' } });
  g = await book(tC, { resource_id: roomA.id, start_time: slot(7, 11), end_time: slot(7, 12), source: 'solo' });
  ok('驳回释放后他人可提交 201', g.status === 201, g.data);
  const b5id = g.data.booking.id;
  g = await expect(`/booking/bookings/${b4.id}/reject`, 400, { method: 'POST', token: tA, body: { reason: 'x' } });
  ok('已结案单再驳回 400', g.ok);
  await api(`/booking/bookings/${b5id}/approve`, { method: 'POST', token: tA });

  // ---------- 8. 取消 ----------
  await api(`/booking/bookings/${b2.id}/cancel`, { method: 'POST', token: tC });
  g = await book(tB, { resource_id: roomA.id, start_time: slot(7, 10), end_time: slot(7, 11), source: 'solo' });
  ok('pending 取消后槽位释放，他人可约', g.status === 201, g.data);
  g = await expect(`/booking/bookings/${b2.id}/cancel`, 400, { method: 'POST', token: tC });
  ok('终态重复取消 400', g.ok);

  // confirmed 已开始：预约者不能取消，负责人/管理员可强取消
  const b6 = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tA,
    body: { resource_id: itemA.id, start_time: slot(8, 9), end_time: slot(8, 9, 30), qty: 1, source: 'solo' } })).booking;
  db.prepare('UPDATE booking SET start_time = ?, end_time = ? WHERE id = ?')
    .run(slot(-2, 9), slot(-2, 9, 30), b6.id);
  g = await expect(`/booking/bookings/${b6.id}/cancel`, 400, { method: 'POST', token: tA });
  ok('已开始的 confirmed 单预约者取消 400', g.ok && /联系/.test(g.data.error), g.data);
  db.prepare('UPDATE user SET is_admin = 1 WHERE id = ?').run(B.id); // 乙提权为管理员（不回退：后续断言需要）
  g = await expect(`/booking/bookings/${b6.id}/cancel`, 200, { method: 'POST', token: tB });
  ok('管理员强取消 200', g.ok);
  g = await expect(`/booking/bookings/${b6.id}/cancel`, 400, { method: 'POST', token: tB });
  ok('强取消后再取消 400', g.ok);

  // ---------- 8.1 临时借用 / 长期预约：登记归还并释放（照片可选） ----------
  const IMG = 'data:image/png;base64,iVBORw0KGgo=';
  const tempB = (await api(`/booking/projects/${P.id}/borrow-registrations`, { method: 'POST', token: tB, body: {
    kind: 'device', item_name: '归还测试设备', item_image: IMG, item_thumb: IMG, purpose: '临时借用',
  } })).booking;
  ok('临时借用即时生效且可直接使用完成',
    tempB.status === 'confirmed' && tempB.item_kind === 'device' && tempB.perm.canComplete === true, tempB);
  g = await expect(`/booking/bookings/${tempB.id}/complete`, 403, { method: 'POST', token: tC, body: {
    return_image: IMG,
  } });
  ok('非参与人不能登记他人临时借用归还 403', g.ok, g.data);
  g = await expect(`/booking/bookings/${tempB.id}/complete`, 400, { method: 'POST', token: tB, body: {
    return_image: 'not-an-image',
  } });
  ok('归还照片如上传则校验格式 400', g.ok, g.data);
  g = await expect(`/booking/bookings/${tempB.id}/complete`, 200, { method: 'POST', token: tB, body: {} });
  ok('临时借用可不上传照片直接完成',
    g.ok && g.data.booking.status === 'completed' && !g.data.booking.return_image &&
    !!g.data.booking.return_time, g.data);
  g = await expect(`/booking/bookings/${tempB.id}/complete`, 400, { method: 'POST', token: tB, body: {
    return_image: IMG,
  } });
  ok('使用完成后不能重复登记归还 400', g.ok);

  const listedTemp = (await api(`/booking/projects/${P.id}/temporary-borrow`, { method: 'POST', token: tB, body: {
    resource_id: itemA.id, qty: 1, purpose: '直接选择资源临时借用',
  } })).booking;
  ok('从已登记资源直接临时借用成功',
    listedTemp.resource_id === itemA.id && listedTemp.status === 'confirmed' &&
    listedTemp.use_mode === 'temporary' && listedTemp.perm.canComplete === true &&
    listedTemp.resource_name === itemA.name, listedTemp);
  let resourceRows = (await req(`/booking/projects/${P.id}/resources?status=all`, { token: tB })).data.resources;
  let borrowedResource = resourceRows.find((x) => x.id === itemA.id);
  ok('资源列表返回当前用户未归还借用，供卡片显示归还按钮',
    borrowedResource.my_active_booking && borrowedResource.my_active_booking.id === listedTemp.id, borrowedResource);
  g = await expect(`/booking/projects/${P.id}/temporary-borrow`, 409, { method: 'POST', token: tC, body: {
    resource_id: itemA.id, qty: itemA.quantity,
  } });
  ok('资源库存不足时临时借用 409', g.ok, g.data);
  await api(`/booking/bookings/${listedTemp.id}/complete`, { method: 'POST', token: tB, body: {
    return_image: IMG, return_thumb: IMG,
  } });
  resourceRows = (await req(`/booking/projects/${P.id}/resources?status=all`, { token: tB })).data.resources;
  borrowedResource = resourceRows.find((x) => x.id === itemA.id);
  ok('归还后资源列表清除当前用户的未归还借用', borrowedResource.my_active_booking === null, borrowedResource);
  g = await expect(`/booking/projects/${P.id}/temporary-borrow`, 201, { method: 'POST', token: tC, body: {
    resource_id: itemA.id, qty: itemA.quantity,
  } });
  ok('完成归还后释放库存，可直接临时借用全部库存', g.ok, g.data);
  if (g.ok) {
    await api(`/booking/bookings/${g.data.booking.id}/complete`, { method: 'POST', token: tC, body: {
      return_image: IMG, return_thumb: IMG,
    } });
  }

  // ---------- 8.2 耗材直接使用 / 临时借用分类约束 ----------
  g = await expect(`/booking/resources/${consumableA.id}/consume`, 201, {
    method: 'POST', token: tB, body: { qty: 2 },
  });
  ok('一次性耗材直接使用扣减库存', g.ok && g.data.resource.consumed_qty === 2 &&
    g.data.resource.available_qty === 3, g.data);
  const useLog = db.prepare('SELECT * FROM booking_consumable_use WHERE resource_id = ?').all(consumableA.id);
  ok('耗材使用写入流水与使用人', useLog.length === 1 && useLog[0].qty === 2 && useLog[0].user_id === B.id, useLog);
  g = await expect(`/booking/resources/${consumableA.id}/consume`, 400, {
    method: 'POST', token: tB, body: { qty: 4 },
  });
  ok('耗材不能超可用库存使用 400', g.ok, g.data);
  g = await expect(`/booking/resources/${itemA.id}/consume`, 400, {
    method: 'POST', token: tB, body: { qty: 1 },
  });
  ok('工具不能走耗材直接使用 400', g.ok, g.data);
  g = await expect(`/booking/projects/${P.id}/bookings`, 400, {
    method: 'POST', token: tB,
    body: { resource_id: consumableA.id, start_time: slot(10, 9), end_time: slot(10, 10), qty: 1, source: 'solo' },
  });
  ok('一次性耗材不能预约 400', g.ok && /直接使用/.test(g.data.error), g.data);
  g = await expect(`/booking/projects/${P.id}/conflicts`, 400, {
    method: 'POST', token: tB,
    body: { resource_id: consumableA.id, start_time: slot(10, 9), end_time: slot(10, 10), qty: 1, source: 'solo' },
  });
  ok('一次性耗材不能做预约冲突预检 400', g.ok, g.data);
  g = await expect(`/booking/projects/${P.id}/temporary-borrow`, 400, {
    method: 'POST', token: tB, body: { resource_id: consumableA.id, qty: 1 },
  });
  ok('一次性耗材不能临时借用 400', g.ok && /直接使用/.test(g.data.error), g.data);
  g = await expect(`/booking/projects/${P.id}/temporary-borrow`, 400, {
    method: 'POST', token: tB, body: { resource_id: itemNoTemp.id, qty: 1 },
  });
  ok('不允许临时借用的工具拒绝即时借用 400', g.ok && /不允许临时借用/.test(g.data.error), g.data);
  g = await expect(`/booking/resources/${consumableA.id}/consume`, 201, {
    method: 'POST', token: tC, body: { qty: 3 },
  });
  ok('耗材可用库存可全部直接使用', g.ok && g.data.resource.available_qty === 0, g.data);
  g = await expect(`/booking/resources/${consumableA.id}/consume`, 400, {
    method: 'POST', token: tC, body: { qty: 1 },
  });
  ok('耗材用完后继续使用 400', g.ok, g.data);

  const longB = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tB,
    body: { resource_id: itemA.id, start_time: slot(9, 9), end_time: slot(9, 10), qty: 1, source: 'solo' } })).booking;
  ok('已确认预约未到开始时间也显示使用完成权限', longB.perm.canComplete === true, longB.perm);
  g = await expect(`/booking/bookings/${longB.id}/complete`, 200, { method: 'POST', token: tB, body: {
    return_image: IMG, return_thumb: IMG,
  } });
  ok('普通预约可直接确认使用完成并释放占用', g.ok && g.data.booking.status === 'completed' &&
    !!g.data.booking.return_time, g.data);

  // ---------- 9. 多人：组队/临时选人/封禁/搜索/我的 ----------
  const bTeam = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tA,
    body: { resource_id: roomA.id, start_time: slot(8, 14), end_time: slot(8, 16), source: 'team', team_id: tm.id } })).booking;
  ok('组队下单：参与人=队员 2 + 队长，booker 标记正确',
    bTeam.participants.length === 3 && bTeam.headcount === 3 &&
    bTeam.participants.find((x) => x.is_booker)?.user_id === A.id, bTeam.participants);
  g = await req('/booking/bookings/mine', { token: tC });
  ok('队员丙在 /bookings/mine 见到队预约', g.data.bookings.some((x) => x.id === bTeam.id));

  const bCustom = (await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: tA,
    body: { resource_id: roomS.id, start_time: slot(8, 9), end_time: slot(8, 10),
      source: 'custom', participant_ids: [C.id, C.id, A.id] } })).booking;
  ok('临时选人重复 id 与本人自动去重（2 人）', bCustom.participants.length === 2);

  db.prepare('UPDATE user SET status = 1 WHERE id = ?').run(D.id);
  g = await book(tB, { resource_id: roomS.id, start_time: slot(8, 11), end_time: slot(8, 12),
    source: 'custom', participant_ids: [D.id] });
  ok('参与人含封禁账号 400', g.status === 400, g.data);
  db.prepare('UPDATE user SET status = 0 WHERE id = ?').run(D.id);

  g = await req('/booking/users/search?q=' + encodeURIComponent('冒烟'), { token: tA });
  ok('全站用户搜索（无需好友关系）命中乙丙且带 real_name', g.status === 200 && g.data.users.length >= 3 &&
    !g.data.users.some((u) => u.id === A.id) &&
    g.data.users.find((u) => u.id === B.id)?.real_name === '李乙', g.data.users?.map((u) => u.id));

  // 回归（2026-10-16 双层署名 bug）：昵称本身已含真名（学号风格「张玉磊（284806020）」）时不得再包一层
  const rE = await api('/auth/register', { method: 'POST', body: { email: `bke_${stamp}@x.dev`, password: 'pass123456', nickname: '张玉磊（284806020）' } });
  await setRn(rE.token, '张玉磊');
  const bE = await api(`/booking/projects/${P.id}/bookings`, { method: 'POST', token: rE.token,
    body: { resource_id: roomS.id, start_time: slot(12, 9), end_time: slot(12, 10), source: 'solo', purpose: '双层回归' } });
  ok('昵称已含真名时落库署名不双层嵌套', bE.booking.booker_name === '张玉磊（284806020）', bE.booking.booker_name);

  // 非队长不能用别人的队
  g = await book(tC, { resource_id: roomS.id, start_time: slot(8, 14), end_time: slot(8, 15), source: 'team', team_id: tm.id });
  ok('非队长用他人组队下单 403', g.status === 403, g.data);

  // 容量/库存下调复检：低于未来占用峰值必须 409
  g = await expect(`/booking/resources/${roomA.id}`, 409, { method: 'PUT', token: tA, body: { capacity: 2 } });
  ok('容量下调低于现存 3 人预约 → 409', g.ok);
  g = await expect(`/booking/resources/${itemA.id}`, 409, { method: 'PUT', token: tA, body: { quantity: 2 } });
  ok('库存下调低于占用峰值（3 件）→ 409', g.ok);
  g = await req(`/booking/resources/${itemA.id}`, { method: 'PUT', token: tA, body: { quantity: 3 } });
  ok('库存维持峰值 3 可保存', g.status === 200);

  // 删队：booking.team_id 置空，参与人快照不变
  await api(`/booking/teams/${tm.id}`, { method: 'DELETE', token: tA });
  const bTeamAgain = (await req(`/booking/bookings/${bTeam.id}`, { token: tA })).data.booking;
  ok('删队后 team_id 置空但参与人快照保留', bTeamAgain.team_id === null && bTeamAgain.participants.length === 3);

  // ---------- 10. timeline 契约 ----------
  await api(`/booking/resources/${roomArch.id}/archive`, { method: 'POST', token: tA });
  let tl = await req(`/booking/projects/${P.id}/timeline?from=${dateOf(2)}&days=2`, { token: tB });
  ok('timeline 契约字段齐', tl.status === 200 && tl.data.slot_minutes === 30 &&
    tl.data.slots_per_day === 30 && tl.data.open === '07:00' && tl.data.close === '22:00' &&
    Array.isArray(tl.data.resources) && Array.isArray(tl.data.bookings), tl.data);
  ok('跨天块出现在相交窗口', tl.data.bookings.some((x) => x.start_time === slot(2, 20) && x.end_time === slot(3, 8)));
  ok('甘特默认不含驳回/取消单', tl.data.bookings.every((x) => x.status === 'pending' || x.status === 'confirmed'));
  ok('甘特默认不含已归档资源', !tl.data.resources.some((x) => x.id === roomArch.id));
  tl = await req(`/booking/projects/${P.id}/timeline?from=${dateOf(7)}&days=2&all=1`, { token: tA });
  ok('all=1 时含驳回单（b4）', tl.data.bookings.some((x) => x.id === b4.id && x.status === 'rejected'));
  ok('all=1 时含已归档资源', tl.data.resources.some((x) => x.id === roomArch.id));

  // 项目预约列表筛选
  g = await req(`/booking/projects/${P.id}/bookings?mine=1`, { token: tC });
  ok('项目内预约列表 mine=1 只回自己相关', g.data.bookings.every((x) => x.mine) && g.data.bookings.length > 0);

  // ---------- 11. 通知 ----------
  const nA = await req('/notifications/personal', { token: tA });
  ok('提交审批后负责人收到 bk_submit 通知且 link 带 bid/date',
    nA.data.rows.some((x) => x.type === `bk_submit_${b1.id}` && x.link.includes(`bid=${b1.id}`) && x.link.includes('date=')),
    nA.data.rows.slice(0, 3));
  const nAApprove = await req('/notifications/personal', { token: tA });
  ok('审批者不会收到自己动作的 bk_approve 通知',
    !nAApprove.data.rows.some((x) => x.type === `bk_approve_${b5id}`));
  const nC = await req('/notifications/personal', { token: tC });
  ok('参与人收到通过通知', nC.data.rows.some((x) => x.type === `bk_approve_${b5id}`));
  const uc = await req('/notifications/unread-count', { token: tA });
  ok('unread-count 含 notices 计数', uc.status === 200 && uc.data.notices >= 1 && uc.data.total >= uc.data.notices);

  // ---------- 11b. 协同负责人审批权限 + 待审批通知 fan-out + 项目级联删除（独立项目，不污染主项目 RESTRICT 断言） ----------
  const PX = (await api('/booking/projects', { method: 'POST', token: tA,
    body: { name: `协同负责人删除试点-${stamp}`, default_approve_mode: 'approval' } })).project;
  await api(`/booking/projects/${PX.id}/managers`, { method: 'POST', token: tA, body: { user_id: B.id } });
  const roomX = (await api(`/booking/projects/${PX.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'space', name: '试点审批教室', capacity: 10, approve_mode: 'approval' } })).resource;
  const itemX = (await api(`/booking/projects/${PX.id}/resources`, { method: 'POST', token: tA,
    body: { kind: 'item', name: '试点器材', quantity: 5, unit: '件', approve_mode: 'approval' } })).resource;
  const tmX = (await api(`/booking/projects/${PX.id}/teams`, { method: 'POST', token: tA,
    body: { name: '试点小队', member_ids: [C.id] } })).team;
  // 丙下单两条：bX 由协同负责人乙通过；bY 带参与人由乙驳回，顺带造出 participant/log 级联数据
  const bX = (await api(`/booking/projects/${PX.id}/bookings`, { method: 'POST', token: tC,
    body: { resource_id: roomX.id, start_time: slot(5, 9), end_time: slot(5, 10), source: 'solo', purpose: '协同审批试点' } })).booking;
  const bY = (await api(`/booking/projects/${PX.id}/bookings`, { method: 'POST', token: tC,
    body: { resource_id: roomX.id, start_time: slot(6, 9), end_time: slot(6, 10), source: 'custom', participant_ids: [A.id], purpose: '驳回与级联试点' } })).booking;
  ok('试点项目两条下单均为 pending', bX.status === 'pending' && bY.status === 'pending');
  // 待审批通知 fan-out：主负责人甲 + 协同负责人乙都收到，提交人丙不收自己的待办
  const nBX = await req('/notifications/personal', { token: tB });
  ok('协同负责人乙收到 bk_submit 待审批通知（fan-out 修复）',
    nBX.data.rows.some((x) => x.type === `bk_submit_${bX.id}`) && nBX.data.rows.some((x) => x.type === `bk_submit_${bY.id}`),
    nBX.data.rows.filter((x) => String(x.type).startsWith('bk_submit')).map((x) => x.type));
  const nAX = await req('/notifications/personal', { token: tA });
  ok('主负责人甲同样收到试点单 bk_submit 通知', nAX.data.rows.some((x) => x.type === `bk_submit_${bX.id}`));
  const nCX = await req('/notifications/personal', { token: tC });
  ok('提交人丙不收自己单子的 bk_submit 通知',
    !nCX.data.rows.some((x) => x.type === `bk_submit_${bX.id}` || x.type === `bk_submit_${bY.id}`));
  // 协同负责人审批权限：详情 perm 放行，路人 404 防探测，乙可通过也可驳回
  g = await req(`/booking/bookings/${bX.id}`, { token: tB });
  ok('协同负责人乙视角 perm.canApprove/canReject/isManager 全放行',
    g.data.booking.perm?.canApprove === true && g.data.booking.perm?.canReject === true && g.data.booking.perm?.isManager === true,
    g.data.booking.perm);
  g = await expect(`/booking/bookings/${bX.id}/approve`, 404, { method: 'POST', token: tC, body: {} });
  ok('路人丙审批他项目预约 → 404 防探测', g.ok);
  await api(`/booking/bookings/${bX.id}/approve`, { method: 'POST', token: tB, body: {} });
  g = await req(`/booking/bookings/${bX.id}`, { token: tC });
  ok('协同负责人乙审批通过：confirmed', g.data.booking.status === 'confirmed');
  await api(`/booking/bookings/${bY.id}/reject`, { method: 'POST', token: tB, body: { reason: '试点驳回' } });
  g = await req(`/booking/bookings/${bY.id}`, { token: tC });
  ok('协同负责人乙可驳回：rejected 且轨迹落 rejected 日志',
    g.data.booking.status === 'rejected' && g.data.logs.some((l) => l.action === 'rejected'),
    g.data.logs?.map((l) => l.action));
  // 删除整个项目：路人 403、未登录 401、协同负责人 200
  g = await expect(`/booking/projects/${PX.id}`, 403, { method: 'DELETE', token: tC });
  ok('非负责人删除项目 403（只有项目负责人可以删除项目）', g.ok && /负责人/.test(g.data.error || ''), g.data);
  g = await expect(`/booking/projects/${PX.id}`, 401, { method: 'DELETE' });
  ok('未登录删除项目 401', g.ok);
  g = await req(`/booking/projects/${PX.id}`, { method: 'DELETE', token: tB });
  ok('协同负责人删除整个项目 200，回执含资源/预约计数', g.status === 200 && g.data.ok === true
    && /2 项资源/.test(g.data.message) && /2 条预约/.test(g.data.message), g.data);
  g = await expect(`/booking/projects/${PX.id}`, 404, { token: tA });
  ok('删后 GET 项目 404', g.ok);
  const leftover = {
    project: db.prepare('SELECT COUNT(*) AS n FROM booking_project WHERE id=?').get(PX.id).n,
    resource: db.prepare('SELECT COUNT(*) AS n FROM booking_resource WHERE project_id=?').get(PX.id).n,
    booking: db.prepare('SELECT COUNT(*) AS n FROM booking WHERE project_id=?').get(PX.id).n,
    team: db.prepare('SELECT COUNT(*) AS n FROM booking_team WHERE project_id=?').get(PX.id).n,
    teamMember: db.prepare('SELECT COUNT(*) AS n FROM booking_team_member WHERE team_id=?').get(tmX.id).n,
    manager: db.prepare('SELECT COUNT(*) AS n FROM booking_project_manager WHERE project_id=?').get(PX.id).n,
    log: db.prepare('SELECT COUNT(*) AS n FROM booking_log WHERE booking_id IN (?,?)').get(bX.id, bY.id).n,
    participant: db.prepare('SELECT COUNT(*) AS n FROM booking_participant WHERE booking_id=?').get(bY.id).n,
  };
  ok('级联清表无残留（项目/资源/预约/组队/成员/负责人/轨迹/参与人全 0）',
    Object.values(leftover).every((x) => x === 0), leftover);
  g = await expect(`/booking/projects/${PX.id}`, 404, { method: 'DELETE', token: tA });
  ok('重复删除已不存在项目 404', g.ok);
  // ---------- 12. 外键级联 ----------
  let fkBlocked = false;
  try { db.prepare('DELETE FROM booking_project WHERE id = ?').run(P.id); } catch { fkBlocked = true; }
  ok('有资源/预约引用时删项目被 RESTRICT 挡住', fkBlocked);
  ok('项目仍在（挡删后无副作用）', !!db.prepare('SELECT 1 FROM booking_project WHERE id=?').get(P.id));
  db.prepare('DELETE FROM user WHERE id = ?').run(B.id);
  ok('删用户 CASCADE 其预约（b1 行消失）', !db.prepare('SELECT 1 FROM booking WHERE id=?').get(b1.id));
  ok('被删用户项目的档案保留（created_by SET NULL）',
    !!db.prepare('SELECT 1 FROM booking_project WHERE id=?').get(PB.id));
} catch (e) {
  fail++;
  console.error('💥 冒烟异常：', e.message);
  console.error(serverLog.slice(-30).join('\n'));
} finally {
  try { db?.close(); } catch { /* 已关 */ }
  if (server) {
    try {
      process.platform === 'win32'
        ? spawnSync('taskkill', ['/F', '/T', '/PID', String(server.pid)])
        : server.kill('SIGKILL');
    } catch { /* 已退出 */ }
  }
  try { rmSync(work, { recursive: true, force: true }); } catch { /* 沙盒清理尽力而为 */ }
}

console.log(`\n资源预约冒烟：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
