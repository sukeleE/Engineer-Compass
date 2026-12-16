<template>
  <AuthView v-if="!auth.token" />
  <div v-else-if="notFound" class="pv-wrap">
    <el-result icon="warning" title="项目不存在或无权查看" sub-title="关闭的项目仅负责人、管理员和已有预约的成员可见">
      <template #extra><el-button type="primary" @click="$router.push('/booking')">返回资源预约</el-button></template>
    </el-result>
  </div>

  <div v-else class="pv-wrap bpv-wrap" v-loading="loading">
    <WebPageHeader
      :icon="Building2"
      eyebrow="BOOKING PROJECT"
      :title="project.name"
      :description="project.description || '暂无项目说明'"
      tone="green"
      back-to="/booking"
      back-label="返回资源预约"
    >
      <template #actions>
        <el-tag v-if="project.status === 'closed'" type="info">已关闭</el-tag>
        <el-tag v-else type="success">开放中</el-tag>
        <el-button v-if="project.canManage" @click="openSettings"><Settings :size="15" />项目设置</el-button>
      </template>
      <template #stats>
        <span class="bpv-head-meta">负责人 {{ managerText }}</span>
        <span class="bpv-head-meta">默认审批 {{ MODE_ZH[project.default_approve_mode] }}</span>
        <span class="bpv-head-meta">{{ project.resource_count }} 项资源</span>
      </template>
    </WebPageHeader>

    <!-- tab -->
    <div class="exp-tabbar">
      <button class="tabchip" :class="{ on: tab === 'resources' }" @click="switchTab('resources')">可用资源</button>
      <button class="tabchip" :class="{ on: tab === 'week' }" @click="switchTab('week')">周视图</button>
      <button class="tabchip" :class="{ on: tab === 'teams' }" @click="switchTab('teams')">固定组队</button>
      <button class="tabchip" :class="{ on: tab === 'approvals' }" @click="switchTab('approvals')">
        预约与审批<i v-if="project.pending_count" class="tab-badge">{{ project.pending_count }}</i>
      </button>
    </div>

    <!-- 周视图 -->
    <div v-show="tab === 'week'" class="card bpv-week">
      <WeekGantt :project="project" :data="timeline" :from="weekFrom" :loading="tlLoading"
        @navigate="onNavigate" @select-slot="openBooking" @select-booking="openDetail"
        @select-resource="openResource"
        @toggle-history="onToggleHistory" />
    </div>

    <!-- 资源 -->
    <div v-show="tab === 'resources'" class="card">
      <ResourcePanel v-if="project.id && tabLoaded.resources" ref="resourcePanelRef" :project="project"
        :initial-resource-id="Number(route.query.resource) || 0" :initial-use="route.query.use === '1'"
        @changed="onDataChanged" @book="openBooking({ resource_id: $event.id, manual: true })" />
    </div>

    <!-- 组队 -->
    <div v-show="tab === 'teams'" class="card">
      <TeamPanel v-if="tabLoaded.teams" ref="teamPanelRef" :project="project" />
    </div>

    <!-- 预约与审批 -->
    <div v-show="tab === 'approvals'" class="card">
      <div class="filter-bar">
        <el-select v-model="listStatus" style="width: 130px" @change="loadBookings">
          <el-option label="待审批" value="pending" />
          <el-option label="使用中" value="confirmed" />
          <el-option label="使用完成" value="completed" />
          <el-option label="已驳回" value="rejected" />
          <el-option label="已取消" value="canceled" />
        </el-select>
        <el-checkbox v-model="listMine" @change="loadBookings">只看与我相关</el-checkbox>
        <span class="spacer"></span>
        <el-button @click="loadBookings">刷新</el-button>
      </div>

      <div v-if="bookings.length" class="table-scroll">
        <table class="rq-table">
          <thead>
            <tr><th style="width: 96px">类型</th><th>资源 / 物品</th><th>时间</th><th>人/量</th><th>预约人</th><th>状态</th><th style="width: 210px">操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="b in bookings" :key="b.id" class="row-click" @click="openDetail(b.id)">
              <td>
                <el-tag v-if="isRegBooking(b)" size="small" :type="b.item_kind === 'room' ? 'warning' : 'success'" effect="plain">
                  {{ REG_KIND_META[b.item_kind]?.label }}
                </el-tag>
                <el-tag v-else-if="b.use_mode === 'temporary'" size="small" type="warning" effect="plain">
                  {{ b.source === 'guest' ? '游客临时使用' : '临时借用' }}
                </el-tag>
                <el-tag v-else size="small" type="info" effect="plain">预约</el-tag>
              </td>
              <td>
                <img v-if="isRegBooking(b) && b.item_thumb" :src="b.item_thumb" class="row-thumb" alt="" />
                <b v-if="isRegBooking(b)">{{ b.item_name }}</b>
                <template v-else>{{ b.resource_name }}</template>
              </td>
              <td class="dim">
                <template v-if="isRegBooking(b) || b.use_mode === 'temporary'">借用于 {{ b.start_time }}</template>
                <template v-else>{{ b.start_time }}<br />～ {{ b.end_time }}</template>
              </td>
              <td>{{ isRegBooking(b) ? '—' : (b.is_space ? `${b.headcount} 人` : `×${b.qty} ${b.unit || '件'}`) }}</td>
              <td>
                {{ b.booker_name }}
                <span v-if="isRegBooking(b) && b.booker_student_no" class="bk-src">{{ b.booker_student_no }}</span>
                <span v-else class="bk-src">{{ SRC_ZH[b.source] }}</span>
              </td>
              <td><el-tag :type="STATUS_META[b.status]?.type" size="small">{{ STATUS_META[b.status]?.label }}</el-tag></td>
              <td @click.stop>
                <el-button v-if="b.status === 'pending' && b.perm?.canApprove"
                  link type="success" size="small" :loading="actingId === b.id" @click="quickApprove(b)">通过</el-button>
                <el-button v-if="b.status === 'pending' && b.perm?.canReject"
                  link type="danger" size="small" @click="quickReject(b)">驳回</el-button>
                <el-button v-if="b.status === 'confirmed' && b.perm?.canComplete"
                  link type="success" size="small" @click="returnBooking = b">使用完成</el-button>
                <el-button link type="primary" size="small" @click="openDetail(b.id)">详情</el-button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-wrap"><el-empty :description="listStatus === 'pending' ? '没有待审批预约' : '暂无预约记录'" :image-size="80" /></div>
    </div>

    <!-- 设置弹窗 -->
    <el-dialog v-model="settingsOpen" title="项目设置" width="520px" append-to-body destroy-on-close>
      <el-form label-position="top">
        <el-form-item label="项目名称" required>
          <el-input v-model="sf.name" maxlength="40" show-word-limit />
        </el-form-item>
        <el-form-item label="项目说明">
          <el-input v-model="sf.description" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="新资源的默认审批方式（不影响已有资源）">
          <el-radio-group v-model="sf.default_approve_mode">
            <el-radio value="approval">需审批</el-radio>
            <el-radio value="first_come">先到先得</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="项目状态">
          <el-radio-group v-model="sf.status">
            <el-radio value="open">开放（接受新预约）</el-radio>
            <el-radio value="closed">关闭（仅负责人/管理员/已有预约者可见）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="协同负责人（与主负责人拥有同等资源/审批/设置管理权）">
          <div class="sf-managers">
            <el-tag v-for="m in sf.managers" :key="m.id" class="sf-mgr-tag"
              :closable="!m.is_owner" :type="m.is_owner ? 'primary' : 'info'" effect="plain"
              @close="removeManager(m)">
              {{ m.name }}{{ m.is_owner ? '（主）' : '' }}
            </el-tag>
            <el-select v-model="managerPick" filterable remote remote-show-suffix :reserve-keyword="false"
              :remote-method="searchManagers" :loading="managerSearching" clearable
              placeholder="搜索用户名/昵称/姓名添加" class="sf-mgr-select" @change="addManager">
              <el-option v-for="u in managerOptions" :key="u.id" :label="userLabel(u)" :value="u.id" />
            </el-select>
          </div>
          <p class="sf-mgr-hint dim">主负责人（项目创建者）不可移除；协同负责人最多 20 人，移除即时生效。</p>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="bpv-footer">
          <el-button type="danger" plain :loading="deleting" @click="deleteProject"><Trash2 :size="15" />删除项目</el-button>
          <span class="bpv-footer-spacer"></span>
          <el-button @click="settingsOpen = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="saveSettings">保存</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 预约弹窗 -->
    <BookingDialog v-if="bookingInitial" :project="project" :resources="bookableResources"
      :initial="bookingInitial" @close="bookingInitial = null" @saved="onBookingSaved" />

    <!-- 详情弹窗 -->
    <BookingDetailDialog v-if="detailId" :id="detailId" @close="detailId = null" @changed="onDataChanged" />
    <BookingReturnDialog v-if="returnBooking" :booking="returnBooking"
      @close="returnBooking = null" @done="onQuickComplete" />

    <!-- 资源详情 -->
    <ResourceDetailDialog v-if="detailResource" :resource="detailResource" @close="detailResource = null" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Building2, Settings, Trash2 } from '@lucide/vue';
import auth from '../../auth.js';
import { api } from '../../api.js';
import AuthView from '../AuthView.vue';
import WeekGantt from './WeekGantt.vue';
import ResourcePanel from './ResourcePanel.vue';
import TeamPanel from './TeamPanel.vue';
import BookingDialog from './BookingDialog.vue';
import BookingDetailDialog from './BookingDetailDialog.vue';
import BookingReturnDialog from './BookingReturnDialog.vue';
import ResourceDetailDialog from './ResourceDetailDialog.vue';
import WebPageHeader from '../common/WebPageHeader.vue';
import { MODE_ZH, STATUS_META, KIND_MAP, REG_KIND_META, isRegBooking, fmtDate, mondayOf, parseLocal } from '../../utils/booking.js';

const route = useRoute();
const router = useRouter();

const SRC_ZH = { solo: '', team: ' · 组队', custom: ' · 临时多人', guest: ' · 游客扫码' };

const loading = ref(true);
const notFound = ref(false);
const project = ref({});
const timeline = ref(null);
const tlLoading = ref(false);
const tab = ref('resources');
const tabLoaded = ref({ resources: true, teams: false, approvals: false });
const weekFrom = ref(mondayOf(new Date()));
const allHistory = ref(false);

const bookings = ref([]);
const listStatus = ref('pending');
const listMine = ref(false);
const actingId = ref(null);

const settingsOpen = ref(false);
const saving = ref(false);
const deleting = ref(false);
const sf = ref({ name: '', description: '', default_approve_mode: 'approval', status: 'open', managers: [] });
const managerPick = ref(null);
const managerOptions = ref([]);
const managerSearching = ref(false);

const bookingInitial = ref(null);
const detailId = ref(null);
const returnBooking = ref(null);
const detailResource = ref(null);

const resourcePanelRef = ref(null);
const teamPanelRef = ref(null);

const bookableResources = computed(() => (timeline.value?.resources || [])
  .filter((r) => r.status === 'active' && (r.is_space || r.usage_kind !== 'consumable')));

async function loadProject() {
  const d = await api.bookingProject(route.params.id);
  project.value = d.project;
  return true;
}
async function loadTimeline() {
  tlLoading.value = true;
  try {
    timeline.value = await api.bookingTimeline(project.value.id, {
      from: fmtDate(weekFrom.value), days: 7, ...(allHistory.value ? { all: 1 } : {}),
    });
  } finally {
    tlLoading.value = false;
  }
}
async function onDataChanged() {
  // 资源/审批/预约动作后：项目计数 + 甘特 + 预约列表 + 子面板一起刷新
  try { if (!(await loadProject())) return; } catch { /* 404 等已在详情内提示 */ }
  loadTimeline();
  if (tabLoaded.value.approvals) loadBookings();
  resourcePanelRef.value?.reload?.();
}
function onNavigate(d) {
  weekFrom.value = d;
  loadTimeline();
}
function onToggleHistory(v) {
  allHistory.value = v;
  loadTimeline();
}

function switchTab(t) {
  tab.value = t;
  if (t === 'approvals' && !tabLoaded.value.approvals) {
    tabLoaded.value.approvals = true;
    loadBookings();
  }
  if (t === 'resources' && !tabLoaded.value.resources) tabLoaded.value.resources = true;
  if (t === 'teams' && !tabLoaded.value.teams) tabLoaded.value.teams = true;
}

// 临时借用完成：刷新项目计数 / 甘特 / 审批表（借用行不进甘特，但计数与列表要更新）
function onRegistered() {
  onDataChanged();
}

async function loadBookings() {
  bookings.value = (await api.bookingList(project.value.id, {
    status: listStatus.value, ...(listMine.value ? { mine: 1 } : {}),
  })).bookings;
}
async function quickApprove(b) {
  actingId.value = b.id;
  try {
    await api.bookingApprove(b.id);
    ElMessage.success('已通过');
    await loadBookings();
    onDataChanged();
  } catch (e) { ElMessage.error(e.message); } finally { actingId.value = null; }
}
async function quickReject(b) {
  let reason;
  try {
    const r = await ElMessageBox.prompt('请填写驳回理由（将通知预约人）', `驳回 #${b.id}`, {
      confirmButtonText: '确认驳回', cancelButtonText: '取消', inputType: 'textarea',
      inputValidator: (v) => (v && v.trim() ? true : '驳回必须填写理由'),
    });
    reason = r.value;
  } catch { return; }
  actingId.value = b.id;
  try {
    await api.bookingReject(b.id, reason.trim());
    ElMessage.success('已驳回');
    await loadBookings();
    onDataChanged();
  } catch (e) { ElMessage.error(e.message); } finally { actingId.value = null; }
}

function openBooking(initial) {
  bookingInitial.value = initial;
}
function onBookingSaved() {
  bookingInitial.value = null;
  ElMessage({ message: '预约流程已完成', type: 'success', duration: 1200 });
  onDataChanged();
}
async function onQuickComplete() {
  returnBooking.value = null;
  await loadBookings();
  onDataChanged();
}
function openDetail(v) {
  // 甘特/手风琴 emit 预约对象，审批表与 ?bid= 传数字 id
  detailId.value = typeof v === 'object' && v ? v.id : v;
}
function openResource(r) { detailResource.value = r; }

function openSettings() {
  sf.value = {
    name: project.value.name,
    description: project.value.description || '',
    default_approve_mode: project.value.default_approve_mode,
    status: project.value.status,
    managers: Array.isArray(project.value.managers) ? project.value.managers.map((m) => ({ ...m })) : [],
  };
  managerPick.value = null;
  managerOptions.value = [];
  settingsOpen.value = true;
}
const managerText = computed(() => {
  const ms = project.value.managers;
  if (!Array.isArray(ms) || !ms.length) return project.value.creator_name || '—';
  return ms.length === 1 ? ms[0].name : `${ms[0].name} 等 ${ms.length} 人`;
});
function userLabel(u) {
  return u.real_name ? `${u.nickname || u.username}（${u.real_name}）` : (u.nickname || u.username);
}
async function searchManagers(q) {
  const kw = String(q || '').trim();
  if (!kw) { managerOptions.value = []; return; }
  managerSearching.value = true;
  try {
    const d = await api.bookingUserSearch(kw);
    const exist = new Set(sf.value.managers.map((m) => m.id));
    managerOptions.value = (d.users || []).filter((u) => !exist.has(u.id));
  } finally {
    managerSearching.value = false;
  }
}
async function addManager(uid) {
  if (!uid) return;
  try {
    const d = await api.bookingManagerAdd(project.value.id, uid);
    project.value = d.project;
    sf.value.managers = Array.isArray(d.project.managers) ? d.project.managers.map((m) => ({ ...m })) : [];
    ElMessage.success(d.message || '已添加协同负责人');
  } catch (e) {
    ElMessage.error(e.message);
  }
  managerPick.value = null;
  managerOptions.value = [];
}
async function removeManager(m) {
  if (m.is_owner) return;
  try {
    const d = await api.bookingManagerRemove(project.value.id, m.id);
    project.value = d.project;
    sf.value.managers = Array.isArray(d.project.managers) ? d.project.managers.map((x) => ({ ...x })) : [];
    ElMessage.success(d.message || '已移除协同负责人');
  } catch (e) {
    ElMessage.error(e.message);
  }
}
async function saveSettings() {
  if (!sf.value.name.trim()) return ElMessage.warning('项目名称不能为空');
  if (sf.value.status === 'closed' && project.value.status === 'open') {
    try {
      await ElMessageBox.confirm('关闭后项目不再接受新预约，且仅负责人/管理员/已有预约者可见。确认关闭？', '关闭项目', { type: 'warning' });
    } catch { return; }
  }
  saving.value = true;
  try {
    await api.bookingProjectUpdate(project.value.id, {
      name: sf.value.name.trim(),
      description: sf.value.description,
      default_approve_mode: sf.value.default_approve_mode,
      status: sf.value.status,
    });
    ElMessage.success('已保存');
    settingsOpen.value = false;
    await loadProject();
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    saving.value = false;
  }
}
async function deleteProject() {
  const name = project.value.name;
  try {
    await ElMessageBox.confirm(
      `确认删除项目「${name}」？该项目下全部资源、固定组队与所有预约记录（含审批轨迹、参与人）将被一并删除，且不可恢复。`,
      '删除项目',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' },
    );
  } catch { return; }
  deleting.value = true;
  try {
    const d = await api.bookingProjectDelete(project.value.id);
    ElMessage.success(d.message || '项目已删除');
    settingsOpen.value = false;
    router.push('/booking');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    deleting.value = false;
  }
}

onMounted(async () => {
  if (!auth.token) return;
  try {
    // ?date=YYYY-MM-DD 定位到所在周；?bid= 自动打开详情
    const qd = parseLocal(`${route.query.date} 12:00`);
    if (qd) weekFrom.value = mondayOf(qd);
    await loadProject();
    await loadTimeline();
    if (route.query.bid) detailId.value = Number(route.query.bid);
  } catch (e) {
    if (e.status === 404) notFound.value = true;
    else ElMessage.error(e.message);
  } finally {
    loading.value = false;
  }
});
</script>

<style lang="scss" scoped>
.bpv-head-meta { color: var(--text-2); font-size: 12px; }
.sf-managers { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; width: 100%; }
.sf-mgr-tag { font-size: 13px; }
.sf-mgr-select { width: 260px; }
.sf-mgr-hint { margin: 6px 0 0; font-size: 12px; line-height: 1.5; }
.bpv-footer { display: flex; align-items: center; gap: 8px; }
.bpv-footer-spacer { flex: 1; }
.bpv-hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.bpv-title {
  h2 { margin: 6px 0 8px; font-size: 20px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
}
.bpv-meta { font-size: 12.5px; margin: 8px 0 0; }
.bpv-week { padding: 14px; }
.tab-badge {
  font-style: normal; background: #f59e0b; color: #fff; font-size: 11px; border-radius: 999px;
  padding: 0 6px; margin-left: 4px; line-height: 16px;
}
.bk-src { color: var(--text-3); font-size: 12px; margin-left: 4px; }
.row-thumb {
  width: 30px; height: 30px; border-radius: 6px; object-fit: cover;
  border: 1px solid var(--border); margin-right: 6px; vertical-align: middle;
}
</style>
