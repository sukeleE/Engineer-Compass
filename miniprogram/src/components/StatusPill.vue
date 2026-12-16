<template>
  <text class="status-pill" :class="[tone, { dot }]">{{ label }}</text>
</template>

<script setup>
defineProps({
  label: { type: String, required: true },
  tone: { type: String, default: 'blue' },
  dot: { type: Boolean, default: false },
});
</script>

<style lang="scss" scoped>
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7rpx;
  max-width: 100%;
  padding: 5rpx 11rpx;
  border-radius: 7rpx;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
  white-space: nowrap;
}

.status-pill.orange {
  background: #fff1e4;
  color: #9d551c;
}

.status-pill.green {
  background: #e8f4f0;
  color: #126b58;
}

.status-pill.red {
  background: #fdecea;
  color: #a33a35;
}

.status-pill.neutral {
  background: #eef1f5;
  color: #586376;
}

.status-pill.ink {
  background: #172033;
  color: #ffffff;
}

.status-pill.dot::before {
  content: '';
  width: 7rpx;
  height: 7rpx;
  flex: 0 0 7rpx;
  border-radius: 50%;
  background: currentColor;
}
</style>
