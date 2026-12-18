<template>
  <view class="page-wrap rt-page">
    <view v-if="resource" class="card rt-head-card">
      <view class="rt-title-row">
        <view class="rt-icon">{{ resource.is_space ? '空' : '物' }}</view>
        <view class="rt-title-copy">
          <text class="rt-name">{{ resource.name }}</text>
          <text class="rt-sub">{{ resource.group_name || resource.kind_label }}{{ resource.location ? ' · ' + resource.location : '' }}</text>
        </view>
        <text class="tag" :class="statusCls(resource.current_status)">{{ statusLabel(resource) }}</text>
      </view>
      <view class="rt-live-grid">
        <view class="rt-live-cell">
          <text class="rt-live-label">当前可用</text>
          <text class="rt-live-value">{{ currentAvailableText }}</text>
          <text class="rt-live-note">{{ currentBookingText }}</text>
        </view>
        <view class="rt-live-cell next">
          <text class="rt-live-label">下一占用</text>
          <text class="rt-live-value">{{ nextBookingText }}</text>
          <text class="rt-live-note">{{ resource.next_booking ? (resource.next_booking.status === 'pending' ? '待审批占位' : '已确认预约') : '暂无后续预约' }}</text>
        </view>
      </view>
      <view class="rt-meta">
        <text v-if="resource.is_space">容量 {{ resource.capacity }} 人</text>
        <template v-else>
          <text>总库存 {{ resource.quantity }}{{ resource.unit ? ' ' + resource.unit : '' }}</text>
          <text>可预约 {{ resource.available_qty }}</text>
        </template>
        <text>{{ resource.approve_mode === 'first_come' ? '先到先得' : '需审批' }}</text>
        <text v-if="resource.spec">{{ resource.spec }}</text>
      </view>
    </view>

    <view class="rt-filter card">
      <view class="rt-seg">
        <view class="rt-seg-item" :class="{ on: mode === '' }" @click="setMode('')">全部</view>
        <view class="rt-seg-item" :class="{ on: mode === 'scheduled' }" @click="setMode('scheduled')">预约使用</view>
        <view class="rt-seg-item" :class="{ on: mode === 'temporary' }" @click="setMode('temporary')">临时借用</view>
      </view>
      <text class="rt-total">共 {{ total }} 条实际使用记录</text>
    </view>

    <view class="rt-list">
      <view v-if="loading" class="rt-loading">加载中…</view>
      <view v-if="nodes.length" class="rt-timeline">
        <view v-for="n in nodes" :key="n.id" class="rt-node" :class="{ active: n.active, temporary: n.usage_type === 'temporary' }">
          <view class="rt-marker"><view class="rt-marker-dot"></view></view>
          <view class="card rt-card" @click="openOne(n)">
            <view class="rt-card-head">
              <view class="rt-card-tags">
                <text class="tag" :class="n.usage_type === 'temporary' ? 'tag-amber' : 'tag-blue'">
                  {{ n.usage_type === 'temporary' ? '临时借用' : '预约使用' }}
                </text>
                <text v-if="n.active" class="tag tag-green">使用中</text>
                <text v-else class="tag tag-gray">{{ nodeStatus(n) }}</text>
              </view>
              <text class="rt-node-time">{{ nodeTime(n) }}</text>
            </view>
            <view class="rt-card-main">
              <text class="rt-booker">{{ n.booker_name }}</text>
              <text class="rt-amount">{{ usageAmount(n) }}</text>
              <text v-if="n.source === 'guest'" class="tag tag-purple">游客扫码</text>
              <text v-else-if="n.source === 'team'" class="tag tag-purple">固定组队</text>
            </view>
            <text v-if="n.purpose" class="rt-purpose">{{ n.purpose }}</text>
            <text v-if="n.active" class="rt-live-line">正在使用，点击查看或登记归还</text>
            <text v-else-if="n.return_time" class="rt-return-line">实际归还 {{ n.return_time }}</text>
            <text v-else class="rt-return-line">{{ rangeText(n) }}</text>
          </view>
        </view>
      </view>
      <EmptyState v-else-if="!loading" icon="🕘" :text="mode ? '当前方式下暂无实际使用记录' : '暂无实际使用记录'" />

      <button v-if="nodes.length < total" class="btn btn-ghost rt-more" :disabled="loadingMore" @click="loadMore">
        {{ loadingMore ? '加载中…' : '加载更多（已显示 ' + nodes.length + ' / ' + total + '）' }}
      </button>
    </view>

    <view v-if="resource && (canBook || canBorrowNow)" class="rt-fixed-foot">
      <button v-if="canBorrowNow" class="btn btn-success rt-action" @click="act('temporary')">临时借用</button>
      <button v-if="canBook" class="btn btn-primary rt-action" @click="act('scheduled')">预约时段</button>
    </view>

    <view v-if="detailOpen" class="modal-mask" @click="detailOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">使用记录详情</view>
        <scroll-view scroll-y class="modal-scroll" v-if="detail">
          <view class="rt-detail-title">{{ detail.resource_name || detail.item_name }}</view>
          <view class="rt-detail-line">使用方式：{{ detail.use_mode === 'temporary' || detail.item_kind ? '临时借用' : '预约使用' }}</view>
          <view class="rt-detail-line">使用人：{{ detail.booker_name }}</view>
          <view class="rt-detail-line">{{ detail.use_mode === 'temporary' ? '借用于' : '预约时段' }}：{{ detail.start_time }}<template v-if="detail.use_mode !== 'temporary'"> ~ {{ detail.end_time }}</template></view>
          <view v-if="detail.return_time" class="rt-detail-line success">实际归还：{{ detail.return_time }}</view>
          <view v-if="detail.purpose" class="rt-detail-line">用途：{{ detail.purpose }}</view>
          <view v-if="detail.participants && detail.participants.length" class="rt-detail-line">参与人：{{ detail.participants.map((x) => x.user_name).join('、') }}</view>
          <view v-if="detail.perm && detail.perm.canComplete" class="rt-detail-return" @click="returnFromDetail">使用完成 · 登记归还</view>
        </scroll-view>
        <button class="btn btn-ghost modal-btn" @click="detailOpen = false">关闭</button>
      </view>
    </view>

    <view v-if="returnOpen" class="modal-mask" @click="returnOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">使用完成 · 归还登记</view>
        <textarea v-model="returnComment" class="rt-textarea" maxlength="100" placeholder="归还备注（可选）" />
        <button class="btn btn-primary modal-btn" :disabled="returnBusy" @click="submitReturn">{{ returnBusy ? '提交中…' : '确认完成使用' }}</button>
        <button class="btn btn-ghost modal-btn" @click="returnOpen = false">取消</button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShow, onHide, onUnload, onPullDownRefresh } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { toast } from '../../../utils/guard.js';
import EmptyState from '../../../components/EmptyState.vue';

const PAGE_SIZE = 20;
const resourceId = ref(0);
const projectId = ref(0);
const project = ref(null);
const resource = ref(null);
const nodes = ref([]);
const total = ref(0);
const page = ref(1);
const mode = ref('');
const loading = ref(false);
const loadingMore = ref(false);
const loadSeq = ref(0);
let pollTimer = null;
let boundaryTimer = null;
let visible = false;

const detailOpen = ref(false);
const detail = ref(null);
const returnOpen = ref(false);
const returnBusy = ref(false);
const returnComment = ref('');
let returnTarget = null;

const canBook = computed(() => (
  project.value && project.value.status === 'open' && resource.value
  && resource.value.status === 'active' && Number(resource.value.available_qty) > 0
  && resource.value.usage_kind !== 'consumable'
));
const canBorrowNow = computed(() => (
  canBook.value && resource.value && resource.value.allow_temporary
  && Number(resource.value.current_available) > 0
));
const currentAvailableText = computed(() => {
  const r = resource.value;
  if (!r) return '';
  if (r.is_space) return r.current_status === 'free' ? '可容纳 ' + r.capacity + ' 人' : '当前已占用';
  return (r.current_available || 0) + ' / ' + (r.available_qty || 0) + ' ' + (r.unit || '件');
});
const currentBookingText = computed(() => {
  const b = resource.value && resource.value.current_booking;
  if (!b) return '当前时段没有被占用';
  return b.booker_name + ' · ' + (b.use_mode === 'temporary' ? '临时使用中' : b.start_time.slice(11) + '–' + b.end_time.slice(11));
});
const nextBookingText = computed(() => {
  const b = resource.value && resource.value.next_booking;
  if (!b) return '暂无后续预约';
  return shortTime(b.start_time) + '–' + shortTime(b.end_time);
});

function shortTime(v) {
  const s = String(v || '');
  const today = fmtDate(new Date());
  return s.slice(0, 10) === today ? s.slice(11, 16) : s.slice(5, 16).replace('-', '/');
}
function fmtDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function parseSlot(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(String(v || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}
function statusLabel(r) {
  if (r.current_status === 'occupied') return r.is_space ? '使用中' : '已占满';
  if (r.current_status === 'partial') return '部分占用';
  if (r.current_status === 'pending') return '待审批占位';
  if (r.current_status === 'empty') return '暂无库存';
  return '当前空闲';
}
function statusCls(s) {
  if (s === 'occupied' || s === 'empty') return 'tag-red';
  if (s === 'partial' || s === 'pending') return 'tag-amber';
  return 'tag-green';
}
function nodeStatus(n) {
  if (n.usage_type === 'temporary') return n.return_time ? '已归还' : '已完成';
  return '已完成';
}
function nodeTime(n) {
  if (n.usage_type === 'temporary') return shortTime(n.start_time);
  const s = n.start_time;
  const e = n.end_time;
  if (String(s).slice(0, 10) === String(e).slice(0, 10)) return shortTime(s) + '–' + String(e).slice(11, 16);
  return shortTime(s) + '–' + shortTime(e);
}
function rangeText(n) {
  if (n.usage_type === 'temporary') return '借用于 ' + n.start_time;
  return n.start_time + ' ~ ' + n.end_time;
}
function usageAmount(n) {
  const r = resource.value || {};
  return r.is_space ? (n.headcount || 1) + ' 人' : '×' + (n.qty || 1) + ' ' + (r.unit || '件');
}

async function load(silent) {
  if (!resourceId.value) return;
  const seq = ++loadSeq.value;
  if (!silent) loading.value = true;
  try {
    const size = silent ? Math.min(50, Math.max(PAGE_SIZE, nodes.value.length)) : PAGE_SIZE;
    const params = { page: 1, page_size: size };
    if (mode.value) params.mode = mode.value;
    const tasks = [api.bookingResourceTimeline(resourceId.value, params)];
    if (projectId.value) tasks.push(api.bookingProject(projectId.value));
    const res = await Promise.all(tasks);
    if (seq !== loadSeq.value) return;
    const data = res[0];
    resource.value = data.resource;
    if (data.resource && data.resource.name) {
      uni.setNavigationBarTitle({ title: data.resource.name });
    }
    nodes.value = data.nodes || [];
    total.value = Number(data.total || nodes.value.length);
    page.value = 1;
    if (res[1]) {
      project.value = res[1].project;
      if (!projectId.value && resource.value) projectId.value = resource.value.project_id;
    }
    scheduleBoundary(data.realtime && data.realtime.next_boundary_at);
  } catch (e) {
    if (!silent && e && e.status !== 401) toast(e.message || '加载失败');
  } finally {
    if (seq === loadSeq.value) loading.value = false;
  }
}

async function loadMore() {
  if (loadingMore.value || nodes.value.length >= total.value) return;
  loadingMore.value = true;
  try {
    const nextPage = page.value + 1;
    const params = { page: nextPage, page_size: PAGE_SIZE };
    if (mode.value) params.mode = mode.value;
    const d = await api.bookingResourceTimeline(resourceId.value, params);
    nodes.value = nodes.value.concat(d.nodes || []);
    total.value = Number(d.total || total.value);
    page.value = nextPage;
    if (d.resource) resource.value = d.resource;
  } catch (e) {
    toast(e.message || '加载更多失败');
  } finally {
    loadingMore.value = false;
  }
}

function setMode(v) {
  if (mode.value === v) return;
  mode.value = v;
  load();
}
function scheduleBoundary(at) {
  if (boundaryTimer) clearTimeout(boundaryTimer);
  const target = parseSlot(at);
  if (!target) return;
  const delay = Math.max(350, Math.min(target.getTime() - Date.now() + 500, 6 * 60 * 60 * 1000));
  boundaryTimer = setTimeout(() => { if (visible) load(true); }, delay);
}
function startPolling() {
  visible = true;
  stopPolling();
  pollTimer = setInterval(() => { if (visible) load(true); }, 8000);
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

function act(kind) {
  if (!resource.value) return;
  if (projectId.value) {
    uni.setStorageSync('ec_booking_resource_action', {
      projectId: Number(projectId.value),
      resourceId: Number(resourceId.value),
      mode: kind,
    });
    uni.navigateBack();
    return;
  }
  toast('缺少项目信息，请返回资源列表重试', 'none');
}

async function openOne(n) {
  try {
    const r = await api.bookingOne(n.id);
    detail.value = r.booking;
    detailOpen.value = true;
  } catch (e) { /* request 已提示 */ }
}
function returnFromDetail() {
  returnTarget = detail.value;
  returnComment.value = '';
  detailOpen.value = false;
  returnOpen.value = true;
}
async function submitReturn() {
  if (!returnTarget || returnBusy.value) return;
  returnBusy.value = true;
  try {
    await api.bookingComplete(returnTarget.id, {});
    returnOpen.value = false;
    toast('使用完成，归还登记成功', 'success');
    await load(true);
  } finally {
    returnBusy.value = false;
  }
}

onLoad((opts) => {
  resourceId.value = Number(opts.id) || 0;
  projectId.value = Number(opts.project) || 0;
});
onShow(() => {
  if (!resourceId.value) return;
  load();
  startPolling();
});
onHide(() => { visible = false; stopPolling(); });
onUnload(() => {
  visible = false;
  stopPolling();
  if (boundaryTimer) clearTimeout(boundaryTimer);
});
onPullDownRefresh(async () => {
  try { await load(true); } finally { uni.stopPullDownRefresh(); }
});
</script>

<style lang="scss" scoped>
.rt-page { padding-bottom: calc(148rpx + env(safe-area-inset-bottom)); }
.rt-head-card { padding: 24rpx; }
.rt-title-row { display: flex; align-items: center; gap: 14rpx; }
.rt-icon { width: 62rpx; height: 62rpx; flex: 0 0 62rpx; display: flex; align-items: center; justify-content: center; border-radius: 14rpx; background: #e8f4f0; color: #126b58; font-size: 22rpx; font-weight: 850; }
.rt-title-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4rpx; }
.rt-name { color: #172033; font-size: 30rpx; font-weight: 800; }
.rt-sub { color: #687386; font-size: 21rpx; }
.rt-live-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; margin-top: 20rpx; }
.rt-live-cell { display: flex; flex-direction: column; gap: 4rpx; padding: 16rpx; border: 1rpx solid #e2e8f0; border-radius: 14rpx; background: #f8fafc; }
.rt-live-cell.next { border-color: #cfd9e8; }
.rt-live-label { color: #94a3b8; font-size: 20rpx; }
.rt-live-value { color: #172033; font-size: 27rpx; font-weight: 800; }
.rt-live-note { color: #687386; font-size: 20rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rt-meta { display: flex; flex-wrap: wrap; gap: 8rpx 16rpx; margin-top: 16rpx; color: #586376; font-size: 22rpx; }
.rt-filter { padding: 20rpx 24rpx; margin-top: 16rpx; }
.rt-seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6rpx; padding: 6rpx; border-radius: 12rpx; background: #e8ecf2; }
.rt-seg-item { padding: 13rpx 0; border-radius: 9rpx; color: #5f6a7b; font-size: 22rpx; text-align: center; }
.rt-seg-item.on { background: #fff; color: #172033; font-weight: 750; box-shadow: 0 2rpx 8rpx rgba(23, 32, 51, .07); }
.rt-total { display: block; margin-top: 14rpx; color: #94a3b8; font-size: 21rpx; text-align: right; }
.rt-list { margin-top: 18rpx; }
.rt-loading { padding: 56rpx 0; color: #94a3b8; font-size: 24rpx; text-align: center; }
.rt-timeline { position: relative; padding-left: 8rpx; }
.rt-timeline::before { content: ''; position: absolute; top: 28rpx; bottom: 28rpx; left: 23rpx; width: 2rpx; background: #d7dee9; }
.rt-node { position: relative; display: flex; gap: 14rpx; align-items: flex-start; margin-bottom: 16rpx; }
.rt-marker { position: relative; z-index: 1; width: 32rpx; height: 32rpx; flex: 0 0 32rpx; display: flex; align-items: center; justify-content: center; margin-top: 30rpx; border-radius: 50%; background: #f4f6f9; }
.rt-marker-dot { width: 14rpx; height: 14rpx; border: 3rpx solid #2563eb; border-radius: 50%; background: #fff; box-sizing: border-box; }
.rt-node.temporary .rt-marker-dot { border-color: #d97706; }
.rt-node.active .rt-marker-dot { border-color: #16836b; background: #16836b; box-shadow: 0 0 0 6rpx rgba(22, 131, 107, .13); }
.rt-card { flex: 1; min-width: 0; margin: 0; padding: 20rpx 22rpx; }
.rt-node.active .rt-card { border-color: #87c5b4; background: #f5fbf8; }
.rt-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; }
.rt-card-tags { display: flex; align-items: center; gap: 8rpx; flex-wrap: wrap; }
.rt-node-time { color: #687386; font-size: 21rpx; white-space: nowrap; }
.rt-card-main { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; margin-top: 12rpx; }
.rt-booker { color: #172033; font-size: 26rpx; font-weight: 750; }
.rt-amount { color: #586376; font-size: 22rpx; }
.rt-purpose { display: block; margin-top: 8rpx; color: #586376; font-size: 23rpx; line-height: 1.5; }
.rt-live-line, .rt-return-line { display: block; margin-top: 9rpx; color: #16836b; font-size: 21rpx; }
.rt-return-line { color: #94a3b8; }
.rt-more { width: 100%; height: 76rpx; margin-top: 8rpx; font-size: 25rpx; }
.rt-fixed-foot {
  position: fixed; z-index: 40; right: 0; bottom: 0; left: 0; display: flex; gap: 14rpx;
  padding: 18rpx 24rpx calc(18rpx + env(safe-area-inset-bottom)); border-top: 1rpx solid #e2e8f0; background: #fff;
}
.rt-action { flex: 1; height: 80rpx; font-size: 27rpx; }
.btn-success { background: #16836b; color: #fff; }
.modal-mask { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 48rpx; background: rgba(15, 23, 42, .45); }
.modal { width: 100%; max-height: 82vh; padding: 32rpx; border-radius: 24rpx; background: #fff; display: flex; flex-direction: column; }
.modal-title { margin-bottom: 18rpx; color: #172033; font-size: 31rpx; font-weight: 800; text-align: center; }
.modal-scroll { max-height: 56vh; }
.modal-btn { height: 78rpx; margin-top: 16rpx; font-size: 27rpx; }
.rt-detail-title { margin-bottom: 14rpx; color: #172033; font-size: 29rpx; font-weight: 750; }
.rt-detail-line { margin-top: 9rpx; color: #586376; font-size: 24rpx; line-height: 1.55; }
.rt-detail-line.success { color: #16836b; }
.rt-detail-return { margin-top: 20rpx; padding: 20rpx; border-radius: 14rpx; background: #16836b; color: #fff; font-size: 26rpx; font-weight: 750; text-align: center; }
.rt-textarea { width: 100%; min-height: 150rpx; padding: 18rpx; box-sizing: border-box; border: 1rpx solid #dce3ec; border-radius: 14rpx; font-size: 25rpx; }
</style>
