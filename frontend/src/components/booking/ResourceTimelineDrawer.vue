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
          <el-tab-pane label="使用时间轴" name="timeline">
            <div class="rt-toolbar">
              <el-radio-group v-model="mode" size="small" @change="reload()">
                <el-radio-button value="">全部</el-radio-button>
                <el-radio-button value="scheduled">预约使用</el-radio-button>
                <el-radio-button value="temporary">临时借用</el-radio-button>
              </el-radio-group>
              <span class="rt-total">共 {{ total }} 条实际使用记录</span>
            </div>

            <div v-if="nodes.length" class="usage-timeline">
              <article
                v-for="node in nodes"
                :key="node.id"
                class="ut-item"
                :class="{ active: node.active, temporary: node.usage_type === 'temporary' }"
              >
                <span class="ut-marker"><i></i></span>
                <button type="button" class="ut-card" @click="emit('open-booking', node.id)">
                  <header class="ut-head">
                    <div>
                      <el-tag
                        size="small"
                        :type="node.usage_type === 'temporary' ? 'warning' : 'primary'"
                        effect="plain"
                      >
                        {{ node.usage_type === 'temporary' ? '临时借用' : '预约使用' }}
                      </el-tag>
                      <el-tag v-if="node.active" size="small" type="success" effect="light">使用中</el-tag>
                      <el-tag v-else size="small" type="info" effect="plain">{{ nodeStatus(node) }}</el-tag>
                    </div>
                    <time>{{ nodeTime(node) }}</time>
                  </header>
                  <div class="ut-main">
                    <b>{{ node.booker_name }}</b>
                    <span>{{ usageAmount(node) }}</span>
                    <span v-if="node.source === 'guest'">游客扫码</span>
                    <span v-else-if="node.source === 'team'">固定组队</span>
                    <span v-else-if="node.source === 'custom'">多人预约</span>
                  </div>
                  <p v-if="node.purpose" class="ut-purpose">{{ node.purpose }}</p>
                  <div class="ut-foot">
                    <span v-if="node.active" class="ut-live"><i></i>正在使用，点击查看或登记归还</span>
                    <span v-else-if="node.return_time">实际归还 {{ node.return_time }}</span>
                    <span v-else>{{ timeRangeText(node) }}</span>
                  </div>
                </button>
              </article>
              <div v-if="nodes.length < total" class="rt-load-more">
                <el-button :loading="loadingMore" @click="loadMore">
                  加载更多（已显示 {{ nodes.length }} / {{ total }}）
                </el-button>
              </div>
            </div>
            <el-empty v-else-if="!loading" description="暂无实际使用记录" :image-size="70" />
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
import { computed, ref, watch } from 'vue';
import {
  Building2, CalendarDays, Camera, Package, Zap,
} from '@lucide/vue';
import { api } from '../../api.js';
import { openImage } from '../../utils/imageViewer.js';
import { MODE_ZH, durationLabel } from '../../utils/booking.js';

const props = defineProps({
  project: { type: Object, required: true },
  resourceId: { type: Number, required: true },
  realtimeKey: { type: Number, default: 0 },
});
const emit = defineEmits(['close', 'book', 'borrow', 'open-booking']);

const PAGE_SIZE = 20;
const tab = ref('timeline');
const loading = ref(false);
const loadingMore = ref(false);
const error = ref('');
const data = ref(null);
const nodes = ref([]);
const total = ref(0);
const page = ref(1);
const mode = ref('');
let loadSeq = 0;

const resource = computed(() => data.value?.resource || null);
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
      page: 1,
      page_size: PAGE_SIZE,
      ...(mode.value ? { mode: mode.value } : {}),
    });
    if (seq !== loadSeq) return;
    data.value = d;
    nodes.value = d.nodes || [];
    total.value = Number(d.total || nodes.value.length);
    page.value = 1;
  } catch (e) {
    if (seq === loadSeq) error.value = e.message || '使用时间轴加载失败';
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

async function loadMore() {
  if (loadingMore.value || nodes.value.length >= total.value) return;
  loadingMore.value = true;
  try {
    const nextPage = page.value + 1;
    const d = await api.bookingResourceTimeline(props.resourceId, {
      page: nextPage,
      page_size: PAGE_SIZE,
      ...(mode.value ? { mode: mode.value } : {}),
    });
    nodes.value = [...nodes.value, ...(d.nodes || [])];
    total.value = Number(d.total || total.value);
    page.value = nextPage;
    data.value = { ...(data.value || {}), resource: d.resource || data.value?.resource };
  } catch (e) {
    error.value = e.message || '加载更多失败';
  } finally {
    loadingMore.value = false;
  }
}

watch(() => props.resourceId, () => reload(), { immediate: true });
watch(() => props.realtimeKey, () => reload(true));
watch(mode, () => reload());

function shortTime(s) {
  return String(s || '').slice(5, 16).replace('-', '/');
}
function nodeStatus(node) {
  if (node.usage_type === 'temporary') return node.return_time ? '已归还' : '已完成';
  return '已完成';
}
function nodeTime(node) {
  if (node.usage_type === 'temporary') return shortTime(node.start_time);
  const s = node.start_time;
  const e = node.end_time;
  if (s.slice(0, 10) === e.slice(0, 10)) return `${shortTime(s)}–${e.slice(11, 16)}`;
  return `${shortTime(s)}–${shortTime(e)}`;
}
function timeRangeText(node) {
  if (node.usage_type === 'temporary') return `借用于 ${node.start_time}`;
  const dur = durationLabel(node.start_time, node.end_time);
  return `${node.start_time} ~ ${node.end_time}${dur ? `（${dur}）` : ''}`;
}
function usageAmount(node) {
  return resource.value?.is_space
    ? `${node.headcount || 1} 人`
    : `×${node.qty || 1} ${resource.value?.unit || '件'}`;
}
function openResourceImage() {
  if (resource.value?.image) openImage(resource.value.image, resource.value.name);
}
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
.rt-total { margin-left: auto; color: var(--text-3); font-size: 11.5px; }
.usage-timeline { position: relative; display: flex; flex-direction: column; gap: 10px; }
.usage-timeline::before {
  content: ''; position: absolute; top: 18px; bottom: 18px; left: 11px; width: 1px;
  background: var(--border-2);
}
.ut-item { position: relative; display: flex; gap: 10px; align-items: flex-start; }
.ut-marker {
  position: relative; z-index: 1; display: inline-flex; width: 23px; height: 23px; flex: 0 0 23px;
  align-items: center; justify-content: center; margin-top: 11px; border-radius: 50%;
  background: var(--card-bg);
  i { width: 9px; height: 9px; border: 2px solid var(--primary); border-radius: 50%; background: var(--card-bg); }
}
.ut-item.temporary .ut-marker i { border-color: var(--el-color-warning); }
.ut-item.active .ut-marker i {
  border-color: var(--success-fg); background: var(--success-fg);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--success-fg) 18%, transparent);
}
.ut-card {
  display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 6px; padding: 10px 12px;
  border: 1px solid var(--border); border-radius: 10px; background: var(--card-bg);
  color: var(--text); font: inherit; text-align: left; cursor: pointer;
  transition: border-color .15s ease, transform .15s ease;
  &:hover { border-color: var(--primary); transform: translateY(-1px); }
}
.ut-item.active .ut-card {
  border-color: color-mix(in srgb, var(--success-fg) 55%, var(--border));
  background: color-mix(in srgb, var(--success-fg) 5%, var(--card-bg));
}
.ut-head { display: flex; align-items: center; justify-content: space-between; gap: 8px;
  > div { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
  time { flex: none; color: var(--text-2); font-size: 11.5px; font-variant-numeric: tabular-nums; }
}
.ut-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px;
  b { font-size: 13px; }
  span { color: var(--text-2); }
}
.ut-purpose { margin: 0; color: var(--text-2); font-size: 12px; line-height: 1.55; }
.ut-foot { display: flex; align-items: center; gap: 6px; color: var(--text-3); font-size: 11px; }
.ut-live { display: inline-flex; align-items: center; gap: 5px; color: var(--success-fg); font-weight: 650;
  i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
}
.rt-load-more { display: flex; justify-content: center; padding: 4px 0 2px; }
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
