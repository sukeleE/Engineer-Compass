<template>
  <view class="page-wrap">
    <view class="page-head">
      <view class="head-copy">
        <text class="eyebrow">学习计划</text>
        <text class="page-title">持续积累与阶段复盘</text>
        <text class="page-desc">围绕学习目标拆分阶段任务，逐步推进并记录完成进度。</text>
      </view>
      <button class="btn btn-primary create-btn" @click="goCreate">编写计划</button>
    </view>

    <view v-if="loading" class="empty"><view class="empty-text">加载中…</view></view>
    <EmptyState v-else-if="!list.length" text="还没有学习计划，先规划一个清晰的学习路径" btn-text="立即编写" @action="goCreate" />
    <view v-else>
      <view v-for="s in list" :key="s.id" class="card study-card" @click="open(s.id)">
        <view class="row1">
          <view class="topic-wrap">
            <view class="topic-mark">学</view>
            <view class="topic-copy">
              <text class="topic ellipsis">{{ s.topic }}</text>
              <text v-if="s.level" class="topic-level">{{ s.level }}</text>
            </view>
          </view>
          <StatusPill :label="`${percent(s)}%`" :tone="percent(s) >= 100 ? 'green' : 'orange'" />
        </view>
        <view v-if="s.goal" class="goal ellipsis-2">目标：{{ s.goal }}</view>
        <view class="meta">
          <text>{{ s.phaseCount }} 个阶段 · {{ s.done }}/{{ s.total }} 任务</text>
          <text>{{ String(s.create_time || '').slice(5, 16) }}</text>
        </view>
        <view class="progress-track"><view class="progress-fill" :style="{ width: percent(s) + '%' }"></view></view>
        <view class="card-foot">
          <text>{{ percent(s) }}% 已完成</text>
          <view class="study-continue">
            <text>继续学习</text>
            <text class="app-chevron right sm"></text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { ensureLogin } from '../../../utils/guard.js';
import EmptyState from '../../../components/EmptyState.vue';
import StatusPill from '../../../components/StatusPill.vue';

const list = ref([]);
const loading = ref(true);

function percent(s) { return s.total ? Math.round((s.done / s.total) * 100) : 0; }
function goCreate() { if (ensureLogin()) uni.navigateTo({ url: '/packagePlan/pages/study/write' }); }
function open(id) { uni.navigateTo({ url: '/packagePlan/pages/study/detail?id=' + id }); }

onShow(async () => {
  if (!ensureLogin()) { loading.value = false; return; }
  try { list.value = await api.studyList(); } finally { loading.value = false; }
});
</script>

<style lang="scss" scoped>
.study-card { margin-top: 18rpx; }
.row1 { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; }
.topic { font-size: 31rpx; font-weight: 700; color: #1e293b; flex: 1; }
.goal { font-size: 25rpx; color: #64748b; margin-top: 10rpx; }
.meta { display: flex; justify-content: space-between; font-size: 23rpx; color: #94a3b8; margin: 14rpx 0 10rpx; }
.progress-track { height: 12rpx; background: #f1f5f9; border-radius: 6rpx; overflow: hidden; }
.progress-fill { height: 100%; background: linear-gradient(90deg, #2563eb, #60a5fa); }

/* v3 study plan list */
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18rpx; padding: 10rpx 2rpx 18rpx; }
.head-copy { min-width: 0; flex: 1; }
.eyebrow { display: block; color: #9d551c; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 38rpx; font-weight: 800; line-height: 1.28; }
.page-desc { display: block; margin-top: 9rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.create-btn { width: 154rpx; min-height: 68rpx; height: 68rpx; flex: 0 0 154rpx; margin: 0; font-size: 21rpx; }
.study-card { margin-top: 0; padding: 18rpx 20rpx; }
.row1 { align-items: flex-start; }
.topic-wrap { min-width: 0; flex: 1; display: flex; align-items: flex-start; gap: 11rpx; }
.topic-mark {
  width: 44rpx;
  height: 44rpx;
  flex: 0 0 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9rpx;
  background: #fff1e4;
  color: #9d551c;
  font-size: 18rpx;
  font-weight: 800;
}
.topic-copy { min-width: 0; flex: 1; }
.topic { display: block; color: #172033; font-size: 25rpx; }
.topic-level { display: block; margin-top: 3rpx; color: #8a94a3; font-size: 17rpx; }
.goal { margin-top: 9rpx; color: #687386; font-size: 20rpx; }
.meta { margin: 10rpx 0 8rpx; color: #8a94a3; font-size: 18rpx; }
.progress-track { height: 9rpx; border-radius: 999rpx; background: #edf0f4; }
.progress-fill { border-radius: 999rpx; background: #d9772e; }
.card-foot { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-top: 9rpx; color: #8a94a3; font-size: 17rpx; }
.study-continue { display: inline-flex; align-items: center; gap: 5rpx; color: #244f9e; font-weight: 650; }
</style>
