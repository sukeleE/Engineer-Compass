<template>
  <view class="article-page">
    <view class="read-line" :style="{ width: currentProgress + '%' }"></view>

    <view v-if="article" class="article-shell">
      <view class="article-toolbar">
        <view class="back-btn" @click="goBack">
          <text class="app-chevron left sm"></text>
          <text>全部说明</text>
        </view>
        <view class="toolbar-actions">
          <view class="tool-btn" :class="{ on: bookmarked }" @click="toggleSave">
            <text>{{ bookmarked ? '★' : '☆' }}</text>
            <text>{{ bookmarked ? '已收藏' : '收藏' }}</text>
          </view>
          <view class="tool-btn" @click="copyArticle">
            <text>⧉</text>
            <text>复制</text>
          </view>
        </view>
      </view>

      <view class="article-head">
        <view class="article-kicker">
          <text class="cat-pill" :style="{ color: category.color, background: category.tint }">{{ category.title }}</text>
          <text v-if="article.featured" class="feature-pill">推荐阅读</text>
        </view>
        <view class="article-title">{{ article.title }}</view>
        <view class="article-summary">{{ article.summary }}</view>
        <view class="article-meta">
          <text>◷ {{ article.readMinutes }} 分钟</text>
          <text>↻ {{ article.updated }}</text>
          <text>{{ article.platforms.map(platformLabel).join(' / ') }}</text>
        </view>
        <view class="progress-box">
          <view class="progress-copy">
            <text>本页阅读进度</text>
            <text>{{ currentProgress }}%</text>
          </view>
          <view class="progress-track"><view class="progress-fill" :style="{ width: currentProgress + '%' }"></view></view>
        </view>
      </view>

      <view class="article-lead">{{ article.intro }}</view>

      <scroll-view scroll-x class="section-nav" :show-scrollbar="false">
        <view class="section-nav-row">
          <view
            v-for="section in article.sections"
            :key="section.id"
            class="section-chip"
            @click="jumpSection(section.id)"
          >{{ section.title }}</view>
          <view v-if="article.faqs?.length" class="section-chip" @click="jumpSection('faq')">常见问题</view>
        </view>
      </scroll-view>

      <view v-for="section in article.sections" :id="'sec-' + section.id" :key="section.id" class="article-section">
        <view class="section-heading">{{ section.title }}</view>
        <view v-for="(block, bi) in section.blocks" :key="bi" class="block-wrap">
          <view v-if="block.type === 'paragraph'" class="block-para">{{ block.text }}</view>

          <view v-else-if="block.type === 'steps'" class="step-list">
            <view v-for="(item, index) in block.items" :key="index" class="step-row">
              <view class="step-no">{{ index + 1 }}</view>
              <view class="step-copy">
                <view class="step-title">{{ item.title }}</view>
                <view class="step-text">{{ item.text }}</view>
                <view v-if="item.tip" class="step-tip">{{ item.tip }}</view>
              </view>
            </view>
          </view>

          <view v-else-if="block.type === 'bullets'" class="bullet-list">
            <view v-for="(item, index) in block.items" :key="index" class="bullet-row">
              <view class="bullet-dot"></view>
              <view class="bullet-text">
                <text v-if="typeof item !== 'string' && item.title" class="bullet-title">{{ item.title }}：</text>
                <text>{{ typeof item === 'string' ? item : item.text }}</text>
              </view>
            </view>
          </view>

          <view v-else-if="block.type === 'callout'" class="callout" :class="block.tone || 'info'">
            <view class="callout-icon">{{ calloutIcon(block.tone) }}</view>
            <view class="callout-copy">
              <view v-if="block.title" class="callout-title">{{ block.title }}</view>
              <view class="callout-text">{{ block.text }}</view>
            </view>
          </view>

          <scroll-view v-else-if="block.type === 'table'" scroll-x class="table-scroll">
            <view class="data-table">
              <view class="table-row table-head">
                <view v-for="(head, index) in block.headers" :key="index" class="table-cell">{{ head }}</view>
              </view>
              <view v-for="(row, index) in block.rows" :key="index" class="table-row">
                <view v-for="(cell, ci) in row" :key="ci" class="table-cell">{{ cell }}</view>
              </view>
            </view>
          </scroll-view>
        </view>
      </view>

      <view v-if="article.faqs?.length" id="sec-faq" class="article-section faq-section">
        <view class="section-heading">常见问题</view>
        <view v-for="(faq, index) in article.faqs" :key="index" class="faq-item" @click="toggleFaq(index)">
          <view class="faq-q">
            <text>{{ faq.q }}</text>
            <text class="faq-arrow app-chevron" :class="faqOpen === index ? 'down' : 'right'"></text>
          </view>
          <view v-if="faqOpen === index" class="faq-a">{{ faq.a }}</view>
        </view>
      </view>

      <view v-if="article.tips?.length" class="article-section tips-section">
        <view class="section-heading">执行提示</view>
        <view class="tips-box">
          <view v-for="(tip, index) in article.tips" :key="index" class="tip-row">
            <text class="tip-check">✓</text>
            <text>{{ tip }}</text>
          </view>
        </view>
      </view>

      <view v-if="relatedRows.length" class="article-section related-section">
        <view class="section-heading">相关说明</view>
        <view class="related-list">
          <view v-for="row in relatedRows" :key="row.id" class="related-row" @click="openArticle(row.id)">
            <view class="related-icon" :style="{ color: categoryOf(row).color, background: categoryOf(row).tint }">
              {{ categoryIcon(categoryOf(row).icon) }}
            </view>
            <view class="related-copy">
              <view class="related-title">{{ row.title }}</view>
              <view class="related-desc">{{ row.summary }}</view>
            </view>
            <text class="row-arrow app-chevron right"></text>
          </view>
        </view>
      </view>

      <view class="feedback-cta">
        <view class="cta-icon">?</view>
        <view class="cta-copy">
          <view class="cta-title">这篇说明解决你的问题了吗？</view>
          <view class="cta-desc">页面与实际操作不一致，或步骤仍有疑惑，请告诉我们。</view>
        </view>
        <button class="btn btn-ghost cta-btn" @click="openFeedback">反馈</button>
      </view>

      <view class="article-pager">
        <view v-if="previousArticle" class="pager-btn" @click="openArticle(previousArticle.id)">
          <view class="pager-label">
            <text class="app-chevron left sm"></text>
            <text>上一篇</text>
          </view>
          <text class="pager-title">{{ previousArticle.title }}</text>
        </view>
        <view v-else></view>
        <view v-if="nextArticle" class="pager-btn next" @click="openArticle(nextArticle.id)">
          <view class="pager-label">
            <text>下一篇</text>
            <text class="app-chevron right sm"></text>
          </view>
          <text class="pager-title">{{ nextArticle.title }}</text>
        </view>
      </view>

      <view class="article-foot">{{ manual.manual.title }} · {{ manual.manual.version }}</view>
    </view>

    <view v-else class="missing-block">
      <view class="missing-icon">⌕</view>
      <view class="missing-title">没有找到这篇说明</view>
      <view class="missing-desc">内容可能已调整，返回说明书首页重新查找。</view>
      <button class="btn btn-primary missing-btn" @click="goBack">返回说明书</button>
    </view>

    <view v-if="feedbackOpen" class="feedback-mask" @click="feedbackOpen = false">
      <view class="feedback-modal" @click.stop>
        <view class="modal-head">
          <view>
            <view class="modal-title">说明纠错与建议</view>
            <view class="modal-desc">反馈会自动附带当前说明标题，便于定位内容。</view>
          </view>
          <text class="modal-close" @click="feedbackOpen = false">✕</text>
        </view>
        <view class="type-row">
          <view
            v-for="type in feedbackTypes"
            :key="type"
            class="type-chip"
            :class="{ on: feedbackType === type }"
            @click="feedbackType = type"
          >{{ type }}</view>
        </view>
        <textarea
          v-model="feedbackText"
          class="feedback-input"
          maxlength="2000"
          placeholder="请说明所在页面、操作步骤、预期结果和实际现象"
          cursor-spacing="24"
        />
        <view class="feedback-count">{{ feedbackText.length }}/2000</view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="feedbackOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :disabled="feedbackSending" @click="submitFeedback">
            {{ feedbackSending ? '提交中…' : '提交反馈' }}
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import {
  onLoad, onPageScroll, onReady, onShareAppMessage, onShareTimeline,
} from '@dcloudio/uni-app';
import manualContent from '@manual-shared/manual-content.js';
import { articleMarkdown } from '@manual-shared/manual-utils.js';
import { api } from '../../../utils/api.js';
import { isLoggedIn } from '../../../utils/auth.js';
import { enableShareMenu, shareContent, shareTimelineContent } from '../../utils/share.js';
import {
  loadBookmarks, loadProgress, recordHistory, saveArticleProgress, toggleBookmark,
} from '../../utils/storage.js';

const manual = manualContent;
const articleMap = new Map(manual.articles.map((row) => [row.id, row]));
const categoryMap = new Map(manual.categories.map((row) => [row.id, row]));
const iconMap = {
  compass: '◎', map: '⌖', calendar: '▦', users: '◉',
  library: '▤', briefcase: '▣', shield: '◇', wrench: '⚒',
};
const article = ref(null);
const bookmarked = ref(false);
const currentProgress = ref(0);
const faqOpen = ref(-1);
const feedbackOpen = ref(false);
const feedbackText = ref('');
const feedbackSending = ref(false);
const feedbackType = ref('内容纠错');
const feedbackTypes = ['内容纠错', '步骤缺失', '功能建议', '其他问题'];
let contentHeight = 0;
let lastSaved = -1;
let articleId = '';

const category = computed(() => {
  const row = categoryMap.get(article.value?.category) || manual.categories[0];
  return { ...row, tint: `${row.color}14` };
});
const articleIndex = computed(() => manual.articles.findIndex((row) => row.id === articleId));
const previousArticle = computed(() => (articleIndex.value > 0 ? manual.articles[articleIndex.value - 1] : null));
const nextArticle = computed(() => (
  articleIndex.value >= 0 && articleIndex.value < manual.articles.length - 1
    ? manual.articles[articleIndex.value + 1]
    : null
));
const relatedRows = computed(() => (
  (article.value?.related || []).map((id) => articleMap.get(id)).filter(Boolean)
));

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

function calloutIcon(tone) {
  return { tip: '✓', info: 'i', warn: '!', danger: '!' }[tone] || 'i';
}

function goBack() {
  const pages = getCurrentPages();
  if (pages.length > 1) uni.navigateBack();
  else uni.reLaunch({ url: '/packageHelp/pages/home/main' });
}

function openArticle(id) {
  uni.redirectTo({ url: `/packageHelp/pages/article/main?id=${encodeURIComponent(id)}` });
}

function toggleSave() {
  if (!article.value) return;
  const rows = toggleBookmark(article.value.id);
  bookmarked.value = rows.includes(article.value.id);
  uni.showToast({ title: bookmarked.value ? '已收藏' : '已取消收藏', icon: 'none' });
}

function copyArticle() {
  if (!article.value) return;
  uni.setClipboardData({
    data: articleMarkdown(article.value, category.value.title),
    success: () => uni.showToast({ title: '全文已复制', icon: 'success' }),
  });
}

function jumpSection(id) {
  uni.pageScrollTo({ selector: `#sec-${id}`, duration: 240 });
}

function toggleFaq(index) {
  faqOpen.value = faqOpen.value === index ? -1 : index;
}

function openFeedback() {
  if (!isLoggedIn()) {
    uni.showModal({
      title: '登录后提交',
      content: '说明书可以免登录阅读，提交纠错与建议需要登录账号。',
      confirmText: '去登录',
      cancelText: '继续阅读',
      success: (res) => {
        if (res.confirm) uni.navigateTo({ url: '/pages/profile/main' });
      },
    });
    return;
  }
  feedbackOpen.value = true;
}

async function submitFeedback() {
  const text = feedbackText.value.trim();
  if (!text) return uni.showToast({ title: '请填写具体问题', icon: 'none' });
  feedbackSending.value = true;
  try {
    const titleLine = article.value ? `相关说明：${article.value.title}\n` : '';
    await api.feedback({
      content: `【说明书${feedbackType.value}】\n${titleLine}\n${text}`,
    });
    feedbackText.value = '';
    feedbackOpen.value = false;
    uni.showToast({ title: '反馈已提交', icon: 'success' });
  } finally {
    feedbackSending.value = false;
  }
}

function updateScrollProgress(scrollTop) {
  if (!contentHeight) return;
  const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync();
  const max = Math.max(1, contentHeight - info.windowHeight + 60);
  const percent = Math.max(0, Math.min(100, Math.round((scrollTop / max) * 100)));
  if (percent === currentProgress.value) return;
  currentProgress.value = percent;
  if (Math.abs(percent - lastSaved) >= 4 || (percent >= 90 && lastSaved < 90)) {
    lastSaved = percent;
    saveArticleProgress(articleId, percent);
  }
}

onLoad((options) => {
  enableShareMenu();
  articleId = String(options?.id || '');
  article.value = articleMap.get(articleId) || null;
  if (!article.value) return;
  uni.setNavigationBarTitle({ title: article.value.title });
  bookmarked.value = loadBookmarks().includes(articleId);
  recordHistory(articleId);
  currentProgress.value = loadProgress()[articleId]?.percent || 0;
  lastSaved = currentProgress.value;
});

onReady(() => {
  setTimeout(() => {
    uni.createSelectorQuery()
      .select('.article-shell')
      .boundingClientRect((rect) => {
        contentHeight = Number(rect?.height) || 0;
      })
      .exec();
  }, 120);
});

onPageScroll((event) => updateScrollProgress(Number(event.scrollTop) || 0));
onShareAppMessage(() => shareContent({
  title: article.value?.title || '工科竞赛导航使用说明书',
  path: article.value
    ? `/packageHelp/pages/article/main?id=${encodeURIComponent(article.value.id)}`
    : '/packageHelp/pages/home/main',
}));
onShareTimeline(() => shareTimelineContent({
  title: article.value?.title || '工科竞赛导航使用说明书',
  query: article.value ? `id=${encodeURIComponent(article.value.id)}` : '',
}));
</script>

<style lang="scss" scoped>
.article-page { min-height: 100vh; padding-bottom: calc(46rpx + env(safe-area-inset-bottom)); background: #f8fafc; }
.read-line { position: fixed; top: 0; left: 0; z-index: 100; height: 5rpx; max-width: 100%; background: #2563eb; }
.article-shell { margin: 20rpx; padding: 0 28rpx 34rpx; border: 1rpx solid #e2e8f0; border-radius: 18rpx; background: #fff; }
.article-toolbar { display: flex; align-items: center; justify-content: space-between; min-height: 88rpx; border-bottom: 1rpx solid #e2e8f0; }
.back-btn { display: inline-flex; align-items: center; gap: 6rpx; color: #64748b; font-size: 24rpx; padding: 15rpx 0; }
.toolbar-actions { display: flex; gap: 10rpx; }
.tool-btn { display: flex; align-items: center; gap: 5rpx; padding: 9rpx 13rpx; border: 1rpx solid #e2e8f0; border-radius: 9rpx; color: #64748b; font-size: 21rpx; }
.tool-btn.on { border-color: #93b4f5; background: #eff6ff; color: #2563eb; }
.article-head { padding: 30rpx 0 24rpx; }
.article-kicker { display: flex; align-items: center; gap: 10rpx; }
.cat-pill, .feature-pill { padding: 6rpx 13rpx; border-radius: 999rpx; font-size: 20rpx; font-weight: 600; }
.feature-pill { background: #fef3c7; color: #b45309; }
.article-title { margin-top: 18rpx; color: #1e293b; font-size: 44rpx; line-height: 1.28; font-weight: 800; }
.article-summary { margin-top: 14rpx; color: #64748b; font-size: 26rpx; line-height: 1.75; }
.article-meta { display: flex; flex-wrap: wrap; gap: 10rpx 20rpx; margin-top: 20rpx; color: #94a3b8; font-size: 20rpx; }
.progress-box { margin-top: 22rpx; padding: 16rpx 18rpx; border: 1rpx solid #e2e8f0; border-radius: 12rpx; background: #f8fafc; }
.progress-copy { display: flex; justify-content: space-between; color: #94a3b8; font-size: 20rpx; }
.progress-copy text:last-child { color: #334155; font-weight: 700; }
.progress-track { height: 7rpx; margin-top: 10rpx; overflow: hidden; border-radius: 999rpx; background: #e2e8f0; }
.progress-fill { height: 100%; border-radius: inherit; background: #2563eb; transition: width .15s linear; }
.article-lead { padding: 5rpx 0 5rpx 18rpx; border-left: 5rpx solid #2563eb; color: #475569; font-size: 25rpx; line-height: 1.8; }
.section-nav { margin: 26rpx -28rpx 0; padding: 0 28rpx; white-space: nowrap; }
.section-nav-row { display: inline-flex; gap: 10rpx; padding-bottom: 6rpx; }
.section-chip { padding: 9rpx 15rpx; border: 1rpx solid #e2e8f0; border-radius: 999rpx; background: #fff; color: #64748b; font-size: 21rpx; }
.article-section { padding-top: 38rpx; }
.section-heading { margin-bottom: 18rpx; color: #1e293b; font-size: 34rpx; line-height: 1.4; font-weight: 800; }
.block-wrap { margin-bottom: 6rpx; }
.block-para { margin-bottom: 20rpx; color: #475569; font-size: 26rpx; line-height: 1.85; }
.step-list { display: grid; gap: 14rpx; margin-bottom: 22rpx; }
.step-row { display: flex; align-items: flex-start; gap: 14rpx; padding: 18rpx; border: 1rpx solid #e2e8f0; border-radius: 13rpx; background: #f8fafc; }
.step-no { flex: none; width: 46rpx; height: 46rpx; line-height: 46rpx; border-radius: 50%; background: #2563eb; color: #fff; font-size: 21rpx; font-weight: 700; text-align: center; }
.step-copy { flex: 1; min-width: 0; }
.step-title { color: #1e293b; font-size: 26rpx; font-weight: 700; line-height: 1.5; }
.step-text { margin-top: 5rpx; color: #64748b; font-size: 24rpx; line-height: 1.7; }
.step-tip { margin-top: 7rpx; color: #b45309; font-size: 22rpx; line-height: 1.6; }
.bullet-list { display: grid; gap: 12rpx; margin-bottom: 22rpx; }
.bullet-row { display: flex; align-items: flex-start; gap: 12rpx; }
.bullet-dot { flex: none; width: 10rpx; height: 10rpx; margin-top: 15rpx; border-radius: 50%; background: #2563eb; }
.bullet-text { flex: 1; color: #64748b; font-size: 24rpx; line-height: 1.75; }
.bullet-title { color: #334155; font-weight: 700; }
.callout { display: flex; align-items: flex-start; gap: 14rpx; margin: 20rpx 0 24rpx; padding: 18rpx; border: 1rpx solid #e2e8f0; border-left: 7rpx solid #2563eb; border-radius: 12rpx; background: #eff6ff; }
.callout.tip { border-left-color: #16a34a; background: #f0fdf4; }
.callout.warn { border-left-color: #d97706; background: #fef3c7; }
.callout.danger { border-left-color: #dc2626; background: #fee2e2; }
.callout-icon { flex: none; width: 38rpx; height: 38rpx; line-height: 38rpx; text-align: center; border-radius: 50%; background: rgba(255,255,255,.7); color: #2563eb; font-size: 22rpx; font-weight: 800; }
.callout.warn .callout-icon { color: #b45309; }
.callout.danger .callout-icon { color: #dc2626; }
.callout.tip .callout-icon { color: #15803d; }
.callout-copy { flex: 1; min-width: 0; }
.callout-title { color: #334155; font-size: 24rpx; font-weight: 700; }
.callout-text { margin-top: 4rpx; color: #475569; font-size: 23rpx; line-height: 1.7; }
.table-scroll { width: 100%; margin: 18rpx 0 24rpx; border: 1rpx solid #e2e8f0; border-radius: 12rpx; white-space: nowrap; }
.data-table { min-width: 900rpx; }
.table-row { display: flex; border-bottom: 1rpx solid #e2e8f0; }
.table-row:last-child { border-bottom: none; }
.table-cell { width: 32%; min-width: 220rpx; padding: 15rpx 16rpx; color: #64748b; font-size: 22rpx; line-height: 1.6; white-space: normal; }
.table-head { background: #f1f5f9; }
.table-head .table-cell { color: #475569; font-size: 21rpx; font-weight: 700; }
.faq-section { border-top: 1rpx solid #e2e8f0; margin-top: 38rpx; }
.faq-item { border-bottom: 1rpx solid #e2e8f0; }
.faq-q { display: flex; align-items: center; justify-content: space-between; gap: 20rpx; padding: 24rpx 2rpx; color: #334155; font-size: 25rpx; font-weight: 700; line-height: 1.6; }
.faq-arrow { color: #94a3b8; }
.faq-a { padding: 0 0 22rpx; color: #64748b; font-size: 24rpx; line-height: 1.75; }
.tips-box { padding: 18rpx 20rpx; border: 1rpx solid #e2e8f0; border-radius: 12rpx; background: #f8fafc; }
.tip-row { display: flex; align-items: flex-start; gap: 10rpx; padding: 6rpx 0; color: #475569; font-size: 23rpx; line-height: 1.7; }
.tip-check { color: #16a34a; font-weight: 800; }
.related-list { overflow: hidden; border: 1rpx solid #e2e8f0; border-radius: 14rpx; background: #fff; }
.related-row { display: flex; align-items: center; gap: 14rpx; padding: 20rpx; border-bottom: 1rpx solid #e2e8f0; }
.related-row:last-child { border-bottom: none; }
.related-icon { flex: none; width: 54rpx; height: 54rpx; line-height: 54rpx; text-align: center; border-radius: 12rpx; font-size: 25rpx; }
.related-copy { flex: 1; min-width: 0; }
.related-title { color: #1e293b; font-size: 25rpx; font-weight: 700; line-height: 1.45; }
.related-desc { display: -webkit-box; overflow: hidden; margin-top: 4rpx; color: #64748b; font-size: 21rpx; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.row-arrow { color: #94a3b8; font-size: 36rpx; }
.feedback-cta { display: flex; align-items: center; gap: 16rpx; margin-top: 34rpx; padding: 20rpx; border: 1rpx solid #e2e8f0; border-radius: 14rpx; background: #f8fafc; }
.cta-icon { flex: none; width: 58rpx; height: 58rpx; line-height: 58rpx; text-align: center; border-radius: 50%; background: #eff6ff; color: #2563eb; font-size: 28rpx; font-weight: 800; }
.cta-copy { flex: 1; min-width: 0; }
.cta-title { color: #334155; font-size: 24rpx; font-weight: 700; }
.cta-desc { margin-top: 4rpx; color: #64748b; font-size: 20rpx; line-height: 1.55; }
.cta-btn { flex: none; width: 120rpx; height: 60rpx; font-size: 22rpx; }
.article-pager { display: flex; justify-content: space-between; gap: 16rpx; margin-top: 28rpx; padding-top: 22rpx; border-top: 1rpx solid #e2e8f0; }
.pager-btn { display: flex; flex-direction: column; gap: 4rpx; max-width: 47%; }
.pager-btn.next { text-align: right; margin-left: auto; }
.pager-label { display: inline-flex; align-items: center; gap: 5rpx; color: #94a3b8; font-size: 20rpx; }
.pager-title { color: #475569; font-size: 22rpx; font-weight: 600; line-height: 1.5; }
.article-foot { margin-top: 26rpx; color: #94a3b8; font-size: 19rpx; text-align: center; }
.missing-block { padding: 150rpx 40rpx; text-align: center; }
.missing-icon { color: #94a3b8; font-size: 80rpx; }
.missing-title { margin-top: 18rpx; color: #1e293b; font-size: 32rpx; font-weight: 800; }
.missing-desc { margin-top: 10rpx; color: #64748b; font-size: 24rpx; line-height: 1.6; }
.missing-btn { width: 320rpx; margin: 30rpx auto 0; }
.feedback-mask { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 30rpx; background: rgba(15,23,42,.5); }
.feedback-modal { width: 100%; max-width: 660rpx; max-height: 86vh; overflow-y: auto; padding: 30rpx; border-radius: 20rpx; background: #fff; }
.modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }
.modal-title { color: #1e293b; font-size: 32rpx; font-weight: 800; }
.modal-desc { margin-top: 7rpx; color: #64748b; font-size: 21rpx; line-height: 1.55; }
.modal-close { padding: 8rpx 10rpx; color: #94a3b8; font-size: 30rpx; }
.type-row { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 22rpx; }
.type-chip { padding: 9rpx 16rpx; border-radius: 999rpx; background: #f1f5f9; color: #64748b; font-size: 22rpx; }
.type-chip.on { background: #eff6ff; color: #2563eb; font-weight: 700; }
.feedback-input { width: 100%; height: 260rpx; margin-top: 20rpx; padding: 18rpx; box-sizing: border-box; border: 1rpx solid #e2e8f0; border-radius: 12rpx; background: #f8fafc; color: #334155; font-size: 24rpx; line-height: 1.6; }
.feedback-count { margin-top: 7rpx; color: #94a3b8; font-size: 19rpx; text-align: right; }
.modal-actions { display: flex; gap: 14rpx; margin-top: 20rpx; }
.modal-btn { flex: 1; height: 76rpx; font-size: 25rpx; }
</style>
