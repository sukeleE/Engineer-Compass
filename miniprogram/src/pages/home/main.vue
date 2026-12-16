<template>
  <view class="v2-page custom-nav">
    <AppHeader title="首页" :inline-actions="true" :message-first="true">
      <template #copy-extra>
        <view class="home-greeting">{{ greeting }}，{{ displayName }}</view>
      </template>
      <template #action>
        <button class="home-header-action" @click="loggedIn ? openPlan() : goLogin()">
          {{ loggedIn ? '看计划' : '登录' }}
        </button>
      </template>
    </AppHeader>

    <view v-if="!loggedIn" class="home-login">
      <view class="home-login-copy">
        <view class="home-login-title">登录后同步你的备赛进度</view>
        <view class="home-login-text">今日任务、竞赛节点和团队动态会汇总到这里。</view>
      </view>
      <button class="v2-button v2-button-primary" @click="goLogin">登录</button>
    </view>

    <view v-else class="home-command">
      <view class="home-command-head">
        <text class="home-command-kicker">本周作战</text>
        <StatusPill
          :label="taskTotal ? `完成 ${taskDone}/${taskTotal}` : '等待安排'"
          tone="orange"
          dot
        />
      </view>
      <view class="home-command-main">
        <view class="home-countdown">
          <text class="home-countdown-number">{{ deadlineDays === null ? '--' : deadlineDays }}</text>
          <text class="home-countdown-unit">{{ deadlineDays === null ? '暂无截止' : '天' }}</text>
        </view>
        <view class="home-command-copy">
          <view class="home-command-title">{{ commandTitle }}</view>
          <view class="home-command-meta">{{ commandMeta }}</view>
        </view>
      </view>
      <view class="home-command-progress">
        <view class="home-command-progress-fill" :style="{ width: `${taskPercent}%` }"></view>
      </view>
      <view class="home-command-foot">
        <text>{{ taskTotal ? `计划进度 ${taskPercent}%` : '还没有正在执行的计划' }}</text>
        <button class="home-command-action" @click="openPlan">
          {{ taskTotal ? '继续计划' : '制定计划' }}
          <text class="app-chevron right" aria-hidden="true"></text>
        </button>
      </view>
    </view>

    <view class="v2-section">
      <SectionHeading
        title="今天优先完成"
        :note="todayTasks.length ? `先处理这 ${todayTasks.length} 项` : '从计划中提取今日行动'"
        action="全部计划"
        @action="openPlan"
      />

      <view v-if="todayTasks.length" class="home-task-list">
        <view v-for="task in todayTasks" :key="task.key" class="home-task" @click="openPlan">
          <view class="home-task-mark"></view>
          <view class="home-task-copy">
            <text class="home-task-title">{{ task.text }}</text>
            <text class="home-task-meta">{{ task.phaseName }} · {{ task.phaseDate || '日期待安排' }}</text>
          </view>
          <text class="home-task-arrow app-chevron right"></text>
        </view>
      </view>
      <view v-else class="home-quiet-state">
        <view>
          <view class="home-quiet-title">{{ loggedIn ? '今天还没有安排任务' : '登录后查看今日任务' }}</view>
          <view class="home-quiet-copy">选择一个竞赛，系统会帮你拆成每周任务。</view>
        </view>
        <button class="v2-button v2-button-ghost" @click="loggedIn ? openCompetitions() : goLogin()">
          {{ loggedIn ? '去看竞赛' : '去登录' }}
        </button>
      </view>
    </view>

    <view class="v2-section">
      <SectionHeading
        title="近期节点"
        note="竞赛截止与团队动态"
        action="查看全部"
        @action="openCompetitions"
      />

      <view v-if="upcomingCompetitions.length" class="home-competition-list">
        <button
          v-for="row in upcomingCompetitions"
          :key="row.comp.id"
          class="home-competition"
          @click="openCompetition(row.comp.id)"
        >
          <view class="home-competition-copy">
            <text class="home-competition-title">{{ row.comp.short_name || row.comp.name }}</text>
            <text class="home-competition-meta">{{ competitionWindowText(row.comp) }}</text>
          </view>
          <StatusPill :label="fitLabel(row.fit.score)" tone="blue" />
          <text class="home-competition-arrow app-chevron right"></text>
        </button>
      </view>

      <button v-if="primaryTeam" class="home-team-row" @click="openTeam(primaryTeam.id)">
        <view class="home-team-row-mark">众</view>
        <view class="home-team-row-copy">
          <text class="home-team-row-title">{{ primaryTeam.name }}</text>
          <text class="home-team-row-meta">
            {{ primaryTeam.role_name || '成员' }} · {{ primaryTeam.member_count }} 人
          </text>
        </view>
        <view class="home-team-row-action">
          <text>进入团队</text>
          <text class="app-chevron right sm"></text>
        </view>
      </button>
    </view>

    <view class="v2-section">
      <SectionHeading
        title="常用服务"
        note="高频工具直接进入"
        action="全部服务"
        tone="red"
        @action="openServices"
      />
      <view class="module-grid">
        <ModuleTile title="资源分享" icon="share" @select="openShare" />
        <ModuleTile title="个人资源库" icon="library" tone="green" @select="openLibrary" />
        <ModuleTile
          title="报销整理"
          icon="expense"
          tone="orange"
          :badge="realNameReady ? '' : '需实名'"
          @select="openExpense"
        />
        <ModuleTile
          title="资源预约"
          icon="booking"
          tone="coral"
          :badge="realNameReady ? '' : '需实名'"
          @select="openBooking"
        />
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onPullDownRefresh, onShareAppMessage, onShareTimeline, onShow } from '@dcloudio/uni-app';
import AppHeader from '../../components/AppHeader.vue';
import ModuleTile from '../../components/ModuleTile.vue';
import SectionHeading from '../../components/SectionHeading.vue';
import StatusPill from '../../components/StatusPill.vue';
import { api } from '../../utils/api.js';
import { auth, isLoggedIn } from '../../utils/auth.js';
import { ensureLogin } from '../../utils/guard.js';
import {
  daysUntil,
  fitCompetition,
  flattenPlanTasks,
  loadProfile,
  toDateInput,
} from '../../utils/mobileV2.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';

const competitions = ref([]);
const plans = ref([]);
const teams = ref([]);
const loading = ref(false);

const loggedIn = computed(() => isLoggedIn() && !!auth.user);
const realNameReady = computed(() => Boolean(auth.user?.real_name));
const displayName = computed(() => auth.user?.nickname || auth.user?.username || '同学');
const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
});

const rankedCompetitions = computed(() => {
  const profile = loadProfile();
  return [...competitions.value]
    .map((comp) => ({ comp, fit: fitCompetition(comp, profile) }))
    .sort((a, b) => b.fit.score - a.fit.score);
});

const upcomingCompetitions = computed(() => {
  const today = toDateInput(new Date());
  const withDates = rankedCompetitions.value
    .filter((row) => row.comp.registration_deadline && String(row.comp.registration_deadline) >= today)
    .sort((a, b) => String(a.comp.registration_deadline).localeCompare(String(b.comp.registration_deadline)));
  return (withDates.length ? withDates : rankedCompetitions.value).slice(0, 2);
});

const allPlanTasks = computed(() =>
  plans.value.flatMap((plan) => flattenPlanTasks(plan.plan).map((task) => ({ ...task, planId: plan.id })))
);

const todayTasks = computed(() => {
  const rows = [];
  for (const plan of plans.value) {
    const tasks = flattenPlanTasks(plan.plan)
      .filter((task) => !task.done)
      .slice(0, 3 - rows.length)
      .map((task) => ({
        ...task,
        key: `${plan.id}-${task.phaseIndex}-${task.taskIndex}`,
      }));
    rows.push(...tasks);
    if (rows.length >= 3) break;
  }
  return rows;
});

const taskTotal = computed(() => allPlanTasks.value.length);
const taskDone = computed(() => allPlanTasks.value.filter((task) => task.done).length);
const taskPercent = computed(() =>
  taskTotal.value ? Math.round((taskDone.value / taskTotal.value) * 100) : 0
);

const nextDeadlineCompetition = computed(() => {
  return upcomingCompetitions.value
    .map((row) => ({ ...row, days: daysUntil(row.comp.registration_deadline) }))
    .filter((row) => row.days !== null && row.days >= 0)
    .sort((a, b) => a.days - b.days)[0] || null;
});

const deadlineDays = computed(() => nextDeadlineCompetition.value?.days ?? null);
const commandTitle = computed(() => {
  if (nextDeadlineCompetition.value) {
    return nextDeadlineCompetition.value.comp.short_name || nextDeadlineCompetition.value.comp.name;
  }
  if (todayTasks.value.length) return todayTasks.value[0].text;
  return '先选一项值得投入的竞赛';
});
const commandMeta = computed(() => {
  if (nextDeadlineCompetition.value) return '报名截止临近，先确认参赛方向和组队安排';
  if (todayTasks.value.length) return '从计划中的下一项任务开始，保持节奏';
  return '系统会结合专业、年级和兴趣给出推荐';
});

const primaryTeam = computed(() => teams.value[0] || null);

function fitLabel(score) {
  const value = Number(score) || 0;
  if (value >= 80) return '高适配';
  if (value >= 65) return '较适配';
  return '可关注';
}

function competitionWindowText(comp) {
  const today = toDateInput(new Date());
  if (comp.registration_deadline && String(comp.registration_deadline) >= today) {
    return `报名截止 ${comp.registration_deadline}`;
  }
  if (comp.start_month) return `${comp.start_month} 月启动 · 日期以官网为准`;
  return '关注官方通知';
}

async function load() {
  loading.value = true;
  try {
    const requests = [api.competitions()];
    if (loggedIn.value) requests.push(api.scheduleList(), api.me());
    const results = await Promise.allSettled(requests);
    if (results[0]?.status === 'fulfilled') {
      competitions.value = Array.isArray(results[0].value) ? results[0].value : [];
    }
    if (results[1]?.status === 'fulfilled') {
      plans.value = Array.isArray(results[1].value) ? results[1].value : [];
    }
    if (results[2]?.status === 'fulfilled') {
      teams.value = results[2].value?.teams || [];
    }
  } finally {
    loading.value = false;
  }
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/main?redirect=${encodeURIComponent('/pages/home/main')}` });
}

function openPlan() {
  if (!loggedIn.value) return goLogin();
  uni.switchTab({ url: '/pages/plans/main' });
}

function openCompetitions() {
  uni.switchTab({ url: '/pages/discover/main' });
}

function openCompetition(id) {
  uni.navigateTo({ url: `/pages/competition-detail/main?id=${id}` });
}

function openCollaboration() {
  uni.switchTab({ url: '/pages/collaboration/main' });
}

function openTeam(id) {
  if (!ensureLogin('该功能需要登录后使用')) return;
  uni.navigateTo({ url: `/packageTeam/pages/detail/main?id=${id}` });
}

function openServices() {
  uni.switchTab({ url: '/pages/services/main' });
}

function requireFeatureLogin() {
  return ensureLogin('该功能需要登录后使用');
}

function requireRealName() {
  if (!requireFeatureLogin()) return false;
  if (realNameReady.value) return true;
  uni.showModal({
    title: '需要实名认证',
    content: '该功能需要先填写真实姓名，是否前往设置？',
    confirmText: '去设置',
    success: (result) => {
      if (result.confirm) uni.navigateTo({ url: '/pages/me/main' });
    },
  });
  return false;
}

function openShare() {
  uni.navigateTo({ url: '/packageShare/pages/posts/main' });
}

function openLibrary() {
  if (!requireFeatureLogin()) return;
  uni.navigateTo({ url: '/packageShare/pages/library/main' });
}

function openExpense() {
  if (!requireRealName()) return;
  uni.navigateTo({ url: '/packageOps/pages/expense/list' });
}

function openBooking() {
  if (!requireRealName()) return;
  uni.navigateTo({ url: '/packageOps/pages/booking/projects' });
}

onShow(() => {
  enableShareMenu();
  load();
});

onPullDownRefresh(async () => {
  await load();
  uni.stopPullDownRefresh();
});

onShareAppMessage(() => shareApp({ path: '/pages/home/main' }));
onShareTimeline(() => shareTimeline());
</script>

<style lang="scss" scoped>
.home-login {
  display: flex;
  align-items: center;
  gap: 22rpx;
  padding: 24rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.home-login-copy {
  min-width: 0;
  flex: 1;
}

.home-login-title {
  color: #172033;
  font-size: 28rpx;
  font-weight: 800;
}

.home-login-text {
  margin-top: 6rpx;
  color: #687386;
  font-size: 21rpx;
  line-height: 1.5;
}

.home-login .v2-button {
  min-height: 68rpx;
  padding: 0 24rpx;
  font-size: 23rpx;
}

.home-command {
  padding: 24rpx;
  overflow: hidden;
  border-radius: 16rpx;
  background: #172033;
  color: #ffffff;
}

.home-command-head,
.home-command-foot,
.home-command-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18rpx;
}

.home-command-kicker {
  color: rgba(255, 255, 255, 0.72);
  font-size: 21rpx;
  font-weight: 700;
}

.home-command-main {
  justify-content: flex-start;
  margin-top: 22rpx;
}

.home-countdown {
  width: 142rpx;
  flex: 0 0 142rpx;
  padding-right: 20rpx;
  border-right: 1rpx solid rgba(255, 255, 255, 0.16);
}

.home-countdown-number {
  display: block;
  color: #ffb563;
  font-size: 56rpx;
  font-weight: 850;
  line-height: 1;
}

.home-countdown-unit {
  display: block;
  margin-top: 8rpx;
  color: rgba(255, 255, 255, 0.58);
  font-size: 20rpx;
}

.home-command-copy {
  min-width: 0;
  flex: 1;
}

.home-command-title {
  font-size: 29rpx;
  font-weight: 800;
  line-height: 1.45;
}

.home-command-meta {
  margin-top: 7rpx;
  color: rgba(255, 255, 255, 0.66);
  font-size: 21rpx;
  line-height: 1.5;
}

.home-command-progress {
  height: 8rpx;
  overflow: hidden;
  margin-top: 24rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.14);
}

.home-command-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: #ffb563;
}

.home-command-foot {
  margin-top: 16rpx;
  color: rgba(255, 255, 255, 0.58);
  font-size: 20rpx;
}

.home-command-action {
  display: flex;
  align-items: center;
  gap: 5rpx;
  min-height: 60rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 10rpx;
  background: #ffffff;
  color: #172033;
  font-size: 21rpx;
  font-weight: 750;
}

.home-command-action::after {
  border: 0;
}

.home-task-list,
.home-competition-list {
  overflow: hidden;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.home-task {
  display: flex;
  align-items: center;
  gap: 16rpx;
  min-height: 104rpx;
  padding: 18rpx 20rpx;
  border-top: 1rpx solid #edf0f4;
}

.home-task:first-child {
  border-top: 0;
}

.home-task-mark {
  width: 30rpx;
  height: 30rpx;
  flex: 0 0 30rpx;
  border: 3rpx solid #7fa2e4;
  border-radius: 50%;
  background: #eef3ff;
}

.home-task-copy {
  min-width: 0;
  flex: 1;
}

.home-task-title {
  display: block;
  color: #172033;
  font-size: 25rpx;
  font-weight: 650;
  line-height: 1.45;
}

.home-task-meta {
  display: block;
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
}

.home-task-arrow,
.home-team-arrow,
.home-competition-arrow {
  flex: 0 0 auto;
  color: #9aa3b2;
  font-size: 30rpx;
}

.home-quiet-state {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 22rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.home-quiet-state > view {
  min-width: 0;
  flex: 1;
}

.home-quiet-title {
  color: #172033;
  font-size: 25rpx;
  font-weight: 750;
}

.home-quiet-copy {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.45;
}

.home-quiet-state .v2-button {
  min-height: 64rpx;
  padding: 0 20rpx;
  font-size: 21rpx;
}

.home-competition {
  width: 100%;
  min-height: 106rpx;
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 18rpx 20rpx;
  border-top: 1rpx solid #edf0f4;
  background: transparent;
  text-align: left;
}

.home-competition:first-child {
  border-top: 0;
}

.home-competition-copy {
  min-width: 0;
  flex: 1;
}

.home-competition-title {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #172033;
  font-size: 25rpx;
  font-weight: 750;
}

.home-competition-meta {
  display: block;
  margin-top: 6rpx;
  color: #687386;
  font-size: 20rpx;
}

.home-team-card {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 22rpx;
  border-radius: 16rpx;
  background: #126b58;
  color: #ffffff;
  text-align: left;
}

.home-team-mark {
  width: 58rpx;
  height: 58rpx;
  flex: 0 0 58rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12rpx;
  background: #ffffff;
}

.home-team-mark image {
  width: 34rpx;
  height: 34rpx;
}

.home-team-copy {
  min-width: 0;
  flex: 1;
}

.home-team-title {
  font-size: 26rpx;
  font-weight: 800;
}

.home-team-meta {
  margin-top: 6rpx;
  color: rgba(255, 255, 255, 0.68);
  font-size: 20rpx;
  line-height: 1.5;
}

.home-team-arrow {
  color: rgba(255, 255, 255, 0.62);
}

.home-greeting {
  margin-top: 8rpx;
  color: #687386;
  font-size: 22rpx;
  line-height: 1.4;
}

.home-header-action {
  display: flex;
  width: 100%;
  height: 62rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 18rpx;
  background: #172033;
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 720;
}

.home-header-action::after {
  border: 0;
}

.home-team-row {
  display: flex;
  width: 100%;
  min-height: 104rpx;
  align-items: center;
  gap: 14rpx;
  margin-top: 12rpx;
  padding: 16rpx 20rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #ffffff;
  text-align: left;
}

.home-team-row::after {
  border: 0;
}

.home-team-row-mark {
  display: flex;
  width: 54rpx;
  height: 54rpx;
  flex: 0 0 54rpx;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #e8f4f0;
  color: #126b58;
  font-size: 22rpx;
  font-weight: 800;
}

.home-team-row-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5rpx;
}

.home-team-row-title {
  color: #172033;
  font-size: 23rpx;
  font-weight: 720;
}

.home-team-row-meta {
  color: #687386;
  font-size: 19rpx;
}

.home-team-row-action {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
  color: #244f9e;
  font-size: 19rpx;
  font-weight: 650;
}
</style>
