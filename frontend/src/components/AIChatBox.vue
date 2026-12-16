<script setup>
// 全局 AI 对话面板（由 ToolDock 控制开关）：上下文感知当前查看的竞赛
import { ref, watch, nextTick } from 'vue';
import { Bot, Send, Trash2, X } from '@lucide/vue';
import { store } from '../store.js';
import { api } from '../api.js';

const props = defineProps({ open: Boolean, panelStyle: { type: Object, default: () => ({}) } });
const emit = defineEmits(['close']);
const messages = ref(JSON.parse(localStorage.getItem('ec_chat_history') || '[]'));
const input = ref('');
const sending = ref(false);
const listRef = ref(null);

watch(messages, (v) => {
  localStorage.setItem('ec_chat_history', JSON.stringify(v.slice(-50)));
}, { deep: true });

watch(() => props.open, async () => { await nextTick(); scrollBottom(); });

function scrollBottom() {
  listRef.value?.scrollTo({ top: listRef.value.scrollHeight, behavior: 'smooth' });
}

async function send() {
  const q = input.value.trim();
  if (!q || sending.value) return;
  messages.value.push({ role: 'user', text: q });
  input.value = '';
  sending.value = true;
  try {
    const res = await api.chat(q, store.currentCompId || undefined);
    messages.value.push({ role: 'assistant', text: res.answer });
  } catch (e) {
    messages.value.push({
      role: 'assistant',
      text: `暂时无法回答：${e.message}\n（后端 .env 配置 DEEPSEEK_API_KEY 后即可使用 AI 问答）`,
    });
  } finally {
    sending.value = false;
    await nextTick();
    scrollBottom();
  }
}

function clearHistory() {
  messages.value = [];
  localStorage.removeItem('ec_chat_history');
}
</script>

<template>
  <!-- 聊天面板（由 ToolDock 控制开关） -->
  <transition name="chat">
    <div v-if="props.open" class="chat-panel" :style="props.panelStyle">
      <div class="chat-head">
        <span class="chat-head-icon"><Bot :size="20" /></span>
        <div class="chat-head-copy">
          <b>竞赛助手</b>
          <div class="chat-ctx">
            {{ store.currentCompName ? `当前查看：${store.currentCompName}` : '未打开竞赛（可问通用问题）' }}
          </div>
        </div>
        <div class="chat-actions">
          <el-button text size="small" @click="clearHistory"><Trash2 :size="14" />清空</el-button>
          <el-button text size="small" title="关闭对话" @click="emit('close')"><X :size="16" /></el-button>
        </div>
      </div>
      <div ref="listRef" class="chat-list">
        <div v-if="!messages.length" class="chat-empty">
          可以问我：<br />
          · 电赛需要学哪些模块？<br />
          · 智能车和数模同时报会冲突吗？<br />
          · 帮我写一份 3 个月备赛计划
        </div>
        <div v-for="(m, i) in messages" :key="i" class="msg" :class="m.role">
          <div class="bubble">{{ m.text }}</div>
        </div>
        <div v-if="sending" class="msg assistant"><div class="bubble typing">思考中…</div></div>
      </div>
      <div class="chat-input">
        <el-input
          v-model="input" placeholder="输入问题，Enter 发送"
          @keyup.enter="send" :disabled="sending"
        />
        <el-button type="primary" :loading="sending" @click="send"><Send :size="15" />发送</el-button>
      </div>
    </div>
  </transition>
</template>

<style lang="scss" scoped>
.chat-panel {
  position: fixed; right: 22px; bottom: 86px; z-index: 1000;
  width: 420px; height: 640px; max-height: calc(100vh - 120px); background: var(--card-bg); border-radius: 16px;
  box-shadow: 0 20px 55px rgba(23, 32, 51, .18); border: 1px solid var(--border);
  display: flex; flex-direction: column; overflow: hidden;
  // 移动端：面板铺满视口（去掉边距防止键盘弹起遮挡）
  @media (max-width: 768px) {
    right: 0; bottom: 0; width: 100vw; height: 100vh; max-height: 100vh; border-radius: 0;
  }
}

.chat-head {
  display: flex; align-items: center; gap: 11px; flex-shrink: 0;
  padding: 13px 14px; background: var(--card-bg); color: var(--text);
  border-bottom: 1px solid var(--border);
  .chat-head-icon {
    display: inline-flex; width: 38px; height: 38px; flex: 0 0 38px;
    align-items: center; justify-content: center; border-radius: 11px;
    color: #fff; background: #172033;
  }
  .chat-head-copy { flex: 1; min-width: 0; b { display: block; font-size: 15.5px; line-height: 1.3; } }
  .chat-ctx { font-size: 11.5px; color: var(--text-3); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chat-actions {
    display: flex; align-items: center; gap: 2px; flex-shrink: 0;
    :deep(.el-button) { display: inline-flex; gap: 4px; color: var(--text-2); }
  }
}

.chat-list { flex: 1; overflow-y: auto; padding: 14px; background: var(--bg); }
.chat-empty { color: #94a3b8; font-size: 13px; line-height: 1.9; padding: 24px 10px; text-align: center; }

.msg { display: flex; margin-bottom: 12px;
  &.user { justify-content: flex-end; }
  .bubble {
    max-width: 84%; padding: 10px 14px; border-radius: 10px; font-size: 14px; line-height: 1.7;
    white-space: pre-wrap; word-break: break-word;
  }
  &.user .bubble { background: var(--web-action, #172033); color: #fff; border-bottom-right-radius: 2px; }
  &.assistant .bubble { background: var(--card-bg); border: 1px solid var(--border); border-bottom-left-radius: 2px; }
  &.assistant .typing { color: #94a3b8; }
}

.chat-input {
  display: flex; gap: 10px; padding: 12px 14px; border-top: 1px solid var(--border);
  :deep(.el-button) { display: inline-flex; gap: 5px; }
}

.chat-enter-active, .chat-leave-active { transition: all .25s ease; }
.chat-enter-from, .chat-leave-to { opacity: 0; transform: translateY(16px) scale(.96); }
</style>
