<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  BarChart3,
  CalendarCheck2,
  ChevronRight,
  ClipboardList,
  FolderOpen,
  Link2,
  ListTodo,
  MessageSquare,
  Target,
  UserCog,
  UsersRound,
  Wrench,
} from '@lucide/vue';
import { api } from '../api.js';
import TeamProgress from './team/TeamProgress.vue';
import TeamPlanView from './team/TeamPlanView.vue';
import TeamChat from './team/TeamChat.vue';
import TeamFiles from './team/TeamFiles.vue';
import TeamDevices from './team/TeamDevices.vue';
import TeamMembers from './team/TeamMembers.vue';
import TeamAttendance from './team/TeamAttendance.vue';

const props = defineProps({ teamId: Number, myRole: String });
const route = useRoute();
const router = useRouter();

const detail = ref(null);
const loading = ref(false);
const active = ref('overview');
const teamSub = ref('members');
const overview = ref({ logs: [], checkin: null, attendance: null });

const sections = [
  { key: 'overview', label: '概览', icon: BarChart3 },
  { key: 'progress', label: '工作台', icon: ListTodo },
  { key: 'attendance', label: '考勤', icon: CalendarCheck2 },
  { key: 'team', label: '团队', icon: UsersRound },
  { key: 'plans', label: '备赛计划', icon: Target },
];

const teamSubSections = [
  { key: 'members', label: '成员与角色', icon: UserCog },
  { key: 'files', label: '资料共享', icon: FolderOpen },
  { key: 'chat', label: '群聊', icon: MessageSquare },
  { key: 'devices', label: '设备预约', icon: Wrench },
];

function sectionFromQuery() {
  const value = String(route.query.section || '');
  return sections.some((item) => item.key === value) ? value : 'overview';
}

watch(
  () => props.teamId,
  async (id) => {
    if (!id) return;
    active.value = sectionFromQuery();
    await load(id);
  },
  { immediate: true }
);

watch(() => route.query.section, () => { active.value = sectionFromQuery(); });

async function load(id) {
  loading.value = true;
  try {
    const [detailR, logsR, checkinR, attendanceR] = await Promise.allSettled([
      api.teamDetail(id),
      api.teamLogs(id, { limit: 6, meta: 1 }),
      api.teamCheckinMine(id),
      api.attendanceMy(id),
    ]);
    if (detailR.status !== 'fulfilled') throw detailR.reason;
    detail.value = detailR.value;
    overview.value = {
      logs: logsR.status === 'fulfilled' && Array.isArray(logsR.value) ? logsR.value : [],
      checkin: checkinR.status === 'fulfilled' ? checkinR.value : null,
      attendance: attendanceR.status === 'fulfilled' ? attendanceR.value : null,
    };
  } catch (e) {
    ElMessage.error(e.message || '小组信息加载失败');
  } finally {
    loading.value = false;
  }
}

function selectSection(key) {
  if (!sections.some((item) => item.key === key)) return;
  active.value = key;
  const query = { ...route.query };
  if (key === 'overview') delete query.section;
  else query.section = key;
  router.replace({ query }).catch(() => {});
}

const identityText = computed(() => {
  if (!detail.value) return '';
  if (detail.value.me?.is_owner) return '组长 · 全部管理权限';
  const roles = detail.value.me?.roles || [];
  return roles.length ? roles.map((r) => r.name).join('、') : (props.myRole || '成员');
});

const pendingTasks = computed(() => (detail.value?.tasks || []).filter((task) => task.status !== 'done'));
const pendingReports = computed(() => (overview.value.checkin?.dues || []).filter((item) => !item.log));
const attendanceToday = computed(() => overview.value.attendance?.today || []);
const attendancePending = computed(() => attendanceToday.value.filter((item) => item.status === 'can_checkin'));
const attendanceAbsent = computed(() => attendanceToday.value.some((item) => item.status === 'absent'));
const attendanceSummary = computed(() => {
  if (!overview.value.attendance?.policy?.active) return { value: '—', label: '未开启考勤' };
  if (!overview.value.attendance?.today_working) return { value: '休', label: '非工作日' };
  if (attendancePending.value.length) return { value: attendancePending.value.length, label: '待打卡' };
  if (attendanceAbsent.value) return { value: '!', label: '有缺勤' };
  return { value: '✓', label: '已完成' };
});

function stripHtml(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function shortTime(value) {
  return String(value || '').slice(5, 16);
}

async function copyInviteLink() {
  const code = detail.value?.team?.invite_code;
  if (!code) return;
  const link = `${location.origin}/team?join=${code}`;
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = link;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  ElMessage.success('邀请链接已复制');
}
</script>

<template>
  <div class="team-detail" v-loading="loading">
    <template v-if="detail">
      <section class="td-hero">
        <div class="td-hero-main">
          <span class="td-kicker">当前工作区</span>
          <h2>{{ detail.team.name }}</h2>
          <p v-if="detail.team.desc">{{ detail.team.desc }}</p>
          <div class="td-tags">
            <el-tag size="small" :type="detail.me?.is_owner ? 'warning' : 'success'" effect="plain">
              {{ identityText }}
            </el-tag>
            <el-tag size="small" type="info" effect="plain">{{ detail.members.length }} 名成员</el-tag>
            <el-tag size="small" type="info" effect="plain">{{ detail.roles.length }} 个角色</el-tag>
          </div>
        </div>
        <button type="button" class="td-invite" title="复制邀请链接" @click="copyInviteLink">
          <Link2 :size="17" />
          <span>
            <small>邀请码</small>
            <strong>{{ detail.team.invite_code }}</strong>
          </span>
          <span class="td-invite-action">复制链接</span>
        </button>
      </section>

      <nav class="td-sections" aria-label="小组模块">
        <button
          v-for="item in sections"
          :key="item.key"
          type="button"
          :class="{ active: active === item.key }"
          @click="selectSection(item.key)"
        >
          <component :is="item.icon" :size="17" />
          <span>{{ item.label }}</span>
        </button>
      </nav>

      <section v-if="active === 'overview'" class="td-overview">
        <div class="td-metrics">
          <button type="button" class="td-metric" @click="selectSection('progress')">
            <span class="td-metric-icon blue"><ClipboardList :size="19" /></span>
            <span><strong>{{ pendingTasks.length }}</strong><small>待处理任务</small></span>
          </button>
          <button type="button" class="td-metric" @click="selectSection('progress')">
            <span class="td-metric-icon amber"><ListTodo :size="19" /></span>
            <span><strong>{{ pendingReports.length }}</strong><small>待交汇报/打卡</small></span>
          </button>
          <button type="button" class="td-metric" @click="selectSection('attendance')">
            <span class="td-metric-icon green"><CalendarCheck2 :size="19" /></span>
            <span><strong>{{ attendanceSummary.value }}</strong><small>{{ attendanceSummary.label }}</small></span>
          </button>
          <button type="button" class="td-metric" @click="teamSub = 'members'; selectSection('team')">
            <span class="td-metric-icon coral"><UsersRound :size="19" /></span>
            <span><strong>{{ detail.members.length }}</strong><small>小组成员</small></span>
          </button>
        </div>

        <div class="td-overview-grid">
          <section class="td-block">
            <div class="td-block-head">
              <div><strong>常用入口</strong><small>完整网页端能力都在对应模块内</small></div>
            </div>
            <div class="td-quick-grid">
              <button type="button" @click="selectSection('progress')">
                <span class="quick-icon"><ListTodo :size="18" /></span>
                <span><strong>任务与汇报</strong><small>任务、周期打卡、周报、看板与导出</small></span>
                <ChevronRight :size="16" />
              </button>
              <button type="button" @click="selectSection('attendance')">
                <span class="quick-icon"><CalendarCheck2 :size="18" /></span>
                <span><strong>考勤</strong><small>我的考勤、请休假、统计与规则</small></span>
                <ChevronRight :size="16" />
              </button>
              <button type="button" @click="teamSub = 'members'; selectSection('team')">
                <span class="quick-icon"><UsersRound :size="18" /></span>
                <span><strong>团队资源</strong><small>成员、资料、群聊与设备</small></span>
                <ChevronRight :size="16" />
              </button>
              <button type="button" @click="selectSection('plans')">
                <span class="quick-icon"><Target :size="18" /></span>
                <span><strong>备赛计划</strong><small>部门任务、AI 计划与成员同步</small></span>
                <ChevronRight :size="16" />
              </button>
            </div>
          </section>

          <section class="td-block">
            <div class="td-block-head">
              <div><strong>最近动态</strong><small>团队最新进度汇报</small></div>
              <button type="button" class="td-link" @click="selectSection('progress')">查看全部</button>
            </div>
            <div v-if="overview.logs.length" class="td-activity">
              <button
                v-for="item in overview.logs.slice(0, 4)"
                :key="item.id"
                type="button"
                @click="selectSection('progress')"
              >
                <span class="td-avatar">{{ (item.nickname || '成').slice(0, 1) }}</span>
                <span class="td-activity-copy">
                  <strong>{{ item.nickname || '成员' }}</strong>
                  <small>{{ stripHtml(item.content) || '提交了进度汇报' }}</small>
                </span>
                <time>{{ shortTime(item.create_time) }}</time>
              </button>
            </div>
            <div v-else class="td-empty">还没有团队动态。</div>
          </section>
        </div>
      </section>

      <section v-else-if="active === 'progress'" class="td-module">
        <TeamProgress
          :team-id="detail.team.id"
          :me="detail.me"
          :perms="detail.perms"
          :members="detail.members"
          :tasks="detail.tasks"
        />
      </section>

      <section v-else-if="active === 'attendance'" class="td-module">
        <TeamAttendance
          :team-id="detail.team.id"
          :me="detail.me"
          :perms="detail.perms"
          :members="detail.members"
          :roles="detail.roles"
        />
      </section>

      <section v-else-if="active === 'team'" class="td-module">
        <nav class="td-subnav" aria-label="团队资源">
          <button
            v-for="item in teamSubSections"
            :key="item.key"
            type="button"
            :class="{ active: teamSub === item.key }"
            @click="teamSub = item.key"
          >
            <component :is="item.icon" :size="15" />
            <span>{{ item.label }}</span>
          </button>
        </nav>
        <TeamMembers
          v-if="teamSub === 'members'"
          :team-id="detail.team.id"
          :me="detail.me"
          :perms="detail.perms"
          :members="detail.members"
          :roles="detail.roles"
          @deleted="detail = null"
        />
        <TeamFiles
          v-else-if="teamSub === 'files'"
          :team-id="detail.team.id"
          :me="detail.me"
          :perms="detail.perms"
          :members="detail.members"
        />
        <TeamChat
          v-else-if="teamSub === 'chat'"
          :team-id="detail.team.id"
          :me="detail.me"
          :perms="detail.perms"
          :members="detail.members"
        />
        <TeamDevices
          v-else
          :team-id="detail.team.id"
          :me="detail.me"
          :perms="detail.perms"
          :devices="detail.devices"
          :members="detail.members"
        />
      </section>

      <section v-else-if="active === 'plans'" class="td-module">
        <TeamPlanView
          :team-id="detail.team.id"
          :me="detail.me"
          :roles="detail.roles"
          :perms="detail.perms"
        />
      </section>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.team-detail {
  min-height: 420px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--card-bg);
}
.td-hero {
  display: flex; align-items: center; justify-content: space-between; gap: 22px;
  padding: 20px 22px; border-bottom: 1px solid var(--border); background: #172033; color: #fff;
}
.td-hero-main { min-width: 0; }
.td-kicker { color: rgba(255,255,255,.45); font-size: 10px; font-weight: 800; letter-spacing: .08em; }
.td-hero h2 { margin: 5px 0 3px; color: #fff; font-size: 24px; line-height: 1.3; }
.td-hero p { margin: 0 0 10px; color: rgba(255,255,255,.62); font-size: 12px; line-height: 1.5; }
.td-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.td-invite {
  display: flex; min-width: 200px; align-items: center; gap: 10px; padding: 11px 12px;
  border: 1px solid rgba(255,255,255,.16); border-radius: 11px; background: rgba(255,255,255,.07);
  color: #fff; text-align: left; cursor: pointer;
}
.td-invite:hover { background: rgba(255,255,255,.12); }
.td-invite > span:not(.td-invite-action) { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.td-invite small { color: rgba(255,255,255,.48); font-size: 9px; }
.td-invite strong { font-size: 13px; letter-spacing: .04em; }
.td-invite-action { color: #9fe3c4; font-size: 10px; font-weight: 700; }
.td-sections { display: flex; gap: 4px; overflow-x: auto; padding: 8px 12px; border-bottom: 1px solid var(--border); background: var(--card-bg); }
.td-sections button {
  display: inline-flex; height: 38px; flex: 0 0 auto; align-items: center; gap: 6px; padding: 0 13px;
  border: 0; border-radius: 9px; background: transparent; color: var(--text-2); font: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer;
}
.td-sections button:hover { background: var(--surface-3); color: var(--text); }
.td-sections button.active { background: #172033; color: #fff; }
.td-overview, .td-module { padding: 18px; }
.td-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.td-metric {
  display: flex; min-width: 0; align-items: center; gap: 10px; padding: 13px; border: 1px solid var(--border);
  border-radius: 12px; background: var(--surface-3); color: var(--text); text-align: left; cursor: pointer;
}
.td-metric:hover { border-color: var(--border-2); background: var(--card-bg); }
.td-metric-icon {
  display: inline-flex; width: 36px; height: 36px; flex: 0 0 36px; align-items: center; justify-content: center; border-radius: 10px;
}
.td-metric-icon.blue { background: #edf2ff; color: #244f9e; }
.td-metric-icon.amber { background: #fff3df; color: #9d551c; }
.td-metric-icon.green { background: #e7f4ef; color: #16836b; }
.td-metric-icon.coral { background: #fff0ec; color: #b14d3d; }
.td-metric > span:last-child { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.td-metric strong { font-size: 19px; line-height: 1.2; }
.td-metric small { color: var(--text-2); font-size: 10px; }
.td-overview-grid { display: grid; grid-template-columns: 1.15fr .85fr; gap: 12px; margin-top: 12px; }
.td-block { min-width: 0; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--card-bg); }
.td-block-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.td-block-head div { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.td-block-head strong { font-size: 13px; }
.td-block-head small { color: var(--text-3); font-size: 10px; }
.td-link { border: 0; background: transparent; color: var(--web-blue); font: inherit; font-size: 11px; font-weight: 700; cursor: pointer; }
.td-quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.td-quick-grid > button {
  display: flex; min-width: 0; align-items: center; gap: 9px; padding: 11px; border: 1px solid var(--border);
  border-radius: 10px; background: var(--surface-3); color: var(--text); text-align: left; cursor: pointer;
}
.td-quick-grid > button:hover { border-color: var(--border-2); background: var(--card-bg); }
.quick-icon {
  display: inline-flex; width: 32px; height: 32px; flex: 0 0 32px; align-items: center; justify-content: center;
  border-radius: 9px; background: var(--card-bg); color: var(--web-blue);
}
.td-quick-grid > button > span:nth-child(2) { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.td-quick-grid strong { font-size: 11.5px; }
.td-quick-grid small { overflow: hidden; color: var(--text-3); font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.td-quick-grid > button > svg { color: var(--text-3); }
.td-activity { display: flex; flex-direction: column; }
.td-activity > button {
  display: flex; width: 100%; align-items: center; gap: 9px; padding: 9px 0; border: 0; border-top: 1px solid var(--border);
  background: transparent; color: var(--text); text-align: left; cursor: pointer;
}
.td-activity > button:first-child { border-top: 0; }
.td-avatar {
  display: inline-flex; width: 30px; height: 30px; flex: 0 0 30px; align-items: center; justify-content: center;
  border-radius: 50%; background: #edf2ff; color: #244f9e; font-size: 10px; font-weight: 780;
}
.td-activity-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.td-activity-copy strong { font-size: 11px; }
.td-activity-copy small { overflow: hidden; color: var(--text-2); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.td-activity time { flex: 0 0 auto; color: var(--text-3); font-size: 9px; }
.td-empty { padding: 26px 12px; color: var(--text-3); font-size: 11px; text-align: center; }
.td-subnav {
  display: flex; gap: 5px; overflow-x: auto; margin-bottom: 14px; padding: 4px; border-radius: 11px; background: var(--surface-2);
}
.td-subnav button {
  display: inline-flex; height: 34px; flex: 1 0 auto; align-items: center; justify-content: center; gap: 6px; padding: 0 12px;
  border: 0; border-radius: 8px; background: transparent; color: var(--text-2); font: inherit; font-size: 11px; font-weight: 650; cursor: pointer;
}
.td-subnav button.active { background: var(--card-bg); color: var(--text); box-shadow: 0 1px 4px rgba(23,32,51,.08); }
@media (max-width: 900px) {
  .td-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .td-overview-grid { grid-template-columns: 1fr; }
}
@media (max-width: 767px) {
  .team-detail { border-radius: 14px; }
  .td-hero { align-items: stretch; flex-direction: column; padding: 18px; }
  .td-hero h2 { font-size: 21px; }
  .td-invite { min-width: 0; }
  .td-sections { gap: 2px; padding-inline: 8px; }
  .td-sections button {
    min-width: 0;
    flex: 1 1 0;
    gap: 3px;
    padding: 0 4px;
    font-size: 10.5px;
  }
  .td-sections button svg { width: 14px; height: 14px; }
  .td-overview, .td-module { padding: 14px; }
  .td-quick-grid { grid-template-columns: 1fr; }
}
</style>
