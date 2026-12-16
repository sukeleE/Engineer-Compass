<template>
  <view class="legacy-redirect">
    <text class="legacy-redirect-title">正在进入团队协作</text>
    <text class="legacy-redirect-copy">旧版小组首页已并入协作页。</text>
  </view>
</template>

<script setup>
import { onLoad } from '@dcloudio/uni-app';

onLoad((options) => {
  const teamId = Number(options?.id || 0);
  if (teamId) uni.setStorageSync('ec_collab_team_id', teamId);
  uni.switchTab({
    url: '/pages/collaboration/main',
    fail: () => uni.reLaunch({ url: '/pages/collaboration/main' }),
  });
});
</script>

<style lang="scss" scoped>
.legacy-redirect {
  display: flex;
  min-height: 60vh;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  padding: 40rpx;
  color: #687386;
  text-align: center;
}

.legacy-redirect-title {
  color: #172033;
  font-size: 28rpx;
  font-weight: 750;
}

.legacy-redirect-copy {
  font-size: 21rpx;
}
</style>
