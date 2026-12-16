<template>
  <scroll-view scroll-x class="tabs" :show-scrollbar="false">
    <view
      v-for="t in tabs"
      :key="t.key"
      class="tab"
      :class="{ active: modelValue === t.key }"
      @click="$emit('update:modelValue', t.key)"
    >
      <text>{{ t.label }}</text>
      <text v-if="t.badge" class="tab-badge">{{ t.badge }}</text>
    </view>
  </scroll-view>
</template>

<script setup>
defineProps({
  tabs: { type: Array, required: true },
  modelValue: { type: [String, Number], default: '' },
});
defineEmits(['update:modelValue']);
</script>

<style lang="scss" scoped>
.tabs { white-space: nowrap; background: #ffffff; border-bottom: 1rpx solid #e2e7ee; position: sticky; top: 0; z-index: 10; }
.tab {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 0 24rpx;
  height: 78rpx;
  font-size: 24rpx;
  color: #687386;
  position: relative;
}
.tab.active { color: #2e63c8; font-weight: 750; }
.tab.active::after {
  content: '';
  position: absolute;
  left: 24rpx;
  right: 24rpx;
  bottom: 0;
  height: 4rpx;
  border-radius: 2rpx;
  background: #2e63c8;
}
.tab-badge {
  background: #c64b45;
  color: #fff;
  font-size: 18rpx;
  border-radius: 8rpx;
  padding: 0 8rpx;
  line-height: 1.6;
}
</style>
