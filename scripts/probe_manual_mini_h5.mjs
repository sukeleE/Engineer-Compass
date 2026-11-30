import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const BASE = process.env.MANUAL_MINI_BASE || 'http://127.0.0.1:5189';
const outDir = '.tmp/manual-ui';
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text());
});

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });

await page.goto(`${BASE}/#/pages/me/main`, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
check('我的页存在快捷入口', (await page.locator('.quick-entry-title').innerText()) === '快捷入口');
check('使用说明书位于快捷入口', (await page.locator('.quick-entry-item').innerText()).includes('使用说明书'));
await page.screenshot({ path: `${outDir}/mini-me-quick-entry.png`, fullPage: true });
await page.locator('.quick-entry-item').click();
await page.waitForTimeout(500);
check('小程序说明书首页可访问', (await page.locator('.hero-title').innerText()).includes('工科竞赛导航说明书'));
check('分类卡完整', await page.locator('.category-card').count() === 9, `count=${await page.locator('.category-card').count()}`);
check('真实移动端图片已加载', await page.locator('.hero-shot img').evaluate((img) => img.complete && img.naturalWidth > 0));
check('首页无横向滚动', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));
await page.screenshot({ path: `${outDir}/mini-home-h5.png`, fullPage: true });

await page.locator('.chip').filter({ hasText: '负责人 / 组长' }).click();
check('小程序负责人筛选有专章', (await page.locator('.qp-title').innerText()).includes('负责一个项目'));
await page.locator('.chip').filter({ hasText: '管理员' }).click();
check('小程序管理员筛选有专章', (await page.locator('.qp-title').innerText()).includes('后台管理'));
check('小程序负责人与管理分类可见', await page.locator('.category-card').filter({ hasText: '负责人与管理' }).count() === 1);
await page.locator('.chip').filter({ hasText: '全部角色' }).click();

await page.locator('.hero-search input').fill('借用登记');
await page.locator('.hero-search input').press('Enter');
await page.waitForTimeout(300);
check('小程序全文搜索有结果', await page.locator('.result-row').count() >= 1);
await page.locator('.result-row').first().click();
await page.waitForTimeout(500);
check('小程序文章可打开', (await page.locator('.article-title').innerText()).includes('资源预约'));
check('小程序步骤已渲染', await page.locator('.step-row').count() >= 1);
check('小程序 FAQ 已渲染', await page.locator('.faq-item').count() >= 1);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(200);
await page.screenshot({ path: `${outDir}/mini-article-top-h5.png`, fullPage: false });
await page.locator('.tool-btn').first().click();
await page.waitForTimeout(150);
const storageDump = await page.evaluate(() => ({ ...localStorage }));
check('小程序收藏写入本地', !!storageDump.ec_manual_bookmarks_v1 && String(storageDump.ec_manual_bookmarks_v1).includes('booking'), JSON.stringify(storageDump));
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(500);
const progressDump = await page.evaluate(() => ({ ...localStorage }));
check('小程序阅读进度写入本地', !!progressDump.ec_manual_progress_v1 && String(progressDump.ec_manual_progress_v1).includes('booking'), JSON.stringify(progressDump));
check('文章无横向滚动', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));
await page.screenshot({ path: `${outDir}/mini-article-h5.png`, fullPage: false });
check('小程序 H5 无页面脚本错误', errors.length === 0, errors.join(' | '));

await browser.close();
const failed = results.filter((row) => !row.ok);
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, results, errors }, null, 2));
if (failed.length) process.exit(1);
