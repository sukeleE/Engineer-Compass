<template>
  <button
    class="module-tile"
    :class="[tone, { compact: !description, featured }]"
    type="button"
    :aria-label="title"
    @click="$emit('select')"
  >
    <view class="module-icon-wrap" :class="tone">
      <image class="module-icon" :src="iconPath" mode="aspectFit" />
    </view>
    <view class="module-copy">
      <view class="module-title-row">
        <text class="module-title">{{ title }}</text>
        <text v-if="badge" class="module-badge">{{ badge }}</text>
      </view>
      <text v-if="description" class="module-description">{{ description }}</text>
    </view>
    <text class="module-chevron app-chevron right" aria-hidden="true"></text>
  </button>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  icon: { type: String, required: true },
  badge: { type: String, default: '' },
  tone: { type: String, default: '' },
  featured: { type: Boolean, default: false },
});

defineEmits(['select']);

const iconPath = computed(() => `/static/icons/modules/${props.icon}.png`);
</script>

<style lang="scss" scoped>
.module-tile {
  width: 100%;
  min-height: 136rpx;
  display: flex;
  align-items: center;
  gap: 14rpx;
  box-sizing: border-box;
  padding: 18rpx 16rpx;
  margin: 0;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
  text-align: left;
}

.module-tile::after {
  border: 0;
}

.module-tile:active {
  background: #f7f9fc;
}

.module-tile.featured {
  min-height: 148rpx;
  grid-column: span 2;
}

.module-icon-wrap {
  width: 60rpx;
  height: 60rpx;
  flex: 0 0 60rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #eaf0ff;
}

.module-icon-wrap.orange {
  background: #fff1e4;
}

.module-icon-wrap.green {
  background: #e8f5ef;
}

.module-icon-wrap.coral {
  background: #fdecea;
}

.module-icon {
  width: 40rpx;
  height: 40rpx;
}

.module-copy {
  min-width: 0;
  flex: 1;
}

.module-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx 8rpx;
}

.module-title {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: normal;
  color: #172033;
  font-size: 26rpx;
  font-weight: 750;
  line-height: 1.35;
  word-break: break-all;
}

.module-badge {
  flex: 0 0 auto;
  padding: 3rpx 7rpx;
  border-radius: 6rpx;
  background: #eaf0ff;
  color: #1f4eaa;
  font-size: 16rpx;
  font-weight: 700;
  line-height: 1.35;
}

.module-description {
  display: block;
  margin-top: 6rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #7b8492;
  font-size: 19rpx;
  line-height: 1.4;
}

.module-tile.compact {
  min-height: 118rpx;
  padding-top: 16rpx;
  padding-bottom: 16rpx;
}

.module-chevron {
  flex: 0 0 auto;
  color: #a0a8b4;
  font-size: 28rpx;
}
</style>
