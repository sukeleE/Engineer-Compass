<template>
  <el-dialog
    :model-value="modelValue"
    class="release-notes-dlg"
    width="470px"
    align-center
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="$emit('update:modelValue', $event)"
    @closed="onClosed"
  >
    <template #header>
      <div class="rn-head">
        <span class="rn-badge">新版本</span>
        <strong>v{{ release?.version }} 更新内容</strong>
      </div>
    </template>
    <div v-if="release" class="rn-body">
      <div class="rn-title">{{ release.title }}</div>
      <div v-if="release.summary" class="rn-summary">{{ release.summary }}</div>
      <div v-if="release.releasedAt" class="rn-date">发布于 {{ release.releasedAt }}</div>
      <ul class="rn-list">
        <li v-for="item in release.items" :key="item">
          <CircleCheck :size="17" aria-hidden="true" />
          <span>{{ item }}</span>
        </li>
      </ul>
      <div class="rn-tip">以后每次版本更新都会像这样告诉你更新了什么。</div>
    </div>
    <template #footer>
      <el-button type="primary" class="rn-confirm" @click="close">我知道了</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { CircleCheck } from '@lucide/vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  release: { type: Object, default: null },
});
const emit = defineEmits(['update:modelValue', 'seen']);

function close() {
  emit('update:modelValue', false);
}

function onClosed() {
  if (props.release?.version) emit('seen', props.release.version);
}
</script>

<style>
.release-notes-dlg {
  max-width: 92vw;
  overflow: hidden;
  border-radius: 14px;
}
.release-notes-dlg .el-dialog__header {
  margin: 0;
  padding: 18px 22px;
  background: #172033;
}
.release-notes-dlg .el-dialog__headerbtn {
  top: 16px;
  right: 18px;
  z-index: 2;
}
.release-notes-dlg .el-dialog__headerbtn .el-dialog__close {
  color: #fff;
}
.release-notes-dlg .rn-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-right: 28px;
  color: #fff;
  font-size: 16px;
}
.release-notes-dlg .rn-badge {
  padding: 3px 8px;
  border-radius: 6px;
  background: #2e63c8;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0;
}
.release-notes-dlg .el-dialog__body {
  padding: 20px 22px 4px;
}
.release-notes-dlg .rn-title {
  color: #172033;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.55;
}
.release-notes-dlg .rn-summary {
  margin-top: 7px;
  color: #586376;
  font-size: 13px;
  line-height: 1.7;
}
.release-notes-dlg .rn-date {
  margin-top: 8px;
  color: #8a94a3;
  font-size: 12px;
}
.release-notes-dlg .rn-list {
  display: grid;
  gap: 11px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}
.release-notes-dlg .rn-list li {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  color: #303a4b;
  font-size: 13px;
  line-height: 1.65;
}
.release-notes-dlg .rn-list svg {
  flex: 0 0 17px;
  margin-top: 2px;
  color: #16836b;
}
.release-notes-dlg .rn-tip {
  margin-top: 18px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #f1f5fb;
  color: #586376;
  font-size: 12px;
  line-height: 1.6;
}
.release-notes-dlg .el-dialog__footer {
  padding: 14px 22px 20px;
}
.release-notes-dlg .rn-confirm {
  width: 100%;
}
</style>
