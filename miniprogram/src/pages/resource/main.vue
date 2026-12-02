<template>
  <view class="page-wrap">
    <AnnouncementBanner ref="announcementRef" />
    <FloatingDock />

    <view class="section-title">学习与分享</view>
    <view class="card grid">
      <view v-for="e in shareEntries" :key="e.url" class="grid-item" @click="go(e)">
        <text class="gi-icon">{{ e.icon }}</text>
        <text class="gi-name">{{ e.name }}</text>
        <text class="gi-desc">{{ e.desc }}</text>
      </view>
    </view>

    <view class="section-title">协作与运营</view>
    <view class="card grid">
      <view v-for="e in opsEntries" :key="e.url" class="grid-item" @click="go(e)">
        <text class="gi-icon">{{ e.icon }}</text>
        <text class="gi-name">{{ e.name }}</text>
        <text class="gi-desc">{{ e.desc }}</text>
      </view>
    </view>

    <view class="section-title">消息与反馈</view>
    <view class="card grid">
      <view v-for="e in socialEntries" :key="e.url" class="grid-item" @click="go(e)">
        <text class="gi-icon">{{ e.icon }}</text>
        <text class="gi-name">{{ e.name }}</text>
        <text class="gi-desc">{{ e.desc }}</text>
      </view>
    </view>

    <view v-if="isAdmin" class="section-title">管理</view>
    <view v-if="isAdmin" class="card grid">
      <view class="grid-item" @click="go({ url: '/packageAdmin/pages/review/main' })">
        <text class="gi-icon">🛡</text>
        <text class="gi-name">轻量审核端</text>
        <text class="gi-desc">竞赛收录/公告</text>
      </view>
    </view>

  </view>
</template>

<script setup>
import { ref, computed } from 'vue';
import { onShow, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { ensureLogin } from '../../utils/guard.js';
import auth from '../../utils/auth.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';
import AnnouncementBanner from '../../components/AnnouncementBanner.vue';
import FloatingDock from '../../components/FloatingDock.vue';

const announcementRef = ref(null);
const isAdmin = computed(() => !!(auth.user && auth.user.is_admin));

const shareEntries = [
  { name: '荣誉墙', icon: '🏆', desc: '获奖风采', url: '/packageShare/pages/honor/main' },
  { name: '资源分享', icon: '📤', desc: '开源大厅', url: '/packageShare/pages/posts/main' },
  { name: '资源库', icon: '🗄', desc: '我的文件', url: '/packageShare/pages/library/main' },
];
const opsEntries = [
  { name: '资源预约', icon: '📅', desc: '场地/物品', url: '/packageOps/pages/booking/projects' },
  { name: '物料采购', icon: '🛒', desc: '申请审批', url: '/packageOps/pages/purchase/list' },
  { name: '报销整理', icon: '🧾', desc: '票据归集', url: '/packageOps/pages/expense/list' },
];
const socialEntries = [
  { name: '消息通知', icon: '🔔', desc: '互动/系统', url: '/packageSocial/pages/notifications/main' },
  { name: '好友私信', icon: '👥', desc: '同学协作', url: '/packageSocial/pages/friends/main' },
  { name: '意见反馈', icon: '📮', desc: '建议反馈', url: '/packageSocial/pages/feedback/main' },
];

function go(e) {
  const needLogin = e.url.indexOf('packageOps') >= 0 || e.url.indexOf('notifications') >= 0 || e.url.indexOf('friends') >= 0 || e.url.indexOf('feedback') >= 0 || e.url.indexOf('packageAdmin') >= 0;
  if (needLogin && !ensureLogin('该功能需要登录后使用')) return;
  uni.navigateTo({ url: e.url });
}

onShow(() => {
  enableShareMenu();
  announcementRef.value?.reload();
});
onShareAppMessage(() => shareApp());
onShareTimeline(() => shareTimeline());
</script>

<style lang="scss" scoped>
.grid { display: flex; flex-wrap: wrap; padding: 12rpx; }
.grid-item { width: 33.33%; display: flex; flex-direction: column; align-items: center; gap: 8rpx; padding: 26rpx 0; }
.gi-icon { font-size: 52rpx; }
.gi-name { font-size: 26rpx; color: #1e293b; font-weight: 600; }
.gi-desc { font-size: 20rpx; color: #94a3b8; }
</style>
