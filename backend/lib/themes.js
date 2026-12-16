// 个性化主题：预设色板 + 外观/壁纸/界面偏好（后端校验用；H5 有等价前端副本）
// 主题对象 user.theme（JSON 字符串）：
//   { preset, primary, appearance, wallpaper, opacity, wallpaperFit, wallpaperBlur,
//     wallpaperDim, density, radius, motion }
// 兼容旧数据：{ preset: 'dark' } 会迁移为 ocean 配色 + appearance: 'dark'。

// 预设主题：primary 主强调色；dark/tint 由派生函数统一生成，特殊主题 dark 走整套深色变量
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

const HEX_RE = /^#([0-9a-fA-F]{6})$/;
const APPEARANCES = new Set(['light', 'dark', 'system']);
const WALLPAPER_FITS = new Set(['cover', 'contain']);
const DENSITIES = new Set(['comfortable', 'compact']);
const RADII = new Set(['soft', 'standard', 'sharp']);
const MOTIONS = new Set(['full', 'reduced']);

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
// 与黑/白混合：ratio=0 原色，ratio=1 全目标色
function mix(hex, target, ratio) {
  const c = hexToRgb(hex);
  const t = hexToRgb(target);
  if (!c || !t) return hex;
  return rgbToHex(c.r + (t.r - c.r) * ratio, c.g + (t.g - c.g) * ratio, c.b + (t.b - c.b) * ratio);
}

export function isValidHex(hex) {
  return HEX_RE.test(String(hex || ''));
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(min, Math.min(max, n)).toFixed(2));
}

function pickEnum(value, allowed, fallback) {
  return allowed.has(value) ? value : fallback;
}

// 由主色派生整套强调色：dark 深端（hover/渐变）、tint 浅底（高亮块）、soft 禁用态
export function derivePalette(primary) {
  const base = isValidHex(primary) ? primary : DEFAULT_THEME.primary;
  return {
    primary: base,
    primaryDark: mix(base, '#000000', 0.18),
    primaryTint: mix(base, '#ffffff', 0.92),
    primarySoft: mix(base, '#ffffff', 0.58),
  };
}

// 解析并校验 user.theme 存储串，非法值回退默认（绝不让坏配置阻塞登录）
export function parseTheme(raw) {
  if (!raw || typeof raw !== 'string') return { ...DEFAULT_THEME };
  try {
    const o = JSON.parse(raw);
    const legacyDark = o.preset === 'dark';
    // custom 是合法预设值，不在 THEME_PRESETS 表内，需单独放行；旧 dark 预设迁移到外观模式。
    const preset = legacyDark ? 'ocean' : (THEME_PRESETS[o.preset] || o.preset === 'custom' ? o.preset : 'ocean');
    let primary = DEFAULT_THEME.primary;
    if (isValidHex(o.primary)) primary = String(o.primary).toLowerCase();
    else if (legacyDark) primary = '#60a5fa';
    else if (preset === 'custom') primary = DEFAULT_THEME.primary;
    else primary = THEME_PRESETS[preset].primary;
    // 命名预设的颜色由服务端统一，避免旧客户端提交不一致的组合。
    if (preset !== 'custom' && !legacyDark) primary = THEME_PRESETS[preset].primary;
    const appearance = pickEnum(o.appearance, APPEARANCES, legacyDark ? 'dark' : 'light');
    const wallpaper = typeof o.wallpaper === 'string' ? o.wallpaper.slice(0, 120) : '';
    return {
      preset,
      primary,
      appearance,
      wallpaper,
      opacity: clampNumber(o.opacity, 0.05, 0.6, DEFAULT_THEME.opacity),
      wallpaperFit: pickEnum(o.wallpaperFit, WALLPAPER_FITS, DEFAULT_THEME.wallpaperFit),
      wallpaperBlur: clampNumber(o.wallpaperBlur, 0, 16, DEFAULT_THEME.wallpaperBlur),
      wallpaperDim: clampNumber(o.wallpaperDim, 0, 0.55, DEFAULT_THEME.wallpaperDim),
      density: pickEnum(o.density, DENSITIES, DEFAULT_THEME.density),
      radius: pickEnum(o.radius, RADII, DEFAULT_THEME.radius),
      motion: pickEnum(o.motion, MOTIONS, DEFAULT_THEME.motion),
    };
  } catch (e) {
    return { ...DEFAULT_THEME };
  }
}

// 归一化前端提交的主题（PUT /theme 入参）；抛错带中文提示
export function normalizeThemeInput(body) {
  const o = body || {};
  const legacyDark = o.preset === 'dark';
  const preset = legacyDark ? 'ocean' : (THEME_PRESETS[o.preset] ? o.preset : 'custom');
  const appearance = pickEnum(o.appearance, APPEARANCES, legacyDark ? 'dark' : 'light');
  let primary = DEFAULT_THEME.primary;
  if (preset === 'custom') {
    if (!isValidHex(o.primary)) throw new Error('自定义主色格式不正确（需 #RRGGBB）');
    primary = String(o.primary).toLowerCase();
  } else if (legacyDark && isValidHex(o.primary)) {
    primary = String(o.primary).toLowerCase();
  } else {
    primary = THEME_PRESETS[preset].primary;
  }
  const wallpaper = typeof o.wallpaper === 'string' ? o.wallpaper.slice(0, 120) : '';
  return {
    preset,
    primary,
    appearance,
    wallpaper,
    opacity: clampNumber(o.opacity, 0.05, 0.6, DEFAULT_THEME.opacity),
    wallpaperFit: pickEnum(o.wallpaperFit, WALLPAPER_FITS, DEFAULT_THEME.wallpaperFit),
    wallpaperBlur: clampNumber(o.wallpaperBlur, 0, 16, DEFAULT_THEME.wallpaperBlur),
    wallpaperDim: clampNumber(o.wallpaperDim, 0, 0.55, DEFAULT_THEME.wallpaperDim),
    density: pickEnum(o.density, DENSITIES, DEFAULT_THEME.density),
    radius: pickEnum(o.radius, RADII, DEFAULT_THEME.radius),
    motion: pickEnum(o.motion, MOTIONS, DEFAULT_THEME.motion),
  };
}
