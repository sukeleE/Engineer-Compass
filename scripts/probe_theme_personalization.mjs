// 个性化外观回归探针：真实浏览器验证预览、保存、刷新持久化、取消回滚与移动端适配。
// 运行：$env:THEME_TEST_TOKEN='...'; node scripts/probe_theme_personalization.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = process.env.THEME_WEB_URL || 'http://127.0.0.1:5174';
const API = process.env.THEME_API_URL || 'http://127.0.0.1:3000/api';
const TOKEN = process.env.THEME_TEST_TOKEN || '';
if (!TOKEN) throw new Error('缺少 THEME_TEST_TOKEN');

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra ? ` <- ${extra}` : ''}`);
  }
};

async function api(route, options = {}) {
  const res = await fetch(API + route, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${route} ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function openThemeDialog(page) {
  await page.locator('.top-icon-button[title="主题"]').click();
  await page.locator('.theme-dialog-shell').waitFor({ state: 'visible' });
  await page.locator('.theme-dialog').waitFor({ state: 'visible' });
}

const whitePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const me = await api('/auth/me');
const originalTheme = me.user.theme;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

try {
  await page.goto(WEB);
  await page.evaluate(({ token, user }) => {
    localStorage.setItem('ec_token', token);
    localStorage.setItem('ec_user', JSON.stringify(user));
  }, { token: TOKEN, user: me.user });
  await page.goto(`${WEB}/`);
  await page.locator('.app-shell').waitFor({ state: 'visible' });
  await openThemeDialog(page);

  const shellBox = await page.locator('.theme-dialog-shell').boundingBox();
  ok('桌面弹窗完整位于视口内', !!shellBox && shellBox.x >= 0 && shellBox.y >= 0
    && shellBox.x + shellBox.width <= 1441 && shellBox.y + shellBox.height <= 901, JSON.stringify(shellBox));
  ok('弹窗包含实时预览与四组配置',
    await page.locator('.preview-frame').isVisible()
    && await page.locator('.theme-section').count() === 4);

  // 实时预览：未保存前切到深色/紧凑/圆润/减弱动效
  await page.locator('.appearance-option', { hasText: '深色' }).click();
  await page.locator('.mini-segmented button', { hasText: '紧凑' }).click();
  await page.locator('.radius-seg button', { hasText: '圆润' }).click();
  await page.locator('.preference-row', { hasText: '界面动效' }).locator('button', { hasText: '减弱' }).click();
  const live = await page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    appearance: document.documentElement.dataset.appearance,
    density: document.documentElement.dataset.density,
    radius: document.documentElement.dataset.radius,
    motion: document.documentElement.dataset.motion,
    previewDark: document.querySelector('.preview-frame')?.classList.contains('is-dark'),
    dirty: document.querySelector('.preview-meta b')?.textContent,
  }));
  ok('编辑中实时预览明暗/密度/圆角/动效',
    live.theme === 'dark' && live.appearance === 'dark' && live.density === 'compact'
    && live.radius === 'soft' && live.motion === 'reduced' && live.previewDark
    && live.dirty?.includes('未保存'), JSON.stringify(live));

  // 自定义强调色也应在预览与全局变量生效
  await page.locator('.accent-option').first().waitFor();
  await page.locator('.accent-option', { hasText: '森林绿' }).click();
  const greenVar = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim());
  ok('强调色即时应用', greenVar && greenVar !== '#2563eb', greenVar);

  // 新壁纸保存前只做本地预览，保存时随主题一并上传
  await page.locator('.theme-dialog input[type="file"]').setInputFiles({
    name: 'theme-probe.png',
    mimeType: 'image/png',
    buffer: whitePng,
  });
  await page.locator('.wall-current').waitFor({ state: 'visible' });
  await page.locator('.slider-row', { hasText: '不透明度' }).locator('.el-slider__button').focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('.slider-row', { hasText: '模糊' }).locator('.el-slider__runway').click({ position: { x: 18, y: 5 } });
  await page.locator('.slider-row', { hasText: '柔化遮罩' }).locator('.el-slider__runway').click({ position: { x: 26, y: 5 } });
  await page.locator('.theme-controls').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(250);
  await page.locator('.theme-dialog-shell').screenshot({ path: path.join(ROOT, 'frontend', 'screenshots', 'theme-personalization-desktop.png') });
  await page.locator('.footer-actions .el-button--primary').click();
  await page.locator('.theme-dialog-shell').waitFor({ state: 'hidden' });

  await page.reload();
  await page.locator('.app-shell').waitFor({ state: 'visible' });
  const persisted = await page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    appearance: document.documentElement.dataset.appearance,
    density: document.documentElement.dataset.density,
    radius: document.documentElement.dataset.radius,
    motion: document.documentElement.dataset.motion,
    hasWallpaper: document.documentElement.classList.contains('has-wallpaper'),
    wpImage: document.getElementById('theme-wallpaper')?.style.getPropertyValue('--wp-image') || '',
    wpComputedImage: getComputedStyle(document.getElementById('theme-wallpaper'), '::before').backgroundImage,
    wpComputedOpacity: getComputedStyle(document.getElementById('theme-wallpaper'), '::before').opacity,
    appBg: getComputedStyle(document.querySelector('.app-shell')).backgroundColor,
    primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
  }));
  ok('保存后刷新仍保持深色/紧凑/圆润/减弱/壁纸',
    persisted.theme === 'dark' && persisted.appearance === 'dark' && persisted.density === 'compact'
    && persisted.radius === 'soft' && persisted.motion === 'reduced' && persisted.hasWallpaper
    && persisted.wpImage.includes('url(') && persisted.wpComputedImage.includes('url(')
    && Number(persisted.wpComputedOpacity) > 0 && persisted.appBg === 'rgba(0, 0, 0, 0)',
    JSON.stringify(persisted));
  await page.screenshot({ path: path.join(ROOT, 'frontend', 'screenshots', 'theme-wallpaper-page.png') });

  const savedMe = await api('/auth/me');
  const savedTheme = savedMe.user.theme;
  ok('账号主题接口同步保存全部偏好并落盘壁纸',
    savedTheme.appearance === 'dark' && savedTheme.preset === 'forest'
    && savedTheme.density === 'compact' && savedTheme.radius === 'soft' && savedTheme.motion === 'reduced'
    && !!savedTheme.wallpaper && savedTheme.wallpaper.endsWith('.png'), JSON.stringify(savedTheme));

  // 再次打开改浅色后取消，应回滚到已保存的深色
  await openThemeDialog(page);
  await page.locator('.appearance-option', { hasText: '浅色' }).click();
  const previewedLight = await page.waitForFunction(
    () => document.documentElement.dataset.appearance === 'light'
      && document.documentElement.getAttribute('data-theme') === 'forest',
    null,
    { timeout: 2000 },
  ).then(() => true).catch(() => false);
  ok('再次打开可继续实时预览', previewedLight);
  await page.locator('.footer-actions .el-button', { hasText: '取消' }).click();
  await page.locator('.theme-dialog-shell').waitFor({ state: 'hidden' });
  ok('取消会放弃预览并恢复已保存主题',
    await page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark'));

  // 移动端 390 / 320 弹窗不横溢
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await openThemeDialog(page);
    const fit = await page.evaluate(() => {
      const dialog = document.querySelector('.theme-dialog-shell');
      const rect = dialog?.getBoundingClientRect();
      return {
        vw: window.innerWidth,
        left: rect?.left || 0,
        right: rect?.right || 0,
        bodyOverflow: document.documentElement.scrollWidth - window.innerWidth,
        controlsOverflow: (document.querySelector('.theme-controls')?.scrollWidth || 0)
          - (document.querySelector('.theme-controls')?.clientWidth || 0),
      };
    });
    ok(`${width}px 弹窗无横向溢出`,
      fit.left >= 0 && fit.right <= fit.vw && fit.bodyOverflow <= 1 && fit.controlsOverflow <= 1,
      JSON.stringify(fit));
    if (width === 390) {
      await page.waitForTimeout(250);
      await page.locator('.theme-dialog-shell').screenshot({ path: path.join(ROOT, 'frontend', 'screenshots', 'theme-personalization-mobile.png') });
    }
    await page.locator('.theme-close').click();
    await page.locator('.theme-dialog-shell').waitFor({ state: 'hidden' });
  }

  ok('全程无页面异常与 console error', errors.length === 0, errors.join(' | '));
} finally {
  await api('/auth/theme', {
    method: 'PUT',
    body: originalTheme,
  }).catch(() => {});
  await browser.close();
}

console.log(`\n结果：${pass} 通过，${fail} 失败`);
if (fail) process.exitCode = 1;
