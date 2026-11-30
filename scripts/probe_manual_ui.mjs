import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const BASE = process.env.MANUAL_BASE || 'http://127.0.0.1:5188';
const outDir = '.tmp/manual-ui';
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];
const errors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  if (!ok) errors.push(`${name}${detail ? `: ${detail}` : ''}`);
}

async function pageErrors(page) {
  const rows = [];
  page.on('pageerror', (error) => rows.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) rows.push(message.text());
  });
  return rows;
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await desktop.newPage();
const desktopErrors = await pageErrors(page);

const response = await page.goto(`${BASE}/manual`, { waitUntil: 'networkidle' });
check('说明书首页可访问', response?.ok(), `HTTP ${response?.status()}`);
if (!(await page.locator('.hero-copy h1').count())) {
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/diagnostic-home.png`, fullPage: true });
  console.log(JSON.stringify({
    url: page.url(),
    body: (await page.locator('body').innerText()).slice(0, 3000),
    errors: desktopErrors,
  }, null, 2));
  process.exit(1);
}
check('首页标题正确', (await page.locator('.hero-copy h1').innerText()).includes('工科竞赛导航'));
check('说明书使用独立站点框架', await page.locator('.app-header').count() === 0);
check('任务角色筛选可见', await page.getByRole('button', { name: '负责人 / 组长' }).isVisible());
check('分类卡完整', await page.locator('.category-card').count() === 9, `count=${await page.locator('.category-card').count()}`);
check('真实界面截图已加载', await page.locator('.hero-visual img').evaluate((img) => img.complete && img.naturalWidth > 0));

await page.locator('.hero-search input').fill('借用登记');
await page.waitForTimeout(250);
check('全文搜索有结果', await page.locator('.result-row').count() >= 1, `count=${await page.locator('.result-row').count()}`);
await page.locator('.result-row').first().click();
await page.waitForURL(/\/manual\//);
check('搜索结果可打开文章', await page.locator('.article-header h1').isVisible());
check('正文渲染步骤', await page.locator('.m-steps li').count() >= 1);
check('FAQ 已渲染', await page.locator('.faq-item').count() >= 1);

const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('.article-actions button').nth(2).click(),
]);
check('单篇 Markdown 可导出', download.suggestedFilename().endsWith('.md'), download.suggestedFilename());

await page.locator('.article-actions button').first().click();
const bookmarkStored = await page.evaluate(() => JSON.parse(localStorage.getItem('ec_manual_bookmarks_v1') || '[]'));
check('收藏写入本地', bookmarkStored.length === 1, JSON.stringify(bookmarkStored));

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(500);
const progressStored = await page.evaluate(() => JSON.parse(localStorage.getItem('ec_manual_progress_v1') || '{}'));
check('阅读进度写入本地', Object.values(progressStored).some((row) => row.percent >= 80), JSON.stringify(progressStored));
await page.screenshot({ path: `${outDir}/article-desktop.png`, fullPage: false });

await page.goto(`${BASE}/manual`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: '负责人 / 组长' }).click();
check('角色筛选有效', (await page.locator('.quick-path h2').innerText()).includes('负责一个项目'));
await page.getByRole('button', { name: '管理员', exact: true }).click();
check('管理员筛选有专章', (await page.locator('.quick-path h2').innerText()).includes('后台管理'));
check('负责人与管理分类可见', await page.locator('.category-card').filter({ hasText: '负责人与管理' }).count() === 1);
await page.getByRole('button', { name: '全部角色', exact: true }).click();
await page.getByRole('button', { name: '项目小组' }).first().click();
check('分类页可打开', (await page.locator('.view-head h1').innerText()).includes('项目小组'));
check('分类页文章可进入', await page.locator('.category-row').count() >= 3);
await page.goto(`${BASE}/manual`, { waitUntil: 'networkidle' });
await page.screenshot({ path: `${outDir}/home-desktop.png`, fullPage: true });

await page.goto(`${BASE}/manual-print?article=booking`, { waitUntil: 'networkidle' });
check('打印视图可访问', (await page.locator('.doc-cover h1').innerText()).includes('资源预约'));
check('打印按钮存在', await page.getByRole('button', { name: /打印 \/ 保存 PDF/ }).isVisible());
await page.screenshot({ path: `${outDir}/print-desktop.png`, fullPage: true });
await page.goto(`${BASE}/manual-print`, { waitUntil: 'networkidle' });
check('整本打印包含全部说明', await page.locator('.doc-article').count() === 30, `count=${await page.locator('.doc-article').count()}`);
check('桌面端无页面脚本错误', desktopErrors.length === 0, desktopErrors.join(' | '));
await desktop.close();

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const m = await mobile.newPage();
const mobileErrors = await pageErrors(m);
await m.goto(`${BASE}/manual`, { waitUntil: 'networkidle' });
check('移动端首页标题可见', await m.locator('.hero-copy h1').isVisible());
check('移动端无横向滚动', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await m.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));
await m.locator('.mt-menu').click();
check('移动端目录可打开', await m.locator('.manual-sidebar.open').isVisible());
await m.locator('.side-nav button').filter({ hasText: '项目小组' }).click();
check('移动端分类页可进入', (await m.locator('.view-head h1').innerText()).includes('项目小组'));
check('移动端进入分类后目录自动关闭', await m.locator('.manual-sidebar.open').count() === 0);
await m.screenshot({ path: `${outDir}/mobile-category.png`, fullPage: true });
await m.goto(`${BASE}/manual/booking`, { waitUntil: 'networkidle' });
check('移动端文章无横向滚动', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await m.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));
check('移动端表格可横向容纳', await m.locator('.m-table-wrap').count() >= 1);
await m.screenshot({ path: `${outDir}/article-mobile.png`, fullPage: false });
check('移动端无页面脚本错误', mobileErrors.length === 0, mobileErrors.join(' | '));
await mobile.close();

const small = await browser.newContext({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
const s = await small.newPage();
const smallErrors = await pageErrors(s);
await s.goto(`${BASE}/manual/booking`, { waitUntil: 'networkidle' });
check('320px 文章无横向滚动', await s.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await s.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));
check('320px 操作按钮不溢出', await s.locator('.article-actions button').evaluateAll((rows) => rows.every((row) => row.getBoundingClientRect().right <= innerWidth + 1)));
await s.screenshot({ path: `${outDir}/article-320.png`, fullPage: false });
check('320px 无页面脚本错误', smallErrors.length === 0, smallErrors.join(' | '));
await small.close();
await browser.close();

const failed = results.filter((row) => !row.ok);
console.log(JSON.stringify({
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  results,
  errors,
}, null, 2));
if (failed.length) process.exit(1);
