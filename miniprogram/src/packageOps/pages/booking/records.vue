<template>
  <view class="page-wrap">
    <EmptyState v-if="!allowed" icon="🔒" text="需要「借用记录」管理权限才能查看" />
    <template v-else>
      <SectionHeading title="借用记录" note="筛选、查看与导出资源使用记录" tone="green" />
      <view class="card filter-card">
        <view class="seg">
          <view class="seg-item" :class="{ on: filter.mode === '' }" @click="setMode('')">全部</view>
          <view class="seg-item" :class="{ on: filter.mode === 'scheduled' }" @click="setMode('scheduled')">预约使用</view>
          <view class="seg-item" :class="{ on: filter.mode === 'temporary' }" @click="setMode('temporary')">临时借用</view>
        </view>
        <view class="filter-row">
          <picker :range="statusLabels" :value="statusIndex" @change="onStatus">
            <view class="pick">{{ statusLabels[statusIndex] }}</view>
          </picker>
          <input v-model="keyword" class="q-input" placeholder="编号/资源/姓名/学号/项目/用途" @confirm="onSearch" />
          <view class="mini-btn" @click="onSearch">搜索</view>
        </view>
        <view class="filter-row date-row">
          <picker mode="date" :value="filter.from" @change="onFrom">
            <view class="pick">{{ filter.from || '开始日期' }}</view>
          </picker>
          <text class="tilde">~</text>
          <picker mode="date" :value="filter.to" @change="onTo">
            <view class="pick">{{ filter.to || '结束日期' }}</view>
          </picker>
          <view class="mini-btn ghost" @click="resetDate">清除</view>
        </view>
        <view class="filter-row">
          <button class="btn btn-primary half" :disabled="exporting" @click="doExport">{{ exporting ? '导出中…' : '导出 Excel' }}</button>
          <button class="btn btn-ghost half" @click="load">刷新</button>
        </view>
      </view>

      <view v-if="stats" class="stat-grid">
        <view class="stat-cell"><text class="stat-num">{{ stats.total }}</text><text class="stat-lbl">累计记录</text></view>
        <view class="stat-cell"><text class="stat-num">{{ stats.active || 0 }}</text><text class="stat-lbl">使用中</text></view>
        <view class="stat-cell"><text class="stat-num">{{ stats.scheduled || 0 }}</text><text class="stat-lbl">预约使用</text></view>
        <view class="stat-cell"><text class="stat-num">{{ stats.temporary || 0 }}</text><text class="stat-lbl">临时借用</text></view>
        <view class="stat-cell"><text class="stat-num">{{ stats.people }}</text><text class="stat-lbl">涉及人数</text></view>
      </view>

      <EmptyState v-if="!loading && !records.length" icon="🗂️" text="当前筛选下没有资源使用记录" />
      <view v-for="b in records" :key="b.id" class="card rec-card">
        <view v-if="b.item_thumb || b.return_thumb" class="rec-photos">
          <image v-if="b.item_thumb" :src="b.item_thumb" class="rec-thumb" mode="aspectFill" @click="viewImage(b)" />
          <image v-if="b.return_thumb" :src="b.return_thumb" class="rec-thumb return-thumb" mode="aspectFill" @click="viewImage(b, 'return')" />
        </view>
        <view class="rec-main">
          <view class="rec-head">
            <text class="rec-name">{{ b.item_name }}</text>
            <view class="rec-tags">
              <text class="tag" :class="b.usage_type === 'temporary' ? 'tag-amber' : 'tag-blue'">
                {{ b.usage_type === 'temporary' ? '临时借用' : '预约使用' }}
              </text>
              <text class="tag" :class="statusCls(b.status)">{{ statusLabel(b.status) }}</text>
            </view>
          </view>
          <view class="rec-line">使用人：{{ b.booker_name }}<text v-if="b.booker_student_no">（{{ b.booker_student_no }}）</text></view>
          <view class="rec-line">项目：{{ b.project_name }}</view>
          <view class="rec-line">
            {{ b.usage_type === 'temporary' ? '借用于：' + b.start_time : '预约时段：' + b.start_time + ' ~ ' + b.end_time }}
          </view>
          <view v-if="b.usage_type !== 'temporary' && b.is_space" class="rec-line">人数：{{ b.headcount || 1 }} 人</view>
          <view v-else-if="b.usage_type !== 'temporary'" class="rec-line">数量：×{{ b.qty || 1 }}{{ b.unit ? ' ' + b.unit : '' }}</view>
          <view v-if="b.return_time" class="rec-line return-time">实际归还：{{ b.return_time }}</view>
          <view v-if="b.item_kind" class="rec-line">来源：拍照登记临时借用</view>
          <view v-if="b.purpose" class="rec-line remark">备注：{{ b.purpose }}</view>
          <view v-if="b.has_image && !b.item_thumb" class="rec-line photo-link" @click="viewImage(b)">查看现场照片</view>
          <view v-if="b.has_return_image && !b.return_thumb" class="rec-line photo-link" @click="viewImage(b, 'return')">查看归还照片</view>
        </view>
      </view>
    </template>
  </view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue';
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { qs } from '../../../utils/request.js';
import { toast } from '../../../utils/guard.js';
import { downloadAndOpen } from '../../utils/download.js';
import { canAdmin } from '../../utils/adminPerms.js';
import auth from '../../../utils/auth.js';
import EmptyState from '../../../components/EmptyState.vue';
import SectionHeading from '../../../components/SectionHeading.vue';

const allowed = computed(() => canAdmin('lab', auth.user));
const records = ref([]);
const stats = ref(null);
const loading = ref(false);
const exporting = ref(false);
const keyword = ref('');
const filter = reactive({ mode: '', status: '', from: '', to: '' });
const statusLabels = ['全部状态', '待审批', '使用中', '使用完成', '已驳回', '已取消'];
const statusKeys = ['', 'pending', 'confirmed', 'completed', 'rejected', 'canceled'];
const statusIndex = ref(0);

function statusLabel(s) {
  return { pending: '待审批', confirmed: '使用中', completed: '使用完成', rejected: '已驳回', canceled: '已取消' }[s] || s;
}
function statusCls(s) {
  return { pending: 'tag-amber', confirmed: 'tag-green', completed: 'tag-gray', rejected: 'tag-red', canceled: 'tag-gray' }[s] || 'tag-gray';
}
function buildParams() {
  const p = {};
  if (filter.mode) p.mode = filter.mode;
  if (filter.status) p.status = filter.status;
  if (filter.from) p.from = filter.from;
  if (filter.to) p.to = filter.to;
  const q = keyword.value.trim();
  if (q) p.q = q;
  return p;
}
async function load() {
  if (!allowed.value) return;
  loading.value = true;
  try {
    const r = await api.bookingBorrowRecords(buildParams());
    records.value = r.records || [];
    stats.value = r.stats || null;
  } finally {
    loading.value = false;
  }
}
function setMode(k) {
  filter.mode = k;
  load();
}
function onStatus(e) {
  statusIndex.value = Number(e.detail.value);
  filter.status = statusKeys[statusIndex.value];
  load();
}
function onFrom(e) { filter.from = e.detail.value; load(); }
function onTo(e) { filter.to = e.detail.value; load(); }
function resetDate() {
  filter.from = '';
  filter.to = '';
  load();
}
function onSearch() { load(); }
async function viewImage(b, type = 'borrow') {
  const isReturn = type === 'return';
  const thumb = isReturn ? b.return_thumb : b.item_thumb;
  const hasFull = isReturn ? b.has_return_image : b.has_image;
  if (thumb && !hasFull) {
    uni.previewImage({ urls: [thumb] });
    return;
  }
  uni.showLoading({ title: '加载原图…', mask: true });
  try {
    const r = await api.bookingOne(b.id);
    const url = r.booking && (isReturn ? r.booking.return_image : r.booking.item_image);
    uni.hideLoading();
    if (url) uni.previewImage({ urls: [url] });
    else if (thumb) uni.previewImage({ urls: [thumb] });
    else toast(isReturn ? '该记录没有归还照片' : '该记录没有现场照片');
  } catch (e) {
    uni.hideLoading();
  }
}
async function doExport() {
  exporting.value = true;
  try {
    const today = new Date().toISOString().slice(0, 10);
    await downloadAndOpen('/api/booking/borrow-records/export' + qs(buildParams()), '借用记录-' + today + '.xlsx');
  } catch (e) { /* 下载工具已 toast */ } finally {
    exporting.value = false;
  }
}
onShow(load);
onPullDownRefresh(async () => {
  try { await load(); } finally { uni.stopPullDownRefresh(); }
});
</script>

<style lang="scss" scoped>
.filter-card { padding: 24rpx; }
.seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6rpx; padding: 6rpx; margin-bottom: 16rpx; border-radius: 12rpx; background: #e8ecf2; }
.seg-item { text-align: center; background: transparent; color: #5f6a7b; border-radius: 9rpx; padding: 13rpx 0; font-size: 22rpx; }
.seg-item.on { background: #ffffff; color: #172033; font-weight: 750; box-shadow: 0 2rpx 8rpx rgba(23, 32, 51, 0.07); }
.filter-row { display: flex; gap: 12rpx; align-items: center; margin-bottom: 14rpx; }
.pick { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 12rpx; padding: 14rpx 20rpx; font-size: 25rpx; color: #334155; min-width: 180rpx; }
.q-input { flex: 1; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 12rpx; padding: 14rpx 20rpx; font-size: 25rpx; }
.mini-btn { font-size: 24rpx; color: #2563eb; background: #eff6ff; border-radius: 22rpx; padding: 12rpx 24rpx; white-space: nowrap; }
.mini-btn.ghost { background: #f1f5f9; color: #64748b; }
.tilde { color: #94a3b8; }
.half { flex: 1; height: 76rpx; font-size: 26rpx; }
.stat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12rpx; margin-bottom: 20rpx; }
.stat-cell { background: #fff; border: 1rpx solid #e2e8f0; border-radius: 16rpx; padding: 16rpx 0; display: flex; flex-direction: column; align-items: center; }
.stat-num { font-size: 34rpx; font-weight: 800; color: #2563eb; }
.stat-lbl { font-size: 21rpx; color: #94a3b8; margin-top: 4rpx; }
.rec-card { display: flex; gap: 18rpx; }
.rec-photos { width: 160rpx; display: flex; flex-direction: column; gap: 10rpx; flex-shrink: 0; }
.rec-thumb { width: 160rpx; height: 160rpx; border-radius: 12rpx; background: #f1f5f9; flex-shrink: 0; }
.rec-thumb.return-thumb { border: 2rpx solid #bbf7d0; }
.rec-main { flex: 1; min-width: 0; }
.rec-head { display: flex; justify-content: space-between; align-items: center; gap: 10rpx; }
.rec-name { font-size: 28rpx; font-weight: 700; color: #1e293b; flex: 1; }
.rec-tags { display: flex; gap: 8rpx; flex-shrink: 0; }
.rec-line { font-size: 23rpx; color: #64748b; margin-top: 6rpx; }
.rec-line.remark { color: #475569; }
.rec-line.return-time { color: #15803d; }
.photo-link { color: #2563eb; }
</style>
