<template>
  <view class="page-wrap">
    <view class="page-head">
      <view class="head-copy">
        <text class="eyebrow">资源分享</text>
        <text class="page-title">开源项目与备赛经验</text>
        <text class="page-desc">浏览同学分享的教程、项目、资料与实践经验。</text>
      </view>
      <button class="btn btn-primary publish-btn" @click="goPublish">发布分享</button>
    </view>

    <view class="v3-segmented sort-tabs">
      <button v-for="s in sorts" :key="s.key" class="v3-segment" :class="{ active: sort === s.key }" @click="changeSort(s.key)">{{ s.label }}</button>
    </view>

    <scroll-view scroll-x class="chips" :show-scrollbar="false">
      <view class="chip" :class="{ on: !tag }" @click="changeTag('')">全部</view>
      <view v-for="t in tags" :key="t.name" class="chip" :class="{ on: tag === t.name }" @click="changeTag(t.name)">
        {{ t.name }}<text class="chip-n">{{ t.count }}</text>
      </view>
    </scroll-view>

    <EmptyState v-if="!loading && !rows.length" text="还没有分享内容，来发布第一个吧" btnText="发布分享" @action="goPublish" />

    <view v-for="p in rows" :key="p.id" class="card post" @click="goDetail(p)">
      <view class="p-head">
        <view class="p-kind">享</view>
        <view class="p-title ellipsis-2">{{ p.title }}</view>
      </view>
      <view v-if="p.content" class="p-excerpt ellipsis-2">{{ stripMd(p.content) }}</view>
      <view v-if="p.tags && p.tags.length" class="p-tags">
        <text v-for="t in p.tags" :key="t" class="tag tag-blue">#{{ t }}</text>
      </view>
      <view class="p-meta">
        <text class="p-author">{{ p.nickname || p.username }}</text>
        <text class="p-time">{{ fmt(p.create_time) }}</text>
      </view>
      <view class="p-stats">
        <view class="p-metric"><text class="metric-num">{{ p.like_count || 0 }}</text><text class="metric-label">赞</text></view>
        <view class="p-metric"><text class="metric-num">{{ p.fav_count || 0 }}</text><text class="metric-label">收藏</text></view>
        <view class="p-metric"><text class="metric-num">{{ p.comment_count || 0 }}</text><text class="metric-label">评论</text></view>
        <view v-if="p.file_count" class="p-metric"><text class="metric-num">{{ p.file_count }}</text><text class="metric-label">附件</text></view>
        <view class="p-go">
          <text>查看详情</text>
          <text class="app-chevron right sm"></text>
        </view>
      </view>
    </view>

    <LoadMore :loading="loading" :finished="finished" @more="loadMore" />
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { onShow, onPullDownRefresh, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { ensureLogin } from '../../../utils/guard.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../../utils/share.js';
import EmptyState from '../../../components/EmptyState.vue';
import LoadMore from '../../../components/LoadMore.vue';

const sorts = [{ key: 'fav', label: '收藏榜' }, { key: 'hot', label: '热门' }, { key: 'new', label: '最新' }];
const sort = ref('fav');
const tag = ref('');
const tags = ref([]);
const rows = ref([]);
const page = ref(1);
const loading = ref(false);
const finished = ref(false);
const size = 10;
let firstShow = true;
const FEED_CACHE_KEY = 'ec_share_feed_cache_v1';
const TAG_CACHE_KEY = 'ec_share_tags_cache_v1';
const CACHE_TTL = 10 * 60 * 1000;

function fmt(t) { return t ? String(t).slice(5, 16) : ''; }
function stripMd(s) { return String(s || '').replace(/[#*>`-]/g, '').replace(/\r?\n/g, ' ').slice(0, 120); }

async function loadTags() {
  const cached = uni.getStorageSync(TAG_CACHE_KEY);
  if (Array.isArray(cached?.data) && Date.now() - Number(cached.ts || 0) < CACHE_TTL) {
    tags.value = cached.data;
  }
  try {
    tags.value = await api.shareTags();
    uni.setStorageSync(TAG_CACHE_KEY, { ts: Date.now(), data: tags.value });
  } catch (e) {
    if (!tags.value.length) tags.value = [];
  }
}
async function load(reset) {
  if (loading.value) return;
  if (reset) {
    page.value = 1;
    finished.value = false;
  }
  if (finished.value) return;
  loading.value = true;
  try {
    const r = await api.sharePosts({ sort: sort.value, tag: tag.value, page: page.value, size });
    rows.value = page.value === 1 ? r.rows : rows.value.concat(r.rows);
    finished.value = rows.value.length >= r.total;
    if (page.value === 1 && sort.value === 'fav' && !tag.value) {
      uni.setStorageSync(FEED_CACHE_KEY, {
        ts: Date.now(),
        rows: rows.value,
        total: r.total,
      });
    }
    page.value += 1;
  } finally {
    loading.value = false;
  }
}
function loadMore() { load(false); }
function changeSort(k) {
  if (sort.value === k) return;
  sort.value = k;
  load(true);
}
function changeTag(t) {
  if (tag.value === t) return;
  tag.value = t;
  load(true);
}
function goDetail(p) { uni.navigateTo({ url: '/packageShare/pages/post/detail?id=' + p.id }); }
function goPublish() {
  if (!ensureLogin('登录后才能发布分享')) return;
  uni.navigateTo({ url: '/packageShare/pages/post/publish' });
}

onShow(() => {
  enableShareMenu();
  if (firstShow) {
    const cached = uni.getStorageSync(FEED_CACHE_KEY);
    if (Array.isArray(cached?.rows) && Date.now() - Number(cached.ts || 0) < CACHE_TTL) {
      rows.value = cached.rows;
      finished.value = cached.rows.length >= Number(cached.total || cached.rows.length);
    }
  }
  loadTags();
  // 从发布页返回时也刷新首屏；缓存内容会先保留，避免页面空白。
  if (firstShow) firstShow = false;
  load(true);
});
onPullDownRefresh(async () => {
  await load(true);
  uni.stopPullDownRefresh();
});
onShareAppMessage(() => shareApp({ title: '资源分享｜工科竞赛助手', path: '/packageShare/pages/posts/main' }));
onShareTimeline(() => shareTimeline({ title: '资源分享｜工科竞赛助手' }));
</script>

<style lang="scss" scoped>
.seg { display: flex; background: #fff; border-radius: 16rpx; padding: 8rpx; margin-bottom: 16rpx; border: 1rpx solid #e2e8f0; }
.seg-item { flex: 1; text-align: center; font-size: 26rpx; color: #64748b; padding: 14rpx 0; border-radius: 12rpx; }
.seg-item.on { background: #2563eb; color: #fff; font-weight: 700; }
.chips { white-space: nowrap; margin-bottom: 16rpx; }
.chip { display: inline-flex; align-items: center; gap: 6rpx; background: #fff; border: 1rpx solid #e2e8f0; color: #475569; font-size: 24rpx; border-radius: 28rpx; padding: 10rpx 24rpx; margin-right: 12rpx; }
.chip.on { background: #eff6ff; border-color: #2563eb; color: #2563eb; font-weight: 700; }
.chip-n { font-size: 20rpx; color: #94a3b8; }
.post { padding: 24rpx 26rpx; }
.p-title { font-size: 30rpx; font-weight: 700; color: #1e293b; }
.p-excerpt { font-size: 25rpx; color: #64748b; margin-top: 10rpx; line-height: 1.6; }
.p-tags { display: flex; flex-wrap: wrap; gap: 8rpx; margin-top: 12rpx; }
.p-meta { display: flex; justify-content: space-between; font-size: 23rpx; color: #94a3b8; margin-top: 14rpx; }
.p-author { color: #2563eb; font-weight: 600; }
.p-stats { display: flex; gap: 26rpx; font-size: 23rpx; color: #64748b; margin-top: 10rpx; }
.fab { position: fixed; right: 36rpx; bottom: calc(60rpx + env(safe-area-inset-bottom)); width: 96rpx; height: 96rpx; border-radius: 50%; background: #2563eb; color: #fff; font-size: 56rpx; display: flex; align-items: center; justify-content: center; box-shadow: 0 8rpx 24rpx rgba(37, 99, 235, 0.4); z-index: 40; }

/* v3 resource feed */
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18rpx; padding: 10rpx 2rpx 18rpx; }
.head-copy { min-width: 0; flex: 1; }
.eyebrow { display: block; color: #244f9e; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 38rpx; font-weight: 800; line-height: 1.28; }
.page-desc { display: block; margin-top: 9rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.publish-btn { width: 164rpx; min-height: 70rpx; height: 70rpx; margin: 0; flex: 0 0 164rpx; font-size: 22rpx; }
.sort-tabs { margin-bottom: 12rpx; }
.chips { margin-bottom: 12rpx; }
.chip { gap: 6rpx; padding: 8rpx 18rpx; margin-right: 9rpx; border-color: #dfe4eb; border-radius: 999rpx; background: #ffffff; color: #586376; font-size: 21rpx; }
.chip.on { border-color: #91ade8; background: #eaf0ff; color: #1f4eaa; }
.chip-n { color: #8a94a3; font-size: 17rpx; }
.post { padding: 18rpx 20rpx; }
.p-head { display: flex; align-items: flex-start; gap: 11rpx; }
.p-kind {
  width: 44rpx;
  height: 44rpx;
  flex: 0 0 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9rpx;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 18rpx;
  font-weight: 800;
}
.p-title { min-width: 0; flex: 1; color: #172033; font-size: 26rpx; font-weight: 800; line-height: 1.45; }
.p-excerpt { margin-top: 8rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.p-tags { margin-top: 10rpx; }
.p-meta { margin-top: 11rpx; color: #8a94a3; font-size: 19rpx; }
.p-author { color: #244f9e; }
.p-stats { align-items: center; gap: 18rpx; margin-top: 10rpx; padding-top: 10rpx; border-top: 1rpx solid #edf0f4; }
.p-metric { display: inline-flex; align-items: baseline; gap: 4rpx; }
.metric-num { color: #303a4b; font-size: 21rpx; font-weight: 700; }
.metric-label { color: #8a94a3; font-size: 17rpx; }
.p-go { display: inline-flex; align-items: center; gap: 5rpx; margin-left: auto; color: #244f9e; font-size: 19rpx; font-weight: 650; }
</style>
