<script setup>
import { X } from '@lucide/vue';

defineProps({
  open: Boolean,
  icon: { type: [String, Object, Function], default: '工具' },
  title: { type: String, default: '学习工具' },
  subtitle: { type: String, default: '' },
  panelStyle: { type: Object, default: () => ({}) },
});
defineEmits(['close']);
</script>

<template>
  <div v-if="open" class="tool-panel" :style="panelStyle">
    <div class="tool-head">
      <span class="tool-head-icon">
        <component v-if="typeof icon !== 'string'" :is="icon" :size="20" />
        <template v-else>{{ icon }}</template>
      </span>
      <div class="tool-head-copy">
        <b>{{ title }}</b>
        <div v-if="subtitle" class="tool-sub">{{ subtitle }}</div>
      </div>
      <div class="tool-actions">
        <el-button text size="small" title="关闭面板" @click="$emit('close')">
          <X :size="16" />收起
        </el-button>
      </div>
    </div>
    <div class="tool-body">
      <slot />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.tool-panel {
  position: fixed; right: 22px; bottom: 86px; z-index: 1000;
  width: 420px; height: 640px; max-height: calc(100vh - 120px);
  background: var(--card-bg); border-radius: 16px;
  box-shadow: 0 20px 55px rgba(23, 32, 51, .18); border: 1px solid var(--border);
  display: flex; flex-direction: column; overflow: hidden;
  @media (max-width: 768px) {
    right: 0; bottom: 0; width: 100vw; height: 100vh; max-height: 100vh; border-radius: 0;
  }
}
.tool-head {
  display: flex; align-items: center; gap: 12px; flex-shrink: 0;
  padding: 14px 16px; background: var(--card-bg); color: var(--text);
  border-bottom: 1px solid var(--border);
}
.tool-head-icon {
  display: inline-flex; width: 40px; height: 40px; flex: 0 0 40px;
  align-items: center; justify-content: center; border-radius: 11px;
  background: #172033; color: #fff;
}
.tool-head-copy {
  flex: 1; min-width: 0;
  b { display: block; font-size: 16px; line-height: 1.3; color: var(--text); }
  .tool-sub {
    margin-top: 2px; color: var(--text-3); font-size: 12px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
}
.tool-actions {
  flex-shrink: 0;
  :deep(.el-button) { display: inline-flex; gap: 4px; color: var(--text-2); }
}
.tool-body { flex: 1; overflow-y: auto; padding: 14px; background: var(--bg); }
</style>
