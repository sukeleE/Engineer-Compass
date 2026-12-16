<template>
  <view class="page-wrap">
    <view class="page-head">
      <view class="head-copy">
        <text class="eyebrow">消息中心</text>
        <text class="page-title">通知与待处理</text>
        <text class="page-desc">评论、审批、私信和系统通知会集中显示在这里。</text>
      </view>
      <button class="mini-btn" @click="openNotificationSettings">通知设置</button>
    </view>

    <Tabs v-model="tab" :tabs="tabList" />

    <!-- 个人/系统通知 -->
    <block v-if="tab === 'personal'">
      <view v-if="personal.length" class="read-all" @click="readAllPersonal">全部标为已读</view>
      <EmptyState v-if="!personal.length" text="暂无系统通知" />
      <view v-for="n in personal" :key="n.id" class="card notice" :class="{ unread: !n.is_read }" @click="openPersonal(n)">
        <view class="n-head">
          <text class="n-title">{{ n.title }}</text>
          <text v-if="!n.is_read" class="dot"></text>
        </view>
        <view class="n-content">{{ n.content }}</view>
        <view class="n-time">{{ fmt(n.create_time) }}</view>
      </view>
    </block>

    <!-- 公告归档（已读公告可随时回看） -->
    <block v-else-if="tab === 'announcement'">
      <EmptyState v-if="!announcements.length" text="暂无公告" />
      <view v-for="a in announcements" :key="a.id" class="card notice" :class="{ unread: !a.read }" @click="openAnnouncement(a)">
        <view class="n-head">
          <text class="n-title">{{ a.pinned ? '【置顶】' : '' }}{{ a.title }}</text>
          <text v-if="!a.read" class="dot"></text>
        </view>
        <view class="n-content ellipsis-2">{{ a.content }}</view>
        <view class="n-time">
          {{ fmt(a.create_time) }}
          <text v-if="a.read" class="read-tag">已读</text>
        </view>
      </view>
    </block>

    <!-- 互动通知 -->
    <block v-else>
      <view v-if="currentList.length" class="read-all" @click="readGroup(tab)">本组全部已读</view>
      <EmptyState v-if="!currentList.length" :text="emptyText" />
      <view v-for="n in currentList" :key="n.id" class="card notice" :class="{ unread: !n.is_read }" @click="openPost(n)">
        <view class="n-head">
          <text class="n-title">{{ interactTitle(n) }}</text>
          <text v-if="!n.is_read" class="dot"></text>
        </view>
        <view class="n-content">{{ n.post.title }}</view>
        <view v-if="n.content" class="n-quote">“{{ n.content }}”</view>
        <view class="n-time">{{ n.actor.nickname || n.actor.id }} · {{ fmt(n.create_time) }}</view>
      </view>
    </block>

    <view v-if="announcementOpen && currentAnnouncement" class="modal-mask" @click="closeAnnouncement">
      <view class="modal" @click.stop>
        <view class="modal-title">{{ currentAnnouncement.title }}</view>
        <scroll-view scroll-y class="modal-scroll">
          <view class="announce-content">{{ currentAnnouncement.content }}</view>
        </scroll-view>
        <button class="btn btn-primary modal-btn" @click="closeAnnouncement">我知道了</button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue';
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { toast } from '../../../utils/guard.js';
import { isAnnouncementRead, markAnnouncementRead } from '../../../utils/announcements.js';
import Tabs from '../../../components/Tabs.vue';
import EmptyState from '../../../components/EmptyState.vue';

const tab = ref('personal');
const personal = ref([]);
const groups = ref({ comment: [], like: [], favs: [] });
const unread = ref({ comments: 0, likes: 0, favs: 0, notices: 0 });
const announcements = ref([]);
const announcementOpen = ref(false);
const currentAnnouncement = ref(null);

const unreadAnnouncements = computed(() => announcements.value.filter((a) => !a.read).length);

const tabList = computed(() => [
  { key: 'announcement', label: '公告', badge: unreadAnnouncements.value || '' },
  { key: 'personal', label: '系统', badge: unread.value.notices || '' },
  { key: 'comment', label: '评论', badge: unread.value.comments || '' },
  { key: 'like', label: '点赞', badge: unread.value.likes || '' },
  { key: 'favs', label: '收藏', badge: unread.value.favs || '' },
]);
const currentList = computed(() => groups.value[tab.value] || []);
const emptyText = computed(() => ({ comment: '还没有评论通知', like: '还没有点赞通知', favs: '还没有收藏通知' }[tab.value]));

function fmt(t) { return t ? String(t).slice(5, 16) : ''; }
function interactTitle(n) {
  const name = n.actor.nickname || '用户';
  if (n.type === 'comment') return name + ' 评论了帖子';
  if (n.type === 'like') return name + ' 点赞了帖子';
  return name + ' 收藏了帖子';
}

async function load() {
  const [cnt, list, notices, anns] = await Promise.all([
    api.unreadCount(),
    api.notifications(),
    api.personalNotices(),
    api.announcementList().catch(() => []),
  ]);
  unread.value = cnt;
  groups.value = { comment: list.comments || [], like: list.likes || [], favs: list.favs || [] };
  personal.value = notices.rows || [];
  announcements.value = (Array.isArray(anns) ? anns : []).map((a) => ({
    ...a,
    read: isAnnouncementRead(a.id),
  }));
}
async function openPersonal(n) {
  if (!n.is_read) {
    await api.personalRead(n.id);
    n.is_read = 1;
  }
  const m = /team=(\d+)/.exec(n.link || '');
  if (m) uni.navigateTo({ url: '/packageTeam/pages/detail/main?id=' + m[1] });
}
function openAnnouncement(a) {
  a.read = true;
  markAnnouncementRead(a.id);
  currentAnnouncement.value = a;
  announcementOpen.value = true;
}
function closeAnnouncement() {
  announcementOpen.value = false;
}
async function openPost(n) {
  uni.navigateTo({ url: '/packageShare/pages/post/detail?id=' + n.post.id });
  if (!n.is_read) api.notificationsRead({ types: [n.type] }).then(() => load());
}
async function readAllPersonal() {
  await api.personalReadAll();
  toast('已全部已读', 'success');
  load();
}
async function readGroup(type) {
  await api.notificationsRead({ types: [type] });
  toast('已全部已读', 'success');
  load();
}
function openNotificationSettings() {
  uni.navigateTo({ url: '/pages/profile/main' });
}

onShow(load);
onPullDownRefresh(async () => {
  await load();
  uni.stopPullDownRefresh();
});
</script>

<style lang="scss" scoped>
.read-all { text-align: right; font-size: 24rpx; color: #2563eb; padding: 8rpx 10rpx 14rpx; }
.notice { position: relative; }
.notice.unread { border-left: 6rpx solid #2563eb; }
.n-head { display: flex; justify-content: space-between; align-items: center; gap: 14rpx; }
.n-title { font-size: 28rpx; font-weight: 700; color: #1e293b; flex: 1; }
.dot { width: 16rpx; height: 16rpx; border-radius: 50%; background: #ef4444; flex-shrink: 0; }
.n-content { font-size: 26rpx; color: #334155; margin-top: 10rpx; }
.n-quote { font-size: 24rpx; color: #64748b; background: #f8fafc; border-radius: 10rpx; padding: 12rpx 16rpx; margin-top: 10rpx; }
.n-time { font-size: 22rpx; color: #94a3b8; margin-top: 12rpx; }
.read-tag { margin-left: 10rpx; font-size: 20rpx; color: #94a3b8; }
.modal-mask { position: fixed; inset: 0; background: rgba(15,23,42,0.45); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 48rpx; }
.modal { width: 100%; background: #fff; border-radius: 24rpx; padding: 32rpx; max-height: 76vh; display: flex; flex-direction: column; }
.modal-title { font-size: 32rpx; font-weight: 800; text-align: center; margin-bottom: 18rpx; }
.modal-scroll { max-height: 50vh; }
.announce-content { font-size: 27rpx; color: #334155; line-height: 1.8; white-space: pre-wrap; }
.modal-btn { margin-top: 20rpx; }

/* v3 notification center */
.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16rpx;
  padding: 10rpx 2rpx 16rpx;
}
.head-copy { min-width: 0; flex: 1; }
.eyebrow { display: block; color: #9d551c; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 38rpx; font-weight: 800; line-height: 1.28; }
.page-desc { display: block; margin-top: 9rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.page-head .mini-btn { flex: 0 0 auto; margin: 0; }
.read-all {
  min-height: 58rpx;
  margin-bottom: 8rpx;
  padding: 0;
  color: #244f9e;
  font-size: 20rpx;
  line-height: 58rpx;
}
.notice { padding: 16rpx 17rpx; }
.notice.unread { border-left: 5rpx solid #2e63c8; }
.n-head { align-items: flex-start; }
.n-title { color: #172033; font-size: 23rpx; line-height: 1.45; }
.dot { width: 11rpx; height: 11rpx; margin-top: 7rpx; }
.n-content { margin-top: 7rpx; color: #4f5a6c; font-size: 21rpx; line-height: 1.6; }
.n-quote { margin-top: 8rpx; border-radius: 8rpx; background: #f6f8fb; color: #687386; font-size: 20rpx; }
.n-time { margin-top: 8rpx; color: #8a94a3; font-size: 18rpx; }
.read-tag { margin-left: 8rpx; font-size: 17rpx; }
.modal { width: calc(100vw - 56rpx); max-width: 680rpx; padding: 20rpx; border: 1rpx solid #e2e7ee; border-radius: 18rpx; }
.modal-title { color: #172033; font-size: 27rpx; }
.announce-content { color: #303a4b; font-size: 21rpx; line-height: 1.7; }
.modal-btn { min-height: 68rpx; height: 68rpx; }
</style>
