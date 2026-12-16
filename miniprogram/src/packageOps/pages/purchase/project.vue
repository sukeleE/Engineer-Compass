<template>
  <view class="page-wrap" v-if="event">
    <view class="card head">
      <view class="h-top">
        <view class="h-title-wrap">
          <view class="h-mark">{{ event.kind === '项目' ? '项' : '赛' }}</view>
          <view class="h-title-copy">
            <text class="h-title">{{ event.name }}</text>
            <text class="h-kind">{{ event.kind }}采购档案</text>
          </view>
        </view>
        <StatusPill
          :label="event.status === 'open' ? '开放申请' : '已关闭'"
          :tone="event.status === 'open' ? 'green' : 'neutral'"
          dot
        />
      </view>
      <text v-if="event.description" class="h-desc">{{ event.description }}</text>
      <view class="h-meta-grid">
        <view class="h-meta-item"><text class="h-meta-value">{{ requests.length }}</text><text>采购申请</text></view>
        <view class="h-meta-item"><text class="h-meta-value">{{ pendingCount }}</text><text>待审批</text></view>
        <view v-if="event.myRole" class="h-meta-item"><text class="h-meta-value">{{ event.myRole === 'teacher' ? '老师' : '负责人' }}</text><text>我的身份</text></view>
      </view>
      <button class="btn btn-primary add-btn" :disabled="event.status !== 'open'" @click="createRequest">新建采购申请</button>
    </view>

    <view class="seg page-tabs">
      <view class="seg-item" :class="{ on: tab === 'requests' }" @click="tab = 'requests'">采购申请</view>
      <view v-if="event.canApprove" class="seg-item" :class="{ on: tab === 'approve' }" @click="tab = 'approve'">审批 {{ pendingCount ? '(' + pendingCount + ')' : '' }}</view>
      <view v-if="canStats" class="seg-item" :class="{ on: tab === 'stats' }" @click="setTab('stats')">统计</view>
      <view v-if="event.canManage || event.canSettings" class="seg-item" :class="{ on: tab === 'settings' }" @click="setTab('settings')">设置</view>
    </view>

    <block v-if="tab === 'requests'">
      <scroll-view scroll-x class="chips" :show-scrollbar="false">
        <text v-for="s in statuses" :key="s.key" class="chip" :class="{ on: statusFilter === s.key }" @click="statusFilter = s.key">{{ s.label }}</text>
      </scroll-view>
      <EmptyState v-if="!filteredRequests.length" text="暂无采购申请" />
      <view v-for="r in filteredRequests" :key="r.id" class="card request" @click="openDetail(r)">
        <view class="r-head">
          <view class="r-title-wrap">
            <text class="r-name">{{ r.applicant_name }}</text>
            <text class="r-id">申请 #{{ r.id }}</text>
          </view>
          <StatusPill :label="statusLabel(r.status)" :tone="statusTone(r.status)" dot />
        </view>
        <view class="r-line">{{ r.item_count }} 项物料 · {{ String(r.submit_time || r.create_time).slice(0, 16) }}</view>
        <view v-if="r.remark" class="r-line ellipsis">备注：{{ r.remark }}</view>
        <view class="r-foot">
          <text class="r-amount-label">申请金额</text>
          <text class="r-amount">¥{{ amountText(r.amount) }}</text>
        </view>
      </view>
    </block>

    <block v-else-if="tab === 'approve'">
      <EmptyState v-if="!pendingRequests.length" text="没有待审批申请" />
      <view v-for="r in pendingRequests" :key="r.id" class="card request" @click="openDetail(r)">
        <view class="r-head">
          <view class="r-title-wrap">
            <text class="r-name">{{ r.applicant_name }}</text>
            <text class="r-id">申请 #{{ r.id }}</text>
          </view>
          <StatusPill label="待审批" tone="orange" dot />
        </view>
        <view class="r-line">{{ r.item_count }} 项物料 · 提交于 {{ String(r.submit_time).slice(0, 16) }}</view>
        <view class="r-foot">
          <text class="r-amount-label">申请金额</text>
          <text class="r-amount">¥{{ amountText(r.amount) }}</text>
        </view>
      </view>
    </block>

    <block v-else-if="tab === 'stats'">
      <view class="stats-grid">
        <view class="stat"><text class="stat-num">{{ stats ? stats.total : 0 }}</text><text class="stat-label">申请总数</text></view>
        <view class="stat"><text class="stat-num">¥{{ amountText(stats ? stats.total_amount : 0) }}</text><text class="stat-label">已通过金额</text></view>
        <view class="stat"><text class="stat-num">{{ stats && stats.by_status.pending ? stats.by_status.pending.count : 0 }}</text><text class="stat-label">待审批</text></view>
        <view class="stat"><text class="stat-num">{{ stats && stats.by_status.approved ? stats.by_status.approved.count : 0 }}</text><text class="stat-label">待传发票</text></view>
      </view>
      <view class="card">
        <SectionHeading title="按申请人" note="已审批金额与申请数量" />
        <view v-for="u in stats ? stats.by_user : []" :key="u.user_id" class="stat-row">
          <text class="ellipsis">{{ u.name }}</text><text>{{ u.count }} 单 · ¥{{ amountText(u.approved_amount) }}</text>
        </view>
        <EmptyState v-if="!stats || !stats.by_user.length" text="暂无统计数据" />
      </view>
    </block>

    <block v-else-if="tab === 'settings'">
      <view v-if="event.canSettings" class="card">
        <SectionHeading title="项目设置" note="档案信息与开放状态" />
        <view class="f-label">名称</view>
        <input v-model="settings.name" class="modal-input" maxlength="40" />
        <view class="f-label">类型</view>
        <view class="seg">
          <view class="seg-item" :class="{ on: settings.kind === '比赛' }" @click="settings.kind = '比赛'">比赛</view>
          <view class="seg-item" :class="{ on: settings.kind === '项目' }" @click="settings.kind = '项目'">项目</view>
        </view>
        <view class="f-label">说明</view>
        <textarea v-model="settings.description" class="modal-textarea" maxlength="500" />
        <view class="switch-row"><text>开放申请</text><switch :checked="settings.open" color="#2563eb" @change="onOpenChange" /></view>
        <button class="btn btn-primary btn-block" @click="saveSettings">保存项目设置</button>
      </view>

      <view v-if="event.canManage" class="card">
        <SectionHeading title="审批人" note="负责人与老师均可参与审批" />
        <view class="approver-list">
          <view v-for="a in approvers" :key="a.user_id" class="approver-row">
            <view class="approver-main">
              <text class="approver-name">{{ a.real_name || a.nickname || a.username }}</text>
              <text class="approver-role">{{ a.role === 'teacher' ? '老师' : '负责人' }}{{ a.is_creator ? ' · 建档者' : '' }}</text>
            </view>
            <text v-if="!a.is_creator" class="mini-btn danger" @click="removeApprover(a)">移除</text>
          </view>
        </view>
        <view class="approver-add">
          <input v-model="userQuery" class="modal-input" placeholder="搜索用户添加审批人" @confirm="searchUsers" />
          <view class="seg">
            <view class="seg-item" :class="{ on: approverRole === 'leader' }" @click="approverRole = 'leader'">负责人</view>
            <view class="seg-item" :class="{ on: approverRole === 'teacher' }" @click="approverRole = 'teacher'">老师</view>
          </view>
          <view v-for="u in userHits" :key="u.id" class="approver-row">
            <view class="approver-main"><text class="approver-name">{{ u.real_name || u.nickname || u.username }}</text><text class="approver-role">@{{ u.username }}</text></view>
            <text class="mini-btn" @click="addApprover(u)">添加</text>
          </view>
        </view>
      </view>
    </block>
  </view>
  <EmptyState v-else :text="loadError || '加载中…'" :btn-text="loadError ? '重新加载' : ''" @action="load" />
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { confirm, toast } from '../../../utils/guard.js';
import EmptyState from '../../../components/EmptyState.vue';
import SectionHeading from '../../../components/SectionHeading.vue';
import StatusPill from '../../../components/StatusPill.vue';

const id = ref(0);
const event = ref(null);
const requests = ref([]);
const stats = ref(null);
const approvers = ref([]);
const tab = ref('requests');
const statusFilter = ref('');
const loadError = ref('');
const userQuery = ref('');
const userHits = ref([]);
const approverRole = ref('leader');
const settings = reactive({ name: '', kind: '比赛', description: '', open: true });
const statuses = [
  { key: '', label: '全部' }, { key: 'pending', label: '待审批' },
  { key: 'approved', label: '待传发票' }, { key: 'invoiced', label: '已传发票' },
  { key: 'rejected', label: '已驳回' },
];
function statusLabel(s) { return { pending: '待审批', approved: '待传发票', invoiced: '已传发票', rejected: '已驳回' }[s] || s; }
function statusTone(s) { return { pending: 'orange', approved: 'blue', invoiced: 'green', rejected: 'red' }[s] || 'neutral'; }
function amountText(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
}

const canStats = computed(() => !!(event.value && (event.value.canApprove || event.value.canManage || event.value.canSettings)));
const pendingCount = computed(() => requests.value.filter((x) => x.status === 'pending').length);
const filteredRequests = computed(() => requests.value.filter((x) => !statusFilter.value || x.status === statusFilter.value));
const pendingRequests = computed(() => requests.value.filter((x) => x.status === 'pending'));

async function load() {
  loadError.value = '';
  try {
    const all = (await api.purchaseEvents()).events || [];
    event.value = all.find((x) => x.id === id.value) || null;
    if (!event.value) throw new Error('采购项目不存在或无权查看');
    settings.name = event.value.name;
    settings.kind = event.value.kind;
    settings.description = event.value.description || '';
    settings.open = event.value.status === 'open';
    requests.value = (await api.purchaseRequests({ event_id: id.value, limit: 500 })).requests || [];
    if (event.value.canManage) {
      const data = await api.purchaseApprovers(id.value);
      approvers.value = data.approvers || [];
    }
    if (canStats.value) stats.value = await api.purchaseStats({ event_id: id.value });
  } catch (error) {
    loadError.value = error.message || '加载失败';
  }
}
async function setTab(value) {
  tab.value = value;
  if (value === 'stats') stats.value = await api.purchaseStats({ event_id: id.value });
}
function createRequest() {
  uni.navigateTo({ url: '/packageOps/pages/purchase/create?event_id=' + id.value });
}
function openDetail(r) {
  uni.navigateTo({ url: '/packageOps/pages/purchase/detail?id=' + r.id });
}
async function saveSettings() {
  if (!settings.name.trim()) return toast('项目名称不能为空');
  await api.purchaseEventUpdate(id.value, {
    name: settings.name.trim(), kind: settings.kind,
    description: settings.description.trim(), status: settings.open ? 'open' : 'closed',
  });
  toast('项目设置已保存', 'success');
  load();
}
function onOpenChange(value) { settings.open = !!value.detail.value; }
async function searchUsers() {
  if (!userQuery.value.trim()) return;
  userHits.value = (await api.purchaseUserSearch(userQuery.value.trim(), id.value)).users || [];
}
async function addApprover(user) {
  await api.purchaseApproverAdd(id.value, { user_id: user.id, role: approverRole.value });
  userHits.value = userHits.value.filter((x) => x.id !== user.id);
  userQuery.value = '';
  const data = await api.purchaseApprovers(id.value);
  approvers.value = data.approvers || [];
  toast('审批人已添加', 'success');
}
async function removeApprover(user) {
  if (!(await confirm('移除审批人「' + (user.real_name || user.nickname || user.username) + '」？'))) return;
  await api.purchaseApproverRemove(id.value, user.user_id);
  const data = await api.purchaseApprovers(id.value);
  approvers.value = data.approvers || [];
}
onLoad((options) => { id.value = Number(options.id); });
onShow(() => { if (id.value) load(); });
</script>

<style lang="scss" scoped>
.head .h-top { display: flex; justify-content: space-between; align-items: center; gap: 14rpx; }
.h-title { color: #1e293b; font-size: 32rpx; font-weight: 800; flex: 1; }
.h-desc { display: block; color: #64748b; font-size: 24rpx; line-height: 1.6; margin-top: 12rpx; }
.h-meta { display: flex; flex-wrap: wrap; gap: 10rpx 20rpx; color: #94a3b8; font-size: 22rpx; margin-top: 12rpx; }
.add-btn { width: 100%; height: 80rpx; margin-top: 18rpx; font-size: 27rpx; }
.page-tabs { margin-bottom: 18rpx; }
.chips { white-space: nowrap; margin-bottom: 16rpx; }
.chip { display: inline-block; padding: 10rpx 22rpx; margin-right: 12rpx; border-radius: 28rpx; background: #fff; border: 1rpx solid #e2e8f0; color: #64748b; font-size: 24rpx; }
.chip.on { background: #eff6ff; border-color: #2563eb; color: #2563eb; font-weight: 700; }
.request .r-head { display: flex; justify-content: space-between; align-items: center; gap: 12rpx; }
.r-name { color: #1e293b; font-size: 28rpx; font-weight: 700; flex: 1; }
.r-line { color: #64748b; font-size: 23rpx; margin-top: 8rpx; }
.r-amount { display: block; text-align: right; color: #dc2626; font-size: 30rpx; font-weight: 800; margin-top: 10rpx; }
.stats-grid { display: grid; grid-template-columns: repeat(2,1fr); gap: 14rpx; margin-bottom: 18rpx; }
.stat { background: #fff; border: 1rpx solid #e2e8f0; border-radius: 16rpx; padding: 22rpx; display: flex; flex-direction: column; gap: 6rpx; }
.stat-num { color: #1e293b; font-size: 34rpx; font-weight: 800; }
.stat-label { color: #64748b; font-size: 22rpx; }
.inner { margin-left: 0; }
.stat-row { display: flex; justify-content: space-between; gap: 14rpx; border-bottom: 1rpx solid #f1f5f9; padding: 16rpx 0; color: #475569; font-size: 24rpx; }
.f-label { color: #64748b; font-size: 24rpx; margin: 18rpx 4rpx 10rpx; }
.modal-input, .modal-textarea { width: 100%; box-sizing: border-box; border: 1rpx solid #e2e8f0; border-radius: 12rpx; background: #f8fafc; padding: 18rpx 20rpx; font-size: 26rpx; }
.modal-textarea { min-height: 150rpx; }
.switch-row { display: flex; justify-content: space-between; align-items: center; margin: 20rpx 0; color: #334155; font-size: 26rpx; }
.btn-block { width: 100%; height: 80rpx; margin-top: 18rpx; font-size: 27rpx; }
.approver-list { margin-top: 14rpx; }
.approver-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; padding: 16rpx 0; border-bottom: 1rpx solid #f1f5f9; }
.approver-main { display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.approver-name { color: #1e293b; font-size: 25rpx; }
.approver-role { color: #94a3b8; font-size: 21rpx; }
.approver-add { margin-top: 18rpx; display: flex; flex-direction: column; gap: 14rpx; }

/* v3 purchase project workspace */
.head { padding: 20rpx; }
.head .h-top { align-items: flex-start; }
.h-title-wrap { min-width: 0; flex: 1; display: flex; align-items: flex-start; gap: 11rpx; }
.h-mark {
  width: 48rpx;
  height: 48rpx;
  flex: 0 0 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11rpx;
  background: #e8f4f0;
  color: #126b58;
  font-size: 20rpx;
  font-weight: 800;
}
.h-title-copy { min-width: 0; flex: 1; }
.h-title { display: block; color: #172033; font-size: 30rpx; }
.h-kind { display: block; margin-top: 4rpx; color: #8a94a3; font-size: 18rpx; }
.h-desc { margin-top: 10rpx; color: #687386; font-size: 21rpx; }
.h-meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8rpx; margin-top: 16rpx; }
.h-meta-item {
  min-width: 0;
  padding: 11rpx 12rpx;
  display: flex;
  flex-direction: column;
  gap: 2rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 10rpx;
  background: #f6f8fb;
  color: #8a94a3;
  font-size: 17rpx;
}
.h-meta-value { color: #172033; font-size: 23rpx; font-weight: 750; }
.add-btn { height: 72rpx; min-height: 72rpx; margin-top: 14rpx; }
.page-tabs { display: flex; gap: 5rpx; margin: 14rpx 0 12rpx; padding: 5rpx; border: 0; border-radius: 12rpx; background: #e8ecf2; }
.page-tabs .seg-item { min-width: 0; min-height: 58rpx; flex: 1 1 0; display: flex; align-items: center; justify-content: center; padding: 0 6rpx; border-radius: 9rpx; color: #5f6a7b; font-size: 19rpx; text-align: center; }
.page-tabs .seg-item.on { background: #ffffff; color: #172033; font-weight: 700; box-shadow: 0 2rpx 8rpx rgba(23, 32, 51, 0.08); }
.chips { margin-bottom: 12rpx; }
.chip { padding: 8rpx 18rpx; margin-right: 9rpx; border-color: #dfe4eb; border-radius: 999rpx; background: #ffffff; color: #586376; font-size: 21rpx; }
.chip.on { border-color: #91ade8; background: #eaf0ff; color: #1f4eaa; }
.request { padding: 19rpx; }
.request .r-head { align-items: flex-start; }
.r-title-wrap { min-width: 0; flex: 1; }
.r-name { display: block; color: #172033; font-size: 25rpx; }
.r-id { display: block; margin-top: 3rpx; color: #8a94a3; font-size: 17rpx; }
.r-line { color: #687386; font-size: 20rpx; }
.r-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 14rpx; margin-top: 11rpx; padding-top: 10rpx; border-top: 1rpx solid #edf0f4; }
.r-amount-label { color: #8a94a3; font-size: 17rpx; }
.r-amount { color: #172033; font-size: 29rpx; }
.stats-grid { gap: 10rpx; margin-bottom: 12rpx; }
.stat { padding: 15rpx; border-color: #e2e7ee; border-radius: 12rpx; }
.stat-num { color: #172033; font-size: 27rpx; }
.stat-label { color: #687386; font-size: 19rpx; }
.stat-row { border-color: #edf0f4; font-size: 21rpx; }
.f-label { margin: 15rpx 2rpx 8rpx; color: #4f5a6c; font-size: 21rpx; font-weight: 650; }
.modal-input, .modal-textarea { border-color: #e2e7ee; border-radius: 10rpx; background: #f6f8fb; font-size: 23rpx; }
.switch-row { margin: 16rpx 0; color: #303a4b; font-size: 23rpx; }
.btn-block { height: 72rpx; min-height: 72rpx; margin-top: 16rpx; }
.approver-name { color: #172033; font-size: 23rpx; }
.approver-role { color: #8a94a3; font-size: 19rpx; }
</style>
