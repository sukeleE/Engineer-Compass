<template>
  <view class="empty" :class="{ compact }">
    <view class="empty-icon">{{ icon }}</view>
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
.empty.compact .empty-icon { display: none; }
.empty.compact .empty-text { margin-bottom: 0; font-size: 22rpx; }
</style>
