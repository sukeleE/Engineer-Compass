<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  ArrowLeft, ArrowRight, BookOpen, Bookmark, BriefcaseBusiness, CalendarDays,
  Check, ChevronRight, Clock3, Compass, Download, FileDown, History, Home,
  Info, Library, LifeBuoy, Map as MapIcon, Menu, MessageCircleQuestion, Monitor, Printer,
  Search, Send, ShieldCheck, Smartphone, Sparkles, Users, Wrench, X,
} from '@lucide/vue';
import manualContent from '@manual-shared/manual-content.js';
import {
  articleMarkdown, fullManualMarkdown, normalizeText, searchArticles,
} from '@manual-shared/manual-utils.js';
import ManualBlocks from './ManualBlocks.vue';
import {
  downloadText, loadBookmarks, loadHistory, loadProgress,
  recordHistory, saveArticleProgress, toggleBookmark,
} from '../../manual/storage.js';
import { api } from '../../api.js';
import auth from '../../auth.js';

const route = useRoute();
const router = useRouter();
const categories = manualContent.categories;
const allArticles = manualContent.articles;
const articleMap = new Map(allArticles.map((article) => [article.id, article]));
const categoryMap = new Map(categories.map((category) => [category.id, category]));

const categoryIcons = {
  compass: Compass,
  map: MapIcon,
  calendar: CalendarDays,
  users: Users,
  library: Library,
  briefcase: BriefcaseBusiness,
  shield: ShieldCheck,
  wrench: Wrench,
};

const query = ref('');
const activeAudience = ref('all');
const activePlatform = ref('all');
const mobileNavOpen = ref(false);
const articleRef = ref(null);
const articleBodyRef = ref(null);
const scrollProgress = ref(0);
const lastSavedProgress = ref(-1);
const activeSection = ref('');
const feedbackOpen = ref(false);
const feedbackType = ref('内容纠错');
const feedbackText = ref('');
const feedbackSending = ref(false);
const bookmarks = ref(loadBookmarks());
const history = ref(loadHistory());
const progressMap = ref(loadProgress());

const activeId = computed(() => String(route.params.articleId || ''));
const activeArticle = computed(() => articleMap.get(activeId.value) || null);
const activeCategory = computed(() => (activeArticle.value ? '' : String(route.query.c || '')));
const activeCategoryRow = computed(() => categoryMap.get(activeCategory.value) || null);
const searchResults = computed(() => searchArticles(allArticles, query.value));
const searching = computed(() => !!normalizeText(query.value));

const roleArticles = computed(() => allArticles.filter((article) => (
  (activeAudience.value === 'all' || article.audiences.includes(activeAudience.value))
  && (activePlatform.value === 'all' || article.platforms.includes(activePlatform.value))
)));
const featuredArticles = computed(() => roleArticles.value.filter((article) => article.featured).slice(0, 6));
const quickPath = computed(() => (
  manualContent.quickPaths.find((row) => row.audience === activeAudience.value)
  || manualContent.quickPaths[0]
));
const quickPathArticles = computed(() => quickPath.value.articles.map((id) => articleMap.get(id)).filter(Boolean));
const categoryRows = computed(() => categories.map((category) => ({
  ...category,
  count: roleArticles.value.filter((article) => article.category === category.id).length,
})));
const categoryArticles = computed(() => (
  activeCategoryRow.value
    ? roleArticles.value.filter((article) => article.category === activeCategoryRow.value.id)
    : []
));
const recentRows = computed(() => history.value
  .map((row) => ({ article: articleMap.get(row.id), at: row.at, progress: progressMap.value[row.id]?.percent || 0 }))
  .filter((row) => row.article)
  .slice(0, 5));
const bookmarkRows = computed(() => bookmarks.value.map((id) => articleMap.get(id)).filter(Boolean).slice(0, 8));
const completedCount = computed(() => Object.values(progressMap.value).filter((row) => row?.read).length);
const completedPercent = computed(() => Math.round((completedCount.value / allArticles.length) * 100));
const currentProgress = computed(() => (
  activeArticle.value ? Math.max(scrollProgress.value, progressMap.value[activeArticle.value.id]?.percent || 0) : 0
));
const articleIndex = computed(() => allArticles.findIndex((article) => article.id === activeId.value));
const previousArticle = computed(() => (articleIndex.value > 0 ? allArticles[articleIndex.value - 1] : null));
const nextArticle = computed(() => (
  articleIndex.value >= 0 && articleIndex.value < allArticles.length - 1
    ? allArticles[articleIndex.value + 1]
    : null
));
const relatedArticles = computed(() => (
  (activeArticle.value?.related || []).map((id) => articleMap.get(id)).filter(Boolean)
));
const heroImage = computed(() => '/manual-assets/app-home-desktop.png');
const activeCategoryTitle = computed(() => categoryMap.get(activeArticle.value?.category)?.title || '');
const activeIsBookmarked = computed(() => !!activeArticle.value && bookmarks.value.includes(activeArticle.value.id));

function categoryIcon(name) {
  return categoryIcons[name] || BookOpen;
}

function articleCategory(article) {
  return categoryMap.get(article?.category);
}

function openArticle(id) {
  if (!articleMap.has(id)) return;
  mobileNavOpen.value = false;
  router.push({ name: 'manual-article', params: { articleId: id } });
}

function openCategory(id) {
  if (!categoryMap.has(id)) return;
  mobileNavOpen.value = false;
  query.value = '';
  router.push({ name: 'manual', query: { c: id } });
}

function goHome() {
  mobileNavOpen.value = false;
  query.value = '';
  router.push({ name: 'manual' });
}

function clearSearch() {
  query.value = '';
  nextTick(focusSearch);
}

function toggleSave() {
  if (!activeArticle.value) return;
  bookmarks.value = toggleBookmark(activeArticle.value.id);
  ElMessage.success(activeIsBookmarked.value ? '已加入收藏' : '已取消收藏');
}

function scrollToSection(id) {
  const el = document.getElementById(`m-section-${id}`);
  if (!el) return;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 84, behavior: 'smooth' });
}

function openPrint(articleId = '') {
  const suffix = articleId ? `?article=${encodeURIComponent(articleId)}` : '';
  window.open(`/manual-print${suffix}`, '_blank', 'noopener');
}

function safeFilename(text) {
  return String(text || '说明书').replace(/[\\/:*?"<>|]/g, '-');
}

function downloadArticle() {
  if (!activeArticle.value) return;
  downloadText(
    `${safeFilename(activeArticle.value.title)}.md`,
    articleMarkdown(activeArticle.value, activeCategoryTitle.value),
  );
}

function downloadAll() {
  downloadText(
    `Engineer-Compass-使用说明书-${manualContent.manual.version}.md`,
    fullManualMarkdown(manualContent),
  );
}

function openFeedback() {
  if (!auth.token) {
    ElMessage.warning('登录后即可提交说明纠错与建议');
    router.push({ name: 'login', query: { redirect: route.fullPath } });
    return;
  }
  feedbackOpen.value = true;
}

async function submitFeedback() {
  const text = feedbackText.value.trim();
  if (!text) return ElMessage.warning('请填写需要反馈的内容');
  feedbackSending.value = true;
  try {
    const articleLine = activeArticle.value ? `相关说明：${activeArticle.value.title}\n` : '';
    const pageLine = `页面：${window.location.href}\n`;
    await api.feedback({ content: `【说明书${feedbackType.value}】\n${articleLine}${pageLine}\n${text}` });
    feedbackText.value = '';
    feedbackOpen.value = false;
    ElMessage.success('反馈已提交，感谢你的帮助');
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    feedbackSending.value = false;
  }
}

function audienceLabel(id) {
  return manualContent.audiences.find((row) => row.id === id)?.label || id;
}

function platformLabel(id) {
  return id === 'web' ? '网页端' : id === 'mp' ? '小程序' : id;
}

function formatDate(timestamp) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

function updateArticleProgress() {
  if (!activeArticle.value || !articleBodyRef.value) {
    scrollProgress.value = 0;
    activeSection.value = '';
    return;
  }
  const top = articleBodyRef.value.getBoundingClientRect().top + window.scrollY;
  const height = Math.max(1, articleBodyRef.value.offsetHeight - window.innerHeight * 0.45);
  const next = Math.max(0, Math.min(100, Math.round(((window.scrollY - top + window.innerHeight * 0.18) / height) * 100)));
  scrollProgress.value = next;
  if (Math.abs(next - lastSavedProgress.value) >= 3 || (next >= 90 && lastSavedProgress.value < 90)) {
    lastSavedProgress.value = next;
    progressMap.value = saveArticleProgress(activeArticle.value.id, next);
  }
  let current = '';
  for (const section of activeArticle.value.sections || []) {
    const el = document.getElementById(`m-section-${section.id}`);
    if (el && el.getBoundingClientRect().top <= 130) current = section.id;
  }
  activeSection.value = current || activeArticle.value.sections?.[0]?.id || '';
}

let rafPending = false;
function onScroll() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    updateArticleProgress();
  });
}

function onKeydown(event) {
  const tag = String(event.target?.tagName || '').toLowerCase();
  const typing = ['input', 'textarea', 'select'].includes(tag) || event.target?.isContentEditable;
  if (event.key === '/' && !typing) {
    event.preventDefault();
    focusSearch();
  }
  if (event.key === 'Escape' && mobileNavOpen.value) mobileNavOpen.value = false;
  if (event.key === 'Escape' && query.value && document.activeElement?.getAttribute('type') === 'search') query.value = '';
}

function focusSearch() {
  const inputs = [...document.querySelectorAll('.manual-page input[type="search"]')];
  const input = inputs.find((row) => row.offsetParent !== null) || inputs[0];
  input?.focus();
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('keydown', onKeydown);
  if (activeId.value) history.value = recordHistory(activeId.value);
  nextTick(updateArticleProgress);
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('keydown', onKeydown);
});

watch(activeId, async (id) => {
  mobileNavOpen.value = false;
  query.value = '';
  articleRef.value = null;
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (id && articleMap.has(id)) {
    history.value = recordHistory(id);
    lastSavedProgress.value = progressMap.value[id]?.percent || 0;
    scrollProgress.value = lastSavedProgress.value;
    activeSection.value = articleMap.get(id)?.sections?.[0]?.id || '';
    await nextTick();
    updateArticleProgress();
  }
});

watch(query, () => {
  if (normalizeText(query.value)) window.scrollTo({ top: 0, behavior: 'auto' });
});

watch(() => route.query.c, () => {
  if (!activeArticle.value) window.scrollTo({ top: 0, behavior: 'auto' });
});
</script>

<template>
  <div class="manual-page">
    <div class="reading-line" :style="{ width: `${activeArticle ? currentProgress : 0}%` }"></div>

    <div class="manual-toolbar">
      <router-link class="mt-home" to="/" title="返回工作台" aria-label="返回工作台"><Home :size="18" /></router-link>
      <button class="mt-menu" type="button" aria-label="打开说明目录" @click="mobileNavOpen = true">
        <Menu :size="18" />
        <span>说明目录</span>
      </button>
      <button class="mt-search" type="button" @click="focusSearch">
        <Search :size="16" />
        <span>{{ searching ? '查看搜索结果' : '搜索功能或问题' }}</span>
      </button>
    </div>

    <div v-if="mobileNavOpen" class="manual-backdrop" @click="mobileNavOpen = false"></div>

    <div class="manual-shell">
      <aside class="manual-sidebar" :class="{ open: mobileNavOpen }">
        <div class="side-top">
          <button class="side-brand" type="button" @click="goHome">
            <span class="side-mark"><BookOpen :size="21" /></span>
            <span>
              <b>使用说明书</b>
              <small>Engineer-Compass</small>
            </span>
          </button>
          <button class="side-close" type="button" aria-label="关闭目录" @click="mobileNavOpen = false">
            <X :size="18" />
          </button>
        </div>

        <label class="side-search">
          <Search :size="16" />
          <input
            v-model="query"
            type="search"
            placeholder="搜索功能、按钮或问题"
            aria-label="搜索说明书"
          />
          <kbd v-if="!query">/</kbd>
          <button v-else type="button" aria-label="清空搜索" @click="clearSearch"><X :size="14" /></button>
        </label>

        <router-link class="side-workbench" to="/">
          <Home :size="15" />
          <span>返回工作台</span>
        </router-link>

        <nav class="side-nav" aria-label="说明书章节">
          <button type="button" :class="{ on: !activeArticle && !activeCategory && !searching }" @click="goHome">
            <Home :size="16" />
            <span>说明首页</span>
          </button>
          <button
            v-for="cat in categoryRows"
            :key="cat.id"
            type="button"
            :class="{ on: activeCategory === cat.id && !activeArticle && !searching }"
            @click="openCategory(cat.id)"
          >
            <component :is="categoryIcon(cat.icon)" :size="16" />
            <span>{{ cat.title }}</span>
            <small>{{ cat.count }}</small>
          </button>
        </nav>

        <div class="side-section">
          <div class="side-label">我的说明</div>
          <button type="button" class="side-mini" @click="goHome">
            <Bookmark :size="15" />
            <span>收藏的说明</span>
            <small>{{ bookmarkRows.length }}</small>
          </button>
          <button type="button" class="side-mini" @click="goHome">
            <History :size="15" />
            <span>最近阅读</span>
            <small>{{ recentRows.length }}</small>
          </button>
        </div>

        <div class="side-progress">
          <div class="sp-head">
            <span>阅读进度</span>
            <b>{{ completedCount }}/{{ allArticles.length }}</b>
          </div>
          <div class="sp-track"><span :style="{ width: `${completedPercent}%` }"></span></div>
          <p>读过的说明会保存在当前设备。</p>
        </div>

        <div class="side-actions">
          <button type="button" @click="openPrint()"><Printer :size="15" />打印全书</button>
          <button type="button" @click="downloadAll"><FileDown :size="15" />下载 Markdown</button>
        </div>
      </aside>

      <main class="manual-main">
        <!-- 全文搜索 -->
        <section v-if="searching" class="manual-view">
          <div class="view-head">
            <button class="back-link" type="button" @click="clearSearch"><ArrowLeft :size="16" />返回说明</button>
            <span class="eyebrow">全文搜索</span>
            <h1>“{{ query.trim() }}”的搜索结果</h1>
            <p>共找到 {{ searchResults.length }} 篇说明，结果会同时匹配标题、摘要、正文和常见问题。</p>
          </div>
          <div v-if="searchResults.length" class="search-results">
            <button
              v-for="row in searchResults"
              :key="row.id"
              type="button"
              class="result-row"
              @click="openArticle(row.id)"
            >
              <span class="result-icon" :style="{ color: articleCategory(row)?.color }">
                <component :is="categoryIcon(articleCategory(row)?.icon)" :size="19" />
              </span>
              <span class="result-copy">
                <span class="result-meta">{{ articleCategory(row)?.title }} · {{ row.readMinutes }} 分钟</span>
                <b>{{ row.title }}</b>
                <small>{{ row.excerpt }}</small>
              </span>
              <ChevronRight :size="18" />
            </button>
          </div>
          <div v-else class="empty-search">
            <Search :size="34" />
            <b>没有匹配的说明</b>
            <p>试试更短的关键词，例如“预约”“导出”“权限”或“通知”。</p>
            <button type="button" class="plain-btn" @click="openFeedback">提交缺失内容</button>
          </div>
        </section>

        <!-- 单篇说明 -->
        <article v-else-if="activeArticle" ref="articleRef" class="manual-view article-view">
          <div class="article-top">
            <button class="back-link" type="button" @click="goHome"><ArrowLeft :size="16" />全部说明</button>
            <div class="article-actions">
              <button type="button" :class="{ active: activeIsBookmarked }" @click="toggleSave">
                <Bookmark :size="16" :fill="activeIsBookmarked ? 'currentColor' : 'none'" />
                <span>{{ activeIsBookmarked ? '已收藏' : '收藏' }}</span>
              </button>
              <button type="button" @click="openPrint(activeArticle.id)"><Printer :size="16" /><span>打印</span></button>
              <button type="button" @click="downloadArticle"><Download :size="16" /><span>导出</span></button>
            </div>
          </div>

          <header class="article-header">
            <div class="article-kicker">
              <span class="cat-pill" :style="{ '--cat-color': articleCategory(activeArticle)?.color }">
                <component :is="categoryIcon(articleCategory(activeArticle)?.icon)" :size="14" />
                {{ articleCategory(activeArticle)?.title }}
              </span>
              <span v-if="activeArticle.featured" class="featured-pill"><Sparkles :size="13" />推荐阅读</span>
            </div>
            <h1>{{ activeArticle.title }}</h1>
            <p class="article-summary">{{ activeArticle.summary }}</p>
            <div class="article-meta">
              <span><Clock3 :size="14" />约 {{ activeArticle.readMinutes }} 分钟</span>
              <span><CalendarDays :size="14" />更新于 {{ activeArticle.updated }}</span>
              <span><Users :size="14" />{{ activeArticle.audiences.map(audienceLabel).join(' / ') }}</span>
              <span>
                <Monitor v-if="activeArticle.platforms.includes('web')" :size="14" />
                <Smartphone v-if="activeArticle.platforms.includes('mp')" :size="14" />
                {{ activeArticle.platforms.map(platformLabel).join(' / ') }}
              </span>
            </div>
          </header>

          <div v-if="currentProgress > 0" class="article-progress-note">
            <div>
              <span>本页阅读进度</span>
              <b>{{ currentProgress }}%</b>
            </div>
            <div class="apn-track"><span :style="{ width: `${currentProgress}%` }"></span></div>
          </div>

          <div class="article-lead">{{ activeArticle.intro }}</div>

          <div ref="articleBodyRef" class="article-body">
            <section
              v-for="section in activeArticle.sections"
              :id="`m-section-${section.id}`"
              :key="section.id"
              class="article-section"
            >
              <h2>{{ section.title }}</h2>
              <ManualBlocks :blocks="section.blocks" />
            </section>

            <section v-if="activeArticle.faqs?.length" id="m-section-faq" class="article-section faq-section">
              <h2>常见问题</h2>
              <details v-for="(faq, index) in activeArticle.faqs" :key="index" class="faq-item">
                <summary><span>{{ faq.q }}</span><ChevronRight :size="17" /></summary>
                <p>{{ faq.a }}</p>
              </details>
            </section>

            <section v-if="activeArticle.tips?.length" class="article-section">
              <h2>执行提示</h2>
              <div class="tips-box">
                <div v-for="(tip, index) in activeArticle.tips" :key="index">
                  <Check :size="16" />
                  <span>{{ tip }}</span>
                </div>
              </div>
            </section>
          </div>

          <section v-if="relatedArticles.length" class="related-section">
            <div class="section-title-row">
              <h2>相关说明</h2>
              <span>继续解决上下游问题</span>
            </div>
            <div class="related-grid">
              <button v-for="row in relatedArticles" :key="row.id" type="button" @click="openArticle(row.id)">
                <component :is="categoryIcon(articleCategory(row)?.icon)" :size="17" />
                <span>
                  <b>{{ row.title }}</b>
                  <small>{{ row.summary }}</small>
                </span>
                <ArrowRight :size="16" />
              </button>
            </div>
          </section>

          <section class="feedback-strip">
            <div class="fs-icon"><MessageCircleQuestion :size="23" /></div>
            <div>
              <b>这篇说明解决了你的问题吗？</b>
              <p>如果页面与实际操作不一致，或仍有步骤没讲清，请把页面和现象告诉我们。</p>
            </div>
            <button type="button" @click="openFeedback"><Send :size="15" />纠错与建议</button>
          </section>

          <nav class="article-pager" aria-label="上一篇和下一篇">
            <button v-if="previousArticle" type="button" @click="openArticle(previousArticle.id)">
              <ArrowLeft :size="16" />
              <span><small>上一篇</small><b>{{ previousArticle.title }}</b></span>
            </button>
            <span v-else></span>
            <button v-if="nextArticle" type="button" class="next" @click="openArticle(nextArticle.id)">
              <span><small>下一篇</small><b>{{ nextArticle.title }}</b></span>
              <ArrowRight :size="16" />
            </button>
          </nav>
        </article>

        <!-- 分类列表 -->
        <section v-else-if="activeCategoryRow" class="manual-view">
          <div class="view-head category-view-head" :style="{ '--cat-color': activeCategoryRow.color }">
            <button class="back-link" type="button" @click="goHome"><ArrowLeft :size="16" />说明首页</button>
            <span class="big-cat-icon"><component :is="categoryIcon(activeCategoryRow.icon)" :size="26" /></span>
            <span class="eyebrow">{{ categoryArticles.length }} 篇说明</span>
            <h1>{{ activeCategoryRow.title }}</h1>
            <p>{{ activeCategoryRow.description }}</p>
          </div>
          <div class="category-list">
            <button v-for="row in categoryArticles" :key="row.id" type="button" class="category-row" @click="openArticle(row.id)">
              <span class="cr-index">{{ String(categoryArticles.indexOf(row) + 1).padStart(2, '0') }}</span>
              <span class="cr-copy">
                <span class="cr-meta">{{ row.readMinutes }} 分钟 · {{ row.platforms.map(platformLabel).join(' / ') }}</span>
                <b>{{ row.title }}</b>
                <small>{{ row.summary }}</small>
              </span>
              <ChevronRight :size="18" />
            </button>
          </div>
        </section>

        <!-- 说明首页 -->
        <div v-else class="manual-view home-view">
          <section class="home-hero">
            <div class="hero-copy">
              <div class="hero-eyebrow"><BookOpen :size="15" />帮助中心 · {{ manualContent.manual.version }}</div>
              <h1>工科竞赛导航<br />使用说明书</h1>
              <p>{{ manualContent.manual.description }}</p>
              <label class="hero-search">
                <Search :size="19" />
                <input
                  v-model="query"
                  type="search"
                  placeholder="搜索：预约冲突、导出计划、角色权限…"
                  aria-label="搜索说明书"
                />
                <kbd>/</kbd>
              </label>
              <div class="hero-stats">
                <span><BookOpen :size="15" />{{ allArticles.length }} 篇完整说明</span>
                <span><Check :size="15" />覆盖网页端与小程序</span>
              </div>
            </div>
            <div class="hero-visual">
              <img :src="heroImage" alt="Engineer-Compass 网页端竞赛时间轴" />
              <div class="hero-caption">
                <span>实际界面指引</span>
                <b>每一步对应真实功能</b>
              </div>
            </div>
          </section>

          <section class="filter-panel">
            <div class="filter-line">
              <span class="filter-label">按角色</span>
              <div class="segmented">
                <button
                  v-for="row in manualContent.audiences"
                  :key="row.id"
                  type="button"
                  :class="{ on: activeAudience === row.id }"
                  @click="activeAudience = row.id"
                >{{ row.label }}</button>
              </div>
            </div>
            <div class="filter-line">
              <span class="filter-label">按使用端</span>
              <div class="segmented compact">
                <button
                  v-for="row in manualContent.platforms"
                  :key="row.id"
                  type="button"
                  :class="{ on: activePlatform === row.id }"
                  @click="activePlatform = row.id"
                >
                  <Monitor v-if="row.id === 'web'" :size="14" />
                  <Smartphone v-if="row.id === 'mp'" :size="14" />
                  {{ row.label }}
                </button>
              </div>
            </div>
          </section>

          <section class="quick-path">
            <div class="qp-head">
              <div>
                <span class="section-kicker">按角色开始</span>
                <h2>{{ quickPath.title }}</h2>
                <p>{{ quickPath.description }}</p>
              </div>
              <button type="button" @click="openArticle(quickPathArticles[0]?.id)">
                从这里开始<ArrowRight :size="16" />
              </button>
            </div>
            <div class="qp-steps">
              <button
                v-for="(row, index) in quickPathArticles"
                :key="row.id"
                type="button"
                @click="openArticle(row.id)"
              >
                <span>{{ index + 1 }}</span>
                <b>{{ row.title }}</b>
                <small>{{ row.readMinutes }} 分钟</small>
              </button>
            </div>
          </section>

          <section class="home-section">
            <div class="section-title-row">
              <div>
                <span class="section-kicker">完整功能地图</span>
                <h2>按模块查找说明</h2>
              </div>
              <span>{{ roleArticles.length }} 篇符合当前筛选</span>
            </div>
            <div class="category-grid">
              <button
                v-for="cat in categoryRows"
                :key="cat.id"
                type="button"
                class="category-card"
                :style="{ '--cat-color': cat.color }"
                @click="openCategory(cat.id)"
              >
                <span class="cc-icon"><component :is="categoryIcon(cat.icon)" :size="21" /></span>
                <b>{{ cat.title }}</b>
                <p>{{ cat.description }}</p>
                <small>{{ cat.count }} 篇说明 <ChevronRight :size="14" /></small>
              </button>
            </div>
          </section>

          <section class="home-section featured-section">
            <div class="section-title-row">
              <div>
                <span class="section-kicker">高频流程</span>
                <h2>最常被打开的说明</h2>
              </div>
            </div>
            <div class="featured-list">
              <button v-for="row in featuredArticles" :key="row.id" type="button" @click="openArticle(row.id)">
                <span class="fl-cat" :style="{ color: articleCategory(row)?.color }">
                  <component :is="categoryIcon(articleCategory(row)?.icon)" :size="18" />
                </span>
                <span class="fl-copy">
                  <small>{{ articleCategory(row)?.title }} · {{ row.readMinutes }} 分钟</small>
                  <b>{{ row.title }}</b>
                  <span>{{ row.summary }}</span>
                </span>
                <ChevronRight :size="18" />
              </button>
            </div>
          </section>

          <div v-if="recentRows.length || bookmarkRows.length" class="personal-grid">
            <section v-if="recentRows.length" class="home-section personal-section">
              <div class="section-title-row">
                <div>
                  <span class="section-kicker">继续阅读</span>
                  <h2>最近看过</h2>
                </div>
              </div>
              <div class="compact-list">
                <button v-for="row in recentRows" :key="row.article.id" type="button" @click="openArticle(row.article.id)">
                  <span class="mini-progress"><i :style="{ width: `${row.progress}%` }"></i></span>
                  <span>
                    <b>{{ row.article.title }}</b>
                    <small>{{ formatDate(row.at) }} · 已读 {{ row.progress }}%</small>
                  </span>
                  <ChevronRight :size="16" />
                </button>
              </div>
            </section>

            <section v-if="bookmarkRows.length" class="home-section personal-section">
              <div class="section-title-row">
                <div>
                  <span class="section-kicker">稍后再看</span>
                  <h2>收藏的说明</h2>
                </div>
              </div>
              <div class="compact-list">
                <button v-for="row in bookmarkRows" :key="row.id" type="button" @click="openArticle(row.id)">
                  <span class="bookmark-dot"><Bookmark :size="14" fill="currentColor" /></span>
                  <span>
                    <b>{{ row.title }}</b>
                    <small>{{ articleCategory(row)?.title }} · {{ row.readMinutes }} 分钟</small>
                  </span>
                  <ChevronRight :size="16" />
                </button>
              </div>
            </section>
          </div>

          <section class="home-section release-section">
            <div class="section-title-row">
              <div>
                <span class="section-kicker">版本发布</span>
                <h2>版本更新记录</h2>
              </div>
              <button class="text-btn" type="button" @click="openPrint()"><Printer :size="15" />打印完整说明书</button>
            </div>
            <div class="release-list">
              <div v-for="note in manualContent.releaseNotes" :key="note.version || note.date">
                <span>{{ note.date }}</span>
                <div>
                  <b>v{{ note.version }} · {{ note.title }}</b>
                  <p v-for="item in note.items" :key="item">{{ item }}</p>
                </div>
              </div>
            </div>
          </section>

          <section class="help-footer">
            <div>
              <LifeBuoy :size="24" />
              <span>
                <b>没有找到答案？</b>
                <p>{{ manualContent.manual.supportNote }}</p>
              </span>
            </div>
            <button type="button" @click="openFeedback"><MessageCircleQuestion :size="16" />提交问题</button>
          </section>
        </div>
      </main>

      <aside v-if="activeArticle" class="manual-toc">
        <div class="toc-inner">
          <div class="toc-head">
            <span>本页目录</span>
            <b>{{ currentProgress }}%</b>
          </div>
          <div class="toc-track"><span :style="{ width: `${currentProgress}%` }"></span></div>
          <nav>
            <button
              v-for="section in activeArticle.sections"
              :key="section.id"
              type="button"
              :class="{ on: activeSection === section.id }"
              @click="scrollToSection(section.id)"
            >{{ section.title }}</button>
            <button
              v-if="activeArticle.faqs?.length"
              type="button"
              :class="{ on: activeSection === 'faq' }"
              @click="scrollToSection('faq')"
            >常见问题</button>
          </nav>
          <div class="toc-help">
            <Info :size="17" />
            <p>说明中的按钮名称与当前页面保持一致。不同权限下，部分入口可能不可见。</p>
            <button type="button" @click="openFeedback">反馈本页问题</button>
          </div>
        </div>
      </aside>
    </div>

    <el-dialog v-model="feedbackOpen" title="说明书纠错与建议" width="520px" align-center>
      <div class="feedback-dialog">
        <label>
          <span>反馈类型</span>
          <el-select v-model="feedbackType" style="width: 100%">
            <el-option label="内容纠错" value="内容纠错" />
            <el-option label="步骤缺失" value="步骤缺失" />
            <el-option label="功能建议" value="功能建议" />
            <el-option label="其他问题" value="其他问题" />
          </el-select>
        </label>
        <label>
          <span>具体问题</span>
          <el-input
            v-model="feedbackText"
            type="textarea"
            :rows="6"
            maxlength="2000"
            show-word-limit
            placeholder="请说明所在页面、操作步骤、预期结果和实际现象"
          />
        </label>
        <p v-if="activeArticle" class="feedback-context">将附带说明标题：{{ activeArticle.title }}</p>
      </div>
      <template #footer>
        <el-button @click="feedbackOpen = false">取消</el-button>
        <el-button type="primary" :loading="feedbackSending" @click="submitFeedback">
          <Send :size="15" style="margin-right: 5px" />提交反馈
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.manual-page {
  --manual-side: 252px;
  --manual-toc: 210px;
  min-height: 70vh;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--primary-tint) 35%, var(--bg)) 0, var(--bg) 240px);
}
.reading-line {
  position: fixed; top: 0; left: 0; z-index: 1400; height: 3px; max-width: 100%;
  background: var(--primary); transition: width .12s linear;
}
.manual-toolbar { display: none; }
.manual-shell {
  width: min(1440px, 100%); margin: 0 auto; padding: 20px 24px 48px;
  display: grid; grid-template-columns: var(--manual-side) minmax(0, 1fr) var(--manual-toc);
  gap: 24px; align-items: start;
}
.manual-sidebar {
  position: sticky; top: 16px; align-self: start; max-height: calc(100vh - 32px); overflow-y: auto;
  background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 15px 12px;
  scrollbar-width: thin;
}
.side-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 4px 13px; }
.side-brand {
  display: flex; align-items: center; gap: 10px; min-width: 0; padding: 0; border: 0; background: none;
  color: var(--text); text-align: left; cursor: pointer; font: inherit;
}
.side-mark {
  width: 38px; height: 38px; flex: none; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 9px; background: var(--primary); color: #fff;
}
.side-brand b { display: block; font-size: 14px; }
.side-brand small { display: block; color: var(--text-3); font-size: 10.5px; margin-top: 2px; }
.side-close { display: none; border: 0; background: var(--surface-2); color: var(--text-2); border-radius: 7px; width: 31px; height: 31px; align-items: center; justify-content: center; cursor: pointer; }
.side-search {
  display: flex; align-items: center; gap: 7px; margin: 0 2px 14px; padding: 0 10px;
  height: 38px; background: var(--surface-2); border: 1px solid transparent; border-radius: 8px; color: var(--text-3);
}
.side-search:focus-within { border-color: var(--primary); background: var(--card-bg); color: var(--primary); }
.side-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--text); font: inherit; font-size: 12.5px; }
.side-search input::-webkit-search-cancel-button { display: none; }
.side-search kbd { border: 1px solid var(--border-2); border-bottom-width: 2px; border-radius: 4px; padding: 1px 5px; color: var(--text-3); font-size: 10px; }
.side-search button { border: 0; background: none; color: var(--text-3); padding: 2px; cursor: pointer; display: flex; }
.side-workbench {
  display: flex; align-items: center; gap: 7px; margin: 0 2px 12px; padding: 7px 9px;
  border: 1px solid var(--border); border-radius: 7px; color: var(--text-2); text-decoration: none; font-size: 11.5px;
}
.side-workbench:hover { border-color: var(--primary); color: var(--primary); background: var(--primary-tint); }
.side-nav { display: grid; gap: 2px; }
.side-nav button, .side-mini {
  display: flex; align-items: center; gap: 9px; width: 100%; min-height: 35px; padding: 7px 9px;
  border: 0; border-radius: 7px; background: transparent; color: var(--text-2); text-align: left; cursor: pointer; font: inherit; font-size: 12.5px;
}
.side-nav button:hover, .side-mini:hover { background: var(--surface-2); color: var(--text); }
.side-nav button.on { background: var(--primary-tint); color: var(--primary-dark); font-weight: 600; }
.side-nav button span, .side-mini span { flex: 1; min-width: 0; }
.side-nav small, .side-mini small { color: var(--text-3); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.side-section { border-top: 1px solid var(--border); margin-top: 12px; padding-top: 12px; }
.side-label { color: var(--text-3); font-size: 10px; font-weight: 700; letter-spacing: .08em; padding: 0 9px 6px; text-transform: uppercase; }
.side-progress { margin: 14px 3px 12px; padding: 12px; border-radius: 8px; background: var(--surface-1); }
.sp-head { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: var(--text-2); }
.sp-head b { color: var(--text); font-size: 11px; }
.sp-track, .apn-track, .toc-track, .mini-progress { display: block; overflow: hidden; background: var(--border); border-radius: 999px; }
.sp-track { height: 5px; margin-top: 8px; }
.sp-track span, .apn-track span, .toc-track span { display: block; height: 100%; border-radius: inherit; background: var(--primary); transition: width .2s ease; }
.side-progress p { margin: 7px 0 0; color: var(--text-3); font-size: 10.5px; line-height: 1.5; }
.side-actions { display: grid; gap: 5px; border-top: 1px solid var(--border); padding-top: 10px; }
.side-actions button {
  display: flex; align-items: center; gap: 7px; width: 100%; padding: 7px 8px; border: 0; border-radius: 6px;
  background: transparent; color: var(--text-2); font: inherit; font-size: 11.5px; text-align: left; cursor: pointer;
}
.side-actions button:hover { background: var(--surface-2); color: var(--primary); }
.manual-main { min-width: 0; }
.manual-view { min-width: 0; }
.view-head { padding: 22px 0 24px; border-bottom: 1px solid var(--border); margin-bottom: 20px; }
.back-link {
  display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; color: var(--text-2);
  padding: 0; margin-bottom: 16px; font: inherit; font-size: 12.5px; cursor: pointer;
}
.back-link:hover { color: var(--primary); }
.eyebrow, .section-kicker { color: var(--primary); font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.view-head h1 { margin: 8px 0 8px; font-size: clamp(25px, 3vw, 34px); line-height: 1.25; letter-spacing: 0; }
.view-head p { margin: 0; color: var(--text-2); line-height: 1.75; max-width: 700px; }
.search-results { display: grid; gap: 2px; }
.result-row, .category-row {
  display: grid; grid-template-columns: 38px minmax(0, 1fr) 24px; gap: 12px; align-items: center;
  padding: 16px 12px; border: 0; border-bottom: 1px solid var(--border); background: transparent; color: var(--text);
  cursor: pointer; text-align: left; font: inherit;
}
.result-row:hover, .category-row:hover { background: var(--surface-1); }
.result-icon {
  width: 36px; height: 36px; border-radius: 9px; display: flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, currentColor 9%, var(--card-bg)); border: 1px solid color-mix(in srgb, currentColor 20%, var(--border));
}
.result-copy, .cr-copy { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.result-meta, .cr-meta { color: var(--text-3); font-size: 10.5px; }
.result-copy b, .cr-copy b { font-size: 14.5px; line-height: 1.5; }
.result-copy small, .cr-copy small { color: var(--text-2); font-size: 12.5px; line-height: 1.6; }
.empty-search {
  min-height: 310px; display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; color: var(--text-3); border: 1px dashed var(--border-2); border-radius: 10px;
}
.empty-search b { color: var(--text); margin: 12px 0 3px; }
.empty-search p { margin: 0 0 16px; font-size: 12.5px; }
.plain-btn, .text-btn {
  border: 1px solid var(--border); border-radius: 7px; background: var(--card-bg); color: var(--text-2);
  padding: 7px 12px; font: inherit; font-size: 12px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
}
.plain-btn:hover, .text-btn:hover { border-color: var(--primary); color: var(--primary); }
.article-view { background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 0 34px 30px; }
.article-top { min-height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--border); }
.article-top .back-link { margin: 0; }
.article-actions { display: flex; align-items: center; gap: 5px; }
.article-actions button {
  display: inline-flex; align-items: center; gap: 5px; height: 32px; border: 1px solid var(--border); border-radius: 7px;
  background: var(--card-bg); color: var(--text-2); padding: 0 9px; font: inherit; font-size: 11.5px; cursor: pointer;
}
.article-actions button:hover, .article-actions button.active { border-color: var(--primary); color: var(--primary); background: var(--primary-tint); }
.article-header { padding: 30px 0 24px; }
.article-kicker { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.cat-pill, .featured-pill {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600;
}
.cat-pill { color: var(--cat-color); background: color-mix(in srgb, var(--cat-color) 9%, var(--card-bg)); border: 1px solid color-mix(in srgb, var(--cat-color) 22%, var(--border)); }
.featured-pill { color: var(--badge-fg); background: var(--badge-tint); border: 1px solid var(--badge-border); }
.article-header h1 { margin: 13px 0 10px; font-size: clamp(28px, 4vw, 40px); line-height: 1.25; letter-spacing: 0; }
.article-summary { margin: 0; color: var(--text-2); font-size: 15.5px; line-height: 1.8; max-width: 780px; }
.article-meta { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 17px; color: var(--text-3); font-size: 11.5px; }
.article-meta span { display: inline-flex; align-items: center; gap: 5px; }
.article-progress-note { padding: 11px 13px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface-1); }
.article-progress-note > div:first-child { display: flex; justify-content: space-between; color: var(--text-3); font-size: 11px; margin-bottom: 7px; }
.article-progress-note b { color: var(--text); }
.apn-track { height: 4px; }
.article-lead {
  margin: 24px 0 4px; padding: 0 0 0 16px; border-left: 3px solid var(--primary);
  color: var(--text-2); font-size: 14.5px; line-height: 1.9;
}
.article-body { max-width: 810px; }
.article-section { padding-top: 28px; scroll-margin-top: 88px; }
.article-section h2, .related-section h2 { margin: 0 0 14px; font-size: 20px; line-height: 1.4; letter-spacing: 0; }
.faq-section { padding-top: 32px; }
.faq-item { border-top: 1px solid var(--border); }
.faq-item:last-child { border-bottom: 1px solid var(--border); }
.faq-item summary {
  list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 18px;
  padding: 14px 2px; cursor: pointer; color: var(--text); font-size: 14px; font-weight: 600;
}
.faq-item summary::-webkit-details-marker { display: none; }
.faq-item summary svg { flex: none; color: var(--text-3); transition: transform .18s; }
.faq-item[open] summary svg { transform: rotate(90deg); color: var(--primary); }
.faq-item p { margin: -4px 0 16px; padding-right: 32px; color: var(--text-2); font-size: 13.5px; line-height: 1.8; }
.tips-box { border: 1px solid var(--border); border-radius: 8px; background: var(--surface-1); padding: 10px 14px; display: grid; gap: 9px; }
.tips-box div { display: flex; align-items: flex-start; gap: 8px; color: var(--text-2); font-size: 13px; line-height: 1.7; }
.tips-box svg { flex: none; color: #16a34a; margin-top: 2px; }
.related-section { padding-top: 34px; border-top: 1px solid var(--border); margin-top: 34px; }
.section-title-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 15px; }
.section-title-row h2 { margin: 3px 0 0; }
.section-title-row > span { color: var(--text-3); font-size: 11.5px; }
.related-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.related-grid button {
  display: grid; grid-template-columns: 32px minmax(0, 1fr) 18px; gap: 9px; align-items: center;
  padding: 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--card-bg); color: var(--text); text-align: left; font: inherit; cursor: pointer;
}
.related-grid button:hover { border-color: var(--primary); background: var(--primary-tint); }
.related-grid button > svg:first-child { color: var(--primary); }
.related-grid span { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.related-grid b { font-size: 12.5px; line-height: 1.45; }
.related-grid small { color: var(--text-2); font-size: 11.5px; line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.feedback-strip {
  margin-top: 30px; display: flex; align-items: center; gap: 13px; padding: 15px;
  border: 1px solid var(--border); border-radius: 9px; background: var(--surface-1);
}
.fs-icon { width: 42px; height: 42px; flex: none; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--primary-tint); color: var(--primary); }
.feedback-strip > div:nth-child(2) { flex: 1; min-width: 0; }
.feedback-strip b { display: block; font-size: 13px; margin-bottom: 3px; }
.feedback-strip p { margin: 0; color: var(--text-2); font-size: 12px; line-height: 1.6; }
.feedback-strip button {
  flex: none; display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 7px;
  background: var(--primary); color: #fff; padding: 8px 11px; font: inherit; font-size: 12px; cursor: pointer;
}
.article-pager { display: flex; justify-content: space-between; gap: 12px; margin-top: 24px; padding-top: 18px; border-top: 1px solid var(--border); }
.article-pager button {
  display: flex; align-items: center; gap: 8px; max-width: 48%; border: 0; background: none; color: var(--text-2);
  text-align: left; font: inherit; cursor: pointer; padding: 5px 0;
}
.article-pager button.next { text-align: right; }
.article-pager button:hover { color: var(--primary); }
.article-pager span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.article-pager small { color: var(--text-3); font-size: 10px; }
.article-pager b { font-size: 12px; line-height: 1.5; }
.manual-toc { position: sticky; top: 16px; align-self: start; }
.toc-inner { border-left: 1px solid var(--border); padding: 5px 0 5px 18px; }
.toc-head { display: flex; justify-content: space-between; align-items: center; color: var(--text-2); font-size: 11px; }
.toc-head b { color: var(--text); font-size: 10.5px; }
.toc-track { height: 3px; margin: 8px 0 13px; }
.toc-inner nav { display: grid; gap: 1px; }
.toc-inner nav button {
  padding: 6px 0 6px 9px; border: 0; border-left: 2px solid transparent; background: none;
  color: var(--text-3); text-align: left; font: inherit; font-size: 11.5px; line-height: 1.45; cursor: pointer;
}
.toc-inner nav button:hover { color: var(--text); }
.toc-inner nav button.on { border-left-color: var(--primary); color: var(--primary); font-weight: 600; }
.toc-help { margin-top: 16px; padding: 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--card-bg); }
.toc-help > svg { color: var(--primary); }
.toc-help p { color: var(--text-2); font-size: 11px; line-height: 1.65; margin: 6px 0 9px; }
.toc-help button { border: 0; background: none; padding: 0; color: var(--primary); font: inherit; font-size: 11px; cursor: pointer; }
.home-view { padding-bottom: 10px; }
.home-hero {
  display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(260px, .85fr); gap: 32px;
  padding: 12px 0 30px; align-items: center;
}
.hero-eyebrow { display: inline-flex; align-items: center; gap: 6px; color: var(--primary); font-size: 11px; font-weight: 700; letter-spacing: .06em; }
.hero-copy h1 { margin: 13px 0 12px; font-size: clamp(34px, 4.8vw, 56px); line-height: 1.12; letter-spacing: 0; }
.hero-copy > p { margin: 0; max-width: 620px; color: var(--text-2); font-size: 14.5px; line-height: 1.8; }
.hero-search {
  display: flex; align-items: center; gap: 10px; height: 48px; max-width: 610px; margin-top: 23px;
  padding: 0 13px; border: 1px solid var(--border-2); border-radius: 9px; background: var(--card-bg);
  box-shadow: 0 5px 20px rgba(15, 23, 42, .04);
}
.hero-search:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px var(--primary-tint); }
.hero-search > svg { color: var(--primary); flex: none; }
.hero-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--text); font: inherit; font-size: 13.5px; }
.hero-search input::-webkit-search-cancel-button { display: none; }
.hero-search kbd { border: 1px solid var(--border-2); border-bottom-width: 2px; border-radius: 4px; padding: 1px 6px; color: var(--text-3); font-size: 10px; }
.hero-stats { display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 14px; color: var(--text-3); font-size: 11.5px; }
.hero-stats span { display: inline-flex; align-items: center; gap: 5px; }
.hero-visual { position: relative; border: 1px solid var(--border); border-radius: 10px; background: var(--card-bg); padding: 7px; transform: rotate(1deg); }
.hero-visual img { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; object-position: top left; border-radius: 6px; border: 1px solid var(--border); }
.hero-caption {
  position: absolute; left: 18px; right: 18px; bottom: 17px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
  color: #fff; background: rgba(15, 23, 42, .82); border: 1px solid rgba(255, 255, 255, .18); backdrop-filter: blur(8px);
  border-radius: 6px; padding: 9px 11px; font-size: 10.5px;
}
.hero-caption b { font-size: 11.5px; }
.filter-panel {
  display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; padding: 14px 16px;
  border: 1px solid var(--border); border-radius: 10px; background: var(--card-bg);
}
.filter-line { display: flex; align-items: center; gap: 10px; min-width: 0; }
.filter-label { flex: none; color: var(--text-3); font-size: 10.5px; font-weight: 700; }
.segmented { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; }
.segmented button {
  display: inline-flex; align-items: center; gap: 4px; padding: 5px 9px; border: 0; border-radius: 6px;
  background: transparent; color: var(--text-2); font: inherit; font-size: 11.5px; cursor: pointer;
}
.segmented button:hover { background: var(--surface-2); color: var(--text); }
.segmented button.on { background: var(--primary-tint); color: var(--primary-dark); font-weight: 600; }
.quick-path { margin-top: 26px; padding: 20px 21px; border-radius: 10px; background: #0f2d35; color: #eefaf7; }
.qp-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
.section-kicker { display: block; color: var(--primary); }
.quick-path .section-kicker { color: #85d6c7; }
.qp-head h2 { margin: 5px 0 4px; font-size: 23px; }
.qp-head p { margin: 0; color: #b8d4cf; font-size: 12.5px; line-height: 1.6; }
.qp-head > button {
  display: inline-flex; align-items: center; gap: 7px; flex: none; border: 1px solid rgba(255,255,255,.22); border-radius: 7px;
  background: rgba(255,255,255,.08); color: #fff; padding: 8px 11px; font: inherit; font-size: 12px; cursor: pointer;
}
.qp-head > button:hover { background: rgba(255,255,255,.15); }
.qp-steps { margin-top: 17px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; overflow: hidden; border-radius: 7px; background: rgba(255,255,255,.12); }
.qp-steps button {
  display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-height: 92px; padding: 11px;
  border: 0; background: rgba(5, 22, 27, .5); color: inherit; text-align: left; font: inherit; cursor: pointer;
}
.qp-steps button:hover { background: rgba(255,255,255,.09); }
.qp-steps span { color: #8fe0d1; font-size: 10px; font-weight: 700; }
.qp-steps b { font-size: 12px; line-height: 1.45; }
.qp-steps small { margin-top: auto; color: #8dafaa; font-size: 10px; }
.home-section { margin-top: 30px; }
.section-title-row h2 { font-size: 21px; }
.category-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; }
.category-card {
  min-height: 168px; display: flex; flex-direction: column; align-items: flex-start; position: relative; overflow: hidden;
  padding: 14px; border: 1px solid var(--border); border-radius: 9px; background: var(--card-bg); color: var(--text);
  text-align: left; font: inherit; cursor: pointer;
}
.category-card::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 3px; background: var(--cat-color); }
.category-card:hover { border-color: var(--cat-color); transform: translateY(-1px); }
.cc-icon {
  width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px;
  background: color-mix(in srgb, var(--cat-color) 9%, var(--card-bg)); color: var(--cat-color); margin-bottom: 11px;
}
.category-card b { font-size: 14px; }
.category-card p { margin: 5px 0 12px; color: var(--text-2); font-size: 11.5px; line-height: 1.6; }
.category-card small { margin-top: auto; display: inline-flex; align-items: center; gap: 2px; color: var(--text-3); font-size: 10.5px; }
.featured-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 18px; border-top: 1px solid var(--border); }
.featured-list button {
  display: grid; grid-template-columns: 34px minmax(0, 1fr) 20px; gap: 10px; align-items: center;
  padding: 14px 4px; border: 0; border-bottom: 1px solid var(--border); background: transparent; color: var(--text);
  text-align: left; font: inherit; cursor: pointer;
}
.featured-list button:hover { background: var(--surface-1); }
.fl-cat { display: flex; align-items: center; justify-content: center; }
.fl-copy { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.fl-copy small { color: var(--text-3); font-size: 10px; }
.fl-copy b { font-size: 13px; line-height: 1.45; }
.fl-copy > span { color: var(--text-2); font-size: 11.5px; line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.personal-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px; }
.personal-section { min-width: 0; }
.compact-list { border: 1px solid var(--border); border-radius: 9px; overflow: hidden; background: var(--card-bg); }
.compact-list button {
  width: 100%; display: grid; grid-template-columns: 28px minmax(0, 1fr) 18px; align-items: center; gap: 9px;
  padding: 11px 12px; border: 0; border-bottom: 1px solid var(--border); background: transparent; color: var(--text);
  text-align: left; font: inherit; cursor: pointer;
}
.compact-list button:last-child { border-bottom: 0; }
.compact-list button:hover { background: var(--surface-1); }
.compact-list button > span:nth-child(2) { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.compact-list b { font-size: 12px; line-height: 1.45; }
.compact-list small { color: var(--text-3); font-size: 10.5px; }
.mini-progress { width: 24px; height: 5px; }
.bookmark-dot { color: var(--primary); display: flex; }
.release-section { border-top: 1px solid var(--border); padding-top: 24px; }
.text-btn { background: transparent; }
.release-list { display: grid; gap: 0; border-top: 1px solid var(--border); }
.release-list > div { display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 14px; padding: 14px 0; border-bottom: 1px solid var(--border); }
.release-list > div > span { color: var(--text-3); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.release-list b { display: block; font-size: 13px; margin-bottom: 4px; }
.release-list p { margin: 2px 0; color: var(--text-2); font-size: 12px; line-height: 1.6; }
.help-footer {
  margin-top: 28px; display: flex; align-items: center; justify-content: space-between; gap: 18px;
  padding: 19px; border-radius: 9px; background: var(--card-bg); border: 1px solid var(--border);
}
.help-footer > div { display: flex; align-items: flex-start; gap: 11px; }
.help-footer > div > svg { color: var(--primary); flex: none; margin-top: 1px; }
.help-footer b { font-size: 13px; }
.help-footer p { margin: 3px 0 0; color: var(--text-2); font-size: 11.5px; line-height: 1.6; }
.help-footer button {
  flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 8px 11px; border: 1px solid var(--border-2);
  border-radius: 7px; background: transparent; color: var(--text); font: inherit; font-size: 12px; cursor: pointer;
}
.help-footer button:hover { border-color: var(--primary); color: var(--primary); }
.category-view-head { position: relative; padding-left: 62px; }
.category-view-head .back-link { position: absolute; left: 0; top: 22px; }
.big-cat-icon {
  position: absolute; left: 0; top: 58px; width: 46px; height: 46px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center; color: var(--cat-color);
  background: color-mix(in srgb, var(--cat-color) 9%, var(--card-bg)); border: 1px solid color-mix(in srgb, var(--cat-color) 20%, var(--border));
}
.category-list { border-top: 1px solid var(--border); }
.category-row { grid-template-columns: 40px minmax(0, 1fr) 24px; }
.cr-index { color: var(--text-3); font-family: var(--font-mono); font-size: 11px; }
.feedback-dialog { display: grid; gap: 16px; }
.feedback-dialog label { display: grid; gap: 7px; }
.feedback-dialog label > span { color: var(--text-2); font-size: 12px; font-weight: 600; }
.feedback-context { margin: 0; color: var(--text-3); font-size: 11.5px; }

@media (max-width: 1180px) {
  .manual-shell { grid-template-columns: 235px minmax(0, 1fr); }
  .manual-toc { display: none; }
  .category-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 900px) {
  .manual-page { padding-top: 52px; }
  .manual-toolbar {
    display: flex; align-items: center; gap: 8px; position: fixed; top: 0; left: 0; right: 0; z-index: 1180;
    height: 52px; padding: 0 12px; background: color-mix(in srgb, var(--card-bg) 94%, transparent);
    backdrop-filter: blur(12px); border-bottom: 1px solid var(--border);
  }
  .manual-toolbar button {
    height: 34px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    border: 1px solid var(--border); border-radius: 7px; background: var(--card-bg); color: var(--text-2);
    padding: 0 10px; font: inherit; font-size: 12px;
  }
  .manual-toolbar .mt-home {
    width: 36px; flex: none; display: inline-flex; align-items: center; justify-content: center;
    border: 1px solid var(--border); border-radius: 7px; background: var(--card-bg); color: var(--text-2);
  }
  .mt-menu { flex: none; }
  .mt-search { flex: 1; justify-content: flex-start !important; min-width: 0; }
  .manual-shell { display: block; padding: 14px 12px 38px; }
  .manual-sidebar {
    position: fixed; top: 0; bottom: 0; left: 0; z-index: 1250; width: min(84vw, 320px); max-height: none;
    border-radius: 0 12px 12px 0; border: 0; border-right: 1px solid var(--border);
    transform: translateX(-105%); transition: transform .22s ease; padding: 16px 13px 26px;
  }
  .manual-sidebar.open { transform: translateX(0); }
  .side-close { display: inline-flex; }
  .manual-backdrop { position: fixed; inset: 0; z-index: 1200; background: rgba(15, 23, 42, .48); }
  .home-hero { grid-template-columns: 1fr; gap: 23px; padding-top: 5px; }
  .hero-copy h1 { font-size: clamp(34px, 10vw, 48px); }
  .hero-visual { max-width: 620px; transform: none; }
  .hero-visual img { aspect-ratio: 16 / 8.7; }
  .filter-panel { align-items: flex-start; }
  .filter-line { width: 100%; align-items: flex-start; }
  .filter-label { width: 52px; padding-top: 5px; }
  .qp-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .article-view { padding: 0 17px 24px; }
}

@media (max-width: 680px) {
  .hero-stats span:nth-child(2) { display: none; }
  .hero-caption { position: static; margin: 7px 0 0; border-radius: 5px; color: var(--text); background: var(--surface-2); border-color: var(--border); backdrop-filter: none; }
  .quick-path { padding: 17px 14px; }
  .qp-head { align-items: flex-start; flex-direction: column; gap: 12px; }
  .qp-head > button { align-self: stretch; justify-content: center; }
  .qp-steps { grid-template-columns: 1fr; }
  .qp-steps button { min-height: 72px; }
  .category-grid, .featured-list, .personal-grid, .related-grid { grid-template-columns: 1fr; }
  .category-card { min-height: 0; }
  .article-top { align-items: flex-start; flex-direction: column; padding: 12px 0; }
  .article-actions { width: 100%; justify-content: flex-end; }
  .article-actions button { flex: 1; justify-content: center; }
  .article-header { padding-top: 22px; }
  .article-header h1 { font-size: 28px; }
  .article-summary { font-size: 14px; }
  .feedback-strip { align-items: flex-start; flex-wrap: wrap; }
  .feedback-strip button { width: 100%; justify-content: center; }
  .article-pager { flex-direction: column; }
  .article-pager button, .article-pager button.next { max-width: 100%; width: 100%; justify-content: space-between; text-align: left; }
  .category-view-head { padding-left: 0; }
  .category-view-head .back-link { position: static; }
  .big-cat-icon { position: static; margin: 10px 0; }
  .result-row, .category-row { grid-template-columns: 32px minmax(0, 1fr) 18px; padding: 13px 5px; }
  .result-icon { width: 31px; height: 31px; }
  .help-footer { flex-direction: column; align-items: stretch; }
  .help-footer button { justify-content: center; }
  .release-list > div { grid-template-columns: 72px minmax(0, 1fr); gap: 9px; }
}

@media print {
  .manual-sidebar, .manual-toc, .manual-toolbar, .reading-line, .article-actions,
  .feedback-strip, .article-pager, .help-footer { display: none !important; }
  .manual-page { padding: 0; background: #fff; }
  .manual-shell { display: block; padding: 0; }
  .article-view { border: 0; padding: 0; }
}
</style>
