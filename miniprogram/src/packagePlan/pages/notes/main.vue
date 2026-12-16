<template>
  <view class="page-wrap">
    <view class="page-head">
      <text class="eyebrow">学习笔记</text>
      <text class="page-title">按月记录学习状态</text>
      <text class="page-desc">按日期记录学习内容、困难与进度，形成连续复盘。</text>
    </view>

    <view class="card cal-head">
      <button class="nav" @click="shift(-1)">
        <text class="app-chevron left"></text>
      </button>
      <view class="month-copy">
        <text class="ym">{{ year }} 年 {{ month + 1 }} 月</text>
        <text class="month-note">{{ rows.length }} 篇学习笔记</text>
      </view>
      <button class="nav" @click="shift(1)">
        <text class="app-chevron right"></text>
      </button>
    </view>

    <view class="card cal">
      <view class="week-row">
        <text v-for="w in weeks" :key="w" class="week">{{ w }}</text>
      </view>
      <view class="grid">
        <view v-for="(cell, i) in cells" :key="i" class="cell" :class="{ muted: !cell.day, today: cell.isToday }" @click="cell.day && open(cell.day)">
          <text class="day">{{ cell.day || '' }}</text>
          <text v-if="cell.status" class="dot" :class="cell.status"></text>
        </view>
      </view>
    </view>

    <view class="legend">
      <text v-for="s in statusList" :key="s.key" class="legend-item"><text class="dot" :class="s.key"></text>{{ s.label }}</text>
    </view>

    <SectionHeading title="本月笔记" :note="`${rows.length} 篇`" tone="orange" />
    <EmptyState v-if="!rows.length" text="本月还没有学习笔记，点击日历中的日期开始记录" />
    <view v-for="r in rows" :key="r.id" class="card note-row" @click="open(r.note_date)">
      <view class="note-top">
        <text class="note-date">{{ r.note_date }}</text>
        <StatusPill :label="statusLabel(r.status)" :tone="statusTone(r.status)" />
      </view>
      <view class="note-content ellipsis-2">{{ strip(r.content) || '（无文字内容）' }}</view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue';
import { onShow, onLoad } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { ensureLogin } from '../../../utils/guard.js';
import EmptyState from '../../../components/EmptyState.vue';
import SectionHeading from '../../../components/SectionHeading.vue';
import StatusPill from '../../../components/StatusPill.vue';

const weeks = ['日', '一', '二', '三', '四', '五', '六'];
const statusList = [
  { key: 'good', label: '顺利' }, { key: 'hard', label: '困难' }, { key: 'slow', label: '进度慢' }, { key: 'none', label: '未评价' },
];
const now = new Date();
const year = ref(now.getFullYear());
const month = ref(now.getMonth());
const rows = ref([]);
const noteMap = computed(() => {
  const m = {};
  for (const r of rows.value) m[r.note_date] = r;
  return m;
});

const cells = computed(() => {
  const first = new Date(year.value, month.value, 1).getDay();
  const days = new Date(year.value, month.value + 1, 0).getDate();
  const todayStr = fmt(new Date());
  const arr = [];
  for (let i = 0; i < first; i++) arr.push({ day: 0 });
  for (let d = 1; d <= days; d++) {
    const date = fmt(new Date(year.value, month.value, d));
    arr.push({ day: d, status: noteMap.value[date]?.status || '', isToday: date === todayStr });
  }
  return arr;
});

function fmt(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function shift(n) {
  let m = month.value + n;
  let y = year.value;
  if (m < 0) { m = 11; y -= 1; }
  if (m > 11) { m = 0; y += 1; }
  month.value = m;
  year.value = y;
  load();
}
function open(date) {
  uni.navigateTo({ url: '/packagePlan/pages/notes/edit?date=' + date });
}
function statusLabel(s) { return statusList.find((x) => x.key === s)?.label || '未评价'; }
function statusTone(s) { return { good: 'green', hard: 'red', slow: 'orange', none: 'neutral' }[s] || 'neutral'; }
function strip(html) {
  return String(html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
}

async function load() {
  if (!ensureLogin()) return;
  const mm = year.value + '-' + String(month.value + 1).padStart(2, '0');
  rows.value = await api.notesMonth(mm);
}
onLoad(load);
onShow(load);
</script>

<style lang="scss" scoped>
.cal-head { display: flex; align-items: center; justify-content: space-between; }
.ym { font-size: 31rpx; font-weight: 700; color: #1e293b; }
.nav { font-size: 44rpx; color: #2563eb; padding: 0 30rpx; }
.week-row, .grid { display: flex; flex-wrap: wrap; }
.week, .cell { width: calc(100% / 7); text-align: center; }
.week { font-size: 23rpx; color: #94a3b8; padding: 10rpx 0; }
.cell { height: 96rpx; position: relative; display: flex; align-items: center; justify-content: center; }
.cell.muted { opacity: 0; }
.day { font-size: 27rpx; color: #334155; }
.cell.today .day { color: #2563eb; font-weight: 800; }
.dot { position: absolute; bottom: 10rpx; width: 12rpx; height: 12rpx; border-radius: 50%; }
.dot.good { background: #16a34a; }
.dot.hard { background: #ef4444; }
.dot.slow { background: #f59e0b; }
.dot.none { background: #94a3b8; }
.legend { display: flex; gap: 24rpx; padding: 8rpx 10rpx 20rpx; }
.legend-item { font-size: 23rpx; color: #64748b; display: flex; align-items: center; gap: 8rpx; }
.legend-item .dot { position: static; }
.note-row { padding: 22rpx 28rpx; }
.note-top { display: flex; justify-content: space-between; align-items: center; }
.note-date { font-weight: 700; color: #1e293b; font-size: 27rpx; }
.note-content { margin-top: 10rpx; font-size: 25rpx; color: #64748b; }

/* v3 learning notes */
.page-head { padding: 10rpx 2rpx 18rpx; }
.eyebrow { display: block; color: #9d551c; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 38rpx; font-weight: 800; line-height: 1.28; }
.page-desc { display: block; margin-top: 9rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.cal-head { padding: 15rpx 14rpx; }
.month-copy { flex: 1; text-align: center; }
.ym { display: block; color: #172033; font-size: 24rpx; }
.month-note { display: block; margin-top: 3rpx; color: #8a94a3; font-size: 17rpx; }
.nav {
  width: 58rpx;
  height: 58rpx;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 9rpx;
  background: #f6f8fb;
  color: #244f9e;
  font-size: 34rpx;
  line-height: 58rpx;
}
.nav::after { border: 0; }
.cal { padding: 12rpx 10rpx 14rpx; }
.week { color: #8a94a3; font-size: 18rpx; }
.cell { height: 80rpx; }
.day { color: #303a4b; font-size: 22rpx; }
.cell.today .day { color: #9d551c; }
.legend { gap: 16rpx; padding: 5rpx 2rpx 14rpx; flex-wrap: wrap; }
.legend-item { color: #687386; font-size: 18rpx; }
.note-row { padding: 15rpx 16rpx; }
.note-date { color: #303a4b; font-size: 21rpx; }
.note-content { margin-top: 7rpx; color: #687386; font-size: 20rpx; }
</style>
