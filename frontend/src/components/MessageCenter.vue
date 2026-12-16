<script setup>
// 全局消息中心（右下角浮窗，仿 AIChatBox）：评论/点赞/收藏通知 + 好友私信
// 有未读时按钮右上角显示红点数字；面板分「私信评论 / 点赞 / 收藏」三组（小红书风格）
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  Bell, Check, ChevronRight, FileText, Heart, MessageCircle, Star, X,
} from '@lucide/vue';
import { api } from '../api.js';
import { toLocal } from '../utils/time.js';
import {
  notificationState, refreshUnread, setUnreadKey, clearNotificationTypes, holdFastPolling,
  applyUnreadCounts,
} from '../utils/notificationStore.js';

// 纯面板：由 ToolDock 控制开关；WebSocket 推送为主，面板打开期间短轮询兜底。
const props = defineProps({ open: Boolean, panelStyle: { type: Object, default: () => ({}) } });
const emit = defineEmits(['close']);
const router = useRouter();
const tab = ref('dm');
const counts = computed(() => notificationState.counts);
const notif = ref({ comments: [], likes: [], favs: [] });
const notices = ref([]); // 个人公告/系统通知（初始密码提醒等）
const friends = ref([]); // 好友列表（带 unread/last_msg/last_time）

let releaseFastPolling = null;

async function loadAll() {
  try {
    const [n, f, p] = await Promise.all([
      api.notifications(), api.friendList(), api.noticesPersonal(),
    ]);
    notif.value = n;
    friends.value = f;
    notices.value = p.rows || [];
  } catch { /* 静默 */ }
}

// 通知跳转：标已读 + 跳到帖子详情（评论区可直接回复）
async function goNotif(n) {
  if (!n.is_read) {
    n.is_read = 1;
    clearNotificationTypes([n.type]);
    api.notificationsRead([n.type])
      .then((r) => { if (r?.unread) applyUnreadCounts(r.unread); })
      .catch(() => {})
      .finally(() => refreshUnread({ force: true }));
  }
  emit('close'); // 跳转前关闭面板
  router.push(`/share/${n.post.id}`);
}

// 系统通知（个人公告）点击：标已读 + 跳 link（如 /account-security）；无 link 只标已读
function goNotice(n) {
  if (!n.is_read) {
    n.is_read = 1;
    setUnreadKey('notices', counts.value.notices - 1);
    api.noticeRead(n.id)
      .then((r) => { if (r?.unread) applyUnreadCounts(r.unread); })
      .catch(() => {})
      .finally(() => refreshUnread({ force: true }));
  }
  if (n.link) {
    emit('close'); // 跳转前关闭面板
    router.push(n.link);
  }
}

// 私信跳转：跳到「我的」- 好友 tab，自动打开与对方的私聊弹窗
function goDm(f) {
  emit('close'); // 跳转前关闭面板
  router.push(`/me?tab=friends&dm=${f.id}`);
}

// 头像点击：跳转对方公开主页（停止冒泡，不触发整行点击）
function goProfile(id) {
  if (!id) return;
  emit('close'); // 跳转前关闭面板
  router.push(`/user/${id}`);
}

async function readAll() {
  clearNotificationTypes(['comment', 'like', 'fav', 'notice']);
  const results = await Promise.all([
    api.notificationsRead(['comment', 'like', 'fav']),
    api.noticesReadAll(),
  ].map((p) => p.catch(() => {})));
  const latest = results.find((r) => r?.unread)?.unread;
  if (latest) applyUnreadCounts(latest);
  for (const k of ['comments', 'likes', 'favs']) notif.value[k].forEach((n) => (n.is_read = 1));
  notices.value.forEach((n) => (n.is_read = 1));
  refreshUnread({ force: true });
  ElMessage.success('已全部标记为已读');
}

// 时间：今天 HH:MM / 昨天 / MM-DD（DB UTC 串补 Z 转本地，否则差 8 小时）
function fmtTime(t) {
  if (!t) return '';
  const d = toLocal(t);
  if (!d) return '';
  const now = new Date();
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, now)) return d.toTimeString().slice(0, 5);
  if (same(d, new Date(now.getTime() - 86400000))) return '昨天';
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 各 tab 未读数徽标
const dmUnread = () => (counts.value.comments || 0) + (counts.value.dm || 0);
const likeUnread = () => counts.value.likes || 0;
const favUnread = () => counts.value.favs || 0;
const noticeUnread = () => counts.value.notices || 0;

onBeforeUnmount(() => {
  releaseFastPolling?.();
});

watch(() => props.open, (v) => {
  releaseFastPolling?.();
  releaseFastPolling = null;
  if (v) {
    refreshUnread({ force: true });
    loadAll();
    releaseFastPolling = holdFastPolling();
  }
});

watch(() => counts.value.total, (next, prev) => {
  if (props.open && next > prev) loadAll();
});
</script>

<template>
  <!-- 消息面板（由 ToolDock 控制开关） -->
  <transition name="chat">
    <div v-if="props.open" class="m-panel" :style="props.panelStyle">
      <div class="m-head">
        <span class="m-head-icon"><Bell :size="20" /></span>
        <div class="m-head-copy">
          <b>消息中心</b>
          <span>私信、评论、点赞与系统通知</span>
        </div>
        <div class="m-actions">
          <el-button v-if="counts.total > 0" text size="small" @click="readAll">
            <Check :size="14" />全部已读
          </el-button>
          <el-button text size="small" title="关闭消息中心" @click="emit('close')">
            <X :size="16" />
          </el-button>
        </div>
      </div>

      <el-tabs v-model="tab" class="m-tabs">
        <!-- Tab0 系统通知（个人公告：初始密码提醒等，点击跳 link 并标已读） -->
        <el-tab-pane name="notice">
          <template #label>
            <span class="t-label">系统通知<em v-if="noticeUnread()" class="t-num">{{ noticeUnread() }}</em></span>
          </template>
          <div class="m-scroll">
            <div
              v-for="n in notices" :key="n.id" class="n-item"
              :class="{ unread: !n.is_read, clickable: !!n.link }" @click="goNotice(n)"
            >
              <div class="av"><Bell :size="16" /></div>
              <div class="n-body">
                <div class="n-line1">
                  <span class="n-who">{{ n.title || '系统通知' }}</span>
                  <span class="n-time">{{ fmtTime(n.create_time) }}</span>
                </div>
                <div class="n-txt">{{ n.content }}</div>
                <div v-if="n.link" class="n-post">点击查看<ChevronRight :size="13" /></div>
              </div>
            </div>
            <el-empty v-if="!notices.length" description="暂无系统通知" :image-size="50" />
          </div>
        </el-tab-pane>

        <!-- Tab1 私信评论 -->
        <el-tab-pane name="dm">
          <template #label>
            <span class="t-label">私信评论<em v-if="dmUnread()" class="t-num">{{ dmUnread() }}</em></span>
          </template>
          <div class="m-scroll">
            <!-- 好友私信（按最近消息排序，来自 friendList） -->
            <template v-if="friends.length">
              <div class="m-section">好友私信</div>
              <div
                v-for="f in friends" :key="f.id" class="n-item"
                :class="{ unread: f.unread > 0 }" @click="goDm(f)"
              >
                <div class="av av-link" title="查看主页" @click.stop="goProfile(f.id)">
                  <img v-if="f.avatar" :src="f.avatar" alt="" />
                  <span v-else>{{ f.nickname?.charAt(0) || '?' }}</span>
                </div>
                <div class="n-body">
                  <div class="n-line1">
                    <span class="n-who">{{ f.nickname }}</span>
                    <span class="n-time">{{ fmtTime(f.last_time) }}</span>
                  </div>
                  <div class="n-act">
                    <em v-if="f.unread > 0" class="n-unread">{{ f.unread }} 条未读 · </em>{{ f.last_msg || '打个招呼吧' }}
                  </div>
                </div>
              </div>
            </template>

            <!-- 评论通知 -->
            <template v-if="notif.comments.length">
              <div class="m-section">评论我的帖子</div>
              <div
                v-for="n in notif.comments" :key="n.id" class="n-item"
                :class="{ unread: !n.is_read }" @click="goNotif(n)"
              >
                <div class="av av-link" title="查看主页" @click.stop="goProfile(n.actor?.id)">
                  <img v-if="n.actor?.avatar" :src="n.actor.avatar" alt="" />
                  <span v-else>{{ n.actor?.nickname?.charAt(0) || '?' }}</span>
                </div>
                <div class="n-body">
                  <div class="n-line1">
                    <span class="n-who">{{ n.actor?.nickname }}</span>
                    <span class="n-time">{{ fmtTime(n.create_time) }}</span>
                  </div>
                  <div class="n-act"><MessageCircle :size="13" />评论了你的帖子</div>
                  <div class="n-txt">{{ n.content || '（评论已删除）' }}</div>
                  <div class="n-post"><FileText :size="13" />{{ n.post?.title }}</div>
                </div>
              </div>
            </template>

            <el-empty v-if="!friends.length && !notif.comments.length" description="暂无私信和评论" :image-size="50" />
          </div>
        </el-tab-pane>

        <!-- Tab2 点赞 -->
        <el-tab-pane name="like">
          <template #label>
            <span class="t-label">点赞<em v-if="likeUnread()" class="t-num">{{ likeUnread() }}</em></span>
          </template>
          <div class="m-scroll">
            <div
              v-for="n in notif.likes" :key="n.id" class="n-item"
              :class="{ unread: !n.is_read }" @click="goNotif(n)"
            >
              <div class="av av-link" title="查看主页" @click.stop="goProfile(n.actor?.id)">
                <img v-if="n.actor?.avatar" :src="n.actor.avatar" alt="" />
                <span v-else>{{ n.actor?.nickname?.charAt(0) || '?' }}</span>
              </div>
              <div class="n-body">
                <div class="n-line1">
                  <span class="n-who">{{ n.actor?.nickname }}</span>
                  <span class="n-time">{{ fmtTime(n.create_time) }}</span>
                </div>
                <div class="n-act"><Heart :size="13" />赞了你的帖子</div>
                <div class="n-post"><FileText :size="13" />{{ n.post?.title }}</div>
              </div>
            </div>
            <el-empty v-if="!notif.likes.length" description="暂无点赞通知" :image-size="50" />
          </div>
        </el-tab-pane>

        <!-- Tab3 收藏 -->
        <el-tab-pane name="fav">
          <template #label>
            <span class="t-label">收藏<em v-if="favUnread()" class="t-num">{{ favUnread() }}</em></span>
          </template>
          <div class="m-scroll">
            <div
              v-for="n in notif.favs" :key="n.id" class="n-item"
              :class="{ unread: !n.is_read }" @click="goNotif(n)"
            >
              <div class="av av-link" title="查看主页" @click.stop="goProfile(n.actor?.id)">
                <img v-if="n.actor?.avatar" :src="n.actor.avatar" alt="" />
                <span v-else>{{ n.actor?.nickname?.charAt(0) || '?' }}</span>
              </div>
              <div class="n-body">
                <div class="n-line1">
                  <span class="n-who">{{ n.actor?.nickname }}</span>
                  <span class="n-time">{{ fmtTime(n.create_time) }}</span>
                </div>
                <div class="n-act"><Star :size="13" />收藏了你的帖子</div>
                <div class="n-post"><FileText :size="13" />{{ n.post?.title }}</div>
              </div>
            </div>
            <el-empty v-if="!notif.favs.length" description="暂无收藏通知" :image-size="50" />
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </transition>
</template>

<style lang="scss" scoped>
.m-panel {
  position: fixed; right: 22px; bottom: 140px; z-index: 1000;
  width: 420px; height: 640px; max-height: calc(100vh - 120px);
  background: var(--card-bg); border-radius: 16px;
  box-shadow: 0 20px 55px rgba(23, 32, 51, .18); border: 1px solid var(--border);
  display: flex; flex-direction: column; overflow: hidden;
  @media (max-width: 768px) {
    right: 0; bottom: 0; width: 100vw; height: 100vh; max-height: 100vh; border-radius: 0;
  }
}

.m-head {
  display: flex; align-items: center; gap: 11px; flex-shrink: 0;
  padding: 13px 14px; background: var(--card-bg); color: var(--text);
  border-bottom: 1px solid var(--border);
  .m-head-icon {
    display: inline-flex; width: 38px; height: 38px; flex: 0 0 38px;
    align-items: center; justify-content: center; border-radius: 11px;
    color: #fff; background: #172033;
  }
  .m-head-copy {
    flex: 1; min-width: 0;
    b { display: block; font-size: 15.5px; line-height: 1.3; }
    span { display: block; margin-top: 2px; font-size: 11.5px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  }
  .m-actions {
    display: flex; align-items: center; gap: 2px; flex-shrink: 0;
    :deep(.el-button) { display: inline-flex; gap: 4px; color: var(--text-2); }
  }
}

.m-tabs {
  flex: 1; display: flex; flex-direction: column; overflow: hidden;
  :deep(.el-tabs__header) { margin: 0; padding: 0 6px; }
  :deep(.el-tabs__content) { flex: 1; overflow: hidden; }
  // tab 标签未读数字徽标
  .t-label { display: inline-flex; align-items: center; gap: 4px;
    .t-num {
      font-style: normal; font-size: 10px; min-width: 15px; height: 15px; line-height: 15px;
      padding: 0 3px; border-radius: 999px; background: #ef4444; color: #fff; text-align: center;
    }
  }
}

.m-scroll { height: 100%; overflow-y: auto; background: var(--bg); }
.m-section { padding: 10px 16px 4px; font-size: 12px; color: #94a3b8; }

// 消息条目（小红书风格：头像 + 昵称 + 动作 + 摘要；未读浅蓝底 + 左侧蓝条）
.n-item {
  display: flex; gap: 10px; padding: 10px 14px; cursor: pointer; align-items: flex-start;
  border-bottom: 1px solid var(--border); background: var(--card-bg);
  &:hover { background: var(--surface-3); }
  &.unread { background: var(--primary-tint); border-left: 3px solid var(--primary); }
  .av {
    width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    background: var(--surface-2); color: var(--text-2); overflow: hidden;
    img { width: 100%; height: 100%; object-fit: cover; }
  }
  .av-link { cursor: pointer; transition: box-shadow .15s;
    &:hover { box-shadow: 0 0 0 2px var(--primary)66; }
  }
  .n-body { flex: 1; min-width: 0; }
  .n-line1 { display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
    .n-who { font-size: 13.5px; font-weight: 600; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .n-time { font-size: 11px; color: #94a3b8; flex-shrink: 0; }
  }
  .n-act { display: flex; align-items: center; gap: 4px; font-size: 12.5px; color: var(--text-2); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    .n-unread { font-style: normal; color: #ef4444; font-weight: 600; }
  }
  .n-txt {
    font-size: 12.5px; color: var(--text-2); margin-top: 4px; background: var(--surface-2);
    border-radius: 6px; padding: 5px 8px; line-height: 1.5;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .n-post { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--primary); margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.chat-enter-active, .chat-leave-active { transition: all .25s ease; }
.chat-enter-from, .chat-leave-to { opacity: 0; transform: translateY(16px) scale(.96); }
</style>
