<template>
  <!-- #ifndef APP-PLUS -->
  <view class="app-promo" :class="{ compact }">
    <view class="app-promo-head">
      <image class="app-promo-icon" src="/static/app-icons/icon-96.png" mode="aspectFit" />
      <view class="app-promo-copy">
        <view class="app-promo-kicker">Android App</view>
        <view class="app-promo-title">{{ title }}</view>
      </view>
      <view class="app-promo-badge">推荐</view>
    </view>
    <view class="app-promo-description">{{ description }}</view>
    <button class="app-promo-button" @click="download">
      <text>{{ downloadLabel }}</text>
      <text class="app-promo-arrow">↓</text>
    </button>
    <view class="app-promo-hint">{{ downloadHint }}</view>
  </view>
  <!-- #endif -->
</template>

<script setup>
import { openAndroidAppDownload } from '../utils/appDownload.js';

defineProps({
  title: {
    type: String,
    default: '扫码预约，用 App 随时跟进',
  },
  description: {
    type: String,
    default: '与网页账号互通，预约审批、资源状态和新消息提醒集中处理。',
  },
  compact: {
    type: Boolean,
    default: false,
  },
});

let downloadLabel = '下载 Android App';
let downloadHint = 'Android 安装包约 15 MB，可直接覆盖升级';

// #ifdef MP-WEIXIN
downloadLabel = '复制下载链接';
downloadHint = '微信内无法直接安装 APK，复制后在手机浏览器打开';
// #endif

// #ifdef H5
if (/MicroMessenger/i.test(window.navigator.userAgent)) {
  downloadLabel = '复制下载链接';
  downloadHint = '微信内无法直接安装 APK，复制后在手机浏览器打开';
}
// #endif

function download() {
  openAndroidAppDownload();
}
</script>

<style lang="scss" scoped>
.app-promo {
  position: relative;
  margin-top: 18rpx;
  padding: 22rpx;
  overflow: hidden;
  border-radius: 16rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.12);
  background: #16352f;
  color: #ffffff;
}

.app-promo.compact {
  padding: 18rpx;
}

.app-promo-head {
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.app-promo-icon {
  width: 66rpx;
  height: 66rpx;
  flex: 0 0 66rpx;
  border-radius: 14rpx;
  background: #ffffff;
}

.app-promo-copy {
  min-width: 0;
  flex: 1;
}

.app-promo-kicker {
  color: #8fd5c6;
  font-size: 18rpx;
  font-weight: 750;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.app-promo-title {
  margin-top: 5rpx;
  color: #ffffff;
  font-size: 28rpx;
  font-weight: 850;
  line-height: 1.4;
}

.app-promo-badge {
  flex: 0 0 auto;
  padding: 5rpx 12rpx;
  border-radius: 999rpx;
  background: #f4b860;
  color: #3d2a0e;
  font-size: 18rpx;
  font-weight: 800;
}

.app-promo-description {
  margin-top: 13rpx;
  color: rgba(255, 255, 255, 0.72);
  font-size: 21rpx;
  line-height: 1.6;
}

.app-promo-button {
  width: 100%;
  min-height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  margin: 17rpx 0 0;
  padding: 0 22rpx;
  border: 0;
  border-radius: 12rpx;
  background: #f4b860;
  color: #33220a;
  font-size: 23rpx;
  font-weight: 850;
  line-height: 1.2;
}

.app-promo-button::after {
  border: 0;
}

.app-promo-arrow {
  font-size: 24rpx;
}

.app-promo-hint {
  margin-top: 10rpx;
  color: rgba(255, 255, 255, 0.48);
  font-size: 18rpx;
  line-height: 1.5;
  text-align: center;
}
</style>
