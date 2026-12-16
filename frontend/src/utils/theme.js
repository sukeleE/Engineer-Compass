// 个性化主题（H5）：外观模式 / 预设色板 / 自定义主色 / 壁纸 / 界面偏好。
// 登录后跟随账号（user.theme），未登录用 localStorage。
// 与后端 lib/themes.js 的预设 key、派生规则保持一致。
// 换肤机制：data-theme 负责基础表面色板，内联变量负责强调色全色阶；幽灵模式优先级最高。
import auth from '../auth.js';

const LOCAL_KEY = 'ec_theme_local';

export const THEME_PRESETS = {
  ocean:   { label: '海洋蓝', primary: '#2563eb' },
  forest:  { label: '森林绿', primary: '#059669' },
  teal:    { label: '青瓷青', primary: '#0d9488' },
  indigo:  { label: '靛青蓝', primary: '#4f46e5' },
  violet:  { label: '葡萄紫', primary: '#7c3aed' },
  sunset:  { label: '活力橙', primary: '#ea580c' },
  rose:    { label: '樱花粉', primary: '#e11d48' },
  crimson: { label: '酒红色', primary: '#b91c1c' },
  dark:    { label: '暗夜黑', primary: '#60a5fa', darkMode: true },
};

export const ACCENT_PRESETS = Object.fromEntries(
  Object.entries(THEME_PRESETS).filter(([, meta]) => !meta.darkMode),
);

export const DEFAULT_THEME = {
  preset: 'ocean',
  primary: '#2563eb',
  appearance: 'light',
  wallpaper: '',
  opacity: 0.18,
  wallpaperFit: 'cover',
  wallpaperBlur: 0,
  wallpaperDim: 0,
  density: 'comfortable',
  radius: 'standard',
  motion: 'full',
};

const INLINE_VARS = [
  '--primary', '--primary-dark', '--primary-tint', '--primary-soft',
  '--el-color-primary', '--el-color-primary-light-3', '--el-color-primary-light-5',
  '--el-color-primary-light-7', '--el-color-primary-light-8', '--el-color-primary-light-9',
  '--el-color-primary-dark-2',
];
const APPEARANCES = new Set(['light', 'dark', 'system']);
const WALLPAPER_FITS = new Set(['cover', 'contain']);
const DENSITIES = new Set(['comfortable', 'compact']);
const RADII = new Set(['soft', 'standard', 'sharp']);
const MOTIONS = new Set(['full', 'reduced']);

const HEX_RE = /^#([0-9a-fA-F]{6})$/;
function hexToRgb(hex) {
  const m = HEX_RE.exec(String(hex || ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r, g, b) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}
function mix(hex, target, ratio) {
  const c = hexToRgb(hex);
  const t = hexToRgb(target);
  if (!c || !t) return hex;
  return rgbToHex(c.r + (t.r - c.r) * ratio, c.g + (t.g - c.g) * ratio, c.b + (t.b - c.b) * ratio);
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(min, Math.min(max, n)).toFixed(2));
}

function pickEnum(value, allowed, fallback) {
  return allowed.has(value) ? value : fallback;
}

export function normalizeTheme(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const legacyDark = o.preset === 'dark';
  const preset = legacyDark ? 'ocean' : (THEME_PRESETS[o.preset] || o.preset === 'custom' ? o.preset : 'ocean');
  let primary = DEFAULT_THEME.primary;
  if (HEX_RE.test(String(o.primary || ''))) primary = String(o.primary).toLowerCase();
  else if (legacyDark) primary = '#60a5fa';
  else if (preset === 'custom') primary = DEFAULT_THEME.primary;
  else primary = THEME_PRESETS[preset]?.primary || DEFAULT_THEME.primary;
  if (preset !== 'custom' && !legacyDark) primary = THEME_PRESETS[preset]?.primary || primary;
  return {
    preset,
    primary,
    appearance: pickEnum(o.appearance, APPEARANCES, legacyDark ? 'dark' : 'light'),
    wallpaper: typeof o.wallpaper === 'string' ? o.wallpaper : '',
    opacity: clampNumber(o.opacity, 0.05, 0.6, DEFAULT_THEME.opacity),
    wallpaperFit: pickEnum(o.wallpaperFit, WALLPAPER_FITS, DEFAULT_THEME.wallpaperFit),
    wallpaperBlur: clampNumber(o.wallpaperBlur, 0, 16, DEFAULT_THEME.wallpaperBlur),
    wallpaperDim: clampNumber(o.wallpaperDim, 0, 0.55, DEFAULT_THEME.wallpaperDim),
    density: pickEnum(o.density, DENSITIES, DEFAULT_THEME.density),
    radius: pickEnum(o.radius, RADII, DEFAULT_THEME.radius),
    motion: pickEnum(o.motion, MOTIONS, DEFAULT_THEME.motion),
  };
}

export function derivePalette(primary, darkMode = false) {
  const source = HEX_RE.test(primary) ? primary : DEFAULT_THEME.primary;
  const base = darkMode ? mix(source, '#ffffff', 0.18) : source;
  if (darkMode) {
    return {
      primary: base,
      primaryDark: mix(base, '#000000', 0.26),
      primaryTint: mix(base, '#0b1020', 0.84),
      primarySoft: mix(base, '#0b1020', 0.55),
      elLight3: mix(base, '#ffffff', 0.22),
      elLight5: mix(base, '#ffffff', 0.44),
      elLight7: mix(base, '#ffffff', 0.66),
      elLight8: mix(base, '#ffffff', 0.82),
      elLight9: mix(base, '#0b1020', 0.86),
      elDark2: mix(base, '#000000', 0.18),
    };
  }
  return {
    primary: base,
    primaryDark: mix(base, '#000000', 0.18),
    primaryTint: mix(base, '#ffffff', 0.92),
    primarySoft: mix(base, '#ffffff', 0.58),
    elLight3: mix(base, '#ffffff', 0.35),
    elLight5: mix(base, '#ffffff', 0.55),
    elLight7: mix(base, '#ffffff', 0.72),
    elLight8: mix(base, '#ffffff', 0.82),
    elLight9: mix(base, '#ffffff', 0.92),
    elDark2: mix(base, '#000000', 0.18),
  };
}

export function loadLocalTheme() {
  try { return normalizeTheme(JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}')); }
  catch (e) { return { ...DEFAULT_THEME }; }
}
function saveLocalTheme(theme) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(theme)); } catch (e) { /* 隐私模式忽略 */ }
}

// 当前生效主题：已登录用账号主题，否则本地
export function currentTheme() {
  if (auth.user && auth.user.theme) return normalizeTheme(auth.user.theme);
  return loadLocalTheme();
}

export function resolveWallpaperUrl(storeName) {
  if (!storeName) return '';
  // 游客本地壁纸（压缩后 data URL）/ 外链直接可用；服务端文件名走带 token 的鉴权直连
  if (/^(data:|https?:)/i.test(storeName)) return storeName;
  const token = auth.token ? `?token=${encodeURIComponent(auth.token)}` : '';
  return `/api/auth/wallpaper/${encodeURIComponent(storeName)}${token}`;
}

export function resolveAppearance(theme) {
  const t = normalizeTheme(theme);
  if (t.appearance !== 'system') return t.appearance;
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let wpEl = null;
function ensureWallpaperEl() {
  if (wpEl && document.body.contains(wpEl)) return wpEl;
  wpEl = document.getElementById('theme-wallpaper');
  if (!wpEl) {
    wpEl = document.createElement('div');
    wpEl.id = 'theme-wallpaper';
    document.body.prepend(wpEl);
  }
  return wpEl;
}

// 应用主题到 documentElement：data-theme 负责基础表面，内联变量负责强调色；幽灵模式激活时让位。
export function applyTheme(theme) {
  const t = normalizeTheme(theme);
  const root = document.documentElement;
  const ghostOn = !!(auth.user && auth.user.is_ghost);
  const appearance = resolveAppearance(t);
  const darkMode = appearance === 'dark';

  root.dataset.appearance = appearance;
  root.dataset.density = t.density;
  root.dataset.radius = t.radius;
  root.dataset.motion = t.motion;
  root.style.colorScheme = ghostOn || darkMode ? 'dark' : 'light';

  // data-theme：暗色优先；浅色下命名预设驱动基础变量，custom/ocean 使用 :root。
  if (darkMode) root.setAttribute('data-theme', 'dark');
  else if (t.preset && t.preset !== 'custom' && t.preset !== 'ocean') root.setAttribute('data-theme', t.preset);
  else root.removeAttribute('data-theme');

  // 非幽灵态统一注入强调色（含 Element Plus 色阶），确保任意明暗模式/自定义色都一致生效。
  if (!ghostOn) {
    const palette = derivePalette(t.primary, darkMode);
    root.style.setProperty('--primary', palette.primary);
    root.style.setProperty('--primary-dark', palette.primaryDark);
    root.style.setProperty('--primary-tint', palette.primaryTint);
    root.style.setProperty('--primary-soft', palette.primarySoft);
    root.style.setProperty('--el-color-primary', palette.primary);
    root.style.setProperty('--el-color-primary-light-3', palette.elLight3);
    root.style.setProperty('--el-color-primary-light-5', palette.elLight5);
    root.style.setProperty('--el-color-primary-light-7', palette.elLight7);
    root.style.setProperty('--el-color-primary-light-8', palette.elLight8);
    root.style.setProperty('--el-color-primary-light-9', palette.elLight9);
    root.style.setProperty('--el-color-primary-dark-2', palette.elDark2);
  } else {
    INLINE_VARS.forEach((v) => root.style.removeProperty(v));
  }

  // 壁纸层（伪元素分别承载图片与遮罩，便于独立控制透明度/模糊/压暗）。
  const el = ensureWallpaperEl();
  const url = resolveWallpaperUrl(t.wallpaper);
  if (url) {
    el.style.setProperty('--wp-image', `url("${url}")`);
    el.style.setProperty('--wp-opacity', String(t.opacity));
    el.style.setProperty('--wp-fit', t.wallpaperFit === 'contain' ? 'contain' : 'cover');
    el.style.setProperty('--wp-blur', `${t.wallpaperBlur}px`);
    el.style.setProperty('--wp-dim', String(t.wallpaperDim));
    el.style.setProperty('--wp-dim-color', darkMode ? '#020617' : '#0f172a');
    el.style.opacity = '';
    el.classList.add('on');
    root.classList.add('has-wallpaper');
  } else {
    el.style.setProperty('--wp-image', 'none');
    el.style.setProperty('--wp-opacity', String(t.opacity));
    el.style.setProperty('--wp-dim', '0');
    el.classList.remove('on');
    root.classList.remove('has-wallpaper');
  }
}

// 保存并应用（游客本地态；登录态的服务端持久化由调用方通过 api 完成）
export function applyAndStore(theme) {
  saveLocalTheme(theme);
  applyTheme(theme);
}

// 登录/刷新账号/幽灵态切换后调用：以服务端主题为准
export function syncThemeFromUser() {
  applyTheme(currentTheme());
}

// 跟随系统模式：系统明暗变化时实时重算；模块只绑定一次监听器。
if (typeof window !== 'undefined' && window.matchMedia) {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemAppearanceChange = () => {
    if (currentTheme().appearance === 'system') applyTheme(currentTheme());
  };
  if (media.addEventListener) media.addEventListener('change', onSystemAppearanceChange);
  else if (media.addListener) media.addListener(onSystemAppearanceChange);
}
