<template>
  <view class="v2-page custom-nav plan-page">
    <view class="plan-shell">
      <AppHeader title="计划" :inline-actions="true" :message-first="true">
        <template #copy-extra>
          <button v-if="loggedIn && plans.length" class="current-plan-row" @click="openPlanSwitcher">
            <view class="current-plan-dot"></view>
            <text class="current-plan-name">{{ selectedPlanTitle }}</text>
            <view class="current-plan-chevron app-chevron down sm"></view>
          </button>
        </template>
        <template #action>
          <button class="plan-header-create" type="button" @click="openCreateTask">
            <text class="plan-header-create-plus">＋</text>
            <text>新建</text>
          </button>
        </template>
      </AppHeader>

      <view v-if="!loggedIn" class="plan-empty-card">
        <text class="plan-empty-title">登录后查看备赛计划</text>
        <text class="plan-empty-copy">计划会保存到账号，并在不同设备间同步。</text>
        <button class="plan-primary-button plan-empty-action" @click="goLogin">去登录</button>
      </view>

      <view v-else-if="loading && !plans.length" class="plan-loading">
        <view class="plan-skeleton plan-skeleton-lg"></view>
        <view class="plan-skeleton"></view>
        <view class="plan-skeleton plan-skeleton-sm"></view>
      </view>

      <view v-else-if="!plans.length" class="plan-empty-card">
        <text class="plan-empty-title">还没有备赛计划</text>
        <text class="plan-empty-copy">先选择一个竞赛，再生成可以直接执行的阶段任务。</text>
        <button class="plan-primary-button plan-empty-action" @click="goDiscover">去看竞赛</button>
      </view>

      <block v-else>
        <view class="plan-segment">
          <button
            v-for="item in viewOptions"
            :key="item.key"
            class="plan-segment-item"
            :class="{ active: activeView === item.key }"
            @click="selectView(item.key)"
          >
            {{ item.label }}
          </button>
        </view>

        <view class="motion-view" :key="activeView">
          <block v-if="activeView === 'today'">
          <button
            v-if="overdueTaskCount > 0"
            class="plan-attention"
            @click="openPhaseDetail(overduePhaseIndex)"
          >
            <view class="plan-attention-mark">!</view>
            <view class="plan-attention-copy">
              <text class="plan-attention-title">前序阶段有 {{ overdueTaskCount }} 项未完成</text>
              <text class="plan-attention-sub">建议先重排到本周，再继续当前阶段</text>
            </view>
            <text class="plan-attention-action">查看</text>
          </button>

          <view v-if="featuredTask" class="plan-focus-card">
            <view class="plan-focus-orb"></view>
            <view class="plan-focus-top">
              <view class="plan-focus-copy">
                <view class="plan-focus-kicker">
                  <view class="plan-focus-kicker-dot"></view>
                  <text>下一步 · 优先完成</text>
                </view>
                <text class="plan-focus-title">{{ featuredTask.text }}</text>
                <view class="plan-focus-meta">
                  <view class="plan-meta-chip">
                    <view class="plan-clock"></view>
                    <text>{{ featuredTask.duration }} 分钟</text>
                  </view>
                  <view class="plan-meta-chip">{{ featuredTask.phaseName }}</view>
                </view>
              </view>
              <button class="plan-focus-arrow" @click="openTaskDetail(featuredTask)">
                <text class="app-chevron right"></text>
              </button>
            </view>
            <view class="plan-focus-bottom">
              <view class="plan-focus-progress">
                <view class="plan-focus-progress-fill" :style="{ width: weekPercent + '%' }"></view>
              </view>
              <text class="plan-focus-progress-copy">本周 {{ weekDone }} / {{ weekTasks.length }}</text>
            </view>
          </view>

          <view v-else class="plan-empty-inline">
            <text class="plan-empty-title">今天的关键任务已完成</text>
            <text class="plan-empty-copy">可以检查本周剩余任务，或提前开始下一步。</text>
          </view>

          <view class="plan-section">
            <view class="plan-section-head">
              <text class="plan-section-title">接下来</text>
              <text class="plan-section-note">
                {{ nextTasks.length ? `${nextTasks.length} 项 · 约 ${sumDuration(nextTasks)} 分钟` : '暂无其他任务' }}
              </text>
            </view>
            <view class="plan-task-panel">
              <button
                v-for="task in nextTasks"
                :key="task.id"
                class="plan-task-row"
                @click="openTaskDetail(task)"
              >
                <view
                  class="plan-check"
                  :class="{ done: task.done }"
                  @click.stop="toggleTask(task)"
                ></view>
                <view class="plan-task-copy">
                  <text class="plan-task-title" :class="{ done: task.done }">{{ task.text }}</text>
                  <view class="plan-task-meta">
                    <text>{{ task.phaseName }}</text>
                    <view class="plan-meta-dot"></view>
                    <text>约 {{ task.duration }} 分钟</text>
                  </view>
                </view>
                <text class="plan-task-more">•••</text>
              </button>
              <view v-if="!nextTasks.length" class="plan-task-empty">
                <text>没有其他待办任务</text>
              </view>
              <button v-if="todayDoneCount" class="plan-done-strip" @click="showDoneSummary">
                <view class="plan-done-check">✓</view>
                <text>今日已完成 {{ todayDoneCount }} 项</text>
                <text class="plan-done-arrow app-chevron right sm"></text>
              </button>
            </view>
          </view>

          <view class="plan-section">
            <view class="plan-section-head">
              <text class="plan-section-title">本周节奏</text>
              <text class="plan-section-note">已完成 {{ weekDone }} / {{ weekTasks.length }} 项</text>
            </view>
            <view class="plan-week-card">
              <view class="plan-week-card-head">
                <text class="plan-week-card-title">{{ weekRangeLabel }}</text>
                <view class="plan-week-percent">
                  <text>{{ weekPercent }}%</text>
                  <text>本周进度</text>
                </view>
              </view>
              <view class="plan-week-days">
                <view
                  v-for="day in weekDays"
                  :key="day.date"
                  class="plan-week-day"
                  :class="{ today: day.date === todayKey }"
                >
                  <text class="plan-week-day-name">{{ day.weekday }}</text>
                  <text class="plan-week-day-number" :class="{ done: day.done }">{{ day.day }}</text>
                  <view class="plan-week-day-dot"></view>
                </view>
              </view>
            </view>
          </view>

          <button v-if="activePhase" class="plan-phase-row" @click="openPhaseDetail(activePhaseIndex)">
            <view class="plan-phase-icon">◇</view>
            <view class="plan-phase-copy">
              <text class="plan-phase-kicker">当前阶段 · {{ activePhase.phase }}</text>
              <text class="plan-phase-title">{{ activePhase.acceptance }}</text>
            </view>
            <text class="plan-phase-badge">{{ planPercent }}%</text>
          </button>
          </block>

          <block v-else-if="activeView === 'week'">
          <view class="plan-range-row">
            <text class="plan-range-title">{{ weekRangeLabel }}</text>
            <view class="plan-range-actions">
              <button class="plan-range-button" @click="shiftWeek(-7)">
                <text class="app-chevron left"></text>
              </button>
              <button class="plan-range-button" @click="shiftWeek(7)">
                <text class="app-chevron right"></text>
              </button>
            </view>
          </view>

          <view class="plan-big-week">
            <button
              v-for="day in weekDays"
              :key="day.date"
              class="plan-big-day"
              :class="{ active: day.date === selectedDate }"
              @click="selectedDate = day.date"
            >
              <text>{{ day.weekday }}</text>
              <text class="plan-big-day-number">{{ day.day }}</text>
              <text class="plan-big-day-count">{{ day.count }}</text>
            </button>
          </view>

          <view class="plan-day-head">
            <view class="plan-day-copy">
              <text class="plan-day-title">{{ selectedDateLabel }}</text>
              <text class="plan-day-note">
                {{ selectedDateTasks.length }} 项 · 约 {{ sumDuration(selectedDateTasks) }} 分钟
              </text>
            </view>
            <text class="plan-day-status">
              {{ selectedDate === todayKey ? '今天' : selectedDateTasks.filter((task) => !task.done).length + ' 项待完成' }}
            </text>
          </view>

          <view v-if="selectedDateTasks.length" class="plan-timeline">
            <button
              v-for="(task, index) in selectedDateTasks"
              :key="task.id"
              class="plan-time-item"
              :class="{ current: index === 0 && !task.done }"
              @click="openTaskDetail(task)"
            >
              <text class="plan-time-label">{{ task.time }}</text>
              <view class="plan-time-dot"></view>
              <view class="plan-time-card">
                <text class="plan-time-title" :class="{ done: task.done }">{{ task.text }}</text>
                <view class="plan-time-meta">
                  <text>{{ task.phaseName }}</text>
                  <view class="plan-meta-dot"></view>
                  <text>{{ task.done ? '已完成' : `${task.duration} 分钟` }}</text>
                </view>
              </view>
            </button>
          </view>
          <view v-else class="plan-empty-inline">
            <text class="plan-empty-title">这一天还没有安排</text>
            <text class="plan-empty-copy">可以从当前阶段任务中安排一项，保持推进节奏。</text>
          </view>

          <view class="plan-week-note">
            <view class="plan-week-note-icon">!</view>
            <text v-if="overdueTaskCount">
              前序阶段仍有 {{ overdueTaskCount }} 项未完成，建议先补齐启动期资料，再推进当前阶段。
            </text>
            <text v-else>本周还剩 {{ weekOpenCount }} 项任务，完成后建议留出一次复盘。</text>
          </view>

          <button v-if="activePhase" class="plan-phase-row" @click="openPhaseDetail(activePhaseIndex)">
            <view class="plan-phase-icon">◇</view>
            <view class="plan-phase-copy">
              <text class="plan-phase-kicker">当前阶段 · {{ activePhase.phase }}</text>
              <text class="plan-phase-title">{{ activePhase.acceptance }}</text>
            </view>
            <text class="plan-phase-badge">{{ planPercent }}%</text>
          </button>
          </block>

          <block v-else>
          <view class="plan-health-card">
            <view class="plan-health-head">
              <view class="plan-health-copy">
                <text class="plan-health-kicker">{{ selectedPlanTitle }}</text>
                <text class="plan-health-title">{{ healthTitle }}</text>
              </view>
              <view class="plan-health-ring">
                <view class="plan-health-ring-inner">{{ planPercent }}%</view>
              </view>
            </view>
            <view class="plan-health-stats">
              <view class="plan-health-stat">
                <text class="plan-health-value">{{ planDone }}</text>
                <text class="plan-health-label">已完成任务</text>
              </view>
              <view class="plan-health-stat">
                <text class="plan-health-value">{{ currentPhaseOpenCount }}</text>
                <text class="plan-health-label">当前阶段待办</text>
              </view>
              <view class="plan-health-stat">
                <text class="plan-health-value">{{ activePhase?.weekHours || 0 }}h</text>
                <text class="plan-health-label">计划周投入</text>
              </view>
            </view>
          </view>

          <view class="plan-section">
            <view class="plan-section-head">
              <text class="plan-section-title">阶段路线</text>
              <text class="plan-section-note">{{ phaseModels.length }} 个阶段 · 第 {{ activePhaseIndex + 1 }} 阶段</text>
            </view>
            <view class="plan-phase-list">
              <button
                v-for="(phase, index) in phaseModels"
                :key="`${phase.phase}-${index}`"
                class="plan-phase-step"
                @click="openPhaseDetail(index)"
              >
                <view class="plan-phase-track">
                  <view class="plan-phase-step-dot" :class="phase.status">
                    <text v-if="phase.status === 'done'">✓</text>
                  </view>
                  <view v-if="index < phaseModels.length - 1" class="plan-phase-track-line"></view>
                </view>
                <view class="plan-phase-step-copy">
                  <view class="plan-phase-step-head">
                    <text class="plan-phase-step-title">{{ phase.phase }}</text>
                    <text class="plan-phase-status" :class="phase.status">{{ phaseStatusText(phase.status) }}</text>
                  </view>
                  <text class="plan-phase-step-meta">{{ phase.date }} · {{ phase.done }} / {{ phase.total }} 项</text>
                </view>
              </button>
            </view>
          </view>

          <view class="plan-section">
            <view class="plan-section-head">
              <text class="plan-section-title">全部计划</text>
              <text class="plan-section-note">{{ plans.length }} 个</text>
            </view>
            <view class="plan-switch-list">
              <button
                v-for="plan in plans"
                :key="plan.id"
                class="plan-switch-row"
                @click="selectPlan(plan)"
              >
                <view class="plan-switch-icon" :class="{ green: plan.id !== selectedId }">{{ planIcon(plan) }}</view>
                <view class="plan-switch-copy">
                  <text class="plan-switch-title">{{ planTitle(plan) }}</text>
                  <text class="plan-switch-meta">
                    {{ plan.id === selectedId ? '当前计划' : '切换查看' }} · {{ planPercentOf(plan) }}%
                  </text>
                </view>
                <text class="plan-switch-count">{{ planDoneOf(plan) }}/{{ planTotalOf(plan) }}</text>
              </button>
            </view>
          </view>
          </block>
        </view>
      </block>
    </view>

    <view v-if="sheetType" class="plan-sheet-mask" @click="closeSheet">
      <view class="plan-sheet" @click.stop>
        <view class="plan-sheet-grabber"></view>
        <view class="plan-sheet-head">
          <view>
            <text class="plan-sheet-kicker">{{ sheetKicker }}</text>
            <text class="plan-sheet-title">{{ sheetTitle }}</text>
          </view>
          <button class="plan-sheet-close" @click="closeSheet">×</button>
        </view>

        <view v-if="sheetType === 'plans'" class="plan-option-list">
          <button
            v-for="plan in plans"
            :key="plan.id"
            class="plan-option"
            :class="{ active: plan.id === selectedId }"
            @click="selectPlan(plan)"
          >
            <view class="plan-option-radio">{{ plan.id === selectedId ? '✓' : '' }}</view>
            <view class="plan-option-copy">
              <text class="plan-option-title">{{ planTitle(plan) }}</text>
              <text class="plan-option-meta">{{ planDoneOf(plan) }}/{{ planTotalOf(plan) }} 项任务</text>
            </view>
            <text class="plan-option-percent">{{ planPercentOf(plan) }}%</text>
          </button>
        </view>

        <view v-else-if="sheetType === 'task' && selectedTask">
          <view class="plan-detail-card">
            <text class="plan-detail-title" :class="{ done: selectedTask.done }">{{ selectedTask.text }}</text>
            <view class="plan-detail-chips">
              <text>{{ selectedTask.duration }} 分钟</text>
              <text>{{ selectedTask.phaseName }}</text>
              <text>{{ friendlyDate(selectedTask.date) }} {{ selectedTask.time }}</text>
            </view>
          </view>
          <button class="plan-primary-button" @click="toggleSelectedTask">
            {{ selectedTask.done ? '恢复任务' : '标记完成' }}
          </button>
          <button class="plan-secondary-button" :disabled="selectedTask.done" @click="postponeSelectedTask">
            推迟到明天
          </button>
        </view>

        <view v-else-if="sheetType === 'phase' && selectedPhase">
          <view class="plan-detail-card">
            <text class="plan-detail-title">{{ selectedPhase.acceptance }}</text>
            <view class="plan-detail-chips">
              <text>{{ selectedPhase.date }}</text>
              <text>{{ selectedPhase.done }} / {{ selectedPhase.total }} 项</text>
              <text>{{ phaseStatusText(selectedPhase.status) }}</text>
            </view>
          </view>
          <view class="plan-phase-detail-tasks">
            <view v-for="(task, index) in selectedPhase.tasks" :key="index" class="plan-phase-detail-task">
              <view class="plan-detail-check" :class="{ done: task.done }"></view>
              <text :class="{ done: task.done }">{{ task.text }}</text>
            </view>
          </view>
        </view>

        <view v-else-if="sheetType === 'create'">
          <view class="plan-form-group">
            <text class="plan-form-label">任务名称</text>
            <input v-model="taskDraft.title" class="plan-form-input" maxlength="48" placeholder="例如：完成一次完整循迹测试" />
          </view>
          <view class="plan-form-group">
            <text class="plan-form-label">预计用时</text>
            <view class="plan-choice-row">
              <button
                v-for="duration in durationOptions"
                :key="duration"
                class="plan-choice"
                :class="{ active: taskDraft.duration === duration }"
                @click="taskDraft.duration = duration"
              >
                {{ duration }} 分钟
              </button>
            </view>
          </view>
          <view class="plan-form-grid">
            <view class="plan-form-group">
              <text class="plan-form-label">安排日期</text>
              <picker mode="date" :value="taskDraft.date" @change="taskDraft.date = $event.detail.value">
                <view class="plan-form-input">{{ taskDraft.date }}</view>
              </picker>
            </view>
            <view class="plan-form-group">
              <text class="plan-form-label">开始时间</text>
              <picker mode="time" :value="taskDraft.time" @change="taskDraft.time = $event.detail.value">
                <view class="plan-form-input">{{ taskDraft.time }}</view>
              </picker>
            </view>
          </view>
          <button class="plan-primary-button" :disabled="creatingTask" @click="createTask">
            {{ creatingTask ? '正在保存…' : '添加到当前计划' }}
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onPullDownRefresh, onShareAppMessage, onShareTimeline, onShow } from '@dcloudio/uni-app';
import { api } from '../../utils/api.js';
import { isLoggedIn } from '../../utils/auth.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';
import AppHeader from '../../components/AppHeader.vue';

const todayKey = dateKey(new Date());
const viewOptions = [
  { key: 'today', label: '今日' },
  { key: 'week', label: '本周' },
  { key: 'overview', label: '总览' },
];
const durationOptions = [15, 30, 45, 60];
const defaultDurations = [45, 30, 60, 40, 50, 35, 25];
const defaultTimes = ['09:30', '15:00', '19:00', '19:30', '20:00', '20:30'];
const weekdayNames = ['一', '二', '三', '四', '五', '六', '日'];
const weekdayLong = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

const plans = ref([]);
const loading = ref(true);
const selectedId = ref(null);
const activeView = ref('today');
const selectedDate = ref(todayKey);
const weekStart = ref(mondayKey(todayKey));
const sheetType = ref('');
const selectedTask = ref(null);
const selectedPhaseIndex = ref(0);
const creatingTask = ref(false);
const selectedPlan = computed(() => plans.value.find((plan) => plan.id === selectedId.value) || plans.value[0] || null);
const loggedIn = computed(() => isLoggedIn());
const planSnapshots = {};
const taskDraft = reactive({ title: '', date: todayKey, time: '20:00', duration: 30 });

const selectedPlanTitle = computed(() => planTitle(selectedPlan.value));

const phaseModels = computed(() => {
  const row = selectedPlan.value;
  if (!row?.plan?.phases) return [];
  return row.plan.phases.map((phase, phaseIndex) => {
    const range = phaseDateRange(phase.date);
    const tasks = Array.isArray(phase.tasks) ? phase.tasks : [];
    const done = tasks.filter((task) => task?.done).length;
    let status = 'next';
    if (tasks.length && done === tasks.length) status = 'done';
    else if (range.start && range.end && todayKey >= range.start && todayKey <= range.end) status = 'current';
    else if (range.end && range.end < todayKey) status = 'overdue';
    else if (range.start && range.start <= todayKey) status = 'current';
    return {
      phase: phase.phase || '未命名阶段',
      date: phase.date || '日期未设置',
      tasks,
      done,
      total: tasks.length,
      acceptance: phase.check_standard || '完成本阶段任务并整理一次阶段复盘。',
      weekHours: parseWeekHours(phase.week_hours),
      phaseIndex,
      status,
    };
  });
});

const activePhaseIndex = computed(() => {
  let index = phaseModels.value.findIndex((phase) => phase.status === 'current');
  if (index >= 0) return index;
  index = phaseModels.value.findIndex((phase) => phase.status === 'next');
  if (index >= 0) return index;
  return Math.max(0, phaseModels.value.length - 1);
});
const activePhase = computed(() => phaseModels.value[activePhaseIndex.value] || null);

const scheduledTasks = computed(() => {
  const phase = activePhase.value;
  if (!phase) return [];
  return phase.tasks.map((task, taskIndex) => ({
    ...task,
    id: `${selectedId.value}-${phase.phaseIndex}-${taskIndex}`,
    taskIndex,
    phaseIndex: phase.phaseIndex,
    phaseName: phase.phase,
    date: validDateKey(task.date) ? task.date : addDays(todayKey, scheduleOffset(taskIndex)),
    time: validTime(task.time) ? task.time : defaultTimes[taskIndex % defaultTimes.length],
    duration: Number(task.duration) || defaultDurations[taskIndex % defaultDurations.length],
  }));
});

const overduePhases = computed(() => phaseModels.value.filter((phase) => phase.status === 'overdue'));
const overdueTaskCount = computed(() => overduePhases.value.reduce(
  (count, phase) => count + phase.tasks.filter((task) => !task.done).length,
  0,
));
const overduePhaseIndex = computed(() => overduePhases.value[0]?.phaseIndex ?? activePhaseIndex.value);
const todayTasks = computed(() => tasksForDate(todayKey));
const featuredTask = computed(() => todayTasks.value.find((task) => !task.done) || null);
const nextTasks = computed(() => todayTasks.value.filter((task) => !task.done).slice(1));
const todayDoneCount = computed(() => todayTasks.value.filter((task) => task.done).length);

const weekDays = computed(() => Array.from({ length: 7 }, (_, index) => {
  const date = addDays(weekStart.value, index);
  const tasks = tasksForDate(date);
  return {
    date,
    day: Number(date.slice(8, 10)),
    weekday: weekdayNames[weekdayIndex(date)],
    count: tasks.length,
    done: tasks.length > 0 && tasks.every((task) => task.done),
  };
}));
const weekTasks = computed(() => {
  const dates = new Set(weekDays.value.map((day) => day.date));
  return scheduledTasks.value.filter((task) => dates.has(task.date));
});
const weekDone = computed(() => weekTasks.value.filter((task) => task.done).length);
const weekPercent = computed(() => weekTasks.value.length ? Math.round((weekDone.value / weekTasks.value.length) * 100) : 0);
const weekOpenCount = computed(() => weekTasks.value.filter((task) => !task.done).length);
const weekRangeLabel = computed(() => `${friendlyDate(weekStart.value)} — ${friendlyDate(addDays(weekStart.value, 6))}`);
const selectedDateTasks = computed(() => tasksForDate(selectedDate.value));
const selectedDateLabel = computed(() => `${friendlyDate(selectedDate.value)} · ${weekdayLong[weekdayIndex(selectedDate.value)]}`);

const allPlanTasks = computed(() => (selectedPlan.value?.plan?.phases || []).flatMap((phase) => phase.tasks || []));
const planDone = computed(() => allPlanTasks.value.filter((task) => task.done).length);
const planTotal = computed(() => allPlanTasks.value.length);
const planPercent = computed(() => planTotal.value ? Math.round((planDone.value / planTotal.value) * 100) : 0);
const currentPhaseOpenCount = computed(() => activePhase.value ? activePhase.value.tasks.filter((task) => !task.done).length : 0);
const healthTitle = computed(() => {
  if (overdueTaskCount.value) return `前序阶段有 ${overdueTaskCount.value} 项未完成，当前计划需要重排`;
  if (planPercent.value >= 100) return '当前计划已完成，可以进入复盘与成果整理';
  return `当前处于${activePhase.value?.phase || '计划执行'}阶段，节奏正常`;
});
const selectedPhase = computed(() => phaseModels.value[selectedPhaseIndex.value] || null);
const sheetKicker = computed(() => ({
  plans: '切换计划',
  task: '任务详情',
  phase: '阶段详情',
  create: '新建任务',
}[sheetType.value] || ''));
const sheetTitle = computed(() => {
  if (sheetType.value === 'plans') return '当前计划';
  if (sheetType.value === 'task') return selectedTask.value?.done ? '已完成任务' : '下一步任务';
  if (sheetType.value === 'phase') return selectedPhase.value?.phase || '阶段详情';
  return '安排一个下一步';
});

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12) : null;
}

function validDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function validTime(value) {
  return /^\d{2}:\d{2}$/.test(String(value || ''));
}

function addDays(value, days) {
  const date = parseDate(value) || new Date();
  date.setDate(date.getDate() + Number(days));
  return dateKey(date);
}

function weekdayIndex(value) {
  const date = parseDate(value) || new Date();
  return (date.getDay() + 6) % 7;
}

function mondayKey(value) {
  const date = parseDate(value) || new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return dateKey(date);
}

function friendlyDate(value) {
  const date = parseDate(value);
  return date ? `${date.getMonth() + 1}月${date.getDate()}日` : (value || '日期待安排');
}

function phaseDateRange(value) {
  const matches = String(value || '').match(/\d{4}-\d{1,2}-\d{1,2}/g) || [];
  const normalize = (item) => {
    if (!item) return '';
    const [year, month, day] = item.split('-');
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  return { start: normalize(matches[0]), end: normalize(matches[1]) };
}

function parseWeekHours(value) {
  const match = String(value || '').match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function scheduleOffset(index) {
  return [0, 0, 1, 3, 5, 7, 9][index] ?? index;
}

function tasksForDate(date) {
  return scheduledTasks.value.filter((task) => task.date === date).sort((a, b) => a.time.localeCompare(b.time));
}

function sumDuration(tasks) {
  return tasks.reduce((sum, task) => sum + Number(task.duration || 0), 0);
}

function planTitle(row) {
  return row?.comp_name || row?.short_name || row?.plan?.summary || row?.plan?.title || '我的备赛计划';
}

function planTotalOf(row) {
  return (row?.plan?.phases || []).flatMap((phase) => phase.tasks || []).length;
}

function planDoneOf(row) {
  return (row?.plan?.phases || []).flatMap((phase) => phase.tasks || []).filter((task) => task.done).length;
}

function planPercentOf(row) {
  const total = planTotalOf(row);
  return total ? Math.round((planDoneOf(row) / total) * 100) : 0;
}

function phaseStatusText(status) {
  return { done: '已完成', current: '进行中', overdue: '需补完', next: '未开始' }[status] || '未开始';
}

function planIcon(row) {
  if (row?.team_id) return '众';
  return row?.comp_id || row?.plan?.comp_id ? '赛' : '学';
}

function snapshotPlan(row) {
  if (!row) return null;
  const snapshot = JSON.parse(JSON.stringify(row.plan));
  planSnapshots[row.id] = snapshot;
  return snapshot;
}

async function persistPlan(row, snapshot) {
  try {
    await api.scheduleEdit(row.id, row.plan);
    if (planSnapshots[row.id] === snapshot) delete planSnapshots[row.id];
    return true;
  } catch {
    row.plan = snapshot;
    uni.showToast({ title: '保存失败，已恢复原状态', icon: 'none' });
    return false;
  }
}

async function load() {
  if (!isLoggedIn()) {
    loading.value = false;
    plans.value = [];
    return;
  }
  loading.value = true;
  try {
    const rows = await api.scheduleList();
    plans.value = Array.isArray(rows)
      ? rows.sort((a, b) => String(b.create_time || '').localeCompare(String(a.create_time || '')))
      : [];
    if (!plans.value.some((plan) => plan.id === selectedId.value)) {
      const firstOpen = plans.value.find((plan) => planPercentOf(plan) < 100);
      selectedId.value = firstOpen?.id || plans.value[0]?.id || null;
    }
  } finally {
    loading.value = false;
  }
}

function selectView(view) {
  activeView.value = view;
  if (view !== 'week') {
    selectedDate.value = todayKey;
    weekStart.value = mondayKey(todayKey);
  }
}

function selectPlan(row) {
  selectedId.value = row.id;
  activeView.value = 'today';
  selectedDate.value = todayKey;
  weekStart.value = mondayKey(todayKey);
  closeSheet();
}

function openPlanSwitcher() {
  sheetType.value = 'plans';
}

function openTaskDetail(task) {
  selectedTask.value = task;
  sheetType.value = 'task';
}

function openPhaseDetail(index) {
  selectedPhaseIndex.value = Number(index);
  sheetType.value = 'phase';
}

function openCreateTask() {
  if (!loggedIn.value) return goLogin();
  taskDraft.title = '';
  taskDraft.date = activeView.value === 'week' ? selectedDate.value : todayKey;
  taskDraft.time = '20:00';
  taskDraft.duration = 30;
  sheetType.value = 'create';
}

function closeSheet() {
  sheetType.value = '';
  selectedTask.value = null;
}

async function toggleTask(task) {
  const row = selectedPlan.value;
  const rawTask = row?.plan?.phases?.[task.phaseIndex]?.tasks?.[task.taskIndex];
  if (!rawTask) return;
  const snapshot = snapshotPlan(row);
  rawTask.done = !rawTask.done;
  rawTask.done_at = rawTask.done ? todayKey : null;
  if (await persistPlan(row, snapshot)) {
    uni.showToast({ title: rawTask.done ? '任务已完成' : '任务已恢复', icon: 'none' });
  }
}

async function toggleSelectedTask() {
  if (selectedTask.value) {
    const task = selectedTask.value;
    closeSheet();
    await toggleTask(task);
  }
}

async function postponeSelectedTask() {
  const task = selectedTask.value;
  const row = selectedPlan.value;
  const rawTask = row?.plan?.phases?.[task.phaseIndex]?.tasks?.[task.taskIndex];
  if (!rawTask || rawTask.done) return;
  const snapshot = snapshotPlan(row);
  rawTask.date = addDays(task.date, 1);
  rawTask.time = task.time;
  rawTask.duration = task.duration;
  closeSheet();
  if (await persistPlan(row, snapshot)) uni.showToast({ title: '任务已推迟到明天', icon: 'none' });
}

async function createTask() {
  const title = String(taskDraft.title || '').trim();
  if (!title) return uni.showToast({ title: '请输入任务名称', icon: 'none' });
  const row = selectedPlan.value;
  const phase = activePhase.value;
  if (!row || !phase) return;
  creatingTask.value = true;
  const snapshot = snapshotPlan(row);
  row.plan.phases[phase.phaseIndex].tasks.push({
    text: title,
    done: false,
    done_at: null,
    date: taskDraft.date,
    time: taskDraft.time,
    duration: Number(taskDraft.duration) || 30,
    stars: null,
    links: [],
    mode: 'once',
    target: null,
    completions: [],
  });
  const saved = await persistPlan(row, snapshot);
  creatingTask.value = false;
  if (!saved) return;
  closeSheet();
  selectedDate.value = taskDraft.date;
  weekStart.value = mondayKey(taskDraft.date);
  activeView.value = taskDraft.date === todayKey ? 'today' : 'week';
  uni.showToast({ title: '任务已添加', icon: 'success' });
}

function shiftWeek(days) {
  weekStart.value = addDays(weekStart.value, Number(days));
  const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart.value, index));
  if (!dates.includes(selectedDate.value)) selectedDate.value = dates[0];
}

function showDoneSummary() {
  uni.showToast({ title: `今日已完成 ${todayDoneCount.value} 项`, icon: 'none' });
}

function goLogin() {
  uni.navigateTo({ url: `/pages/login/main?redirect=${encodeURIComponent('/pages/plans/main')}` });
}

function goDiscover() {
  uni.switchTab({ url: '/pages/discover/main' });
}

onShow(() => {
  enableShareMenu();
  load();
});

onPullDownRefresh(async () => {
  await load();
  uni.stopPullDownRefresh();
});

onShareAppMessage(() => shareApp({
  path: '/pages/home/main',
  title: '工科竞赛助手｜把备赛计划拆成每周任务',
}));

onShareTimeline(() => shareTimeline({
  title: '工科竞赛助手｜把备赛计划拆成每周任务',
}));
</script>

<style lang="scss" scoped>
.plan-page {
  padding-bottom: calc(150rpx + env(safe-area-inset-bottom));
  background: #f3f5f7;
}

.plan-shell {
  width: 100%;
  max-width: 920rpx;
  margin: 0 auto;
}

.plan-header-create {
  display: flex;
  width: 100%;
  height: 64rpx;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 18rpx;
  background: #172033;
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 750;
  line-height: 1;
}

.plan-header-create-plus {
  font-size: 29rpx;
  font-weight: 500;
}

.plan-header-create::after,
.current-plan-row::after,
.plan-segment-item::after,
.plan-attention::after,
.plan-focus-arrow::after,
.plan-task-row::after,
.plan-done-strip::after,
.plan-phase-row::after,
.plan-range-button::after,
.plan-big-day::after,
.plan-time-item::after,
.plan-phase-step::after,
.plan-switch-row::after,
.plan-sheet-close::after,
.plan-option::after,
.plan-primary-button::after,
.plan-secondary-button::after,
.plan-choice::after {
  border: 0;
}

.current-plan-row {
  display: flex;
  width: fit-content;
  max-width: 100%;
  min-height: 44rpx;
  align-items: center;
  gap: 8rpx;
  margin: 8rpx 0 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: #4c586b;
  font-size: 23rpx;
  font-weight: 650;
  text-align: left;
}

.current-plan-dot {
  width: 12rpx;
  height: 12rpx;
  flex: 0 0 12rpx;
  border-radius: 50%;
  background: #17845b;
  box-shadow: 0 0 0 5rpx #eaf7f1;
}

.current-plan-name {
  max-width: 540rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.current-plan-chevron {
  color: #7e8897;
  font-size: 24rpx;
}

.plan-segment {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6rpx;
  height: 76rpx;
  padding: 6rpx;
  margin-top: 6rpx;
  border-radius: 22rpx;
  background: #e7ebf1;
}

.plan-segment-item {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 16rpx;
  background: transparent;
  color: #6d7789;
  font-size: 23rpx;
  font-weight: 650;
}

.plan-segment-item.active {
  background: #ffffff;
  color: #172033;
  box-shadow: 0 2rpx 10rpx rgba(23, 32, 51, 0.08);
}

.plan-attention {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 14rpx;
  margin: 22rpx 0 16rpx;
  padding: 18rpx;
  border: 1rpx solid #f0dfc8;
  border-radius: 18rpx;
  background: #fff5e6;
  text-align: left;
}

.plan-attention-mark {
  display: flex;
  width: 46rpx;
  height: 46rpx;
  flex: 0 0 46rpx;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #ffffff;
  color: #d57a16;
  font-size: 24rpx;
  font-weight: 800;
}

.plan-attention-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5rpx;
}

.plan-attention-title {
  color: #7e571f;
  font-size: 22rpx;
  font-weight: 700;
}

.plan-attention-sub {
  color: #9a6a2c;
  font-size: 18rpx;
}

.plan-attention-action {
  color: #9a5b0c;
  font-size: 19rpx;
  font-weight: 750;
}

.plan-focus-card {
  position: relative;
  min-height: 278rpx;
  overflow: hidden;
  margin-top: 4rpx;
  padding: 30rpx 28rpx 24rpx;
  border-radius: 28rpx;
  background: #172033;
  color: #ffffff;
}

.plan-focus-orb {
  position: absolute;
  right: -80rpx;
  bottom: -130rpx;
  width: 300rpx;
  height: 300rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.07);
  border-radius: 50%;
  box-shadow:
    0 0 0 52rpx rgba(255, 255, 255, 0.025),
    0 0 0 108rpx rgba(255, 255, 255, 0.016);
}

.plan-focus-top {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
}

.plan-focus-copy {
  min-width: 0;
  flex: 1;
}

.plan-focus-kicker {
  display: flex;
  align-items: center;
  gap: 9rpx;
  color: #9fe3c4;
  font-size: 19rpx;
  font-weight: 750;
}

.plan-focus-kicker-dot {
  width: 9rpx;
  height: 9rpx;
  border-radius: 50%;
  background: #9fe3c4;
}

.plan-focus-title {
  display: block;
  margin-top: 15rpx;
  color: #ffffff;
  font-size: 35rpx;
  font-weight: 720;
  line-height: 1.42;
}

.plan-focus-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 17rpx;
}

.plan-meta-chip {
  display: flex;
  min-height: 42rpx;
  align-items: center;
  gap: 7rpx;
  padding: 0 13rpx;
  border-radius: 12rpx;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.8);
  font-size: 18rpx;
  font-weight: 650;
}

.plan-clock {
  position: relative;
  width: 21rpx;
  height: 21rpx;
  border: 2rpx solid currentColor;
  border-radius: 50%;
}

.plan-clock::before {
  content: '';
  position: absolute;
  left: 8rpx;
  top: 3rpx;
  width: 2rpx;
  height: 7rpx;
  background: currentColor;
}

.plan-clock::after {
  content: '';
  position: absolute;
  left: 8rpx;
  top: 9rpx;
  width: 6rpx;
  height: 2rpx;
  background: currentColor;
  transform: rotate(32deg);
  transform-origin: left center;
}

.plan-focus-arrow {
  display: flex;
  width: 82rpx;
  height: 82rpx;
  flex: 0 0 82rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #ffffff;
  color: #172033;
  font-size: 44rpx;
  line-height: 1;
}

.plan-focus-bottom {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-top: 24rpx;
}

.plan-focus-progress {
  height: 8rpx;
  flex: 1;
  overflow: hidden;
  border-radius: 99rpx;
  background: rgba(255, 255, 255, 0.13);
}

.plan-focus-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: #9fe3c4;
}

.plan-focus-progress-copy {
  color: rgba(255, 255, 255, 0.66);
  font-size: 18rpx;
  font-weight: 650;
  white-space: nowrap;
}

.plan-section {
  margin-top: 32rpx;
}

.plan-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20rpx;
  margin-bottom: 14rpx;
  padding: 0 4rpx;
}

.plan-section-title {
  color: #172033;
  font-size: 31rpx;
  font-weight: 750;
}

.plan-section-note {
  color: #758093;
  font-size: 19rpx;
  font-weight: 600;
  white-space: nowrap;
}

.plan-task-panel,
.plan-week-card,
.plan-phase-list,
.plan-switch-list {
  overflow: hidden;
  border: 1rpx solid #e3e7ed;
  border-radius: 22rpx;
  background: #ffffff;
}

.plan-task-row {
  display: flex;
  width: 100%;
  min-height: 116rpx;
  align-items: flex-start;
  gap: 18rpx;
  padding: 22rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #ffffff;
  text-align: left;
  line-height: 1;
}

.plan-task-row:first-child {
  border-top: 0;
}

.plan-check {
  width: 34rpx;
  height: 34rpx;
  flex: 0 0 34rpx;
  margin-top: 2rpx;
  border: 2rpx solid #b7c0cd;
  border-radius: 50%;
  background: #ffffff;
}

.plan-check.done {
  border-color: #17845b;
  background: #17845b;
}

.plan-task-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 10rpx;
}

.plan-task-title {
  color: #273143;
  font-size: 24rpx;
  font-weight: 650;
  line-height: 1.45;
}

.plan-task-title.done,
.plan-time-title.done,
.plan-detail-title.done {
  color: #9099a7;
  text-decoration: line-through;
}

.plan-task-meta,
.plan-time-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9rpx;
  color: #758093;
  font-size: 18rpx;
  font-weight: 550;
}

.plan-meta-dot {
  width: 5rpx;
  height: 5rpx;
  border-radius: 50%;
  background: #b8c0cc;
}

.plan-task-more {
  color: #9ca5b2;
  font-size: 20rpx;
  letter-spacing: 2rpx;
}

.plan-task-empty {
  padding: 34rpx 20rpx;
  color: #8b95a4;
  font-size: 21rpx;
  text-align: center;
}

.plan-done-strip {
  display: flex;
  width: 100%;
  min-height: 80rpx;
  align-items: center;
  gap: 12rpx;
  padding: 0 22rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #fbfcfd;
  color: #7c8798;
  font-size: 20rpx;
  font-weight: 600;
  text-align: left;
}

.plan-done-check {
  display: flex;
  width: 32rpx;
  height: 32rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #eaf7f1;
  color: #17845b;
  font-size: 19rpx;
}

.plan-done-arrow {
  margin-left: auto;
  color: #9ca5b2;
  font-size: 30rpx;
}

.plan-week-card {
  padding: 24rpx 20rpx 22rpx;
}

.plan-week-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18rpx;
}

.plan-week-card-title {
  color: #172033;
  font-size: 24rpx;
  font-weight: 720;
}

.plan-week-percent {
  display: flex;
  align-items: baseline;
  gap: 8rpx;
  color: #758093;
  font-size: 17rpx;
}

.plan-week-percent text:first-child {
  color: #17845b;
  font-size: 22rpx;
  font-weight: 760;
}

.plan-week-days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 5rpx;
  margin-top: 22rpx;
}

.plan-week-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  color: #8c96a6;
  font-size: 16rpx;
  font-weight: 600;
}

.plan-week-day-number {
  display: flex;
  width: 50rpx;
  height: 50rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #f4f6f8;
  color: #525e71;
  font-size: 20rpx;
  font-weight: 720;
}

.plan-week-day-number.done {
  background: #eaf7f1;
  color: #17845b;
}

.plan-week-day.today .plan-week-day-number {
  background: #172033;
  color: #ffffff;
}

.plan-week-day-dot {
  width: 5rpx;
  height: 5rpx;
  border-radius: 50%;
  background: #c6cdd7;
}

.plan-week-day.today .plan-week-day-dot {
  background: #285fc7;
}

.plan-phase-row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 18rpx;
  margin-top: 28rpx;
  padding: 21rpx;
  border: 1rpx solid #e2e8ef;
  border-radius: 22rpx;
  background: #edf2ff;
  text-align: left;
}

.plan-phase-icon {
  display: flex;
  width: 56rpx;
  height: 56rpx;
  flex: 0 0 56rpx;
  align-items: center;
  justify-content: center;
  border-radius: 16rpx;
  background: #ffffff;
  color: #285fc7;
  font-size: 28rpx;
}

.plan-phase-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5rpx;
}

.plan-phase-kicker {
  color: #667691;
  font-size: 17rpx;
  font-weight: 620;
}

.plan-phase-title {
  color: #24334f;
  font-size: 21rpx;
  font-weight: 680;
  line-height: 1.45;
}

.plan-phase-badge {
  padding: 9rpx 12rpx;
  border-radius: 10rpx;
  background: #ffffff;
  color: #285fc7;
  font-size: 18rpx;
  font-weight: 700;
}

.plan-empty-card,
.plan-empty-inline {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 72rpx 32rpx;
  text-align: center;
}

.plan-empty-inline {
  margin-top: 20rpx;
  padding: 44rpx 28rpx;
  border: 1rpx dashed #d8dee7;
  border-radius: 20rpx;
  background: #fafbfc;
}

.plan-empty-title {
  color: #3e4859;
  font-size: 27rpx;
  font-weight: 720;
}

.plan-empty-copy {
  margin-top: 10rpx;
  color: #7b8492;
  font-size: 21rpx;
  line-height: 1.6;
}

.plan-empty-action {
  max-width: 340rpx;
  margin-top: 24rpx;
}

.plan-primary-button,
.plan-secondary-button {
  display: flex;
  width: 100%;
  min-height: 88rpx;
  align-items: center;
  justify-content: center;
  margin-top: 22rpx;
  padding: 0 24rpx;
  border-radius: 22rpx;
  font-size: 24rpx;
  font-weight: 700;
}

.plan-primary-button {
  border: 0;
  background: #172033;
  color: #ffffff;
}

.plan-secondary-button {
  border: 1rpx solid #dce1e8;
  background: #ffffff;
  color: #435065;
}

.plan-primary-button[disabled],
.plan-secondary-button[disabled] {
  opacity: 0.48;
}

.plan-loading {
  display: flex;
  flex-direction: column;
  gap: 18rpx;
  padding: 30rpx 0;
}

.plan-skeleton {
  height: 120rpx;
  border-radius: 20rpx;
  background: #e9edf2;
}

.plan-skeleton-lg {
  height: 300rpx;
}

.plan-skeleton-sm {
  width: 68%;
}

.plan-range-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 24rpx 0 20rpx;
}

.plan-range-title {
  color: #172033;
  font-size: 34rpx;
  font-weight: 740;
}

.plan-range-actions {
  display: flex;
  gap: 10rpx;
}

.plan-range-button {
  display: flex;
  width: 58rpx;
  height: 58rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 1rpx solid #e3e7ed;
  border-radius: 16rpx;
  background: #ffffff;
  color: #657184;
  font-size: 32rpx;
}

.plan-big-week {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 3rpx;
  padding: 24rpx 16rpx;
  border: 1rpx solid #e3e7ed;
  border-radius: 24rpx;
  background: #ffffff;
}

.plan-big-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  margin: 0;
  padding: 8rpx 0 6rpx;
  border: 0;
  border-radius: 18rpx;
  background: transparent;
  color: #8b95a5;
  font-size: 16rpx;
  font-weight: 650;
}

.plan-big-day-number {
  color: #4b576a;
  font-size: 22rpx;
  font-weight: 720;
}

.plan-big-day-count {
  display: flex;
  width: 34rpx;
  height: 28rpx;
  align-items: center;
  justify-content: center;
  border-radius: 8rpx;
  background: #f2f4f7;
  color: #7f8998;
  font-size: 15rpx;
  font-weight: 700;
}

.plan-big-day.active {
  background: #172033;
  color: rgba(255, 255, 255, 0.62);
}

.plan-big-day.active .plan-big-day-number {
  color: #ffffff;
}

.plan-big-day.active .plan-big-day-count {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

.plan-day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18rpx;
  margin-top: 28rpx;
}

.plan-day-copy {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10rpx;
}

.plan-day-title {
  color: #172033;
  font-size: 26rpx;
  font-weight: 720;
}

.plan-day-note {
  color: #758093;
  font-size: 18rpx;
  font-weight: 600;
}

.plan-day-status {
  padding: 8rpx 12rpx;
  border-radius: 10rpx;
  background: #eaf7f1;
  color: #17845b;
  font-size: 17rpx;
  font-weight: 700;
  white-space: nowrap;
}

.plan-timeline {
  position: relative;
  margin-top: 20rpx;
  padding-left: 92rpx;
}

.plan-timeline::before {
  content: '';
  position: absolute;
  top: 34rpx;
  bottom: 34rpx;
  left: 72rpx;
  width: 1rpx;
  background: #e3e7ed;
}

.plan-time-item {
  position: relative;
  display: block;
  width: 100%;
  margin: 0 0 16rpx;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
}

.plan-time-label {
  position: absolute;
  top: 28rpx;
  left: -92rpx;
  width: 56rpx;
  color: #7f8998;
  font-size: 16rpx;
  font-weight: 700;
  text-align: right;
}

.plan-time-dot {
  position: absolute;
  top: 31rpx;
  left: -27rpx;
  z-index: 2;
  width: 13rpx;
  height: 13rpx;
  border: 3rpx solid #ffffff;
  border-radius: 50%;
  background: #b8c0cc;
  box-shadow: 0 0 0 1rpx #d8dde5;
}

.plan-time-item.current .plan-time-dot {
  background: #17845b;
  box-shadow: 0 0 0 1rpx #17845b;
}

.plan-time-card {
  padding: 22rpx;
  border: 1rpx solid #e3e7ed;
  border-radius: 20rpx;
  background: #ffffff;
}

.plan-time-item.current .plan-time-card {
  border-color: #cfe5da;
  background: #fbfefc;
}

.plan-time-title {
  display: block;
  color: #283347;
  font-size: 23rpx;
  font-weight: 670;
  line-height: 1.42;
}

.plan-time-meta {
  margin-top: 10rpx;
  font-size: 17rpx;
}

.plan-week-note {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-top: 22rpx;
  padding: 20rpx;
  border: 1rpx solid #f0dfc8;
  border-radius: 20rpx;
  background: #fff5e6;
  color: #7e571f;
  font-size: 19rpx;
  font-weight: 600;
  line-height: 1.55;
}

.plan-week-note-icon {
  display: flex;
  width: 48rpx;
  height: 48rpx;
  flex: 0 0 48rpx;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #ffffff;
  color: #d57a16;
  font-size: 23rpx;
  font-weight: 800;
}

.plan-health-card {
  margin-top: 24rpx;
  padding: 30rpx 28rpx 26rpx;
  border-radius: 28rpx;
  background: #172033;
  color: #ffffff;
}

.plan-health-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 22rpx;
}

.plan-health-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 10rpx;
}

.plan-health-kicker {
  color: rgba(255, 255, 255, 0.52);
  font-size: 18rpx;
  font-weight: 650;
}

.plan-health-title {
  color: #ffffff;
  font-size: 30rpx;
  font-weight: 720;
  line-height: 1.45;
}

.plan-health-ring {
  display: flex;
  width: 124rpx;
  height: 124rpx;
  flex: 0 0 124rpx;
  align-items: center;
  justify-content: center;
  border: 9rpx solid rgba(159, 227, 196, 0.25);
  border-top-color: #9fe3c4;
  border-right-color: #9fe3c4;
  border-radius: 50%;
}

.plan-health-ring-inner {
  display: flex;
  width: 88rpx;
  height: 88rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #172033;
  color: #ffffff;
  font-size: 25rpx;
  font-weight: 760;
}

.plan-health-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16rpx;
  margin-top: 28rpx;
  padding-top: 24rpx;
  border-top: 1rpx solid rgba(255, 255, 255, 0.1);
}

.plan-health-stat {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.plan-health-value {
  color: #ffffff;
  font-size: 30rpx;
  font-weight: 740;
}

.plan-health-label {
  color: rgba(255, 255, 255, 0.5);
  font-size: 16rpx;
  font-weight: 600;
}

.plan-phase-step {
  display: flex;
  width: 100%;
  min-height: 126rpx;
  gap: 18rpx;
  margin: 0;
  padding: 20rpx 22rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #ffffff;
  text-align: left;
}

.plan-phase-step:first-child {
  border-top: 0;
}

.plan-phase-track {
  position: relative;
  width: 34rpx;
  flex: 0 0 34rpx;
}

.plan-phase-step-dot {
  position: relative;
  z-index: 2;
  display: flex;
  width: 32rpx;
  height: 32rpx;
  align-items: center;
  justify-content: center;
  border: 2rpx solid #bcc4cf;
  border-radius: 50%;
  background: #ffffff;
  color: #ffffff;
  font-size: 18rpx;
}

.plan-phase-step-dot.done {
  border-color: #17845b;
  background: #17845b;
}

.plan-phase-step-dot.current {
  border: 8rpx solid #dce8ff;
  background: #285fc7;
}

.plan-phase-step-dot.overdue {
  border-color: #d57a16;
  background: #fff5e6;
}

.plan-phase-track-line {
  position: absolute;
  top: 34rpx;
  bottom: -40rpx;
  left: 15rpx;
  width: 1rpx;
  background: #e1e5eb;
}

.plan-phase-step-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 10rpx;
}

.plan-phase-step-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
}

.plan-phase-step-title {
  color: #2b3548;
  font-size: 23rpx;
  font-weight: 680;
  line-height: 1.4;
}

.plan-phase-status {
  padding: 7rpx 12rpx;
  border-radius: 9rpx;
  font-size: 16rpx;
  font-weight: 700;
  white-space: nowrap;
}

.plan-phase-status.done {
  background: #eaf7f1;
  color: #17845b;
}

.plan-phase-status.current {
  background: #edf2ff;
  color: #285fc7;
}

.plan-phase-status.overdue {
  background: #fff5e6;
  color: #d57a16;
}

.plan-phase-status.next {
  background: #f1f3f6;
  color: #7e8897;
}

.plan-phase-step-meta {
  color: #818b9a;
  font-size: 17rpx;
  font-weight: 550;
}

.plan-switch-row {
  display: flex;
  width: 100%;
  min-height: 122rpx;
  align-items: center;
  gap: 18rpx;
  margin: 0;
  padding: 18rpx 22rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  background: #ffffff;
  text-align: left;
}

.plan-switch-row:first-child {
  border-top: 0;
}

.plan-switch-icon {
  display: flex;
  width: 64rpx;
  height: 64rpx;
  flex: 0 0 64rpx;
  align-items: center;
  justify-content: center;
  border-radius: 18rpx;
  background: #edf2ff;
  color: #285fc7;
  font-size: 23rpx;
  font-weight: 760;
}

.plan-switch-icon.green {
  background: #eaf7f1;
  color: #17845b;
}

.plan-switch-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 6rpx;
}

.plan-switch-title {
  overflow: hidden;
  color: #303a4d;
  font-size: 22rpx;
  font-weight: 670;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plan-switch-meta {
  color: #8b95a4;
  font-size: 17rpx;
}

.plan-switch-count {
  color: #6e798b;
  font-size: 18rpx;
  font-weight: 650;
}

.plan-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: flex-end;
  background: rgba(17, 24, 39, 0.48);
}

.plan-sheet {
  width: 100%;
  max-height: 82vh;
  overflow-y: auto;
  padding: 12rpx 28rpx calc(34rpx + env(safe-area-inset-bottom));
  border-radius: 38rpx 38rpx 0 0;
  background: #ffffff;
}

.plan-sheet-grabber {
  width: 68rpx;
  height: 7rpx;
  margin: 0 auto 24rpx;
  border-radius: 8rpx;
  background: #d9dee6;
}

.plan-sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
  margin-bottom: 24rpx;
}

.plan-sheet-kicker {
  display: block;
  color: #758093;
  font-size: 18rpx;
  font-weight: 650;
}

.plan-sheet-title {
  display: block;
  margin-top: 7rpx;
  color: #172033;
  font-size: 36rpx;
  font-weight: 740;
  line-height: 1.3;
}

.plan-sheet-close {
  display: flex;
  width: 64rpx;
  height: 64rpx;
  flex: 0 0 64rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 18rpx;
  background: #f2f4f7;
  color: #536075;
  font-size: 38rpx;
  font-weight: 300;
}

.plan-option-list {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.plan-option {
  display: flex;
  width: 100%;
  min-height: 112rpx;
  align-items: center;
  gap: 16rpx;
  margin: 0;
  padding: 18rpx;
  border: 1rpx solid #e3e7ed;
  border-radius: 20rpx;
  background: #ffffff;
  text-align: left;
}

.plan-option.active {
  border-color: #aabfe9;
  background: #f7f9ff;
}

.plan-option-radio {
  display: flex;
  width: 34rpx;
  height: 34rpx;
  flex: 0 0 34rpx;
  align-items: center;
  justify-content: center;
  border: 2rpx solid #bec6d1;
  border-radius: 50%;
  color: #ffffff;
  font-size: 18rpx;
}

.plan-option.active .plan-option-radio {
  border-color: #285fc7;
  background: #285fc7;
}

.plan-option-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5rpx;
}

.plan-option-title {
  overflow: hidden;
  color: #303a4d;
  font-size: 23rpx;
  font-weight: 680;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plan-option-meta {
  color: #8b95a4;
  font-size: 18rpx;
}

.plan-option-percent {
  color: #285fc7;
  font-size: 20rpx;
  font-weight: 720;
}

.plan-detail-card {
  padding: 24rpx;
  border: 1rpx solid #e3e7ed;
  border-radius: 20rpx;
  background: #f8f9fb;
}

.plan-detail-title {
  color: #172033;
  font-size: 28rpx;
  font-weight: 720;
  line-height: 1.45;
}

.plan-detail-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 16rpx;
}

.plan-detail-chips text {
  padding: 9rpx 12rpx;
  border-radius: 10rpx;
  background: #ffffff;
  color: #697587;
  font-size: 17rpx;
  font-weight: 600;
}

.plan-phase-detail-tasks {
  overflow: hidden;
  margin-top: 20rpx;
  border: 1rpx solid #e3e7ed;
  border-radius: 20rpx;
}

.plan-phase-detail-task {
  display: flex;
  min-height: 82rpx;
  align-items: flex-start;
  gap: 14rpx;
  padding: 18rpx;
  border-top: 1rpx solid #edf0f4;
  color: #303a4d;
  font-size: 21rpx;
  line-height: 1.5;
}

.plan-phase-detail-task:first-child {
  border-top: 0;
}

.plan-phase-detail-task text.done {
  color: #9099a7;
  text-decoration: line-through;
}

.plan-detail-check {
  width: 26rpx;
  height: 26rpx;
  flex: 0 0 26rpx;
  margin-top: 2rpx;
  border: 2rpx solid #b7c0cd;
  border-radius: 50%;
}

.plan-detail-check.done {
  border-color: #17845b;
  background: #17845b;
}

.plan-form-group {
  margin-top: 22rpx;
}

.plan-form-label {
  display: block;
  margin-bottom: 10rpx;
  color: #4a5669;
  font-size: 21rpx;
  font-weight: 650;
}

.plan-form-input {
  display: flex;
  width: 100%;
  height: 82rpx;
  box-sizing: border-box;
  align-items: center;
  padding: 0 18rpx;
  border: 1rpx solid #dce1e8;
  border-radius: 18rpx;
  background: #f8f9fb;
  color: #172033;
  font-size: 22rpx;
}

.plan-choice-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.plan-choice {
  min-height: 60rpx;
  margin: 0;
  padding: 0 20rpx;
  border: 1rpx solid #dbe0e7;
  border-radius: 999rpx;
  background: #ffffff;
  color: #5d687a;
  font-size: 19rpx;
  font-weight: 620;
}

.plan-choice.active {
  border-color: #9fb5e5;
  background: #edf2ff;
  color: #285fc7;
}

.plan-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14rpx;
}
</style>
