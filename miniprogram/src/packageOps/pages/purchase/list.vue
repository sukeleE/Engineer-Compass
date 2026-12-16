<template>
  <view class="page-wrap">
    <view class="page-head">
      <view class="head-copy">
        <text class="eyebrow">物料采购</text>
        <text class="page-title">申请、审批与采购留档</text>
        <text class="page-desc">从物料清单到审批、发票和购买截图，按采购项目集中管理。</text>
      </view>
    </view>

    <view class="quick-actions">
      <button class="quick-action primary" @click="goCreate">
        <view class="quick-mark">申</view>
        <view class="quick-copy">
          <text class="quick-title">新建采购申请</text>
          <text class="quick-note">填写物料、数量与预算</text>
        </view>
        <text class="quick-arrow app-chevron right"></text>
      </button>
      <button class="quick-action" @click="openEvent">
        <view class="quick-mark neutral">档</view>
        <view class="quick-copy">
          <text class="quick-title">新建采购档案</text>
          <text class="quick-note">建立比赛或项目归集入口</text>
        </view>
        <text class="quick-arrow app-chevron right"></text>
      </button>
    </view>

    <view class="v3-segmented purchase-tabs">
      <button class="v3-segment" :class="{ active: showProjects }" @click="openProjects">采购项目</button>
      <button class="v3-segment" :class="{ active: !showProjects && scope === 'mine' }" @click="openRequests('mine')">我的申请</button>
      <button v-if="canApproveAny" class="v3-segment" :class="{ active: !showProjects && scope === 'approve' }" @click="openRequests('approve')">待我审批</button>
    </view>

    <view class="utility-row">
      <button class="mini-btn" @click="openStats">采购统计</button>
      <button class="mini-btn" @click="exportXlsx">{{ exporting ? '导出中…' : '导出明细' }}</button>
      <button class="mini-btn" @click="openEventList">档案管理</button>
    </view>

    <block v-if="showProjects">
      <SectionHeading title="采购项目" :note="`${events.length} 个可见档案`" tone="green" />
      <EmptyState v-if="!loading && !events.length" text="暂无采购项目" btnText="创建采购项目" @action="openEvent" />
      <view v-for="e in events" :key="e.id" class="card purchase-project" @click="openProject(e)">
        <view class="pp-head">
          <view class="pp-title-wrap">
            <view class="pp-mark">{{ e.kind === '项目' ? '项' : '赛' }}</view>
            <view class="pp-title-copy">
              <text class="pp-name ellipsis">{{ e.name }}</text>
              <text class="pp-kind">{{ e.kind }}档案</text>
            </view>
          </view>
          <StatusPill
            :label="e.status === 'open' ? '开放申请' : '已关闭'"
            :tone="e.status === 'open' ? 'green' : 'neutral'"
            dot
          />
        </view>
        <text class="pp-desc ellipsis-2">{{ e.description || '暂无项目说明' }}</text>
        <view class="pp-foot">
          <text v-if="e.myRole">我的身份：{{ e.myRole === 'teacher' ? '老师' : '负责人' }}</text>
          <StatusPill v-if="e.canApprove" label="可审批" tone="orange" />
          <view class="pp-go">
            <text>进入</text>
            <text class="app-chevron right sm"></text>
          </view>
        </view>
      </view>
    </block>
    <block v-else>
      <SectionHeading
        :title="scope === 'approve' ? '待我审批' : '我的采购申请'"
        :note="`${rows.length} 份申请`"
        action="档案管理"
        @action="openEventList"
      />
      <scroll-view scroll-x class="chips" :show-scrollbar="false">
        <view v-for="s in statuses" :key="s.key" class="chip" :class="{ on: status === s.key }" @click="changeStatus(s.key)">{{ s.label }}</view>
      </scroll-view>

      <EmptyState v-if="!loading && !rows.length" text="暂无采购申请" btnText="新建采购申请" @action="goCreate" />

      <view v-for="r in rows" :key="r.id" class="card req" @click="openDetail(r)">
        <view class="r-head">
          <view class="r-title-wrap">
            <text class="r-id">申请 #{{ r.id }}</text>
            <text class="r-title ellipsis">{{ r.event_name }}</text>
          </view>
          <StatusPill :label="statusLabel(r.status)" :tone="statusTone(r.status)" dot />
        </view>
        <view class="r-line">申请人：{{ r.applicant_name }} · {{ r.item_count }} 项物料</view>
        <view v-if="r.remark" class="r-line ellipsis">备注：{{ r.remark }}</view>
        <view v-if="r.status === 'rejected' && r.reject_reason" class="r-reject">驳回理由：{{ r.reject_reason }}</view>
        <view class="r-foot">
          <view class="r-amount-wrap">
            <text class="r-amount-label">申请金额</text>
            <text class="r-amount">¥{{ amountText(r.amount) }}</text>
          </view>
          <text class="r-time">{{ String(r.submit_time || r.update_time).slice(5, 16) }}</text>
        </view>
      </view>
    </block>

    <!-- 新建档案 -->
    <view v-if="eventOpen" class="modal-mask" @click="eventOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">新建采购档案</view>
        <input v-model="evForm.name" class="modal-input" maxlength="40" placeholder="比赛/项目名称（必填）" />
        <picker :range="kinds" :value="kindIndex" @change="onKind">
          <view class="modal-input picker-like">{{ kinds[kindIndex] }}</view>
        </picker>
        <textarea v-model="evForm.description" class="modal-textarea" maxlength="500" placeholder="档案说明（选填）" />
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="eventOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="submitEvent">创建</button>
        </view>
      </view>
    </view>

    <!-- 档案管理列表 -->
    <view v-if="eventListOpen" class="modal-mask" @click="eventListOpen = false">
      <view class="modal modal-lg" @click.stop>
        <view class="modal-title">采购档案（{{ events.length }}）</view>
        <scroll-view scroll-y class="modal-scroll">
          <EmptyState v-if="!events.length" text="还没有采购档案" />
          <view v-for="e in events" :key="e.id" class="ev-row">
            <view class="ev-main" @click="openEventEdit(e)">
              <text class="ev-name ellipsis">{{ e.name }}</text>
              <view class="ev-meta">
                <text class="mini-tag">{{ e.kind }}</text>
                <text class="mini-tag" :class="e.status === 'open' ? 'tag-green' : 'tag-gray'">{{ e.status === 'open' ? '开放中' : '已关闭' }}</text>
                <text v-if="e.myRole" class="mini-tag tag-blue">{{ e.myRole === 'leader' ? '负责人' : '老师' }}</text>
              </view>
            </view>
            <view v-if="e.canManage || e.canSettings" class="ev-ops">
              <text v-if="e.canManage" class="mini-btn" @click.stop="openApprovers(e)">审批人</text>
              <text v-if="e.canSettings" class="mini-btn" @click.stop="openEventEdit(e)">设置</text>
            </view>
          </view>
        </scroll-view>
        <button class="btn btn-primary modal-btn" @click="eventListOpen = false">关闭</button>
      </view>
    </view>

    <!-- 档案设置（改名/类型/说明/关闭重开/删除） -->
    <view v-if="eventEditOpen" class="modal-mask" @click="eventEditOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">档案设置</view>
        <input v-model="editForm.name" class="modal-input" maxlength="40" placeholder="比赛/项目名称" />
        <picker :range="kinds" :value="editKindIndex" @change="onEditKind">
          <view class="modal-input picker-like">{{ kinds[editKindIndex] }}</view>
        </picker>
        <textarea v-model="editForm.description" class="modal-textarea" maxlength="500" placeholder="档案说明（选填）" />
        <view class="switch-row">
          <text>开放申请</text>
          <switch :checked="editForm.status === 'open'" color="#2563eb" @change="onEditStatus" />
        </view>
        <view class="modal-actions">
          <button v-if="editEvent && editEvent.canSettings" class="btn btn-danger modal-btn" @click="removeEvent">删除档案</button>
          <button class="btn btn-ghost modal-btn" @click="eventEditOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="saveEvent">保存</button>
        </view>
      </view>
    </view>

    <!-- 审批人管理 -->
    <view v-if="approverOpen" class="modal-mask" @click="approverOpen = false">
      <view class="modal modal-lg" @click.stop>
        <view class="modal-title">审批人管理</view>
        <scroll-view scroll-y class="modal-scroll">
          <view v-for="a in approvers" :key="a.user_id" class="ap-row">
            <view class="ap-main">
              <text class="ap-name">{{ a.real_name || a.nickname || a.username }}</text>
              <text class="ap-sub">{{ a.role === 'teacher' ? '老师' : '负责人' }}<text v-if="a.is_creator"> · 建档者</text></text>
            </view>
            <text v-if="!a.is_creator" class="mini-btn danger" @click="removeApprover(a)">移除</text>
          </view>
          <EmptyState v-if="!approvers.length" text="暂无审批人" />
          <view class="ap-search">
            <input v-model="userQuery" class="modal-input" maxlength="20" placeholder="搜登录名/昵称/真名添加审批人" @confirm="searchUsers" />
            <button class="btn btn-ghost search-btn" @click="searchUsers">搜索</button>
          </view>
          <view v-for="u in userHits" :key="u.id" class="ap-row">
            <view class="ap-main">
              <text class="ap-name">{{ u.real_name || u.nickname || u.username }}</text>
              <text class="ap-sub">@{{ u.username }}</text>
            </view>
            <view class="ap-add">
              <text class="mini-btn" @click="addApprover(u, 'leader')">负责人</text>
              <text class="mini-btn" @click="addApprover(u, 'teacher')">老师</text>
            </view>
          </view>
        </scroll-view>
        <button class="btn btn-primary modal-btn" @click="approverOpen = false">完成</button>
      </view>
    </view>

    <!-- 统计 -->
    <view v-if="statsOpen" class="modal-mask" @click="statsOpen = false">
      <view class="modal modal-lg" @click.stop>
        <view class="modal-title">采购统计{{ statsMine ? '（我的）' : '（全档案）' }}</view>
        <scroll-view scroll-y class="modal-scroll" v-if="stats">
          <view class="st-grid">
            <view class="st-cell"><text class="st-num">{{ stats.total }}</text><text class="st-lbl">申请总数</text></view>
            <view class="st-cell"><text class="st-num red">¥{{ amountText(stats.total_amount) }}</text><text class="st-lbl">已通过金额</text></view>
          </view>
          <view class="st-section">按状态</view>
          <view v-for="(v, k) in stats.by_status" :key="k" class="st-line">
            <text>{{ statusLabel(k) }}</text>
            <text>{{ v.count }} 单 · ¥{{ amountText(v.amount) }}</text>
          </view>
          <view class="st-section">按档案（{{ stats.by_event.length }}）</view>
          <view v-for="g in stats.by_event" :key="g.event_id" class="st-line">
            <text class="ellipsis st-name">{{ g.name }}</text>
            <text>{{ g.count }} 单 · 已批 ¥{{ amountText(g.approved_amount) }}</text>
          </view>
          <view v-if="!statsMine && stats.by_user.length" class="st-section">按申请人</view>
          <view v-for="g in stats.by_user" :key="g.user_id" class="st-line">
            <text class="ellipsis st-name">{{ g.name }}</text>
            <text>{{ g.count }} 单 · ¥{{ amountText(g.approved_amount) }}</text>
          </view>
        </scroll-view>
        <view v-else class="loading-text">加载中…</view>
        <button class="btn btn-primary modal-btn" @click="statsOpen = false">关闭</button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { qs } from '../../../utils/request.js';
import { toast, confirm, ensureLogin } from '../../../utils/guard.js';
import { downloadAndOpen } from '../../utils/download.js';
import EmptyState from '../../../components/EmptyState.vue';
import SectionHeading from '../../../components/SectionHeading.vue';
import StatusPill from '../../../components/StatusPill.vue';

const statuses = [
  { key: '', label: '全部' },
  { key: 'pending', label: '待审批' },
  { key: 'approved', label: '已通过' },
  { key: 'invoiced', label: '已传发票' },
  { key: 'rejected', label: '已驳回' },
];
const kinds = ['比赛', '项目'];
const showProjects = ref(true);
const scope = ref('mine');
const status = ref('');
const rows = ref([]);
const events = ref([]);
const loading = ref(false);
const eventOpen = ref(false);
const evForm = reactive({ name: '', kind: '比赛', description: '' });
const kindIndex = ref(0);

const canApproveAny = computed(() => events.value.some((e) => e.canApprove));
function statusLabel(s) { return { pending: '待审批', approved: '已通过·待传票', invoiced: '已传发票', rejected: '已驳回' }[s] || s; }
function statusTone(s) { return { pending: 'orange', approved: 'blue', invoiced: 'green', rejected: 'red' }[s] || 'neutral'; }
function amountText(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
}

async function loadEvents() { events.value = (await api.purchaseEvents()).events || []; }
async function load() {
  loading.value = true;
  try {
    const p = { status: status.value };
    if (scope.value === 'mine') p.mine = 1;
    const r = await api.purchaseRequests(p);
    rows.value = r.requests || [];
  } finally {
    loading.value = false;
  }
}
function openProjects() { showProjects.value = true; loadEvents(); }
function openRequests(s) { showProjects.value = false; scope.value = s; load(); }
function openProject(e) { uni.navigateTo({ url: '/packageOps/pages/purchase/project?id=' + e.id }); }
function changeStatus(s) { status.value = s; load(); }
const exporting = ref(false);
async function exportXlsx() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const p = { status: status.value };
    if (scope.value === 'mine') p.mine = 1;
    const today = new Date().toISOString().slice(0, 10);
    await downloadAndOpen('/api/purchase/export.xlsx' + qs(p), '物料采购-' + today + '.xlsx');
  } catch (e) { /* 下载工具已 toast */ } finally {
    exporting.value = false;
  }
}
function goCreate() {
  if (!ensureLogin('登录后才能提交采购申请')) return;
  uni.navigateTo({ url: '/packageOps/pages/purchase/create' });
}
function openEvent() {
  if (!ensureLogin('登录后才能新建采购档案')) return;
  evForm.name = ''; evForm.kind = '比赛'; evForm.description = ''; kindIndex.value = 0;
  eventOpen.value = true;
}
function openDetail(r) { uni.navigateTo({ url: '/packageOps/pages/purchase/detail?id=' + r.id }); }
function onKind(e) { kindIndex.value = Number(e.detail.value); evForm.kind = kinds[kindIndex.value]; }
async function submitEvent() {
  if (!evForm.name.trim()) return toast('请填写名称');
  const r = await api.purchaseEventCreate({ name: evForm.name.trim(), kind: evForm.kind, description: evForm.description.trim() });
  eventOpen.value = false;
  toast('采购项目已创建', 'success');
  uni.navigateTo({ url: '/packageOps/pages/purchase/project?id=' + r.event.id });
}

// ============ 档案管理 ============
const eventListOpen = ref(false);
function openEventList() {
  if (!ensureLogin('登录后才能管理采购档案')) return;
  eventListOpen.value = true;
}

// 档案设置
const eventEditOpen = ref(false);
const editEvent = ref(null);
const editForm = reactive({ name: '', kind: '比赛', description: '', status: 'open' });
const editKindIndex = ref(0);
function openEventEdit(e) {
  if (!e.canSettings) { toast('仅建档者或管理员可修改档案设置'); return; }
  editEvent.value = e;
  editForm.name = e.name;
  editForm.kind = e.kind;
  editForm.description = e.description || '';
  editForm.status = e.status;
  editKindIndex.value = Math.max(0, kinds.indexOf(e.kind));
  eventListOpen.value = false;
  eventEditOpen.value = true;
}
function onEditKind(e) { editKindIndex.value = Number(e.detail.value); editForm.kind = kinds[editKindIndex.value]; }
function onEditStatus(ev) { editForm.status = ev.detail.value ? 'open' : 'closed'; }
async function saveEvent() {
  if (!editForm.name.trim()) return toast('请填写名称');
  await api.purchaseEventUpdate(editEvent.value.id, {
    name: editForm.name.trim(),
    kind: editForm.kind,
    description: editForm.description.trim(),
    status: editForm.status,
  });
  eventEditOpen.value = false;
  toast('已保存', 'success');
  loadEvents();
}
async function removeEvent() {
  const e = editEvent.value;
  if (!(await confirm('删除档案「' + e.name + '」？其下无申请时才可删除。'))) return;
  await api.purchaseEventDelete(e.id);
  eventEditOpen.value = false;
  toast('档案已删除', 'success');
  loadEvents();
}

// 审批人管理
const approverOpen = ref(false);
const approverEvent = ref(null);
const approvers = ref([]);
const userQuery = ref('');
const userHits = ref([]);
async function openApprovers(e) {
  approverEvent.value = e;
  approverOpen.value = true;
  userQuery.value = '';
  userHits.value = [];
  const r = await api.purchaseApprovers(e.id);
  approvers.value = r.approvers || [];
}
async function searchUsers() {
  const q = userQuery.value.trim();
  if (!q) return toast('请输入关键词');
  const eid = approverEvent.value.id;
  const r = await api.purchaseUserSearch(q, eid);
  userHits.value = r.users || [];
  if (!userHits.value.length) toast('未找到匹配用户');
}
async function addApprover(u, role) {
  const eid = approverEvent.value.id;
  await api.purchaseApproverAdd(eid, { user_id: u.id, role });
  toast('已添加', 'success');
  const r = await api.purchaseApprovers(eid);
  approvers.value = r.approvers || [];
  userHits.value = userHits.value.filter((x) => x.id !== u.id);
}
async function removeApprover(a) {
  if (!(await confirm('移除审批人「' + (a.real_name || a.nickname || a.username) + '」？'))) return;
  const eid = approverEvent.value.id;
  await api.purchaseApproverRemove(eid, a.user_id);
  const r = await api.purchaseApprovers(eid);
  approvers.value = r.approvers || [];
}

// 统计
const statsOpen = ref(false);
const stats = ref(null);
const statsMine = ref(false);
async function openStats() {
  if (!ensureLogin('登录后才能查看统计')) return;
  statsOpen.value = true;
  stats.value = null;
  // 无任何审批身份时走个人统计（后端 403 兜底）
  const mine = !canApproveAny.value;
  statsMine.value = mine;
  try {
    stats.value = await api.purchaseStats(mine ? { mine: 1 } : {});
  } catch (e) {
    stats.value = await api.purchaseStats({ mine: 1 });
    statsMine.value = true;
  }
}

onShow(() => {
  loadEvents();
  if (!showProjects.value) load();
});
</script>

<style lang="scss" scoped>
.toolbar { display: flex; align-items: center; gap: 16rpx; margin-bottom: 16rpx; }
.seg { flex: 1; display: flex; background: #fff; border-radius: 16rpx; padding: 8rpx; border: 1rpx solid #e2e8f0; }
.tool-btn { flex: none; height: 68rpx; line-height: 68rpx; padding: 0 24rpx; border-radius: 14rpx; background: #fff; border: 1rpx solid #e2e8f0; color: #334155; font-size: 25rpx; font-weight: 700; }
.tool-btn.primary { background: #2563eb; color: #fff; border-color: #2563eb; }
.seg-item { flex: 1; text-align: center; font-size: 26rpx; color: #64748b; padding: 14rpx 0; border-radius: 12rpx; }
.seg-item.on { background: #2563eb; color: #fff; font-weight: 700; }
.sub-bar { display: flex; align-items: center; gap: 12rpx; margin-bottom: 16rpx; }
.chips { flex: 1; white-space: nowrap; }
.chip { display: inline-block; background: #fff; border: 1rpx solid #e2e8f0; color: #475569; font-size: 24rpx; border-radius: 28rpx; padding: 10rpx 24rpx; margin-right: 12rpx; }
.chip.on { background: #eff6ff; border-color: #2563eb; color: #2563eb; font-weight: 700; }
.manage-entry { flex: none; font-size: 23rpx; color: #2563eb; background: #eff6ff; border-radius: 24rpx; padding: 10rpx 20rpx; }
.purchase-project { display: flex; flex-direction: column; gap: 12rpx; }
.pp-head { display: flex; justify-content: space-between; align-items: center; gap: 14rpx; }
.pp-name { flex: 1; color: #1e293b; font-size: 29rpx; font-weight: 800; }
.pp-desc { color: #64748b; font-size: 23rpx; line-height: 1.6; min-height: 36rpx; }
.pp-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 10rpx 18rpx; color: #94a3b8; font-size: 21rpx; }
.pp-foot .tag-blue { color: #2563eb; }
.pp-go { margin-left: auto; color: #2563eb; font-weight: 700; }
.req .r-head { display: flex; justify-content: space-between; align-items: center; gap: 14rpx; }
.r-title { font-size: 29rpx; font-weight: 700; color: #1e293b; flex: 1; }
.r-line { font-size: 24rpx; color: #64748b; margin-top: 8rpx; }
.r-reject { font-size: 23rpx; color: #b91c1c; background: #fef2f2; border-radius: 10rpx; padding: 10rpx 14rpx; margin-top: 10rpx; }
.r-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 14rpx; }
.r-amount { color: #dc2626; font-size: 32rpx; font-weight: 800; }
.r-time { font-size: 22rpx; color: #94a3b8; }
.fab { position: fixed; right: 36rpx; bottom: calc(60rpx + env(safe-area-inset-bottom)); width: 96rpx; height: 96rpx; border-radius: 50%; background: #2563eb; color: #fff; font-size: 56rpx; display: flex; align-items: center; justify-content: center; box-shadow: 0 8rpx 24rpx rgba(37,99,235,0.4); z-index: 40; }
.modal-mask { position: fixed; inset: 0; background: rgba(15,23,42,0.45); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 48rpx; }
.modal { width: 100%; background: #fff; border-radius: 24rpx; padding: 32rpx; }
.modal-lg { max-height: 82vh; display: flex; flex-direction: column; }
.modal-scroll { max-height: 56vh; }
.modal-title { font-size: 32rpx; font-weight: 800; text-align: center; margin-bottom: 20rpx; }
.modal-input { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 20rpx 22rpx; font-size: 27rpx; margin-bottom: 16rpx; }
.picker-like { color: #334155; }
.modal-textarea { width: 100%; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 20rpx 22rpx; font-size: 27rpx; min-height: 160rpx; margin-bottom: 16rpx; }
.modal-actions { display: flex; gap: 18rpx; }
.modal-btn { flex: 1; height: 80rpx; font-size: 28rpx; }
.switch-row { display: flex; justify-content: space-between; align-items: center; margin: 6rpx 0 14rpx; font-size: 27rpx; color: #334155; }
.mini-tag { display: inline-block; font-size: 20rpx; border-radius: 8rpx; padding: 2rpx 12rpx; background: #f1f5f9; color: #475569; margin-right: 8rpx; }
.mini-btn { background: #eff6ff; color: #2563eb; font-size: 23rpx; border-radius: 24rpx; padding: 8rpx 20rpx; margin-left: 10rpx; }
.mini-btn.danger { background: #fee2e2; color: #ef4444; }
.ev-row { display: flex; align-items: center; gap: 14rpx; padding: 20rpx 6rpx; border-bottom: 1rpx solid #f1f5f9; }
.ev-main { flex: 1; min-width: 0; }
.ev-name { font-size: 28rpx; font-weight: 700; color: #1e293b; display: block; }
.ev-meta { margin-top: 8rpx; }
.ev-ops { flex: none; display: flex; }
.ap-row { display: flex; align-items: center; gap: 14rpx; padding: 18rpx 6rpx; border-bottom: 1rpx solid #f1f5f9; }
.ap-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.ap-name { font-size: 27rpx; font-weight: 700; color: #1e293b; }
.ap-sub { font-size: 22rpx; color: #94a3b8; }
.ap-add { flex: none; display: flex; }
.ap-search { display: flex; gap: 12rpx; align-items: center; margin: 18rpx 0 8rpx; }
.ap-search .modal-input { flex: 1; margin-bottom: 0; }
.search-btn { flex: none; height: 72rpx; font-size: 25rpx; padding: 0 26rpx; }
.loading-text { text-align: center; color: #94a3b8; padding: 60rpx 0; font-size: 26rpx; }
.st-grid { display: flex; gap: 16rpx; margin-bottom: 12rpx; }
.st-cell { flex: 1; background: #f8fafc; border-radius: 16rpx; padding: 24rpx 0; display: flex; flex-direction: column; align-items: center; gap: 8rpx; }
.st-num { font-size: 34rpx; font-weight: 800; color: #1e293b; }
.st-num.red { color: #dc2626; }
.st-lbl { font-size: 22rpx; color: #64748b; }
.st-section { font-size: 25rpx; font-weight: 700; color: #334155; margin: 20rpx 4rpx 10rpx; }
.st-line { display: flex; justify-content: space-between; gap: 16rpx; font-size: 24rpx; color: #475569; padding: 12rpx 6rpx; border-bottom: 1rpx solid #f8fafc; }
.st-name { flex: 1; min-width: 0; }

/* v3 purchase workspace */
.page-head { padding: 10rpx 2rpx 18rpx; }
.eyebrow { display: block; color: #126b58; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 40rpx; font-weight: 800; line-height: 1.25; }
.page-desc { display: block; margin-top: 10rpx; color: #687386; font-size: 22rpx; line-height: 1.6; }
.quick-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; }
.quick-action {
  min-height: 112rpx;
  margin: 0;
  padding: 16rpx;
  display: flex;
  align-items: center;
  gap: 12rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 15rpx;
  background: #ffffff;
  text-align: left;
}
.quick-action::after { border: 0; }
.quick-action.primary { border-color: #cde5dd; background: #e8f4f0; }
.quick-mark {
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10rpx;
  background: #126b58;
  color: #ffffff;
  font-size: 19rpx;
  font-weight: 800;
}
.quick-mark.neutral { background: #eef1f5; color: #586376; }
.quick-copy { min-width: 0; flex: 1; }
.quick-title { display: block; color: #172033; font-size: 22rpx; font-weight: 750; }
.quick-note { display: block; margin-top: 4rpx; color: #687386; font-size: 17rpx; line-height: 1.4; }
.quick-arrow { color: #8a94a3; font-size: 28rpx; }
.purchase-tabs { margin: 14rpx 0 10rpx; }
.purchase-tabs .v3-segment { min-height: 60rpx; padding: 0 8rpx; font-size: 21rpx; }
.utility-row { display: flex; flex-wrap: wrap; gap: 8rpx; margin-bottom: 12rpx; }
.utility-row .mini-btn { margin: 0; }
.chips { width: 100%; margin-bottom: 12rpx; }
.chip {
  padding: 8rpx 19rpx;
  margin-right: 9rpx;
  border-color: #dfe4eb;
  border-radius: 999rpx;
  background: #ffffff;
  color: #586376;
  font-size: 21rpx;
}
.chip.on { border-color: #91ade8; background: #eaf0ff; color: #1f4eaa; }
.purchase-project { gap: 10rpx; padding: 20rpx; }
.pp-head { align-items: flex-start; }
.pp-title-wrap { min-width: 0; flex: 1; display: flex; align-items: flex-start; gap: 11rpx; }
.pp-mark {
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10rpx;
  background: #e8f4f0;
  color: #126b58;
  font-size: 19rpx;
  font-weight: 800;
}
.pp-title-copy { min-width: 0; flex: 1; }
.pp-name { display: block; color: #172033; font-size: 26rpx; }
.pp-kind { display: block; margin-top: 3rpx; color: #8a94a3; font-size: 18rpx; }
.pp-desc { min-height: 0; color: #687386; font-size: 21rpx; }
.pp-foot { margin-top: 2rpx; padding-top: 11rpx; border-top: 1rpx solid #edf0f4; color: #8a94a3; font-size: 19rpx; }
.pp-go { display: inline-flex; align-items: center; gap: 5rpx; color: #244f9e; font-size: 20rpx; }
.req .r-head { align-items: flex-start; }
.r-title-wrap { min-width: 0; flex: 1; }
.r-id { display: block; color: #8a94a3; font-size: 17rpx; }
.r-title { display: block; margin-top: 3rpx; color: #172033; font-size: 26rpx; }
.r-line { margin-top: 7rpx; color: #687386; font-size: 21rpx; }
.r-reject { margin-top: 9rpx; border-radius: 8rpx; background: #fdecea; color: #a33a35; font-size: 20rpx; }
.r-foot { margin-top: 12rpx; padding-top: 11rpx; border-top: 1rpx solid #edf0f4; }
.r-amount-wrap { display: flex; flex-direction: column; gap: 2rpx; }
.r-amount-label { color: #8a94a3; font-size: 17rpx; }
.r-amount { color: #172033; font-size: 30rpx; }
.r-time { color: #8a94a3; font-size: 19rpx; }
.mini-btn { margin: 0; }
.modal { border: 1rpx solid #e2e7ee; border-radius: 18rpx; }
.modal-title { text-align: left; font-size: 28rpx; }
.modal-input, .modal-textarea { border-color: #e2e7ee; border-radius: 10rpx; background: #f6f8fb; font-size: 24rpx; }
.mini-tag { border-radius: 6rpx; font-size: 17rpx; }
.st-cell { border: 1rpx solid #e2e7ee; border-radius: 12rpx; background: #ffffff; }
.st-num { color: #172033; font-size: 29rpx; }
.st-num.red { color: #a33a35; }
</style>
