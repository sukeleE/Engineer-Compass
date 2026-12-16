<script setup>
// 怪奇小队（幽灵模式面板，仅幽灵用户可见）：列出所有同等权限用户，点击直接私聊（零好友门槛）
// 入口：ToolDock 👻 按钮；打开时拉取名单；「进入秘密分享页」跳 /ghost-share；可退出幽灵模式
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ExternalLink, Ghost, MessageCircle, X } from '@lucide/vue';
import { api } from '../api.js';
import auth, { patchUser } from '../auth.js';
import DmDialog from './DmDialog.vue';

const props = defineProps({ open: Boolean, panelStyle: { type: Object, default: () => ({}) } });
const emit = defineEmits(['close']);
const router = useRouter();

const users = ref([]);
const loading = ref(false);
// 私聊：点击成员 → 打开公共 DmDialog（后端 /friends/dm 不校验好友关系，直接互通）
const dmUser = ref(null);
const dmOpen = ref(false);

async function load() {
  if (!props.open) return;
  loading.value = true;
  try {
    users.value = await api.ghostUsers();
  } catch (e) { ElMessage.error(e.message); }
  finally { loading.value = false; }
}
watch(() => props.open, load);

function openDm(u) { dmUser.value = u; dmOpen.value = true; }
function goShare() {
  emit('close');
  router.push('/ghost-share');
}

// 退出幽灵模式：确认 → 后端置 0 → patchUser 全站同步（App watch 自动摘反色、隐藏全部入口）
async function exitGhost() {
  try {
    await ElMessageBox.confirm('退出后将恢复普通世界：反色 UI、怪奇小队、秘密分享入口都会消失。你的幽灵帖仍会保留（仅幽灵可见）。确定退出？', '退出幽灵模式', { type: 'warning' });
  } catch { return; }
  try {
    const res = await api.ghostExit();
    patchUser(res.user);
    emit('close');
    router.push('/');
    ElMessage.success('已退出幽灵模式，欢迎回到普通世界');
  } catch (e) { ElMessage.error(e.message); }
}
</script>

<template>
  <!-- 怪奇小队面板（右下角，仿 MessageCenter 浮窗） -->
  <transition name="dock">
    <div v-if="props.open" class="g-panel" :style="props.panelStyle">
      <div class="g-head">
        <span class="g-head-icon"><Ghost :size="20" /></span>
        <div class="g-head-copy">
          <b>怪奇小队</b>
          <span>同等权限成员可直接私聊</span>
        </div>
        <div class="g-actions">
          <button class="g-link" @click="goShare">秘密分享<ExternalLink :size="12" /></button>
          <button class="g-close" title="关闭" aria-label="关闭怪奇小队" @click="emit('close')"><X :size="16" /></button>
        </div>
      </div>
      <div v-loading="loading" class="g-body">
        <div class="g-tip">同等权限的幽灵成员，点击即可私聊</div>
        <div v-if="users.length" class="g-list">
          <button v-for="u in users" :key="u.id" class="g-user" :title="`@${u.username}`" @click="openDm(u)">
            <span class="g-avatar">
              <img v-if="u.avatar" :src="u.avatar" alt="" />
              <Ghost v-else :size="16" />
            </span>
            <span class="g-meta">
              <b>{{ u.nickname }}</b>
              <i>@{{ u.username }}</i>
            </span>
            <span class="g-dm"><MessageCircle :size="12" />私聊</span>
          </button>
        </div>
        <el-empty v-else description="还没有其他幽灵，把暗号分享给朋友吧" :image-size="60" />
      </div>
      <div class="g-foot">
        <button class="g-exit" @click="exitGhost">退出幽灵模式</button>
      </div>
    </div>
  </transition>

  <!-- 私聊弹窗（公共组件，3s 轮询；幽灵间无需好友关系） -->
  <DmDialog :open="dmOpen" :user="dmUser" @close="dmOpen = false" />
</template>

<style lang="scss" scoped>
.g-panel {
  position: fixed; right: 22px; bottom: 140px; z-index: 1000;
  width: 320px; max-height: calc(100vh - 160px);
  background: var(--card-bg); border-radius: 16px;
  box-shadow: 0 20px 55px rgba(23, 32, 51, .18); border: 1px solid var(--border);
  display: flex; flex-direction: column; overflow: hidden;
  @media (max-width: 768px) {
    right: 0; bottom: 0; width: 100vw; height: 70vh; max-height: 70vh; border-radius: 0;
  }
}
.g-head {
  padding: 12px 11px 12px 14px; background: var(--card-bg); color: var(--text);
  display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--border);
  .g-head-icon {
    display: inline-flex; width: 38px; height: 38px; flex: 0 0 38px;
    align-items: center; justify-content: center; border-radius: 11px;
    color: #fff; background: #172033;
  }
  .g-head-copy {
    flex: 1; min-width: 0;
    b { display: block; font-size: 15px; line-height: 1.3; }
    span { display: block; margin-top: 2px; font-size: 11px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  }
  .g-actions { display: flex; align-items: center; gap: 3px; flex-shrink: 0; }
  .g-link {
    display: inline-flex; align-items: center; gap: 4px;
    border: 1px solid var(--border); background: var(--surface-2); color: var(--text-2); font-size: 11.5px;
    padding: 5px 9px; border-radius: 8px; cursor: pointer;
    &:hover { color: var(--primary); border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); }
  }
  .g-close {
    display: inline-flex; align-items: center; justify-content: center;
    width: 28px; height: 28px; border-radius: 8px;
    background: transparent; border: none; color: var(--text-3); cursor: pointer;
    &:hover { color: var(--text); background: var(--surface-2); }
  }
}
.g-body { flex: 1; overflow-y: auto; padding: 10px 12px; background: var(--bg); }
.g-tip { font-size: 12px; color: #94a3b8; margin-bottom: 8px; }
.g-list { display: flex; flex-direction: column; gap: 8px; }
.g-user {
  display: flex; align-items: center; gap: 10px; width: 100%;
  background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px;
  padding: 8px 10px; cursor: pointer; text-align: left; transition: all .15s;
  &:hover { border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); box-shadow: 0 4px 12px rgba(23, 32, 51, .1); transform: translateY(-1px); }
  .g-avatar {
    width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    background: var(--primary-tint); color: #f87171; font-size: 16px;
    img { width: 100%; height: 100%; object-fit: cover; }
  }
  .g-meta { flex: 1; min-width: 0;
    b { display: block; font-size: 13.5px; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    i { font-style: normal; font-size: 11.5px; color: #94a3b8; }
  }
  .g-dm { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--primary); flex-shrink: 0; }
}
.g-foot { padding: 8px 12px; border-top: 1px solid var(--border); }
.g-exit {
  width: 100%; padding: 8px 0; border-radius: 999px; cursor: pointer;
  border: 1px solid #fecaca; background: var(--card-bg); color: #dc2626; font-size: 12.5px;
  &:hover { background: #fef2f2; }
}
</style>
