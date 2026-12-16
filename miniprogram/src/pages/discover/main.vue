<template>
  <view class="v2-page custom-nav">
    <AppHeader title="竞赛" :inline-actions="true" :message-first="true">
      <template #copy-extra>
        <view class="discover-context">{{ profileSummary }}</view>
      </template>
      <template #action>
        <button class="discover-header-action" @click="openSort">筛选</button>
      </template>
    </AppHeader>

    <view v-if="detailBanner" class="discover-window" @click="openDetail(detailBanner.compId)">
      <view class="discover-window-mark">{{ detailBanner.mark }}</view>
      <view class="discover-window-copy">
        <text class="discover-window-label">{{ detailBanner.label }}</text>
        <text class="discover-window-text">{{ detailBanner.text }}</text>
      </view>
      <text class="discover-window-arrow app-chevron right"></text>
    </view>

    <view class="discover-tools">
      <view class="v2-search">
        <view class="v2-search-mark" aria-hidden="true"></view>
        <input
          v-model="keyword"
          class="v2-search-input"
          placeholder="搜索竞赛、方向或技能"
          placeholder-class="v2-search-placeholder"
          confirm-type="search"
        />
      </view>

      <scroll-view class="v2-filter-row" scroll-x :show-scrollbar="false">
        <view
          v-for="item in filters"
          :key="item"
          class="v2-filter"
          :class="{ active: activeFilter === item }"
          @click="activeFilter = item"
        >
          {{ item === '全部' ? '全部' : shortType(item) }}
        </view>
      </scroll-view>
    </view>

    <view class="discover-sort">
      <button
        class="discover-sort-item"
        :class="{ active: sortMode === 'fit' }"
        @click="sortMode = 'fit'"
      >
        推荐优先
      </button>
      <button
        class="discover-sort-item"
        :class="{ active: sortMode === 'deadline' }"
        @click="sortMode = 'deadline'"
      >
        最近截止
      </button>
    </view>

    <view v-if="!profile.major || !profile.grade" class="discover-profile-tip" @click="openProfile">
      <view>
        <view class="discover-profile-title">让推荐更准确</view>
        <view class="discover-profile-copy">补充专业和年级，排序会更贴合你的情况。</view>
      </view>
      <view class="discover-profile-action">
        <text>去设置</text>
        <text class="app-chevron right sm"></text>
      </view>
    </view>

    <view class="v2-section">
      <SectionHeading
        title="适合你的竞赛"
        :note="`${visibleCompetitions.length} 项结果 · 按${sortMode === 'fit' ? '适配度' : '截止时间'}排序`"
        :action="sortMode === 'fit' ? '排序' : '截止优先'"
        @action="openSort"
      />

      <view v-if="loading && !ranked.length" class="v2-empty">
        <text class="v2-empty-title">正在整理推荐</text>
        <text class="v2-empty-copy">第一次加载会读取竞赛库，请稍候。</text>
      </view>

      <view v-else-if="!visibleCompetitions.length" class="v2-empty">
        <text class="v2-empty-title">没有找到相关竞赛</text>
        <text class="v2-empty-copy">换一个关键词，或查看全部方向。</text>
      </view>

      <view v-else class="v2-list">
        <button
          v-for="row in visibleCompetitions"
          :key="row.comp.id"
          class="v2-card v2-competition discover-card"
          @click="openDetail(row.comp.id)"
        >
          <view class="v2-accent" :class="accentClass(row.comp.type)"></view>
          <view class="discover-card-head">
            <text class="discover-type">{{ row.comp.type || '工科竞赛' }}</text>
            <StatusPill :label="fitLabel(row.fit.score)" :tone="fitTone(row.fit.score)" dot />
          </view>
          <text class="v2-comp-name">{{ row.comp.name }}</text>
          <view class="discover-card-meta">
            <text class="discover-deadline" :class="deadlineTone(row.comp)">
              {{ deadlineLabel(row.comp) }}
            </text>
            <text>{{ difficultyLabel(row.comp.difficulty) }}</text>
          </view>
          <view class="v2-reasons">
            <text v-for="reason in row.fit.reasons.slice(0, 1)" :key="reason" class="v2-reason">
              {{ reason }}
            </text>
          </view>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onPullDownRefresh, onShareAppMessage, onShareTimeline, onShow } from '@dcloudio/uni-app';
import { api } from '../../utils/api.js';
import { auth } from '../../utils/auth.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';
import AppHeader from '../../components/AppHeader.vue';
import SectionHeading from '../../components/SectionHeading.vue';
import StatusPill from '../../components/StatusPill.vue';
import { daysUntil, fitCompetition, loadProfile } from '../../utils/mobileV2.js';

const CACHE_KEY = 'ec_mobile_v2_competitions_v1';
const filters = ['全部', '电子机器人', '集成电路', '机械', '数学基础', '设计艺术'];

const list = ref([]);
const loading = ref(true);
const keyword = ref('');
const activeFilter = ref('全部');
const sortMode = ref('fit');
const profile = ref(loadProfile());
const profileSummary = computed(() => {
  const parts = [profile.value.major, profile.value.grade].filter(Boolean);
  return parts.length ? `按 ${parts.join(' · ')} 推荐` : '按专业与年级推荐';
});

const ranked = computed(() => {
  return [...list.value]
    .map((comp) => ({
      comp,
      fit: fitCompetition(comp, profile.value),
    }))
    .sort((a, b) => {
      if (sortMode.value === 'deadline') {
        const aDays = daysUntil(a.comp.registration_deadline);
        const bDays = daysUntil(b.comp.registration_deadline);
        const aValue = aDays === null || aDays < 0 ? Number.MAX_SAFE_INTEGER : aDays;
        const bValue = bDays === null || bDays < 0 ? Number.MAX_SAFE_INTEGER : bDays;
        if (aValue !== bValue) return aValue - bValue;
      }
      if (b.fit.score !== a.fit.score) return b.fit.score - a.fit.score;
      return String(a.comp.name).localeCompare(String(b.comp.name), 'zh-CN');
    });
});

const filteredCompetitions = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  return ranked.value.filter((row) => {
    if (activeFilter.value !== '全部' && row.comp.type !== activeFilter.value) return false;
    if (!q) return true;
    return [
      row.comp.name,
      row.comp.short_name,
      row.comp.type,
      row.comp.suitable_major,
      row.comp.intro,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
});

const visibleCompetitions = computed(() => filteredCompetitions.value.slice(0, 24));

const nextDeadline = computed(() => {
  return ranked.value
    .map((row) => ({
      ...row,
      days: daysUntil(row.comp.registration_deadline),
    }))
    .filter((row) => row.days !== null && row.days >= 0)
    .sort((a, b) => a.days - b.days)[0] || null;
});

const detailBanner = computed(() => {
  if (nextDeadline.value) {
    return {
      compId: nextDeadline.value.comp.id,
      mark: nextDeadline.value.days <= 7 ? '临近' : '截止',
      label: nextDeadline.value.days <= 7 ? '近期关键节点' : '下一报名节点',
      text: `${nextDeadline.value.comp.short_name || nextDeadline.value.comp.name} · 还剩 ${nextDeadline.value.days} 天`,
    };
  }

  const now = new Date();
  let best = null;
  for (const row of ranked.value) {
    const month = Number(row.comp.start_month);
    if (!month) continue;
    const distance = (month - (now.getMonth() + 1) + 12) % 12;
    if (distance > 3) continue;
    if (!best || distance < best.distance) best = { distance, month, comp: row.comp };
  }
  if (!best) return null;

  const count = ranked.value.filter((row) => Number(row.comp.start_month) === best.month).length;
  return {
    compId: best.comp.id,
    mark: '窗口',
    label: '下一竞赛窗口',
    text: `${best.month} 月通常有 ${count} 项竞赛启动，可以提前准备`,
  };
});

function shortType(type) {
  return {
    电子机器人: '电子',
    集成电路: '芯片',
    机械: '机械',
    数学基础: '数模',
    设计艺术: '设计',
  }[type] || type;
}

function accentClass(type) {
  return {
    电子机器人: '',
    集成电路: 'orange',
    机械: 'coral',
    数学基础: 'green',
    设计艺术: 'coral',
  }[type] || '';
}

function fitLabel(score) {
  const value = Number(score) || 0;
  if (value >= 80) return '高适配';
  if (value >= 65) return '较适配';
  return '可关注';
}

function fitTone(score) {
  const value = Number(score) || 0;
  if (value >= 80) return 'green';
  if (value >= 65) return 'blue';
  return 'neutral';
}

function deadlineTone(comp) {
  const days = daysUntil(comp.registration_deadline);
  if (days === null || days < 0) return '';
  if (days <= 7) return 'urgent';
  if (days <= 30) return 'soon';
  return '';
}

function deadlineLabel(comp) {
  const days = daysUntil(comp.registration_deadline);
  if (days === null) return comp.start_month ? `${comp.start_month} 月启动` : '关注官方通知';
  if (days < 0) return '今年报名已结束';
  if (days === 0) return '今天报名截止';
  return `${days} 天后报名截止`;
}

function difficultyLabel(difficulty) {
  const n = Number(difficulty) || 0;
  if (!n) return '难度待核验';
  if (n <= 2) return '入门难度';
  if (n === 3) return '中等难度';
  if (n === 4) return '较高难度';
  return '高难度挑战';
}

function readCache() {
  try {
    const saved = uni.getStorageSync(CACHE_KEY);
    if (saved && Array.isArray(saved.value) && saved.value.length) {
      list.value = saved.value;
      loading.value = false;
      return true;
    }
  } catch {
    // storage unavailable
  }
  return false;
}

function writeCache(rows) {
  try {
    uni.setStorageSync(CACHE_KEY, { at: Date.now(), value: rows });
  } catch {
    // storage unavailable
  }
}

async function loadCompetitions() {
  if (!list.value.length) loading.value = true;
  try {
    const rows = await api.competitions();
    list.value = Array.isArray(rows) ? rows : [];
    writeCache(list.value);
  } finally {
    loading.value = false;
  }
}

function openSort() {
  uni.showActionSheet({
    itemList: ['最适配', '最近截止'],
    success: ({ tapIndex }) => {
      sortMode.value = tapIndex === 1 ? 'deadline' : 'fit';
    },
  });
}

function openDetail(id) {
  uni.navigateTo({ url: `/pages/competition-detail/main?id=${id}` });
}

function openProfile() {
  uni.navigateTo({ url: '/pages/profile/main' });
}

onLoad(() => {
  enableShareMenu();
  readCache();
  profile.value = loadProfile();
  loadCompetitions();
});

onShow(() => {
  profile.value = loadProfile();
});

onPullDownRefresh(async () => {
  await loadCompetitions();
  uni.stopPullDownRefresh();
});

onShareAppMessage(() => shareApp({
  path: '/pages/discover/main',
  title: '工科竞赛助手｜找到适合你的竞赛',
}));

onShareTimeline(() => shareTimeline({
  title: '工科竞赛助手｜找到适合你的竞赛',
}));
</script>

<style lang="scss" scoped>
.discover-window {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 20rpx;
  border-radius: 16rpx;
  background: #172033;
  color: #ffffff;
}

.discover-window-mark {
  width: 62rpx;
  height: 62rpx;
  flex: 0 0 62rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12rpx;
  background: rgba(255, 255, 255, 0.1);
  color: #ffb563;
  font-size: 20rpx;
  font-weight: 800;
}

.discover-window-copy {
  min-width: 0;
  flex: 1;
}

.discover-window-label {
  display: block;
  color: rgba(255, 255, 255, 0.58);
  font-size: 20rpx;
}

.discover-window-text {
  display: block;
  margin-top: 5rpx;
  font-size: 24rpx;
  font-weight: 700;
  line-height: 1.45;
}

.discover-window-arrow {
  color: rgba(255, 255, 255, 0.5);
  font-size: 32rpx;
}

.discover-tools {
  margin-top: 18rpx;
}

.discover-profile-tip {
  display: flex;
  align-items: center;
  gap: 18rpx;
  margin-top: 18rpx;
  padding: 18rpx 20rpx;
  border-radius: 12rpx;
  background: #fff6e7;
  color: #7e531b;
}

.discover-profile-tip > view {
  min-width: 0;
  flex: 1;
}

.discover-profile-title {
  font-size: 23rpx;
  font-weight: 750;
}

.discover-profile-copy {
  margin-top: 4rpx;
  color: #8f6d3e;
  font-size: 19rpx;
}

.discover-profile-action {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  flex: 0 0 auto;
  font-size: 21rpx;
  font-weight: 700;
}

.discover-card {
  padding: 22rpx 22rpx 20rpx 28rpx;
}

.discover-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.discover-type {
  color: #687386;
  font-size: 21rpx;
}

.discover-card-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 16rpx;
  margin-top: 12rpx;
  color: #687386;
  font-size: 21rpx;
}

.discover-deadline {
  font-weight: 700;
}

.discover-deadline.soon {
  color: #b56622;
}

.discover-deadline.urgent {
  color: #b53d38;
}

.discover-context {
  margin-top: 7rpx;
  overflow: hidden;
  color: #687386;
  font-size: 21rpx;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.discover-header-action {
  display: flex;
  width: 100%;
  height: 62rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 18rpx;
  background: #172033;
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 720;
}

.discover-header-action::after {
  border: 0;
}

.discover-sort {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8rpx;
  margin-top: 16rpx;
  padding: 6rpx;
  border-radius: 16rpx;
  background: #e7ebf1;
}

.discover-sort-item {
  display: flex;
  min-height: 62rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 12rpx;
  background: transparent;
  color: #6d7789;
  font-size: 21rpx;
  font-weight: 650;
}

.discover-sort-item.active {
  background: #ffffff;
  color: #172033;
  box-shadow: 0 2rpx 9rpx rgba(23, 32, 51, 0.08);
}

.discover-sort-item::after {
  border: 0;
}

.discover-window {
  padding: 16rpx 18rpx;
}

.discover-window-mark {
  width: 52rpx;
  height: 52rpx;
  flex-basis: 52rpx;
  font-size: 18rpx;
}

.discover-window-text {
  font-size: 22rpx;
}

.discover-card {
  padding: 18rpx 20rpx 17rpx 26rpx;
}

.discover-card .v2-comp-name {
  margin-top: 8rpx;
  font-size: 27rpx;
}

.discover-card-meta {
  margin-top: 9rpx;
  font-size: 19rpx;
}

.discover-card .v2-reasons {
  margin-top: 11rpx;
}
</style>
