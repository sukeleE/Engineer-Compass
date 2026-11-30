<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, BookOpen, Printer } from '@lucide/vue';
import manualContent from '@manual-shared/manual-content.js';
import ManualBlocks from './ManualBlocks.vue';

const route = useRoute();
const router = useRouter();
const articleMap = new Map(manualContent.articles.map((article) => [article.id, article]));
const selectedArticle = computed(() => articleMap.get(String(route.query.article || '')) || null);
const categories = computed(() => (
  selectedArticle.value
    ? manualContent.categories.filter((category) => category.id === selectedArticle.value.category)
    : manualContent.categories
));

function articlesOf(categoryId) {
  if (selectedArticle.value) return selectedArticle.value.category === categoryId ? [selectedArticle.value] : [];
  return manualContent.articles.filter((article) => article.category === categoryId);
}

function goBack() {
  if (window.history.length > 1) window.history.back();
  else router.push('/manual');
}

function doPrint() {
  window.print();
}
</script>

<template>
  <div class="print-page">
    <div class="print-toolbar">
      <button type="button" @click="goBack"><ArrowLeft :size="16" />返回说明书</button>
      <span>{{ selectedArticle ? '打印单篇说明' : '打印完整说明书' }}</span>
      <button type="button" class="primary" @click="doPrint"><Printer :size="16" />打印 / 保存 PDF</button>
    </div>

    <main class="document">
      <header class="doc-cover">
        <div class="doc-brand"><BookOpen :size="20" />Engineer-Compass</div>
        <h1>{{ selectedArticle?.title || manualContent.manual.title }}</h1>
        <p>{{ selectedArticle?.summary || manualContent.manual.description }}</p>
        <div class="doc-meta">
          <span>版本 {{ manualContent.manual.version }}</span>
          <span>更新 {{ manualContent.manual.updatedAt }}</span>
          <span>{{ selectedArticle ? `约 ${selectedArticle.readMinutes} 分钟` : `${manualContent.articles.length} 篇说明` }}</span>
        </div>
      </header>

      <template v-for="category in categories" :key="category.id">
        <section v-if="articlesOf(category.id).length" class="doc-category">
          <div v-if="!selectedArticle" class="doc-category-title">
            <span>{{ category.title }}</span>
            <p>{{ category.description }}</p>
          </div>
          <article v-for="article in articlesOf(category.id)" :key="article.id" class="doc-article">
            <header>
              <div class="doc-tag">{{ category.title }} · {{ article.readMinutes }} 分钟</div>
              <h2>{{ article.title }}</h2>
              <p>{{ article.summary }}</p>
            </header>
            <div class="doc-lead">{{ article.intro }}</div>
            <section v-for="section in article.sections" :key="section.id" class="doc-section">
              <h3>{{ section.title }}</h3>
              <ManualBlocks :blocks="section.blocks" />
            </section>
            <section v-if="article.faqs?.length" class="doc-section doc-faq">
              <h3>常见问题</h3>
              <div v-for="(faq, index) in article.faqs" :key="index">
                <b>{{ faq.q }}</b>
                <p>{{ faq.a }}</p>
              </div>
            </section>
            <section v-if="article.tips?.length" class="doc-section doc-tips">
              <h3>执行提示</h3>
              <p v-for="(tip, index) in article.tips" :key="index">{{ index + 1 }}. {{ tip }}</p>
            </section>
          </article>
        </section>
      </template>

      <footer class="doc-footer">
        <span>Engineer-Compass 使用说明书 · {{ manualContent.manual.version }}</span>
        <span>{{ manualContent.manual.supportNote }}</span>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.print-page {
  --doc-ink: #172033;
  --doc-muted: #58657a;
  --doc-line: #d8dee8;
  min-height: 100vh; background: #edf0f4; color: var(--doc-ink);
}
.print-toolbar {
  position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 14px;
  padding: 12px 22px; background: rgba(255, 255, 255, .94); border-bottom: 1px solid #cbd3df; backdrop-filter: blur(10px);
}
.print-toolbar > span { color: var(--doc-muted); font-size: 12px; }
.print-toolbar button {
  display: inline-flex; align-items: center; gap: 6px; border: 1px solid #c7d0dd; border-radius: 7px;
  background: #fff; color: #344158; padding: 7px 11px; font: inherit; font-size: 12px; cursor: pointer;
}
.print-toolbar button.primary { border-color: #2459c4; background: #2459c4; color: #fff; }
.document { width: min(920px, calc(100% - 32px)); margin: 26px auto 60px; padding: 54px 64px 42px; background: #fff; box-shadow: 0 8px 32px rgba(21, 31, 49, .08); }
.doc-cover { padding-bottom: 32px; border-bottom: 2px solid var(--doc-ink); }
.doc-brand { display: inline-flex; align-items: center; gap: 7px; color: #2459c4; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.doc-cover h1 { margin: 18px 0 12px; font-size: 38px; line-height: 1.18; letter-spacing: 0; }
.doc-cover > p { margin: 0; color: var(--doc-muted); font-size: 14px; line-height: 1.8; max-width: 720px; }
.doc-meta { display: flex; gap: 18px; flex-wrap: wrap; margin-top: 18px; color: #6b7586; font-size: 10.5px; }
.doc-category { padding-top: 38px; }
.doc-category-title { margin-bottom: 8px; padding-bottom: 11px; border-bottom: 1px solid var(--doc-line); }
.doc-category-title span { font-size: 22px; font-weight: 700; }
.doc-category-title p { margin: 5px 0 0; color: var(--doc-muted); font-size: 12px; line-height: 1.65; }
.doc-article { padding: 32px 0 12px; break-before: page; page-break-before: always; }
.doc-category:first-of-type .doc-article:first-of-type { break-before: auto; page-break-before: auto; }
.doc-article header { margin-bottom: 22px; }
.doc-tag { color: #2459c4; font-size: 10.5px; font-weight: 700; }
.doc-article h2 { margin: 7px 0 8px; font-size: 29px; line-height: 1.26; letter-spacing: 0; }
.doc-article header > p { margin: 0; color: var(--doc-muted); font-size: 13px; line-height: 1.75; }
.doc-lead { padding: 12px 15px; border-left: 3px solid #2459c4; background: #f5f8fd; color: #43526a; font-size: 13px; line-height: 1.8; }
.doc-section { padding-top: 25px; }
.doc-section h3 { margin: 0 0 12px; font-size: 19px; line-height: 1.4; }
.doc-faq > div { padding: 10px 0; border-top: 1px solid var(--doc-line); }
.doc-faq b { font-size: 13px; }
.doc-faq p, .doc-tips p { margin: 5px 0 0; color: var(--doc-muted); font-size: 12.5px; line-height: 1.75; }
.doc-footer { display: flex; justify-content: space-between; gap: 18px; margin-top: 42px; padding-top: 14px; border-top: 1px solid var(--doc-line); color: #7b8494; font-size: 10px; line-height: 1.6; }

@media (max-width: 680px) {
  .print-toolbar { padding: 10px; }
  .print-toolbar > span { display: none; }
  .document { width: calc(100% - 18px); margin: 12px auto 30px; padding: 28px 18px; }
  .doc-cover h1 { font-size: 29px; }
  .doc-article h2 { font-size: 24px; }
  .doc-footer { flex-direction: column; }
}

@media print {
  @page { size: A4; margin: 16mm 15mm; }
  .print-page { background: #fff; }
  .print-toolbar { display: none !important; }
  .document { width: auto; margin: 0; padding: 0; box-shadow: none; }
  .doc-article { break-before: page; page-break-before: always; }
  .doc-article:first-of-type { break-before: auto; page-break-before: auto; }
  .doc-faq, .doc-tips, :deep(.m-callout), :deep(.m-steps li), :deep(.m-table-wrap) { break-inside: avoid; page-break-inside: avoid; }
}
</style>
