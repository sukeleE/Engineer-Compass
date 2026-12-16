<template>
  <view class="page-wrap team-level-page" v-if="accessChecked && data">
    <TeamContextBar :team-id="id" :detail="data" :module-label="teamModeLabel" />
    <view v-if="isManageConsole" class="manage-console-head">
      <text class="manage-console-kicker">团队管理员</text>
      <text class="manage-console-title">管理成员、角色权限与团队设置</text>
    </view>
    <view v-else class="directory-head">
      <view>
        <text class="directory-title">成员目录</text>
        <text class="directory-copy">{{ data.members.length }} 名成员 · {{ data.roles.length }} 个角色</text>
      </view>
      <button class="mini-btn" @click="openSelfRole">选择我的角色</button>
    </view>
    <Tabs :tabs="visibleTabs" :model-value="tab" @update:model-value="switchTab" />

    <block v-if="tab === 'members'">
      <view v-if="isManageConsole && (canMember || canTeam || data.me.is_owner)" class="console-actions">
        <button v-if="canMember" class="btn btn-primary" @click="searchOpen = true">＋ 拉人入组</button>
        <button v-if="canMember" class="btn btn-ghost" @click="aiGrouping">AI 分组建议</button>
        <button v-if="canTeam" class="btn btn-outline" @click="openTeamSettings">部门与小组设置</button>
        <button v-if="data.me.is_owner" class="btn btn-outline danger-outline" @click="openTransfer">转让组长</button>
      </view>

      <view class="member-list-head">
        <text>成员</text>
        <text>{{ data.members.length }} 人</text>
      </view>
      <view
        v-for="m in data.members"
        :key="m.id"
        class="card member member-card"
        :class="{ me: m.is_me }"
        @click="openMember(m)"
      >
        <view class="m-head">
          <image v-if="m.avatar" :src="m.avatar" class="avatar avatar-img" mode="aspectFill" />
          <view v-else class="avatar">{{ memberName(m).slice(0, 1) }}</view>
          <view class="m-info">
            <view class="m-name">
              {{ memberName(m) }}
              <text v-if="m.is_owner" class="tag tag-amber">组长</text>
              <text v-else-if="m.is_me" class="tag tag-blue">我</text>
            </view>
            <view class="m-roles">
              <text class="tag tag-green">{{ m.department_name || '未分部门' }}</text>
              <text v-for="rn in (m.role_names || [])" :key="rn" class="tag tag-gray">{{ rn }}</text>
              <text v-if="!(m.role_names || []).length" class="text-small text-muted">未分配角色</text>
            </view>
          </view>
          <text class="arrow app-chevron right"></text>
        </view>
      </view>
    </block>

    <block v-else-if="tab === 'roles'">
      <view v-if="isManageConsole" class="console-actions">
        <button v-if="canRole" class="btn btn-primary" @click="openRoleCreate">＋ 新建角色</button>
        <button v-if="canMember" class="btn btn-ghost" @click="aiGrouping">AI 分组建议</button>
      </view>
      <EmptyState v-if="!data.roles.length" icon="🧩" text="还没有角色，管理员可按分工创建" />
      <view v-for="r in data.roles" :key="r.id" class="card role-card" @click="openRole(r)">
        <view class="role-head">
          <text class="role-name">{{ r.name }}</text>
          <text class="text-small text-muted">等级 {{ r.level }}</text>
        </view>
        <view class="role-summary">
          <text>{{ roleMemberCount(r.id) }} 名成员 · {{ (r.permissions || []).length }} 项权限</text>
          <text class="arrow app-chevron right"></text>
        </view>
      </view>
    </block>

    <!-- 成员详情弹窗 -->
    <view v-if="memberDetail" class="modal-mask" @click="memberDetailId = null">
      <view class="modal detail-modal" @click.stop>
        <view class="modal-title">成员详情</view>
        <view class="detail-head">
          <view class="detail-avatar" @click="goProfile(memberDetail)">
            <image v-if="memberDetail.avatar" :src="memberDetail.avatar" class="avatar-img" mode="aspectFill" />
            <text v-else>{{ memberName(memberDetail).slice(0, 1) }}</text>
          </view>
          <view class="detail-info">
            <view class="m-name">
              {{ memberName(memberDetail) }}
              <text v-if="memberDetail.is_owner" class="tag tag-amber">组长</text>
              <text v-if="memberDetail.is_me" class="tag tag-blue">我</text>
            </view>
            <text class="text-small text-muted">@{{ memberDetail.username || '未设置' }} · 入组 {{ String(memberDetail.join_time || '').slice(0, 10) }}</text>
          </view>
        </view>
        <view class="detail-roles">
          <text class="form-label detail-label">主部门</text>
          <picker
            v-if="isManageConsole && canTeam"
            :range="departmentPickerLabels"
            @change="(e) => assignDepartment(memberDetail, e)"
          >
            <view class="mini-btn">
              <text>{{ memberDetail.department_name || '未分部门' }}</text>
              <text class="app-chevron right sm"></text>
            </view>
          </picker>
          <text v-else class="tag tag-green">{{ memberDetail.department_name || '未分部门' }}</text>
        </view>
        <view class="detail-roles">
          <text class="form-label detail-label">角色</text>
          <view class="m-roles">
            <text v-for="rn in (memberDetail.role_names || [])" :key="rn" class="tag tag-gray">{{ rn }}</text>
            <text v-if="!(memberDetail.role_names || []).length" class="text-small text-muted">暂无角色</text>
          </view>
        </view>
        <view class="modal-actions detail-actions">
          <button class="btn btn-primary modal-btn" @click="goProfile(memberDetail)">查看主页</button>
          <button v-if="!isManageConsole && memberDetail.is_me" class="btn btn-ghost modal-btn" @click="openSelfRole">自选角色</button>
        </view>
        <view v-if="isManageConsole && canMember && !memberDetail.is_owner" class="m-actions modal-actions">
          <picker v-if="assignableRoles.length" :range="roleNames" @change="(e) => assign(memberDetail, e)">
            <view class="mini-btn">分配角色</view>
          </picker>
          <view class="mini-btn danger" @click="remove(memberDetail)">移出小组</view>
        </view>
        <button class="btn btn-ghost btn-block close-btn" @click="memberDetailId = null">关闭</button>
      </view>
    </view>

    <!-- 角色详情弹窗 -->
    <view v-if="roleDetail" class="modal-mask" @click="roleDetailId = null">
      <view class="modal modal-lg detail-modal" @click.stop>
        <view class="modal-title">角色详情</view>
        <scroll-view scroll-y class="detail-scroll">
          <view class="role-head">
            <text class="role-name">{{ roleDetail.name }}</text>
            <text class="text-small text-muted">Lv.{{ roleDetail.level }}</text>
          </view>
          <view class="detail-roles">
            <text class="form-label detail-label">权限</text>
            <view class="perm-list">
              <text v-for="p in (roleDetail.permissions || [])" :key="p" class="tag tag-blue">{{ permLabel(p) }}</text>
              <text v-if="!(roleDetail.permissions || []).length" class="text-small text-muted">无额外权限</text>
            </view>
          </view>
          <view class="detail-roles">
            <text class="form-label detail-label">成员</text>
            <view class="member-chip-list">
              <view v-for="m in roleMembers" :key="m.id" class="member-chip" @click="openMemberFromRole(m)">{{ memberName(m) }}</view>
              <text v-if="!roleMembers.length" class="text-small text-muted">暂无成员</text>
            </view>
          </view>
        </scroll-view>
        <view v-if="isManageConsole && canRole" class="modal-actions">
          <button class="btn btn-primary modal-btn" @click="openRoleEdit(roleDetail)">编辑角色</button>
          <button class="btn btn-ghost modal-btn danger-btn" @click="removeRole(roleDetail)">删除</button>
        </view>
        <button class="btn btn-ghost btn-block close-btn" @click="roleDetailId = null">关闭</button>
      </view>
    </view>

    <!-- 拉人弹窗 -->
    <view v-if="searchOpen" class="modal-mask" @click="searchOpen = false">
      <view class="modal" @click.stop>
        <view class="modal-title">搜索用户拉入小组</view>
        <view class="search-row">
          <input v-model="keyword" class="modal-input" placeholder="用户名 / 昵称 / 真名" @confirm="doSearch" />
          <button class="btn btn-primary search-btn" @click="doSearch">搜索</button>
        </view>
        <scroll-view scroll-y class="result-list">
          <view v-for="u in results" :key="u.id" class="result-item">
            <text class="ellipsis">{{ memberName(u) }}（{{ u.username }}）</text>
            <view class="mini-btn" @click="addUser(u)">拉入</view>
          </view>
          <view v-if="searched && !results.length" class="text-muted text-small empty-tip">无匹配用户</view>
        </scroll-view>
        <button class="btn btn-ghost btn-block" @click="searchOpen = false">关闭</button>
      </view>
    </view>

    <!-- 角色表单弹窗 -->
    <view v-if="roleOpen" class="modal-mask" @click="roleOpen = false">
      <view class="modal modal-lg" @click.stop>
        <view class="modal-title">{{ roleEditing ? '编辑角色' : '新建角色' }}</view>
        <scroll-view scroll-y class="form-scroll">
          <view class="form-label">角色名称</view>
          <input v-model="rf.name" class="modal-input" placeholder="如：硬件组、文档组" maxlength="20" />
          <view class="form-label">等级（0–100，越高权限优先）</view>
          <view class="stepper">
            <view class="step-btn" @click="stepLevel(-10)">－</view>
            <text class="step-val">{{ rf.level }}</text>
            <view class="step-btn" @click="stepLevel(10)">＋</view>
          </view>
          <view class="form-label">权限（可多选）</view>
          <view class="perm-pick">
            <view
              v-for="p in PERM_KEYS"
              :key="p"
              class="perm-chip"
              :class="{ on: rf.permissions.indexOf(p) >= 0 }"
              @click="togglePerm(p)"
            >{{ permLabel(p) }}</view>
          </view>
        </scroll-view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="roleOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :disabled="roleSaving" @click="saveRole">
            {{ roleSaving ? '保存中…' : '保存' }}
          </button>
        </view>
      </view>
    </view>

    <!-- 自选角色弹窗 -->
    <view v-if="selfOpen" class="modal-mask" @click="selfOpen = false">
      <view class="modal modal-lg" @click.stop>
        <view class="modal-title">选择我的角色（最多 3 个）</view>
        <scroll-view scroll-y class="form-scroll">
          <view class="perm-pick">
            <view
              v-for="r in data.roles"
              :key="r.id"
              class="perm-chip"
              :class="{ on: selfPicked.indexOf(r.id) >= 0 }"
              @click="toggleSelf(r.id)"
            >{{ r.name }}</view>
          </view>
          <view v-if="!data.roles.length" class="text-muted empty-tip">小组还没有角色，请联系组长创建</view>
        </scroll-view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="selfOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :disabled="selfSaving" @click="saveSelfRole">
            {{ selfSaving ? '保存中…' : '保存' }}
          </button>
        </view>
      </view>
    </view>

    <!-- AI 分组建议 -->
    <view v-if="isManageConsole && groupOpen" class="modal-mask" @click="groupOpen = false">
      <view class="modal modal-lg group-modal" @click.stop>
        <view class="modal-title">AI 分组建议</view>
        <scroll-view scroll-y class="form-scroll">
          <view v-if="!groupRows.length" class="text-muted empty-tip">{{ groupMsg || '暂无建议' }}</view>
          <view v-for="(g, i) in groupRows" :key="i" class="group-row">
            <view class="group-main">
              <text class="group-name">{{ memberName(g) }}</text>
              <text class="text-small text-muted">{{ g.current_role || '无角色' }} → {{ g.suggest_role }}</text>
            </view>
            <view class="mini-btn" @click="applyGrouping(g)">应用</view>
          </view>
        </scroll-view>
        <button class="btn btn-ghost btn-block" @click="groupOpen = false">关闭</button>
      </view>
    </view>
  </view>
  <view v-else class="empty"><view class="empty-text">加载中…</view></view>
</template>

<script setup>
import { ref, reactive, computed } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { confirm, toast } from '../../../utils/guard.js';
import { displayName } from '../../utils/displayName.js';
import TeamContextBar from '../../../components/TeamContextBar.vue';
import Tabs from '../../../components/Tabs.vue';
import EmptyState from '../../../components/EmptyState.vue';

const PERM_LABELS = {
  task: '任务管理', progress: '进度汇报', message: '发消息', file_upload: '上传资料',
  file_delete: '删除资料', device: '设备管理', device_approve: '预约审批',
  attendance: '考勤管理', member: '成员管理', role: '角色管理', team: '小组设置',
};
const PERM_KEYS = Object.keys(PERM_LABELS);
const personalTabs = [
  { key: 'members', label: '成员' },
  { key: 'roles', label: '角色' },
];
const manageTabs = [
  { key: 'members', label: '成员管理' },
  { key: 'roles', label: '角色权限' },
];

const id = ref(null);
const data = ref(null);
const tab = ref('members');
const accessChecked = ref(false);
const isManageConsole = ref(false);
let requestedManageMode = false;
let requestedTab = 'members';
let modeInitialized = false;
const searchOpen = ref(false);
const keyword = ref('');
const results = ref([]);
const searched = ref(false);
const memberDetailId = ref(null);
const roleDetailId = ref(null);

const canMember = computed(() => data.value?.me?.is_owner || data.value?.perms?.member);
const canRole = computed(() => data.value?.me?.is_owner || data.value?.perms?.role);
const canTeam = computed(() => data.value?.me?.is_owner || data.value?.perms?.team);
const canManageAny = computed(() => canMember.value || canRole.value || canTeam.value);
const visibleTabs = computed(() => (isManageConsole.value ? manageTabs : personalTabs));
const teamModeLabel = computed(() => (isManageConsole.value ? '成员管理' : '成员与角色'));
const departments = computed(() => data.value?.departments || []);
const departmentPickerLabels = computed(() => ['未分部门', ...departments.value.map((dept) => dept.name)]);
const assignableRoles = computed(() => data.value?.roles || []);
const roleNames = computed(() => (data.value?.roles || []).map((r) => r.name));
const memberDetail = computed(() => data.value?.members.find((m) => Number(m.id) === Number(memberDetailId.value)) || null);
const roleDetail = computed(() => data.value?.roles.find((r) => Number(r.id) === Number(roleDetailId.value)) || null);
const roleMembers = computed(() => {
  if (!roleDetail.value) return [];
  const rid = Number(roleDetail.value.id);
  return (data.value?.members || []).filter((m) => (m.role_ids || []).map(Number).includes(rid));
});

function permLabel(p) { return PERM_LABELS[p] || p; }
function memberName(u) { return displayName(u) || u?.username || '?'; }
function roleMemberCount(roleId) {
  const rid = Number(roleId);
  return (data.value?.members || []).filter((m) => (m.role_ids || []).map(Number).includes(rid)).length;
}
function openMember(m) { memberDetailId.value = m.id; roleDetailId.value = null; }
function openRole(r) { roleDetailId.value = r.id; memberDetailId.value = null; }
function openMemberFromRole(m) { roleDetailId.value = null; memberDetailId.value = m.id; }
function goProfile(m) {
  if (m.is_me) return uni.navigateTo({ url: '/pages/profile/main' });
  uni.navigateTo({ url: '/packageShare/pages/user/main?id=' + m.id });
}

async function load() {
  data.value = await api.teamDetail(id.value);
  if (!modeInitialized) {
    modeInitialized = true;
    if (requestedManageMode && canManageAny.value) {
      isManageConsole.value = true;
      uni.setNavigationBarTitle({ title: '成员管理' });
    } else {
      if (requestedManageMode) toast('暂无成员管理权限');
      isManageConsole.value = false;
      uni.setNavigationBarTitle({ title: '成员与角色' });
    }
    tab.value = ['members', 'roles'].includes(requestedTab) ? requestedTab : 'members';
    accessChecked.value = true;
    return;
  }
  if (isManageConsole.value && !canManageAny.value) {
    isManageConsole.value = false;
    tab.value = 'members';
    uni.setNavigationBarTitle({ title: '成员与角色' });
  }
}

function switchTab(next) {
  if (!visibleTabs.value.some((item) => item.key === next)) return;
  tab.value = next;
}

async function doSearch() {
  if (!keyword.value.trim()) return;
  const res = await api.teamUserSearch(keyword.value.trim(), id.value);
  results.value = res.users || [];
  searched.value = true;
}
async function addUser(u) {
  const r = await api.teamMemberAdd(id.value, [u.id]);
  toast(r.message || '已拉入小组', 'success');
  await load();
}
async function assign(m, e) {
  const role = data.value.roles[Number(e.detail.value)];
  if (!role) return;
  await api.teamMemberRole(id.value, { user_id: m.id, role_id: role.id });
  toast('角色已分配', 'success');
  load();
}
async function assignDepartment(m, e) {
  const index = Number(e.detail.value);
  const departmentId = index > 0 ? departments.value[index - 1]?.id : null;
  await api.teamMemberDepartment(id.value, { user_id: m.id, department_id: departmentId });
  toast('主部门已更新', 'success');
  await load();
}
function openTeamSettings() {
  uni.navigateTo({ url: `/packageTeam/pages/settings/main?id=${id.value}` });
}
async function remove(m) {
  if (!(await confirm('将「' + memberName(m) + '」移出小组？'))) return;
  await api.teamMemberRemove(id.value, m.id);
  memberDetailId.value = null;
  toast('已移出', 'success');
  load();
}

// ---------- 角色 CRUD ----------
const roleOpen = ref(false);
const roleEditing = ref(null);
const roleSaving = ref(false);
const rf = reactive({ name: '', level: 0, permissions: [] });
function openRoleCreate() {
  roleDetailId.value = null;
  roleEditing.value = null;
  rf.name = ''; rf.level = 10; rf.permissions = [];
  roleOpen.value = true;
}
function openRoleEdit(r) {
  roleDetailId.value = null;
  roleEditing.value = r;
  rf.name = r.name; rf.level = r.level; rf.permissions = [...(r.permissions || [])];
  roleOpen.value = true;
}
function stepLevel(delta) {
  let v = Number(rf.level) + delta;
  if (v < 0) v = 0;
  if (v > 100) v = 100;
  rf.level = v;
}
function togglePerm(p) {
  const i = rf.permissions.indexOf(p);
  if (i >= 0) rf.permissions.splice(i, 1); else rf.permissions.push(p);
}
async function saveRole() {
  if (!rf.name.trim()) return toast('请填写角色名称');
  roleSaving.value = true;
  try {
    const card = { name: rf.name.trim(), level: Number(rf.level) || 0, permissions: rf.permissions };
    if (roleEditing.value) card.id = roleEditing.value.id;
    await api.teamRoleSave(id.value, card);
    toast('已保存', 'success');
    roleOpen.value = false;
    load();
  } finally {
    roleSaving.value = false;
  }
}
async function removeRole(r) {
  if (!(await confirm('删除角色「' + r.name + '」？引用该角色的成员将变为无角色。'))) return;
  await api.teamRoleDelete(id.value, r.id);
  roleDetailId.value = null;
  toast('已删除角色', 'success');
  load();
}

// ---------- 转让组长 ----------
async function openTransfer() {
  const candidates = (data.value?.members || []).filter((m) => !m.is_owner);
  if (!candidates.length) return toast('没有可转让的成员');
  const names = candidates.map((m) => memberName(m));
  uni.showActionSheet({
    itemList: names,
    success: async (res) => {
      const target = candidates[res.tapIndex];
      const ok = await confirm('确认将组长转让给「' + memberName(target) + '」？转让后你将不再是组长。', '转让组长');
      if (!ok) return;
      await api.teamTransfer(id.value, target.id);
      toast('已转让组长', 'success');
      load();
    },
  });
}

// ---------- 自选角色 ----------
const selfOpen = ref(false);
const selfSaving = ref(false);
const selfPicked = ref([]);
function openSelfRole() {
  memberDetailId.value = null;
  const me = data.value?.members.find((m) => m.is_me);
  selfPicked.value = me ? [...(me.role_ids || [])] : [];
  selfOpen.value = true;
}
function toggleSelf(rid) {
  const i = selfPicked.value.indexOf(rid);
  if (i >= 0) {
    selfPicked.value.splice(i, 1);
  } else {
    if (selfPicked.value.length >= 3) return toast('最多选择 3 个角色');
    selfPicked.value.push(rid);
  }
}
async function saveSelfRole() {
  selfSaving.value = true;
  try {
    await api.teamSelfRole(id.value, { role_ids: selfPicked.value });
    toast('已更新我的角色', 'success');
    selfOpen.value = false;
    load();
  } finally {
    selfSaving.value = false;
  }
}

const groupOpen = ref(false);
const groupRows = ref([]);
const groupMsg = ref('');
async function aiGrouping() {
  if (!isManageConsole.value || !canMember.value) return;
  uni.showLoading({ title: 'AI 分析中…', mask: true });
  try {
    const r = await api.teamAiGrouping(id.value, {});
    groupRows.value = r.assignments || [];
    groupMsg.value = r.message || '';
    groupOpen.value = true;
  } finally {
    uni.hideLoading();
  }
}
async function applyGrouping(group) {
  await api.teamMemberRole(id.value, { user_id: group.user_id, role_id: group.suggest_role_id });
  toast('已应用「' + (group.suggest_role || '建议角色') + '」', 'success');
  groupRows.value = groupRows.value.filter((item) => item.user_id !== group.user_id);
  await load();
}

onLoad((o) => {
  id.value = Number(o.id);
  requestedManageMode = o.mode === 'manage';
  requestedTab = String(o.tab || 'members');
  load();
});
onShow(() => { if (id.value && data.value) load(); });
</script>

<style lang="scss" scoped>
.manage-console-head {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  margin: 4rpx 0 14rpx;
  padding: 18rpx 20rpx;
  border-radius: 12rpx;
  background: #172033;
  color: #ffffff;
}
.manage-console-kicker { color: rgba(255, 255, 255, .56); font-size: 17rpx; }
.manage-console-title { font-size: 25rpx; font-weight: 750; }
.directory-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-bottom: 14rpx;
  padding: 18rpx 20rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 14rpx;
  background: #ffffff;
}
.directory-title { display: block; color: #172033; font-size: 25rpx; font-weight: 780; }
.directory-copy { display: block; margin-top: 5rpx; color: #7b8492; font-size: 18rpx; }
.console-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10rpx;
  margin: 14rpx 0 16rpx;
}
.console-actions .btn { width: 100%; margin: 0; padding: 0 10rpx; font-size: 19rpx; }
.danger-outline { color: #a33a35; }
.member-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 18rpx 2rpx 10rpx;
  color: #172033;
  font-size: 25rpx;
  font-weight: 780;
}
.member-list-head text:last-child { color: #7b8492; font-size: 18rpx; font-weight: 500; }
.top-actions { display: flex; gap: 16rpx; }
.top-actions .btn { flex: 1; }
.transfer-btn { margin: 18rpx 0 8rpx; height: 78rpx; font-size: 27rpx; }
.member { padding: 24rpx 28rpx; }
.member-card { position: relative; }
.member-card.me { border-color: #b8c8ec; background: #f4f7ff; }
.m-head { display: flex; gap: 18rpx; align-items: center; }
.avatar { width: 76rpx; height: 76rpx; border-radius: 50%; background: #172033; color: #fff; text-align: center; line-height: 76rpx; font-size: 30rpx; font-weight: 700; flex-shrink: 0; overflow: hidden; }
.avatar-img { padding: 0; }
.m-info { flex: 1; min-width: 0; }
.m-name { font-size: 29rpx; font-weight: 700; color: #1e293b; display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.m-roles { display: flex; gap: 8rpx; margin-top: 10rpx; flex-wrap: wrap; }
.arrow { color: #94a3b8; font-size: 42rpx; line-height: 1; align-self: center; }
.m-actions { display: flex; gap: 16rpx; justify-content: flex-end; margin-top: 16rpx; }
.mini-btn { display: inline-flex; align-items: center; gap: 5rpx; background: #eff6ff; color: #2563eb; font-size: 24rpx; border-radius: 26rpx; padding: 10rpx 28rpx; }
.mini-btn.danger { background: #fee2e2; color: #ef4444; }
.row-title { justify-content: space-between; }
.add-link { color: #2563eb; font-size: 25rpx; font-weight: 600; }
.role-card { padding: 22rpx 28rpx; }
.role-head { display: flex; justify-content: space-between; align-items: center; gap: 12rpx; }
.role-name { font-weight: 700; color: #1e293b; }
.role-summary { display: flex; justify-content: space-between; align-items: center; margin-top: 12rpx; color: #64748b; font-size: 24rpx; }
.perm-list { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 12rpx; }
.role-actions { display: flex; gap: 14rpx; margin-top: 16rpx; }
.modal-mask { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: flex; align-items: center; justify-content: center; z-index: 100; }
.modal { width: 660rpx; background: #fff; border-radius: 24rpx; padding: 32rpx; }
.modal-lg { max-height: 82vh; display: flex; flex-direction: column; }
.detail-modal { width: 680rpx; }
.detail-scroll { max-height: 56vh; }
.modal-title { font-size: 31rpx; font-weight: 700; margin-bottom: 18rpx; }
.detail-head { display: flex; gap: 18rpx; align-items: center; margin-bottom: 20rpx; }
.detail-avatar { width: 92rpx; height: 92rpx; border-radius: 50%; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 38rpx; font-weight: 700; overflow: hidden; flex-shrink: 0; }
.detail-avatar .avatar-img { width: 92rpx; height: 92rpx; }
.detail-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.detail-roles { margin-top: 18rpx; }
.detail-label { display: block; margin-bottom: 8rpx; }
.detail-actions { margin-top: 22rpx; }
.member-chip-list { display: flex; flex-wrap: wrap; gap: 12rpx; }
.member-chip { background: #edf2ff; color: #244f9e; border-radius: 8rpx; padding: 9rpx 16rpx; font-size: 22rpx; }
.close-btn { margin-top: 18rpx; }
.danger-btn { color: #ef4444; }
.search-row { display: flex; gap: 14rpx; margin-bottom: 16rpx; }
.modal-input { flex: 1; height: 80rpx; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 12rpx; padding: 0 20rpx; font-size: 26rpx; }
.search-btn { width: 150rpx; height: 80rpx; font-size: 25rpx; padding: 0; }
.result-list { max-height: 480rpx; margin-bottom: 16rpx; }
.result-item { display: flex; justify-content: space-between; align-items: center; padding: 20rpx 8rpx; border-bottom: 1rpx solid #f1f5f9; font-size: 26rpx; }
.empty-tip { padding: 24rpx; text-align: center; }
.group-modal { max-height: 82vh; display: flex; flex-direction: column; }
.group-row { display: flex; align-items: center; gap: 16rpx; padding: 18rpx 4rpx; border-bottom: 1rpx solid #edf0f4; }
.group-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 5rpx; }
.group-name { color: #172033; font-size: 24rpx; font-weight: 720; }
.form-scroll { max-height: 56vh; }
.form-label { font-size: 25rpx; color: #475569; font-weight: 600; margin: 16rpx 0 10rpx; }
.stepper { display: flex; align-items: center; gap: 22rpx; margin-bottom: 14rpx; }
.step-btn { width: 62rpx; height: 62rpx; border-radius: 10rpx; background: #edf2ff; color: #244f9e; text-align: center; line-height: 60rpx; font-size: 32rpx; }
.step-val { font-size: 30rpx; font-weight: 700; min-width: 100rpx; text-align: center; }
.perm-pick { display: flex; flex-wrap: wrap; gap: 12rpx; margin-bottom: 16rpx; }
.perm-chip { background: #f1f4f8; color: #586376; border-radius: 8rpx; padding: 10rpx 16rpx; font-size: 22rpx; }
.perm-chip.on { background: #eaf0ff; border: 1rpx solid #9bb3e4; color: #244f9e; font-weight: 700; }
.modal-actions { display: flex; gap: 18rpx; margin-top: 12rpx; }
.modal-btn { flex: 1; height: 80rpx; font-size: 27rpx; }
</style>
