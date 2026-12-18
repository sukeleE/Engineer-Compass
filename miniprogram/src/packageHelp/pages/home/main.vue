<template>
  <view class="page-wrap help-page">
    <view class="help-hero">
      <view class="hero-copy">
        <view class="hero-eyebrow">帮助中心 · {{ manual.manual.version }}</view>
        <view class="hero-title">工科竞赛导航说明书</view>
        <view class="hero-desc">{{ manual.manual.description }}</view>
        <view class="hero-search">
          <text class="search-icon">⌕</text>
          <input
            v-model="keyword"
            class="search-input"
            type="text"
            confirm-type="search"
            placeholder="搜索功能、按钮或问题"
            @confirm="onSearchConfirm"
          />
          <text v-if="keyword" class="search-clear" @click="keyword = ''">✕</text>
        </view>
        <view class="hero-stats">
          <text>{{ manual.articles.length }} 篇说明</text>
          <text>网页端 + 小程序</text>
          <text>2026.11 版</text>
        </view>
      </view>
      <image class="hero-shot" src="/static/manual/site-mobile.png" mode="aspectFit" />
    </view>

    <block v-if="searching">
      <view class="section-head result-head">
        <view>
          <view class="section-kicker">全文搜索</view>
          <view class="section-title">“{{ keyword.trim() }}”</view>
        </view>
        <text>{{ searchRows.length }} 条</text>
      </view>
      <view v-if="searchRows.length" class="result-list">
        <view v-for="row in searchRows" :key="row.id" class="result-row" @click="openArticle(row.id)">
          <view class="result-icon" :style="{ color: categoryOf(row).color, background: categoryOf(row).tint }">
            {{ categoryIcon(categoryOf(row).icon) }}
          </view>
          <view class="result-copy">
            <view class="result-meta">{{ categoryOf(row).title }} · {{ row.readMinutes }} 分钟</view>
            <view class="result-title">{{ row.title }}</view>
            <view class="result-excerpt">{{ row.excerpt }}</view>
          </view>
          <text class="row-arrow app-chevron right"></text>
        </view>
      </view>
      <view v-else class="empty-block">
        <view class="empty-icon">⌕</view>
        <view class="empty-title">没有匹配的说明</view>
        <view class="empty-desc">试试更短的关键词，例如“预约”“导出”或“权限”。</view>
        <button class="btn btn-ghost empty-btn" @click="goFeedback">提交缺失内容</button>
      </view>
    </block>

    <block v-else>
      <view class="filter-box">
        <view class="filter-line">
          <text class="filter-label">角色</text>
          <scroll-view scroll-x class="chip-scroll" :show-scrollbar="false">
            <view class="chip-row">
              <view
                v-for="row in manual.audiences"
                :key="row.id"
                class="chip"
                :class="{ on: activeAudience === row.id }"
                @click="activeAudience = row.id"
              >{{ row.label }}</view>
            </view>
          </scroll-view>
        </view>
        <view class="filter-line">
          <text class="filter-label">使用端</text>
          <scroll-view scroll-x class="chip-scroll" :show-scrollbar="false">
            <view class="chip-row">
              <view
                v-for="row in manual.platforms"
                :key="row.id"
                class="chip compact"
                :class="{ on: activePlatform === row.id }"
                @click="activePlatform = row.id"
              >{{ row.label }}</view>
            </view>
          </scroll-view>
        </view>
      </view>

      <view v-if="quickPath" class="quick-path">
        <view class="qp-kicker">按角色开始</view>
        <view class="qp-title">{{ quickPath.title }}</view>
        <view class="qp-desc">{{ quickPath.description }}</view>
        <view class="qp-steps">
          <view
            v-for="(row, index) in quickPathArticles"
            :key="row.id"
            class="qp-step"
            @click="openArticle(row.id)"
          >
            <text class="qp-no">{{ index + 1 }}</text>
            <view class="qp-step-copy">
              <text class="qp-step-title">{{ row.title }}</text>
              <text class="qp-step-meta">{{ row.readMinutes }} 分钟</text>
            </view>
            <text class="qp-arrow app-chevron right"></text>
          </view>
        </view>
      </view>

      <view class="section-head">
        <view>
          <view class="section-kicker">完整功能地图</view>
          <view class="section-title">按模块查找</view>
        </view>
        <text>{{ roleArticles.length }} 篇</text>
      </view>
      <view class="category-grid">
        <view
          v-for="cat in categoryRows"
          :key="cat.id"
          class="category-card"
          :style="{ borderTopColor: cat.color }"
          @click="openCategory(cat.id)"
        >
          <view class="cat-icon" :style="{ color: cat.color, background: cat.tint }">{{ categoryIcon(cat.icon) }}</view>
          <view class="cat-title">{{ cat.title }}</view>
          <view class="cat-desc">{{ cat.description }}</view>
          <view class="cat-count">
            <text>{{ cat.count }} 篇说明</text>
            <text class="app-chevron right sm"></text>
          </view>
        </view>
      </view>

      <view v-if="categoryOpen" class="category-sheet-mask" @click="categoryOpen = false">
        <view class="category-sheet" @click.stop>
          <view class="sheet-head">
            <view>
              <view class="section-kicker">{{ categoryOpenArticles.length }} 篇说明</view>
              <view class="sheet-title">{{ categoryOpen.title }}</view>
            </view>
            <text class="sheet-close" @click="categoryOpen = false">✕</text>
          </view>
          <view class="sheet-list">
            <view v-for="row in categoryOpenArticles" :key="row.id" class="sheet-row" @click="openArticle(row.id)">
              <view class="sheet-row-copy">
                <view class="sheet-row-meta">{{ row.readMinutes }} 分钟 · {{ row.platforms.map(platformLabel).join(' / ') }}</view>
                <view class="sheet-row-title">{{ row.title }}</view>
                <view class="sheet-row-desc">{{ row.summary }}</view>
              </view>
              <text class="row-arrow app-chevron right"></text>
            </view>
          </view>
        </view>
      </view>

      <view class="section-head">
        <view>
          <view class="section-kicker">高频流程</view>
          <view class="section-title">最常打开的说明</view>
        </view>
      </view>
      <view class="featured-list">
        <view v-for="row in featuredArticles" :key="row.id" class="featured-row" @click="openArticle(row.id)">
          <view class="featured-icon" :style="{ color: categoryOf(row).color, background: categoryOf(row).tint }">
            {{ categoryIcon(categoryOf(row).icon) }}
          </view>
          <view class="featured-copy">
            <view class="featured-meta">{{ categoryOf(row).title }} · {{ row.readMinutes }} 分钟</view>
            <view class="featured-title">{{ row.title }}</view>
            <view class="featured-desc">{{ row.summary }}</view>
          </view>
          <text class="row-arrow app-chevron right"></text>
        </view>
      </view>

      <block v-if="recentRows.length || bookmarkRows.length">
        <view class="personal-grid">
          <view v-if="recentRows.length" class="personal-card">
            <view class="personal-title">继续阅读</view>
            <view v-for="row in recentRows" :key="row.article.id" class="compact-row" @click="openArticle(row.article.id)">
              <view class="mini-track"><view class="mini-fill" :style="{ width: row.progress + '%' }"></view></view>
              <view class="compact-copy">
                <view class="compact-title">{{ row.article.title }}</view>
                <view class="compact-meta">已读 {{ row.progress }}%</view>
              </view>
              <text class="row-arrow app-chevron right"></text>
            </view>
          </view>
          <view v-if="bookmarkRows.length" class="personal-card">
            <view class="personal-title">收藏的说明</view>
            <view v-for="row in bookmarkRows" :key="row.id" class="compact-row" @click="openArticle(row.id)">
              <view class="bookmark-mark">★</view>
              <view class="compact-copy">
                <view class="compact-title">{{ row.title }}</view>
                <view class="compact-meta">{{ categoryOf(row).title }} · {{ row.readMinutes }} 分钟</view>
              </view>
              <text class="row-arrow app-chevron right"></text>
            </view>
          </view>
        </view>
      </block>

      <view class="release-card">
        <view class="release-head">
          <view>
            <view class="section-kicker">版本发布</view>
            <view class="release-title">版本更新记录</view>
          </view>
          <view v-if="manual.releaseNotes.length" class="release-version">v{{ manual.releaseNotes[0].version }}</view>
        </view>
        <view v-for="note in manual.releaseNotes" :key="note.version || note.date" class="release-row">
          <text class="release-date">{{ note.date }}</text>
          <view class="release-copy">
            <view class="release-name">v{{ note.version }} · {{ note.title }}</view>
            <view v-for="item in note.items" :key="item" class="release-item">· {{ item }}</view>
          </view>
        </view>
      </view>

      <view class="help-footer">
        <view class="hf-copy">
          <view class="hf-title">没有找到答案？</view>
          <view class="hf-desc">{{ manual.manual.supportNote }}</view>
        </view>
        <button class="btn btn-ghost hf-btn" @click="goFeedback">提交问题</button>
      </view>
    </block>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onShow, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import manualContent from '@manual-shared/manual-content.js';
import { normalizeText, searchArticles } from '@manual-shared/manual-utils.js';
import { enableShareMenu, shareContent, shareTimelineContent } from '../../utils/share.js';
import { loadBookmarks, loadHistory, loadProgress } from '../../utils/storage.js';

const manual = manualContent;
const categoryMap = new Map(manual.categories.map((row) => [row.id, row]));
const articleMap = new Map(manual.articles.map((row) => [row.id, row]));
const iconMap = {
  compass: '◎',
  map: '⌖',
  calendar: '▦',
  users: '◉',
  library: '▤',
  briefcase: '▣',
  shield: '◇',
  wrench: '⚒',
};
const keyword = ref('');
const searchSubmitted = ref(false);
const activeAudience = ref('all');
const activePlatform = ref('all');
const categoryOpen = ref(null);
const bookmarks = ref([]);
const history = ref([]);
const progress = ref({});

const searching = computed(() => !!normalizeText(keyword.value) && searchSubmitted.value);
const searchRows = computed(() => searchArticles(manual.articles, keyword.value));
const roleArticles = computed(() => manual.articles.filter((row) => (
  (activeAudience.value === 'all' || row.audiences.includes(activeAudience.value))
  && (activePlatform.value === 'all' || row.platforms.includes(activePlatform.value))
)));
const categoryRows = computed(() => manual.categories.map((row) => ({
  ...row,
  tint: `${row.color}14`,
  count: roleArticles.value.filter((article) => article.category === row.id).length,
})));
const featuredArticles = computed(() => roleArticles.value.filter((row) => row.featured).slice(0, 5));
const quickPath = computed(() => (
  manual.quickPaths.find((row) => row.audience === activeAudience.value) || manual.quickPaths[0]
));
const quickPathArticles = computed(() => quickPath.value.articles.map((id) => articleMap.get(id)).filter(Boolean));
const categoryOpenArticles = computed(() => (
  categoryOpen.value ? roleArticles.value.filter((row) => row.category === categoryOpen.value.id) : []
));
const recentRows = computed(() => history.value
  .map((row) => ({ article: articleMap.get(row.id), progress: progress.value[row.id]?.percent || 0 }))
  .filter((row) => row.article)
  .slice(0, 4));
const bookmarkRows = computed(() => bookmarks.value.map((id) => articleMap.get(id)).filter(Boolean).slice(0, 4));

function categoryOf(row) {
  const cat = categoryMap.get(row?.category) || manual.categories[0];
  return { ...cat, tint: `${cat.color}14` };
}

function categoryIcon(name) {
  return iconMap[name] || '▤';
}

function platformLabel(id) {
  return id === 'web' ? '网页端' : id === 'mp' ? '小程序' : id;
}

function openArticle(id) {
  categoryOpen.value = null;
  uni.navigateTo({ url: `/packageHelp/pages/article/main?id=${encodeURIComponent(id)}` });
}

function openCategory(cat) {
  categoryOpen.value = cat;
}

function onSearchConfirm() {
  searchSubmitted.value = !!normalizeText(keyword.value);
}

function goFeedback() {
  uni.navigateTo({ url: '/packageSocial/pages/feedback/main' });
}

function reloadLocalState() {
  bookmarks.value = loadBookmarks();
  history.value = loadHistory();
  progress.value = loadProgress();
}

onShow(() => {
  enableShareMenu();
  reloadLocalState();
});
onShareAppMessage(() => shareContent({
  title: '工科竞赛导航使用说明书',
  path: '/packageHelp/pages/home/main',
}));
onShareTimeline(() => shareTimelineContent({
  title: '工科竞赛导航使用说明书',
  query: '',
}));
</script>

<style lang="scss" scoped>
.help-page { padding-top: 24rpx; }
.help-hero {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 320rpx;
  margin-bottom: 22rpx;
  padding: 30rpx;
  overflow: hidden;
  border-radius: 20rpx;
  background: #0f2d35;
  color: #fff;
}
.hero-copy { position: relative; z-index: 2; flex: 1; min-width: 0; }
.hero-eyebrow { color: #8adbcf; font-size: 21rpx; font-weight: 700; }
.hero-title { margin: 12rpx 0 10rpx; font-size: 44rpx; line-height: 1.25; font-weight: 800; letter-spacing: 0; }
.hero-desc { max-width: 510rpx; color: #b9d4cf; font-size: 24rpx; line-height: 1.65; }
.hero-search {
  display: flex;
  align-items: center;
  height: 82rpx;
  margin-top: 22rpx;
  padding: 0 22rpx;
  border-radius: 14rpx;
  background: #fff;
  color: #2563eb;
}
.search-icon { font-size: 38rpx; line-height: 1; transform: rotate(-20deg); }
.search-input { flex: 1; min-width: 0; height: 82rpx; padding: 0 14rpx; color: #1e293b; font-size: 25rpx; }
.search-clear { color: #94a3b8; font-size: 24rpx; padding: 12rpx; }
.hero-stats { display: flex; flex-wrap: wrap; gap: 8rpx 20rpx; margin-top: 16rpx; color: #86aaa4; font-size: 20rpx; }
.hero-shot {
  position: absolute;
  right: -38rpx;
  bottom: -28rpx;
  width: 250rpx;
  height: 264rpx;
  opacity: .26;
  transform: rotate(-4deg);
  border-radius: 18rpx;
}
.filter-box { padding: 20rpx 22rpx; border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #fff; }
.filter-line { display: flex; align-items: center; margin-bottom: 12rpx; }
.filter-line:last-child { margin-bottom: 0; }
.filter-label { flex: none; width: 78rpx; color: #94a3b8; font-size: 21rpx; font-weight: 700; }
.chip-scroll { flex: 1; min-width: 0; white-space: nowrap; }
.chip-row { display: inline-flex; gap: 10rpx; }
.chip {
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  background: #f1f5f9;
  color: #64748b;
  font-size: 23rpx;
}
.chip.compact { padding: 7rpx 16rpx; font-size: 22rpx; }
.chip.on { background: #eff6ff; color: #1d4ed8; font-weight: 700; }
.quick-path { margin-top: 22rpx; padding: 28rpx 24rpx; border-radius: 18rpx; background: #0f2d35; color: #fff; }
.qp-kicker { color: #85d6c7; font-size: 21rpx; font-weight: 700; }
.qp-title { margin-top: 8rpx; font-size: 35rpx; font-weight: 800; }
.qp-desc { margin-top: 6rpx; color: #b8d4cf; font-size: 23rpx; line-height: 1.6; }
.qp-steps { margin-top: 20rpx; overflow: hidden; border-radius: 12rpx; background: rgba(255,255,255,.1); }
.qp-step { display: flex; align-items: center; min-height: 88rpx; padding: 16rpx 18rpx; border-bottom: 1rpx solid rgba(255,255,255,.12); }
.qp-step:last-child { border-bottom: none; }
.qp-no { width: 44rpx; height: 44rpx; line-height: 44rpx; text-align: center; border-radius: 50%; background: rgba(133,214,199,.18); color: #8fe0d1; font-size: 21rpx; font-weight: 700; }
.qp-step-copy { flex: 1; min-width: 0; padding: 0 14rpx; }
.qp-step-title { display: block; font-size: 25rpx; font-weight: 600; }
.qp-step-meta { display: block; margin-top: 3rpx; color: #8dafaa; font-size: 20rpx; }
.qp-arrow { color: #8dafaa; font-size: 36rpx; }
.section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16rpx; margin: 34rpx 4rpx 18rpx; }
.section-head > text { color: #94a3b8; font-size: 21rpx; }
.section-kicker { color: #2563eb; font-size: 20rpx; font-weight: 700; }
.section-title { margin-top: 5rpx; color: #1e293b; font-size: 34rpx; font-weight: 800; }
.result-head { margin-top: 24rpx; }
.category-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14rpx; }
.category-card {
  min-height: 236rpx;
  padding: 20rpx;
  border: 1rpx solid #e2e8f0;
  border-top: 5rpx solid #2563eb;
  border-radius: 14rpx;
  background: #fff;
}
.cat-icon { width: 62rpx; height: 62rpx; line-height: 62rpx; text-align: center; border-radius: 14rpx; font-size: 30rpx; }
.cat-title { margin-top: 15rpx; color: #1e293b; font-size: 27rpx; font-weight: 700; }
.cat-desc { display: -webkit-box; overflow: hidden; margin-top: 7rpx; color: #64748b; font-size: 21rpx; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.cat-count { display: inline-flex; align-items: center; gap: 5rpx; margin-top: 15rpx; color: #94a3b8; font-size: 20rpx; }
.category-sheet-mask { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: flex-end; background: rgba(15,23,42,.46); }
.category-sheet { width: 100%; max-height: 78vh; overflow-y: auto; padding: 28rpx 24rpx calc(30rpx + env(safe-area-inset-bottom)); border-radius: 24rpx 24rpx 0 0; background: #fff; }
.sheet-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; padding-bottom: 16rpx; }
.sheet-title { margin-top: 4rpx; color: #1e293b; font-size: 34rpx; font-weight: 800; }
.sheet-close { padding: 8rpx 12rpx; color: #94a3b8; font-size: 30rpx; }
.sheet-row { display: flex; align-items: center; gap: 14rpx; padding: 22rpx 0; border-top: 1rpx solid #e2e8f0; }
.sheet-row-copy { flex: 1; min-width: 0; }
.sheet-row-meta { color: #94a3b8; font-size: 20rpx; }
.sheet-row-title { margin-top: 4rpx; color: #1e293b; font-size: 26rpx; font-weight: 700; line-height: 1.45; }
.sheet-row-desc { margin-top: 5rpx; color: #64748b; font-size: 22rpx; line-height: 1.55; }
.row-arrow { flex: none; color: #94a3b8; font-size: 36rpx; }
.featured-list { overflow: hidden; border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #fff; }
.featured-row { display: flex; align-items: center; gap: 16rpx; padding: 22rpx 20rpx; border-bottom: 1rpx solid #e2e8f0; }
.featured-row:last-child { border-bottom: none; }
.featured-icon, .result-icon { flex: none; width: 58rpx; height: 58rpx; line-height: 58rpx; text-align: center; border-radius: 13rpx; font-size: 28rpx; }
.featured-copy, .result-copy { flex: 1; min-width: 0; }
.featured-meta, .result-meta { color: #94a3b8; font-size: 20rpx; }
.featured-title, .result-title { margin-top: 3rpx; color: #1e293b; font-size: 26rpx; font-weight: 700; line-height: 1.45; }
.featured-desc, .result-excerpt { display: -webkit-box; overflow: hidden; margin-top: 4rpx; color: #64748b; font-size: 22rpx; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.result-list { overflow: hidden; border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #fff; }
.result-row { display: flex; align-items: center; gap: 16rpx; padding: 22rpx 20rpx; border-bottom: 1rpx solid #e2e8f0; }
.result-row:last-child { border-bottom: none; }
.empty-block { margin-top: 24rpx; padding: 90rpx 30rpx; border: 1rpx dashed #cbd5e1; border-radius: 18rpx; text-align: center; }
.empty-icon { color: #94a3b8; font-size: 60rpx; }
.empty-title { margin-top: 10rpx; color: #1e293b; font-size: 29rpx; font-weight: 700; }
.empty-desc { margin-top: 8rpx; color: #64748b; font-size: 23rpx; line-height: 1.6; }
.empty-btn { width: 320rpx; margin: 26rpx auto 0; }
.personal-grid { display: grid; gap: 18rpx; margin-top: 26rpx; }
.personal-card { overflow: hidden; border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #fff; }
.personal-title { padding: 20rpx 20rpx 10rpx; color: #1e293b; font-size: 27rpx; font-weight: 700; }
.compact-row { display: flex; align-items: center; gap: 14rpx; padding: 17rpx 20rpx; border-top: 1rpx solid #f1f5f9; }
.compact-copy { flex: 1; min-width: 0; }
.compact-title { overflow: hidden; color: #334155; font-size: 24rpx; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.compact-meta { margin-top: 3rpx; color: #94a3b8; font-size: 20rpx; }
.mini-track { flex: none; width: 56rpx; height: 9rpx; overflow: hidden; border-radius: 999rpx; background: #e2e8f0; }
.mini-fill { height: 100%; border-radius: inherit; background: #2563eb; }
.bookmark-mark { flex: none; width: 50rpx; color: #2563eb; font-size: 28rpx; text-align: center; }
.release-card { margin-top: 28rpx; padding: 24rpx; border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #fff; }
.release-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; padding-bottom: 18rpx; }
.release-title { margin-top: 4rpx; color: #1e293b; font-size: 32rpx; font-weight: 800; }
.release-version { padding: 5rpx 12rpx; border-radius: 8rpx; background: #eff6ff; color: #2563eb; font-size: 20rpx; }
.release-row { display: flex; gap: 16rpx; padding: 18rpx 0; border-top: 1rpx solid #e2e8f0; }
.release-date { flex: none; width: 120rpx; color: #94a3b8; font-size: 20rpx; }
.release-copy { flex: 1; min-width: 0; }
.release-name { color: #334155; font-size: 24rpx; font-weight: 700; }
.release-item { margin-top: 5rpx; color: #64748b; font-size: 21rpx; line-height: 1.55; }
.help-footer { display: flex; align-items: center; gap: 18rpx; margin-top: 26rpx; padding: 24rpx; border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #fff; }
.hf-copy { flex: 1; min-width: 0; }
.hf-title { color: #1e293b; font-size: 26rpx; font-weight: 700; }
.hf-desc { margin-top: 5rpx; color: #64748b; font-size: 21rpx; line-height: 1.55; }
.hf-btn { flex: none; width: 190rpx; height: 68rpx; font-size: 23rpx; }
</style>
