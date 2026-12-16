<script setup>
// 计划工作台：对齐 App 的「当前计划 + 今日 / 本周 / 总览」，保留 AI、导入导出、资料与小组任务
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  ArrowRight, BookOpen, Bot, BrainCircuit, CalendarClock, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock3, Code2,
  Compass, Download, ExternalLink, Feather, FilePlus2, FileText, FileUp, Flag, Gauge,
  GitBranch, Import, Layers, Library, Link2, ListChecks, MessageSquareText,
  MonitorPlay, MoreHorizontal, Music2, Pencil, Plus, RefreshCw, RotateCcw, Save,
  Sparkles, Target, Trash2, Trophy, UserRound, UsersRound, X,
} from '@lucide/vue';
import { api } from '../api.js';
import auth from '../auth.js';
import { fmtDate } from '../utils/noteStatus.js';
import { downloadPlanMd, exportPlanToFeishu } from '../utils/planExport.js';
import CalendarView from './CalendarView.vue';
import ImportPlanDialog from './ImportPlanDialog.vue';
import ManualPlanDialog from './ManualPlanDialog.vue';
import PlanChat from './PlanChat.vue';
import MyTeamTasks from './team/MyTeamTasks.vue';
import TaskPanel from './task/TaskPanel.vue';
import WebPageHeader from './common/WebPageHeader.vue';

const route = useRoute();
const router = useRouter();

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
const LEVEL_OPTIONS = [
  { label: '零基础', value: '零基础' },
  { label: '入门', value: '入门' },
  { label: '进阶', value: '进阶' },
];
const PLATFORM_META = {
  bilibili: { name: 'B站', icon: MonitorPlay, color: '#00a1d6' },
  zhihu: { name: '知乎', icon: BrainCircuit, color: '#0084ff' },
  csdn: { name: 'CSDN', icon: Code2, color: '#cf0000' },
  wechat: { name: '微信公众号', icon: MessageSquareText, color: '#07c160' },
  douyin: { name: '抖音', icon: Music2, color: '#3b3b3b' },
  cnki: { name: '知网', icon: Library, color: '#0b4da2' },
  github: { name: 'GitHub', icon: GitBranch, color: '#181717' },
  tencent: { name: '腾讯视频', icon: MonitorPlay, color: '#ff7218' },
};
const metaOf = (p) => PLATFORM_META[p] || { name: p, icon: Link2, color: '#64748b' };

const plans = ref([]);
const loading = ref(true);
const saving = ref(false);
const selectedKey = ref('');
const activeView = ref('today');
const selectedDate = ref(todayKey);
const weekStart = ref(mondayKey(todayKey));
const todayDoneOpen = ref(false);

const planSwitchDlg = ref(false);
const taskDlg = ref(false);
const phaseDlg = ref(false);
const calendarDlg = ref(false);
const teamDlg = ref(false);
const newTaskDlg = ref(false);
const studyQuickDlg = ref(false);
const studyGenerating = ref(false);
const resourcesExpanded = ref(false);

const taskPos = reactive({ phaseIndex: 0, taskIndex: 0 });
const taskTitleDraft = ref('');
const phaseIndex = ref(0);
const phaseEdit = ref(false);
const phaseForm = reactive({ phase: '', date: '', check_standard: '', week_hours: 0 });
const taskDraft = reactive({ title: '', date: todayKey, time: '20:00', duration: 30, phaseIndex: 0 });
const studyQuick = reactive({ topic: '', level: '零基础', goal: '', hours: 10 });

const manualDlg = ref(false);
const manualMode = ref('schedule');
const importDlg = ref(false);
const importMode = ref('schedule');
const competitions = ref([]);

const chatOpen = ref(false);
const chatMode = ref('schedule');
const chatScheduleId = ref(null);
const chatStudyId = ref(null);
const chatCompId = ref(null);

const fsBusy = ref(false);
const optimizing = ref(false);

const selectedPlan = computed(() => plans.value.find((p) => p.key === selectedKey.value) || null);
const selectedPlanTitle = computed(() => selectedPlan.value?.title || '我的计划');

const phaseModels = computed(() => {
  const row = selectedPlan.value;
  if (!row?.plan?.phases) return [];
  return row.plan.phases.map((phase, pIndex) => {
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
      phaseIndex: pIndex,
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

function taskDisplay(rawTask, phase, pIndex, tIndex) {
  return {
    ...rawTask,
    id: `${selectedKey.value}|${pIndex}|${tIndex}`,
    taskIndex: tIndex,
    phaseIndex: pIndex,
    phaseName: phase.phase || '未命名阶段',
    date: validDateKey(rawTask.date) ? rawTask.date : addDays(todayKey, scheduleOffset(tIndex)),
    time: validTime(rawTask.time) ? rawTask.time : defaultTimes[tIndex % defaultTimes.length],
    duration: Number(rawTask.duration) > 0 ? Number(rawTask.duration) : defaultDurations[tIndex % defaultDurations.length],
  };
}

const scheduledTasks = computed(() => {
  const phase = activePhase.value;
  if (!phase) return [];
  return phase.tasks.map((task, index) => taskDisplay(task, phase, phase.phaseIndex, index));
});

const overduePhases = computed(() => phaseModels.value.filter((phase) => phase.status === 'overdue'));
const overdueTaskCount = computed(() => overduePhases.value.reduce(
  (count, phase) => count + phase.tasks.filter((task) => !task.done).length,
  0,
));
const overduePhaseIndex = computed(() => overduePhases.value[0]?.phaseIndex ?? activePhaseIndex.value);

const tasksForDate = (date) => scheduledTasks.value.filter((task) => task.date === date).sort((a, b) => a.time.localeCompare(b.time));
const todayTasks = computed(() => tasksForDate(todayKey));
const featuredTask = computed(() => todayTasks.value.find((task) => !task.done) || null);
const nextTasks = computed(() => todayTasks.value.filter((task) => !task.done).slice(1));
const todayDoneTasks = computed(() => todayTasks.value.filter((task) => task.done));
const todayDoneCount = computed(() => todayDoneTasks.value.length);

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
  if (!selectedPlan.value) return '还没有计划';
  if (overdueTaskCount.value) return `前序阶段有 ${overdueTaskCount.value} 项未完成，当前计划需要重排`;
  if (planPercent.value >= 100) return '当前计划已完成，可以进入复盘与成果整理';
  return `当前处于${activePhase.value?.phase || '计划执行'}阶段，节奏正常`;
});
const currentWeekHours = computed(() => activePhase.value?.weekHours || Number(selectedPlan.value?.hours) || 0);
const sumDuration = (tasks) => tasks.reduce((sum, task) => sum + Number(task.duration || 0), 0);

const selectedPhase = computed(() => phaseModels.value[phaseIndex.value] || null);
const selectedPhaseRaw = computed(() => selectedPlan.value?.plan?.phases?.[phaseIndex.value] || null);
const selectedTaskRaw = computed(() => selectedPlan.value?.plan?.phases?.[taskPos.phaseIndex]?.tasks?.[taskPos.taskIndex] || null);
const selectedTask = computed(() => {
  if (!selectedTaskRaw.value) return null;
  const phase = selectedPlan.value.plan.phases[taskPos.phaseIndex];
  return taskDisplay(selectedTaskRaw.value, phase, taskPos.phaseIndex, taskPos.taskIndex);
});

const studyResources = computed(() => selectedPlan.value?.kind === 'study' ? (selectedPlan.value.resources || []) : []);
const shownResources = computed(() => resourcesExpanded.value ? studyResources.value : studyResources.value.slice(0, 8));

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
function phaseStatusText(status) {
  return { done: '已完成', current: '进行中', overdue: '需补完', next: '未开始' }[status] || '未开始';
}

function mapSchedulePlan(row) {
  return {
    key: `comp-${row.id}`,
    kind: 'comp',
    rawId: row.id,
    compId: row.comp_id || null,
    title: (row.plan?.summary || '').replace(/（自编计划）$/, '') || row.comp_name || row.short_name || '我的备赛计划',
    typeLabel: row.comp_id ? '竞赛备赛' : '自编计划',
    created: row.create_time || '',
    isCustom: !!row.is_custom,
    plan: {
      ...(row.plan || {}),
      phases: Array.isArray(row.plan?.phases) ? row.plan.phases : [],
    },
    resources: [],
    resourcesLoaded: true,
    source: row,
  };
}

function mapStudyPlan(row) {
  return {
    key: `study-${row.id}`,
    kind: 'study',
    rawId: row.id,
    compId: null,
    title: row.topic || '学习计划',
    typeLabel: '学习计划',
    created: row.create_time || '',
    level: row.level || '',
    goal: row.goal || '',
    hours: row.hours || 0,
    plan: {
      ...(row.plan || {}),
      summary: row.plan?.summary || row.goal || '',
      phases: Array.isArray(row.plan?.phases) ? row.plan.phases : [],
    },
    resources: [],
    resourcesLoaded: false,
    source: row,
  };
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
function planIcon(row) {
  if (row?.kind === 'study') return BookOpen;
  if (row?.kind === 'comp' && row.compId) return Trophy;
  return FileText;
}
function planKindLabel(row) {
  return row?.typeLabel || (row?.kind === 'study' ? '学习计划' : '备赛计划');
}

async function ensureStudyDetail(plan) {
  if (!plan || plan.kind !== 'study' || plan.resourcesLoaded) return;
  try {
    const detail = await api.studyDetail(plan.rawId);
    const target = plans.value.find((p) => p.key === plan.key);
    if (!target) return;
    if (detail?.plan) target.plan = detail.plan;
    target.resources = Array.isArray(detail?.resources) ? detail.resources : [];
    target.resourcesLoaded = true;
  } catch {
    plan.resourcesLoaded = true;
  }
}

async function loadPlans(preferredKey = '') {
  loading.value = true;
  try {
    const [scheduleRes, studyRes] = await Promise.allSettled([api.scheduleList(), api.studyList()]);
    const next = [];
    if (scheduleRes.status === 'fulfilled') {
      for (const row of scheduleRes.value || []) next.push(mapSchedulePlan(row));
    }
    if (studyRes.status === 'fulfilled') {
      for (const row of studyRes.value || []) next.push(mapStudyPlan(row));
    }
    next.sort((a, b) => String(b.created).localeCompare(String(a.created)));
    plans.value = next;
    const wanted = preferredKey || selectedKey.value;
    if (wanted && next.some((p) => p.key === wanted)) {
      selectedKey.value = wanted;
    } else {
      const firstOpen = next.find((p) => planPercentOf(p) < 100);
      selectedKey.value = firstOpen?.key || next[0]?.key || '';
    }
    if (scheduleRes.status === 'rejected' && studyRes.status === 'rejected') {
      throw scheduleRes.reason || studyRes.reason;
    }
    await ensureStudyDetail(selectedPlan.value);
  } catch (e) {
    ElMessage.error(`加载计划失败：${e.message}`);
  } finally {
    loading.value = false;
  }
}

function resetCalendarPosition() {
  selectedDate.value = todayKey;
  weekStart.value = mondayKey(todayKey);
}

async function selectPlan(plan) {
  if (!plan) return;
  selectedKey.value = plan.key;
  activeView.value = 'today';
  resetCalendarPosition();
  resourcesExpanded.value = false;
  planSwitchDlg.value = false;
  taskDlg.value = false;
  phaseDlg.value = false;
  await ensureStudyDetail(plan);
}

function selectView(view) {
  activeView.value = view;
  if (view !== 'week') resetCalendarPosition();
}

function shiftWeek(days) {
  weekStart.value = addDays(weekStart.value, Number(days));
  const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart.value, index));
  if (!dates.includes(selectedDate.value)) selectedDate.value = dates[0];
}

async function persistSelectedPlan() {
  const plan = selectedPlan.value;
  if (!plan) return false;
  saving.value = true;
  try {
    if (plan.kind === 'study') await api.studyUpdate(plan.rawId, plan.plan);
    else await api.scheduleEdit(plan.rawId, { phases: plan.plan.phases || [] });
    return true;
  } catch (e) {
    ElMessage.error(`保存失败：${e.message}`);
    return false;
  } finally {
    saving.value = false;
  }
}

async function mutateSelectedPlan(mutator, options = {}) {
  const plan = selectedPlan.value;
  if (!plan) return false;
  const snapshot = JSON.stringify(plan.plan);
  mutator(plan);
  const ok = await persistSelectedPlan();
  if (!ok) {
    plan.plan = JSON.parse(snapshot);
    return false;
  }
  if (plan.kind === 'comp') plan.isCustom = true;
  if (options.message) ElMessage.success(options.message);
  return true;
}

async function toggleTaskAt(pIndex, tIndex) {
  const raw = selectedPlan.value?.plan?.phases?.[pIndex]?.tasks?.[tIndex];
  if (!raw) return;
  await mutateSelectedPlan((plan) => {
    const task = plan.plan.phases[pIndex].tasks[tIndex];
    task.done = !task.done;
    task.done_at = task.done ? todayKey : null;
  });
}

function openTask(pIndex, tIndex) {
  taskPos.phaseIndex = pIndex;
  taskPos.taskIndex = tIndex;
  const raw = selectedPlan.value?.plan?.phases?.[pIndex]?.tasks?.[tIndex];
  if (!raw) return;
  taskTitleDraft.value = raw.text || '';
  taskDlg.value = true;
}

async function toggleSelectedTask() {
  if (!selectedTask.value) return;
  await toggleTaskAt(taskPos.phaseIndex, taskPos.taskIndex);
}

async function postponeSelectedTask() {
  const task = selectedTask.value;
  if (!task || task.done) return;
  const nextDate = addDays(task.date, 1);
  const ok = await mutateSelectedPlan((plan) => {
    const raw = plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex];
    raw.date = nextDate;
    raw.time = task.time;
    raw.duration = task.duration;
  }, { message: '任务已推迟到明天' });
  if (ok) taskDlg.value = false;
}

async function renameSelectedTask() {
  const text = taskTitleDraft.value.trim();
  if (!text) {
    ElMessage.warning('任务名称不能为空');
    taskTitleDraft.value = selectedTask.value?.text || '';
    return;
  }
  if (text === selectedTask.value?.text) return;
  await mutateSelectedPlan((plan) => {
    plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex].text = text;
  });
}

async function deleteSelectedTask() {
  if (!selectedTask.value) return;
  try {
    await ElMessageBox.confirm(`删除任务「${selectedTask.value.text}」？`, '删除任务', { type: 'warning' });
  } catch { return; }
  const ok = await mutateSelectedPlan((plan) => {
    plan.plan.phases[taskPos.phaseIndex].tasks.splice(taskPos.taskIndex, 1);
  }, { message: '任务已删除' });
  if (ok) taskDlg.value = false;
}

async function setSelectedTaskMeta(patch) {
  await mutateSelectedPlan((plan) => {
    Object.assign(plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex], patch);
  });
}

function deriveDone(task) {
  if (task.mode !== 'multi') return;
  const recs = task.completions || [];
  const target = task.target || 3;
  task.done = recs.length >= target;
  task.done_at = recs[target - 1]?.at || null;
  task.done_by = recs[target - 1]?.by || null;
}

async function completeSelectedOnce() {
  await mutateSelectedPlan((plan) => {
    const task = plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex];
    task.completions = [...(task.completions || []), {
      by: auth.user?.nickname || auth.user?.username || '我',
      at: todayKey,
      uid: auth.user?.id ?? null,
    }];
    deriveDone(task);
  });
}

async function undoSelectedComplete(index) {
  await mutateSelectedPlan((plan) => {
    const task = plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex];
    const recs = [...(task.completions || [])];
    if (!Number.isInteger(index) || index < 0 || index >= recs.length) return;
    recs.splice(index, 1);
    task.completions = recs;
    deriveDone(task);
  });
}

async function setSelectedTaskMode(mode) {
  await mutateSelectedPlan((plan) => {
    const task = plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex];
    const wasDone = !!task.done;
    const previousMode = task.mode || 'once';
    if (mode === 'multi') {
      task.mode = 'multi';
      task.target = task.target || 3;
      task.completions = task.completions || [];
      if (previousMode !== 'multi' && wasDone && (task.done_at || task.done_by)) {
        task.completions = [{ by: task.done_by || '已完成', at: task.done_at || todayKey, uid: null }];
      }
    } else {
      task.mode = 'once';
      task.target = null;
      task.completions = [];
    }
    deriveDone(task);
  });
}

async function setSelectedTaskTarget(value) {
  const target = Number(value);
  if (!Number.isInteger(target) || target < 1 || target > 100) return;
  await mutateSelectedPlan((plan) => {
    const task = plan.plan.phases[taskPos.phaseIndex].tasks[taskPos.taskIndex];
    task.target = target;
    deriveDone(task);
  });
}

async function splitSelectedTask(subtasks) {
  const items = subtasks || [];
  if (!items.length) return;
  const ok = await mutateSelectedPlan((plan) => {
    plan.plan.phases[taskPos.phaseIndex].tasks.splice(
      taskPos.taskIndex,
      1,
      ...items.map((text) => ({
        text, done: false, done_at: null, date: null, time: null, duration: 0,
        stars: null, links: [], mode: 'once', target: null, completions: [],
      })),
    );
  }, { message: '已拆分为子任务' });
  if (ok) taskDlg.value = false;
}

function openNewTask(targetPhase = null) {
  if (!auth.token) return goLogin();
  if (!selectedPlan.value) {
    ElMessage.warning('先制定或选择一份计划');
    return;
  }
  taskDraft.phaseIndex = Number.isInteger(targetPhase) ? targetPhase : activePhaseIndex.value;
  taskDraft.title = '';
  taskDraft.date = activeView.value === 'week' ? selectedDate.value : todayKey;
  taskDraft.time = '20:00';
  taskDraft.duration = 30;
  newTaskDlg.value = true;
}

async function createTask() {
  const title = taskDraft.title.trim();
  if (!title) return ElMessage.warning('请输入任务名称');
  if (!selectedPlan.value) return;
  if (!selectedPlan.value.plan.phases?.length) {
    selectedPlan.value.plan.phases = [{ phase: '第一阶段', date: '', check_standard: '', week_hours: 0, tasks: [] }];
  }
  const targetPhase = Math.max(0, Math.min(
    Number.isInteger(taskDraft.phaseIndex) ? taskDraft.phaseIndex : activePhaseIndex.value,
    selectedPlan.value.plan.phases.length - 1,
  ));
  const ok = await mutateSelectedPlan((plan) => {
    plan.plan.phases[targetPhase].tasks = plan.plan.phases[targetPhase].tasks || [];
    plan.plan.phases[targetPhase].tasks.push({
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
  }, { message: '任务已添加' });
  if (!ok) return;
  newTaskDlg.value = false;
  if (targetPhase === activePhaseIndex.value) {
    selectedDate.value = taskDraft.date;
    weekStart.value = mondayKey(taskDraft.date);
    activeView.value = taskDraft.date === todayKey ? 'today' : 'week';
  } else {
    phaseIndex.value = targetPhase;
    phaseDlg.value = true;
  }
}

function openPhase(index) {
  const phase = phaseModels.value[index];
  if (!phase) return;
  phaseIndex.value = Number(index);
  phaseEdit.value = false;
  phaseDlg.value = true;
}

function startPhaseEdit() {
  const raw = selectedPhaseRaw.value;
  if (!raw) return;
  phaseForm.phase = raw.phase || '';
  phaseForm.date = raw.date || '';
  phaseForm.check_standard = raw.check_standard || '';
  phaseForm.week_hours = Number(raw.week_hours) || 0;
  phaseEdit.value = true;
}

async function savePhaseEdit() {
  if (!phaseForm.phase.trim()) return ElMessage.warning('阶段名称不能为空');
  const ok = await mutateSelectedPlan((plan) => {
    const raw = plan.plan.phases[phaseIndex.value];
    raw.phase = phaseForm.phase.trim();
    raw.date = phaseForm.date.trim();
    raw.check_standard = phaseForm.check_standard.trim();
    raw.week_hours = Number(phaseForm.week_hours) || 0;
  }, { message: '阶段已更新' });
  if (ok) phaseEdit.value = false;
}

async function addPhaseAfter(index) {
  const insertAt = Math.max(0, Number(index) + 1 || 0);
  const ok = await mutateSelectedPlan((plan) => {
    plan.plan.phases = plan.plan.phases || [];
    plan.plan.phases.splice(insertAt, 0, {
      phase: '新阶段', date: '', check_standard: '', week_hours: 0, tasks: [],
    });
  }, { message: '已新增阶段' });
  if (!ok) return;
  phaseIndex.value = insertAt;
  phaseDlg.value = true;
  startPhaseEdit();
}

async function deleteSelectedPhase() {
  const plan = selectedPlan.value;
  if (!plan || (plan.plan.phases || []).length <= 1) return ElMessage.warning('至少保留一个阶段');
  const phase = plan.plan.phases[phaseIndex.value];
  try {
    await ElMessageBox.confirm(`删除「${phase.phase || '该阶段'}」？阶段任务会一并删除`, '删除阶段', { type: 'warning' });
  } catch { return; }
  const ok = await mutateSelectedPlan((p) => {
    p.plan.phases.splice(phaseIndex.value, 1);
  }, { message: '阶段已删除' });
  if (ok) phaseDlg.value = false;
}

function openTaskFromPhase(tIndex) {
  const pIndex = phaseIndex.value;
  phaseDlg.value = false;
  openTask(pIndex, tIndex);
}

async function openManual(kind) {
  if (kind === 'schedule' && !competitions.value.length) {
    try { competitions.value = await api.competitions(); } catch { /* 允许自定义标题 */ }
  }
  manualMode.value = kind;
  manualDlg.value = true;
}

function openImport(kind) {
  importMode.value = kind;
  importDlg.value = true;
}

function openAiCreate(kind) {
  chatMode.value = kind;
  chatScheduleId.value = null;
  chatStudyId.value = null;
  chatCompId.value = null;
  chatOpen.value = true;
}

function openAiEditSelected() {
  const plan = selectedPlan.value;
  if (!plan) return;
  chatMode.value = plan.kind === 'study' ? 'study-edit' : 'schedule-edit';
  chatScheduleId.value = plan.kind === 'comp' ? plan.rawId : null;
  chatStudyId.value = plan.kind === 'study' ? plan.rawId : null;
  chatCompId.value = plan.kind === 'comp' ? plan.compId : null;
  chatOpen.value = true;
}

function openStudyQuick() {
  studyQuick.topic = '';
  studyQuick.level = '零基础';
  studyQuick.goal = '';
  studyQuick.hours = 10;
  studyQuickDlg.value = true;
}

async function generateStudyQuick() {
  const topic = studyQuick.topic.trim();
  if (!topic) return ElMessage.warning('请先输入学习主题');
  studyGenerating.value = true;
  try {
    const res = await api.studyPlan({
      topic,
      level: studyQuick.level,
      goal: studyQuick.goal.trim() || undefined,
      hours: studyQuick.hours,
    });
    studyQuickDlg.value = false;
    await loadPlans(`study-${res.id}`);
    ElMessage.success('学习计划已生成');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    studyGenerating.value = false;
  }
}

async function onPlanCreated(mode, res) {
  const key = mode === 'study' ? `study-${res?.id}` : `comp-${res?.id}`;
  await loadPlans(key);
}

async function onChatDone(result) {
  const mode = chatMode.value;
  chatOpen.value = false;
  const key = mode === 'study' || mode === 'study-edit'
    ? `study-${result?.plan_id || selectedPlan.value?.rawId}`
    : mode === 'schedule' || mode === 'schedule-edit'
      ? `comp-${result?.plan_id || selectedPlan.value?.rawId}`
      : selectedKey.value;
  await loadPlans(key);
  ElMessage.success(mode.endsWith('-edit') ? '计划已按对话修改' : '计划已生成');
}

async function optimizeSelected() {
  const plan = selectedPlan.value;
  if (!plan || plan.kind !== 'comp') return;
  optimizing.value = true;
  try {
    const res = await api.scheduleOptimize(plan.rawId);
    plan.plan = { ...plan.plan, phases: res.plan?.phases || [] };
    plan.isCustom = false;
    ElMessage.success('AI 已生成优化版计划，已完成任务已保留');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    optimizing.value = false;
  }
}

async function exportMarkdownSelected() {
  const plan = selectedPlan.value;
  if (!plan) return;
  if (plan.kind === 'comp') {
    window.open(api.scheduleExportUrl(plan.rawId), '_blank');
  } else {
    downloadPlanMd(plan.title, plan.title, plan.plan);
  }
  ElMessage.success('已导出 Markdown');
}

function exportExcelSelected() {
  const plan = selectedPlan.value;
  if (!plan || plan.kind !== 'comp') return;
  window.open(api.scheduleExportUrl(plan.rawId, 'excel'), '_blank');
}

async function exportFeishuSelected() {
  const plan = selectedPlan.value;
  if (!plan || fsBusy.value) return;
  fsBusy.value = true;
  try {
    const res = await exportPlanToFeishu(plan.title, plan.plan);
    ElMessage.success(`已创建飞书文档：${res.title}`);
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    fsBusy.value = false;
  }
}

async function deleteSelectedPlan() {
  const plan = selectedPlan.value;
  if (!plan) return;
  try {
    await ElMessageBox.confirm(`删除计划「${plan.title}」？任务进度会一并删除`, '删除计划', { type: 'warning' });
  } catch { return; }
  try {
    if (plan.kind === 'study') await api.studyDelete(plan.rawId);
    else await api.scheduleDelete(plan.rawId);
    planSwitchDlg.value = false;
    taskDlg.value = false;
    phaseDlg.value = false;
    ElMessage.success('计划已删除');
    await loadPlans();
  } catch (e) {
    ElMessage.error(e.message);
  }
}

function openCalendar() {
  calendarDlg.value = true;
}
function openTeam() {
  teamDlg.value = true;
}

function handleCreateCommand(command) {
  if (command === 'comp-ai') openAiCreate('schedule');
  else if (command === 'comp-manual') openManual('schedule');
  else if (command === 'comp-import') openImport('schedule');
  else if (command === 'study-ai') openAiCreate('study');
  else if (command === 'study-quick') openStudyQuick();
  else if (command === 'study-manual') openManual('study');
  else if (command === 'study-import') openImport('study');
}

function handleMoreCommand(command) {
  if (command === 'ai-edit') openAiEditSelected();
  else if (command === 'optimize') optimizeSelected();
  else if (command === 'export-md') exportMarkdownSelected();
  else if (command === 'export-excel') exportExcelSelected();
  else if (command === 'export-feishu') exportFeishuSelected();
  else if (command === 'refresh') loadPlans();
  else if (command === 'team') openTeam();
  else if (command === 'delete') deleteSelectedPlan();
}

function goLogin() {
  router.push(`/login?redirect=${encodeURIComponent(route.fullPath)}`);
}

function applyRouteIntent() {
  const tab = String(route.query.tab || '');
  const wantedView = String(route.query.view || '');
  if (viewOptions.some((v) => v.key === wantedView)) activeView.value = wantedView;
  if (tab === 'calendar') calendarDlg.value = true;
  else if (tab === 'team') teamDlg.value = true;
  else if (tab === 'study') {
    const row = plans.value.find((p) => p.kind === 'study');
    if (row) selectPlan(row);
  } else if (tab === 'comp') {
    const row = plans.value.find((p) => p.kind === 'comp');
    if (row) selectPlan(row);
  }
}

watch(activeView, (view) => {
  if (!route.query.tab && route.query.view !== view) {
    router.replace({ query: { ...route.query, view } }).catch(() => {});
  }
});

onMounted(async () => {
  if (!auth.token) {
    loading.value = false;
    return;
  }
  await loadPlans();
  applyRouteIntent();
});
</script>

<template>
  <main class="schedule-page plan-page">
    <WebPageHeader
      :icon="CalendarDays"
      eyebrow="PLANNING"
      title="计划"
      description="围绕当前计划推进今日任务，查看本周节奏与阶段路线。"
      tone="green"
    >
      <template v-if="auth.token && plans.length" #actions>
        <el-button type="primary" @click="openNewTask()"><Plus :size="15" />新建任务</el-button>
        <el-dropdown trigger="click" @command="handleCreateCommand">
          <el-button><FilePlus2 :size="15" />制定计划<ChevronDown :size="13" /></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item disabled>竞赛备赛</el-dropdown-item>
              <el-dropdown-item command="comp-ai"><Bot :size="14" />AI 对话生成</el-dropdown-item>
              <el-dropdown-item command="comp-manual"><Pencil :size="14" />自编计划</el-dropdown-item>
              <el-dropdown-item command="comp-import"><Import :size="14" />导入计划</el-dropdown-item>
              <el-dropdown-item divided disabled>学习计划</el-dropdown-item>
              <el-dropdown-item command="study-ai"><Bot :size="14" />AI 对话生成</el-dropdown-item>
              <el-dropdown-item command="study-quick"><Sparkles :size="14" />快速生成</el-dropdown-item>
              <el-dropdown-item command="study-manual"><Pencil :size="14" />自编计划</el-dropdown-item>
              <el-dropdown-item command="study-import"><Import :size="14" />导入计划</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button @click="openCalendar"><CalendarDays :size="15" />月历</el-button>
      </template>
    </WebPageHeader>

    <div v-if="!auth.token" class="plan-empty-card">
      <span class="plan-empty-icon"><CalendarDays :size="28" /></span>
      <h2>登录后查看计划</h2>
      <p>计划会保存到账号，并在不同设备间同步。</p>
      <el-button type="primary" @click="goLogin">去登录</el-button>
    </div>

    <div v-else-if="loading && !plans.length" class="plan-skeleton-wrap">
      <div class="plan-skeleton lg"></div>
      <div class="plan-skeleton"></div>
      <div class="plan-skeleton sm"></div>
    </div>

    <div v-else-if="!plans.length" class="plan-empty-card">
      <span class="plan-empty-icon"><ListChecks :size="28" /></span>
      <h2>还没有计划</h2>
      <p>先选择一种方式，把目标拆成可以直接执行的阶段任务。</p>
      <div class="plan-empty-actions">
        <el-button type="primary" @click="openManual('schedule')"><Pencil :size="15" />自编备赛计划</el-button>
        <el-button @click="openStudyQuick"><Sparkles :size="15" />制定学习计划</el-button>
        <el-button @click="router.push('/')"><Trophy :size="15" />去看竞赛</el-button>
      </div>
    </div>

    <template v-else>
      <section class="plan-context">
        <button type="button" class="plan-switcher" @click="planSwitchDlg = true">
          <span class="plan-switcher-icon"><component :is="planIcon(selectedPlan)" :size="18" /></span>
          <span class="plan-switcher-copy">
            <small>当前计划 · {{ planKindLabel(selectedPlan) }}</small>
            <strong>{{ selectedPlanTitle }}</strong>
          </span>
          <span class="plan-switcher-percent">{{ planPercent }}%</span>
          <ChevronDown :size="16" />
        </button>

        <div class="plan-segment" role="tablist" aria-label="计划视图">
          <button
            v-for="item in viewOptions"
            :key="item.key"
            type="button"
            :class="{ active: activeView === item.key }"
            @click="selectView(item.key)"
          >
            {{ item.label }}
          </button>
        </div>

        <el-dropdown trigger="click" @command="handleMoreCommand">
          <el-button circle plain title="更多计划操作" aria-label="更多计划操作"><MoreHorizontal :size="18" /></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="ai-edit"><Bot :size="14" />AI 修改当前计划</el-dropdown-item>
              <el-dropdown-item v-if="selectedPlan?.kind === 'comp'" command="optimize" :disabled="optimizing">
                <Sparkles :size="14" />AI 优化
              </el-dropdown-item>
              <el-dropdown-item divided command="export-md"><Download :size="14" />导出 Markdown</el-dropdown-item>
              <el-dropdown-item v-if="selectedPlan?.kind === 'comp'" command="export-excel"><FileText :size="14" />导出 Excel</el-dropdown-item>
              <el-dropdown-item command="export-feishu" :disabled="fsBusy"><Feather :size="14" />导出到飞书</el-dropdown-item>
              <el-dropdown-item divided command="refresh"><RefreshCw :size="14" />刷新计划</el-dropdown-item>
              <el-dropdown-item command="team"><UsersRound :size="14" />小组任务</el-dropdown-item>
              <el-dropdown-item command="delete" divided><Trash2 :size="14" />删除当前计划</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </section>

      <div class="plan-content" v-loading="loading">
        <template v-if="activeView === 'today'">
          <button v-if="overdueTaskCount" type="button" class="plan-attention" @click="openPhase(overduePhaseIndex)">
            <span class="plan-attention-mark"><CircleAlert :size="18" /></span>
            <span class="plan-attention-copy">
              <b>前序阶段有 {{ overdueTaskCount }} 项未完成</b>
              <small>建议先重排到本周，再继续当前阶段</small>
            </span>
            <span class="plan-attention-action">查看<ChevronRight :size="14" /></span>
          </button>

          <div class="plan-two-col">
            <div class="plan-main-col">
              <section v-if="featuredTask" class="plan-focus-card" @click="openTask(featuredTask.phaseIndex, featuredTask.taskIndex)">
                <div class="plan-focus-top">
                  <div>
                    <span class="plan-focus-kicker"><i></i>下一步 · 优先完成</span>
                    <h2>{{ featuredTask.text }}</h2>
                    <div class="plan-focus-meta">
                      <span><Clock3 :size="14" />{{ featuredTask.duration }} 分钟</span>
                      <span>{{ featuredTask.phaseName }}</span>
                    </div>
                  </div>
                  <span class="plan-focus-arrow"><ArrowRight :size="20" /></span>
                </div>
                <div class="plan-focus-bottom">
                  <div class="plan-focus-progress"><i :style="{ width: weekPercent + '%' }"></i></div>
                  <span>本周 {{ weekDone }} / {{ weekTasks.length }}</span>
                </div>
              </section>
              <section v-else class="plan-empty-inline">
                <span class="plan-empty-icon small"><CircleCheck :size="22" /></span>
                <div>
                  <b>今天的关键任务已完成</b>
                  <p>可以检查本周剩余任务，或提前开始下一步。</p>
                </div>
              </section>

              <section class="plan-panel">
                <div class="plan-panel-head">
                  <h3>接下来</h3>
                  <span>{{ nextTasks.length ? `${nextTasks.length} 项 · 约 ${sumDuration(nextTasks)} 分钟` : '暂无其他任务' }}</span>
                </div>
                <div v-if="nextTasks.length" class="plan-task-list">
                  <button
                    v-for="task in nextTasks"
                    :key="task.id"
                    type="button"
                    class="plan-task-row"
                    @click="openTask(task.phaseIndex, task.taskIndex)"
                  >
                    <span class="plan-check" @click.stop="toggleTaskAt(task.phaseIndex, task.taskIndex)"></span>
                    <span class="plan-task-copy">
                      <b>{{ task.text }}</b>
                      <small>{{ task.phaseName }} · {{ task.time }} · 约 {{ task.duration }} 分钟</small>
                    </span>
                    <ChevronRight :size="16" />
                  </button>
                </div>
                <div v-else class="plan-row-empty">没有其他待办任务</div>
                <button v-if="todayDoneCount" type="button" class="plan-done-strip" @click="todayDoneOpen = !todayDoneOpen">
                  <span><CircleCheck :size="15" />今日已完成 {{ todayDoneCount }} 项</span>
                  <ChevronDown :size="15" :class="{ rotated: todayDoneOpen }" />
                </button>
                <div v-if="todayDoneOpen && todayDoneTasks.length" class="plan-done-list">
                  <button
                    v-for="task in todayDoneTasks"
                    :key="task.id"
                    type="button"
                    @click="toggleTaskAt(task.phaseIndex, task.taskIndex)"
                  >
                    <Check :size="13" />
                    <span>{{ task.text }}</span>
                  </button>
                </div>
              </section>
            </div>

            <aside class="plan-side-col">
              <section class="plan-panel week-rhythm-card">
                <div class="plan-panel-head">
                  <h3>本周节奏</h3>
                  <span>{{ weekPercent }}%</span>
                </div>
                <div class="week-rhythm-range">{{ weekRangeLabel }}</div>
                <div class="week-mini-days">
                  <div
                    v-for="day in weekDays"
                    :key="day.date"
                    class="week-mini-day"
                    :class="{ today: day.date === todayKey, done: day.done }"
                  >
                    <span>{{ day.weekday }}</span>
                    <b>{{ day.day }}</b>
                    <i></i>
                  </div>
                </div>
                <el-progress :percentage="weekPercent" :stroke-width="7" :show-text="false" />
                <div class="week-rhythm-meta">
                  <span>已完成 {{ weekDone }} / {{ weekTasks.length }} 项</span>
                  <span>还剩 {{ weekOpenCount }} 项</span>
                </div>
              </section>

              <button v-if="activePhase" type="button" class="phase-row-card" @click="openPhase(activePhaseIndex)">
                <span class="phase-row-icon"><Flag :size="18" /></span>
                <span class="phase-row-copy">
                  <small>当前阶段 · {{ activePhase.phase }}</small>
                  <b>{{ activePhase.acceptance }}</b>
                  <i>{{ activePhase.date }} · {{ activePhase.done }}/{{ activePhase.total }} 项</i>
                </span>
                <span class="phase-row-badge">{{ planPercent }}%</span>
              </button>
            </aside>
          </div>
        </template>

        <template v-else-if="activeView === 'week'">
          <div class="week-toolbar">
            <b>{{ weekRangeLabel }}</b>
            <div>
              <el-button size="small" @click="shiftWeek(-7)"><ChevronLeft :size="14" />上周</el-button>
              <el-button size="small" @click="shiftWeek(7)">下周<ChevronRight :size="14" /></el-button>
            </div>
          </div>

          <div class="week-strip">
            <button
              v-for="day in weekDays"
              :key="day.date"
              type="button"
              class="week-day-card"
              :class="{ active: day.date === selectedDate, today: day.date === todayKey, done: day.done }"
              @click="selectedDate = day.date"
            >
              <span>{{ day.weekday }}</span>
              <b>{{ day.day }}</b>
              <i>{{ day.count }} 项</i>
            </button>
          </div>

          <div class="plan-two-col">
            <section class="plan-panel">
              <div class="plan-panel-head">
                <h3>{{ selectedDateLabel }}</h3>
                <span>{{ selectedDateTasks.length }} 项 · 约 {{ sumDuration(selectedDateTasks) }} 分钟</span>
              </div>
              <div v-if="selectedDateTasks.length" class="week-timeline">
                <button
                  v-for="task in selectedDateTasks"
                  :key="task.id"
                  type="button"
                  class="week-time-item"
                  :class="{ done: task.done }"
                  @click="openTask(task.phaseIndex, task.taskIndex)"
                >
                  <span class="week-time-label">{{ task.time }}</span>
                  <span class="week-time-dot"></span>
                  <span class="week-time-card">
                    <b>{{ task.text }}</b>
                    <small>{{ task.phaseName }} · {{ task.done ? '已完成' : `约 ${task.duration} 分钟` }}</small>
                  </span>
                </button>
              </div>
              <div v-else class="plan-empty-inline small">
                <span class="plan-empty-icon small"><CalendarDays :size="22" /></span>
                <div><b>这一天还没有安排</b><p>可以从当前阶段任务中安排一项，保持推进节奏。</p></div>
              </div>
              <div class="plan-week-note">
                <CircleAlert :size="15" />
                <span v-if="overdueTaskCount">前序阶段仍有 {{ overdueTaskCount }} 项未完成，建议先补齐再推进当前阶段。</span>
                <span v-else>本周还剩 {{ weekOpenCount }} 项任务，完成后建议留出一次复盘。</span>
              </div>
            </section>

            <aside class="plan-side-col">
              <section class="plan-panel">
                <div class="plan-panel-head"><h3>本周进度</h3><span>{{ weekDone }}/{{ weekTasks.length }}</span></div>
                <el-progress :percentage="weekPercent" :stroke-width="9" />
                <div class="plan-mini-stats">
                  <div><b>{{ weekOpenCount }}</b><span>剩余任务</span></div>
                  <div><b>{{ overdueTaskCount }}</b><span>前序未完成</span></div>
                </div>
              </section>
              <button v-if="activePhase" type="button" class="phase-row-card" @click="openPhase(activePhaseIndex)">
                <span class="phase-row-icon"><Flag :size="18" /></span>
                <span class="phase-row-copy">
                  <small>当前阶段 · {{ activePhase.phase }}</small>
                  <b>{{ activePhase.acceptance }}</b>
                  <i>{{ activePhase.date }} · {{ activePhase.done }}/{{ activePhase.total }} 项</i>
                </span>
                <span class="phase-row-badge">{{ planPercent }}%</span>
              </button>
            </aside>
          </div>
        </template>

        <template v-else>
          <div class="overview-grid">
            <div class="plan-main-col">
              <section class="plan-health-card">
                <div class="plan-health-copy">
                  <span>{{ selectedPlanTitle }}</span>
                  <h2>{{ healthTitle }}</h2>
                </div>
                <el-progress
                  type="circle"
                  :percentage="planPercent"
                  :width="88"
                  :stroke-width="7"
                  :format="(p) => `${p}%`"
                  class="plan-health-ring"
                />
                <div class="plan-health-stats">
                  <div><b>{{ planDone }}</b><span>已完成任务</span></div>
                  <div><b>{{ currentPhaseOpenCount }}</b><span>当前阶段待办</span></div>
                  <div><b>{{ currentWeekHours }}h</b><span>计划周投入</span></div>
                </div>
              </section>

              <div v-if="selectedPlan?.kind === 'study'" class="plan-study-meta">
                <el-tag v-if="selectedPlan.level" size="small" effect="plain">{{ selectedPlan.level }}</el-tag>
                <el-tag v-if="selectedPlan.goal" size="small" type="warning" effect="plain"><Target :size="11" />{{ selectedPlan.goal }}</el-tag>
                <el-tag v-if="selectedPlan.hours" size="small" type="success" effect="plain"><Clock3 :size="11" />每周 {{ selectedPlan.hours }}h</el-tag>
              </div>

              <section class="plan-panel">
                <div class="plan-panel-head">
                  <div><h3>阶段路线</h3><span>{{ phaseModels.length }} 个阶段 · 第 {{ activePhase ? activePhaseIndex + 1 : 0 }} 阶段</span></div>
                  <el-button text type="primary" size="small" @click="addPhaseAfter((selectedPlan?.plan?.phases?.length || 1) - 1)">
                    <Plus :size="14" />添加阶段
                  </el-button>
                </div>
                <div v-if="phaseModels.length" class="phase-roadmap">
                  <button
                    v-for="phase in phaseModels"
                    :key="phase.phaseIndex"
                    type="button"
                    class="phase-step"
                    @click="openPhase(phase.phaseIndex)"
                  >
                    <span class="phase-step-track">
                      <i :class="phase.status"><Check v-if="phase.status === 'done'" :size="12" /></i>
                    </span>
                    <span class="phase-step-copy">
                      <span class="phase-step-head">
                        <b>{{ phase.phase }}</b>
                        <em :class="phase.status">{{ phaseStatusText(phase.status) }}</em>
                      </span>
                      <small>{{ phase.date }} · {{ phase.done }} / {{ phase.total }} 项</small>
                      <small class="phase-step-accept">{{ phase.acceptance }}</small>
                    </span>
                    <ChevronRight :size="15" />
                  </button>
                </div>
                <el-empty v-else :image-size="64" description="暂无阶段数据" />
              </section>

              <section v-if="selectedPlan?.kind === 'study'" class="plan-panel">
                <div class="plan-panel-head">
                  <div><h3>学习资料</h3><span>围绕当前学习主题与细分方向检索</span></div>
                </div>
                <div v-if="shownResources.length" class="resource-grid">
                  <a
                    v-for="(res, i) in shownResources"
                    :key="i"
                    class="resource-card"
                    :href="res.url"
                    target="_blank"
                    rel="noopener"
                    :style="{ borderTopColor: metaOf(res.platform).color }"
                  >
                    <span class="resource-icon"><component :is="metaOf(res.platform).icon" :size="18" /></span>
                    <span class="resource-copy">
                      <b>{{ metaOf(res.platform).name }}</b>
                      <small>{{ res.kind === 'detail' ? '细分方向' : '主题资料' }} · {{ res.title }}</small>
                    </span>
                    <ExternalLink :size="14" />
                  </a>
                </div>
                <div v-else class="plan-row-empty">{{ selectedPlan?.resourcesLoaded ? '暂无学习资料' : '正在加载学习资料…' }}</div>
                <el-button
                  v-if="studyResources.length > 8"
                  text
                  type="primary"
                  class="resource-more"
                  @click="resourcesExpanded = !resourcesExpanded"
                >
                  {{ resourcesExpanded ? '收起资料' : `显示全部 ${studyResources.length} 项` }}
                </el-button>
              </section>
            </div>

            <aside class="plan-side-col">
              <section class="plan-panel">
                <div class="plan-panel-head"><h3>全部计划</h3><span>{{ plans.length }} 个</span></div>
                <div class="all-plan-list">
                  <button
                    v-for="plan in plans"
                    :key="plan.key"
                    type="button"
                    class="all-plan-row"
                    :class="{ active: plan.key === selectedKey }"
                    @click="selectPlan(plan)"
                  >
                    <span class="all-plan-icon"><component :is="planIcon(plan)" :size="16" /></span>
                    <span class="all-plan-copy">
                      <b>{{ plan.title }}</b>
                      <small>{{ planKindLabel(plan) }} · {{ plan.key === selectedKey ? '当前计划' : '点击切换' }}</small>
                    </span>
                    <span class="all-plan-progress">{{ planDoneOf(plan) }}/{{ planTotalOf(plan) }}</span>
                  </button>
                </div>
              </section>

              <section class="plan-panel plan-shortcuts">
                <button type="button" @click="openCalendar"><CalendarDays :size="16" /><span><b>月历记录</b><small>查看完成事项与每日笔记</small></span><ChevronRight :size="14" /></button>
                <button type="button" @click="openTeam"><UsersRound :size="16" /><span><b>小组任务</b><small>查看所在小组的备赛计划</small></span><ChevronRight :size="14" /></button>
              </section>
            </aside>
          </div>
        </template>
      </div>
    </template>

    <!-- 切换计划 -->
    <el-dialog v-model="planSwitchDlg" title="切换计划" width="520px" top="8vh" append-to-body>
      <div class="plan-switch-list">
        <button
          v-for="plan in plans"
          :key="plan.key"
          type="button"
          class="plan-switch-row"
          :class="{ active: plan.key === selectedKey }"
          @click="selectPlan(plan)"
        >
          <span class="plan-switch-radio"><Check v-if="plan.key === selectedKey" :size="13" /></span>
          <span class="plan-switch-icon"><component :is="planIcon(plan)" :size="17" /></span>
          <span class="plan-switch-copy">
            <b>{{ plan.title }}</b>
            <small>{{ planKindLabel(plan) }} · {{ planDoneOf(plan) }}/{{ planTotalOf(plan) }} 项任务</small>
          </span>
          <span class="plan-switch-percent">{{ planPercentOf(plan) }}%</span>
        </button>
      </div>
      <template #footer>
        <div class="plan-switch-footer">
          <el-button @click="planSwitchDlg = false; openCalendar()"><CalendarDays :size="14" />月历</el-button>
          <el-button @click="planSwitchDlg = false; openTeam()"><UsersRound :size="14" />小组任务</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 任务详情 -->
    <el-drawer
      v-model="taskDlg"
      size="min(520px, 100vw)"
      :title="selectedTask?.done ? '已完成任务' : '下一步任务'"
      class="plan-drawer"
    >
      <div v-if="selectedTask && selectedTaskRaw" class="task-drawer-body">
        <div class="drawer-summary-card">
          <el-input v-model="taskTitleDraft" placeholder="任务名称" @change="renameSelectedTask" />
          <div class="drawer-chips">
            <span><Clock3 :size="13" />{{ selectedTask.duration }} 分钟</span>
            <span><Flag :size="13" />{{ selectedTask.phaseName }}</span>
            <span><CalendarDays :size="13" />{{ friendlyDate(selectedTask.date) }} {{ selectedTask.time }}</span>
          </div>
        </div>
        <div class="drawer-quick-actions">
          <el-button type="primary" :loading="saving" @click="toggleSelectedTask">
            <Check v-if="!selectedTask.done" :size="15" /><RotateCcw v-else :size="15" />
            {{ selectedTask.done ? '恢复任务' : '标记完成' }}
          </el-button>
          <el-button :disabled="selectedTask.done" @click="postponeSelectedTask">
            <CalendarClock :size="15" />推迟到明天
          </el-button>
        </div>
        <TaskPanel
          :task="selectedTaskRaw"
          @toggle-done="toggleSelectedTask"
          @update:stars="setSelectedTaskMeta({ stars: $event })"
          @update:links="setSelectedTaskMeta({ links: $event })"
          @split="splitSelectedTask"
          @complete="completeSelectedOnce"
          @undo="undoSelectedComplete"
          @update:mode="setSelectedTaskMode"
          @update:target="setSelectedTaskTarget"
        />
        <div class="drawer-footer-actions">
          <el-button type="danger" plain :loading="saving" @click="deleteSelectedTask"><Trash2 :size="14" />删除任务</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 阶段详情 -->
    <el-drawer
      v-model="phaseDlg"
      size="min(460px, 100vw)"
      :title="selectedPhase?.phase || '阶段详情'"
      class="plan-drawer"
    >
      <div v-if="selectedPhase && selectedPhaseRaw" class="phase-drawer-body">
        <div class="drawer-summary-card">
          <div class="phase-drawer-head">
            <el-tag :type="selectedPhase.status === 'done' ? 'success' : selectedPhase.status === 'overdue' ? 'danger' : selectedPhase.status === 'current' ? 'warning' : 'info'">
              {{ phaseStatusText(selectedPhase.status) }}
            </el-tag>
            <span>{{ selectedPhase.done }} / {{ selectedPhase.total }} 项</span>
          </div>
          <p>{{ selectedPhase.acceptance }}</p>
          <div class="drawer-chips">
            <span><CalendarDays :size="13" />{{ selectedPhase.date }}</span>
            <span v-if="selectedPhase.weekHours"><Clock3 :size="13" />{{ selectedPhase.weekHours }}h/周</span>
          </div>
        </div>

        <div v-if="phaseEdit" class="phase-edit-form">
          <label>阶段名称<el-input v-model="phaseForm.phase" /></label>
          <label>起止日期<el-input v-model="phaseForm.date" placeholder="例如：2026-09-01 至 2026-09-30" /></label>
          <label>达标要求<el-input v-model="phaseForm.check_standard" type="textarea" :rows="3" /></label>
          <label>每周投入<el-input-number v-model="phaseForm.week_hours" :min="0" :max="100" /></label>
          <div class="phase-edit-actions">
            <el-button @click="phaseEdit = false">取消</el-button>
            <el-button type="primary" :loading="saving" @click="savePhaseEdit"><Save :size="14" />保存阶段</el-button>
          </div>
        </div>

        <div class="phase-drawer-tasks">
          <div class="drawer-section-title">阶段任务（{{ selectedPhase.tasks.length }}）</div>
          <button
            v-for="(task, i) in selectedPhase.tasks"
            :key="i"
            type="button"
            class="phase-drawer-task"
            :class="{ done: task.done }"
            @click="openTaskFromPhase(i)"
          >
            <el-checkbox :model-value="!!task.done" @click.stop @change="toggleTaskAt(phaseIndex, i)" />
            <span>{{ task.text }}</span>
            <ChevronRight :size="14" />
          </button>
          <div v-if="!selectedPhase.tasks.length" class="plan-row-empty">本阶段暂无任务</div>
        </div>

        <div class="drawer-footer-actions spread">
          <el-button v-if="!phaseEdit" @click="startPhaseEdit"><Pencil :size="14" />编辑阶段</el-button>
          <el-button type="primary" @click="openNewTask(phaseIndex)"><Plus :size="14" />添加任务</el-button>
          <el-button @click="addPhaseAfter(phaseIndex)"><Layers :size="14" />新增后续阶段</el-button>
          <el-button type="danger" plain @click="deleteSelectedPhase"><Trash2 :size="14" />删除阶段</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 新建任务 -->
    <el-dialog v-model="newTaskDlg" title="新建任务" width="520px" append-to-body>
      <div class="new-task-form">
        <label>任务名称<el-input v-model="taskDraft.title" maxlength="60" placeholder="例如：完成一次完整循迹测试" @keyup.enter="createTask" /></label>
        <label>预计用时
          <div class="duration-pick">
            <button
              v-for="duration in durationOptions"
              :key="duration"
              type="button"
              :class="{ active: taskDraft.duration === duration }"
              @click="taskDraft.duration = duration"
            >{{ duration }} 分钟</button>
          </div>
        </label>
        <div class="form-grid">
          <label>安排日期<el-date-picker v-model="taskDraft.date" type="date" value-format="YYYY-MM-DD" :clearable="false" style="width:100%" /></label>
          <label>开始时间<el-time-picker v-model="taskDraft.time" format="HH:mm" value-format="HH:mm" :clearable="false" style="width:100%" /></label>
        </div>
        <p class="dialog-hint">任务会添加到当前阶段：{{ activePhase?.phase || '第一阶段' }}</p>
      </div>
      <template #footer>
        <el-button @click="newTaskDlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="createTask"><Plus :size="14" />添加到当前计划</el-button>
      </template>
    </el-dialog>

    <!-- 学习计划快速生成 -->
    <el-dialog v-model="studyQuickDlg" title="制定学习计划" width="560px" append-to-body>
      <div class="new-task-form">
        <label>学习主题<el-input v-model="studyQuick.topic" placeholder="例如：STM32 / 强化学习 / 数据结构" /></label>
        <div class="form-grid">
          <label>当前基础
            <el-select v-model="studyQuick.level" style="width:100%">
              <el-option v-for="item in LEVEL_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </label>
          <label>每周投入
            <el-input-number v-model="studyQuick.hours" :min="2" :max="80" style="width:100%" />
          </label>
        </div>
        <label>学习目标<el-input v-model="studyQuick.goal" placeholder="选填，例如：做出平衡小车" /></label>
      </div>
      <template #footer>
        <el-button @click="studyQuickDlg = false">取消</el-button>
        <el-button type="primary" :loading="studyGenerating" @click="generateStudyQuick"><Sparkles :size="14" />快速生成</el-button>
      </template>
    </el-dialog>

    <!-- 月历 -->
    <el-dialog v-model="calendarDlg" title="月历" width="1120px" top="3vh" append-to-body class="plan-calendar-dialog">
      <div class="calendar-dialog-body"><CalendarView /></div>
    </el-dialog>

    <!-- 小组任务 -->
    <el-dialog v-model="teamDlg" title="小组任务" width="980px" top="4vh" append-to-body class="plan-team-dialog">
      <div class="team-dialog-body"><MyTeamTasks /></div>
    </el-dialog>

    <ManualPlanDialog
      v-model="manualDlg"
      :mode="manualMode"
      :competitions="competitions"
      @created="(res) => onPlanCreated(manualMode, res)"
    />
    <ImportPlanDialog
      v-model="importDlg"
      :mode="importMode"
      @created="(res) => onPlanCreated(importMode, res)"
    />
    <PlanChat
      v-model="chatOpen"
      :mode="chatMode"
      :schedule-id="chatScheduleId || undefined"
      :study-id="chatStudyId || undefined"
      :comp-id="chatCompId || undefined"
      @done="onChatDone"
    />
  </main>
</template>

<style lang="scss" scoped>
.plan-page {
  width: 100%;
  max-width: none;
  padding: 22px 24px 56px;
}

.plan-empty-card {
  max-width: 720px;
  margin: 52px auto;
  padding: 42px 28px;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--card-bg);
  text-align: center;
  h2 { margin: 12px 0 6px; font-size: 20px; }
  p { margin: 0 auto; max-width: 460px; color: var(--text-2); font-size: 13px; line-height: 1.7; }
}
.plan-empty-icon {
  display: inline-flex; width: 58px; height: 58px; align-items: center; justify-content: center;
  border-radius: 16px; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--border);
  &.small { width: 44px; height: 44px; border-radius: 12px; flex: 0 0 44px; }
}
.plan-empty-actions { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin-top: 18px; }

.plan-skeleton-wrap { display: flex; flex-direction: column; gap: 12px; }
.plan-skeleton {
  height: 96px; border-radius: 16px; background: var(--surface-2); animation: pulse 1.2s infinite;
  &.lg { height: 160px; }
  &.sm { height: 60px; width: 70%; }
}
@keyframes pulse { 50% { opacity: .55; } }

.plan-context {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  margin-bottom: 14px; padding: 10px 12px;
  border: 1px solid var(--border); border-radius: 16px; background: var(--card-bg);
}
.plan-switcher {
  display: inline-flex; min-width: 0; max-width: 520px; align-items: center; gap: 10px;
  padding: 7px 11px; border: 1px solid var(--border); border-radius: 12px;
  background: var(--surface-2); color: var(--text); text-align: left; cursor: pointer;
  &:hover { border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); }
  > svg { color: var(--text-3); flex: none; }
}
.plan-switcher-icon {
  display: inline-flex; width: 34px; height: 34px; flex: 0 0 34px; align-items: center; justify-content: center;
  border-radius: 10px; background: var(--card-bg); color: var(--text-2); border: 1px solid var(--border);
}
.plan-switcher-copy {
  display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 1px;
  small { color: var(--text-3); font-size: 10.5px; }
  strong { overflow: hidden; font-size: 13.5px; text-overflow: ellipsis; white-space: nowrap; }
}
.plan-switcher-percent { color: var(--text-2); font-size: 12px; font-weight: 750; flex: none; }

.plan-segment {
  display: inline-flex; gap: 2px; padding: 4px; margin-left: auto;
  border-radius: 11px; background: var(--surface-2);
  button {
    min-width: 64px; padding: 7px 14px; border: 0; border-radius: 8px;
    background: transparent; color: var(--text-2); font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
    &.active { background: #172033; color: #fff; }
  }
}

.plan-content { min-height: 380px; }
.plan-attention {
  display: flex; width: 100%; align-items: center; gap: 11px; margin-bottom: 12px; padding: 11px 14px;
  border: 1px solid #efd7a4; border-radius: 13px; background: #fff7e7; color: #7a4a12;
  text-align: left; cursor: pointer;
  .plan-attention-mark { display: inline-flex; width: 34px; height: 34px; flex: 0 0 34px; align-items: center; justify-content: center; border-radius: 10px; background: #ffe7bd; }
  .plan-attention-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; b { font-size: 13px; } small { font-size: 11.5px; opacity: .8; } }
  .plan-attention-action { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; font-weight: 700; }
}

.plan-two-col, .overview-grid { display: grid; grid-template-columns: minmax(0, 1.38fr) minmax(300px, .62fr); gap: 14px; align-items: start; }
.plan-main-col, .plan-side-col { display: flex; min-width: 0; flex-direction: column; gap: 12px; }

.plan-focus-card {
  padding: 20px; border-radius: 17px; background: #172033; color: #fff; cursor: pointer;
  .plan-focus-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
  .plan-focus-kicker { display: inline-flex; align-items: center; gap: 6px; color: #8fd5c6; font-size: 11px; font-weight: 800; letter-spacing: .03em; i { width: 6px; height: 6px; border-radius: 50%; background: #72d6ba; } }
  h2 { margin: 9px 0 10px; font-size: clamp(20px, 2.2vw, 29px); line-height: 1.35; }
  .plan-focus-meta { display: flex; gap: 8px; flex-wrap: wrap; span { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 999px; background: rgba(255,255,255,.09); color: rgba(255,255,255,.76); font-size: 11px; } }
  .plan-focus-arrow { display: inline-flex; width: 44px; height: 44px; flex: 0 0 44px; align-items: center; justify-content: center; border-radius: 50%; background: rgba(255,255,255,.11); }
  .plan-focus-bottom { display: flex; align-items: center; gap: 10px; margin-top: 20px; font-size: 11px; color: rgba(255,255,255,.65); }
  .plan-focus-progress { height: 6px; flex: 1; overflow: hidden; border-radius: 999px; background: rgba(255,255,255,.13); i { display: block; height: 100%; border-radius: inherit; background: #72d6ba; } }
}

.plan-panel {
  padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--card-bg);
}
.plan-panel-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px;
  h3 { margin: 0; font-size: 15px; }
  > span, > div > span { color: var(--text-3); font-size: 11.5px; }
  > div { display: flex; flex-direction: column; gap: 2px; }
}
.plan-empty-inline {
  display: flex; align-items: center; gap: 12px; padding: 18px; border: 1px solid var(--border); border-radius: 15px; background: var(--card-bg);
  b { font-size: 14px; } p { margin: 3px 0 0; color: var(--text-2); font-size: 12px; }
  &.small { padding: 15px; }
}

.plan-task-list { display: flex; flex-direction: column; gap: 6px; }
.plan-task-row {
  display: flex; width: 100%; align-items: center; gap: 10px; padding: 10px 8px;
  border: 0; border-radius: 10px; background: transparent; color: var(--text); text-align: left; cursor: pointer;
  &:hover { background: var(--surface-2); }
  > svg { color: var(--text-3); flex: none; }
}
.plan-check {
  display: inline-flex; width: 20px; height: 20px; flex: 0 0 20px; align-items: center; justify-content: center;
  border: 2px solid #cbd5e1; border-radius: 6px; background: var(--card-bg); cursor: pointer;
  &:hover { border-color: var(--primary); }
}
.plan-task-copy {
  display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px;
  b { overflow: hidden; font-size: 13.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
  small { color: var(--text-3); font-size: 11.5px; }
}
.plan-row-empty { padding: 20px 8px; color: var(--text-3); font-size: 12.5px; text-align: center; }
.plan-done-strip {
  display: flex; width: 100%; align-items: center; justify-content: space-between; margin-top: 8px; padding: 9px 10px;
  border: 0; border-top: 1px solid var(--border); background: transparent; color: var(--text-2); font: inherit; font-size: 12px; cursor: pointer;
  span { display: inline-flex; align-items: center; gap: 5px; }
  .rotated { transform: rotate(180deg); }
}
.plan-done-list {
  display: flex; flex-direction: column; gap: 3px; padding-top: 4px;
  button { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border: 0; border-radius: 8px; background: var(--surface-2); color: var(--text-3); font: inherit; font-size: 12px; text-align: left; cursor: pointer; span { text-decoration: line-through; } }
}

.week-rhythm-range { margin-bottom: 10px; color: var(--text-2); font-size: 12px; }
.week-mini-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin-bottom: 10px; }
.week-mini-day {
  display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 7px 2px; border-radius: 9px; color: var(--text-2);
  span { font-size: 10px; } b { font-size: 12px; } i { width: 5px; height: 5px; border-radius: 50%; background: #d7dee8; }
  &.today { background: var(--surface-2); color: var(--text); i { background: #2563eb; } }
  &.done i { background: #16836b; }
}
.week-rhythm-meta { display: flex; justify-content: space-between; margin-top: 7px; color: var(--text-3); font-size: 10.5px; }

.phase-row-card {
  display: flex; width: 100%; align-items: flex-start; gap: 10px; padding: 14px;
  border: 1px solid var(--border); border-radius: 15px; background: var(--card-bg); color: var(--text); text-align: left; cursor: pointer;
  &:hover { border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); }
  > svg { color: var(--text-3); margin-top: 2px; }
}
.phase-row-icon { display: inline-flex; width: 36px; height: 36px; flex: 0 0 36px; align-items: center; justify-content: center; border-radius: 10px; color: #b05a1f; background: #fff3df; }
.phase-row-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3px; small { color: var(--text-3); font-size: 10.5px; } b { font-size: 13px; line-height: 1.45; } i { color: var(--text-3); font-size: 10.5px; font-style: normal; } }
.phase-row-badge { padding: 4px 8px; border-radius: 999px; background: var(--surface-2); color: var(--text-2); font-size: 11px; font-weight: 750; }

.week-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; b { font-size: 14px; } > div { display: flex; gap: 6px; } }
.week-strip { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 7px; margin-bottom: 12px; }
.week-day-card {
  display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 9px 4px;
  border: 1px solid var(--border); border-radius: 12px; background: var(--card-bg); color: var(--text-2); cursor: pointer;
  span { font-size: 10px; } b { font-size: 16px; color: var(--text); } i { font-size: 9.5px; font-style: normal; }
  &.today { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); }
  &.done b { color: #16836b; }
  &.active { background: #172033; border-color: #172033; color: rgba(255,255,255,.72); b { color: #fff; } }
}

.week-timeline { position: relative; display: flex; flex-direction: column; gap: 8px; }
.week-time-item { display: grid; grid-template-columns: 50px 16px minmax(0, 1fr); align-items: center; gap: 8px; padding: 4px 0; border: 0; background: transparent; color: var(--text); text-align: left; cursor: pointer; }
.week-time-label { color: var(--text-3); font-size: 11px; text-align: right; }
.week-time-dot { position: relative; width: 8px; height: 8px; margin: auto; border-radius: 50%; background: var(--primary); &::after { content: ''; position: absolute; left: 3px; top: 10px; width: 1px; height: 54px; background: var(--border); } }
.week-time-item:last-child .week-time-dot::after { display: none; }
.week-time-card { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 11px; background: var(--surface-2); b { font-size: 13px; } small { color: var(--text-3); font-size: 11px; } }
.week-time-item.done { .week-time-dot { background: #16836b; } .week-time-card b { color: var(--text-3); text-decoration: line-through; } }
.plan-week-note { display: flex; align-items: flex-start; gap: 6px; margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--surface-2); color: var(--text-2); font-size: 12px; line-height: 1.55; svg { flex: none; margin-top: 1px; } }
.plan-mini-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 12px; div { display: flex; flex-direction: column; gap: 2px; padding: 10px; border-radius: 10px; background: var(--surface-2); } b { font-size: 19px; } span { color: var(--text-3); font-size: 10.5px; } }

.plan-health-card {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 18px; align-items: center;
  padding: 20px; border-radius: 17px; background: #172033; color: #fff;
  .plan-health-copy { span { color: rgba(255,255,255,.5); font-size: 11px; } h2 { margin: 7px 0 0; font-size: 20px; line-height: 1.45; } }
  .plan-health-ring { :deep(.el-progress-circle__track) { stroke: rgba(255,255,255,.12); } :deep(.el-progress-circle__path) { stroke: #72d6ba; } :deep(.el-progress__text) { color: #fff; font-weight: 750; } }
  .plan-health-stats { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.12); div { display: flex; flex-direction: column; gap: 2px; } b { font-size: 20px; } span { color: rgba(255,255,255,.52); font-size: 10.5px; } }
}
.plan-study-meta { display: flex; gap: 6px; flex-wrap: wrap; }
.phase-roadmap { display: flex; flex-direction: column; }
.phase-step {
  display: flex; width: 100%; align-items: flex-start; gap: 10px; padding: 10px 4px;
  border: 0; border-radius: 10px; background: transparent; color: var(--text); text-align: left; cursor: pointer;
  &:hover { background: var(--surface-2); }
  > svg { color: var(--text-3); margin-top: 5px; }
}
.phase-step-track { position: relative; width: 20px; flex: 0 0 20px; align-self: stretch; i { position: relative; z-index: 1; display: inline-flex; width: 18px; height: 18px; align-items: center; justify-content: center; border-radius: 50%; background: var(--surface-2); border: 2px solid #cbd5e1; color: #fff; font-style: normal; &.done { background: #16836b; border-color: #16836b; } &.current { border-color: #2563eb; box-shadow: 0 0 0 4px #dbeafe; } &.overdue { border-color: #d97706; background: #fff3df; } } &::after { content: ''; position: absolute; left: 8px; top: 19px; bottom: -18px; width: 1px; background: var(--border); } }
.phase-step:last-child .phase-step-track::after { display: none; }
.phase-step-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3px; small { color: var(--text-3); font-size: 11px; } .phase-step-accept { color: var(--text-2); line-height: 1.45; } }
.phase-step-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; b { font-size: 13.5px; } em { padding: 2px 7px; border-radius: 999px; font-size: 10px; font-style: normal; background: var(--surface-2); color: var(--text-2); &.done { color: #16836b; background: #e7f4ef; } &.current { color: #244f9e; background: #edf2ff; } &.overdue { color: #9d551c; background: #fff3df; } } }

.resource-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
.resource-card {
  display: flex; align-items: center; gap: 8px; padding: 9px 10px; border: 1px solid var(--border); border-top: 3px solid var(--border);
  border-radius: 10px; background: var(--surface-2); color: var(--text); text-decoration: none;
  &:hover { background: var(--card-bg); transform: translateY(-1px); }
  > svg { color: var(--text-3); flex: none; }
}
.resource-icon { display: inline-flex; width: 32px; height: 32px; flex: 0 0 32px; align-items: center; justify-content: center; border-radius: 8px; background: var(--card-bg); border: 1px solid var(--border); color: var(--text-2); }
.resource-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; b { font-size: 12.5px; } small { overflow: hidden; color: var(--text-3); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; } }
.resource-more { display: flex; margin: 10px auto 0; }

.all-plan-list { display: flex; flex-direction: column; gap: 5px; }
.all-plan-row {
  display: flex; width: 100%; align-items: center; gap: 8px; padding: 8px; border: 1px solid transparent; border-radius: 10px;
  background: transparent; color: var(--text); text-align: left; cursor: pointer;
  &:hover { background: var(--surface-2); }
  &.active { border-color: color-mix(in srgb, var(--primary) 25%, var(--border)); background: var(--primary-tint); }
}
.all-plan-icon { display: inline-flex; width: 30px; height: 30px; flex: 0 0 30px; align-items: center; justify-content: center; border-radius: 8px; background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
.all-plan-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 1px; b { overflow: hidden; font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--text-3); font-size: 10px; } }
.all-plan-progress { color: var(--text-2); font-size: 11px; font-weight: 700; }
.plan-shortcuts {
  display: flex; flex-direction: column; gap: 4px; padding: 8px;
  > button { display: flex; width: 100%; align-items: center; gap: 9px; padding: 9px; border: 0; border-radius: 9px; background: transparent; color: var(--text); text-align: left; cursor: pointer; &:hover { background: var(--surface-2); } > svg:first-child { color: var(--text-2); } > svg:last-child { margin-left: auto; color: var(--text-3); } }
  span { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 1px; b { font-size: 12px; } small { color: var(--text-3); font-size: 10px; } }
}

.plan-switch-list { display: flex; flex-direction: column; gap: 6px; max-height: 52vh; overflow-y: auto; }
.plan-switch-row {
  display: flex; width: 100%; align-items: center; gap: 9px; padding: 10px; border: 1px solid var(--border); border-radius: 12px;
  background: var(--card-bg); color: var(--text); text-align: left; cursor: pointer;
  &.active { border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); background: var(--primary-tint); }
}
.plan-switch-radio { display: inline-flex; width: 20px; height: 20px; flex: 0 0 20px; align-items: center; justify-content: center; border: 1px solid var(--border); border-radius: 50%; color: #fff; background: var(--surface-2); }
.plan-switch-row.active .plan-switch-radio { background: #172033; border-color: #172033; }
.plan-switch-icon { display: inline-flex; width: 32px; height: 32px; flex: 0 0 32px; align-items: center; justify-content: center; border-radius: 9px; background: var(--surface-2); color: var(--text-2); }
.plan-switch-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; b { overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--text-3); font-size: 10.5px; } }
.plan-switch-percent { color: var(--text-2); font-size: 12px; font-weight: 750; }
.plan-switch-footer { display: flex; justify-content: flex-start; gap: 8px; }

.task-drawer-body, .phase-drawer-body { display: flex; flex-direction: column; gap: 12px; }
.drawer-summary-card {
  padding: 13px; border: 1px solid var(--border); border-radius: 13px; background: var(--surface-2);
  p { margin: 8px 0 0; color: var(--text-2); font-size: 12.5px; line-height: 1.65; }
}
.drawer-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; span { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: var(--card-bg); color: var(--text-2); font-size: 11px; border: 1px solid var(--border); } }
.drawer-quick-actions { display: flex; gap: 8px; flex-wrap: wrap; :deep(.el-button) { flex: 1; min-width: 140px; } }
.drawer-footer-actions { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 8px; border-top: 1px solid var(--border); &.spread { justify-content: space-between; } }
.phase-drawer-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; span { color: var(--text-2); font-size: 12px; } }
.phase-edit-form, .new-task-form { display: flex; flex-direction: column; gap: 12px; label { display: flex; flex-direction: column; gap: 6px; color: var(--text-2); font-size: 12px; font-weight: 650; } }
.phase-edit-actions { display: flex; justify-content: flex-end; gap: 8px; }
.phase-drawer-tasks { display: flex; flex-direction: column; gap: 6px; }
.drawer-section-title { color: var(--text-2); font-size: 12px; font-weight: 700; }
.phase-drawer-task {
  display: flex; width: 100%; align-items: center; gap: 8px; padding: 9px 8px; border: 0; border-radius: 9px;
  background: var(--surface-2); color: var(--text); text-align: left; cursor: pointer;
  > span { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.5; }
  > svg { color: var(--text-3); flex: none; }
  &.done > span { color: var(--text-3); text-decoration: line-through; }
}

.duration-pick { display: flex; gap: 7px; flex-wrap: wrap; button { padding: 7px 13px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface-2); color: var(--text-2); font: inherit; font-size: 12px; cursor: pointer; &.active { background: #172033; border-color: #172033; color: #fff; } } }
.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dialog-hint { margin: 0; color: var(--text-3); font-size: 11.5px; }
.calendar-dialog-body { max-height: 76vh; overflow-y: auto; }
.team-dialog-body { max-height: 76vh; overflow-y: auto; }

@media (max-width: 980px) {
  .plan-two-col, .overview-grid { grid-template-columns: 1fr; }
}

@media (max-width: 768px) {
  .plan-page { padding: 16px 14px 34px; }
  .plan-context { align-items: stretch; padding: 9px; }
  .plan-switcher { max-width: none; flex: 1 1 100%; }
  .plan-segment { flex: 1; margin-left: 0; button { flex: 1; min-width: 0; padding-inline: 6px; } }
  .plan-focus-card h2 { font-size: 20px; }
  .plan-health-card h2 { font-size: 17px; }
  .week-strip { gap: 4px; }
  .week-day-card { padding: 7px 2px; b { font-size: 14px; } i { font-size: 8px; } }
  .week-time-item { grid-template-columns: 42px 12px minmax(0, 1fr); gap: 5px; }
  .form-grid { grid-template-columns: 1fr; }
  .phase-drawer-body .drawer-footer-actions { :deep(.el-button) { flex: 1 1 calc(50% - 4px); margin: 0; } }
  .plan-switch-footer { flex-wrap: wrap; }
}
</style>
