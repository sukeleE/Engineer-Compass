<template>
  <view class="page-wrap">
    <view class="page-head">
      <text class="eyebrow">学习笔记</text>
      <text class="page-title">{{ date }}</text>
      <text class="page-desc">记录今天的学习内容、遇到的问题和下一步安排。</text>
    </view>

    <view class="card form-card">
      <SectionHeading title="今日学习状态" note="用于月度状态统计" tone="orange" />
      <view class="chip-row">
        <view v-for="s in statusList" :key="s.key" class="chip" :class="{ active: status === s.key }" @click="status = s.key">{{ s.label }}</view>
      </view>
      <SectionHeading title="笔记内容" note="支持简单换行，最多 5000 字" tone="ink" />
      <textarea v-model="content" class="textarea" placeholder="今天学了什么、遇到什么问题、如何解决…" maxlength="5000" />
      <view class="word-count">{{ content.length }}/5000</view>
    </view>
    <button class="btn btn-primary btn-block" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存笔记' }}</button>
    <button v-if="existingId" class="btn btn-danger btn-block" @click="remove">删除该笔记</button>
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { confirm, toast } from '../../../utils/guard.js';
import SectionHeading from '../../../components/SectionHeading.vue';

const statusList = [
  { key: 'good', label: '顺利' }, { key: 'hard', label: '困难' }, { key: 'slow', label: '进度慢' }, { key: 'none', label: '未评价' },
];
const date = ref('');
const content = ref('');
const status = ref('');
const existingId = ref(null);
const saving = ref(false);

async function load() {
  const row = await api.noteByDate(date.value);
  if (row) {
    existingId.value = row.id;
    content.value = String(row.content || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    status.value = row.status || '';
  }
}

async function save() {
  saving.value = true;
  try {
    const html = content.value.split(/\r?\n/).map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') || '&nbsp;').join('<br/>');
    await api.noteSave({ note_date: date.value, content: html, status: status.value });
    toast('已保存', 'success');
    setTimeout(() => uni.navigateBack(), 500);
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!(await confirm('确认删除该笔记？'))) return;
  await api.noteDelete(existingId.value);
  toast('已删除', 'success');
  uni.navigateBack();
}

onLoad((o) => { date.value = o.date; load(); });
</script>

<style lang="scss" scoped>
.date-title { font-size: 32rpx; font-weight: 800; color: #1e293b; }
.field-label { font-size: 26rpx; font-weight: 600; color: #334155; margin: 24rpx 0 12rpx; }
.chip-row { display: flex; gap: 14rpx; flex-wrap: wrap; }
.chip { padding: 12rpx 30rpx; border-radius: 30rpx; background: #f1f5f9; font-size: 25rpx; color: #475569; }
.chip.active { background: #2563eb; color: #fff; }
.textarea { width: 100%; box-sizing: border-box; min-height: 360rpx; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 20rpx 24rpx; font-size: 27rpx; line-height: 1.7; }
.word-count { text-align: right; font-size: 22rpx; color: #94a3b8; margin-top: 8rpx; }

/* v3 note editor */
.page-head { padding: 10rpx 2rpx 18rpx; }
.eyebrow { display: block; color: #9d551c; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 34rpx; font-weight: 800; }
.page-desc { display: block; margin-top: 8rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.form-card { padding: 18rpx; }
.form-card :deep(.section-heading) { margin-top: 18rpx; }
.form-card :deep(.section-heading:first-child) { margin-top: 0; }
.field-label { display: none; }
.chip-row { gap: 8rpx; }
.chip {
  min-height: 58rpx;
  padding: 0 20rpx;
  border: 1rpx solid #dfe4eb;
  border-radius: 999rpx;
  background: #ffffff;
  color: #586376;
  font-size: 20rpx;
  line-height: 58rpx;
}
.chip.active { border-color: #e2b98e; background: #fff1e4; color: #9d551c; font-weight: 700; }
.textarea {
  min-height: 320rpx;
  border-color: #e2e7ee;
  border-radius: 10rpx;
  background: #f6f8fb;
  color: #303a4b;
  font-size: 22rpx;
  line-height: 1.65;
}
.word-count { color: #8a94a3; font-size: 18rpx; }
.page-wrap > .btn { min-height: 72rpx; height: 72rpx; margin-top: 10rpx; }
</style>
