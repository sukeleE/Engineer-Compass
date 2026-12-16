<template>
  <AuthView v-if="!auth.token" />
  <div v-else-if="notFound" class="pv-wrap">
    <el-result icon="warning" title="采购项目不存在或无权查看">
      <template #extra><el-button type="primary" @click="$router.push('/purchase')">返回物料采购</el-button></template>
    </el-result>
  </div>
  <div v-else class="pv-wrap ppv-wrap" v-loading="loading">
    <WebPageHeader
      :icon="ShoppingCart"
      eyebrow="PURCHASE PROJECT"
      :title="event?.name || '采购项目'"
      :description="event?.description || '项目采购申请、审批与发票管理'"
      tone="amber"
      back-to="/purchase"
      back-label="返回物料采购"
    >
      <template #actions>
        <el-tag v-if="event" :type="event.status === 'open' ? 'success' : 'info'">
          {{ event.status === 'open' ? '开放申请' : '已关闭' }}
        </el-tag>
        <el-button type="primary" :disabled="event?.status !== 'open'" @click="createOpen = true">
          <Plus :size="15" />新建采购申请
        </el-button>
      </template>
      <template #stats>
        <span class="ppv-head-meta">{{ event?.kind || '' }}</span>
        <span v-if="event?.myRole" class="ppv-head-meta">我的身份：{{ event.myRole === 'teacher' ? '老师' : '负责人' }}</span>
        <span class="ppv-head-meta">{{ requests.length }} 份申请</span>
      </template>
    </WebPageHeader>

    <div class="exp-tabbar">
      <button class="tabchip" :class="{ on: tab === 'requests' }" @click="tab = 'requests'">采购申请</button>
      <button v-if="event?.canApprove" class="tabchip" :class="{ on: tab === 'approve' }" @click="switchTab('approve')">
        审批与状态<i v-if="pendingCount" class="tab-badge">{{ pendingCount }}</i>
      </button>
      <button v-if="canStats" class="tabchip" :class="{ on: tab === 'stats' }" @click="switchTab('stats')">金额统计</button>
      <button v-if="event?.canManage || event?.canSettings" class="tabchip" :class="{ on: tab === 'settings' }"
        @click="switchTab('settings')">项目设置</button>
    </div>

    <div v-show="tab === 'requests'" class="card">
      <div class="filter-bar">
        <el-select v-model="statusFilter" placeholder="全部状态" clearable style="width: 140px">
          <el-option v-for="(v, k) in STATUS_ZH" :key="k" :value="k" :label="v" />
        </el-select>
        <span class="spacer"></span>
        <span class="sum-hint">{{ filteredRequests.length }} 份 · 合计 <b>¥{{ requestTotal.toFixed(2) }}</b></span>
        <el-button @click="loadAll">刷新</el-button>
      </div>
      <table v-if="filteredRequests.length" class="rq-table">
        <thead>
          <tr><th>#</th><th>申请人</th><th>物料</th><th class="r">金额</th><th>状态</th><th>提交时间</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="r in filteredRequests" :key="r.id" class="row-click" @click="openDetail(r.id)">
            <td>{{ r.id }}</td>
            <td>{{ r.applicant_name }}</td>
            <td>{{ r.item_count }} 项</td>
            <td class="r money">¥{{ r.amount.toFixed(2) }}</td>
            <td><el-tag :type="statusType(r.status)" size="small">{{ STATUS_ZH[r.status] }}</el-tag></td>
            <td class="dim">{{ fmtTime(r.submit_time) }}</td>
            <td><el-button link type="primary" size="small">查看</el-button></td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-wrap"><el-empty description="暂无采购申请" :image-size="80" /></div>

      <div class="rq-cards">
        <div v-for="r in filteredRequests" :key="r.id" class="rq-card" @click="openDetail(r.id)">
          <div class="rc-top"><b>#{{ r.id }} {{ r.applicant_name }}</b>
            <el-tag :type="statusType(r.status)" size="small">{{ STATUS_ZH[r.status] }}</el-tag>
          </div>
          <div class="rc-mid">{{ r.item_count }} 项物料<span v-if="r.remark"> · {{ r.remark }}</span></div>
          <div class="rc-bot"><span class="money">¥{{ r.amount.toFixed(2) }}</span><span class="dim">{{ fmtTime(r.submit_time) }}</span></div>
        </div>
      </div>
    </div>

    <div v-if="event?.canApprove" v-show="tab === 'approve'" class="card">
      <div class="filter-bar">
        <el-select v-model="approveFilter" style="width: 140px">
          <el-option label="待审批" value="pending" />
          <el-option label="使用中/已通过" value="approved" />
          <el-option label="已传发票" value="invoiced" />
          <el-option label="已驳回" value="rejected" />
        </el-select>
        <span class="spacer"></span>
        <el-button @click="loadAll">刷新</el-button>
      </div>
      <table v-if="approveList.length" class="rq-table">
        <thead><tr><th>#</th><th>申请人</th><th>物料</th><th class="r">金额</th><th>状态</th><th>提交时间</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in approveList" :key="r.id" class="row-click" @click="openDetail(r.id)">
            <td>{{ r.id }}</td><td>{{ r.applicant_name }}</td><td>{{ r.item_count }} 项</td>
            <td class="r money">¥{{ r.amount.toFixed(2) }}</td>
            <td><el-tag :type="statusType(r.status)" size="small">{{ STATUS_ZH[r.status] }}</el-tag></td>
            <td class="dim">{{ fmtTime(r.submit_time) }}</td>
            <td><el-button link type="primary" size="small">查看/审批</el-button></td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-wrap"><el-empty description="当前状态下没有申请" :image-size="80" /></div>
      <div class="rq-cards">
        <div v-for="r in approveList" :key="r.id" class="rq-card" @click="openDetail(r.id)">
          <div class="rc-top"><b>#{{ r.id }} {{ r.applicant_name }}</b>
            <el-tag :type="statusType(r.status)" size="small">{{ STATUS_ZH[r.status] }}</el-tag>
          </div>
          <div class="rc-mid">{{ r.item_count }} 项物料</div>
          <div class="rc-bot"><span class="money">¥{{ r.amount.toFixed(2) }}</span><span class="dim">{{ fmtTime(r.submit_time) }}</span></div>
        </div>
      </div>
    </div>

    <div v-if="canStats" v-show="tab === 'stats'">
      <div class="stat-cards compact">
        <div class="stat-card"><span class="sc-label">申请总数</span><b class="sc-num">{{ stats?.total ?? 0 }}</b></div>
        <div class="stat-card ok"><span class="sc-label">已通过金额</span><b class="sc-num">¥{{ Number(stats?.total_amount || 0).toFixed(2) }}</b></div>
        <div class="stat-card warn"><span class="sc-label">待审批</span><b class="sc-num">{{ stats?.by_status?.pending?.count ?? 0 }}</b></div>
        <div class="stat-card danger"><span class="sc-label">待传发票</span><b class="sc-num">{{ stats?.by_status?.approved?.count ?? 0 }}</b></div>
      </div>
      <div class="card">
        <h3>按申请人</h3>
        <table v-if="stats?.by_user?.length" class="rq-table st-table">
          <thead><tr><th>申请人</th><th class="r">申请数</th><th class="r">已通过金额</th><th class="r">待传发票</th></tr></thead>
          <tbody>
            <tr v-for="u in stats.by_user" :key="u.user_id"><td>{{ u.name }}</td><td class="r">{{ u.count }}</td>
              <td class="r money">¥{{ u.approved_amount.toFixed(2) }}</td><td class="r">{{ u.invoice_pending || '—' }}</td></tr>
          </tbody>
        </table>
        <el-empty v-else :image-size="70" description="暂无统计数据" />
      </div>
    </div>

    <div v-if="event?.canManage || event?.canSettings" v-show="tab === 'settings'" class="settings-grid">
      <div v-if="event?.canSettings" class="card">
        <h3>项目设置</h3>
        <el-form label-position="top" class="setting-form">
          <el-form-item label="名称"><el-input v-model="settings.name" maxlength="40" show-word-limit /></el-form-item>
          <el-form-item label="类型">
            <el-radio-group v-model="settings.kind"><el-radio value="比赛">比赛</el-radio><el-radio value="项目">项目</el-radio></el-radio-group>
          </el-form-item>
          <el-form-item label="说明"><el-input v-model="settings.description" type="textarea" :rows="3" maxlength="500" show-word-limit /></el-form-item>
          <el-form-item label="项目状态">
            <el-switch v-model="settings.open" active-text="开放申请" inactive-text="关闭" />
          </el-form-item>
          <el-button type="primary" :loading="savingSettings" @click="saveSettings">保存项目设置</el-button>
        </el-form>
      </div>

      <div v-if="event?.canManage" class="card">
        <h3>审批人</h3>
        <div class="approver-list">
          <span v-for="a in approvers" :key="a.user_id" class="approver-chip">
            <el-tag size="small" :type="a.role === 'teacher' ? 'warning' : 'primary'">{{ a.role === 'teacher' ? '老师' : '负责人' }}</el-tag>
            {{ displayName(a) }}<UserRound v-if="a.is_creator" :size="13" aria-label="建档者" />
            <el-button v-if="!a.is_creator" link type="danger" size="small" @click="removeApprover(a)">移除</el-button>
          </span>
        </div>
        <div class="approver-add">
          <el-select v-model="approverUserId" filterable remote :remote-method="searchApproverUsers" :loading="searchingUsers"
            placeholder="搜索用户添加审批人" style="flex: 1">
            <el-option v-for="u in userOptions" :key="u.id" :value="u.id" :label="`${displayName(u)}（@${u.username}）`" />
          </el-select>
          <el-radio-group v-model="approverRole">
            <el-radio-button value="leader">负责人</el-radio-button>
            <el-radio-button value="teacher">老师</el-radio-button>
          </el-radio-group>
          <el-button type="primary" plain @click="addApprover">添加</el-button>
        </div>
      </div>
    </div>

    <RequestFormDialog v-model="createOpen" :events="event ? [event] : []" :detail="editDetail"
      :initial-event-id="Number(route.params.id)" @saved="afterChanged" />
    <RequestDetailDialog v-model="detailOpen" :request-id="detailId" @changed="afterChanged" @edit="editRequest" />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus, ShoppingCart, UserRound } from '@lucide/vue';
import auth from '../../auth.js';
import { api } from '../../api.js';
import { displayName } from '../../utils/displayName.js';
import AuthView from '../AuthView.vue';
import RequestFormDialog from './RequestFormDialog.vue';
import RequestDetailDialog from './RequestDetailDialog.vue';
import WebPageHeader from '../common/WebPageHeader.vue';

const route = useRoute();
const STATUS_ZH = { pending: '待审批', approved: '待传发票', invoiced: '已传发票', rejected: '已驳回' };
const statusType = (s) => ({ pending: 'warning', approved: 'danger', invoiced: 'success', rejected: 'info' }[s] || 'info');
const fmtTime = (t) => (t ? String(t).slice(5, 16) : '');
const loading = ref(true);
const notFound = ref(false);
const event = ref(null);
const tab = ref('requests');
const requests = ref([]);
const statusFilter = ref('');
const approveFilter = ref('pending');
const stats = ref(null);
const detailOpen = ref(false);
const detailId = ref(null);
const createOpen = ref(false);
const editDetail = ref(null);
const savingSettings = ref(false);
const settings = reactive({ name: '', kind: '比赛', description: '', open: true });
const approvers = ref([]);
const approverUserId = ref(null);
const approverRole = ref('leader');
const userOptions = ref([]);
const searchingUsers = ref(false);

const canStats = computed(() => !!(event.value?.canApprove || event.value?.canManage || event.value?.canSettings));
const pendingCount = computed(() => requests.value.filter((x) => x.status === 'pending').length);
const filteredRequests = computed(() => requests.value.filter((x) => !statusFilter.value || x.status === statusFilter.value));
const requestTotal = computed(() => filteredRequests.value.reduce((sum, x) => sum + Number(x.amount || 0), 0));
const approveList = computed(() => requests.value.filter((x) => x.status === approveFilter.value));

function syncSettings() {
  if (!event.value) return;
  settings.name = event.value.name;
  settings.kind = event.value.kind;
  settings.description = event.value.description || '';
  settings.open = event.value.status === 'open';
}
async function loadAll() {
  loading.value = true;
  try {
    const id = Number(route.params.id);
    const all = (await api.purchaseEvents()).events || [];
    event.value = all.find((x) => x.id === id) || null;
    if (!event.value) {
      notFound.value = true;
      return;
    }
    syncSettings();
    requests.value = (await api.purchaseRequests({ event_id: id, limit: 500 })).requests || [];
    if (event.value.canManage) await loadApprovers();
    if (canStats.value) stats.value = await api.purchaseStats({ event_id: id });
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}
async function switchTab(value) {
  tab.value = value;
  if (value === 'approve') await loadAll();
  if (value === 'stats') stats.value = await api.purchaseStats({ event_id: Number(route.params.id) });
  if (value === 'settings' && event.value?.canManage) await loadApprovers();
}
async function loadApprovers() {
  const data = await api.purchaseApprovers(Number(route.params.id));
  approvers.value = data.approvers || [];
}
async function searchApproverUsers(query) {
  if (!query?.trim()) {
    userOptions.value = [];
    return;
  }
  searchingUsers.value = true;
  try {
    userOptions.value = (await api.purchaseUserSearch(query.trim(), Number(route.params.id))).users || [];
  } finally {
    searchingUsers.value = false;
  }
}
async function addApprover() {
  if (!approverUserId.value) return ElMessage.warning('请先选择用户');
  await api.purchaseApproverAdd(Number(route.params.id), approverUserId.value, approverRole.value);
  approverUserId.value = null;
  userOptions.value = [];
  await loadApprovers();
  ElMessage.success('审批人已添加');
}
async function removeApprover(approver) {
  try {
    await ElMessageBox.confirm(`移除审批人「${displayName(approver)}」？`, '移除审批人', { type: 'warning' });
    await api.purchaseApproverRemove(Number(route.params.id), approver.user_id);
    await loadApprovers();
  } catch (error) {
    if (error !== 'cancel' && error?.message) ElMessage.error(error.message);
  }
}
async function saveSettings() {
  if (!settings.name.trim()) return ElMessage.warning('项目名称不能为空');
  savingSettings.value = true;
  try {
    await api.purchaseEventUpdate(Number(route.params.id), {
      name: settings.name.trim(), kind: settings.kind,
      description: settings.description.trim(), status: settings.open ? 'open' : 'closed',
    });
    ElMessage.success('项目设置已保存');
    await loadAll();
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    savingSettings.value = false;
  }
}
function openDetail(id) {
  detailId.value = id;
  detailOpen.value = true;
}
function editRequest(detail) {
  detailOpen.value = false;
  editDetail.value = detail;
  createOpen.value = true;
}
async function afterChanged() {
  await loadAll();
}
onMounted(loadAll);
</script>

<style scoped>
.ppv-head-meta { color: var(--text-2); font-size: 12px; }
.ppv-wrap { width: 100%; max-width: none; margin: 0; padding-bottom: 20px; }
.ppv-hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.ppv-title h2 { margin: 6px 0 8px; font-size: 20px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ppv-meta { margin: 8px 0 0; }
.hero-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.sub2 { color: var(--text-2); font-size: 12.5px; line-height: 1.6; margin: 4px 0 0; }
.filter-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.spacer { flex: 1; }
.sum-hint { color: var(--text-2); font-size: 12.5px; }
.sum-hint b, .money { color: var(--primary); }
.rq-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.rq-table th, .rq-table td { padding: 9px 8px; border-bottom: 1px solid var(--border); text-align: left; }
.rq-table th { background: var(--surface-1); color: var(--text-2); font-size: 12.5px; }
.rq-table .r { text-align: right; font-variant-numeric: tabular-nums; }
.row-click { cursor: pointer; }
.row-click:hover td { background: var(--surface-1); }
.rq-cards { display: none; }
.rq-card { border: 1px solid var(--border); border-radius: 8px; padding: 11px 13px; margin-bottom: 8px; }
.rc-top, .rc-bot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rc-mid { color: var(--text-2); font-size: 12.5px; margin: 7px 0; }
.dim { color: var(--text-3); font-size: 12px; }
.stat-cards { display: grid; grid-template-columns: repeat(4,1fr); gap: 10px; margin-bottom: 14px; }
.stat-card { background: var(--card-bg); border: 1px solid var(--border); border-left: 4px solid var(--border-2); border-radius: 8px; padding: 11px 13px; display: flex; flex-direction: column; gap: 3px; }
.stat-card.ok { border-left-color: #22c55e; }.stat-card.warn { border-left-color: #f59e0b; }.stat-card.danger { border-left-color: #ef4444; }
.sc-label { font-size: 12px; color: var(--text-2); }.sc-num { font-size: 20px; font-variant-numeric: tabular-nums; }
.st-table th, .st-table td { border: 1px solid var(--border); }
.settings-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.setting-form { margin-top: 14px; }
.approver-list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.approver-chip { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); border-radius: 999px; padding: 4px 8px; font-size: 12.5px; }
.approver-add { display: flex; gap: 8px; align-items: center; margin-top: 16px; flex-wrap: wrap; }
.tab-badge { font-style: normal; background: #f59e0b; color: #fff; font-size: 11px; border-radius: 999px; padding: 0 6px; margin-left: 4px; }
@media (max-width: 768px) {
  .ppv-hero { flex-direction: column; }
  .hero-actions { width: 100%; justify-content: flex-start; }
  .settings-grid { grid-template-columns: 1fr; }
  .stat-cards { grid-template-columns: repeat(2,1fr); }
  .rq-table { display: none; }
  .rq-cards { display: block; }
}
</style>
