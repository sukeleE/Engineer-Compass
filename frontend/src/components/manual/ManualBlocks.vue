<script setup>
import { CircleAlert, CircleCheck, Info, TriangleAlert } from '@lucide/vue';

defineProps({
  blocks: { type: Array, default: () => [] },
});

const calloutIcon = {
  tip: CircleCheck,
  info: Info,
  warn: TriangleAlert,
  danger: CircleAlert,
};
</script>

<template>
  <div class="manual-blocks">
    <template v-for="(block, bi) in blocks" :key="bi">
      <p v-if="block.type === 'paragraph'" class="m-para">{{ block.text }}</p>

      <ol v-else-if="block.type === 'steps'" class="m-steps">
        <li v-for="(item, i) in block.items || []" :key="i">
          <span class="m-step-no">{{ i + 1 }}</span>
          <div class="m-step-copy">
            <b>{{ item.title || `步骤 ${i + 1}` }}</b>
            <p>{{ item.text }}</p>
            <p v-if="item.tip" class="m-step-tip">{{ item.tip }}</p>
          </div>
        </li>
      </ol>

      <ul v-else-if="block.type === 'bullets'" class="m-bullets">
        <li v-for="(item, i) in block.items || []" :key="i">
          <template v-if="typeof item === 'string'">{{ item }}</template>
          <template v-else>
            <b v-if="item.title">{{ item.title }}：</b>{{ item.text }}
          </template>
        </li>
      </ul>

      <div v-else-if="block.type === 'callout'" class="m-callout" :class="block.tone || 'info'">
        <component :is="calloutIcon[block.tone || 'info'] || Info" :size="18" aria-hidden="true" />
        <div>
          <b v-if="block.title">{{ block.title }}</b>
          <p>{{ block.text }}</p>
        </div>
      </div>

      <div v-else-if="block.type === 'table'" class="m-table-wrap">
        <table class="m-table">
          <thead>
            <tr>
              <th v-for="(head, i) in block.headers || []" :key="i">{{ head }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, ri) in block.rows || []" :key="ri">
              <td v-for="(cell, ci) in row" :key="ci">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
.manual-blocks { color: var(--text); }
.m-para { margin: 0 0 15px; color: var(--text-2); line-height: 1.9; font-size: 15px; }
.m-steps { list-style: none; margin: 8px 0 20px; padding: 0; display: grid; gap: 10px; }
.m-steps li {
  display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: 12px;
  padding: 13px 14px; border: 1px solid var(--border); border-radius: 8px;
  background: color-mix(in srgb, var(--surface-3) 78%, var(--card-bg));
}
.m-step-no {
  width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: var(--primary); color: #fff; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums;
}
.m-step-copy { min-width: 0; }
.m-step-copy b { display: block; font-size: 14px; margin: 2px 0 4px; }
.m-step-copy p { margin: 0; color: var(--text-2); line-height: 1.75; font-size: 13.5px; }
.m-step-copy .m-step-tip { margin-top: 5px; color: var(--badge-fg); font-size: 12.5px; }
.m-bullets { margin: 8px 0 20px; padding: 0; list-style: none; display: grid; gap: 8px; }
.m-bullets li { position: relative; padding-left: 20px; color: var(--text-2); line-height: 1.75; font-size: 14px; }
.m-bullets li::before {
  content: ''; position: absolute; left: 2px; top: .72em; width: 6px; height: 6px;
  border-radius: 50%; background: var(--primary);
}
.m-bullets b { color: var(--text); }
.m-callout {
  display: flex; gap: 10px; align-items: flex-start; margin: 16px 0 20px;
  padding: 13px 14px; border: 1px solid var(--border); border-left-width: 4px; border-radius: 8px;
  background: var(--surface-1);
}
.m-callout svg { flex: none; margin-top: 2px; }
.m-callout b { display: block; margin-bottom: 3px; font-size: 13.5px; }
.m-callout p { margin: 0; color: var(--text-2); font-size: 13.5px; line-height: 1.7; }
.m-callout.tip { border-left-color: #16a34a; background: var(--success-tint); }
.m-callout.tip svg { color: #16a34a; }
.m-callout.info { border-left-color: var(--primary); background: var(--primary-tint); }
.m-callout.info svg { color: var(--primary); }
.m-callout.warn { border-left-color: #d97706; background: var(--badge-tint); }
.m-callout.warn svg { color: #d97706; }
.m-callout.danger { border-left-color: #dc2626; background: var(--danger-tint); }
.m-callout.danger svg { color: var(--danger-fg); }
.m-table-wrap { overflow-x: auto; margin: 14px 0 20px; border: 1px solid var(--border); border-radius: 8px; }
.m-table { width: 100%; border-collapse: collapse; min-width: 520px; font-size: 13px; }
.m-table th, .m-table td { padding: 9px 11px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; line-height: 1.65; }
.m-table th { color: var(--text-2); background: var(--surface-1); font-size: 12px; font-weight: 600; white-space: nowrap; }
.m-table td { color: var(--text-2); }
.m-table tr:last-child td { border-bottom: none; }
@media (max-width: 768px) {
  .m-para { font-size: 14px; }
  .m-steps li { grid-template-columns: 26px minmax(0, 1fr); padding: 11px; }
  .m-step-no { width: 25px; height: 25px; font-size: 11px; }
}
</style>
