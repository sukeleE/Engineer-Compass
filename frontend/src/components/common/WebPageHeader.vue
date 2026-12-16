<script setup>
import { ChevronLeft } from '@lucide/vue';

defineProps({
  eyebrow: { type: String, default: '' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  icon: { type: [Object, Function], default: null },
  tone: { type: String, default: 'ink' },
  backTo: { type: [String, Object], default: '' },
  backLabel: { type: String, default: '返回' },
});
</script>

<template>
  <header class="web-page-header" :class="tone">
    <router-link v-if="backTo" :to="backTo" class="web-page-back">
      <ChevronLeft :size="14" aria-hidden="true" />{{ backLabel }}
    </router-link>
    <div class="web-page-header-main">
      <span v-if="icon" class="web-page-header-icon"><component :is="icon" :size="21" /></span>
      <div class="web-page-header-copy">
        <span v-if="eyebrow" class="web-page-header-eyebrow">{{ eyebrow }}</span>
        <h1>{{ title }}</h1>
        <p v-if="description">{{ description }}</p>
      </div>
    </div>
    <div v-if="$slots.actions" class="web-page-header-actions"><slot name="actions" /></div>
    <div v-if="$slots.stats" class="web-page-header-stats"><slot name="stats" /></div>
  </header>
</template>

<style scoped>
.web-page-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px 24px;
  align-items: center;
  margin-bottom: 18px;
  padding: 21px 22px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--card-bg);
}
.web-page-back {
  grid-column: 1 / -1;
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: 3px;
  margin-bottom: -4px;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 650;
  text-decoration: none;
}
.web-page-back:hover { color: var(--primary); }
.web-page-header-main {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 14px;
}
.web-page-header-icon {
  display: inline-flex;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  border-radius: 13px;
  background: #172033;
  color: #fff;
}
.web-page-header.green .web-page-header-icon { background: #16836b; }
.web-page-header.blue .web-page-header-icon { background: #244f9e; }
.web-page-header.amber .web-page-header-icon { background: #9d551c; }
.web-page-header-copy { min-width: 0; }
.web-page-header-eyebrow {
  display: block;
  color: var(--text-3);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .09em;
}
.web-page-header h1 {
  margin: 4px 0 3px;
  color: var(--text);
  font-size: 27px;
  line-height: 1.25;
}
.web-page-header p {
  margin: 0;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.55;
}
.web-page-header-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.web-page-header-stats {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
@media (max-width: 767px) {
  .web-page-header {
    grid-template-columns: 1fr;
    padding: 18px;
  }
  .web-page-header h1 { font-size: 23px; }
  .web-page-header-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
  .web-page-header-actions :deep(.el-button) { width: 100%; margin: 0; }
}
</style>
