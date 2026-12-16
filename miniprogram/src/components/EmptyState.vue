<template>
  <view class="empty" :class="{ compact }">
    <view class="empty-mark" aria-hidden="true">
      <view></view>
      <view></view>
      <view></view>
    </view>
    <view class="empty-text">{{ text }}</view>
    <button v-if="btnText" class="btn btn-primary" style="width: 360rpx; margin: 0 auto" @click="$emit('action')">{{ btnText }}</button>
  </view>
</template>

<script setup>
defineProps({
  icon: { type: String, default: '📭' },
  text: { type: String, default: '暂无数据' },
  btnText: { type: String, default: '' },
  compact: { type: Boolean, default: false },
});
defineEmits(['action']);
</script>

<style lang="scss" scoped>
.empty.compact { padding: 20rpx 8rpx; text-align: left; }
.empty.compact .empty-mark { display: none; }
.empty.compact .empty-text { margin-bottom: 0; font-size: 22rpx; }
.empty-mark {
  width: 82rpx;
  height: 82rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  margin: 0 auto 16rpx;
  border-radius: 20rpx;
  background: #eef2f6;
}
.empty-mark view {
  width: 9rpx;
  height: 9rpx;
  border-radius: 50%;
  background: #9aa5b4;
}
</style>
