<template>
  <view v-if="AI_UI_ENABLED" class="chat-page">
    <scroll-view class="msg-list" scroll-y :scroll-into-view="anchor" :scroll-with-animation="true">
      <view id="msg-top" class="welcome card">
        <view class="welcome-head">
          <view class="assistant-mark">AI</view>
          <view>
            <view class="welcome-title">AI 竞赛助手</view>
            <view class="welcome-context">{{ compName || '工科竞赛' }}</view>
          </view>
        </view>
        <view class="welcome-text">
          可结合当前竞赛的赛制、时间与技术栈回答问题。
          可问：比赛难度、需要什么硬件、组队建议、备赛资料、时间冲突怎么安排。
        </view>
      </view>

      <view v-for="(m, i) in messages" :key="i" :id="`msg-${i}`" class="msg-row" :class="m.role">
        <view class="bubble">{{ m.content }}</view>
      </view>

      <view v-if="sending" class="msg-row assistant">
        <view class="bubble typing">正在思考中…（若问题复杂可能需要等待约 1 分钟）</view>
      </view>
      <view id="msg-bottom" style="height: 20rpx"></view>
    </scroll-view>

    <view class="input-bar">
      <input
        v-model="draft"
        class="msg-input"
        placeholder="输入你的问题…"
        confirm-type="send"
        :disabled="sending"
        @confirm="send"
      />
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

const compId = ref(null);
const compName = ref('');
const draft = ref('');
const sending = ref(false);
const anchor = ref('');
const messages = ref([]);

async function send() {
  const question = draft.value.trim();
  if (!question || sending.value) return;
  messages.value.push({ role: 'user', content: question });
  draft.value = '';
  sending.value = true;
  await scrollBottom();
  try {
    const res = await api.aiChat(question, compId.value, compName.value);
    messages.value.push({ role: 'assistant', content: res.answer || '（未返回有效内容）' });
  } catch (e) {
    messages.value.push({ role: 'assistant', content: `回答失败：${e.message || '请稍后重试'}` });
  } finally {
    sending.value = false;
    await scrollBottom();
  }
}

async function scrollBottom() {
  await nextTick();
  anchor.value = `msg-${messages.value.length - 1}`;
  await nextTick();
  anchor.value = 'msg-bottom';
}

onLoad((options) => {
  if (!AI_UI_ENABLED) {
    uni.setNavigationBarTitle({ title: '功能暂未开放' });
    return;
  }
  compId.value = options.id ? Number(options.id) : null;
  compName.value = options.name ? decodeURIComponent(options.name) : '';
  uni.setNavigationBarTitle({ title: compName.value ? 'AI 竞赛问答' : 'AI 工科竞赛助手' });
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
.bubble {
  max-width: 82%;
  padding: 14rpx 17rpx;
  border-radius: 14rpx;
  font-size: 22rpx;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}
.msg-row.assistant .bubble { background: #ffffff; border: 1rpx solid #e2e7ee; color: #303a4b; border-top-left-radius: 5rpx; }
.msg-row.user .bubble { background: #2e63c8; color: #ffffff; border-top-right-radius: 5rpx; }
.typing { color: #8a94a3; }

.input-bar {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 11rpx 16rpx calc(11rpx + env(safe-area-inset-bottom));
  background: #fff;
  border-top: 1rpx solid #e2e7ee;
}
.msg-input {
  flex: 1;
  height: 66rpx;
  background: #f6f8fb;
  border: 1rpx solid #e2e7ee;
  border-radius: 10rpx;
  padding: 0 17rpx;
  font-size: 22rpx;
}
.send-btn { width: 108rpx; height: 66rpx; min-height: 66rpx; font-size: 21rpx; padding: 0; }
</style>
