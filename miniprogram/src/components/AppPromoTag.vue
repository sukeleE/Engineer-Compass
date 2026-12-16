<template>
  <!-- #ifndef APP-PLUS -->
  <view class="app-promo-tag" @click="openNotice">
    <image class="app-promo-tag-icon" src="/static/app-icons/icon-96.png" mode="aspectFill" />
    <text class="app-promo-tag-title">Android App</text>
    <text class="app-promo-tag-badge">推荐</text>
    <view class="app-promo-tag-action">
      <text>查看</text>
      <text class="app-chevron right sm"></text>
    </view>
  </view>
  <!-- #endif -->
</template>

<script setup>
import { showAppPromotionNotice } from '../utils/appPromotion.js';

function openNotice() {
  showAppPromotionNotice({ force: true });
}
</script>

<style lang="scss" scoped>
.app-promo-tag {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  margin-top: 14rpx;
  padding: 8rpx 14rpx 8rpx 8rpx;
  border: 1rpx solid #dfe5ee;
  border-radius: 999rpx;
  background: #ffffff;
}

.app-promo-tag-icon {
  width: 36rpx;
  height: 36rpx;
  flex: 0 0 36rpx;
  border-radius: 9rpx;
}

.app-promo-tag-title {
  color: #172033;
  font-size: 20rpx;
  font-weight: 800;
  line-height: 1;
}

.app-promo-tag-badge {
  padding: 3rpx 8rpx;
  border-radius: 999rpx;
  background: #fff0d6;
  color: #9a5a12;
  font-size: 16rpx;
  font-weight: 800;
  line-height: 1.2;
}

.app-promo-tag-action {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  color: #2e63c8;
  font-size: 18rpx;
  font-weight: 750;
  line-height: 1;
}
</style>
