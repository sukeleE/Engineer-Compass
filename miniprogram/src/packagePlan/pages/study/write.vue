<template>
  <view class="writer-page">
    <view class="writer-head">
      <text class="writer-eyebrow">学习计划</text>
      <text class="writer-title">编写学习计划</text>
      <text class="writer-sub">先选择编写方式，生成后仍可继续调整学习任务</text>
    </view>

    <view v-if="!importPlan && !converting" class="mode-list">
      <view v-if="AI_UI_ENABLED" class="mode-item" @click="startDialog">
        <view class="mode-icon dialog">对话</view>
        <view class="mode-main">
          <text class="mode-title">AI 对话编写</text>
          <text class="mode-desc">先确认学习基础、目标和周期，再逐步生成个性化计划</text>
        </view>
        <text class="mode-arrow app-chevron right"></text>
      </view>
      <view v-if="AI_UI_ENABLED" class="mode-item" @click="startOneClick">
        <view class="mode-icon ai">AI</view>
        <view class="mode-main">
          <text class="mode-title">AI 一键编写</text>
          <text class="mode-desc">填写学习主题、水平和目标，直接生成完整阶段任务</text>
        </view>
        <text class="mode-arrow app-chevron right"></text>
      </view>
      <view class="mode-item" @click="startManual">
        <view class="mode-icon manual">手动</view>
        <view class="mode-main">
          <text class="mode-title">手动编写</text>
          <text class="mode-desc">自己设置学习阶段、日期、任务清单和达标要求</text>
        </view>
        <text class="mode-arrow app-chevron right"></text>
      </view>
      <view v-if="AI_UI_ENABLED" class="mode-item" @click="chooseImportFile">
        <view class="mode-icon import">文档</view>
        <view class="mode-main">
          <text class="mode-title">导入计划文档</text>
          <text class="mode-desc">从 Word、PDF、Excel、Markdown 或文本中提取学习计划</text>
        </view>
        <text class="mode-arrow app-chevron right"></text>
      </view>
    </view>

    <view v-if="converting" class="convert-state">
      <view class="loading-ring"></view>
      <text class="convert-title">正在读取计划文档</text>
      <text class="convert-desc">AI 会保留原文并整理为学习阶段，预计 10–60 秒</text>
    </view>

    <view v-if="importPlan" class="import-preview">
      <view class="preview-head">
        <text class="preview-title">导入预览</text>
        <text class="preview-reset" @click="resetImport">重新导入</text>
      </view>

      <text class="field-label">学习主题</text>
      <input v-model="importPlan.topic" class="topic-input" maxlength="40" />

      <text class="field-label">学习目标 / 计划概述</text>
      <textarea v-model="importPlan.summary" class="summary-input" maxlength="300" />

      <scroll-view scroll-y class="phase-scroll">
        <view v-for="(phase, pi) in importPlan.phases" :key="pi" class="phase-block">
          <view class="phase-head">
            <text class="phase-no">阶段 {{ pi + 1 }}</text>
            <text class="phase-name">{{ phase.phase }}</text>
            <text v-if="phase.date" class="phase-date">{{ phase.date }}</text>
          </view>
          <view v-for="(task, ti) in phase.tasks || []" :key="ti" class="task-row">
            <text class="task-dot"></text>
            <text class="task-text">{{ task.text || task }}</text>
          </view>
          <text v-if="phase.check_standard" class="check-standard">达标要求：{{ phase.check_standard }}</text>
        </view>
      </scroll-view>

      <button class="btn btn-primary save-import" :disabled="savingImport" @click="saveImport">
        {{ savingImport ? '保存中…' : '确认并保存计划' }}
      </button>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { api } from '../../../utils/api.js';
import { AI_UI_ENABLED } from '../../../utils/features.js';
import { toast } from '../../../utils/guard.js';
import { uploadFile } from '../../../utils/upload.js';

const converting = ref(false);
const importPlan = ref(null);
const savingImport = ref(false);

function startDialog() {
  if (!AI_UI_ENABLED) return;
  uni.navigateTo({ url: '/packagePlan/pages/planchat/main?mode=study' });
}

function startOneClick() {
  if (!AI_UI_ENABLED) return;
  uni.navigateTo({ url: '/packagePlan/pages/study/create?mode=ai' });
}

function startManual() {
  uni.navigateTo({ url: '/packagePlan/pages/study/create?mode=manual' });
}

function chooseImportFile() {
  if (!AI_UI_ENABLED) return;
  uni.chooseMessageFile({
    count: 1,
    type: 'file',
    extension: ['docx', 'pdf', 'xls', 'xlsx', 'md', 'txt'],
    success: async (res) => {
      const file = res.tempFiles?.[0];
      if (!file) return;
      converting.value = true;
      uni.showLoading({ title: 'AI 读取文档…', mask: true });
      try {
        const out = await uploadFile('/import/plan', file.path || file.tempFilePath, {
          formData: { mode: 'study', filename: file.name || '导入学习计划.docx' },
          timeout: 300000,
        });
        if (!out?.plan?.phases?.length) throw new Error('文档中未识别到有效学习计划');
        importPlan.value = out.plan;
      } catch (e) {
        toast(e.message || '计划导入失败');
      } finally {
        converting.value = false;
        uni.hideLoading();
      }
    },
  });
}

function resetImport() {
  importPlan.value = null;
}

function inferHours(phases) {
  const values = (phases || [])
    .map((phase) => Number(phase?.week_hours) || 0)
    .filter((hours) => hours > 0);
  return values.length ? Math.max(...values) : 10;
}

async function saveImport() {
  const plan = importPlan.value;
  if (!plan) return;
  const topic = String(plan.topic || '').trim();
  if (!topic) return toast('请填写学习主题');
  if (!plan.phases?.length) return toast('计划没有有效阶段');

  savingImport.value = true;
  try {
    await api.studyManual({
      topic,
      goal: String(plan.summary || '').trim(),
      hours: inferHours(plan.phases),
      phases: plan.phases,
    });
    toast('计划已保存', 'success');
    setTimeout(() => {
      uni.navigateBack({
        fail: () => uni.redirectTo({ url: '/packagePlan/pages/study/list' }),
      });
    }, 350);
  } finally {
    savingImport.value = false;
  }
}
</script>

<style lang="scss" scoped>
.writer-page {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 20rpx 28rpx calc(40rpx + env(safe-area-inset-bottom));
  background: #f4f6f9;
}
.writer-head { padding: 10rpx 2rpx 18rpx; }
.writer-eyebrow { display: block; color: #9d551c; font-size: 20rpx; font-weight: 750; }
.writer-title { display: block; margin-top: 7rpx; color: #172033; font-size: 38rpx; font-weight: 800; }
.writer-sub { display: block; margin-top: 9rpx; color: #687386; font-size: 21rpx; }
.mode-list {
  overflow: hidden;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #fff;
}
.mode-item {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 20rpx 18rpx;
  border-bottom: 1rpx solid #edf0f4;
}
.mode-item:last-child { border-bottom: 0; }
.mode-icon {
  width: 60rpx;
  height: 60rpx;
  flex-shrink: 0;
  border-radius: 10rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17rpx;
  font-weight: 750;
}
.mode-icon.dialog { background: #e8f4f0; color: #126b58; }
.mode-icon.ai { background: #eaf0ff; color: #244f9e; }
.mode-icon.manual { background: #fff1e4; color: #9d551c; }
.mode-icon.import { background: #eef1f5; color: #586376; }
.mode-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5rpx; }
.mode-title { color: #172033; font-size: 24rpx; font-weight: 750; }
.mode-desc { color: #687386; font-size: 19rpx; line-height: 1.5; }
.mode-arrow { color: #8a94a3; font-size: 30rpx; flex-shrink: 0; }
.convert-state {
  margin-top: 24rpx;
  min-height: 420rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18rpx;
  color: #64748b;
}
.loading-ring {
  width: 44rpx;
  height: 44rpx;
  border: 4rpx solid #dbe4ef;
  border-top-color: #d9772e;
  border-radius: 50%;
  animation: spin .8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.convert-title { color: #303a4b; font-size: 24rpx; font-weight: 700; }
.convert-desc { font-size: 19rpx; color: #8a94a3; }
.import-preview {
  padding: 18rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 14rpx;
  background: #fff;
}
.preview-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 22rpx; }
.preview-title { color: #172033; font-size: 26rpx; font-weight: 800; }
.preview-reset { color: #9d551c; font-size: 20rpx; }
.field-label { display: block; margin: 14rpx 0 8rpx; color: #4f5a6c; font-size: 20rpx; }
.topic-input {
  height: 72rpx;
  box-sizing: border-box;
  padding: 0 18rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 9rpx;
  background: #f6f8fb;
  color: #172033;
  font-size: 22rpx;
}
.summary-input {
  width: 100%;
  min-height: 110rpx;
  box-sizing: border-box;
  padding: 16rpx 18rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 9rpx;
  background: #f6f8fb;
  color: #303a4b;
  font-size: 21rpx;
  line-height: 1.6;
}
.phase-scroll { max-height: 48vh; margin-top: 18rpx; }
.phase-block { padding: 18rpx 0; border-top: 1rpx solid #f1f5f9; }
.phase-head { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; margin-bottom: 10rpx; }
.phase-no { color: #9d551c; font-size: 18rpx; font-weight: 700; }
.phase-name { color: #303a4b; font-size: 22rpx; font-weight: 700; }
.phase-date { margin-left: auto; color: #8a94a3; font-size: 18rpx; }
.task-row { display: flex; align-items: flex-start; gap: 12rpx; padding: 7rpx 0; }
.task-dot { width: 7rpx; height: 7rpx; margin-top: 13rpx; flex-shrink: 0; border-radius: 50%; background: #d9a475; }
.task-text { flex: 1; color: #4f5a6c; font-size: 20rpx; line-height: 1.6; }
.check-standard { display: block; margin-top: 8rpx; color: #8a5b0a; font-size: 19rpx; line-height: 1.5; }
.save-import { height: 72rpx; min-height: 72rpx; margin-top: 16rpx; font-size: 22rpx; border-radius: 10rpx; }
</style>
