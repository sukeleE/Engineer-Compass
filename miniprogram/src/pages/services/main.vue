<template>
  <view class="v2-page custom-nav">
    <AppHeader title="服务" :inline-actions="true" :message-first="true">
      <template #copy-extra>
        <view class="services-context">{{ serviceContext }}</view>
      </template>
      <template #action>
        <button class="services-header-action" @click="scanResource">扫码</button>
      </template>
    </AppHeader>

    <view v-if="!loggedIn" class="services-alert blue" @click="openLogin">
      <view class="services-alert-copy">
        <text class="services-alert-title">登录后同步服务进度</text>
        <text class="services-alert-text">资源库、消息与团队运营记录会与账号绑定</text>
      </view>
      <view class="services-alert-action">
        <text>去登录</text>
        <text class="app-chevron right sm"></text>
      </view>
    </view>

    <view v-else-if="!realNameReady" class="services-alert amber" @click="openRealName">
      <view class="services-alert-copy">
        <text class="services-alert-title">实名后解锁运营服务</text>
        <text class="services-alert-text">报销、采购和资源预约需要填写真实姓名</text>
      </view>
      <view class="services-alert-action">
        <text>去实名</text>
        <text class="app-chevron right sm"></text>
      </view>
    </view>

    <AppPromoTag />

    <view class="v2-section">
      <SectionHeading title="常用服务" note="高频操作直接进入" tone="red" />
      <view class="module-grid">
        <ModuleTile
          title="扫码使用"
          description="预约、借用或临时使用"
          icon="scan"
          tone="green"
          featured
          @select="scanResource"
        />
        <ModuleTile
          title="报销整理"
          description="票据与费用归档"
          icon="expense"
          tone="orange"
          :badge="realNameReady ? '' : '需实名'"
          @select="openExpense"
        />
        <ModuleTile
          title="物料采购"
          description="申请与采购记录"
          icon="purchase"
          :badge="realNameReady ? '' : '需实名'"
          @select="openPurchase"
        />
        <ModuleTile
          title="资源预约"
          description="场地与设备时段"
          icon="booking"
          tone="green"
          :badge="realNameReady ? '' : '需实名'"
          @select="openBooking"
        />
      </view>
    </view>

    <view class="v2-section">
      <SectionHeading title="内容与协作" note="资源、荣誉与同学沟通" tone="blue" />
      <view class="services-card-grid">
        <button class="services-card wide" @click="openShare">
          <view class="services-card-mark">享</view>
          <view class="services-card-copy">
            <text class="services-card-title">资源分享</text>
            <text class="services-card-desc">项目、教程与资料</text>
          </view>
          <text class="services-card-arrow app-chevron right"></text>
        </button>
        <button class="services-card" @click="openLibrary">
          <view class="services-card-mark green">库</view>
          <view class="services-card-copy">
            <text class="services-card-title">个人资源库</text>
            <text class="services-card-desc">文件、下载与分享</text>
          </view>
          <text class="services-card-arrow app-chevron right"></text>
        </button>
        <button class="services-card" @click="openHonor">
          <view class="services-card-mark amber">誉</view>
          <view class="services-card-copy">
            <text class="services-card-title">荣誉墙</text>
            <text class="services-card-desc">获奖记录与团队风采</text>
          </view>
          <text class="services-card-arrow app-chevron right"></text>
        </button>
        <button class="services-card" @click="openFriends">
          <view class="services-card-mark coral">聊</view>
          <view class="services-card-copy">
            <text class="services-card-title">好友与私信</text>
            <text class="services-card-desc">同学协作与沟通</text>
          </view>
          <text class="services-card-arrow app-chevron right"></text>
        </button>
      </view>
    </view>

    <view class="v2-section">
      <SectionHeading title="支持与帮助" note="说明、反馈与版本信息" tone="green" />
      <view class="services-list">
        <button class="services-row" @click="openHelp">
          <view class="services-row-mark">?</view>
          <view class="services-row-copy">
            <text class="services-row-title">使用说明书</text>
            <text class="services-row-desc">功能说明与操作教程</text>
          </view>
          <text class="services-row-arrow app-chevron right"></text>
        </button>
        <button class="services-row" @click="openFeedback">
          <view class="services-row-mark amber">!</view>
          <view class="services-row-copy">
            <text class="services-row-title">意见反馈</text>
            <text class="services-row-desc">报告问题或提出建议</text>
          </view>
          <text class="services-row-arrow app-chevron right"></text>
        </button>
      </view>
    </view>

    <view v-if="isAdmin" class="v2-section">
      <SectionHeading title="管理工具" note="仅管理员可用" tone="ink" />
      <button class="services-row services-admin-row" @click="openAdmin">
        <view class="services-row-mark coral">管</view>
        <view class="services-row-copy">
          <text class="services-row-title">轻量审核端</text>
          <text class="services-row-desc">竞赛收录、用户与公告管理</text>
        </view>
        <text class="services-row-arrow app-chevron right"></text>
      </button>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue';
import { onShareAppMessage, onShareTimeline, onShow } from '@dcloudio/uni-app';
import AppHeader from '../../components/AppHeader.vue';
import AppPromoTag from '../../components/AppPromoTag.vue';
import ModuleTile from '../../components/ModuleTile.vue';
import SectionHeading from '../../components/SectionHeading.vue';
import { auth, isLoggedIn } from '../../utils/auth.js';
import { ensureLogin } from '../../utils/guard.js';
import { openResourceScanner } from '../../utils/resourceScan.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';

const loggedIn = computed(() => isLoggedIn() && !!auth.user);
const realNameReady = computed(() => Boolean(auth.user?.real_name));
const isAdmin = computed(() => Boolean(auth.user?.is_admin));
const serviceContext = computed(() => {
  if (!loggedIn.value) return '登录后同步服务进度';
  if (!realNameReady.value) return '完成实名后解锁运营服务';
  return '日常运营、内容资产与协作工具';
});

function requireRealNameFeature() {
  if (!ensureLogin('该功能需要登录后使用')) return false;
  if (realNameReady.value) return true;
  uni.showModal({
    title: '需要实名认证',
    content: '该功能需要先填写真实姓名，是否前往设置？',
    confirmText: '去设置',
    success: (result) => {
      if (result.confirm) openRealName();
    },
  });
  return false;
}

function openLogin() {
  uni.navigateTo({
    url: `/pages/login/main?redirect=${encodeURIComponent('/pages/services/main')}`,
  });
}

function openRealName() {
  uni.navigateTo({ url: '/pages/me/main' });
}

function openExpense() {
  if (requireRealNameFeature()) uni.navigateTo({ url: '/packageOps/pages/expense/list' });
}

function openPurchase() {
  if (requireRealNameFeature()) uni.navigateTo({ url: '/packageOps/pages/purchase/list' });
}

function openBooking() {
  if (requireRealNameFeature()) uni.navigateTo({ url: '/packageOps/pages/booking/projects' });
}

function scanResource() {
  openResourceScanner('services');
}

function openShare() {
  uni.navigateTo({ url: '/packageShare/pages/posts/main' });
}

function openLibrary() {
  if (!ensureLogin('该功能需要登录后使用')) return;
  uni.navigateTo({ url: '/packageShare/pages/library/main' });
}

function openHonor() {
  uni.navigateTo({ url: '/packageShare/pages/honor/main' });
}

function openFriends() {
  if (!ensureLogin('该功能需要登录后使用')) return;
  uni.navigateTo({ url: '/packageSocial/pages/friends/main' });
}

function openHelp() {
  uni.navigateTo({ url: '/packageHelp/pages/home/main' });
}

function openFeedback() {
  uni.navigateTo({ url: '/packageSocial/pages/feedback/main' });
}

function openAdmin() {
  uni.navigateTo({ url: '/packageAdmin/pages/review/main' });
}

onShow(() => {
  enableShareMenu();
});

onShareAppMessage(() => shareApp({ path: '/pages/services/main' }));
onShareTimeline(() => shareTimeline());
</script>

<style lang="scss" scoped>
.services-context {
  margin-top: 7rpx;
  color: #687386;
  font-size: 21rpx;
  line-height: 1.4;
}

.services-header-action {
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

.services-header-action::after {
  border: 0;
}

.services-alert {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 18rpx 20rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
}

.services-alert.blue {
  border-color: #d8e2f8;
  background: #edf2ff;
}

.services-alert.amber {
  border-color: #efd8b5;
  background: #fff5e6;
}

.services-alert-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5rpx;
}

.services-alert-title {
  color: #172033;
  font-size: 23rpx;
  font-weight: 750;
}

.services-alert-text {
  color: #687386;
  font-size: 19rpx;
  line-height: 1.45;
}

.services-alert-action {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  color: #285fc7;
  font-size: 20rpx;
  font-weight: 700;
  white-space: nowrap;
}

.services-list {
  overflow: hidden;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #ffffff;
}

.services-row {
  display: flex;
  width: 100%;
  min-height: 96rpx;
  align-items: center;
  gap: 14rpx;
  margin: 0;
  padding: 16rpx 18rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #ffffff;
  text-align: left;
}

.services-row:first-child {
  border-top: 0;
}

.services-row::after {
  border: 0;
}

.services-row-mark {
  display: flex;
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  align-items: center;
  justify-content: center;
  border-radius: 12rpx;
  background: #edf2ff;
  color: #285fc7;
  font-size: 19rpx;
  font-weight: 720;
}

.services-row-mark.green {
  background: #eaf7f1;
  color: #17845b;
}

.services-row-mark.amber {
  background: #fff5e6;
  color: #d57a16;
}

.services-row-mark.coral {
  background: #fdeceb;
  color: #c84b45;
}

.services-row-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4rpx;
}

.services-row-title {
  color: #172033;
  font-size: 22rpx;
  font-weight: 700;
}

.services-row-desc {
  color: #7b8492;
  font-size: 18rpx;
}

.services-row-arrow {
  color: #9aa3b2;
  font-size: 28rpx;
}

.services-admin-row {
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
}

.services-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12rpx;
}

.services-card {
  display: flex;
  width: 100%;
  min-height: 126rpx;
  align-items: center;
  gap: 12rpx;
  margin: 0;
  padding: 16rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #ffffff;
  text-align: left;
}

.services-card.wide {
  grid-column: 1 / -1;
  min-height: 108rpx;
}

.services-card::after {
  border: 0;
}

.services-card-mark {
  display: flex;
  width: 52rpx;
  height: 52rpx;
  flex: 0 0 52rpx;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #edf2ff;
  color: #285fc7;
  font-size: 20rpx;
  font-weight: 720;
}

.services-card-mark.green {
  background: #eaf7f1;
  color: #17845b;
}

.services-card-mark.amber {
  background: #fff5e6;
  color: #d57a16;
}

.services-card-mark.coral {
  background: #fdeceb;
  color: #c84b45;
}

.services-card-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5rpx;
}

.services-card-title {
  color: #172033;
  font-size: 22rpx;
  font-weight: 720;
  line-height: 1.35;
}

.services-card-desc {
  color: #7b8492;
  font-size: 17rpx;
  line-height: 1.45;
}

.services-card-arrow {
  flex: 0 0 auto;
  color: #9aa3b2;
  font-size: 26rpx;
}
</style>
