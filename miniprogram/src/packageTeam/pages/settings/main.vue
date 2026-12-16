<template>
  <view class="page-wrap team-level-page" v-if="data">
    <TeamContextBar :team-id="id" :detail="data" module-label="团队设置" />
    <view class="sett-hero">
      <view class="sett-hero-title">{{ data.team.name }}</view>
      <view class="sett-hero-copy">
        {{ data.members.length }} 名成员 · {{ departments.length }} 个部门
      </view>
    </view>

    <view v-if="!canManage" class="sett-readonly">你只能查看团队设置，暂无编辑权限。</view>

    <SectionHeading
      title="部门与分组"
      :note="`${departments.length} 个部门`"
      :action="canManage ? '新建部门' : ''"
      tone="green"
      @action="openDepartmentCreate"
    />

    <view v-if="departments.length" class="sett-list">
      <button
        v-for="dept in departments"
        :key="dept.id"
        class="sett-dept"
        @click="openDepartmentEdit(dept)"
      >
        <view class="sett-dept-mark" :style="{ background: softColor(dept.color), color: dept.color }">
          {{ dept.name.slice(0, 1) }}
        </view>
        <view class="sett-dept-copy">
          <view class="sett-dept-title">{{ dept.name }}</view>
          <view class="sett-dept-meta">
            {{ dept.member_count }} 名成员 · {{ dept.open_task_count }} 项待办
          </view>
        </view>
        <view class="sett-dept-side">
          <text>{{ dept.leader_name || '未设负责人' }}</text>
          <text class="sett-arrow app-chevron right"></text>
        </view>
      </button>
    </view>
    <view v-else class="sett-empty">还没有部门，可按机械、电控、视觉、算法、运营等职能创建。</view>

    <SectionHeading title="成员部门" note="设置成员的主部门" tone="blue" />
    <view class="sett-member-list">
      <view v-for="member in data.members" :key="member.id" class="sett-member">
        <view class="sett-member-avatar">
          <image v-if="member.avatar" :src="member.avatar" mode="aspectFill" />
          <text v-else>{{ memberLabel(member).slice(0, 1) }}</text>
        </view>
        <view class="sett-member-copy">
          <view class="sett-member-name">{{ memberLabel(member) }}</view>
          <view class="sett-member-meta">{{ (member.role_names || []).join('、') || '未分配角色' }}</view>
        </view>
        <picker
          v-if="canManage"
          :range="departmentPickerLabels"
          @change="(event) => changeMemberDepartment(member, event)"
        >
          <view class="sett-member-dept" :class="{ empty: !member.department_name }">
            <text>{{ member.department_name || '未分部门' }}</text>
            <text class="app-chevron right sm"></text>
          </view>
        </picker>
        <text v-else class="sett-member-dept" :class="{ empty: !member.department_name }">
          {{ member.department_name || '未分部门' }}
        </text>
      </view>
    </view>

    <view v-if="departmentOpen" class="sett-mask" @click="departmentOpen = false">
      <view class="sett-sheet" @click.stop>
        <view class="sett-sheet-head">
          <view>
            <view class="sett-sheet-kicker">部门设置</view>
            <view class="sett-sheet-title">{{ deptForm.id ? '编辑部门' : '新建部门' }}</view>
          </view>
          <button class="sett-close" @click="departmentOpen = false">×</button>
        </view>
        <text class="sett-label">部门名称</text>
        <input v-model="deptForm.name" class="sett-input" maxlength="20" placeholder="例如：机械组" />
        <text class="sett-label">部门负责人</text>
        <picker :range="leaderLabels" @change="onLeaderChange">
          <view class="sett-input">{{ leaderName || '未设置负责人' }}</view>
        </picker>
        <text class="sett-label">部门颜色</text>
        <view class="sett-colors">
          <view
            v-for="color in colors"
            :key="color"
            class="sett-color"
            :class="{ active: deptForm.color === color }"
            :style="{ background: color }"
            @click="deptForm.color = color"
          ></view>
        </view>
        <button class="sett-primary" :disabled="saving" @click="saveDepartment">
          {{ saving ? '保存中…' : '保存部门' }}
        </button>
        <button
          v-if="deptForm.id"
          class="sett-danger"
          :disabled="saving"
          @click="removeDepartment"
        >
          删除部门
        </button>
      </view>
    </view>
  </view>
  <view v-else class="sett-loading">正在读取团队设置…</view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { confirm, toast } from '../../../utils/guard.js';
import SectionHeading from '../../../components/SectionHeading.vue';
import TeamContextBar from '../../../components/TeamContextBar.vue';

const id = ref(null);
const data = ref(null);
const departmentOpen = ref(false);
const saving = ref(false);
const colors = ['#285fc7', '#16836b', '#d57a16', '#c84b45', '#5b6f91', '#7c5bb3'];
const deptForm = reactive({ id: null, name: '', leader_user_id: null, color: colors[0] });

const departments = computed(() => data.value?.departments || []);
const canManage = computed(() => data.value?.me?.is_owner || data.value?.perms?.team);
const leaderOptions = computed(() => [{ id: null, label: '未设置负责人' }, ...(data.value?.members || []).map((member) => ({
  id: member.id,
  label: memberLabel(member),
}))]);
const leaderLabels = computed(() => leaderOptions.value.map((item) => item.label));
const leaderName = computed(() => leaderOptions.value.find((item) => item.id === deptForm.leader_user_id)?.label || '未设置负责人');
const departmentPickerLabels = computed(() => ['未分部门', ...departments.value.map((dept) => dept.name)]);

function memberLabel(member) {
  return member.real_name || member.nickname || member.username || '成员';
}

function softColor(color) {
  const value = String(color || '#285fc7').replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, 0.12)`;
}

async function load() {
  data.value = await api.teamDetail(id.value);
}

function openDepartmentCreate() {
  if (!canManage.value) return;
  deptForm.id = null;
  deptForm.name = '';
  deptForm.leader_user_id = null;
  deptForm.color = colors[0];
  departmentOpen.value = true;
}

function openDepartmentEdit(dept) {
  if (!canManage.value) return;
  deptForm.id = dept.id;
  deptForm.name = dept.name;
  deptForm.leader_user_id = dept.leader_user_id || null;
  deptForm.color = dept.color || colors[0];
  departmentOpen.value = true;
}

function onLeaderChange(event) {
  deptForm.leader_user_id = leaderOptions.value[Number(event.detail.value)]?.id || null;
}

async function saveDepartment() {
  if (!deptForm.name.trim()) return toast('请填写部门名称');
  saving.value = true;
  try {
    await api.teamDepartmentSave(id.value, {
      id: deptForm.id || undefined,
      name: deptForm.name.trim(),
      leader_user_id: deptForm.leader_user_id || null,
      color: deptForm.color,
    });
    toast('部门已保存', 'success');
    departmentOpen.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

async function removeDepartment() {
  if (!deptForm.id) return;
  if (!(await confirm(`确认删除部门「${deptForm.name}」？`))) return;
  saving.value = true;
  try {
    await api.teamDepartmentDelete(id.value, deptForm.id);
    toast('部门已删除', 'success');
    departmentOpen.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

async function changeMemberDepartment(member, event) {
  const index = Number(event.detail.value);
  const departmentId = index > 0 ? departments.value[index - 1]?.id : null;
  await api.teamMemberDepartment(id.value, { user_id: member.id, department_id: departmentId });
  toast('成员部门已更新', 'success');
  await load();
}

onLoad((options) => {
  id.value = Number(options?.id);
  load();
});

onShow(() => {
  if (id.value && data.value) load();
});
</script>

<style lang="scss" scoped>
.page-wrap {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 24rpx 28rpx calc(40rpx + env(safe-area-inset-bottom));
  background: #f3f5f7;
}
.sett-hero {
  padding: 24rpx;
  border-radius: 18rpx;
  background: #172033;
  color: #fff;
}
.sett-hero-title { font-size: 34rpx; font-weight: 800; }
.sett-hero-copy { margin-top: 8rpx; color: rgba(255,255,255,.62); font-size: 21rpx; }
.sett-readonly {
  margin-top: 18rpx;
  padding: 16rpx 18rpx;
  border-radius: 12rpx;
  background: #fff5e6;
  color: #7e571f;
  font-size: 21rpx;
}
.sett-list, .sett-member-list {
  overflow: hidden;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #fff;
}
.sett-dept, .sett-member {
  display: flex;
  width: 100%;
  min-height: 96rpx;
  align-items: center;
  gap: 14rpx;
  padding: 16rpx 18rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #fff;
  text-align: left;
}
.sett-dept:first-child, .sett-member:first-child { border-top: 0; }
.sett-dept::after { border: 0; }
.sett-dept-mark {
  display: flex;
  width: 50rpx;
  height: 50rpx;
  flex: 0 0 50rpx;
  align-items: center;
  justify-content: center;
  border-radius: 13rpx;
  font-size: 20rpx;
  font-weight: 800;
}
.sett-dept-copy, .sett-member-copy { min-width: 0; flex: 1; }
.sett-dept-title, .sett-member-name { color: #172033; font-size: 24rpx; font-weight: 750; }
.sett-dept-meta, .sett-member-meta { margin-top: 5rpx; color: #7b8492; font-size: 19rpx; }
.sett-dept-side { display: flex; align-items: center; gap: 8rpx; color: #687386; font-size: 19rpx; }
.sett-arrow { color: #9aa3b2; font-size: 28rpx; }
.sett-empty { padding: 32rpx; border-radius: 14rpx; background: #fff; color: #7b8492; font-size: 21rpx; text-align: center; }
.sett-member-avatar {
  display: flex;
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: #edf2ff;
  color: #285fc7;
  font-size: 19rpx;
  font-weight: 750;
}
.sett-member-avatar image { width: 100%; height: 100%; }
.sett-member-dept {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  padding: 9rpx 12rpx;
  border-radius: 9rpx;
  background: #e8f5f0;
  color: #16836b;
  font-size: 18rpx;
  font-weight: 650;
}
.sett-member-dept.empty { background: #f1f3f6; color: #7e8897; }
.sett-mask { position: fixed; inset: 0; z-index: 100; display: flex; align-items: flex-end; background: rgba(17,24,39,.48); }
.sett-sheet {
  width: 100%;
  box-sizing: border-box;
  padding: 28rpx 28rpx calc(32rpx + env(safe-area-inset-bottom));
  border-radius: 28rpx 28rpx 0 0;
  background: #fff;
}
.sett-sheet-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 18rpx; margin-bottom: 20rpx; }
.sett-sheet-kicker { color: #7b8492; font-size: 19rpx; }
.sett-sheet-title { margin-top: 5rpx; color: #172033; font-size: 34rpx; font-weight: 800; }
.sett-close { width: 58rpx; height: 58rpx; border: 0; border-radius: 16rpx; background: #f2f4f7; color: #536075; font-size: 34rpx; }
.sett-label { display: block; margin: 18rpx 0 9rpx; color: #4a5669; font-size: 21rpx; font-weight: 650; }
.sett-input {
  display: flex;
  width: 100%;
  height: 82rpx;
  box-sizing: border-box;
  align-items: center;
  padding: 0 18rpx;
  border: 1rpx solid #dce1e8;
  border-radius: 16rpx;
  background: #f8f9fb;
  color: #172033;
  font-size: 22rpx;
}
.sett-colors { display: flex; gap: 14rpx; }
.sett-color { width: 48rpx; height: 48rpx; border: 4rpx solid #fff; border-radius: 50%; box-shadow: 0 0 0 1rpx #dce1e8; }
.sett-color.active { box-shadow: 0 0 0 3rpx #172033; }
.sett-primary, .sett-danger {
  display: flex;
  width: 100%;
  min-height: 86rpx;
  align-items: center;
  justify-content: center;
  margin-top: 24rpx;
  border-radius: 18rpx;
  font-size: 23rpx;
  font-weight: 720;
}
.sett-primary { border: 0; background: #172033; color: #fff; }
.sett-danger { border: 1rpx solid #f0d0ce; background: #fff; color: #c84b45; }
.sett-loading { padding: 100rpx 30rpx; color: #7b8492; text-align: center; }
</style>
