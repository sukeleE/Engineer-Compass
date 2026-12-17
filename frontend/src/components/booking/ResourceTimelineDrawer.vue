<template>
  <el-drawer
    :model-value="true"
    size="640px"
    append-to-body
    destroy-on-close
    class="rt-drawer"
    @close="emit('close')"
  >
    <template #header>
      <div v-if="resource" class="rt-head">
        <span class="rt-head-icon" :class="resource.kind">
          <Building2 v-if="resource.is_space" :size="19" />
          <Package v-else :size="19" />
        </span>
        <div class="rt-head-copy">
          <strong>{{ resource.name }}</strong>
          <small>
            {{ resource.group_name || resource.kind_label }}
            <template v-if="resource.location"> · {{ resource.location }}</template>
          </small>
        </div>
        <el-tag :type="currentStatusMeta.type" effect="light" size="small">
          {{ currentStatusMeta.label }}
        </el-tag>
      </div>
    </template>

    <div v-loading="loading" class="rt-body">
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />

      <template v-else-if="resource">
        <div class="rt-live-grid">
          <div class="rt-live-card">
            <span>当前可用</span>
            <strong v-if="resource.is_space">
              {{ resource.current_status === 'free' ? `可容纳 ${resource.capacity} 人` : '当前已占用' }}
            </strong>
            <strong v-else>{{ resource.current_available }} / {{ resource.available_qty }} {{ resource.unit || '件' }}</strong>
            <small v-if="resource.current_booking">
              {{ resource.current_booking.booker_name }} ·
              {{ resource.current_booking.use_mode === 'temporary' ? '临时使用中' : `${resource.current_booking.start_time.slice(11)}–${resource.current_booking.end_time.slice(11)}` }}
            </small>
            <small v-else>当前时段没有被占用</small>
          </div>
          <div class="rt-live-card next">
            <span>下一占用</span>
            <strong v-if="resource.next_booking">
              {{ shortTime(resource.next_booking.start_time) }}–{{ shortTime(resource.next_booking.end_time) }}
            </strong>
            <strong v-else>暂无后续预约</strong>
            <small v-if="resource.next_booking">
              {{ resource.next_booking.booker_name }} ·
              {{ resource.next_booking.status === 'pending' ? '待审批占位' : '已确认' }}
            </small>
            <small v-else>可继续安排新的预约</small>
          </div>
        </div>

        <el-tabs v-model="tab" class="rt-tabs">
          <el-tab-pane label="借用时间轴" name="timeline">
            <div class="rt-toolbar">
              <el-button-group size="small">
                <el-button @click="moveWeek(-1)">‹ 上一周</el-button>
                <el-button @click="goThisWeek">本周</el-button>
                <el-button @click="moveWeek(1)">下一周 ›</el-button>
              </el-button-group>
              <b>{{ rangeText }}</b>
              <el-switch
                v-model="showHistory"
                size="small"
                inline-prompt
                active-text="历史"
                inactive-text="占用"
              />
            </div>

            <div class="rt-days">
              <section v-for="day in dayList" :key="day.key" class="rt-day">
                <header class="rt-day-head">
                  <div>
                    <strong>{{ day.week }} {{ day.month }}/{{ day.date }}</strong>
                    <el-tag v-if="day.today" size="small" type="primary" effect="plain">今天</el-tag>
                  </div>
                  <span>{{ day.events.length ? `${day.events.length} 条记录` : '无占用' }}</span>
                </header>

                <div class="rt-rail" :style="{ height: `${day.height}px` }">
                  <span v-for="h in ruler" :key="h" class="rt-tick" :style="{ left: tickLeft(h) }">{{ h }}</span>
                  <div class="rt-rail-lines"></div>
                  <div
                    v-for="item in day.blocks"
                    :key="item.booking.id"
                    class="rt-block"
                    :class="[
                      `st-${item.booking.status}`,
                      { mine: item.booking.mine, point: item.point, temporary: item.booking.use_mode === 'temporary' },
                    ]"
                    :style="blockStyle(item)"
                    :title="blockTitle(item.booking)"
                    @click="emit('open-booking', item.booking.id)"
                  >
                    <span v-if="!item.point">{{ item.booking.booker_name }}</span>
                    <i v-else></i>
                  </div>
                  <div
                    v-if="day.nowLeft !== null"
                    class="rt-now"
                    :style="{ left: day.nowLeft }"
                    title="当前时刻"
                  ></div>
                </div>

                <div v-if="day.events.length" class="rt-events">
                  <button
                    v-for="b in day.events"
                    :key="b.id"
                    type="button"
                    class="rt-event"
                    @click="emit('open-booking', b.id)"
                  >
                    <i class="rt-dot" :class="`st-${b.status}`"></i>
                    <span class="rt-event-time">{{ eventTime(b, day.key) }}</span>
                    <span class="rt-event-main">
                      <b>{{ b.booker_name }}</b>
                      <small>
                        {{ b.use_mode === 'temporary' ? '临时借用' : (resource.is_space ? `${b.headcount} 人` : `×${b.qty} ${resource.unit || '件'}`) }}
                        <template v-if="b.purpose"> · {{ b.purpose }}</template>
                      </small>
                    </span>
                    <el-tag size="small" :type="STATUS_META[b.status]?.type || 'info'" effect="plain">
                      {{ timelineStatus(b.status) }}
                    </el-tag>
                  </button>
                </div>
                <p v-else class="rt-day-empty">当日无借用记录</p>
              </section>
            </div>
          </el-tab-pane>

          <el-tab-pane label="台账信息" name="info">
            <div class="rt-info">
              <img v-if="resource.image" :src="resource.image" class="rt-photo" alt="资源照片" @click="openResourceImage" />
              <div v-else class="rt-photo ph"><Camera :size="22" /><span>暂无照片</span></div>
              <dl class="rt-dl">
                <div><dt>类型</dt><dd>{{ resource.kind_label }}</dd></div>
                <div><dt>审批</dt><dd>{{ MODE_ZH[resource.approve_mode] }}</dd></div>
                <div v-if="resource.group_name"><dt>分组</dt><dd>{{ resource.group_name }}</dd></div>
                <div v-if="resource.is_space"><dt>容量</dt><dd>{{ resource.capacity }} 人</dd></div>
                <template v-else>
                  <div><dt>总库存</dt><dd>{{ resource.quantity }} {{ resource.unit || '件' }}</dd></div>
                  <div><dt>已消耗</dt><dd>{{ resource.consumed_qty }} {{ resource.unit || '件' }}</dd></div>
                  <div><dt>可预约库存</dt><dd>{{ resource.available_qty }} {{ resource.unit || '件' }}</dd></div>
                  <div><dt>临时借用</dt><dd>{{ resource.allow_temporary ? '允许' : '不允许' }}</dd></div>
                  <div v-if="resource.spec"><dt>规格</dt><dd>{{ resource.spec }}</dd></div>
                </template>
                <div v-if="resource.location"><dt>位置</dt><dd>{{ resource.location }}</dd></div>
              </dl>
            </div>
          </el-tab-pane>
        </el-tabs>
      </template>
    </div>

    <template #footer>
      <div class="rt-footer">
        <el-button @click="emit('close')">关闭</el-button>
        <span></span>
        <el-button
          v-if="canBorrowNow"
          type="success"
          plain
          @click="emit('borrow', resource)"
        >
          <Zap :size="15" />临时借用
        </el-button>
        <el-button
          v-if="canBook"
          type="primary"
          @click="emit('book', resource)"
        >
          <CalendarDays :size="15" />预约时段
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  Building2, CalendarDays, Camera, Package, Zap,
} from '@lucide/vue';
import { api } from '../../api.js';
import { openImage } from '../../utils/imageViewer.js';
import {
  MODE_ZH, SLOTS_PER_DAY, STATUS_META, addDays, durationLabel, fmtDate, fmtSlot, mondayOf, parseLocal,
} from '../../utils/booking.js';

const props = defineProps({
  project: { type: Object, required: true },
  resourceId: { type: Number, required: true },
  initialDate: { type: [Date, String], default: null },
  realtimeKey: { type: Number, default: 0 },
});
const emit = defineEmits(['close', 'book', 'borrow', 'open-booking']);

const DAYS = 7;
const OPEN_H = 7;
const CLOSE_H = 22;
const ruler = [7, 9, 11, 13, 15, 17, 19, 21];
const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const TL_STATUS = {
  pending: '待审批占位', confirmed: '已确认', completed: '已完成', rejected: '已驳回', canceled: '已取消',
};

const tab = ref('timeline');
const loading = ref(false);
const error = ref('');
const data = ref(null);
const showHistory = ref(false);
const from = ref(initialMonday());
const now = ref(new Date());
let loadSeq = 0;
let nowTimer = null;

function initialMonday() {
  if (props.initialDate instanceof Date) return mondayOf(props.initialDate);
  if (typeof props.initialDate === 'string') {
    const d = parseLocal(`${props.initialDate.slice(0, 10)} 12:00`);
    if (d) return mondayOf(d);
  }
  return mondayOf(new Date());
}

const resource = computed(() => data.value?.resource || null);
const bookings = computed(() => data.value?.bookings || []);
const rangeText = computed(() => {
  const end = addDays(from.value, DAYS - 1);
  return `${from.value.getMonth() + 1}月${from.value.getDate()}日 – ${end.getMonth() + 1}月${end.getDate()}日`;
});

const currentStatusMeta = computed(() => {
  const s = resource.value?.current_status;
  if (s === 'occupied') return { label: resource.value?.is_space ? '使用中' : '已占满', type: 'danger' };
  if (s === 'partial') return { label: '部分占用', type: 'warning' };
  if (s === 'pending') return { label: '待审批占位', type: 'warning' };
  if (s === 'empty') return { label: '暂无库存', type: 'info' };
  return { label: '当前空闲', type: 'success' };
});
const canBook = computed(() => (
  props.project.status === 'open'
  && resource.value?.status === 'active'
  && resource.value?.available_qty > 0
  && resource.value?.usage_kind !== 'consumable'
));
const canBorrowNow = computed(() => (
  canBook.value
  && resource.value?.allow_temporary
  && resource.value?.current_available > 0
));

async function reload(silent = false) {
  if (!props.resourceId) return;
  const seq = ++loadSeq;
  if (!silent) loading.value = true;
  error.value = '';
  try {
    const d = await api.bookingResourceTimeline(props.resourceId, {
      from: fmtDate(from.value),
      days: DAYS,
      ...(showHistory.value ? { all: 1 } : {}),
    });
    if (seq === loadSeq) data.value = d;
  } catch (e) {
    if (seq === loadSeq) error.value = e.message || '时间轴加载失败';
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

function moveWeek(delta) {
  from.value = addDays(from.value, delta * DAYS);
}
function goThisWeek() {
  from.value = mondayOf(new Date());
}

watch(() => props.resourceId, () => {
  from.value = initialMonday();
  reload();
}, { immediate: true });
watch(from, () => reload());
watch(showHistory, () => reload());
watch(() => props.realtimeKey, () => reload(true));

function shortTime(s) {
  return String(s || '').slice(5, 16).replace('-', '/');
}
function timelineStatus(s) { return TL_STATUS[s] || s; }
function tickLeft(h) { return `${((h - OPEN_H) / (CLOSE_H - OPEN_H)) * 100}%`; }

function eventOverlapsDay(b, dateKey) {
  const open = `${dateKey} 07:00`;
  const close = `${dateKey} 22:00`;
  return b.start_time < close && b.end_time > open;
}

function dayBlocks(events, dateKey) {
  const open = parseLocal(`${dateKey} 07:00`);
  const close = parseLocal(`${dateKey} 22:00`);
  const slotMs = 30 * 60 * 1000;
  const totalSlots = SLOTS_PER_DAY;
  const blocks = events.map((b) => {
    const s = parseLocal(b.start_time);
    const e = parseLocal(b.end_time);
    const point = b.use_mode === 'temporary' || !e || e.getTime() <= s.getTime();
    let cs = Math.max(0, Math.min(totalSlots, Math.floor((s.getTime() - open.getTime()) / slotMs)));
    let ce = point ? Math.min(totalSlots, cs + 0.7) : Math.max(cs + 1, Math.ceil((e.getTime() - open.getTime()) / slotMs));
    ce = Math.max(Math.min(totalSlots, ce), Math.min(totalSlots, cs + 0.7));
    if (b.start_time < `${dateKey} 07:00`) cs = 0;
    if (b.end_time > `${dateKey} 22:00`) ce = totalSlots;
    if (point) cs = Math.max(0, Math.min(totalSlots - 0.7, cs));
    return { booking: b, cs, ce, span: ce - cs, point, lane: 0 };
  }).sort((a, b) => a.cs - b.cs || b.ce - a.ce);
  const laneEnds = [];
  for (const item of blocks) {
    let lane = laneEnds.findIndex((end) => end <= item.cs);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(0); }
    item.lane = lane;
    laneEnds[lane] = item.ce;
  }
  return { blocks, lanes: Math.max(1, laneEnds.length) };
}

const dayList = computed(() => Array.from({ length: DAYS }, (_, i) => {
  const d = addDays(from.value, i);
  const key = fmtDate(d);
  const events = bookings.value
    .filter((b) => eventOverlapsDay(b, key))
    .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.id - b.id);
  const { blocks, lanes } = dayBlocks(events, key);
  const today = key === fmtDate(now.value);
  const minutes = now.value.getHours() * 60 + now.value.getMinutes();
  const nowLeft = today && minutes >= OPEN_H * 60 && minutes <= CLOSE_H * 60
    ? `${((minutes - OPEN_H * 60) / ((CLOSE_H - OPEN_H) * 60)) * 100}%`
    : null;
  return {
    key, date: d.getDate(), month: d.getMonth() + 1, week: WD[d.getDay()],
    today, events, blocks, height: 38 + lanes * 28, nowLeft,
  };
}));

function blockStyle(item) {
  return {
    left: `${(item.cs / SLOTS_PER_DAY) * 100}%`,
    width: `${Math.max(1.4, (item.span / SLOTS_PER_DAY) * 100)}%`,
    top: `${8 + item.lane * 28}px`,
  };
}
function blockTitle(b) {
  const span = b.use_mode === 'temporary'
    ? `临时借用 ${b.start_time}`
    : `${b.start_time} ~ ${b.end_time}（${durationLabel(b.start_time, b.end_time)}）`;
  return `${b.booker_name}｜${span}｜${TL_STATUS[b.status] || b.status}`;
}
function eventTime(b, dayKey) {
  if (b.use_mode === 'temporary' || b.start_time === b.end_time) return b.start_time.slice(11);
  const s = b.start_time.slice(0, 10) === dayKey ? b.start_time.slice(11) : b.start_time.slice(5, 16);
  const e = b.end_time.slice(0, 10) === dayKey ? b.end_time.slice(11) : b.end_time.slice(5, 16);
  return `${s}–${e}`;
}
function openResourceImage() {
  if (resource.value?.image) openImage(resource.value.image, resource.value.name);
}

onMounted(() => {
  nowTimer = setInterval(() => { now.value = new Date(); }, 60_000);
});
onBeforeUnmount(() => clearInterval(nowTimer));
</script>

<style>
.rt-drawer.el-drawer .el-drawer__header {
  margin: 0;
  padding: 16px 20px 14px;
  border-bottom: 1px solid var(--border);
}
.rt-drawer.el-drawer .el-drawer__body {
  padding: 0;
  overflow: hidden;
}
.rt-drawer.el-drawer .el-drawer__footer {
  padding: 12px 20px 16px;
  border-top: 1px solid var(--border);
}
@media (max-width: 768px) {
  .rt-drawer.el-drawer { width: 100% !important; }
}
</style>

<style lang="scss" scoped>
.rt-head { display: flex; align-items: center; gap: 10px; min-width: 0; width: 100%; padding-right: 18px; }
.rt-head-icon {
  display: inline-flex; width: 38px; height: 38px; flex: 0 0 38px; align-items: center; justify-content: center;
  border-radius: 10px; background: var(--surface-2); color: var(--primary);
  &.space { background: color-mix(in srgb, var(--primary) 10%, var(--surface-2)); }
}
.rt-head-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px;
  strong { overflow: hidden; color: var(--text); font-size: 16px; text-overflow: ellipsis; white-space: nowrap; }
  small { overflow: hidden; color: var(--text-3); font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
}
.rt-body { height: 100%; overflow-y: auto; padding: 16px 20px 24px; }
.rt-live-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
.rt-live-card {
  display: flex; min-width: 0; flex-direction: column; gap: 4px; padding: 11px 12px;
  border: 1px solid var(--border); border-radius: 11px; background: var(--surface-3);
  > span { color: var(--text-3); font-size: 11px; }
  > strong { color: var(--text); font-size: 14px; }
  > small { overflow: hidden; color: var(--text-2); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  &.next { border-color: color-mix(in srgb, var(--primary) 22%, var(--border)); }
}
.rt-tabs :deep(.el-tabs__header) { margin-bottom: 12px; }
.rt-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px;
  b { color: var(--text-2); font-size: 13px; }
  .el-switch { margin-left: auto; }
}
.rt-days { display: flex; flex-direction: column; gap: 10px; }
.rt-day { padding: 10px 11px; border: 1px solid var(--border); border-radius: 11px; background: var(--card-bg); }
.rt-day-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px;
  > div { display: flex; align-items: center; gap: 6px; }
  strong { color: var(--text); font-size: 12.5px; }
  > span { color: var(--text-3); font-size: 11px; }
}
.rt-rail { position: relative; overflow: hidden; border-radius: 7px; background: var(--surface-3); }
.rt-rail-lines {
  position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(90deg, var(--border-3) 0 1px, transparent 1px calc(100% / 15));
}
.rt-tick { position: absolute; top: 2px; z-index: 1; color: var(--text-3); font-size: 9px; transform: translateX(2px); }
.rt-block {
  position: absolute; z-index: 3; display: flex; height: 22px; align-items: center; padding: 0 5px;
  overflow: hidden; border: 1px solid transparent; border-radius: 5px; font-size: 10.5px; white-space: nowrap;
  cursor: pointer;
  &.st-confirmed { background: var(--primary); border-color: var(--primary-dark); color: #fff; }
  &.st-pending { background: repeating-linear-gradient(45deg, var(--badge-tint), var(--badge-tint) 4px, var(--badge-border) 4px, var(--badge-border) 8px); border-color: var(--el-color-warning); color: var(--badge-fg); }
  &.st-completed { background: var(--surface-2); border-color: var(--border-2); color: var(--text-2); }
  &.st-rejected, &.st-canceled { background: transparent; border: 1px dashed var(--border-2); color: var(--text-3); }
  &.mine { box-shadow: 0 0 0 2px var(--primary) inset; }
  &.point { justify-content: center; padding: 0; border-radius: 999px; i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; } }
  &.temporary.st-confirmed { background: var(--web-green, #16836b); border-color: var(--web-green, #16836b); }
}
.rt-now { position: absolute; top: 0; bottom: 0; z-index: 5; width: 2px; background: var(--danger-fg); }
.rt-events { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
.rt-event {
  display: flex; width: 100%; min-width: 0; align-items: center; gap: 8px; padding: 6px 7px;
  border: 0; border-radius: 8px; background: transparent; color: var(--text); text-align: left; cursor: pointer;
  &:hover { background: var(--surface-3); }
}
.rt-dot { width: 8px; height: 8px; flex: 0 0 8px; border-radius: 50%; background: var(--primary);
  &.st-pending { background: var(--el-color-warning); }
  &.st-completed { background: var(--text-3); }
  &.st-rejected, &.st-canceled { background: var(--border-2); }
}
.rt-event-time { width: 82px; flex: 0 0 82px; color: var(--text-2); font-size: 11px; font-variant-numeric: tabular-nums; }
.rt-event-main { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 1px;
  b { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
  small { overflow: hidden; color: var(--text-3); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
}
.rt-day-empty { margin: 6px 0 2px; color: var(--text-3); font-size: 11px; }
.rt-info { display: flex; flex-direction: column; gap: 12px; }
.rt-photo { display: block; width: 100%; max-height: 280px; object-fit: contain; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); cursor: zoom-in;
  &.ph { aspect-ratio: 16 / 7; display: flex; align-items: center; justify-content: center; gap: 6px; color: var(--text-3); font-size: 12px; cursor: default; }
}
.rt-dl { display: flex; flex-direction: column; gap: 8px; margin: 0;
  div { display: flex; gap: 12px; font-size: 13px; }
  dt { width: 86px; flex: none; color: var(--text-3); }
  dd { margin: 0; color: var(--text); }
}
.rt-footer { display: flex; align-items: center; gap: 8px; > span { flex: 1; } }

@media (max-width: 600px) {
  .rt-body { padding: 12px 14px 20px; }
  .rt-live-grid { grid-template-columns: 1fr; }
  .rt-event-time { width: 72px; flex-basis: 72px; }
  .rt-toolbar { gap: 7px; }
  .rt-toolbar .el-switch { margin-left: 0; }
}
</style>
