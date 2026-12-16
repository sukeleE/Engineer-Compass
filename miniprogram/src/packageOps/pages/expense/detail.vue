<template>
  <view v-if="data" class="page-wrap">
    <view class="card project-head">
      <view class="head-top">
        <view class="head-main">
          <text class="project-name">{{ data.project.name }}</text>
          <StatusPill
            :label="isOpen ? '收集中' : '已截止'"
            :tone="isOpen ? 'green' : 'neutral'"
            dot
          />
        </view>
        <StatusPill :label="roleText" tone="blue" />
      </view>
      <text v-if="data.project.event" class="project-event">竞赛：{{ data.project.event }}</text>
      <text class="project-meta">邀请码 {{ projectCode }} · {{ data.teams.length }} 队 · {{ data.members.length }} 人 · {{ data.rows.length }} 条记录</text>

      <view class="total-panel">
        <view>
          <text class="total-label">费用总计</text>
          <text class="total-num">¥{{ money(grandTotal) }}</text>
        </view>
        <view class="total-metrics">
          <text>{{ data.rows.length }} 条记录</text>
          <text>{{ data.members.length }} 名成员</text>
        </view>
      </view>

      <view class="head-actions">
        <button class="btn btn-primary btn-sm" open-type="share">分享项目</button>
        <button class="btn btn-ghost btn-sm" @click="copyInvite">复制邀请码</button>
      </view>
    </view>

    <view class="card identity-card">
      <template v-if="role === 'owner'">
        <view class="identity-line">
          <view class="status-dot ok" />
          <text class="identity-strong">负责人登录态</text>
          <text class="identity-text">可代录、纠错、管理名单和导出；可管理任意队伍与项目级记录。</text>
        </view>
        <view v-if="myMember" class="identity-sub">
          你的队员身份：{{ myMember.name }}（{{ teamLabel(teamNameOf(myMember.team_id)) }}）· 本人合计 ¥{{ money(myTotal) }}
        </view>
      </template>
      <template v-else-if="role === 'member'">
        <view class="identity-line">
          <view class="status-dot ok" />
          <text class="identity-strong">{{ myMember.name }}</text>
          <text class="identity-text">已认领（{{ teamLabel(teamNameOf(myMember.team_id)) }}）· 本人合计 ¥{{ money(myTotal) }}</text>
        </view>
        <text class="identity-sub">你只能新增、修改、删除自己名下的记录；队友、跨队和项目级他人记录均为只读。</text>
        <button class="mini-btn danger" @click="releaseClaim">放弃认领 / 换名</button>
      </template>
      <template v-else>
        <text class="claim-title">认领姓名后即可填报</text>
        <text class="identity-sub">当前为只读访客。认领名单中的姓名后，只能维护自己名下的记录。</text>
        <button class="btn btn-primary btn-sm claim-open" @click="claimOpen = true">认领我的姓名</button>
        <text v-if="!data.members.length" class="empty-tip">负责人尚未添加成员名单，当前可只读查看项目。</text>
      </template>
    </view>

    <Tabs v-model="tab" :tabs="projectTabs" />

    <block v-if="tab === 'expense'">
      <scroll-view scroll-x class="subject-tabs" :show-scrollbar="false">
        <view class="subject-inner">
          <view
            v-for="t in viewTabs"
            :key="t.key"
            class="subject-tab"
            :class="{ on: activeSubject === t.key }"
            @click="activeSubject = t.key"
          >
            <text>{{ t.name }}</text>
            <text class="subject-count">{{ t.sub }}</text>
          </view>
        </view>
      </scroll-view>

      <view v-if="activeSubject === 'proj'" class="card pane-card project-pane">
        <view class="pane-head">
          <view>
            <text class="pane-title">全项目统一支付</text>
            <text class="pane-sub">不属任何队伍，可勾选跨队成员；零散票据也只在这里录入。</text>
          </view>
          <view class="pane-actions">
            <button v-if="isOwner && projPayRows.length" class="mini-btn" @click="exportZip(0)">导出附件</button>
            <button v-if="canAddProj" class="mini-btn" @click="openCreate(0, '')">新增记录</button>
          </view>
        </view>

        <view v-if="projPayRows.length">
          <view v-for="c in projectVisibleCategories" :key="'p' + c.key" class="category-card">
            <view class="category-head" @click="toggleCategory('proj', c.key)">
              <view class="category-main">
                <view
                  class="category-toggle app-chevron"
                  :class="isCategoryCollapsed('proj', c.key) ? 'right' : 'down'"
                ></view>
                <text class="category-name">{{ c.num }} {{ c.name || c.zh }}</text>
                <text class="category-count">{{ projCategoryRows(c.key).length }} 条</text>
              </view>
              <view class="category-side">
                <text class="category-sum">¥{{ money(projCategoryTotal(c.key)) }}</text>
                <text
                  class="category-material"
                  :class="categoryMaterialState(c, projCategoryRows(c.key)).tone"
                >{{ categoryMaterialState(c, projCategoryRows(c.key)).label }}</text>
                <button v-if="canAddProj" class="category-add" @click.stop="openCreate(0, c.key)">＋</button>
              </view>
            </view>
            <view v-if="!isCategoryCollapsed('proj', c.key)" class="category-body">
              <ExpenseRowCard
                v-for="r in projCategoryRows(c.key)"
                :key="r.id"
                :row="r"
                :code="projectCode"
                :category="categoryOf(r.category)"
                :editable="canEditProjRow(r)"
                @edit="openEdit"
                @changed="load"
                @edit-prefill="openPrefill"
                @claim-lost="onClaimLost"
              />
            </view>
          </view>
        </view>
        <EmptyState v-else text="还没有项目级记录" />
      </view>

      <view v-else-if="activeTeam" class="card pane-card">
        <view class="pane-head">
          <view>
            <text class="pane-title">{{ teamLabel(activeTeam.name) }}</text>
            <text class="pane-sub">名单 {{ membersOf(activeTeam.id).length }} 人 · 已认领 {{ claimedCount(activeTeam.id) }} 人</text>
          </view>
          <view class="pane-actions">
            <button v-if="isOwner && teamRows(activeTeam.id).length" class="mini-btn" @click="exportZip(activeTeam.id)">导出附件</button>
            <button v-if="canAddTeam(activeTeam)" class="mini-btn" @click="openCreate(activeTeam.id, '')">新增记录</button>
          </view>
        </view>

        <view v-if="teamRows(activeTeam.id).length" class="team-category-list">
        <view v-for="c in activeTeamCategories" :key="c.key" class="category-card">
          <view class="category-head" @click="toggleCategory(activeTeam.id, c.key)">
            <view class="category-main">
              <view
                class="category-toggle app-chevron"
                :class="isCategoryCollapsed(activeTeam.id, c.key) ? 'right' : 'down'"
              ></view>
              <text class="category-name">{{ c.num }} {{ c.name || c.zh }}</text>
              <text class="category-count">{{ teamCategoryRows(activeTeam.id, c.key).length }} 条</text>
            </view>
            <view class="category-side">
              <text class="category-sum">¥{{ money(teamCategoryTotal(activeTeam.id, c.key)) }}</text>
              <text
                class="category-material"
                :class="categoryMaterialState(c, teamCategoryRows(activeTeam.id, c.key)).tone"
              >{{ categoryMaterialState(c, teamCategoryRows(activeTeam.id, c.key)).label }}</text>
              <button v-if="canAddTeam(activeTeam)" class="category-add" @click.stop="openCreate(activeTeam.id, c.key)">＋</button>
            </view>
          </view>
          <view v-if="!isCategoryCollapsed(activeTeam.id, c.key)" class="category-body">
            <ExpenseRowCard
              v-for="r in teamCategoryRows(activeTeam.id, c.key)"
              :key="r.id"
              :row="r"
              :code="projectCode"
              :category="categoryOf(r.category)"
              :editable="canEditRow(r)"
              @edit="openEdit"
              @changed="load"
              @edit-prefill="openPrefill"
              @claim-lost="onClaimLost"
            />
          </view>
        </view>
        </view>
        <EmptyState v-else compact text="暂无费用记录，可从上方新增到当前队伍。" />
      </view>

      <view v-else class="card">
        <EmptyState text="当前没有可查看的费用区块，负责人添加队伍后即可查看。" />
      </view>
    </block>

    <block v-else-if="tab === 'stats'">
      <SectionHeading title="费用概览" :note="`${data.rows.length} 条记录 · ${projectCategories.length} 个类别`" />
      <view class="stat-grid summary-stats">
        <view class="stat-item">
          <text class="stat-name">费用总计</text>
          <text class="stat-value">¥{{ money(grandTotal) }}</text>
          <text class="stat-count">{{ data.rows.length }} 条记录</text>
        </view>
        <view v-for="c in projectCategories" :key="c.key" class="stat-item">
          <text class="stat-name">{{ c.num }} {{ c.name || c.zh }}</text>
          <text class="stat-value">¥{{ money(catAgg[c.key].total) }}</text>
          <text class="stat-count">{{ catAgg[c.key].count }} 条</text>
        </view>
      </view>

      <view class="card">
        <SectionHeading title="按队伍汇总" note="统一支付单独统计" />
        <view v-for="team in teamSummary" :key="team.id" class="stat-row">
          <text class="ellipsis">{{ teamLabel(team.name) }}</text>
          <text>{{ team.members }} 人 · {{ team.rows }} 条 · ¥{{ money(team.total) }}</text>
        </view>
        <view class="stat-row">
          <text>全项目统一支付</text>
          <text>{{ projPayRows.length }} 条 · ¥{{ money(projPayTotal) }}</text>
        </view>
      </view>

      <view v-if="isOwner" class="card">
        <SectionHeading title="导出与归档" note="用于结算、留档与附件移交" />
        <view class="manage-actions">
          <button class="mini-btn" @click="exportExcel">导出 Excel</button>
          <button class="mini-btn" @click="exportZip(0)">全项目附件 ZIP</button>
        </view>
      </view>
    </block>

    <block v-else-if="tab === 'settings'">
      <view v-if="isOwner" class="card manage-card">
        <view class="manage-head">
          <text class="pane-title">项目设置</text>
          <StatusPill :label="isOpen ? '收集中' : '已截止'" :tone="isOpen ? 'green' : 'neutral'" />
        </view>
        <view class="setting-block">
          <view class="template-head">
            <text class="setting-name">报销模板</text>
            <text v-if="!canEditTemplate" class="tag tag-gray">已有 {{ data.rows.length }} 条记录</text>
          </view>
          <text class="pane-sub">
            {{ canEditTemplate ? '按项目实际支出选择预设模板，或自定义费用类别、填写字段和附件类型。' : '费用模板已锁定，避免历史记录字段错位。' }}
          </text>
          <ExpenseTemplateEditor v-if="canEditTemplate"
            v-model:preset="templatePreset" v-model:categories="customTemplateCategories" />
          <view v-else class="template-tags">
            <text v-for="c in projectCategories" :key="c.key" class="tag tag-blue">{{ c.num }} {{ c.name || c.zh }}</text>
          </view>
          <button v-if="canEditTemplate" class="btn btn-primary btn-sm template-save"
            :loading="savingTemplate" @click="saveTemplate">保存报销模板</button>
        </view>
        <view class="switch-row">
          <view>
            <text class="setting-name">允许组员自建小队</text>
            <text class="pane-sub">开启后，凭邀请码登录的组员可创建小队并成为队长。</text>
          </view>
          <switch :checked="data.project.allow_member_teams" color="#2563eb" @change="onAllowMemberTeams" />
        </view>
        <view class="manage-actions">
          <button class="mini-btn" @click="openTeamCreate">新建队伍</button>
          <button class="mini-btn" @click="copyInvite">复制邀请码</button>
          <button class="mini-btn" @click="toggleStatus">{{ isOpen ? '截止填报' : '重新开放' }}</button>
          <button v-if="data.me.isPrimary" class="mini-btn danger" @click="deleteProject">删除项目</button>
        </view>
      </view>
      <view v-if="data.me.isPrimary" class="card">
        <view class="manage-head">
          <text class="pane-title">项目负责人</text>
          <text class="tag tag-blue">{{ data.managers.length }} 人</text>
        </view>
        <text class="pane-sub">共同负责人可管理全部小队、成员和费用记录。</text>
        <view class="manager-list">
          <view v-for="m in data.managers" :key="m.id" class="manager-row">
            <view class="approver-main">
              <text class="approver-name">{{ m.display_name || m.nickname || m.username }}</text>
              <text class="approver-role">{{ m.is_primary ? '项目创建者' : '共同负责人' }}</text>
            </view>
            <text v-if="!m.is_primary" class="mini-btn danger" @click="removeManager(m)">移除</text>
          </view>
        </view>
        <view class="approver-add">
          <input v-model="managerQuery" class="modal-input" placeholder="搜索用户名、昵称或真实姓名" @confirm="searchManagers" />
          <view v-for="u in managerHits" :key="u.id" class="approver-row">
            <view class="approver-main">
              <text class="approver-name">{{ u.display_name || u.nickname || u.username }}</text>
              <text class="approver-role">@{{ u.username }}</text>
            </view>
            <text class="mini-btn" @click="addManager(u)">添加</text>
          </view>
        </view>
      </view>
      <EmptyState v-if="!isOwner" text="仅项目负责人可修改设置" />
    </block>

    <block v-else>
      <view class="card roster-head">
        <view class="roster-heading">
          <view class="roster-mark">队</view>
          <view class="roster-copy">
            <text class="pane-title">队伍与名单</text>
            <text class="roster-summary">{{ data.teams.length }} 支队伍 · {{ data.members.length }} 名成员</text>
          </view>
        </view>
        <button v-if="auth.token && !isOwner && data.project.allow_member_teams" class="roster-create" @click="openSelfTeamCreate">
          <text class="roster-create-plus">＋</text>
          <text>自建小队</text>
        </button>
        <button v-else-if="isOwner" class="roster-create" @click="openTeamCreate">
          <text class="roster-create-plus">＋</text>
          <text>新建队伍</text>
        </button>
        <text v-if="isOwner" class="roster-help">负责人可修改队伍；开启自建权限后，组员也能创建自己的小队。</text>
      </view>

      <view v-for="t in data.teams" :key="t.id" class="card team-card">
        <view class="team-head">
          <view class="team-heading">
            <view class="team-avatar">{{ teamLabel(t.name).slice(0, 1) }}</view>
            <view class="team-copy">
              <text class="team-name">{{ teamLabel(t.name) }}</text>
              <text class="team-sub">队长 {{ t.leader_name || '未记录' }}</text>
            </view>
          </view>
          <view v-if="isOwner" class="team-actions">
            <button class="team-action" @click="openTeamRename(t)">改名</button>
            <button class="team-action danger" @click="deleteTeam(t)">删除</button>
          </view>
        </view>

        <view class="team-summary">
          <view class="team-stat">
            <text class="team-stat-value">{{ membersOf(t.id).length }}</text>
            <text class="team-stat-label">成员</text>
          </view>
          <view class="team-stat">
            <text class="team-stat-value" :class="{ warn: claimedCount(t.id) < membersOf(t.id).length }">{{ claimedCount(t.id) }}</text>
            <text class="team-stat-label">已认领</text>
          </view>
          <view class="team-stat">
            <text class="team-stat-value">{{ teamRows(t.id).length }}</text>
            <text class="team-stat-label">费用记录</text>
          </view>
        </view>

        <view class="member-list">
          <button v-for="m in membersOf(t.id)" :key="m.id" class="member-row" @click="openMemberMenu(m)">
            <view class="member-avatar">{{ (m.name || '成员').slice(0, 1) }}</view>
            <view class="member-main">
              <view class="member-name-row">
                <text class="member-name">{{ m.name }}</text>
                <text v-if="m.isOwner" class="badge owner">负责人</text>
                <text v-else-if="m.me" class="badge me">我</text>
                <text v-else-if="m.claimed" class="badge claimed">已认领</text>
                <text v-else class="badge pending">待认领</text>
              </view>
              <text class="member-meta">{{ m.isOwner ? '队伍负责人' : m.me ? '我的队员身份' : m.claimed ? '已绑定账号' : '尚未认领，点击可处理' }}</text>
            </view>
            <view class="member-tail">
              <text v-if="memberMoney(m) > 0" class="member-amount">¥{{ money(memberMoney(m)) }}</text>
              <text class="member-chevron app-chevron right"></text>
            </view>
          </button>
          <view v-if="!membersOf(t.id).length" class="member-empty">
            <view class="member-empty-mark">人</view>
            <view>
              <text class="member-empty-title">名单还是空的</text>
              <text class="member-empty-copy">添加队员姓名后，成员才能认领并填报费用。</text>
            </view>
          </view>
        </view>

        <view v-if="t.canAddMember || (isOwner && teamRows(t.id).length)" class="team-foot">
          <button v-if="t.canAddMember" class="team-foot-button primary" @click="openMemberCreate(t)">
            <text class="team-foot-plus">＋</text>
            <text>添加成员</text>
          </button>
          <button v-if="isOwner && teamRows(t.id).length" class="team-foot-button" @click="exportZip(t.id)">
            <text class="team-foot-mark">ZIP</text>
            <text>打包附件</text>
          </button>
        </view>
      </view>

      <EmptyState v-if="!data.teams.length" text="还没有队伍" btnText="新建队伍" @action="openTeamCreate" />
    </block>

    <text v-if="loading" class="loading-more">正在更新…</text>

    <ExpenseRowForm
      v-if="formOpen"
      :mode="formMode"
      :row="formRow"
      :team-id="formTeamId"
      :teams="data.teams"
      :members="data.members"
      :me="data.me"
      :code="projectCode"
      :categories="projectCategories"
      :initial-cat="formCat"
      :prefill="formPrefill"
      @close="formOpen = false"
      @saved="onRowSaved"
      @claim-lost="onClaimLost"
    />

    <view v-if="claimOpen" class="modal-mask" @click="claimOpen = false">
      <view class="modal claim-modal" @click.stop>
        <text class="modal-title">认领我的姓名</text>
        <text class="claim-dialog-tip">一个浏览器在同一项目只能认领一个姓名，认领后只可维护自己名下的记录。</text>
        <view v-for="t in data.teams" :key="t.id" class="claim-dialog-team">
          <text class="claim-team">{{ teamLabel(t.name) }}</text>
          <view class="chip-wrap">
            <text v-for="m in membersOf(t.id)" :key="m.id" class="claim-chip"
              :class="{ owner: m.isOwner, claimed: m.claimed, me: m.me }"
              @click="m.isOwner || m.claimed ? null : claimAndClose(m)">
              {{ m.name }}{{ m.isOwner ? ' · 负责人' : m.claimed ? ' · 已认领' : ' · 点击认领' }}
            </text>
          </view>
        </view>
        <text v-if="!data.members.length" class="empty-tip">负责人尚未添加成员名单。</text>
        <button class="btn btn-ghost modal-close" @click="claimOpen = false">关闭</button>
      </view>
    </view>

    <view v-if="inputOpen" class="modal-mask" @click="inputOpen = false">
      <view class="modal" @click.stop>
        <text class="modal-title">{{ inputTitle }}</text>
        <input v-model="inputValue" class="modal-input" :maxlength="inputMax" :placeholder="inputPlaceholder" />
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="inputOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="submitInput">确定</button>
        </view>
      </view>
    </view>
  </view>

  <view v-else class="empty">
    <view class="empty-text">{{ error || '加载中…' }}</view>
    <button v-if="error" class="btn btn-ghost retry" @click="load">重新加载</button>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { onLoad, onPullDownRefresh, onShow, onShareAppMessage } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { BASE_URL } from '../../../env.js';
import auth from '../../../utils/auth.js';
import { confirm, toast } from '../../../utils/guard.js';
import { downloadAndOpen } from '../../utils/download.js';
import {
  CATEGORIES, buildExpenseTemplate, expenseTemplateForm, expenseTemplateIssue, moneyForCategory, slotsForCategory,
} from '../../utils/expenseMeta.js';
import Tabs from '../../../components/Tabs.vue';
import EmptyState from '../../../components/EmptyState.vue';
import SectionHeading from '../../../components/SectionHeading.vue';
import StatusPill from '../../../components/StatusPill.vue';
import ExpenseRowCard from './components/ExpenseRowCard.vue';
import ExpenseRowForm from './components/ExpenseRowForm.vue';
import ExpenseTemplateEditor from './components/ExpenseTemplateEditor.vue';

const projectCategories = computed(() => data.value?.categories?.length ? data.value.categories : CATEGORIES);
const categoryOf = (key) => projectCategories.value.find((category) => category.key === key) || null;
const amountOfRow = (row) => moneyForCategory(categoryOf(row?.category), row?.data);
const categoryKey = (scope, key) => `${scope}:${key}`;
const isCategoryCollapsed = (scope, key) => collapsedCategoryKeys.value.includes(categoryKey(scope, key));
function toggleCategory(scope, key) {
  const target = categoryKey(scope, key);
  const list = collapsedCategoryKeys.value;
  collapsedCategoryKeys.value = list.includes(target)
    ? list.filter((item) => item !== target)
    : [...list, target];
}
function categoryMaterialState(category, rows) {
  const slots = slotsForCategory(category);
  if (!slots.length || !rows.length) return { label: '无需附件', tone: 'neutral' };
  const missing = rows.reduce((sum, row) => {
    const filled = new Set((row.atts || []).map((att) => att.slot));
    return sum + slots.filter((slot) => !filled.has(slot.key)).length;
  }, 0);
  return missing
    ? { label: `缺 ${missing} 项`, tone: 'warn' }
    : { label: '材料齐全', tone: 'ok' };
}
const TEAM_CATEGORIES = computed(() => projectCategories.value.filter((c) => c.key !== 'misc'));
const id = ref(null);
const code = ref('');
const data = ref(null);
const error = ref('');
const loading = ref(false);
const tab = ref('expense');
const claimOpen = ref(false);
const activeSubject = ref('proj');
const formOpen = ref(false);
const formMode = ref('create');
const formRow = ref(null);
const formTeamId = ref(0);
const formCat = ref('');
const formPrefill = ref(null);
const inputOpen = ref(false);
const inputTitle = ref('');
const inputValue = ref('');
const inputPlaceholder = ref('');
const inputMax = ref(30);
const inputKind = ref('');
const inputTeam = ref(null);
const inputMember = ref(null);
const managerQuery = ref('');
const managerHits = ref([]);
const templatePreset = ref('full');
const customTemplateCategories = ref([]);
const savingTemplate = ref(false);
const collapsedCategoryKeys = ref([]);

const projectCode = computed(() => data.value?.project?.code || code.value);
const role = computed(() => data.value?.me?.role || 'guest');
const isOwner = computed(() => role.value === 'owner');
const isMember = computed(() => role.value === 'member');
const myMember = computed(() => data.value?.me?.member || null);
const isOpen = computed(() => data.value?.project?.status === 'open');
const canEditTemplate = computed(() => (data.value?.rows?.length || 0) === 0);
const roleText = computed(() => (isOwner.value ? '负责人' : isMember.value ? '成员' : '只读访客'));
const projectTabs = computed(() => [
  { key: 'expense', label: '票据明细', badge: data.value?.rows?.length || 0 },
  { key: 'roster', label: '队伍名单' },
  { key: 'stats', label: '统计' },
  ...(isOwner.value ? [{ key: 'settings', label: '设置' }] : []),
]);
const projPayRows = computed(() => (data.value?.rows || []).filter((r) => r.team_id == null));
const activeTeam = computed(() => data.value?.teams.find((t) => Number(t.id) === Number(activeSubject.value)) || null);
const canAddProj = computed(() => isOwner.value || (isMember.value && isOpen.value));
const projPaneVisible = computed(() => isOwner.value || projPayRows.value.length > 0 || (isMember.value && isOpen.value));

const catAgg = computed(() => {
  const out = {};
  projectCategories.value.forEach((c) => { out[c.key] = { total: 0, count: 0 }; });
  for (const r of data.value?.rows || []) {
    out[r.category].total += amountOfRow(r);
    out[r.category].count++;
  }
  return out;
});
const grandTotal = computed(() => projectCategories.value.reduce((s, c) => s + catAgg.value[c.key].total, 0));
const projPayTotal = computed(() => projPayRows.value.reduce((s, r) => s + amountOfRow(r), 0));
const teamSummary = computed(() => (data.value?.teams || []).map((team) => {
  const rows = teamRows(team.id);
  return {
    ...team,
    rows: rows.length,
    members: membersOf(team.id).length,
    total: rows.reduce((sum, row) => sum + amountOfRow(row), 0),
  };
}));
const myTotal = computed(() => {
  if (!myMember.value) return 0;
  return (data.value?.rows || [])
    .filter((r) => String(r.owner_name) === String(myMember.value.name))
    .reduce((s, r) => s + amountOfRow(r), 0);
});
const viewTabs = computed(() => {
  const out = [];
  if (projPaneVisible.value) out.push({ key: 'proj', name: '全项目统一支付', sub: projPayRows.value.length + ' 条' });
  for (const t of data.value?.teams || []) {
    out.push({ key: String(t.id), name: teamLabel(t.name), sub: membersOf(t.id).length + ' 人' });
  }
  return out;
});

watch(() => data.value?.project, (project) => {
  if (!project) return;
  const template = expenseTemplateForm(project.template);
  templatePreset.value = template.preset;
  customTemplateCategories.value = template.categories;
}, { immediate: true });

watch(viewTabs, (tabs) => {
  if (tabs.length && !tabs.some((t) => t.key === activeSubject.value)) activeSubject.value = tabs[0].key;
}, { immediate: true });

const money = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v).toFixed(2) : '0.00');
const teamLabel = (name) => {
  const value = String(name || '');
  return value.endsWith('队') ? value : value + '队';
};
const teamNameOf = (tid) => data.value?.teams.find((t) => Number(t.id) === Number(tid))?.name || '未知';
const membersOf = (tid) => (data.value?.members || []).filter((m) => Number(m.team_id) === Number(tid));
const claimedCount = (tid) => membersOf(tid).filter((m) => m.claimed).length;
const teamRows = (tid) => (data.value?.rows || []).filter((r) => Number(r.team_id) === Number(tid));
const categoryRows = (teamId, cat) => (teamId === 0 ? projPayRows.value : teamRows(teamId)).filter((r) => r.category === cat);
const projCategoryRows = (cat) => categoryRows(0, cat);
const teamCategoryRows = (tid, cat) => categoryRows(tid, cat);
const projectVisibleCategories = computed(() => projectCategories.value.filter((c) => projCategoryRows(c.key).length));
const activeTeamCategories = computed(() => activeTeam.value
  ? TEAM_CATEGORIES.value.filter((c) => teamCategoryRows(activeTeam.value.id, c.key).length)
  : []);
const categoryTotal = (teamId, cat) => categoryRows(teamId, cat).reduce((s, r) => s + amountOfRow(r), 0);
const projCategoryTotal = (cat) => categoryTotal(0, cat);
const teamCategoryTotal = (tid, cat) => categoryTotal(tid, cat);
const memberMoney = (m) => (data.value?.rows || [])
  .filter((r) => String(r.owner_name) === String(m.name))
  .reduce((s, r) => s + amountOfRow(r), 0);

const canAddTeam = (team) => isOwner.value || (isMember.value && isOpen.value && Number(myMember.value?.team_id) === Number(team.id));
const canEditRow = (row) => row.team_id != null &&
  (isOwner.value || (isMember.value && isOpen.value && String(row.owner_name) === String(myMember.value?.name || '')));
const canEditProjRow = (row) => isOwner.value ||
  (isMember.value && isOpen.value && String(row.owner_name) === String(myMember.value?.name || ''));

function rememberProject(name) {
  try {
    const key = 'expense_recent';
    const old = uni.getStorageSync(key) || [];
    const list = (Array.isArray(old) ? old : []).filter((x) => x && String(x.code) !== String(projectCode.value));
    list.unshift({ code: projectCode.value, name: String(name || projectCode.value).slice(0, 40), ts: Date.now() });
    uni.setStorageSync(key, list.slice(0, 8));
  } catch (e) { /* storage unavailable */ }
}

async function load() {
  if (!code.value && !id.value) return;
  loading.value = true;
  error.value = '';
  try {
    const res = code.value ? await api.expenseOpen(code.value) : await api.expenseDetail(id.value);
    data.value = res;
    code.value = res.project.code;
    rememberProject(res.project.name);
    uni.setNavigationBarTitle({ title: res.project.name || '报销项目' });
    if (res.me.role === 'guest' && api.expenseClaimTok(code.value)) {
      api.expenseClearClaim(code.value);
      toast('身份已失效，请重新认领');
    }
  } catch (e) {
    if (!data.value) error.value = e.message || '加载失败';
    else toast('刷新失败：' + (e.message || '网络错误'));
  } finally {
    loading.value = false;
  }
}

function onClaimLost() {
  api.expenseClearClaim(projectCode.value);
  load();
}

async function claim(m) {
  if (m.isOwner || m.claimed) return;
  try {
    const res = await api.expenseClaim(projectCode.value, m.name);
    api.expenseSaveClaim(projectCode.value, res.token);
    toast(res.switchedFrom ? '已换领为「' + m.name + '」' : '你好，' + m.name + '，现在可以填报了', 'success');
    await load();
  } catch (e) {
    if (e.status === 409) load();
  }
}

async function claimAndClose(m) {
  await claim(m);
  claimOpen.value = false;
}

async function releaseClaim() {
  if (!myMember.value) return;
  if (!(await confirm('放弃认领「' + myMember.value.name + '」后将回到只读访客，确定吗？', '放弃认领'))) return;
  try {
    await api.expenseRelease(projectCode.value);
    api.expenseClearClaim(projectCode.value);
    toast('已放弃认领', 'success');
    await load();
  } catch (e) { /* request already shows error */ }
}

function openCreate(teamId, cat) {
  formMode.value = 'create';
  formRow.value = null;
  formTeamId.value = Number(teamId);
  formCat.value = cat || '';
  formPrefill.value = null;
  formOpen.value = true;
}

function openEdit(row) {
  formMode.value = 'edit';
  formRow.value = row;
  formTeamId.value = row.team_id == null ? 0 : Number(row.team_id);
  formCat.value = row.category;
  formPrefill.value = null;
  formOpen.value = true;
}

function openPrefill(e) {
  formMode.value = 'edit';
  formRow.value = e.row;
  formTeamId.value = e.row.team_id == null ? 0 : Number(e.row.team_id);
  formCat.value = e.row.category;
  formPrefill.value = { fields: e.fields || {}, extra: e.extra || [] };
  formOpen.value = true;
}

async function onRowSaved() {
  formOpen.value = false;
  await load();
}

function copyInvite() {
  const link = BASE_URL + '/expense/' + encodeURIComponent(projectCode.value);
  uni.setClipboardData({
    data: '报销项目：' + data.value.project.name + '\n邀请码：' + projectCode.value + '\n网页填报：' + link,
    success: () => toast('邀请信息已复制', 'success'),
  });
}

function openInput(kind, title, value, placeholder, max) {
  inputKind.value = kind;
  inputTitle.value = title;
  inputValue.value = value || '';
  inputPlaceholder.value = placeholder || '请输入';
  inputMax.value = max || 30;
  inputOpen.value = true;
}

function openTeamCreate() {
  if (!isOwner.value) return;
  inputTeam.value = null;
  openInput('team-create', '新建队伍', '', '队伍名称，如：电赛一队', 30);
}

function openSelfTeamCreate() {
  if (!auth.token) return toast('请先登录后再创建小队');
  inputTeam.value = null;
  openInput('team-self-create', '自建小队', '', '小队名称，如：算法一队', 30);
}

function openTeamRename(t) {
  inputTeam.value = t;
  openInput('team-rename', '修改队伍名称', t.name, '队伍名称', 30);
}

function openMemberCreate(t) {
  inputTeam.value = t;
  openInput('member-create', '添加队员到「' + t.name + '」', '', '成员姓名（项目内不可重名）', 20);
}

async function submitInput() {
  const value = String(inputValue.value || '').trim();
  if (!value) return toast('内容不能为空');
  try {
    if (inputKind.value === 'team-create') {
      await api.expenseTeamAdd(data.value.project.id, { name: value });
    } else if (inputKind.value === 'team-self-create') {
      await api.expenseSelfTeamAdd(projectCode.value, { name: value });
    } else if (inputKind.value === 'team-rename') {
      await api.expenseTeamRename(inputTeam.value.id, { name: value });
    } else if (inputKind.value === 'member-create') {
      await api.expenseMemberAdd(data.value.project.id, inputTeam.value.id, { name: value });
    } else if (inputKind.value === 'member-rename') {
      await api.expenseMemberPatch(inputMember.value.id, { name: value });
    }
    inputOpen.value = false;
    toast('已保存', 'success');
    await load();
  } catch (e) { /* request already shows error */ }
}

async function onAllowMemberTeams(e) {
  try {
    await api.expensePatch(data.value.project.id, { allow_member_teams: !!e.detail.value });
    toast(e.detail.value ? '已允许组员自建小队' : '已关闭组员自建小队', 'success');
    await load();
  } catch (err) { /* request already shows error */ }
}

async function saveTemplate() {
  const issue = expenseTemplateIssue(templatePreset.value, customTemplateCategories.value);
  if (issue) return toast(issue);
  savingTemplate.value = true;
  try {
    await api.expensePatch(data.value.project.id, {
      template: buildExpenseTemplate(templatePreset.value, customTemplateCategories.value),
    });
    toast('报销模板已保存', 'success');
    await load();
  } catch (e) { /* request already shows error */ } finally {
    savingTemplate.value = false;
  }
}

async function searchManagers() {
  const q = managerQuery.value.trim();
  if (!q) return;
  try {
    const res = await api.expenseUserSearch(q, data.value.project.id);
    managerHits.value = res.users || [];
    if (!managerHits.value.length) toast('未找到可添加的用户');
  } catch (err) { /* handled */ }
}

async function addManager(user) {
  try {
    await api.expenseManagerAdd(data.value.project.id, user.id);
    managerQuery.value = '';
    managerHits.value = [];
    toast('已添加项目负责人', 'success');
    await load();
  } catch (err) { /* handled */ }
}

async function removeManager(manager) {
  if (manager.is_primary) return;
  if (!(await confirm('移除项目负责人「' + (manager.display_name || manager.nickname || manager.username) + '」？', '移除负责人'))) return;
  try {
    await api.expenseManagerRemove(data.value.project.id, manager.id);
    toast('已移除项目负责人', 'success');
    await load();
  } catch (err) { /* handled */ }
}

async function deleteTeam(t) {
  const n = teamRows(t.id).length;
  if (!(await confirm('删除「' + t.name + '」将同时删除其成员、' + n + ' 条记录和附件原件，不可恢复。', '删除队伍'))) return;
  try {
    await api.expenseTeamRemove(t.id);
    toast('队伍已删除', 'success');
    await load();
  } catch (e) { /* handled */ }
}

function openMemberMenu(m) {
  if (!isOwner.value) return;
  const items = [];
  const actions = [];
  items.push(m.isOwner ? '取消负责人本人标记' : '标记为负责人本人');
  actions.push('owner');
  if (m.claimed && !m.isOwner) {
    items.push('重置认领');
    actions.push('reset');
  }
  items.push('改名（记录同步）');
  actions.push('rename');
  if (data.value.teams.length > 1) {
    items.push('转到其他队伍');
    actions.push('move');
  }
  items.push('移出名单（删除其记录）');
  actions.push('delete');
  uni.showActionSheet({
    itemList: items,
    success: async (res) => {
      const action = actions[res.tapIndex];
      if (action === 'owner') await toggleOwner(m);
      else if (action === 'reset') await resetMember(m);
      else if (action === 'rename') {
        inputMember.value = m;
        openInput('member-rename', '修改成员姓名', m.name, '姓名', 20);
      } else if (action === 'move') moveMember(m);
      else if (action === 'delete') removeMember(m);
    },
  });
}

async function toggleOwner(m) {
  const next = !m.isOwner;
  if (!(await confirm(next ? '标记后该姓名由负责人登录占用，队员不可认领。' : '取消标记后该姓名可被队员重新认领。', next ? '标记负责人本人' : '取消标记'))) return;
  try {
    await api.expenseMemberPatch(m.id, { is_owner: next });
    toast('已更新', 'success');
    await load();
  } catch (e) { /* handled */ }
}

async function resetMember(m) {
  if (!(await confirm('重置后「' + m.name + '」需要重新认领，旧设备上的身份立即失效。', '重置认领'))) return;
  try {
    await api.expenseMemberReset(m.id);
    toast('认领已重置', 'success');
    await load();
  } catch (e) { /* handled */ }
}

function moveMember(m) {
  const teams = data.value.teams.filter((t) => Number(t.id) !== Number(m.team_id));
  if (!teams.length) return;
  uni.showActionSheet({
    itemList: teams.map((t) => teamLabel(t.name)),
    success: async (res) => {
      try {
        await api.expenseMemberPatch(m.id, { team_id: teams[res.tapIndex].id });
        toast('已转队', 'success');
        await load();
      } catch (e) { /* handled */ }
    },
  });
}

async function removeMember(m) {
  if (!(await confirm('移出「' + m.name + '」会删除其名下 ' + m.rowCount + ' 条记录和附件原件，不可恢复。', '移出成员'))) return;
  try {
    await api.expenseMemberRemove(m.id);
    toast('成员已移出', 'success');
    await load();
  } catch (e) { /* handled */ }
}

async function toggleStatus() {
  const next = isOpen.value ? 'closed' : 'open';
  if (!(await confirm(next === 'closed' ? '截止后成员只能查看，不能继续填报。' : '重新开放后成员可继续填报。', next === 'closed' ? '截止填报' : '重新开放'))) return;
  try {
    await api.expensePatch(data.value.project.id, { status: next });
    toast(next === 'closed' ? '已截止填报' : '已重新开放', 'success');
    await load();
  } catch (e) { /* handled */ }
}

async function deleteProject() {
  if (!(await confirm('删除项目「' + data.value.project.name + '」会清除全部队伍、名单、费用记录和附件原件，不可恢复。', '删除报销项目'))) return;
  try {
    await api.expenseDelete(data.value.project.id);
    toast('项目已删除', 'success');
    setTimeout(() => uni.redirectTo({ url: '/packageOps/pages/expense/list' }), 300);
  } catch (e) { /* handled */ }
}

async function exportExcel() {
  try {
    await downloadAndOpen(api.expenseXlsxUrl(projectCode.value), data.value.project.name + '-报销汇总.xlsx');
  } catch (e) { /* download helper shows error */ }
}

function exportZip(teamId) {
  uni.showLoading({ title: '打包下载中…', mask: true });
  uni.downloadFile({
    url: BASE_URL + api.expenseZipUrl(projectCode.value, teamId),
    success: (res) => {
      uni.hideLoading();
      if (res.statusCode !== 200) return toast('打包失败，可能暂无附件', 'none');
      uni.saveFile({
        tempFilePath: res.tempFilePath,
        success: () => toast('ZIP 已保存，可在微信文件中转发或打开', 'success'),
        fail: () => toast('ZIP 已下载，但保存失败', 'none'),
      });
    },
    fail: () => {
      uni.hideLoading();
      toast('下载失败，请检查网络或 downloadFile 域名配置', 'none');
    },
  });
}

onLoad((options) => {
  code.value = options.code ? decodeURIComponent(options.code) : '';
  id.value = options.id ? Number(options.id) : null;
  if (!code.value && !id.value) error.value = '缺少报销项目邀请码，请从报销整理页重新进入。';
});

onShow(() => {
  if (code.value || id.value) load();
});
onPullDownRefresh(async () => {
  if (code.value || id.value) await load();
  uni.stopPullDownRefresh();
});

onShareAppMessage(() => ({
  title: data.value ? data.value.project.name + ' · 报销整理' : '报销整理',
  path: '/packageOps/pages/expense/detail?code=' + encodeURIComponent(projectCode.value),
}));
</script>

<style lang="scss" scoped>
.project-head { overflow: hidden; }
.head-top, .head-main, .head-actions, .pane-head, .manage-head, .identity-line, .team-head, .team-actions, .team-foot { display: flex; align-items: center; }
.head-top { justify-content: space-between; gap: 16rpx; }
.head-main { flex: 1; min-width: 0; gap: 12rpx; flex-wrap: wrap; }
.project-name { font-size: 34rpx; line-height: 1.35; font-weight: 800; color: #0f172a; }
.role-badge { flex-shrink: 0; border-radius: 24rpx; padding: 6rpx 16rpx; background: #eff6ff; color: #2563eb; font-size: 22rpx; }
.project-event, .project-meta { display: block; margin-top: 8rpx; color: #64748b; font-size: 23rpx; }
.total-card { margin-top: 22rpx; border-radius: 18rpx; padding: 22rpx 24rpx; background: linear-gradient(135deg, #1d4ed8, #2563eb); display: flex; align-items: center; justify-content: space-between; }
.total-label { color: #dbeafe; font-size: 25rpx; }
.total-num { color: #fff; font-size: 44rpx; font-weight: 800; }
.stat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10rpx; margin-top: 16rpx; }
.stat-item { background: #f8fafc; border-radius: 12rpx; padding: 12rpx 10rpx; min-width: 0; }
.stat-name, .stat-count { display: block; color: #64748b; font-size: 19rpx; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.stat-value { display: block; color: #0f172a; font-size: 24rpx; font-weight: 700; }
.stat-count { color: #94a3b8; }
.head-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; margin-top: 20rpx; }
.head-actions .mini-action { width: 100%; }
.mini-action { margin: 0; min-height: 72rpx; line-height: 72rpx; padding: 0 22rpx; border-radius: 36rpx; background: #f1f5f9; color: #475569; font-size: 24rpx; }
.mini-action.primary { background: #2563eb; color: #fff; }
.mini-action.danger { background: #fee2e2; color: #dc2626; }
.identity-card { border-color: #bfdbfe; }
.identity-line { flex-wrap: wrap; gap: 8rpx; }
.status-dot { width: 12rpx; height: 12rpx; border-radius: 50%; background: #cbd5e1; flex-shrink: 0; }
.status-dot.ok { background: #22c55e; }
.identity-strong { font-size: 28rpx; font-weight: 800; color: #1e293b; }
.identity-text { color: #475569; font-size: 23rpx; }
.identity-sub { display: block; margin-top: 10rpx; color: #64748b; font-size: 22rpx; line-height: 1.65; }
.claim-title { display: block; font-size: 29rpx; font-weight: 800; color: #1e293b; }
.claim-open { width: 100%; margin-top: 14rpx; }
.claim-group { margin-top: 18rpx; }
.claim-team { display: block; color: #64748b; font-size: 22rpx; margin-bottom: 8rpx; }
.chip-wrap { display: flex; flex-wrap: wrap; gap: 10rpx; }
.claim-chip { border-radius: 12rpx; padding: 9rpx 14rpx; background: #eff6ff; color: #1d4ed8; border: 1rpx solid #bfdbfe; font-size: 22rpx; }
.claim-chip.owner { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
.claim-chip.claimed { background: #f1f5f9; color: #94a3b8; border-color: #e2e8f0; }
.subject-tabs { white-space: nowrap; margin: 16rpx -24rpx 8rpx; }
.subject-inner { display: inline-flex; gap: 12rpx; padding: 4rpx 24rpx 12rpx; }
.subject-tab { display: inline-flex; flex-direction: column; min-width: 180rpx; border-radius: 16rpx; padding: 14rpx 18rpx; background: #fff; border: 1rpx solid #e2e8f0; color: #475569; font-size: 24rpx; }
.subject-tab.on { background: #eff6ff; border-color: #2563eb; color: #1d4ed8; font-weight: 700; }
.subject-count { color: #94a3b8; font-size: 20rpx; font-weight: 400; }
.pane-head { justify-content: space-between; gap: 18rpx; align-items: flex-start; flex-wrap: wrap; }
.pane-title { display: block; font-size: 30rpx; font-weight: 800; color: #1e293b; }
.pane-sub { display: block; margin-top: 6rpx; color: #64748b; font-size: 21rpx; line-height: 1.55; }
.pane-actions { display: flex; flex-direction: row; flex-wrap: wrap; gap: 10rpx; }
.project-pane { border-color: #fcd34d; }
.summary-stats { grid-template-columns: repeat(2, 1fr); }
.category-card { border: 1rpx solid #e2e8f0; border-radius: 16rpx; padding: 16rpx; margin-top: 16rpx; background: #fff; }
.category-head { display: flex; align-items: center; gap: 12rpx; }
.category-name { flex: 1; font-size: 26rpx; font-weight: 700; color: #334155; }
.category-sum { color: #dc2626; font-size: 23rpx; font-weight: 700; }
.category-add { display: inline-flex; align-items: center; justify-content: center; width: 64rpx; height: 64rpx; color: #2563eb; font-size: 40rpx; line-height: 1; border-radius: 50%; background: #eff6ff; }
.manage-card { border-color: #bfdbfe; }
.manage-head { justify-content: space-between; gap: 16rpx; }
.manage-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10rpx; margin-top: 16rpx; }
.manage-actions .mini-action { width: 100%; }
.setting-block { margin-top: 20rpx; padding-top: 20rpx; border-top: 1rpx solid #f1f5f9; }
.template-head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.template-tags { display: flex; flex-wrap: wrap; gap: 8rpx; margin-top: 12rpx; }
.template-save { width: 100%; margin-top: 16rpx; }
.switch-row { display: flex; align-items: center; justify-content: space-between; gap: 20rpx; margin-top: 20rpx; padding: 18rpx 0; border-top: 1rpx solid #f1f5f9; }
.setting-name { display: block; color: #334155; font-size: 25rpx; font-weight: 700; }
.manager-list { margin-top: 14rpx; }
.manager-row, .approver-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; padding: 14rpx 0; border-bottom: 1rpx solid #f1f5f9; }
.approver-main { display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.approver-name { color: #1e293b; font-size: 25rpx; }
.approver-role { color: #94a3b8; font-size: 21rpx; }
.approver-add { margin-top: 16rpx; display: flex; flex-direction: column; gap: 12rpx; }
.roster-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; }
.team-foot { flex-wrap: wrap; gap: 10rpx; margin-top: 16rpx; }
.team-head { justify-content: space-between; align-items: flex-start; gap: 12rpx; }
.team-name { display: block; font-size: 30rpx; font-weight: 800; color: #1e293b; }
.team-sub { display: block; color: #64748b; font-size: 22rpx; margin-top: 4rpx; }
.team-actions { gap: 16rpx; flex-shrink: 0; }
.text-action { color: #2563eb; font-size: 23rpx; }
.text-action.danger { color: #dc2626; }
.member-wrap { margin-top: 18rpx; }
.member-chip { display: inline-flex; align-items: center; gap: 7rpx; min-height: 68rpx; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 22rpx; padding: 8rpx 14rpx; color: #64748b; font-size: 23rpx; }
.member-chip.claimed { color: #334155; }
.badge { font-size: 18rpx; border-radius: 8rpx; padding: 2rpx 7rpx; background: #e2e8f0; color: #64748b; }
.badge.owner { background: #fee2e2; color: #b91c1c; }
.badge.me { background: #dcfce7; color: #166534; }
.badge.amount { background: #fef3c7; color: #b45309; }
.empty-tip { color: #94a3b8; font-size: 22rpx; line-height: 1.6; }
.loading-more { display: block; text-align: center; color: #94a3b8; font-size: 22rpx; padding: 12rpx 0 30rpx; }
.modal-mask { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.48); z-index: 300; display: flex; align-items: center; justify-content: center; padding: 48rpx; }
.modal { width: 100%; background: #fff; border-radius: 24rpx; padding: 34rpx; }
.claim-modal { max-height: 76vh; overflow-y: auto; }
.modal-title { display: block; text-align: center; font-size: 30rpx; font-weight: 800; margin-bottom: 22rpx; }
.claim-dialog-tip { display: block; color: #64748b; font-size: 22rpx; line-height: 1.65; margin-bottom: 16rpx; }
.claim-dialog-team { padding: 16rpx 0; border-top: 1rpx dashed #e2e8f0; }
.modal-close { width: 100%; height: 76rpx; margin-top: 20rpx; font-size: 25rpx; }
.modal-input { height: 88rpx; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 0 22rpx; font-size: 29rpx; }
.modal-actions { display: flex; gap: 18rpx; margin-top: 24rpx; }
.modal-btn { flex: 1; height: 80rpx; font-size: 27rpx; }
.retry { margin-top: 20rpx; padding: 0 36rpx; }

/* v3 expense detail */
.project-head { padding: 22rpx; }
.head-top { align-items: flex-start; }
.head-main { gap: 10rpx; }
.project-name { color: #172033; font-size: 31rpx; }
.project-event, .project-meta { margin-top: 7rpx; color: #687386; font-size: 20rpx; }
.total-panel {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20rpx;
  margin-top: 18rpx;
  padding: 20rpx;
  border: 1rpx solid #dfe4eb;
  border-radius: 14rpx;
  background: #172033;
}
.total-label { display: block; color: rgba(255, 255, 255, 0.64); font-size: 20rpx; }
.total-num { display: block; margin-top: 4rpx; color: #ffffff; font-size: 46rpx; font-weight: 800; line-height: 1.15; letter-spacing: 0; }
.total-metrics { display: flex; flex-direction: column; align-items: flex-end; gap: 4rpx; color: rgba(255, 255, 255, 0.62); font-size: 18rpx; }
.head-actions { margin-top: 14rpx; }
.head-actions .btn { width: 100%; height: 68rpx; min-height: 68rpx; }
.identity-card { border-color: #e2e7ee; background: #ffffff; }
.identity-strong { color: #172033; font-size: 26rpx; }
.identity-text, .identity-sub { color: #687386; font-size: 21rpx; }
.claim-title { color: #172033; font-size: 27rpx; }
.claim-open { min-height: 72rpx; height: 72rpx; }
.subject-tabs { margin: 14rpx -28rpx 8rpx; }
.subject-inner { gap: 10rpx; padding: 3rpx 28rpx 10rpx; }
.subject-tab { min-width: 190rpx; padding: 13rpx 16rpx; border-color: #e2e7ee; border-radius: 12rpx; font-size: 22rpx; }
.subject-tab.on { border-color: #91ade8; background: #eaf0ff; color: #1f4eaa; }
.subject-count { margin-top: 2rpx; font-size: 18rpx; }
.pane-head { gap: 14rpx; }
.pane-title { color: #172033; font-size: 28rpx; }
.pane-sub { color: #687386; font-size: 20rpx; }
.pane-actions { gap: 8rpx; }
.project-pane { border-color: #e2e7ee; }
.category-card { margin-top: 12rpx; padding: 14rpx; border-color: #e2e7ee; border-radius: 13rpx; background: #f8fafc; }
.category-name { color: #303a4b; font-size: 24rpx; }
.category-sum { color: #172033; font-size: 21rpx; }
.category-add {
  width: auto;
  height: 54rpx;
  min-height: 54rpx;
  margin: 0;
  padding: 0 15rpx;
  border: 1rpx solid #d7dfeb;
  border-radius: 9rpx;
  background: #ffffff;
  color: #244f9e;
  font-size: 20rpx;
  font-weight: 650;
  line-height: 54rpx;
}
.category-add::after { border: 0; }
.summary-stats { gap: 10rpx; margin-top: 0; }
.stat-item { padding: 14rpx; border: 1rpx solid #e2e7ee; background: #ffffff; }
.stat-name { color: #687386; font-size: 18rpx; }
.stat-value { color: #172033; font-size: 25rpx; }
.stat-count { color: #8a94a3; font-size: 18rpx; }
.manage-card { border-color: #e2e7ee; }
.setting-block, .switch-row { border-color: #edf0f4; }
.template-save { min-height: 68rpx; height: 68rpx; }
.manage-actions { gap: 9rpx; }
.manage-actions .mini-btn { width: 100%; }
.roster-head {
  flex-wrap: wrap;
  align-items: center;
  gap: 14rpx;
  padding: 22rpx;
}
.roster-heading {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 14rpx;
}
.roster-mark {
  display: flex;
  width: 56rpx;
  height: 56rpx;
  flex: 0 0 56rpx;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 21rpx;
  font-weight: 750;
}
.roster-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4rpx;
}
.roster-summary {
  color: #687386;
  font-size: 19rpx;
  line-height: 1.45;
}
.roster-create {
  display: inline-flex;
  min-height: 60rpx;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 5rpx;
  margin: 0;
  padding: 0 16rpx;
  border: 0;
  border-radius: 11rpx;
  background: #172033;
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}
.roster-create::after,
.team-action::after,
.member-row::after,
.team-foot-button::after {
  border: 0;
}
.roster-create-plus {
  font-size: 25rpx;
  font-weight: 500;
}
.roster-help {
  width: 100%;
  padding-top: 12rpx;
  border-top: 1rpx solid #edf0f4;
  color: #7b8492;
  font-size: 18rpx;
  line-height: 1.55;
}
.team-card .team-head {
  align-items: center;
}
.team-heading {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 12rpx;
}
.team-avatar {
  display: flex;
  width: 52rpx;
  height: 52rpx;
  flex: 0 0 52rpx;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #172033;
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 750;
}
.team-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4rpx;
}
.team-name {
  overflow: hidden;
  color: #172033;
  font-size: 27rpx;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.team-sub {
  overflow: hidden;
  color: #687386;
  font-size: 18rpx;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.team-actions {
  align-items: center;
  gap: 8rpx;
}
.team-action {
  display: inline-flex;
  min-width: 64rpx;
  height: 50rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0 12rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 9rpx;
  background: #f8fafc;
  color: #4f5a6c;
  font-size: 18rpx;
  font-weight: 650;
  line-height: 1;
}
.team-action.danger {
  border-color: #f0d8d5;
  background: #fdf6f5;
  color: #a33a35;
}
.team-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  overflow: hidden;
  margin-top: 16rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 12rpx;
  background: #f8fafc;
}
.team-stat {
  min-width: 0;
  padding: 12rpx 8rpx;
  border-left: 1rpx solid #e8ecf1;
  text-align: center;
}
.team-stat:first-child {
  border-left: 0;
}
.team-stat-value,
.team-stat-label {
  display: block;
}
.team-stat-value {
  color: #172033;
  font-size: 25rpx;
  font-weight: 750;
  line-height: 1.25;
}
.team-stat-value.warn {
  color: #b46b16;
}
.team-stat-label {
  margin-top: 3rpx;
  color: #7b8492;
  font-size: 17rpx;
}
.member-list {
  overflow: hidden;
  margin-top: 14rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 12rpx;
  background: #ffffff;
}
.member-row {
  display: flex;
  width: 100%;
  min-height: 78rpx;
  align-items: center;
  gap: 12rpx;
  margin: 0;
  padding: 12rpx 14rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #ffffff;
  line-height: 1.3;
  text-align: left;
}
.member-row:first-child {
  border-top: 0;
}
.member-avatar {
  display: flex;
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 18rpx;
  font-weight: 750;
}
.member-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3rpx;
}
.member-name-row {
  display: flex;
  min-width: 0;
  align-items: center;
  flex-wrap: wrap;
  gap: 6rpx;
}
.member-name {
  overflow: hidden;
  color: #283347;
  font-size: 21rpx;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.member-meta {
  color: #7b8492;
  font-size: 17rpx;
}
.member-tail {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 7rpx;
}
.member-amount {
  color: #b46b16;
  font-size: 19rpx;
  font-weight: 700;
}
.member-chevron {
  color: #a3abb7;
  font-size: 27rpx;
  line-height: 1;
}
.badge.claimed {
  background: #e8f4f0;
  color: #126b58;
}
.badge.pending {
  background: #fff1e4;
  color: #9d551c;
}
.member-empty {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 18rpx 14rpx;
}
.member-empty-mark {
  display: flex;
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #f1f4f7;
  color: #7b8492;
  font-size: 18rpx;
  font-weight: 700;
}
.member-empty-title,
.member-empty-copy {
  display: block;
}
.member-empty-title {
  color: #4f5a6c;
  font-size: 20rpx;
  font-weight: 700;
}
.member-empty-copy {
  margin-top: 3rpx;
  color: #8a94a3;
  font-size: 17rpx;
  line-height: 1.45;
}
.team-foot {
  display: flex;
  gap: 9rpx;
  margin-top: 14rpx;
  padding-top: 14rpx;
  border-top: 1rpx solid #edf0f4;
}
.team-foot-button {
  display: flex;
  min-width: 0;
  height: 62rpx;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 7rpx;
  margin: 0;
  padding: 0 12rpx;
  border: 1rpx solid #dce1e8;
  border-radius: 10rpx;
  background: #ffffff;
  color: #435065;
  font-size: 19rpx;
  font-weight: 680;
  line-height: 1;
}
.team-foot-button.primary {
  border-color: #172033;
  background: #172033;
  color: #ffffff;
}
.team-foot-plus {
  font-size: 23rpx;
  font-weight: 500;
}
.team-foot-mark {
  padding: 3rpx 5rpx;
  border-radius: 4rpx;
  background: #eef1f5;
  color: #687386;
  font-size: 13rpx;
  font-weight: 750;
}
.subject-tabs {
  margin: 12rpx -28rpx 6rpx;
  background: transparent;
}
.subject-inner {
  gap: 8rpx;
  padding: 2rpx 28rpx 9rpx;
}
.subject-tab {
  display: inline-flex;
  min-width: 0;
  flex-direction: row;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 14rpx;
  border-color: transparent;
  border-radius: 10rpx;
  background: #eef1f5;
  color: #5f6a7d;
  font-size: 20rpx;
  line-height: 1.35;
}
.subject-tab.on {
  border-color: #172033;
  background: #172033;
  color: #ffffff;
  font-weight: 700;
  box-shadow: 0 3rpx 10rpx rgba(23, 32, 51, 0.12);
}
.subject-count {
  margin-top: 0;
  color: #7b8492;
  font-size: 16rpx;
}
.subject-tab.on .subject-count {
  color: rgba(255, 255, 255, 0.62);
}
.pane-actions .mini-btn {
  min-height: 58rpx;
  height: 58rpx;
  line-height: 1.35;
}
.team-category-list {
  margin-top: 14rpx;
}
.category-card,
.category-card:first-child {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.category-card + .category-card {
  border-top: 1rpx solid #e5e9ef;
}
.category-head {
  display: flex;
  min-height: 76rpx;
  align-items: center;
  justify-content: space-between;
  gap: 10rpx;
  padding: 12rpx 1rpx;
}
.category-main,
.category-side {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8rpx;
}
.category-main {
  flex: 1;
}
.category-side {
  flex: 0 0 auto;
}
.category-toggle {
  flex: 0 0 auto;
  color: #8a94a3;
  font-size: 24rpx;
  line-height: 1;
  transition: transform 180ms cubic-bezier(0.2, 0, 0, 1);
}
.category-name {
  overflow: hidden;
  min-width: 0;
  color: #303a4b;
  font-size: 22rpx;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.category-count {
  flex: 0 0 auto;
  color: #8a94a3;
  font-size: 16rpx;
}
.category-sum {
  color: #172033;
  font-size: 20rpx;
  font-weight: 750;
  white-space: nowrap;
}
.category-material {
  padding: 3rpx 7rpx;
  border-radius: 5rpx;
  font-size: 14rpx;
  font-weight: 700;
  white-space: nowrap;
}
.category-material.ok {
  background: #e8f4f0;
  color: #126b58;
}
.category-material.warn {
  background: #fff1e4;
  color: #9d551c;
}
.category-material.neutral {
  background: #eef1f5;
  color: #687386;
}
.category-add {
  display: flex;
  width: 50rpx;
  height: 50rpx;
  min-height: 50rpx;
  flex: 0 0 50rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 9rpx;
  background: #172033;
  color: #ffffff;
  font-size: 25rpx;
  font-weight: 500;
  line-height: 1;
}
.category-body {
  padding: 0 0 12rpx;
}
.badge { font-size: 17rpx; }
.claim-modal { border-radius: 18rpx; }
.claim-dialog-tip { color: #687386; font-size: 20rpx; }
.claim-chip { border-radius: 9rpx; font-size: 20rpx; }
.modal { border: 1rpx solid #e2e7ee; border-radius: 18rpx; }
.modal-title { text-align: left; font-size: 28rpx; }
</style>
