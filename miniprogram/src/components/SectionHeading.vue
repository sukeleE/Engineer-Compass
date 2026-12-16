<template>
  <view class="section-heading">
    <view class="section-heading-copy">
      <view class="section-heading-title-row">
        <view class="section-heading-mark" :class="tone"></view>
        <text class="section-heading-title">{{ title }}</text>
      </view>
      <text v-if="note" class="section-heading-note">{{ note }}</text>
    </view>
    <button
      v-if="action"
      class="section-heading-action"
      type="button"
      @click="$emit('action')"
    >
      {{ action }}
    </button>
  </view>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  note: { type: String, default: '' },
  action: { type: String, default: '' },
  tone: { type: String, default: 'blue' },
});

defineEmits(['action']);
</script>

<style lang="scss" scoped>
.section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20rpx;
  margin-bottom: 18rpx;
}

.section-heading-copy {
  min-width: 0;
  flex: 1;
}

.section-heading-title-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.section-heading-mark {
  width: 8rpx;
  height: 30rpx;
  flex: 0 0 8rpx;
  border-radius: 4rpx;
  background: #2e63c8;
}

.section-heading-mark.orange {
  background: #d9772e;
}

.section-heading-mark.green {
  background: #16836b;
}

.section-heading-mark.red {
  background: #c64b45;
}

.section-heading-mark.ink {
  background: #172033;
}

.section-heading-title {
  color: #172033;
  font-size: 34rpx;
  font-weight: 800;
  line-height: 1.3;
}

.section-heading-note {
  display: block;
  margin-top: 5rpx;
  padding-left: 20rpx;
  color: #687386;
  font-size: 21rpx;
  line-height: 1.45;
}

.section-heading-action {
  min-width: 88rpx;
  min-height: 64rpx;
  margin: 0;
  padding: 0 6rpx;
  background: transparent;
  color: #2e63c8;
  font-size: 23rpx;
  font-weight: 700;
}

.section-heading-action::after {
  border: 0;
}
</style>
