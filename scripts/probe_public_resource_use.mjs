// 游客扫码临时使用 UI 探针：公开页开始 → 再次扫码结束 → 登录用户分流回网站
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3111;
const VITE = 5201;
const API = `http://localhost:${PORT}/api`;
const WEB = `http://localhost:${VITE}`;
const work = mkdtempSync(path.join(os.tmpdir(), 'probe_guest_use_'));
const serverEnv = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  PORT: String(PORT),
  DB_PATH: path.join(work, 'guest-use.db'),
  SHARE_UPLOAD_DIR: path.join(work, 'share'),
  HONOR_UPLOAD_DIR: path.join(work, 'honor'),
  PURCHASE_UPLOAD_DIR: path.join(work, 'purchase'),
};
let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass += 1;
    console.log(`✅ ${name}`);
  } else {
    fail += 1;
    console.log(`❌ ${name}${extra ? `  ← ${extra}` : ''}`);
  }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitUp(url) {
  for (let i = 0; i < 80; i += 1) {
    try { if ((await fetch(url)).ok) return; } catch { /* starting */ }
    await sleep(250);
  }
  throw new Error(`服务未就绪：${url}`);
}
async function jreq(pathname, options = {}) {
  const res = await fetch(API + pathname, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${pathname} ${res.status} ${JSON.stringify(data)}`);
  return data;
}

const children = [];
const backend = spawn(process.execPath, [path.join(ROOT, 'backend', 'server.js')], {
  cwd: work, env: { ...process.env, ...serverEnv }, shell: false,
});
children.push(backend);
const vite = spawn(process.execPath, [path.join(ROOT, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js'),
  '--port', String(VITE), '--strictPort'], {
  cwd: path.join(ROOT, 'frontend'),
  env: { ...process.env, VITE_API_TARGET: `http://localhost:${PORT}` },
  shell: false,
});
children.push(vite);

let browser;
const errors = [];
try {
  await waitUp(`${API}/health`);
  await waitUp(WEB);
  const stamp = Date.now();
  const reg = await jreq('/auth/register', {
    method: 'POST',
    body: { email: `guest_${stamp}@test.dev`, password: 'pass123456', nickname: `游客测试${stamp}` },
  });
  const real = await jreq('/auth/real-name', {
    method: 'PUT', token: reg.token, body: { real_name: '资源负责人' },
  });
  const project = (await jreq('/booking/projects', {
    method: 'POST', token: reg.token,
    body: { name: `游客扫码项目${stamp}`, default_approve_mode: 'first_come' },
  })).project;
  const resource = (await jreq(`/booking/projects/${project.id}/resources`, {
    method: 'POST', token: reg.token,
    body: {
      kind: 'item', name: '游客扫码电钻', quantity: 2, unit: '台',
      usage_kind: 'tool', allow_temporary: true, location: '工具间 A1',
    },
  })).resource;
  const qr = await jreq(`/booking/resources/${resource.id}/public-qr`, {
    method: 'POST', token: reg.token,
    body: { enabled: true, fields: ['phone', 'purpose'] },
  });
  ok('后台可生成资源二维码并配置附加字段',
    qr.qr_data_url.startsWith('data:image/png;base64,') &&
    JSON.stringify(qr.public_form_fields) === JSON.stringify(['phone', 'purpose']));

  browser = await chromium.launch({ headless: true });
  const anonymous = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await anonymous.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  const publicUrl = `${WEB}/resource-use.html?token=${encodeURIComponent(qr.public_qr_token)}`;
  await page.goto(publicUrl);
  await page.getByRole('heading', { name: '游客扫码电钻' }).waitFor({ timeout: 8000 });
  ok('扫码后先显示网站用户 / 非网站用户身份选择，不直接展示表单',
    await page.getByRole('button', { name: /我是网站用户/ }).isVisible() &&
    await page.getByRole('button', { name: /我不是网站用户/ }).isVisible() &&
    await page.getByText('如需长期预约或借用资源', { exact: false }).isVisible() &&
    (await page.locator('.form').count()) === 0);
  await page.getByRole('button', { name: /我不是网站用户/ }).click();
  ok('选择非网站用户后才显示临时使用表单',
    await page.locator('input[autocomplete="name"]').isVisible() &&
    await page.locator('.form .field').filter({ hasText: '姓名' }).first().isVisible() &&
    await page.locator('.form .field').filter({ hasText: '学号' }).first().isVisible());
  ok('管理员选择的附加字段显示，未选择字段隐藏',
    await page.locator('input[autocomplete="tel"]').isVisible() &&
    await page.locator('textarea').isVisible() &&
    (await page.getByText('单位 / 班级').count()) === 0);
  await page.locator('input[autocomplete="name"]').fill('游客甲');
  await page.locator('input[autocomplete="off"]').fill('20269991');
  await page.locator('input[autocomplete="tel"]').fill('13800000000');
  await page.locator('textarea').fill('课堂临时使用');
  await page.getByRole('button', { name: '确认开始使用' }).click();
  await page.getByText('正在使用中').waitFor({ timeout: 8000 });
  ok('游客开始使用后显示进行中状态', await page.getByText('游客甲 · 学号 20269991').isVisible());

  await page.reload();
  await page.getByRole('button', { name: /我不是网站用户/ }).click();
  await page.getByText('正在使用中').waitFor({ timeout: 8000 });
  ok('再次扫码通过本地会话识别进行中的使用', await page.getByText('登记使用完成').isVisible());
  await page.getByRole('button', { name: '登记使用完成' }).click();
  await page.getByRole('button', { name: '确认使用完成' }).click();
  await page.getByRole('heading', { name: '使用已完成' }).waitFor({ timeout: 8000 });
  ok('游客可不上传照片再次扫码完成使用', await page.getByRole('heading', { name: '使用已完成' }).isVisible());

  const logged = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const loggedPage = await logged.newPage();
  loggedPage.on('pageerror', (error) => errors.push(error.message));
  await loggedPage.goto(`${WEB}/login`);
  await loggedPage.evaluate(({ token, user }) => {
    localStorage.setItem('ec_token', token);
    localStorage.setItem('ec_user', JSON.stringify(user));
  }, { token: reg.token, user: real.user });
  await loggedPage.goto(publicUrl);
  await loggedPage.getByRole('button', { name: /我是网站用户/ }).click();
  await loggedPage.waitForURL(new RegExp(`/booking/${project.id}\\?resource=${resource.id}&use=1`), { timeout: 10000 });
  await loggedPage.locator('.use-choice', { hasText: '临时借用' }).waitFor({ timeout: 10000 });
  ok('网站用户扫码自动进入现有资源使用流程', loggedPage.url().includes(`resource=${resource.id}`));

  const rows = await jreq(`/booking/projects/${project.id}/bookings`, { token: reg.token });
  const guest = rows.bookings.find((item) => item.source === 'guest');
  ok('游客记录进入项目预约记录并显示姓名学号',
    guest && guest.booker_name === '游客甲' && guest.booker_student_no === '20269991' &&
    guest.status === 'completed', guest);
  ok('全程无页面脚本错误', errors.length === 0, errors.join(' | '));
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const child of children.reverse()) {
    if (child.exitCode === null) child.kill();
    await Promise.race([
      new Promise((resolve) => child.once('exit', resolve)),
      sleep(2000),
    ]);
  }
  await sleep(300);
  try { rmSync(work, { recursive: true, force: true }); } catch { /* Windows 文件句柄延迟释放 */ }
}
console.log(`\n游客扫码 UI 探针：${pass} 通过 / ${fail} 失败`);
if (fail) process.exitCode = 1;
