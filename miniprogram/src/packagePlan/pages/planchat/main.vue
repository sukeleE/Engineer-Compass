<template>
  <view v-if="AI_UI_ENABLED" class="chat-page">
    <scroll-view class="msg-list" scroll-y :scroll-into-view="anchor" :scroll-with-animation="true">
      <view id="top" class="welcome card">
        <view class="welcome-head">
          <view class="assistant-mark">AI</view>
          <view>
            <view class="welcome-title">对话式 AI 计划</view>
            <view class="welcome-context">先确认信息，再生成可执行计划</view>
          </view>
        </view>
        <view class="welcome-text">{{ hint }}</view>
      </view>
      <view v-for="(m, i) in messages" :key="i" :id="'m' + i" class="msg-row" :class="m.role">
        <view class="bubble">
          <Markdown v-if="m.role === 'assistant'" :content="m.content" />
          <text v-else>{{ m.content }}</text>
        </view>
      </view>
      <view v-if="finalPlan" class="card plan-card">
        <StatusPill label="已生成" tone="green" dot />
        <view class="plan-title">计划已生成并保存</view>
        <view class="plan-meta">{{ finalPlan.phases?.length || 0 }} 个阶段</view>
        <view v-if="finalPlan.summary" class="plan-summary">{{ finalPlan.summary }}</view>
        <button class="btn btn-primary btn-block" @click="goList">{{ mode === 'team-generate' ? '返回计划列表' : '前往查看' }}</button>
      </view>
      <view v-if="sending" class="msg-row assistant"><view class="bubble typing">AI 思考中…</view></view>
      <view id="bottom" style="height:20rpx"></view>
    </scroll-view>

    <view class="input-bar">
      <input v-model="draft" class="msg-input" placeholder="描述你的需求…" :disabled="sending" confirm-type="send" @confirm="send" />
      <button class="btn btn-primary send-btn" :disabled="sending || !draft.trim()" @click="send">发送</button>
    </view>
  </view>
  <view v-else class="empty"><view class="empty-text">该功能暂未开放</view></view>
</template>

<script setup>
import { ref, nextTick } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { AI_UI_ENABLED } from '../../../utils/features.js';
import Markdown from '../../../components/Markdown.vue';
import StatusPill from '../../../components/StatusPill.vue';

const mode = ref('study');
const cfg = ref({});
const draft = ref('');
const sending = ref(false);
const anchor = ref('');
const messages = ref([]);
const finalPlan = ref(null);

const hintMap = {
  study: '告诉我你想学的主题、当前水平、目标与每周可投入时间，AI 会先提问再产出完整学习计划并自动保存。',
  schedule: '告诉我你的基础水平、备赛周期与目标，AI 会先提问再生成该竞赛的个人备赛日程并自动保存。',
  'team-generate': 'AI 会先确认小组部门分工、备赛周期和目标，再生成小组备赛计划并自动保存。',
};
const hint = ref(hintMap.study);

async function scrollBottom() {
  await nextTick();
  anchor.value = 'bottom';
}

async function ask() {
  if (sending.value) return;
  sending.value = true;
  await scrollBottom();
  try {
    const res = await api.planChat(Object.assign({ mode: mode.value }, cfg.value), messages.value.map((m) => ({ role: m.role, content: m.content })));
    if (res.action === 'plan') {
      finalPlan.value = res.plan;
      messages.value.push({ role: 'assistant', content: res.reply || '计划已生成。' });
    } else {
      messages.value.push({ role: 'assistant', content: res.reply || '请继续补充信息' });
    }
  } catch (e) {
    messages.value.push({ role: 'assistant', content: '请求失败：' + (e.message || '请稍后重试') });
  } finally {
    sending.value = false;
    scrollBottom();
  }
}

async function send() {
  const text = draft.value.trim();
  if (!text || sending.value) return;
  messages.value.push({ role: 'user', content: text });
  draft.value = '';
  await ask();
}

function goList() {
  if (mode.value === 'team-generate') {
    uni.navigateBack({
      fail: () => uni.redirectTo({ url: `/packageTeam/pages/tasks/main?id=${cfg.value.team_id}&tab=plans` }),
    });
    return;
  }
  if (mode.value === 'study') {
    uni.redirectTo({ url: '/packagePlan/pages/study/list' });
  } else {
    uni.switchTab({ url: '/pages/plans/main' });
  }
}

onLoad((o) => {
  if (!AI_UI_ENABLED) return;
  mode.value = o.mode || 'study';
  hint.value = hintMap[mode.value] || hintMap.study;
  const c = {};
  if (o.comp_id) c.comp_id = Number(o.comp_id);
  if (o.comp_name) c.comp_name = decodeURIComponent(o.comp_name);
  if (o.study_id) c.study_id = Number(o.study_id);
  if (o.schedule_id) c.schedule_id = Number(o.schedule_id);
  if (o.team_id) c.team_id = Number(o.team_id);
  cfg.value = c;
  const title = mode.value === 'study'
    ? 'AI 学习计划对话'
    : mode.value === 'team-generate' ? 'AI 小组计划对话' : 'AI 备赛计划对话';
  uni.setNavigationBarTitle({ title });
  ask();
});
</script>

<style lang="scss" scoped>
.chat-page { display: flex; flex-direction: column; height: 100vh; background: #f4f6f9; }
.msg-list { flex: 1; height: 0; padding: 18rpx 20rpx; box-sizing: border-box; }
.welcome { margin-bottom: 16rpx; padding: 18rpx; }
.welcome-head { display: flex; align-items: center; gap: 11rpx; }
.assistant-mark {
  width: 50rpx;
  height: 50rpx;
  flex: 0 0 50rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11rpx;
  background: #172033;
  color: #ffffff;
  font-size: 17rpx;
  font-weight: 800;
}
.welcome-title { color: #172033; font-size: 25rpx; font-weight: 800; }
.welcome-context { margin-top: 2rpx; color: #8a94a3; font-size: 17rpx; }
.welcome-text { margin-top: 12rpx; color: #687386; font-size: 21rpx; line-height: 1.65; }
.msg-row { display: flex; margin-bottom: 14rpx; }
.msg-row.user { justify-content: flex-end; }
.bubble { max-width: 82%; padding: 14rpx 17rpx; border-radius: 14rpx; font-size: 22rpx; line-height: 1.65; white-space: pre-wrap; word-break: break-word; }
.msg-row.assistant .bubble { background: #fff; border: 1rpx solid #e2e7ee; border-top-left-radius: 5rpx; }
.msg-row.user .bubble { background: #2e63c8; color: #fff; border-top-right-radius: 5rpx; }
.typing { color: #8a94a3; }
.plan-card { background: #ffffff; border-color: #cde5dd; }
.plan-title { margin-top: 8rpx; font-size: 24rpx; font-weight: 800; color: #172033; }
.plan-meta { margin-top: 3rpx; color: #687386; font-size: 19rpx; }
.plan-summary { margin: 10rpx 0 14rpx; font-size: 20rpx; color: #4f5a6c; line-height: 1.6; }
.plan-card .btn { min-height: 66rpx; height: 66rpx; font-size: 21rpx; }
.input-bar { display: flex; align-items: center; gap: 10rpx; padding: 11rpx 16rpx calc(11rpx + env(safe-area-inset-bottom)); background: #fff; border-top: 1rpx solid #e2e7ee; }
.msg-input { flex: 1; height: 66rpx; background: #f6f8fb; border: 1rpx solid #e2e7ee; border-radius: 10rpx; padding: 0 17rpx; font-size: 22rpx; }
.send-btn { width: 108rpx; height: 66rpx; min-height: 66rpx; font-size: 21rpx; padding: 0; }
</style>
