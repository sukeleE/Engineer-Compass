<!-- 个性化外观：明暗模式、强调色、壁纸与界面偏好；编辑时实时预览，保存后才持久化。 -->
<template>
  <el-dialog
    :model-value="modelValue"
    class="theme-dialog-shell"
    width="840px"
    align-center
    append-to-body
    destroy-on-close
    :show-close="false"
    @update:model-value="handleVisibility"
  >
    <template #header>
      <div class="theme-dialog-head">
        <span class="theme-head-icon"><Palette :size="18" /></span>
        <div class="theme-head-copy">
          <strong>个性化外观</strong>
          <small>{{ loggedIn ? '保存后自动同步到当前账号' : '实时预览，保存后在本机生效' }}</small>
        </div>
        <button type="button" class="theme-close" aria-label="关闭" @click="cancelPreview">
          <X :size="18" />
        </button>
      </div>
    </template>

    <div class="theme-dialog" :style="previewVars">
      <aside class="theme-preview-pane">
        <div class="preview-frame" :class="{ 'is-dark': isDark, 'is-compact': draft.density === 'compact' }">
          <div
            class="preview-wallpaper"
            :class="{ on: !!draft.wallpaper, contain: draft.wallpaperFit === 'contain' }"
            :style="previewWallpaperStyle"
          ></div>
          <div class="preview-scrim" :style="previewScrimStyle"></div>
          <div class="preview-layout">
            <aside class="preview-side">
              <div class="preview-brand"><i></i><span></span></div>
              <div class="preview-nav" :class="{ active: true }"><i></i><span></span></div>
              <div class="preview-nav"><i></i><span></span></div>
              <div class="preview-nav"><i></i><span></span></div>
              <div class="preview-nav"><i></i><span></span></div>
              <div class="preview-side-foot"><i></i></div>
            </aside>
            <section class="preview-main">
              <header class="preview-top">
                <span class="preview-page-title"></span>
                <div><i></i><i class="preview-avatar"></i></div>
              </header>
              <div class="preview-body">
                <span class="preview-eyebrow"></span>
                <strong class="preview-heading">项目协作计划</strong>
                <div class="preview-progress"><i></i></div>
                <div class="preview-tiles">
                  <div class="preview-tile"><span></span><strong></strong><small></small></div>
                  <div class="preview-tile"><span></span><strong></strong><small></small></div>
                </div>
                <div class="preview-list">
                  <div class="preview-list-row"><i></i><span></span><b></b></div>
                  <div class="preview-list-row"><i></i><span></span><b></b></div>
                </div>
                <div class="preview-action-row">
                  <span class="preview-primary-action"><Check :size="10" /> 主要操作</span>
                  <span class="preview-ghost-action"></span>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div class="preview-meta">
          <span><Monitor :size="15" />实时预览</span>
          <b :class="{ dirty }">{{ dirty ? '有未保存更改' : '当前已生效' }}</b>
        </div>
        <div class="preview-summary">
          <span>{{ appearanceLabel }}</span>
          <i></i>
          <span>{{ accentLabel }}</span>
          <i></i>
          <span>{{ draft.density === 'compact' ? '紧凑' : '舒适' }}</span>
        </div>
        <div class="preview-note">
          <Sparkles :size="14" />
          <span>关闭弹窗会放弃未保存的预览改动，壁纸也会在保存时才上传。</span>
        </div>
      </aside>

      <section class="theme-controls">
        <div class="theme-section">
          <div class="theme-section-head">
            <div>
              <h3>外观模式</h3>
              <p>选择界面明暗，或跟随系统自动切换</p>
            </div>
          </div>
          <div class="appearance-options" role="radiogroup" aria-label="外观模式">
            <button
              v-for="option in APPEARANCE_OPTIONS"
              :key="option.value"
              type="button"
              class="appearance-option"
              :class="{ on: draft.appearance === option.value }"
              role="radio"
              :aria-checked="draft.appearance === option.value"
              @click="draft.appearance = option.value"
            >
              <component :is="option.icon" :size="16" />
              <span>{{ option.label }}</span>
              <Check v-if="draft.appearance === option.value" :size="13" class="option-check" />
            </button>
          </div>
        </div>

        <div class="theme-section">
          <div class="theme-section-head">
            <div>
              <h3>强调色</h3>
              <p>用于主按钮、进度、选中态与重点信息</p>
            </div>
          </div>
          <div class="accent-grid">
            <button
              v-for="(meta, key) in presets"
              :key="key"
              type="button"
              class="accent-option"
              :class="{ on: draft.preset === key }"
              :style="accentStyle(meta.primary)"
              :aria-label="meta.label"
              :aria-pressed="draft.preset === key"
              @click="pickPreset(key)"
            >
              <span class="accent-chip">
                <i class="accent-line"></i>
                <i class="accent-dot"></i>
                <span v-if="draft.preset === key" class="accent-check"><Check :size="11" /></span>
              </span>
              <span class="accent-name">{{ meta.label }}</span>
            </button>
          </div>

          <div class="custom-accent" :class="{ on: draft.preset === 'custom' }">
            <span class="custom-picker">
              <el-color-picker
                v-model="customColor"
                size="small"
                color-format="hex"
                :predefine="predefineColors"
                @change="onCustomColor"
              />
            </span>
            <div class="custom-copy">
              <strong>自定义主色</strong>
              <small>{{ draft.preset === 'custom' ? draft.primary.toUpperCase() : '输入或选择任意品牌色、学院色' }}</small>
            </div>
            <button
              type="button"
              class="custom-apply"
              :class="{ on: draft.preset === 'custom' }"
              @click="applyCustomColor"
            >
              {{ draft.preset === 'custom' ? '已启用' : '使用此色' }}
            </button>
          </div>
        </div>

        <div class="theme-section">
          <div class="theme-section-head">
            <div>
              <h3>壁纸背景</h3>
              <p>增加个人氛围，卡片内容始终保持清晰</p>
            </div>
            <button
              v-if="draft.wallpaper"
              type="button"
              class="section-text-action"
              :disabled="uploading"
              @click="removeWallpaper"
            >
              <Trash2 :size="14" />移除
            </button>
          </div>

          <button v-if="!draft.wallpaper" type="button" class="wall-upload" :disabled="uploading" @click="pickWallpaper">
            <span class="wall-upload-icon"><ImagePlus :size="19" /></span>
            <span class="wall-upload-copy">
              <strong>{{ uploading ? '正在处理图片…' : '上传壁纸' }}</strong>
              <small>支持 JPG、PNG、WebP，自动压缩到 1600px 内</small>
            </span>
            <span class="wall-upload-action">选择图片</span>
          </button>

          <template v-else>
            <div class="wall-current">
              <div class="wall-thumb" :style="thumbStyle"></div>
              <div class="wall-current-copy">
                <strong>{{ pendingWallpaper ? '新壁纸预览' : '已添加壁纸' }}</strong>
                <span>可调整显示方式、透明度与柔化效果</span>
                <div class="wall-current-actions">
                  <button type="button" :disabled="uploading" @click="pickWallpaper">
                    <ImagePlus :size="14" />{{ uploading ? '处理中…' : '更换' }}
                  </button>
                  <button type="button" :disabled="uploading" @click="removeWallpaper">
                    <Trash2 :size="14" />移除
                  </button>
                </div>
              </div>
            </div>

            <div class="wall-controls">
              <div class="wall-fit-row">
                <span>显示方式</span>
                <div class="mini-segmented" role="radiogroup" aria-label="壁纸显示方式">
                  <button
                    type="button"
                    :class="{ on: draft.wallpaperFit === 'cover' }"
                    @click="draft.wallpaperFit = 'cover'"
                  >铺满</button>
                  <button
                    type="button"
                    :class="{ on: draft.wallpaperFit === 'contain' }"
                    @click="draft.wallpaperFit = 'contain'"
                  >完整</button>
                </div>
              </div>
              <div class="slider-row">
                <label for="theme-wallpaper-opacity">不透明度</label>
                <el-slider
                  id="theme-wallpaper-opacity"
                  v-model="draft.opacity"
                  :min="0.05"
                  :max="0.6"
                  :step="0.01"
                  :show-tooltip="false"
                />
                <span>{{ Math.round(draft.opacity * 100) }}%</span>
              </div>
              <div class="slider-row">
                <label for="theme-wallpaper-blur">模糊</label>
                <el-slider
                  id="theme-wallpaper-blur"
                  v-model="draft.wallpaperBlur"
                  :min="0"
                  :max="16"
                  :step="1"
                  :show-tooltip="false"
                />
                <span>{{ draft.wallpaperBlur }}px</span>
              </div>
              <div class="slider-row">
                <label for="theme-wallpaper-dim">柔化遮罩</label>
                <el-slider
                  id="theme-wallpaper-dim"
                  v-model="draft.wallpaperDim"
                  :min="0"
                  :max="0.55"
                  :step="0.01"
                  :show-tooltip="false"
                />
                <span>{{ Math.round(draft.wallpaperDim * 100) }}%</span>
              </div>
            </div>
          </template>
          <input
            ref="fileInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="hide-file"
            @change="onFile"
          />
        </div>

        <div class="theme-section last">
          <div class="theme-section-head">
            <div>
              <h3>界面偏好</h3>
              <p>按使用习惯调整信息密度、轮廓与动态效果</p>
            </div>
          </div>
          <div class="preference-list">
            <div class="preference-row">
              <div class="preference-copy">
                <strong>界面密度</strong>
                <small>紧凑模式可在一屏展示更多内容</small>
              </div>
              <div class="mini-segmented wide" role="radiogroup" aria-label="界面密度">
                <button
                  v-for="option in DENSITY_OPTIONS"
                  :key="option.value"
                  type="button"
                  :class="{ on: draft.density === option.value }"
                  @click="draft.density = option.value"
                >{{ option.label }}</button>
              </div>
            </div>

            <div class="preference-row">
              <div class="preference-copy">
                <strong>控件圆角</strong>
                <small>影响按钮、卡片、面板与弹窗轮廓</small>
              </div>
              <div class="mini-segmented radius-seg" role="radiogroup" aria-label="控件圆角">
                <button
                  v-for="option in RADIUS_OPTIONS"
                  :key="option.value"
                  type="button"
                  :class="{ on: draft.radius === option.value }"
                  @click="draft.radius = option.value"
                >
                  <i :class="`radius-demo ${option.value}`"></i>
                  <span>{{ option.label }}</span>
                </button>
              </div>
            </div>

            <div class="preference-row">
              <div class="preference-copy">
                <strong>界面动效</strong>
                <small>减弱动效会关闭过渡、悬浮位移与动画</small>
              </div>
              <div class="mini-segmented wide" role="radiogroup" aria-label="界面动效">
                <button
                  v-for="option in MOTION_OPTIONS"
                  :key="option.value"
                  type="button"
                  :class="{ on: draft.motion === option.value }"
                  @click="draft.motion = option.value"
                >{{ option.label }}</button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="!loggedIn" class="guest-notice">
          <CircleCheck :size="15" />
          <span>游客模式仅保存在本浏览器；登录后可迁移到账号并跨设备同步。</span>
        </div>
      </section>
    </div>

    <template #footer>
      <div class="theme-dialog-footer">
        <button type="button" class="footer-reset" @click="resetTheme">
          <RotateCcw :size="15" />恢复默认
        </button>
        <div class="footer-actions">
          <el-button @click="cancelPreview">取消</el-button>
          <el-button type="primary" :loading="saving" :disabled="!dirty || uploading" @click="save">
            保存设置
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import {
  Check,
  CircleCheck,
  ImagePlus,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  X,
} from '@lucide/vue';
import { api } from '../api.js';
import auth, { patchUser } from '../auth.js';
import {
  ACCENT_PRESETS,
  DEFAULT_THEME,
  applyAndStore,
  applyTheme,
  currentTheme,
  derivePalette,
  normalizeTheme,
  resolveAppearance,
  resolveWallpaperUrl,
} from '../utils/theme.js';

const props = defineProps({ modelValue: { type: Boolean, default: false } });
const emit = defineEmits(['update:modelValue', 'saved']);

const APPEARANCE_OPTIONS = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'system', label: '跟随系统', icon: Monitor },
];
const DENSITY_OPTIONS = [
  { value: 'comfortable', label: '舒适' },
  { value: 'compact', label: '紧凑' },
];
const RADIUS_OPTIONS = [
  { value: 'sharp', label: '硬朗' },
  { value: 'standard', label: '标准' },
  { value: 'soft', label: '圆润' },
];
const MOTION_OPTIONS = [
  { value: 'full', label: '标准' },
  { value: 'reduced', label: '减弱' },
];
const PREDEFINE_COLORS = [
  '#2563eb', '#0d9488', '#059669', '#4f46e5',
  '#7c3aed', '#e11d48', '#ea580c', '#b45309',
];

const presets = ACCENT_PRESETS;
const predefineColors = PREDEFINE_COLORS;
const loggedIn = computed(() => !!auth.token);
const draft = ref(normalizeTheme(DEFAULT_THEME));
const customColor = ref(DEFAULT_THEME.primary);
const savedSnapshot = ref('');
const saving = ref(false);
const uploading = ref(false);
const fileInput = ref(null);
const pendingWallpaper = ref(null);

function snapshot(theme) {
  return JSON.stringify(normalizeTheme(theme));
}

const dirty = computed(() => snapshot(draft.value) !== savedSnapshot.value);
const isDark = computed(() => resolveAppearance(draft.value) === 'dark');
const appearanceLabel = computed(() => (
  APPEARANCE_OPTIONS.find((item) => item.value === draft.value.appearance)?.label || '浅色'
));
const accentLabel = computed(() => (
  draft.value.preset === 'custom'
    ? '自定义色'
    : presets[draft.value.preset]?.label || '海洋蓝'
));

const previewPalette = computed(() => derivePalette(draft.value.primary, isDark.value));
const previewVars = computed(() => {
  const p = previewPalette.value;
  const compact = draft.value.density === 'compact';
  const frameRadius = { sharp: '7px', standard: '11px', soft: '15px' }[draft.value.radius] || '11px';
  const controlRadius = { sharp: '4px', standard: '7px', soft: '9px' }[draft.value.radius] || '7px';
  return {
    '--pv-bg': isDark.value ? '#0b1020' : '#eef2f7',
    '--pv-surface': isDark.value ? '#141c2d' : '#ffffff',
    '--pv-surface-soft': isDark.value ? '#1b2539' : '#f2f5f9',
    '--pv-border': isDark.value ? '#2a3650' : '#dde4ee',
    '--pv-text': isDark.value ? '#e8edf6' : '#1d2939',
    '--pv-muted': isDark.value ? '#8f9cb5' : '#8995a8',
    '--pv-primary': p.primary,
    '--pv-primary-soft': p.primaryTint,
    '--pv-action': isDark.value ? p.primary : '#172033',
    '--pv-action-hover': isDark.value ? p.primaryDark : '#26344e',
    '--pv-radius': frameRadius,
    '--pv-control-radius': controlRadius,
    '--pv-pad': compact ? '9px' : '12px',
    '--pv-gap': compact ? '6px' : '8px',
    '--pv-side-width': compact ? '56px' : '66px',
  };
});

const wallpaperUrl = computed(() => resolveWallpaperUrl(draft.value.wallpaper));
const previewWallpaperStyle = computed(() => {
  if (!wallpaperUrl.value) return {};
  return {
    backgroundImage: `url("${wallpaperUrl.value}")`,
    backgroundSize: draft.value.wallpaperFit === 'contain' ? 'contain' : 'cover',
    opacity: draft.value.opacity,
    filter: `blur(${draft.value.wallpaperBlur}px)`,
  };
});
const previewScrimStyle = computed(() => ({
  opacity: draft.value.wallpaper ? draft.value.wallpaperDim : 0,
}));
const thumbStyle = computed(() => (
  wallpaperUrl.value ? { backgroundImage: `url("${wallpaperUrl.value}")` } : {}
));

function initDraft() {
  const loaded = normalizeTheme(currentTheme());
  draft.value = { ...loaded };
  customColor.value = loaded.primary;
  savedSnapshot.value = snapshot(loaded);
  pendingWallpaper.value = null;
}

watch(() => props.modelValue, (visible) => {
  if (visible) initDraft();
});
watch(draft, (value) => {
  if (props.modelValue) applyTheme(value);
}, { deep: true });
onBeforeUnmount(() => {
  if (props.modelValue) applyTheme(currentTheme());
});

function accentStyle(primary) {
  const palette = derivePalette(primary, isDark.value);
  return {
    '--swatch': palette.primary,
    '--swatch-soft': palette.primaryTint,
  };
}

function pickPreset(key) {
  const meta = presets[key];
  if (!meta) return;
  draft.value.preset = key;
  draft.value.primary = meta.primary;
  customColor.value = meta.primary;
}

function onCustomColor(hex) {
  if (!hex) return;
  draft.value.preset = 'custom';
  draft.value.primary = String(hex).toLowerCase();
}

function applyCustomColor() {
  if (draft.value.preset === 'custom') return;
  draft.value.preset = 'custom';
  draft.value.primary = String(customColor.value || DEFAULT_THEME.primary).toLowerCase();
}

function pickWallpaper() {
  if (!uploading.value) fileInput.value?.click();
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('图片读取失败'));
    fr.readAsDataURL(blob);
  });
}

// 画布压缩：最长边 ≤1600，JPEG 循环降质直到 ≤5.5MB（后端硬限 6MB）。
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxEdge = 1600;
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        const isPng = file.type === 'image/png';
        if (!isPng) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = isPng ? 'image/png' : 'image/jpeg';
        let quality = 0.85;
        const tryEncode = () => {
          canvas.toBlob(async (blob) => {
            if (!blob) return reject(new Error('图片压缩失败'));
            if (blob.size > 5.5 * 1024 * 1024 && quality > 0.4 && mime === 'image/jpeg') {
              quality -= 0.12;
              return tryEncode();
            }
            if (blob.size > 6 * 1024 * 1024) {
              return reject(new Error('图片过大，请换一张或先裁剪'));
            }
            try {
              const dataUrl = await blobToDataUrl(blob);
              const ext = mime === 'image/png' ? 'png' : 'jpg';
              resolve({
                blob,
                mime,
                name: `wallpaper_${Date.now()}.${ext}`,
                dataUrl,
              });
            } catch (err) {
              reject(err);
            }
          }, mime, quality);
        };
        tryEncode();
      };
      img.onerror = () => reject(new Error('图片读取失败'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}

async function onFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    ElMessage.warning('仅支持 JPG、PNG、WebP 图片');
    return;
  }
  uploading.value = true;
  try {
    const compressed = await compressImage(file);
    if (!loggedIn.value && compressed.dataUrl.length > 1.8 * 1024 * 1024) {
      ElMessage.warning('图片仍偏大；游客本地模式请换一张更小的图片，登录后可存更大壁纸');
      return;
    }
    pendingWallpaper.value = {
      blob: compressed.blob,
      mime: compressed.mime,
      name: compressed.name,
    };
    draft.value.wallpaper = compressed.dataUrl;
  } catch (err) {
    ElMessage.error(err.message || '壁纸处理失败');
  } finally {
    uploading.value = false;
  }
}

function removeWallpaper() {
  pendingWallpaper.value = null;
  draft.value.wallpaper = '';
}

function resetTheme() {
  pendingWallpaper.value = null;
  draft.value = normalizeTheme(DEFAULT_THEME);
  customColor.value = DEFAULT_THEME.primary;
}

async function save() {
  if (!dirty.value || uploading.value) return;
  saving.value = true;
  try {
    const next = normalizeTheme(draft.value);
    if (loggedIn.value) {
      let wallpaper = next.wallpaper;
      if (pendingWallpaper.value && /^data:/i.test(wallpaper)) {
        const pending = pendingWallpaper.value;
        const upload = new File([pending.blob], pending.name, { type: pending.mime });
        const uploaded = await api.wallpaperUpload(upload);
        wallpaper = uploaded.wallpaper || uploaded.user?.theme?.wallpaper || '';
        patchUser(uploaded.user);
        await nextTick();
      }
      const result = await api.themeSave({ ...next, wallpaper });
      patchUser(result.user);
      pendingWallpaper.value = null;
      applyTheme(currentTheme());
    } else {
      applyAndStore(next);
      pendingWallpaper.value = null;
    }
    ElMessage.success('个性化设置已保存');
    emit('saved');
    emit('update:modelValue', false);
  } catch (err) {
    ElMessage.error(err.message || '保存失败，请稍后重试');
  } finally {
    saving.value = false;
  }
}

function cancelPreview() {
  pendingWallpaper.value = null;
  applyTheme(currentTheme());
  emit('update:modelValue', false);
}

function handleVisibility(visible) {
  if (!visible) cancelPreview();
}
</script>

<style>
.el-overlay .theme-dialog-shell.el-dialog {
  display: flex;
  max-height: calc(100vh - 28px);
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  background: var(--card-bg);
}
.el-overlay .theme-dialog-shell .el-dialog__header {
  flex: none;
  margin: 0;
  padding: 0;
}
.el-overlay .theme-dialog-shell .el-dialog__body {
  min-height: 0;
  flex: 1;
  padding: 0;
  overflow: hidden;
}
.el-overlay .theme-dialog-shell .el-dialog__footer {
  flex: none;
  padding: 12px 20px 14px;
  border-top: 1px solid var(--border);
  background: var(--surface-3);
}
html[data-density='compact'] .el-overlay .theme-dialog-shell .el-dialog__header,
html[data-density='compact'] .el-overlay .theme-dialog-shell .el-dialog__body {
  padding: 0;
}
html[data-density='compact'] .el-overlay .theme-dialog-shell .el-dialog__footer {
  padding: 10px 18px 12px;
}
@media (max-width: 720px) {
  .el-overlay .theme-dialog-shell .el-dialog__body {
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
</style>

<style scoped>
.theme-dialog-head {
  display: flex;
  min-height: 64px;
  align-items: center;
  gap: 11px;
  padding: 12px 18px 12px 20px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--border);
  background: var(--card-bg);
}
.theme-head-icon {
  display: inline-flex;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  align-items: center;
  justify-content: center;
  border-radius: var(--ui-radius-md, 10px);
  background: color-mix(in srgb, var(--primary) 11%, var(--surface-2));
  color: var(--primary);
}
.theme-head-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.theme-head-copy strong { color: var(--text); font-size: 16px; font-weight: 780; }
.theme-head-copy small { color: var(--text-3); font-size: 11.5px; }
.theme-close {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--ui-radius-sm, 8px);
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
}
.theme-close:hover { background: var(--surface-2); color: var(--text); }

.theme-dialog {
  display: grid;
  height: min(620px, calc(100vh - 158px));
  max-height: 100%;
  grid-template-columns: 304px minmax(0, 1fr);
  color: var(--text);
}
.theme-preview-pane {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 11px;
  padding: 20px 18px;
  overflow: auto;
  border-right: 1px solid var(--border);
  background: var(--surface-3);
}
.preview-frame {
  position: relative;
  width: 100%;
  height: 242px;
  min-height: 226px;
  max-height: 330px;
  flex: 1 1 auto;
  overflow: hidden;
  border: 1px solid var(--pv-border);
  border-radius: var(--pv-radius);
  background: var(--pv-bg);
  box-shadow: 0 12px 30px rgba(15, 23, 42, .12);
  color: var(--pv-text);
}
.preview-wallpaper {
  position: absolute;
  inset: 0;
  z-index: 0;
  background-position: center;
  background-repeat: no-repeat;
  transition: opacity .22s ease, filter .22s ease;
}
.preview-wallpaper.contain { background-color: var(--pv-bg); }
.preview-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: #0f172a;
  pointer-events: none;
  transition: opacity .22s ease;
}
.preview-layout {
  position: relative;
  z-index: 2;
  display: flex;
  height: 100%;
}
.preview-side {
  display: flex;
  width: var(--pv-side-width);
  flex: 0 0 var(--pv-side-width);
  flex-direction: column;
  gap: 7px;
  padding: 10px 7px;
  box-sizing: border-box;
  border-right: 1px solid var(--pv-border);
  background: color-mix(in srgb, var(--pv-surface) 93%, transparent);
  backdrop-filter: blur(4px);
}
.preview-brand {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 5px;
}
.preview-brand i {
  width: 15px;
  height: 15px;
  flex: 0 0 15px;
  border-radius: var(--pv-control-radius);
  background: var(--pv-action);
}
.preview-brand span {
  width: 22px;
  height: 5px;
  border-radius: 4px;
  background: var(--pv-text);
  opacity: .72;
}
.preview-nav {
  display: flex;
  height: 19px;
  align-items: center;
  gap: 5px;
  padding: 0 5px;
  border-radius: var(--pv-control-radius);
}
.preview-nav i {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border: 1.5px solid var(--pv-muted);
  border-radius: 2px;
}
.preview-nav span {
  width: 22px;
  height: 4px;
  border-radius: 3px;
  background: var(--pv-muted);
  opacity: .55;
}
.preview-nav.active { background: var(--pv-action); }
.preview-nav.active i { border-color: #fff; }
.preview-nav.active span { background: #fff; opacity: .82; }
.preview-side-foot { margin-top: auto; }
.preview-side-foot i {
  display: block;
  width: 100%;
  height: 4px;
  border-radius: 3px;
  background: var(--pv-border);
}
.preview-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}
.preview-top {
  display: flex;
  height: 33px;
  flex: 0 0 33px;
  align-items: center;
  justify-content: space-between;
  padding: 0 9px;
  border-bottom: 1px solid var(--pv-border);
  background: color-mix(in srgb, var(--pv-surface) 91%, transparent);
  backdrop-filter: blur(4px);
}
.preview-page-title {
  width: 42px;
  height: 6px;
  border-radius: 4px;
  background: var(--pv-text);
  opacity: .75;
}
.preview-top div { display: flex; align-items: center; gap: 5px; }
.preview-top div i {
  display: block;
  width: 12px;
  height: 12px;
  border: 1px solid var(--pv-border);
  border-radius: var(--pv-control-radius);
  background: var(--pv-surface);
}
.preview-top div .preview-avatar {
  border: 0;
  border-radius: 50%;
  background: var(--pv-action);
}
.preview-body {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  padding: var(--pv-pad);
}
.preview-eyebrow {
  width: 34px;
  height: 5px;
  margin-bottom: 5px;
  border-radius: 4px;
  background: var(--pv-primary);
}
.preview-heading {
  color: var(--pv-text);
  font-size: 10.5px;
  line-height: 1.25;
}
.preview-progress {
  height: 4px;
  margin: 8px 0;
  overflow: hidden;
  border-radius: 99px;
  background: var(--pv-surface-soft);
}
.preview-progress i {
  display: block;
  width: 64%;
  height: 100%;
  border-radius: inherit;
  background: var(--pv-primary);
}
.preview-tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--pv-gap);
}
.preview-tile {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
  padding: 7px;
  border: 1px solid var(--pv-border);
  border-radius: var(--pv-radius);
  background: color-mix(in srgb, var(--pv-surface) 94%, transparent);
}
.preview-tile span {
  width: 16px;
  height: 16px;
  border-radius: var(--pv-control-radius);
  background: var(--pv-primary-soft);
}
.preview-tile strong {
  width: 72%;
  height: 5px;
  border-radius: 4px;
  background: var(--pv-text);
  opacity: .7;
}
.preview-tile small {
  width: 48%;
  height: 4px;
  border-radius: 4px;
  background: var(--pv-muted);
  opacity: .55;
}
.preview-list {
  display: flex;
  flex-direction: column;
  gap: calc(var(--pv-gap) * .55);
  margin-top: var(--pv-gap);
}
.preview-list-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  padding: 5px 7px;
  border: 1px solid var(--pv-border);
  border-radius: var(--pv-control-radius);
  background: color-mix(in srgb, var(--pv-surface) 90%, transparent);
}
.preview-list-row i {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border: 1.5px solid var(--pv-primary);
  border-radius: 2px;
}
.preview-list-row span {
  width: 48%;
  height: 4px;
  border-radius: 3px;
  background: var(--pv-text);
  opacity: .55;
}
.preview-list-row b {
  width: 20px;
  height: 4px;
  margin-left: auto;
  border-radius: 3px;
  background: var(--pv-primary-soft);
}
.preview-action-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: auto;
  padding-top: 8px;
}
.preview-primary-action {
  display: inline-flex;
  height: 21px;
  align-items: center;
  gap: 3px;
  padding: 0 7px;
  border-radius: var(--pv-control-radius);
  background: var(--pv-action);
  color: #fff;
  font-size: 7px;
  font-weight: 700;
}
.preview-ghost-action {
  width: 42px;
  height: 21px;
  border: 1px solid var(--pv-border);
  border-radius: var(--pv-control-radius);
  background: var(--pv-surface-soft);
}
.preview-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
}
.preview-meta > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-2);
  font-weight: 650;
}
.preview-meta b {
  padding: 2px 7px;
  border-radius: 99px;
  background: var(--surface-2);
  color: var(--text-3);
  font-size: 10px;
  font-weight: 650;
}
.preview-meta b.dirty {
  background: color-mix(in srgb, var(--primary) 10%, var(--surface-2));
  color: var(--primary);
}
.preview-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  font-size: 11px;
}
.preview-summary i { width: 3px; height: 3px; border-radius: 50%; background: var(--text-3); }
.preview-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: auto;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-md, 10px);
  background: var(--card-bg);
  color: var(--text-3);
  font-size: 11px;
  line-height: 1.55;
}
.preview-note svg { flex: none; margin-top: 1px; color: var(--primary); }

.theme-controls {
  min-width: 0;
  padding: 2px 22px 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.theme-section {
  padding: 17px 0 18px;
  border-bottom: 1px solid var(--border);
}
.theme-section.last { border-bottom: 0; padding-bottom: 10px; }
.theme-section-head {
  display: flex;
  min-height: 36px;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 11px;
}
.theme-section-head h3 {
  margin: 0;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 780;
}
.theme-section-head p {
  margin: 3px 0 0;
  color: var(--text-3);
  font-size: 11.5px;
  line-height: 1.45;
}
.section-text-action {
  display: inline-flex;
  height: 28px;
  flex: 0 0 auto;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--ui-radius-sm, 8px);
  background: transparent;
  color: var(--text-3);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
.section-text-action:hover { background: var(--surface-2); color: var(--text); }

.appearance-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.appearance-option {
  position: relative;
  display: flex;
  min-width: 0;
  height: 42px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-md, 10px);
  background: var(--card-bg);
  color: var(--text-2);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease, color .15s ease;
}
.appearance-option:hover { border-color: var(--border-2); color: var(--text); }
.appearance-option.on {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 8%, var(--card-bg));
  color: var(--primary);
}
.appearance-option .option-check { position: absolute; top: 5px; right: 5px; }

.accent-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px 10px;
}
.accent-option {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font: inherit;
  cursor: pointer;
}
.accent-chip {
  position: relative;
  display: flex;
  height: 38px;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--swatch) 24%, var(--border));
  border-radius: var(--ui-radius-md, 10px);
  background: var(--swatch-soft);
  transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease;
}
.accent-option:hover .accent-chip { transform: translateY(-1px); border-color: var(--swatch); }
.accent-option.on .accent-chip {
  border-color: var(--swatch);
  box-shadow: 0 0 0 2px var(--card-bg), 0 0 0 4px var(--swatch);
}
.accent-line {
  display: block;
  width: 24px;
  height: 6px;
  border-radius: 5px;
  background: var(--swatch);
}
.accent-dot {
  display: block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--swatch);
  opacity: .78;
}
.accent-check {
  position: absolute;
  top: 5px;
  right: 5px;
  display: inline-flex;
  width: 17px;
  height: 17px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--swatch);
  color: #fff;
  box-shadow: 0 0 0 2px var(--swatch-soft);
}
.accent-name {
  overflow: hidden;
  color: inherit;
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.accent-option.on .accent-name { color: var(--text); font-weight: 750; }

.custom-accent {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  padding: 7px 9px;
  box-sizing: border-box;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-md, 10px);
  background: var(--surface-3);
}
.custom-accent.on {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 6%, var(--card-bg));
}
.custom-picker { display: inline-flex; flex: 0 0 auto; }
.custom-picker :deep(.el-color-picker__trigger) {
  width: 32px;
  height: 32px;
  padding: 3px;
  border-color: var(--border-2);
  border-radius: var(--ui-radius-sm, 8px);
}
.custom-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.custom-copy strong { color: var(--text); font-size: 12px; }
.custom-copy small {
  overflow: hidden;
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.custom-apply {
  height: 28px;
  flex: 0 0 auto;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-sm, 8px);
  background: var(--card-bg);
  color: var(--text-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}
.custom-apply:hover { border-color: var(--border-2); color: var(--text); }
.custom-apply.on {
  border-color: transparent;
  background: var(--primary);
  color: #fff;
}

.wall-upload {
  display: flex;
  width: 100%;
  min-height: 62px;
  align-items: center;
  gap: 11px;
  padding: 10px 12px;
  box-sizing: border-box;
  border: 1px dashed var(--border-2);
  border-radius: var(--ui-radius-md, 10px);
  background: var(--surface-3);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease;
}
.wall-upload:hover:not(:disabled) {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 5%, var(--surface-3));
}
.wall-upload:disabled { cursor: wait; opacity: .72; }
.wall-upload-icon {
  display: inline-flex;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  align-items: center;
  justify-content: center;
  border-radius: var(--ui-radius-sm, 8px);
  background: color-mix(in srgb, var(--primary) 10%, var(--surface-2));
  color: var(--primary);
}
.wall-upload-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.wall-upload-copy strong { font-size: 12px; }
.wall-upload-copy small { overflow: hidden; color: var(--text-3); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
.wall-upload-action {
  flex: 0 0 auto;
  padding: 5px 9px;
  border-radius: var(--ui-radius-sm, 8px);
  background: var(--card-bg);
  color: var(--text-2);
  font-size: 11px;
  font-weight: 650;
}
.wall-current {
  display: flex;
  align-items: center;
  gap: 12px;
}
.wall-thumb {
  width: 96px;
  height: 68px;
  flex: 0 0 96px;
  border: 1px solid var(--border-2);
  border-radius: var(--ui-radius-md, 10px);
  background-color: var(--surface-2);
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  box-shadow: 0 4px 12px rgba(15, 23, 42, .08);
}
.wall-current-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}
.wall-current-copy strong { font-size: 12px; }
.wall-current-copy > span { color: var(--text-3); font-size: 10.5px; }
.wall-current-actions { display: flex; gap: 5px; margin-top: 3px; }
.wall-current-actions button {
  display: inline-flex;
  height: 27px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-sm, 8px);
  background: var(--card-bg);
  color: var(--text-2);
  font: inherit;
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
}
.wall-current-actions button:hover { color: var(--text); border-color: var(--border-2); }
.wall-controls {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin-top: 11px;
  padding: 10px 11px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-md, 10px);
  background: var(--surface-3);
}
.wall-fit-row,
.slider-row {
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr) 40px;
  align-items: center;
  gap: 8px;
  min-height: 25px;
}
.wall-fit-row { grid-template-columns: 78px minmax(0, 1fr); }
.wall-fit-row > span,
.slider-row label { color: var(--text-2); font-size: 11px; font-weight: 600; }
.slider-row > span {
  color: var(--text-2);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.slider-row :deep(.el-slider) { margin: 0 4px; }
.slider-row :deep(.el-slider__runway) { height: 5px; margin: 8px 0; }
.slider-row :deep(.el-slider__bar) { height: 5px; }
.slider-row :deep(.el-slider__button) { width: 14px; height: 14px; border-width: 2px; }
.hide-file { display: none; }

.mini-segmented {
  display: inline-flex;
  min-width: 0;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-sm, 8px);
  background: var(--surface-2);
}
.mini-segmented button {
  display: inline-flex;
  min-width: 0;
  height: 26px;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 9px;
  border: 0;
  border-radius: calc(var(--ui-radius-sm, 8px) - 2px);
  background: transparent;
  color: var(--text-2);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.mini-segmented button:hover { color: var(--text); }
.mini-segmented button.on {
  background: var(--card-bg);
  color: var(--text);
  font-weight: 750;
  box-shadow: 0 1px 4px rgba(15, 23, 42, .1);
}
.mini-segmented.wide { width: 126px; }
.wall-fit-row .mini-segmented { width: 128px; }
.radius-seg { width: 204px; }
.radius-demo {
  display: inline-block;
  width: 11px;
  height: 11px;
  flex: 0 0 11px;
  border: 1.5px solid currentColor;
}
.radius-demo.sharp { border-radius: 2px; }
.radius-demo.standard { border-radius: 4px; }
.radius-demo.soft { border-radius: 6px; }

.preference-list { display: flex; flex-direction: column; }
.preference-row {
  display: flex;
  min-height: 52px;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 7px 0;
  border-bottom: 1px solid var(--border);
}
.preference-row:first-child { padding-top: 0; }
.preference-row:last-child { padding-bottom: 0; border-bottom: 0; }
.preference-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.preference-copy strong { color: var(--text); font-size: 12px; }
.preference-copy small { color: var(--text-3); font-size: 10.5px; line-height: 1.4; }
.guest-notice {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin: 4px 0 8px;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-md, 10px);
  background: var(--surface-3);
  color: var(--text-3);
  font-size: 11px;
  line-height: 1.5;
}
.guest-notice svg { flex: none; margin-top: 1px; color: var(--primary); }

.theme-dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.footer-reset {
  display: inline-flex;
  height: 32px;
  align-items: center;
  gap: 6px;
  padding: 0 3px;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
.footer-reset:hover { color: var(--primary); }
.footer-actions { display: flex; align-items: center; gap: 8px; }

@media (max-width: 720px) {
  .theme-dialog-head { min-height: 58px; padding: 10px 12px 10px 14px; }
  .theme-head-icon { width: 32px; height: 32px; flex-basis: 32px; }
  .theme-head-copy strong { font-size: 15px; }
  .theme-dialog {
    height: auto;
    max-height: none;
    grid-template-columns: minmax(0, 1fr);
    overflow: visible;
  }
  .theme-preview-pane {
    gap: 9px;
    padding: 14px;
    overflow: visible;
    border-right: 0;
    border-bottom: 1px solid var(--border);
  }
  .preview-frame { height: 188px; min-height: 188px; max-height: 188px; flex: none; }
  .preview-note { margin-top: 0; }
  .theme-controls { padding: 0 14px 6px; overflow: visible; }
  .theme-section { padding: 15px 0 16px; }
  .theme-section-head { margin-bottom: 9px; }
  .accent-grid { gap: 8px; }
  .preference-row {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
    padding: 10px 0;
  }
  .preference-copy small { white-space: normal; }
  .mini-segmented.wide,
  .radius-seg { width: 100%; }
  .mini-segmented button { height: 30px; }
  .theme-dialog-footer { padding-inline: 0; }
}

@media (max-width: 420px) {
  .preview-note { display: none; }
  .preview-summary { display: none; }
  .preview-frame { height: 172px; min-height: 172px; max-height: 172px; }
  .appearance-options { gap: 6px; }
  .appearance-option { height: 40px; gap: 4px; padding-inline: 4px; font-size: 11px; }
  .appearance-option .option-check { display: none; }
  .accent-grid { gap: 8px 6px; }
  .accent-chip { height: 35px; padding-inline: 8px; }
  .accent-name { font-size: 10.5px; }
  .custom-accent { flex-wrap: wrap; }
  .custom-copy { flex-basis: calc(100% - 46px); }
  .custom-apply { width: 100%; }
  .wall-current { align-items: flex-start; }
  .wall-thumb { width: 78px; height: 60px; flex-basis: 78px; }
  .wall-upload { flex-wrap: wrap; }
  .wall-upload-copy { flex-basis: calc(100% - 50px); }
  .wall-upload-copy small { white-space: normal; }
  .wall-upload-action { width: 100%; text-align: center; }
  .wall-fit-row { grid-template-columns: 66px minmax(0, 1fr); }
  .slider-row { grid-template-columns: 66px minmax(0, 1fr) 36px; gap: 5px; }
  .wall-fit-row .mini-segmented { width: 100%; }
}

@media (max-height: 720px) and (min-width: 721px) {
  .theme-preview-pane { padding-block: 14px; }
  .preview-frame { height: 208px; min-height: 190px; max-height: 230px; }
  .preview-note { display: none; }
}

@media (max-width: 360px) {
  .footer-reset { font-size: 11px; }
  .theme-dialog-footer { gap: 6px; }
  .footer-actions { gap: 5px; }
  .footer-actions :deep(.el-button) { padding-inline: 9px !important; }
}
</style>
