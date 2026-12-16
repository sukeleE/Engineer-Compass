<template>
  <view class="app-header" :class="{ 'with-inline-actions': inlineActions, 'message-first': messageFirst }">
    <view class="header-main">
      <view class="header-copy" :class="{ branded: brand }" style="display:flex;align-items:center;gap:16rpx;min-width:0;">
        <image
          v-if="brand"
          class="header-brand-icon"
          src="/static/app-icons/icon-96.png"
          mode="aspectFill"
          style="width:68rpx;height:68rpx;flex:0 0 68rpx;border-radius:18rpx;"
        />
        <view class="header-text">
          <view class="header-title" :class="{ brand: brand }">
            {{ brand ? '工科竞赛助手' : title }}
          </view>
          <view v-if="subtitle" class="header-subtitle">{{ subtitle }}</view>
          <slot name="copy-extra"></slot>
        </view>
      </view>

      <view class="header-side">
        <view class="header-userbar" style="display:flex;align-items:center;justify-content:flex-end;gap:16rpx;">
          <button class="header-user" type="button" aria-label="个人中心" style="display:flex;align-items:center;flex:0 0 auto;margin:0;padding:0;background:transparent;border:0;" @click="openProfile">
            <view class="header-avatar" style="width:44rpx;height:44rpx;flex:0 0 44rpx;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:50%;background:#172033;color:#fff;">
              <image
                v-if="userAvatar && !avatarBroken"
                :src="userAvatar"
                class="header-avatar-image"
                mode="aspectFill"
                style="width:100%;height:100%;"
                @error="avatarBroken = true"
              />
              <text v-else>{{ userInitial }}</text>
            </view>
          </button>

          <button class="header-message" type="button" aria-label="消息通知" style="position:relative;flex:0 0 auto;height:44rpx;display:flex;align-items:center;gap:8rpx;margin:0;padding:0 14rpx;border:0;border-radius:999rpx;background:#e9f0ff;color:#244f9e;" @click="openNotifications">
            <view class="bell-icon" aria-hidden="true">
              <view class="bell-body"></view>
              <view class="bell-clapper"></view>
            </view>
            <text class="header-message-label">消息</text>
            <text v-if="unread > 0" class="header-badge">{{ unread > 99 ? '99+' : unread }}</text>
          </button>
        </view>
        <view class="header-page-action">
          <slot name="action"></slot>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { api } from '../utils/api.js';
import { auth, isLoggedIn } from '../utils/auth.js';
import { startAppNotificationWatcher } from '../utils/appNotifications.js';

const props = defineProps({
  title: { type: String, default: '工科竞赛助手' },
  subtitle: { type: String, default: '' },
  brand: { type: Boolean, default: false },
  inlineActions: { type: Boolean, default: false },
  messageFirst: { type: Boolean, default: false },
});

const unread = ref(0);
const avatarBroken = ref(false);

const userAvatar = computed(() => auth.user?.avatar || '');
const userInitial = computed(() => {
  if (!isLoggedIn()) return '访';
  return String(auth.user?.nickname || auth.user?.username || '用').slice(0, 1).toUpperCase();
});
watch(() => auth.user?.avatar, () => {
  avatarBroken.value = false;
});

async function loadUnread() {
  if (!isLoggedIn()) {
    unread.value = 0;
    return;
  }
  try {
    const result = await api.unreadCount();
    unread.value = Number(result.total || result.count || result.unread || 0);
  } catch {
    unread.value = 0;
  }
}

function openNotifications() {
  if (!isLoggedIn()) {
    uni.navigateTo({
      url: `/pages/login/main?redirect=${encodeURIComponent('/packageSocial/pages/notifications/main')}`,
    });
    return;
  }
  uni.navigateTo({ url: '/packageSocial/pages/notifications/main' });
}

function openProfile() {
  uni.navigateTo({ url: '/pages/profile/main' });
}

function onUnreadEvent(total) {
  unread.value = Number(total) || 0;
}

onMounted(() => {
  loadUnread();
  startAppNotificationWatcher();
  uni.$on('notification:unread', onUnreadEvent);
});
onUnmounted(() => {
  uni.$off('notification:unread', onUnreadEvent);
});
</script>

<style lang="scss" scoped>
.app-header {
  display: block;
  padding: calc(var(--status-bar-height) + 10rpx) 0 20rpx;
}

.header-main {
  display: block;
}

.header-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.header-page-action {
  width: 100%;
  margin-top: 12rpx;
}

.header-page-action:empty {
  display: none;
}

.app-header.with-inline-actions .header-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
}

.app-header.with-inline-actions .header-copy {
  flex: 1;
  padding-top: 4rpx;
}

.app-header.with-inline-actions .header-side {
  width: 164rpx;
  flex: 0 0 164rpx;
}

.app-header.with-inline-actions .header-userbar {
  width: 100%;
  margin-top: 0;
  padding: 0;
}

.app-header.message-first .header-userbar {
  flex-direction: row-reverse;
}

.header-copy {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.header-brand-icon {
  width: 68rpx;
  height: 68rpx;
  flex: 0 0 68rpx;
  border-radius: 18rpx;
  background: #172033;
}

.header-text {
  min-width: 0;
  flex: 1;
}

.header-title {
  color: #172033;
  font-size: 42rpx;
  font-weight: 800;
  line-height: 1.2;
}

.header-title.brand {
  font-size: 40rpx;
}

.header-subtitle {
  margin-top: 3rpx;
  color: #687386;
  font-size: 23rpx;
  line-height: 1.45;
}

.header-userbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16rpx;
  margin-top: 6rpx;
  padding: 0 4rpx;
}

.header-user {
  min-width: 0;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin: 0;
  padding: 0;
  background: transparent;
  border: 0;
  text-align: left;
}

.header-user::after,
.header-message::after {
  border: 0;
}

.header-avatar {
  width: 44rpx;
  height: 44rpx;
  flex: 0 0 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: #172033;
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 800;
}

.header-message {
  position: relative;
  flex: 0 0 auto;
  height: 44rpx;
  display: flex;
  align-items: center;
  gap: 8rpx;
  margin: 0;
  padding: 0 14rpx;
  border: 0;
  border-radius: 999rpx;
  background: #e9f0ff;
  color: #244f9e;
  font-size: 19rpx;
  font-weight: 750;
}

.header-avatar-image {
  width: 100%;
  height: 100%;
}

.header-message .bell-body {
  border-color: #244f9e;
}

.header-message .bell-body::after,
.header-message .bell-clapper {
  background-color: #244f9e;
}

.header-message-label {
  line-height: 1;
}

.bell-icon {
  position: relative;
  width: 28rpx;
  height: 30rpx;
}

.bell-body {
  position: absolute;
  left: 3rpx;
  top: 2rpx;
  width: 22rpx;
  height: 20rpx;
  box-sizing: border-box;
  border: 3rpx solid #3e4859;
  border-bottom: 0;
  border-radius: 12rpx 12rpx 5rpx 5rpx;
}

.bell-body::after {
  content: '';
  position: absolute;
  left: -5rpx;
  right: -5rpx;
  bottom: -3rpx;
  height: 3rpx;
  border-radius: 3rpx;
  background: #3e4859;
}

.bell-clapper {
  position: absolute;
  left: 11rpx;
  bottom: 0;
  width: 7rpx;
  height: 7rpx;
  border-radius: 50%;
  background: #3e4859;
}

.header-badge {
  position: absolute;
  top: -5rpx;
  right: -3rpx;
  min-width: 27rpx;
  height: 27rpx;
  padding: 0 6rpx;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2rpx solid #f4f6f9;
  border-radius: 999rpx;
  background: #d95446;
  color: #ffffff;
  font-size: 16rpx;
  font-weight: 700;
}

/* #ifdef MP-WEIXIN */
.app-header {
  padding-top: calc(var(--status-bar-height) + 22rpx);
}

.app-header .header-userbar {
  margin-top: 6rpx;
}
/* #endif */

</style>
