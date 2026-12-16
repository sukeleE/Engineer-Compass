<template>
  <view class="v2-page profile-page">
    <AppHeader title="我的" :inline-actions="true" :message-first="true">
      <template #copy-extra>
        <view class="profile-header-context">{{ profileSummary }}</view>
      </template>
      <template #action>
        <button class="profile-header-action" @click="loggedIn ? openAccount() : goLogin()">
          {{ loggedIn ? '设置' : '登录' }}
        </button>
      </template>
    </AppHeader>

    <view class="v2-profile-hero profile-hero">
      <view class="v2-avatar profile-avatar">
        <image
          v-if="loggedIn && auth.user?.avatar"
          :src="auth.user.avatar"
          mode="aspectFill"
        />
        <text v-else>{{ avatarText }}</text>
      </view>
      <view class="profile-identity">
        <view class="v2-profile-name">{{ displayName }}</view>
        <view class="profile-status">
          <StatusPill :label="loggedIn ? '已登录' : '未登录'" :tone="loggedIn ? 'green' : 'neutral'" />
          <StatusPill
            :label="realNameReady ? '已实名' : '未实名'"
            :tone="realNameReady ? 'blue' : 'orange'"
          />
          <StatusPill
            :label="phoneBound ? '已绑定手机' : '未绑定手机'"
            :tone="phoneBound ? 'neutral' : 'orange'"
          />
        </view>
        <view class="v2-profile-meta">{{ profileSummary }}</view>
      </view>
      <button v-if="!loggedIn" class="profile-login" @click="goLogin">登录</button>
      <button v-else class="profile-settings" @click="openAccount()">账号设置</button>
    </view>

    <button v-if="loggedIn && !realNameReady" class="profile-upgrade" @click="openRealNameSettings">
      <view class="profile-upgrade-mark">!</view>
      <view class="profile-upgrade-copy">
        <text class="profile-upgrade-title">完成实名，解锁资源服务</text>
        <text class="profile-upgrade-text">资源预约、报销和采购需要填写真实姓名。</text>
      </view>
      <text class="profile-upgrade-arrow app-chevron right"></text>
    </button>

    <view v-if="!loggedIn" class="profile-guest">
      <view>
        <view class="profile-guest-title">登录后同步你的个人数据</view>
        <view class="profile-guest-text">消息、实名、联系方式和推荐偏好会与账号绑定。</view>
      </view>
      <button class="v2-button v2-button-primary" @click="goLogin">登录</button>
    </view>

    <view v-if="loggedIn" class="v2-section">
      <SectionHeading title="个人档案" note="资料、身份与联系方式" tone="ink" />
      <view class="module-grid">
        <ModuleTile title="个人资料" icon="members" @select="openProfileSettings" />
        <ModuleTile
          title="实名与学号"
          :badge="realNameReady ? '已完成' : '待完成'"
          icon="admin"
          tone="orange"
          @select="openRealNameSettings"
        />
        <ModuleTile title="联系方式" icon="notice" tone="green" @select="openContactSettings" />
        <ModuleTile title="隐私与协议" icon="files" tone="green" @select="openPrivacy" />
      </view>
    </view>

    <view class="v2-section">
      <SectionHeading title="竞赛推荐" note="推荐依据可随时调整" tone="blue" />
      <button class="preference-summary" @click="openPreferenceSettings">
        <view class="preference-summary-main">
          <view class="preference-summary-title">竞赛推荐偏好</view>
          <view class="preference-summary-value">{{ preferenceSummary }}</view>
        </view>
        <view class="preference-summary-action">
          <text>调整</text>
          <text class="preference-summary-arrow app-chevron right"></text>
        </view>
      </button>
    </view>

    <view class="v2-section">
      <SectionHeading title="应用与服务" note="提醒、更新与帮助" tone="green" />
      <view class="settings-list">
        <button class="settings-row" @click="openNotificationSettings">
          <image src="/static/icons/modules/notice.png" mode="aspectFit" />
          <view class="settings-row-copy">
            <text class="settings-row-title">通知设置</text>
            <text class="settings-row-desc">{{ notificationSettingsDesc }}</text>
          </view>
          <text class="settings-row-value">{{ appNotifyEnabled ? '已开启' : '已关闭' }}</text>
          <text class="settings-row-arrow app-chevron right"></text>
        </button>
        <button class="settings-row" @click="handleVersionAction">
          <image src="/static/icons/modules/admin.png" mode="aspectFit" />
          <view class="settings-row-copy">
            <text class="settings-row-title">{{ versionActionTitle }}</text>
            <text class="settings-row-desc">{{ versionActionDesc }}</text>
          </view>
          <text class="settings-row-value">v{{ appVersion }}</text>
          <text class="settings-row-arrow app-chevron right"></text>
        </button>
        <button class="settings-row" @click="openManual">
          <image src="/static/icons/modules/help.png" mode="aspectFit" />
          <view class="settings-row-copy">
            <text class="settings-row-title">使用说明书</text>
            <text class="settings-row-desc">功能说明与操作教程</text>
          </view>
          <text class="settings-row-arrow app-chevron right"></text>
        </button>
        <button class="settings-row" @click="openFeedback">
          <image src="/static/icons/modules/feedback.png" mode="aspectFit" />
          <view class="settings-row-copy">
            <text class="settings-row-title">意见反馈</text>
            <text class="settings-row-desc">报告问题或提出建议</text>
          </view>
          <text class="settings-row-arrow app-chevron right"></text>
        </button>
      </view>
    </view>

    <view v-if="loggedIn" class="v2-block">
      <button class="v2-button v2-button-secondary v2-button-block" @click="logout">
        退出登录
      </button>
    </view>

    <view class="profile-legal">
      <text>工科竞赛助手 · v{{ appVersion }}</text>
      <text>App 备案：赣ICP备2026021386号-3A</text>
      <text>网站备案：赣ICP备2026021386号-1</text>
    </view>

    <view v-if="preferenceOpen" class="v2-sheet-mask" @click="preferenceOpen = false">
      <view class="v2-sheet profile-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">竞赛推荐偏好</view>
            <view class="profile-sheet-note">用于匹配竞赛难度、方向和每周计划强度</view>
          </view>
          <button class="v2-sheet-close" @click="preferenceOpen = false">×</button>
        </view>
        <scroll-view scroll-y class="profile-sheet-scroll">
          <text class="v2-form-label">专业</text>
          <input
            v-model="form.major"
            class="v2-input"
            maxlength="30"
            placeholder="例如：自动化、软件工程"
            placeholder-class="v2-search-placeholder"
          />

          <text class="v2-form-label">年级</text>
          <picker :range="gradeOptions" :value="gradeIndex" @change="onGradeChange">
            <view class="v2-picker-value" :class="{ placeholder: !form.grade }">
              {{ form.grade || '请选择年级' }}
            </view>
          </picker>

          <text class="v2-form-label">感兴趣的方向</text>
          <view class="v2-choice-row">
            <button
              v-for="interest in interestOptions"
              :key="interest.key"
              class="v2-choice"
              :class="{ active: form.interests.includes(interest.key) }"
              @click="toggleInterest(interest.key)"
            >
              {{ interest.label }}
            </button>
          </view>

          <text class="v2-form-label">每周可投入时间</text>
          <view class="v2-choice-row">
            <button
              v-for="hours in [4, 6, 8, 10]"
              :key="hours"
              class="v2-choice"
              :class="{ active: Number(form.weeklyHours) === hours }"
              @click="form.weeklyHours = hours"
            >
              {{ hours }} 小时
            </button>
          </view>

          <button class="v2-button v2-button-primary v2-button-block profile-save" @click="savePreferences">
            保存推荐偏好
          </button>
        </scroll-view>
      </view>
    </view>

    <view v-if="notificationOpen" class="v2-sheet-mask" @click="notificationOpen = false">
      <view class="v2-sheet profile-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">通知设置</view>
            <view class="profile-sheet-note">{{ notificationSheetNote }}</view>
          </view>
          <button class="v2-sheet-close" @click="notificationOpen = false">×</button>
        </view>
        <view class="notify-row">
          <view class="notify-copy">
            <text class="notify-title">新消息提醒</text>
            <text class="notify-desc">收到评论、审批、私信或系统通知时提示</text>
          </view>
          <switch :checked="appNotifyEnabled" color="#16836b" @change="onNotifyToggle" />
        </view>
        <button
          v-if="appNotifyEnabled && canTestNotification"
          class="v2-button v2-button-secondary v2-button-block notify-test"
          :disabled="notifyTesting"
          @click="onTestNotification"
        >
          {{ notifyTesting ? '正在发送…' : '发送测试通知' }}
        </button>
        <button
          v-if="miniProgram"
          class="v2-button v2-button-secondary v2-button-block notify-test"
          @click="openMiniSubscribe"
        >
          开启微信服务通知
        </button>
        <text class="notify-note">{{ notificationFooterNote }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onLoad, onShow, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import AppHeader from '../../components/AppHeader.vue';
import ModuleTile from '../../components/ModuleTile.vue';
import SectionHeading from '../../components/SectionHeading.vue';
import StatusPill from '../../components/StatusPill.vue';
import { auth, clearAuth, isLoggedIn } from '../../utils/auth.js';
import { api } from '../../utils/api.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';
import {
  GRADE_OPTIONS,
  INTEREST_OPTIONS,
  loadProfile,
  saveProfile as persistProfile,
} from '../../utils/mobileV2.js';
import {
  getAppNotificationEnabled,
  refreshAppNotificationUnread,
  resetAppNotificationState,
  setAppNotificationEnabled,
  testAppNotification,
} from '../../utils/appNotifications.js';
import { checkForAndroidUpdate, getCurrentAppVersion } from '../../utils/appUpdate.js';
import { isAndroidApp, isH5Runtime, isIOSApp, isMiniProgram } from '../../utils/platform.js';
import { hasSubscribeConfig, loadSubscribeConfig, requestSubscribe } from '../../utils/subscribe.js';

const gradeOptions = GRADE_OPTIONS;
const interestOptions = INTEREST_OPTIONS;
const form = reactive(loadProfile());
const appNotifyEnabled = ref(getAppNotificationEnabled());
const notifyTesting = ref(false);
const preferenceOpen = ref(false);
const notificationOpen = ref(false);
const unreadTotal = ref(0);
const appVersion = getCurrentAppVersion().versionName;
const canTestNotification = isAndroidApp();
const miniProgram = isMiniProgram();
const versionActionTitle = miniProgram
  ? '小程序版本'
  : (isH5Runtime() ? '当前网页版本' : '检查更新');
const versionActionDesc = miniProgram
  ? '微信会随发布版本自动更新'
  : (isIOSApp() ? '通过 App Store 或 TestFlight 更新' : '检查当前版本与可用更新');
const notificationSettingsDesc = miniProgram
  ? '站内提醒与微信服务通知'
  : (isH5Runtime() ? '站内提醒与未读角标' : '系统提醒、测试通知与角标');
const notificationSheetNote = miniProgram
  ? '控制站内提醒，并授权微信服务通知'
  : (isH5Runtime() ? '控制站内提醒与未读角标' : '控制 App 内系统提醒与角标');
const notificationFooterNote = miniProgram
  ? '微信服务通知需要你主动授权；未授权时仍可在小程序消息中心查看未读消息。'
  : 'App 在前台或重新打开时检查新消息；关闭后仅保留消息中心红点。';
const loggedIn = computed(() => isLoggedIn() && !!auth.user);
const realNameReady = computed(() => Boolean(auth.user?.real_name));
const phoneBound = computed(() => Boolean(auth.user?.phone || auth.user?.mobile));

const gradeIndex = computed(() => {
  const index = gradeOptions.indexOf(form.grade);
  return index >= 0 ? index : 0;
});

const displayName = computed(() => auth.user?.nickname || auth.user?.username || '未登录');
const avatarText = computed(() => {
  if (!loggedIn.value) return '访';
  return String(auth.user?.nickname || auth.user?.username || '用').slice(0, 1).toUpperCase();
});

const profileSummary = computed(() => {
  const parts = [];
  if (form.major) parts.push(form.major);
  if (form.grade) parts.push(form.grade);
  parts.push(`每周 ${form.weeklyHours} 小时`);
  return parts.join(' · ');
});
const preferenceSummary = computed(() => {
  const parts = [
    form.major || '专业待填写',
    form.grade || '年级待选择',
    `每周 ${form.weeklyHours} 小时`,
  ];
  if (form.interests.length) parts.push(`${form.interests.length} 个方向`);
  return parts.join(' · ');
});
const unreadBadge = computed(() => {
  if (!unreadTotal.value) return '';
  return unreadTotal.value > 99 ? '99+' : String(unreadTotal.value);
});

function hydrateForm() {
  const saved = loadProfile();
  form.major = saved.major;
  form.grade = saved.grade;
  form.interests = Array.isArray(saved.interests) ? [...saved.interests] : [];
  form.weeklyHours = Number(saved.weeklyHours) || 6;
  form.skillLevel = saved.skillLevel || 'zero';
}

function onGradeChange(event) {
  form.grade = gradeOptions[Number(event.detail.value)] || '';
}

function toggleInterest(key) {
  const index = form.interests.indexOf(key);
  if (index >= 0) {
    form.interests.splice(index, 1);
  } else {
    form.interests.push(key);
  }
}

function savePreferences() {
  persistProfile({
    major: form.major.trim(),
    grade: form.grade,
    interests: [...form.interests],
    weeklyHours: Number(form.weeklyHours) || 6,
    skillLevel: form.skillLevel,
  });
  uni.showToast({ title: '推荐偏好已保存', icon: 'success' });
  preferenceOpen.value = false;
}

function goLogin() {
  uni.navigateTo({
    url: `/pages/login/main?redirect=${encodeURIComponent('/pages/profile/main')}`,
  });
}

function openAccount(focus = '') {
  if (!loggedIn.value) return goLogin();
  const query = focus ? `?focus=${encodeURIComponent(focus)}` : '';
  uni.navigateTo({ url: `/pages/me/main${query}` });
}

function openProfileSettings() {
  openAccount('profile');
}

function openRealNameSettings() {
  openAccount('realname');
}

function openContactSettings() {
  openAccount('contact');
}

function openPreferenceSettings() {
  preferenceOpen.value = true;
}

function openNotificationSettings() {
  if (!loggedIn.value) return goLogin();
  appNotifyEnabled.value = getAppNotificationEnabled();
  notificationOpen.value = true;
}

function openPrivacy() {
  uni.navigateTo({ url: '/pages/privacy-consent/main' });
}

function openNotifications() {
  uni.navigateTo({ url: '/packageSocial/pages/notifications/main' });
}

function openFriends() {
  uni.navigateTo({ url: '/packageSocial/pages/friends/main' });
}

function openManual() {
  uni.navigateTo({ url: '/packageHelp/pages/home/main' });
}

function openFeedback() {
  uni.navigateTo({ url: '/packageSocial/pages/feedback/main' });
}

function openMiniSubscribe() {
  if (!hasSubscribeConfig()) {
    loadSubscribeConfig(true).then(() => {
      uni.showToast({
        title: hasSubscribeConfig() ? '请再点一次开启订阅' : '后台尚未配置订阅模板',
        icon: 'none',
      });
    });
    return;
  }
  requestSubscribe(undefined, { silent: false });
}

function handleVersionAction() {
  if (miniProgram) {
    uni.showModal({
      title: '小程序版本',
      content: `当前版本 v${appVersion}\n\n微信小程序会随正式发布自动更新。如仍显示旧页面，可删除小程序后重新搜索打开。`,
      showCancel: false,
      confirmText: '知道了',
    });
    return;
  }
  if (isH5Runtime()) {
    uni.showToast({ title: `当前网页版本 v${appVersion}`, icon: 'none' });
    return;
  }
  checkUpdate();
}

function checkUpdate() {
  checkForAndroidUpdate({ manual: true }).catch(() => {});
}

function onNotifyToggle(event) {
  const enabled = !!event.detail.value;
  appNotifyEnabled.value = enabled;
  setAppNotificationEnabled(enabled);
  uni.showToast({
    title: enabled ? '已开启新消息提醒' : '已关闭新消息提醒',
    icon: 'none',
  });
}

async function onTestNotification() {
  if (notifyTesting.value) return;
  notifyTesting.value = true;
  try {
    const result = await testAppNotification();
    uni.showToast({
      title: result.ok ? '测试通知已发送' : (result.error || '通知发送失败'),
      icon: result.ok ? 'success' : 'none',
      duration: 3000,
    });
  } finally {
    notifyTesting.value = false;
  }
}

function logout() {
  uni.showModal({
    title: '退出登录',
    content: '确认退出当前账号吗？',
    success: async (result) => {
      if (!result.confirm) return;
      try {
        await api.logout();
      } catch {
        // local logout still proceeds
      }
      clearAuth();
      resetAppNotificationState();
      uni.showToast({ title: '已退出登录', icon: 'success' });
    },
  });
}

onLoad((options = {}) => {
  if (options.sheet === 'notifications') notificationOpen.value = true;
  if (options.sheet === 'preferences') preferenceOpen.value = true;
});

onShow(() => {
  enableShareMenu();
  hydrateForm();
  appNotifyEnabled.value = getAppNotificationEnabled();
  if (loggedIn.value) refreshAppNotificationUnread().then((total) => {
    unreadTotal.value = Number(total) || 0;
  });
});

onShareAppMessage(() => shareApp({
  path: '/pages/home/main',
  title: '工科竞赛助手｜找到适合你的竞赛',
}));

onShareTimeline(() => shareTimeline({
  title: '工科竞赛助手｜找到适合你的竞赛',
}));
</script>

<style lang="scss" scoped>
.profile-page {
  padding-top: 18rpx;
}

.profile-hero {
  padding: 22rpx;
  border-radius: 16rpx;
  background: #172033;
  color: #ffffff;
}

.profile-avatar {
  overflow: hidden;
  background: #ffffff;
  color: #172033;
}

.profile-avatar image {
  width: 100%;
  height: 100%;
}

.profile-legal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
  padding: 30rpx 20rpx 12rpx;
  color: #98a1b0;
  font-size: 18rpx;
  line-height: 1.5;
  text-align: center;
}

.profile-identity {
  min-width: 0;
  flex: 1;
}

.profile-hero .v2-profile-name {
  color: #ffffff;
}

.profile-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7rpx;
  margin-top: 10rpx;
}

.profile-hero .v2-profile-meta {
  margin-top: 9rpx;
  color: rgba(255, 255, 255, 0.62);
}

.profile-login {
  min-height: 64rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 10rpx;
  background: #ffffff;
  color: #172033;
  font-size: 22rpx;
  font-weight: 750;
}

.profile-login::after {
  border: 0;
}

.profile-settings {
  min-height: 64rpx;
  margin: 0;
  padding: 0 20rpx;
  border-radius: 10rpx;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 750;
}

.profile-settings::after {
  border: 0;
}

.profile-upgrade {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin: 16rpx 0 0;
  padding: 17rpx 18rpx;
  border: 1rpx solid #efd3ad;
  border-radius: 14rpx;
  background: #fff6e8;
  text-align: left;
}

.profile-upgrade::after {
  border: 0;
}

.profile-upgrade-mark {
  width: 42rpx;
  height: 42rpx;
  flex: 0 0 42rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #c87524;
  color: #ffffff;
  font-size: 22rpx;
  font-weight: 850;
}

.profile-upgrade-copy {
  min-width: 0;
  flex: 1;
}

.profile-upgrade-title {
  display: block;
  color: #6f4318;
  font-size: 23rpx;
  font-weight: 800;
}

.profile-upgrade-text {
  display: block;
  margin-top: 4rpx;
  color: #8b6744;
  font-size: 19rpx;
  line-height: 1.5;
}

.profile-upgrade-arrow {
  color: #a57341;
  font-size: 30rpx;
}

.profile-guest {
  display: flex;
  align-items: center;
  gap: 18rpx;
  margin-top: 16rpx;
  padding: 18rpx;
  border-radius: 14rpx;
  border: 1rpx solid #dbe5ee;
  background: #ffffff;
}

.profile-guest > view {
  min-width: 0;
  flex: 1;
}

.profile-guest-title {
  color: #172033;
  font-size: 23rpx;
  font-weight: 800;
}

.profile-guest-text {
  margin-top: 5rpx;
  color: #687386;
  font-size: 19rpx;
  line-height: 1.5;
}

.profile-guest .v2-button {
  min-height: 64rpx;
  padding: 0 20rpx;
  font-size: 21rpx;
}

.preference-summary {
  width: 100%;
  min-height: 100rpx;
  display: flex;
  align-items: center;
  gap: 18rpx;
  margin: 0;
  padding: 18rpx 20rpx;
  border: 1rpx solid #dbe5ee;
  border-radius: 14rpx;
  background: #ffffff;
  text-align: left;
}

.preference-summary::after {
  border: 0;
}

.preference-summary-main {
  min-width: 0;
  flex: 1;
}

.preference-summary-title {
  color: #172033;
  font-size: 24rpx;
  font-weight: 800;
}

.preference-summary-value {
  margin-top: 7rpx;
  overflow: hidden;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preference-summary-action {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 5rpx;
  color: #244f9e;
  font-size: 21rpx;
  font-weight: 750;
}

.preference-summary-arrow {
  color: #8a94a3;
  font-size: 27rpx;
  font-weight: 500;
}

.settings-list {
  overflow: hidden;
  border: 1rpx solid #e2e7ee;
  border-radius: 14rpx;
  background: #ffffff;
}

.settings-row {
  width: 100%;
  min-height: 96rpx;
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin: 0;
  padding: 14rpx 18rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  border-radius: 0;
  background: #ffffff;
  text-align: left;
}

.settings-row:first-child {
  border-top: 0;
}

.settings-row::after {
  border: 0;
}

.settings-row image {
  width: 38rpx;
  height: 38rpx;
  flex: 0 0 38rpx;
}

.settings-row-copy {
  min-width: 0;
  flex: 1;
}

.settings-row-title {
  display: block;
  color: #172033;
  font-size: 23rpx;
  font-weight: 750;
}

.settings-row-desc {
  display: block;
  margin-top: 4rpx;
  color: #8a94a3;
  font-size: 18rpx;
  line-height: 1.45;
}

.settings-row-value {
  flex: 0 0 auto;
  color: #687386;
  font-size: 19rpx;
}

.settings-row-arrow {
  flex: 0 0 auto;
  color: #a0a8b4;
  font-size: 26rpx;
}

.profile-sheet {
  max-height: 88vh;
}

.profile-sheet-note {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.45;
}

.profile-sheet-scroll {
  max-height: 64vh;
}

.profile-save {
  margin-top: 28rpx;
}
.notify-settings {
  margin-top: 14rpx;
}
.notify-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
}
.notify-copy {
  min-width: 0;
  flex: 1;
}
.notify-title {
  display: block;
  color: #172033;
  font-size: 24rpx;
  font-weight: 750;
}
.notify-desc {
  display: block;
  margin-top: 4rpx;
  color: #687386;
  font-size: 19rpx;
  line-height: 1.5;
}
.notify-note {
  display: block;
  margin-top: 12rpx;
  padding-top: 12rpx;
  border-top: 1rpx solid #edf0f4;
  color: #8a94a3;
  font-size: 18rpx;
  line-height: 1.55;
}
.notify-test {
  min-height: 66rpx;
  margin-top: 14rpx;
  font-size: 21rpx;
}

.profile-header-context {
  margin-top: 7rpx;
  overflow: hidden;
  color: #687386;
  font-size: 21rpx;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-header-action {
  display: flex;
  width: 100%;
  height: 62rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 18rpx;
  background: #172033;
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 720;
}

.profile-header-action::after {
  border: 0;
}
</style>
