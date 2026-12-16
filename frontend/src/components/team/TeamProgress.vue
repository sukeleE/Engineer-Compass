<script setup>
// 进度对齐：任务列表（组长建任务/分配负责人/进度跟踪）+ 成员进度汇报时间线（富文本 + 附件 + 评论）
// 编写汇报独立成弹窗，与时间线浏览区区分
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Award, BarChart3, CalendarDays, CircleCheck, CircleX, Clock3, Crown, Download,
  Feather, FileText, FolderOpen, History, Import, MessageCircle, MessageSquareText,
  Paperclip, Pencil, Pin, RadioTower, RefreshCw, Star, UserRound, UsersRound,
} from '@lucide/vue';
import { api } from '../../api.js';
import auth from '../../auth.js';
import { openImage } from '../../utils/imageViewer.js';
import { fmtDateOnly, fmtShort, fmtDateTime } from '../../utils/time.js';
import AttachmentList, { normAtts } from './AttachmentList.vue';
import CommentThread from './CommentThread.vue';
import ResourcePicker from '../ResourcePicker.vue';
import DocPicker from './DocPicker.vue';
import LiteEditor from './LiteEditor.vue';
import { displayName, teamDisplayName } from '../../utils/displayName.js';
import { readCache, writeCache } from '../../utils/swrCache.js';

const router = useRouter();
// 点击作者头像/昵称 → 进入其公开主页（只读）；自己 → 我的管理界面
const toProfile = (x) => router.push(x.user_id === auth.user?.id ? '/me' : `/user/${x.user_id}`);

const props = defineProps({ teamId: Number, me: Object, perms: Object, members: Array, tasks: Array });

const tasks = ref(props.tasks || []);
const logs = ref([]);
const showNew = ref(false);
const newTask = ref({ title: '', desc: '', deadline: '', assignee_id: null });

// —— 汇报 / 附件 ——
const impDlg = ref(false);   // 旧版飞书横幅的导入选择器；统一弹窗使用 reportImpDlg(raw)
const MAX_ATT_TOTAL = 25 * 1024 * 1024;

const STATUS = { todo: { label: '待开始', tag: 'info' }, doing: { label: '进行中', tag: 'warning' }, done: { label: '已完成', tag: 'success' } };

async function reload({ includeTeam = false } = {}) {
  // 三个数据域同时起步，打卡首屏不必等待任务/汇报时间线。
  const checkinP = loadCheckin();
  const [detailR, logsR] = await Promise.allSettled([
    includeTeam ? api.teamDetail(props.teamId) : Promise.resolve(null),
    api.teamLogs(props.teamId, { limit: 300, meta: 1 }),
  ]);
  if (includeTeam && detailR.status === 'fulfilled') tasks.value = detailR.value.tasks;
  if (logsR.status === 'fulfilled') logs.value = logsR.value;
  await checkinP;
  if (includeTeam && detailR.status === 'rejected') throw detailR.reason;
  if (logsR.status === 'rejected') throw logsR.reason;
}

// ==================== 周期打卡 / 定时汇报 ====================
const schedules = ref([]);
const myDues = ref([]);
const featured = ref([]);
const scheduleTotal = ref(0);
const schedulesComplete = ref(false);
const scheduleLoadingMore = ref(false);
const checkinRefreshing = ref(false);
const visibleScheduleCount = ref(8);
const visibleDueCount = ref(6);
const checkinCacheKey = `team:${props.teamId}:user:${auth.user?.id || 'anon'}:checkin`;
const visibleSchedules = computed(() => schedules.value.slice(0, visibleScheduleCount.value));
const visibleDues = computed(() => myDues.value.slice(0, visibleDueCount.value));
const hiddenDueCount = computed(() => Math.max(0, myDues.value.length - visibleDues.value.length));
const hasMoreSchedules = computed(() =>
  visibleScheduleCount.value < schedules.value.length || !schedulesComplete.value);
// 打卡加载状态 loading/ok/error：加载失败不再伪装成「还没有打卡任务」，支持自动重试一次 + 手动重试
const checkinStatus = ref('loading');
let checkinSeq = 0;
let cacheTimer = null;
let scheduleLoadingSeq = 0;

function persistCheckinCache() {
  writeCache(checkinCacheKey, {
    schedules: schedules.value,
    myDues: myDues.value,
    total: scheduleTotal.value,
  });
}
function scheduleCacheWrite() {
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(persistCheckinCache, 180);
}
function restoreCheckinCache() {
  const row = readCache(checkinCacheKey, 7 * 24 * 60 * 60 * 1000);
  const value = row?.value;
  if (!value) return false;
  if (Array.isArray(value.schedules)) schedules.value = value.schedules;
  if (Array.isArray(value.myDues)) myDues.value = value.myDues;
  scheduleTotal.value = Number(value.total || schedules.value.length);
  visibleScheduleCount.value = Math.max(8, Math.min(schedules.value.length, 12));
  if (schedules.value.length || myDues.value.length) checkinStatus.value = 'ok';
  return schedules.value.length > 0 || myDues.value.length > 0;
}

async function loadRemainingSchedules(seq, startOffset) {
  if (scheduleLoadingMore.value && scheduleLoadingSeq === seq) return;
  scheduleLoadingSeq = seq;
  scheduleLoadingMore.value = true;
  try {
    let offset = Math.max(0, Number(startOffset) || 0);
    while (seq === checkinSeq && offset < scheduleTotal.value) {
      const r = await api.teamCheckinSchedules(props.teamId, { limit: 60, offset });
      if (seq !== checkinSeq) return;
      const rows = r.schedules || [];
      if (!rows.length) break;
      const seen = new Set(schedules.value.map((s) => Number(s.id)));
      schedules.value = schedules.value.concat(rows.filter((s) => !seen.has(Number(s.id))));
      scheduleTotal.value = Number(r.total ?? scheduleTotal.value);
      offset = Number(r.offset ?? offset) + rows.length;
      if (!r.has_more) break;
      // 让出一帧，避免多页数据连续反序列化/渲染阻塞滚动。
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (seq === checkinSeq) schedulesComplete.value = offset >= scheduleTotal.value;
  } catch {
    // 首屏保留已显示任务；滚动到末尾时会再次触发补页。
  } finally {
    if (scheduleLoadingSeq === seq) scheduleLoadingMore.value = false;
  }
}

async function loadCheckin({ autoRetry = true } = {}) {
  const seq = ++checkinSeq;
  checkinRefreshing.value = true;
  if (!schedules.value.length) checkinStatus.value = 'loading';
  const firstLimit = Math.max(8, Math.min(20, schedules.value.length || 8));
  const scP = api.teamCheckinSchedules(props.teamId, { limit: firstLimit, offset: 0 }).then((r) => {
    if (seq !== checkinSeq) return r;
    schedules.value = r.schedules || [];
    scheduleTotal.value = Number(r.total ?? schedules.value.length);
    schedulesComplete.value = !r.has_more;
    checkinStatus.value = 'ok';
    if (r.has_more) void loadRemainingSchedules(seq, Number(r.offset || 0) + schedules.value.length);
    prefetchBoard(schedules.value.find((s) => s.active) || schedules.value[0]);
    return r;
  });
  const mineP = api.teamCheckinMine(props.teamId).then((r) => {
    if (seq === checkinSeq) myDues.value = r.dues || [];
    return r;
  });
  const ftP = api.teamCheckinFeatured(props.teamId, '', true).then((r) => {
    if (seq === checkinSeq) featured.value = r.reports || [];
    return r;
  });
  const [scR] = await Promise.allSettled([scP, mineP, ftP]);
  if (seq !== checkinSeq) return;
  // 核心接口失败且本地无缓存时，延迟自动重试一次；有旧缓存则继续显示旧数据。
  if (scR.status === 'rejected' && !schedules.value.length) {
    if (autoRetry) {
      checkinRefreshing.value = false;
      await new Promise((r) => setTimeout(r, 1500));
      return loadCheckin({ autoRetry: false });
    }
    checkinStatus.value = 'error';
    checkinRefreshing.value = false;
    return;
  }
  checkinStatus.value = 'ok';
  checkinRefreshing.value = false;
}
// 错误态手动重试
async function retryCheckin() {
  await loadCheckin({ autoRetry: true });
}

function schedFreqText(s) {
  if (s.kind === 'once') return `定时 · ${(s.once_at || '').replace('T', ' ')}`;
  if (s.freq === 'daily') return `每日 ${s.due_time} 截止`;
  const names = ['一', '二', '三', '四', '五', '六', '日'];
  const wd = (s.weekdays || []).slice().sort().map((x) => '周' + names[x - 1]).join('、');
  if ((s.weekdays || []).length === 1) return `每${wd} ${s.due_time} 截止 · 周期内可提前提交`;
  return `每周 ${wd} · ${s.due_time} 截止`; // 旧版一周多次打卡
}

// ---- 打卡任务建/改/删 ----
const schedDlg = ref(false);
const schedEditing = ref(null);
const schedSaving = ref(false);
const todayStr = () => fmtDateOnly(new Date());
const sf = reactive({
  title: '', kind: 'recurring', freq: 'daily', weekdays: [], due_time: '21:00',
  start_date: '', end_date: '', once_at: '',
  allow_late: true, need_self_progress: false, need_self_rating: false, auto_feature: 0,
});
function resetSf() {
  Object.assign(sf, {
    title: '', kind: 'recurring', freq: 'daily', weekdays: [], due_time: '21:00',
    start_date: todayStr(), end_date: '', once_at: '',
    allow_late: true, need_self_progress: false, need_self_rating: false, auto_feature: 0,
  });
}
const schedTemplated = ref(false);
// 取该团队最近创建的打卡任务作为新建模板（id 最大即最近一次，不受启用状态影响）
function latestSchedule() {
  if (!schedules.value.length) return null;
  return [...schedules.value].sort((a, b) => b.id - a.id)[0];
}
// 沿用上次任务设置：规则开关/频率/时间全沿用，标题清空待填，日期按今天重新起算
function applySfTemplate(s) {
  Object.assign(sf, {
    title: '',
    kind: s.kind || 'recurring',
    freq: s.freq || 'daily',
    weekdays: [...(s.weekdays || [])],
    due_time: s.due_time || '21:00',
    start_date: todayStr(),
    // 历史结束日已过期则不沿用，避免触发「结束不能早于开始」校验
    end_date: s.end_date && s.end_date >= todayStr() ? s.end_date : '',
    once_at: s.once_at ? `${todayStr()}T${String(s.once_at).slice(11, 16) || '21:00'}}` : '',
    allow_late: !!s.allow_late,
    need_self_progress: !!s.need_self_progress,
    need_self_rating: !!s.need_self_rating,
    auto_feature: s.auto_feature || 0,
  });
  // 新建任务每周只允许一个截止星期：模板是旧版多选时取第一个，空则兜底周日
  if (sf.kind === 'recurring' && sf.freq === 'weekly') {
    sf.weekdays = sf.weekdays.length ? [sf.weekdays[0]] : [7];
  }
}
function openSchedCreate() {
  resetSf();
  schedEditing.value = null;
  const t = latestSchedule();
  if (t) { applySfTemplate(t); schedTemplated.value = true; }
  else schedTemplated.value = false;
  schedDlg.value = true;
}
function openSchedEdit(s) {
  schedTemplated.value = false;
  schedEditing.value = s;
  Object.assign(sf, {
    title: s.title, kind: s.kind, freq: s.freq, weekdays: [...(s.weekdays || [])], due_time: s.due_time,
    start_date: s.start_date, end_date: s.end_date || '', once_at: s.once_at || '',
    allow_late: !!s.allow_late, need_self_progress: !!s.need_self_progress,
    need_self_rating: !!s.need_self_rating, auto_feature: s.auto_feature || 0,
  });
  schedDlg.value = true;
}
// 正在编辑的旧版「一周多次打卡」任务保留多选；新建/新版周报只有一个截止星期（单选）
const legacyMultiWeek = computed(() =>
  !!(schedEditing.value && (schedEditing.value.weekdays?.length || 0) > 1));
function toggleWeekday(n) {
  if (legacyMultiWeek.value) {
    const i = sf.weekdays.indexOf(n);
    if (i >= 0) sf.weekdays.splice(i, 1); else sf.weekdays.push(n);
  } else {
    sf.weekdays = [n];
  }
}
function onFreqChange(v) {
  if (v === 'weekly' && !legacyMultiWeek.value) {
    if (sf.weekdays.length !== 1) sf.weekdays = [7]; // 默认周日截止
    if (!schedEditing.value) sf.due_time = '23:59';   // 新建周报默认周日 23:59
  }
}
async function saveSched() {
  if (!sf.title.trim()) return ElMessage.warning('请填写任务名称');
  if (sf.kind === 'recurring' && sf.freq === 'weekly' && !sf.weekdays.length) {
    return ElMessage.warning('请选择每周截止星期');
  }
  if (sf.kind === 'recurring' && sf.freq === 'weekly' && !legacyMultiWeek.value && sf.weekdays.length !== 1) {
    return ElMessage.warning('每周任务只能选择一个截止星期');
  }
  const body = {
    title: sf.title.trim(), kind: sf.kind,
    ...(sf.kind === 'once'
      ? { once_at: sf.once_at }
      : { freq: sf.freq, weekdays: sf.weekdays, due_time: sf.due_time,
          start_date: sf.start_date, end_date: sf.end_date }),
    allow_late: sf.allow_late ? 1 : 0,
    need_self_progress: sf.need_self_progress ? 1 : 0,
    need_self_rating: sf.need_self_rating ? 1 : 0,
    auto_feature: sf.auto_feature,
  };
  schedSaving.value = true;
  try {
    if (schedEditing.value) await api.teamCheckinScheduleUpdate(props.teamId, schedEditing.value.id, body);
    else await api.teamCheckinScheduleCreate(props.teamId, body);
    ElMessage.success('已保存');
    schedDlg.value = false;
    await loadCheckin();
  } catch (e) { ElMessage.error(e.message); }
  finally { schedSaving.value = false; }
}
async function removeSched(s) {
  try {
    await ElMessageBox.confirm(`删除打卡任务「${s.title}」？历史汇报保留在时间线，但不再继续打卡。`, '删除打卡任务', { type: 'warning' });
  } catch { return; }
  try {
    await api.teamCheckinScheduleDelete(props.teamId, s.id);
    ElMessage.success('已删除');
    await reload();
  } catch (e) { ElMessage.error(e.message); }
}

// ---- 统一汇报弹窗：有打卡任务优先提交到当前周期；没有任务时才是自由汇报 ----
const unifiedDlg = ref(false);
const unifiedLoading = ref(false);
const unifiedBusy = ref(false);
const reportTargets = ref([]);
const activeTargetKey = ref('');
const unifiedHtml = ref('');
const unifiedAtts = ref([]);
const unifiedProgress = ref(0);
const unifiedRating = ref(0);
const unifiedFileInput = ref(null);
const reportImpDlg = ref(false);

const activeReportTarget = computed(() =>
  reportTargets.value.find((t) => t.key === activeTargetKey.value) || reportTargets.value[0] || null);

function findMyCheckinLog(scheduleId, periodKey) {
  return logs.value.find((x) => Number(x.schedule_id) === Number(scheduleId)
    && x.period_key === periodKey
    && Number(x.user_id) === Number(props.me.user_id)) || null;
}
function htmlHasText(h) {
  return String(h || '').replace(/<[^>]*>/g, '').trim().length > 0;
}
function reportDueMs(t) {
  return t.due_at ? Date.parse(String(t.due_at).replace(' ', 'T')) || 0 : 0;
}
function makeDueTarget(d) {
  return {
    key: `checkin:${d.schedule.id}:${d.period_key}`,
    kind: 'checkin',
    schedule: d.schedule,
    period_key: d.period_key,
    due_at: d.due_at,
    period_start: d.period_start || null,
    period_end: d.period_end || null,
    status: d.status,
    overdue: !!d.overdue,
    existingLog: findMyCheckinLog(d.schedule.id, d.period_key),
  };
}
function makeLogTarget(l) {
  if (l.schedule_id) {
    const schedule = schedules.value.find((x) => Number(x.id) === Number(l.schedule_id)) || {
      id: l.schedule_id,
      title: l.schedule_title || '周期汇报',
      need_self_progress: 0,
      need_self_rating: 0,
      allow_late: 1,
    };
    return {
      key: `checkin:${l.schedule_id}:${l.period_key}`,
      kind: 'checkin',
      schedule,
      period_key: l.period_key,
      due_at: '',
      period_start: null,
      period_end: null,
      status: 'submitted',
      overdue: false,
      existingLog: l,
    };
  }
  return { key: 'free', kind: 'free', label: '自由汇报', existingLog: l };
}
function reportTargetRank(t) {
  if (t.kind === 'free') return 90;
  if (t.existingLog) return t.existingLog.is_late ? 35 : 25;
  if (t.status === 'waiting') return 10;
  if (t.status === 'late_window') return 20;
  return 40;
}
function buildReportTargets(preset = {}) {
  const map = new Map();
  myDues.value
    .filter((d) => d.status !== 'missed')
    .forEach((d) => {
      const t = makeDueTarget(d);
      if (!map.has(t.key)) map.set(t.key, t);
    });
  if (preset.log) {
    const t = makeLogTarget(preset.log);
    map.set(t.key, t);
  }
  if (!map.has('free')) {
    map.set('free', { key: 'free', kind: 'free', label: '自由汇报', existingLog: null });
  }
  return [...map.values()].sort((a, b) =>
    (reportTargetRank(a) - reportTargetRank(b)) || (reportDueMs(a) - reportDueMs(b)));
}
function fillUnifiedTarget(t) {
  const l = t.existingLog;
  unifiedHtml.value = l?.content || '';
  unifiedAtts.value = normAtts(l?.attachments).map((a) => ({ ...a }));
  unifiedProgress.value = Number(l?.self_progress || 0);
  unifiedRating.value = Number(l?.self_rating || 0);
  feishuDoc.value = l?.feishu_url || '';
  feishuOpened.value = false;
}
function selectReportTarget(key) {
  const t = reportTargets.value.find((x) => x.key === key);
  if (!t) return;
  activeTargetKey.value = key;
  fillUnifiedTarget(t);
}
async function openReport(preset = {}) {
  unifiedLoading.value = true;
  try {
    try {
      await reload();
    } catch (e) {
      ElMessage.warning('汇报状态刷新失败，已打开当前缓存');
    }
    const presetLog = preset.log
      ? (logs.value.find((x) => Number(x.id) === Number(preset.log.id)) || preset.log)
      : null;
    if (presetLog && normAtts(presetLog.attachments).some((a) => a.lazy && !a.data && !a.url)) {
      try {
        const rows = await api.teamCheckinLogsByIds(props.teamId, [presetLog.id]);
        if (rows?.[0]) {
          Object.assign(presetLog, rows[0]);
          const idx = logs.value.findIndex((x) => Number(x.id) === Number(presetLog.id));
          if (idx >= 0) logs.value[idx] = presetLog;
        }
      } catch {
        ElMessage.warning('周报附件仍在加载，请稍后再修改或预览');
      }
    }
    const targets = buildReportTargets({ log: presetLog });
    reportTargets.value = targets;
    const preferred = targets.find((t) => preset.due && t.kind === 'checkin'
      && Number(t.schedule.id) === Number(preset.due.schedule.id)
      && t.period_key === preset.due.period_key)
      || targets.find((t) => presetLog && t.key === (presetLog.schedule_id
        ? `checkin:${presetLog.schedule_id}:${presetLog.period_key}` : 'free'))
      || targets[0];
    activeTargetKey.value = preferred.key;
    fillUnifiedTarget(preferred);
    unifiedDlg.value = true;
  } catch (e) {
    ElMessage.error(e.message || '打开汇报窗口失败');
  } finally {
    unifiedLoading.value = false;
  }
}
function reportTargetChipLabel(t) {
  if (t.kind === 'free') return '自由汇报';
  return `${t.schedule.title} · ${t.period_key}`;
}
function reportPeriodRange(t) {
  return t.period_start ? `${t.period_start} 至 ${t.period_end}` : '';
}
function reportIsLate(t) {
  return t.kind === 'checkin' && (!!t.overdue || t.status === 'late_window' || !!t.existingLog?.is_late);
}
function reportStatusType(t) {
  if (t.kind === 'free') return 'is-free';
  if (reportIsLate(t) && !t.existingLog) return 'is-late';
  if (t.existingLog) return t.existingLog.is_late ? 'is-late' : 'is-done';
  return 'is-waiting';
}
function reportStatusText(t) {
  if (t.kind === 'free') {
    return t.existingLog ? '自由汇报 · 已保存，可继续修改' : '自由汇报 · 不关联任何周期任务';
  }
  const due = t.due_at ? `截止 ${t.due_at}` : '';
  if (t.existingLog) {
    const base = t.existingLog.is_late ? '已补交（迟交），可修改' : '已提交，可修改';
    return due ? `${base} · ${due}` : base;
  }
  if (t.status === 'late_window' || t.overdue) {
    return `已超过截止时间，提交后会标记为迟交${due ? ` · ${due}` : ''}`;
  }
  if (t.period_start) return `周期内可提前提交 · ${due}`;
  return due ? `待提交 · ${due}` : '待提交';
}
function unifiedSubmitText(t) {
  if (!t) return '提交汇报';
  if (t.kind === 'free') return t.existingLog ? '保存自由汇报' : '提交自由汇报';
  if (t.existingLog) return '保存修改';
  if (t.status === 'late_window' || t.overdue) return `补交「${t.schedule.title}」（标记迟交）`;
  return `提交「${t.schedule.title}」`;
}
async function submitUnifiedReport() {
  const t = activeReportTarget.value;
  if (!t) return;
  const text = unifiedHtml.value.replace(/<[^>]*>/g, '').trim();
  if (!text && !unifiedAtts.value.length) return ElMessage.warning('写点本期进展，或附上文件');
  unifiedBusy.value = true;
  try {
    if (t.kind === 'checkin') {
      const r = await api.teamCheckinSubmit(props.teamId, {
        schedule_id: t.schedule.id,
        period_key: t.period_key,
        content: unifiedHtml.value,
        attachments: unifiedAtts.value,
        self_progress: t.schedule.need_self_progress ? unifiedProgress.value : undefined,
        self_rating: t.schedule.need_self_rating ? unifiedRating.value : undefined,
      });
      ElMessage.success(r.message || '打卡成功');
    } else if (t.existingLog) {
      await api.teamLogUpdate(props.teamId, t.existingLog.id, {
        content: unifiedHtml.value,
        attachments: unifiedAtts.value,
      });
      ElMessage.success('汇报已更新');
    } else {
      await api.teamLog(props.teamId, { content: unifiedHtml.value, attachments: unifiedAtts.value });
      ElMessage.success('进度已汇报');
    }
    unifiedDlg.value = false;
    await reload();
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    unifiedBusy.value = false;
  }
}
async function onReportFeishuPicked({ document_id } = {}) {
  if (!document_id) return;
  try {
    const r = await api.feishuDocContent(document_id, 'html');
    const html = r.content || '';
    if (htmlHasText(unifiedHtml.value)) {
      try {
        await ElMessageBox.confirm(
          '编辑器中已有内容。替换会清空当前内容；也可以选择“追加”放到原文末尾。',
          '如何导入飞书内容？',
          {
            confirmButtonText: '替换',
            cancelButtonText: '追加',
            distinguishCancelAndClose: true,
            type: 'warning',
          },
        );
        unifiedHtml.value = html;
      } catch (action) {
        if (action === 'cancel') unifiedHtml.value = `${unifiedHtml.value}<hr/>${html}`;
        // action === 'close'：取消导入
      }
    } else {
      unifiedHtml.value = html;
    }
    ElMessage.success(r.title ? `已读取「${r.title}」` : '已读取飞书文档内容');
  } catch (e) { ElMessage.error(e.message); }
}
async function ensureUnifiedFreeLog() {
  const t = activeReportTarget.value;
  if (!t || t.kind !== 'free') throw new Error('只有自由汇报支持在飞书直接编辑');
  if (t.existingLog) return t.existingLog;
  const text = unifiedHtml.value.replace(/<[^>]*>/g, '').trim();
  if (!text && !unifiedAtts.value.length) {
    throw new Error('写点今天的进展，再转飞书编辑');
  }
  const r = await api.teamLog(props.teamId, { content: unifiedHtml.value, attachments: unifiedAtts.value });
  await reload();
  const fresh = logs.value.find((x) => Number(x.id) === Number(r.id));
  if (fresh) {
    t.existingLog = fresh;
    fillUnifiedTarget(t);
  }
  return fresh;
}
async function unifiedFeishuEdit() {
  const t = activeReportTarget.value;
  if (!t) return;
  if (t.kind !== 'free') {
    return ElMessage.info('周期汇报暂不支持直接在飞书编辑，请先在本站填写，或使用“从飞书导入”读取内容');
  }
  feishuBusy.value = true;
  try {
    const l = await ensureUnifiedFreeLog();
    const r = await api.feishuBizOpen('progress_log', l.id);
    feishuDoc.value = r.url || '';
    feishuOpened.value = true;
    lastLog.value = { id: l.id, url: r.url };
    window.open(r.url, '_blank');
    ElMessage.success(r.created ? '已创建飞书文档并打开' : '飞书文档已打开');
  } catch (e) { ElMessage.error(e.message); }
  finally { feishuBusy.value = false; }
}
async function unifiedFeishuSync() {
  const t = activeReportTarget.value;
  if (!t || t.kind !== 'free' || !t.existingLog) {
    return ElMessage.warning('请先点“在飞书编辑”创建文档');
  }
  feishuBusy.value = true;
  try {
    const r = await api.feishuBizSync('progress_log', t.existingLog.id);
    ElMessage.success(r.message || '已从飞书同步');
    await reload();
    const fresh = logs.value.find((x) => Number(x.id) === Number(t.existingLog.id));
    if (fresh) {
      t.existingLog = fresh;
      fillUnifiedTarget(t);
    }
  } catch (e) { ElMessage.error(e.message); }
  finally { feishuBusy.value = false; }
}
function onUnifiedMore(command) {
  if (command === 'feishu-edit') return unifiedFeishuEdit();
  if (command === 'feishu-sync') return unifiedFeishuSync();
}

// ---- 组长评分 / 评语 / 优秀 ----
async function reviewScore(l, v) {
  try {
    const r = await api.teamCheckinReview(props.teamId, l.id, { score: v || null });
    l.score = r.score; l.featured = r.featured;
    syncBoardMemberLog(l);
    ElMessage.success('已评分');
    const ft = await api.teamCheckinFeatured(props.teamId, '');
    featured.value = ft.reports || [];
  } catch (e) { ElMessage.error(e.message); }
}
async function reviewToggleFeatured(l) {
  try {
    const r = await api.teamCheckinReview(props.teamId, l.id, { featured: l.featured ? 0 : 1 });
    l.featured = r.featured;
    syncBoardMemberLog(l);
    ElMessage.success(r.featured ? '已选为优秀汇报' : '已取消优秀');
    const ft = await api.teamCheckinFeatured(props.teamId, '');
    featured.value = ft.reports || [];
  } catch (e) { ElMessage.error(e.message); }
}
async function reviewComment(l) {
  try {
    const { value } = await ElMessageBox.prompt('给这条汇报写句评语（组员可见）', '组长评语', {
      confirmButtonText: '保存', cancelButtonText: '取消', inputType: 'textarea',
      inputValue: l.review || '', inputPlaceholder: '例如：进度扎实，继续保持',
      inputValidator: (v) => (v || '').length <= 500 || '评语不超过 500 字',
    });
    await api.teamCheckinReview(props.teamId, l.id, { review: value || '' });
    l.review = value || '';
    syncBoardMemberLog(l);
    ElMessage.success('评语已保存');
  } catch (e) {
    if (e !== 'cancel' && e?.message) ElMessage.error(e.message);
  }
}

// ---- 提交看板 ----
const boardDlg = ref(false);
const board = ref(null);
const boardSched = ref(null);
const boardRole = ref('');
const boardLoading = ref(false);
const boardError = ref('');
const boardPrefetching = new Set();
const boardCacheKey = (sid, role) => `team:${props.teamId}:board:${sid}:${role || 'all'}`;
async function loadBoard(role, { keepCurrent = false } = {}) {
  if (!boardSched.value?.id) return;
  boardRole.value = role;
  if (!keepCurrent) board.value = readCache(boardCacheKey(boardSched.value.id, role), 60 * 60 * 1000)?.value || null;
  boardLoading.value = true;
  boardError.value = '';
  try {
    board.value = await api.teamCheckinBoard(props.teamId, boardSched.value.id, role);
    writeCache(boardCacheKey(boardSched.value.id, role), board.value);
  } catch (e) {
    boardError.value = e.message;
    if (!board.value) ElMessage.error(e.message);
  } finally {
    boardLoading.value = false;
  }
}
async function openBoard(s) {
  boardSched.value = s;
  boardRole.value = '';
  board.value = readCache(boardCacheKey(s.id, ''), 60 * 60 * 1000)?.value || null;
  boardDlg.value = true;
  await loadBoard('', { keepCurrent: !!board.value });
}
function prefetchBoard(s) {
  if (!s?.id) return;
  const key = boardCacheKey(s.id, '');
  if (readCache(key, 60 * 60 * 1000) || boardPrefetching.has(key)) return;
  boardPrefetching.add(key);
  const run = async () => {
    try {
      const data = await api.teamCheckinBoard(props.teamId, s.id, '');
      writeCache(key, data);
    } catch {
      // 预取失败不影响用户点击后再加载。
    } finally {
      boardPrefetching.delete(key);
    }
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 1800 });
  else setTimeout(run, 900);
}
const boardCellType = { on: 'success', late: 'warning', miss: 'danger', wait: 'info' };
const boardCellText = { on: '✓', late: '迟', miss: '缺', wait: '待' };
const boardStateName = { on: '准时提交', late: '迟交补交', miss: '逾期未交', wait: '待提交' };
const selectedBoardMemberId = ref(null);
const selectedBoardMember = computed(() => board.value?.members?.find((m) => Number(m.id) === Number(selectedBoardMemberId.value)) || null);
const boardMemberLoading = ref(false);
const boardMemberLogs = ref(new Map());
// 看板详情内评分/评语/优秀后同步卡片数据（详情弹窗不依赖全局时间线刷新）
function syncBoardMemberLog(l) {
  if (!l || !board.value) return;
  const m = board.value.members.find((x) => Number(x.id) === Number(l.user_id));
  if (!m) return;
  const cell = m.cells.find((c) => c.key === l.period_key);
  if (!cell) return;
  cell.score = l.score ?? cell.score;
  cell.featured = l.featured;
  cell.review = l.review;
}
const boardCurrentCell = (m) => m.cells?.[m.cells.length - 1] || null;
const boardCount = (m, state) => m.cells?.filter((c) => c.state === state).length || 0;
const boardSubmittedCount = (m) => boardCount(m, 'on') + boardCount(m, 'late');
const boardDetailRows = computed(() => {
  const m = selectedBoardMember.value;
  if (!m) return [];
  return board.value.periods.map((p, i) => {
    const cell = m.cells[i];
    const l = cell.log_id ? boardMemberLogs.value.get(Number(cell.log_id)) : null;
    return { ...p, ...cell, log: l || null };
  });
});
async function openBoardMember(m) {
  selectedBoardMemberId.value = m.id;
  const ids = (m.cells || []).map((c) => c.log_id).filter(Boolean);
  boardMemberLoading.value = true;
  try {
    if (!ids.length) { boardMemberLogs.value = new Map(); return; }
    const r = await api.teamCheckinLogsByIds(props.teamId, ids);
    const rows = Array.isArray(r) ? r : [];
    boardMemberLogs.value = new Map(rows.map((l) => [Number(l.id), l]));
  } catch (e) {
    boardMemberLogs.value = new Map();
    ElMessage.error(e.message);
  } finally {
    boardMemberLoading.value = false;
  }
}
function closeBoardMember() { selectedBoardMemberId.value = null; }
async function openBoardLog(c) {
  if (!c?.log_id) return;
  const l = logs.value.find((x) => Number(x.id) === Number(c.log_id));
  if (!l) return ElMessage.warning('请在时间线中查看这条汇报');
  boardDlg.value = false;
  closeBoardMember();
  openReport({ log: l });
}
const boardExporting = ref(false);
async function exportBoardRole() {
  boardExporting.value = true;
  try {
    const { blob, name } = await api.teamCheckinExportZip(props.teamId, boardSched.value.id, boardRole.value);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    ElMessage.success('已导出当前角色打卡汇报 ZIP');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    boardExporting.value = false;
  }
}
const boardRoleFilters = computed(() => {
  const all = props.members || [];
  const hasRole = (m, role) => {
    const id = Number(role.id);
    if (Array.isArray(m.role_ids) && m.role_ids.map(Number).includes(id)) return true;
    return Array.isArray(m.role_names) && m.role_names.includes(role.name);
  };
  const noRoleCount = all.filter((m) => !m.is_owner && !(m.role_ids?.length || m.role_names?.length)).length;
  return [
    { value: '', label: '全部', count: all.length || board.value?.members?.length || 0 },
    { value: 'owner', label: '组长', count: all.filter((m) => m.is_owner).length },
    ...(board.value?.roles || []).map((r) => ({
      value: String(r.id), label: r.name, count: all.filter((m) => hasRole(m, r)).length,
    })),
    ...(noRoleCount ? [{ value: 'none', label: '无角色', count: noRoleCount }] : []),
  ];
});
function selectBoardRole(value) { loadBoard(value); }

// 优秀汇报卡片展开
const expandedFt = ref(new Set());
function toggleFt(id) {
  const s = new Set(expandedFt.value);
  s.has(id) ? s.delete(id) : s.add(id);
  expandedFt.value = s;
}

// 时间线汇报过长折叠：默认只显示前几行，纯文本超过阈值才提供「展开全文/收起」
const LOG_CLAMP_TEXT_LEN = 120;
function logLong(l) {
  return htmlToText(l.content || '').length > LOG_CLAMP_TEXT_LEN;
}
const expandedLogs = ref(new Set());
function toggleLog(id) {
  const s = new Set(expandedLogs.value);
  s.has(id) ? s.delete(id) : s.add(id);
  expandedLogs.value = s;
}

// ==================== 汇报按周折叠（历史周期打包，默认只展开最新一周；自由汇报置顶常显） ====================
// period_key：周打卡为 YYYY-Www（ISO 周键），日打卡/一次性为 YYYY-MM-DD，统一换算成 ISO 周
function isoWeekOf(dateStr) {
  const [Y, M, D] = String(dateStr).split('-').map(Number);
  const d = new Date(Date.UTC(Y, M - 1, D));
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  d.setUTCDate(d.getUTCDate() - day + 3); // 本周四
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  firstThu.setUTCDate(firstThu.getUTCDate() - ((firstThu.getUTCDay() + 6) % 7) + 3);
  const week = 1 + Math.round((d - firstThu) / (7 * 864e5));
  return { year: d.getUTCFullYear(), week, key: `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}` };
}
function currentIsoWeekKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return isoWeekOf(`${y}-${m}-${d}`).key;
}
function logWeekKey(l) {
  return /W/.test(l.period_key) ? l.period_key : isoWeekOf(l.period_key).key;
}
function weekMd(d) { return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`; }
// ISO 周键 → 「第45周 · 11月2日–11月8日」标签（周一~周日）
function weekRangeLabel(key) {
  const [y, w] = key.split('-W').map(Number);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const jan4Dow = (jan4.getUTCDay() + 6) % 7;
  const mon = new Date(jan4);
  mon.setUTCDate(jan4.getUTCDate() - jan4Dow + (w - 1) * 7);
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  const endMd = sun.getUTCFullYear() === y ? weekMd(sun) : `${sun.getUTCFullYear()}年${weekMd(sun)}`;
  return `第${w}周 · ${weekMd(mon)}–${endMd}`;
}
function bucketAvatars(arr) {
  const seen = new Set();
  for (const l of arr) { if (l.avatar) seen.add(l.avatar); }
  return [...seen].slice(0, 5);
}
// 分组：自由汇报（无 schedule_id）置顶且不可折叠；打卡汇报按 ISO 周打包，周键倒序
const logGroups = computed(() => {
  const groups = [];
  const free = logs.value.filter((l) => !l.schedule_id);
  if (free.length) {
    groups.push({ key: 'free', free: true, collapsible: true, label: '自由汇报', logs: free,
      count: free.length, late: 0, featured: free.filter((l) => l.featured).length, avatars: bucketAvatars(free) });
  }
  const map = new Map();
  for (const l of logs.value) {
    if (!l.schedule_id) continue;
    const key = logWeekKey(l);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(l);
  }
  for (const key of [...map.keys()].sort((a, b) => (a < b ? 1 : -1))) {
    const arr = map.get(key);
    groups.push({ key, free: false, collapsible: true, label: weekRangeLabel(key), logs: arr,
      count: arr.length, late: arr.filter((l) => l.is_late).length,
      featured: arr.filter((l) => l.featured).length, avatars: bucketAvatars(arr) });
  }
  return groups;
});
const expandedWeeks = ref(new Set());
let lastLatestWeek = null;
let freeInitialized = false;
// 仅在出现新的最新周时自动展开（首次加载/跨周新汇报），不覆盖用户手动收起状态
function ensureLatestWeek() {
  if (!freeInitialized) {
    const free = logGroups.value.find((g) => g.free);
    if (free) {
      const s = new Set(expandedWeeks.value);
      s.add('free');
      expandedWeeks.value = s;
      freeInitialized = true;
    }
  }
  const latest = logGroups.value.find((g) => !g.free);
  if (!latest || latest.key === lastLatestWeek) return;
  const s = new Set(expandedWeeks.value);
  s.add(latest.key);
  expandedWeeks.value = s;
  lastLatestWeek = latest.key;
}
watch(logGroups, () => ensureLatestWeek(), { immediate: true });
function toggleWeek(key) {
  const s = new Set(expandedWeeks.value);
  s.has(key) ? s.delete(key) : s.add(key);
  expandedWeeks.value = s;
}
function weekOpen(g) { return !g.collapsible || expandedWeeks.value.has(g.key); }

// ==================== 优秀汇报墙：按「期」（ISO 周）分组；当期常显，本期空缺时回退展示最新一期往期 ====================
function featuredWeekKey(f) {
  // 周打卡 period_key 为 YYYY-Www；日打卡为 YYYY-MM-DD；异常缺省时回退 create_time
  const pk = f.period_key || (f.create_time ? String(f.create_time).slice(0, 10) : '');
  if (!pk) return 'unknown';
  return /W/.test(pk) ? pk : isoWeekOf(pk).key;
}
function featuredPeriodLabel(key) { return key === 'unknown' ? '未分期' : weekRangeLabel(key); }
const featuredGroups = computed(() => {
  const currentKey = currentIsoWeekKey();
  if (!featured.value.length) return { currentKey, head: null, pastPeriods: [] };
  // 按期打包，期键倒序（最新在前）；无法判定周期的 unknown 沉底
  const map = new Map();
  for (const f of featured.value) {
    const key = featuredWeekKey(f);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(f);
  }
  const keys = [...map.keys()].sort((a, b) => {
    if (a === 'unknown') return 1;
    if (b === 'unknown') return -1;
    return a < b ? 1 : -1;
  });
  const periods = keys.map((key) => ({ key, label: featuredPeriodLabel(key), items: map.get(key) }));
  const currentPeriod = periods.find((p) => p.key === currentKey) || null;
  if (currentPeriod) {
    return { currentKey, head: { ...currentPeriod, isFallback: false }, pastPeriods: periods.filter((p) => p.key !== currentKey) };
  }
  // 本期还没有优秀汇报：常显最新一期往期，其余期收进折叠区（避免与常显重复）
  const [latest, ...rest] = periods;
  return { currentKey, head: latest ? { ...latest, isFallback: true } : null, pastPeriods: rest };
});
// 折叠区往期总份数
const featuredPastCount = computed(() => featuredGroups.value.pastPeriods.reduce((n, p) => n + p.items.length, 0));
const pastFtOpen = ref(false);
watch(() => featuredGroups.value.currentKey, () => { pastFtOpen.value = false; });

// 打卡卡片分块进入 DOM；滚动接近尾部时自动追加，数据未到齐时同时请求下一页。
const scheduleMore = ref(null);
let scheduleObserver = null;
let revealTimer = null;
function ensureSchedulePage() {
  if (!schedulesComplete.value && !scheduleLoadingMore.value) {
    void loadRemainingSchedules(checkinSeq, schedules.value.length);
  }
}
function revealMoreSchedules() {
  ensureSchedulePage();
  if (visibleScheduleCount.value < schedules.value.length) {
    visibleScheduleCount.value = Math.min(schedules.value.length, visibleScheduleCount.value + 12);
  }
  clearTimeout(revealTimer);
  revealTimer = setTimeout(() => {
    const el = scheduleMore.value;
    if (!el || !hasMoreSchedules.value) return;
    if (el.getBoundingClientRect().top < window.innerHeight + 240) revealMoreSchedules();
  }, 80);
}
function observeScheduleMore() {
  if (!scheduleObserver || !scheduleMore.value) return;
  scheduleObserver.disconnect();
  scheduleObserver.observe(scheduleMore.value);
}
watch(scheduleMore, observeScheduleMore, { flush: 'post' });
watch(visibleSchedules, () => nextTick(observeScheduleMore), { flush: 'post' });
onMounted(() => {
  if (!('IntersectionObserver' in window)) return;
  scheduleObserver = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) revealMoreSchedules();
  }, { rootMargin: '240px 0px' });
  observeScheduleMore();
});
onBeforeUnmount(() => {
  scheduleObserver?.disconnect();
  clearTimeout(revealTimer);
  clearTimeout(cacheTimer);
  if (cacheTimer) persistCheckinCache();
});

function canEditTask(t) {
  return t.assignee_id === props.me.user_id || props.perms.task;
}

async function createTask() {
  if (!newTask.value.title.trim()) return ElMessage.warning('任务标题必填');
  try {
    await api.teamTaskCreate(props.teamId, newTask.value);
    ElMessage.success('任务已创建');
    newTask.value = { title: '', desc: '', deadline: '', assignee_id: null };
    showNew.value = false;
    await reload({ includeTeam: true });
  } catch (e) { ElMessage.error(e.message); }
}

async function updateTask(t, patch) {
  try {
    await api.teamTaskUpdate(props.teamId, t.id, patch);
    Object.assign(t, patch);
  } catch (e) { ElMessage.error(e.message); }
}

async function removeTask(t) {
  try {
    await api.teamTaskDelete(props.teamId, t.id);
    tasks.value = tasks.value.filter((x) => x.id !== t.id);
    ElMessage.success('任务已删除');
  } catch (e) { ElMessage.error(e.message); }
}

// —— 任务说明编辑：卡片 desc 行「✏️」→ 小弹窗（纯文本；可从飞书文档导入，HTML 转纯文本）——
const descDlg = ref(false);
const descTask = ref(null);
const descText = ref('');
const descImpDlg = ref(false);
function openDesc(t) {
  descTask.value = t;
  descText.value = t.desc || '';
  descDlg.value = true;
}
// HTML 片段 → 纯文本（team_task.desc 是纯文本列，插值展示会转义，不能存标签）
function htmlToText(h) {
  return String(h || '').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();
}
async function onDescPicked({ document_id }) {
  try {
    const r = await api.feishuDocContent(document_id, 'html');
    descText.value = htmlToText(r.content);
    ElMessage.success(r.title ? `已读取「${r.title}」` : '已读取文档内容');
  } catch (e) { ElMessage.error(e.message); }
}
async function saveDesc() {
  const t = descTask.value;
  if (!t) return;
  await updateTask(t, { desc: descText.value.trim() });
  descDlg.value = false;
}

// 附件选择（图片/音频/视频/任意文件 → base64）
async function pickAtts(e) {
  const files = [...(e.target.files || [])];
  e.target.value = '';
  for (const f of files) {
    if (f.size > 10 * 1024 * 1024) { ElMessage.warning(`「${f.name}」超过 10MB 上限`); continue; }
    const data = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(f);
    });
    const total = unifiedAtts.value.reduce((sum, a) => sum + a.data.length, 0) + data.length;
    if (total > MAX_ATT_TOTAL) { ElMessage.warning('附件总量超限（≤25MB）'); break; }
    unifiedAtts.value.push({ name: f.name, size: f.size, mime: f.type || 'application/octet-stream', data });
  }
}

// 从「我的资源」引用：生成/复用分享链接，push 引用型附件（无 data 有 url，撤销后时间线处失效）
const resPickDlg = ref(false);
const onResourcePick = (r) => {
  unifiedAtts.value.push({ name: r.name, size: r.size, mime: r.mime, url: r.url });
  ElMessage.success(`已引用「${r.name}」`);
};

// 编辑已有汇报：预填内容与附件（附件浅拷贝，避免改坏时间线原数据）
function editLog(l) {
  openReport({ log: l });
}

// ---- 飞书编辑（P1）：进度汇报 ↔ 飞书文档（未提交过时先自动创建汇报记录，再在飞书里完善）
// 交互：查看 = 时间线嵌入式渲染 + 飞书徽标；编写 = 飞书新标签打开 + 时间线顶部横幅（同步/导入/打开）
const feishuBusy = ref(false);
const feishuDoc = ref('');      // 已关联飞书文档链接（显示「在飞书打开」）
const feishuOpened = ref(false); // 本次编辑已打开飞书（显示「飞书编辑中」状态条）
const lastLog = ref(null);      // 最近一次直跳创建的飞书汇报 {id, url} —— 横幅的同步/导入入口（弹窗只在点「✏️ 修改」后才有）

// 旧版飞书横幅导入：DocPicker 已直接写回关联自由汇报，这里只需刷新时间线
function onImported() {
  reload();
}

async function feishuSyncLog() {
  const pid = lastLog.value?.id;
  if (!pid) return ElMessage.warning('先在“更多”中使用飞书编辑创建文档，再从飞书同步');
  feishuBusy.value = true;
  try {
    const r = await api.feishuBizSync('progress_log', pid);
    ElMessage.success(r.message || '已从飞书同步');
    await reload();
  } catch (e) { ElMessage.error(e.message); }
  finally { feishuBusy.value = false; }
}

async function removeLog(l) {
  try { await ElMessageBox.confirm('确定撤回这条进度汇报？评论与附件将一并删除', '撤回汇报', { type: 'warning' }); }
  catch { return; }
  try {
    await api.teamLogDelete(props.teamId, l.id);
    logs.value = logs.value.filter((x) => x.id !== l.id);
    ElMessage.success('汇报已撤回');
  } catch (e) { ElMessage.error(e.message); }
}

// 可编辑/撤回：本人或组长（Number 兜底，防类型不一致导致按钮不显示）
const canEditLog = (l) => Number(l.user_id) === Number(props.me.user_id) || props.me.is_owner;

// 作者角色（members 由 TeamDetail 传入，含 role_names 数组）
const roleNamesOf = (uid) => props.members?.find((x) => Number(x.id) === Number(uid))?.role_names || [];
const memberName = (x, fallbackKey = 'nickname') => teamDisplayName(x, props.members, fallbackKey);
const boardName = (m) => displayName({ real_name: m.real_name, nickname: m.name });

// 富文本内容里的图片：点击 → 全屏预览
function onRichClick(e, l) {
  if (e.target.tagName === 'IMG') {
    openImage(e.target.currentSrc || e.target.src, `汇报图片-${l.id}`);
  }
}

const overall = computed(() => {
  const all = tasks.value;
  if (!all.length) return 0;
  return Math.round(all.reduce((s, t) => s + (t.progress || 0), 0) / all.length);
});

watch([schedules, myDues, scheduleTotal], scheduleCacheWrite, { deep: true });
restoreCheckinCache();
reload().catch((e) => ElMessage.error(e.message));
</script>

<template>
  <div class="tp">
    <!-- 总进度 + 编写入口 -->
    <div class="tp-head">
      <div class="tp-overall">
        <div class="tp-label">小组整体进度</div>
        <el-progress :percentage="overall" :stroke-width="12" :format="() => `${overall}%`" style="flex:1" />
        <el-button v-if="perms.progress" type="primary" :loading="unifiedLoading" @click="openReport()"><Pencil :size="15" />写汇报</el-button>
      </div>
    </div>

    <!-- 今日打卡待办：应交未交/可补交醒目提示，已交显示自评与评分入口 -->
    <div v-if="myDues.length" class="ci-due">
      <div v-for="d in visibleDues" :key="d.schedule.id + '-' + d.period_key + (d.overdue ? '-ov' : '')" class="due-card" :class="d.status">
        <div class="due-main">
          <span class="due-icon">
            <CircleCheck v-if="d.status === 'submitted'" :size="18" />
            <CircleX v-else-if="d.status === 'missed'" :size="18" />
            <Clock3 v-else-if="d.status === 'late_window'" :size="18" />
            <Pin v-else :size="18" />
          </span>
          <div class="due-text">
            <b>{{ d.schedule.title }}<el-tag v-if="d.overdue" size="small" type="warning" effect="plain">补交</el-tag></b>
            <span class="due-sub">
              截止 {{ d.due_at }}
              <template v-if="d.status === 'waiting'"> · {{ d.period_start ? '周期内可提前提交 · 待提交' : '待提交' }}</template>
              <template v-else-if="d.status === 'late_window'"> · 已超时，可补交（标迟交）</template>
              <template v-else-if="d.status === 'missed'"> · 已截止，不能补交</template>
              <template v-else-if="d.late"> · 已补交（迟交）</template>
              <template v-else> · 已提交</template>
            </span>
          </div>
        </div>
        <div class="due-actions">
          <el-tag v-if="d.status === 'submitted' && d.log?.score" size="small" type="warning"><Star :size="11" />{{ d.log.score }} 分</el-tag>
          <el-button v-if="perms.progress && d.status !== 'missed'" size="small" :type="d.status === 'submitted' ? 'default' : 'primary'"
            @click="openReport({ due: d })">{{ d.status === 'submitted' ? '查看/修改' : (d.status === 'late_window' ? '去补交' : '写汇报') }}</el-button>
        </div>
      </div>
      <el-button v-if="hiddenDueCount" link type="primary" class="ci-more-link"
        @click="visibleDueCount += 6">还有 {{ hiddenDueCount }} 项待办，继续显示</el-button>
    </div>

    <!-- 统一汇报弹窗：系统自动分流到当前打卡或自由汇报，飞书只作为内容来源/高级工具 -->
    <el-dialog v-model="unifiedDlg" title="写汇报" width="720px" top="4vh" class="editor-dlg"
      :close-on-click-modal="false" append-to-body>
      <div v-if="activeReportTarget" class="ur-panel">
        <div v-if="reportTargets.length > 1" class="ur-targets">
          <el-button v-for="t in reportTargets" :key="t.key" size="small" round
            :type="t.key === activeTargetKey ? 'primary' : 'default'"
            @click="selectReportTarget(t.key)">
            {{ reportTargetChipLabel(t) }}
          </el-button>
        </div>

        <div class="ur-meta">
          <el-tag size="small" type="primary" effect="plain">
            {{ activeReportTarget.kind === 'free' ? '自由汇报' : activeReportTarget.schedule.title }}
          </el-tag>
          <template v-if="activeReportTarget.kind === 'checkin'">
            <el-tag size="small" effect="plain">本期：{{ activeReportTarget.period_key }}</el-tag>
            <el-tag v-if="reportIsLate(activeReportTarget)" size="small" type="warning">迟交/补交</el-tag>
            <span v-if="reportPeriodRange(activeReportTarget)" class="ur-period">
              周期 {{ reportPeriodRange(activeReportTarget) }}
            </span>
            <span v-if="activeReportTarget.due_at">截止 {{ activeReportTarget.due_at }}</span>
          </template>
          <el-tag v-else size="small" type="success" effect="plain">不关联周期任务</el-tag>
        </div>
        <div class="ur-status" :class="reportStatusType(activeReportTarget)">
          {{ reportStatusText(activeReportTarget) }}
        </div>
        <div v-if="feishuOpened" class="rp-feishu-open">
          <CircleCheck :size="15" />已在飞书打开该文档，在飞书写完后点「更多 → 从飞书同步」更新到这里
        </div>

        <LiteEditor v-model="unifiedHtml" placeholder="这次做了什么？卡在哪？下一步？（可直接粘贴图片）" />
        <div class="rp-tools">
          <input ref="unifiedFileInput" type="file" multiple hidden @change="pickAtts" />
          <el-button size="small" @click="unifiedFileInput.click()"><Paperclip :size="14" />附件（图片/音频/视频/文件）</el-button>
          <el-button size="small" plain @click="resPickDlg = true"><FolderOpen :size="14" />我的资源</el-button>
          <ResourcePicker v-model="resPickDlg" @pick="onResourcePick" />
          <el-button size="small" plain @click="reportImpDlg = true"><Import :size="14" />从飞书导入</el-button>
          <el-dropdown trigger="click" @command="onUnifiedMore">
            <el-button size="small" plain>更多 ▾</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="feishu-edit" :disabled="activeReportTarget.kind !== 'free'">
                  <FileText :size="14" />在飞书编辑{{ activeReportTarget.kind !== 'free' ? '（周期汇报暂不支持）' : '' }}
                </el-dropdown-item>
                <el-dropdown-item command="feishu-sync"
                  :disabled="activeReportTarget.kind !== 'free' || !activeReportTarget.existingLog">
                  <RefreshCw :size="14" />从飞书同步
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <span v-if="unifiedAtts.length" class="att-chips">
            <el-tag v-for="(a, i) in unifiedAtts" :key="i" closable size="small" class="att-tag" :title="a.name"
              @close="unifiedAtts.splice(i, 1)">{{ a.name }}</el-tag>
          </span>
          <span class="rp-tip">图片会以缩略图展示，点击可放大下载</span>
        </div>

        <div v-if="activeReportTarget.kind === 'checkin'
          && (activeReportTarget.schedule.need_self_progress || activeReportTarget.schedule.need_self_rating)"
          class="ci-self-form">
          <div v-if="activeReportTarget.schedule.need_self_progress" class="ci-self-item">
            <span>本期完成进度：<b>{{ unifiedProgress }}%</b></span>
            <el-slider v-model="unifiedProgress" style="max-width:320px" />
          </div>
          <div v-if="activeReportTarget.schedule.need_self_rating" class="ci-self-item">
            <span>完成效果自评：</span>
            <el-rate v-model="unifiedRating" />
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="unifiedDlg = false">取消</el-button>
        <el-button type="primary" :loading="unifiedBusy" @click="submitUnifiedReport">
          {{ unifiedSubmitText(activeReportTarget) }}
        </el-button>
      </template>
    </el-dialog>

    <!-- ============ 打卡任务建/改弹窗 ============ -->
    <el-dialog v-model="schedDlg" :title="schedEditing ? '设置打卡任务' : '新建打卡任务'" width="560px" top="6vh"
      append-to-body :close-on-click-modal="false">
      <el-form label-position="top" class="ci-form">
        <div v-if="schedTemplated" class="ci-hint" style="margin:0 0 12px">已预填该团队最近一次打卡任务的设置，修改任务名称后即可保存</div>
        <el-form-item label="任务名称" required>
          <el-input v-model="sf.title" maxlength="40" show-word-limit placeholder="如：每日训练打卡 / 周报" />
        </el-form-item>
        <el-form-item label="任务类型">
          <el-radio-group v-model="sf.kind">
            <el-radio-button label="recurring">周期性打卡</el-radio-button>
            <el-radio-button label="once">定时任务汇报</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <template v-if="sf.kind === 'recurring'">
          <el-form-item label="频率">
            <el-radio-group v-model="sf.freq" @change="onFreqChange">
              <el-radio label="daily">每日</el-radio>
              <el-radio label="weekly">每周（周报）</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="sf.freq === 'weekly'" :label="legacyMultiWeek ? '打卡日（旧版每周多次）' : '每周截止星期'">
            <div class="wd-row">
              <el-button v-for="(n, i) in [1,2,3,4,5,6,7]" :key="n" size="small"
                :type="sf.weekdays.includes(n) ? 'primary' : 'default'"
                @click="toggleWeekday(n)">{{ ['周一','周二','周三','周四','周五','周六','周日'][i] }}</el-button>
            </div>
            <div v-if="!legacyMultiWeek" class="ci-hint">
              周期为截止星期往前 7 天（如周日截止＝周一至周日）；周期开始后即可提前提交，超过截止时间提交将标记为迟交，补交长期有效。
            </div>
          </el-form-item>
          <el-form-item label="每期截止时间">
            <el-time-picker v-model="sf.due_time" format="HH:mm" value-format="HH:mm" placeholder="如 21:00" />
          </el-form-item>
          <el-form-item label="生效区间（不填结束=长期）">
            <el-date-picker v-model="sf.start_date" type="date" value-format="YYYY-MM-DD" placeholder="开始" />
            <span class="ci-dash">至</span>
            <el-date-picker v-model="sf.end_date" type="date" value-format="YYYY-MM-DD" placeholder="结束（可空）" />
          </el-form-item>
        </template>
        <el-form-item v-else label="汇报截止时间">
          <el-date-picker v-model="sf.once_at" type="datetime" format="YYYY-MM-DD HH:mm"
            value-format="YYYY-MM-DDTHH:mm" placeholder="选择截止日期与时间" />
        </el-form-item>

        <el-form-item label="规则">
          <div class="ci-opts">
            <el-switch v-model="sf.allow_late" active-text="允许补交（标记迟交）" />
            <el-switch v-model="sf.need_self_progress" active-text="提交时自评进度(%)" />
            <el-switch v-model="sf.need_self_rating" active-text="提交时自评完成效果(1-5)" />
            <div class="ci-auto">
              自动优秀：
              <el-select v-model="sf.auto_feature" size="small" style="width:150px">
                <el-option :value="0" label="仅手动评定" />
                <el-option :value="5" label="评 5 星自动入选" />
                <el-option :value="4" label="评 4 星及以上自动入选" />
              </el-select>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="schedDlg = false">取消</el-button>
        <el-button type="primary" :loading="schedSaving" @click="saveSched">保存</el-button>
      </template>
    </el-dialog>

    <!-- ============ 提交看板弹窗（成员 × 周期） ============ -->
    <el-dialog v-model="boardDlg" :title="board ? `提交看板 · ${board.schedule.title}` : '提交看板'" width="900px"
      top="8vh" append-to-body v-loading="boardLoading && !board">
      <div v-if="boardLoading && !board" class="board-loading-state">正在加载周报看板，请稍候…</div>
      <div v-else-if="boardError && !board" class="board-loading-state error">
        <span>看板加载失败：{{ boardError }}</span>
        <el-button size="small" type="primary" plain @click="loadBoard(boardRole)">重试</el-button>
      </div>
      <div v-if="board" class="board-wrap">
        <div class="board-filter">
          <div class="board-role-tags">
            <button v-for="f in boardRoleFilters" :key="f.value" type="button" class="board-role-chip"
              :class="{ active: String(boardRole || '') === f.value }" @click="selectBoardRole(f.value)">
              {{ f.label }} <span>{{ f.count }}</span>
            </button>
          </div>
          <el-button size="small" type="primary" plain :loading="boardExporting" @click="exportBoardRole">
            <Download :size="14" />导出当前角色 ZIP
          </el-button>
          <span class="bf-count">已交 {{ board.submitted_total }} 格 / 共 {{ board.members.length * board.periods.length }} 格</span>
        </div>
        <div class="board-scroll board-member-scroll">
          <div class="board-member-grid">
            <button v-for="m in board.members" :key="m.id" type="button" class="board-member-card"
              :class="{ me: Number(m.id) === Number(props.me.user_id) }" @click="openBoardMember(m)">
              <span class="bm-avatar">
                <img v-if="m.avatar" :src="m.avatar" alt="" />
                <template v-else>{{ boardName(m).charAt(0) || '?' }}</template>
              </span>
              <b class="bm-name">{{ boardName(m) }}</b>
              <span class="bm-role">
                <template v-if="m.is_owner"><Crown :size="11" />组长</template>
                <template v-else-if="m.role_names?.length">
                  {{ m.role_names[0] }}<em v-if="m.role_names.length > 1"> +{{ m.role_names.length - 1 }}</em>
                </template>
                <template v-else>无角色</template>
              </span>
              <span class="bm-current" :class="boardCurrentCell(m)?.state">
                本期 · {{ boardCellText[boardCurrentCell(m)?.state] || '?' }} {{ boardStateName[boardCurrentCell(m)?.state] || '' }}
                <i v-if="boardCurrentCell(m)?.featured" title="优秀汇报"><Award :size="12" /></i>
              </span>
              <span class="bm-dots" :title="`准时 ${boardCount(m,'on')} / 迟交 ${boardCount(m,'late')} / 缺 ${boardCount(m,'miss')}`">
                <i v-for="c in m.cells" :key="c.key" :class="c.state" :title="c.label"></i>
              </span>
              <span class="bm-count">已交 {{ boardSubmittedCount(m) }}/{{ board.periods.length }}</span>
            </button>
          </div>
          <div v-if="!board.members.length" class="b-empty">该角色下暂无成员</div>
        </div>
        <div class="board-legend">
          <el-tag size="small" type="success" effect="dark"><CircleCheck :size="11" />准时</el-tag>
          <el-tag size="small" type="warning" effect="dark"><Clock3 :size="11" />迟交</el-tag>
          <el-tag size="small" type="danger" effect="dark"><CircleX :size="11" />未交</el-tag>
          <el-tag size="small" type="info" effect="plain"><Clock3 :size="11" />待提交</el-tag>
        </div>
      </div>
    </el-dialog>

    <!-- 看板成员详情弹窗：成员卡片矩阵的展开视图 -->
    <el-dialog v-model="selectedBoardMemberId" title="成员汇报详情" width="760px" top="9vh" append-to-body
      :close-on-click-modal="false" @update:model-value="(v) => { if (!v) closeBoardMember(); }">
      <div v-if="selectedBoardMember" class="bm-detail">
        <div class="bmd-head">
          <span class="bm-avatar large">
            <img v-if="selectedBoardMember.avatar" :src="selectedBoardMember.avatar" alt="" />
            <template v-else>{{ boardName(selectedBoardMember).charAt(0) || '?' }}</template>
          </span>
          <div class="bmd-title">
            <div class="bmd-name-line">
              <b>{{ boardName(selectedBoardMember) }}</b>
              <el-tag v-if="selectedBoardMember.is_owner" size="small" type="warning"><Crown :size="11" />组长</el-tag>
              <el-tag v-if="Number(selectedBoardMember.id) === Number(props.me.user_id)" size="small" type="info" effect="plain">我</el-tag>
            </div>
            <div class="bmd-roles">
              <el-tag v-for="rn in selectedBoardMember.role_names || []" :key="rn" size="small" effect="plain">{{ rn }}</el-tag>
              <el-tag v-if="!selectedBoardMember.is_owner && !selectedBoardMember.role_names?.length" size="small" type="info" effect="plain">无角色</el-tag>
            </div>
          </div>
        </div>

        <div class="bmd-stats">
          <span class="ok">准时 {{ boardCount(selectedBoardMember, 'on') }}</span>
          <span class="late">迟交 {{ boardCount(selectedBoardMember, 'late') }}</span>
          <span class="miss">缺交 {{ boardCount(selectedBoardMember, 'miss') }}</span>
          <span class="wait">待交 {{ boardCount(selectedBoardMember, 'wait') }}</span>
        </div>

        <div class="bmd-periods">
          <div v-if="boardMemberLoading" class="bmd-loading">加载汇报内容中…</div>
          <div v-for="row in boardDetailRows" :key="row.key" class="bmd-period" :class="row.state">
            <div class="bmd-period-main">
              <b>{{ row.label }}</b>
              <span class="bmd-due">截止 {{ row.due_at }}</span>
              <el-tag size="small" :type="boardCellType[row.state]" effect="row.state === 'wait' ? 'plain' : 'dark'">
                {{ boardStateName[row.state] }}
              </el-tag>
              <el-tag v-if="row.featured" size="small" type="warning" effect="plain"><Award :size="11" />优秀</el-tag>
            </div>
            <div class="bmd-period-sub">
              <template v-if="row.log_id">
                <span>提交：{{ fmtDateTime(row.submitted_at) }}</span>
                <span v-if="row.self_progress !== null">进度 {{ row.self_progress }}%</span>
                <span v-if="row.self_rating !== null">自评 {{ row.self_rating }}★</span>
                <span v-if="row.score">组长评分 {{ row.score }}★</span>
              </template>
              <span v-else-if="row.state === 'miss'" class="bmd-miss">已逾期，可长期补交</span>
              <span v-else class="bmd-wait">周期内待提交，可提前提交</span>
            </div>
            <div v-if="row.log" class="bmd-report">
              <div class="bmd-report-head">
                <el-tag v-if="row.log.featured" size="small" type="danger" effect="dark"><Award :size="11" />优秀</el-tag>
                <el-tag v-if="row.log.feishu_url" size="small" effect="plain"><Feather :size="11" />已关联飞书</el-tag>
                <el-button v-if="Number(selectedBoardMember.id) === Number(props.me.user_id) || props.perms.task"
                  size="small" text type="primary" @click="openBoardLog(row)"><Pencil :size="13" />修改汇报</el-button>
              </div>
              <div v-if="row.log.content" class="log-rich" v-html="row.log.content" @click="(e) => onRichClick(e, row.log)"></div>
              <div v-if="row.log.schedule_id && !htmlToText(row.log.content) && row.log.attachments?.length" class="ci-att-report-note">
                本周周报以附件形式提交，点击下方文件查看或预览
              </div>
              <AttachmentList v-if="row.log.attachments?.length" :attachments="row.log.attachments"
                :team-id="teamId" :log-id="row.log.id" />
              <div v-if="row.log.schedule_id" class="ci-review">
                <template v-if="perms.task">
                  <el-rate :model-value="row.log.score || 0" :max="5" size="small" @change="(v) => reviewScore(row.log, v)" />
                  <el-button size="small" text @click="reviewComment(row.log)"><MessageCircle :size="13" />评语</el-button>
                  <el-button size="small" text :type="row.log.featured ? 'danger' : 'default'"
                    @click="reviewToggleFeatured(row.log)">{{ row.log.featured ? '取消优秀' : '选为优秀' }}</el-button>
                </template>
                <span v-if="row.log.score" class="ci-review-show">组长评分 <b>{{ '★'.repeat(row.log.score) }}</b></span>
                <span v-if="row.log.review" class="ci-review-show">“{{ row.log.review }}”</span>
              </div>
              <CommentThread :team-id="teamId" type="log" :target="row.log" :members="members" />
            </div>
            <div v-else-if="row.log_id && !boardMemberLoading" class="bmd-log-miss">汇报内容加载失败，请关闭后重试</div>
          </div>
        </div>
      </div>
    </el-dialog>

    <!-- 任务说明编辑弹窗（纯文本；可从飞书文档导入，HTML 转纯文本） -->
    <el-dialog v-model="descDlg" title="编辑任务说明" width="480px" top="18vh" append-to-body :close-on-click-modal="false">
      <div class="rp-feishu">
        <el-button size="small" plain @click="descImpDlg = true"><Import :size="14" />从飞书导入</el-button>
      </div>
      <el-input v-model="descText" type="textarea" :rows="4" placeholder="任务说明（纯文本，导入的飞书文档会自动转为文本）" />
      <template #footer>
        <el-button @click="descDlg = false">取消</el-button>
        <el-button type="primary" @click="saveDesc">保存</el-button>
      </template>
    </el-dialog>
    <!-- 从飞书导入文档选择器（弹窗与横幅共用；必须挂弹窗外面——弹窗 destroy-on-close 会销毁内部组件，横幅导入将无反应） -->
    <DocPicker v-model="impDlg" biz-type="progress_log" :biz-id="lastLog?.id ?? null"
      :extra="{ team_id: props.teamId }" @imported="onImported" />
    <DocPicker v-model="reportImpDlg" raw @picked="onReportFeishuPicked" />
    <DocPicker v-model="descImpDlg" raw @picked="onDescPicked" />

    <!-- 任务列表 -->
    <div class="tp-tasks">
      <div class="tp-tools">
        <h4><Pin :size="16" />任务看板（{{ tasks.length }}）</h4>
        <el-button v-if="perms.task" size="small" type="primary" plain @click="showNew = !showNew">
          <span>＋ {{ showNew ? '收起' : '新建任务' }}</span>
        </el-button>
      </div>

      <div v-if="showNew" class="task-new">
        <el-input v-model="newTask.title" placeholder="任务标题（如：机械结构装配）" style="flex:2" />
        <el-select v-model="newTask.assignee_id" placeholder="负责人" clearable style="flex:1">
          <el-option v-for="m in members.filter(x => !x.is_owner || x.is_me)" :key="m.id" :value="m.id"
            :label="`${memberName(m)}${m.is_owner ? '（组长）' : ''}`" />
        </el-select>
        <el-date-picker v-model="newTask.deadline" type="date" placeholder="截止日期" value-format="YYYY-MM-DD" style="flex:1" />
        <el-button type="primary" @click="createTask">创建</el-button>
        <el-input v-model="newTask.desc" placeholder="任务说明（选填）" style="flex:2" />
      </div>

      <div v-if="!tasks.length" class="tp-empty">暂无任务 — 有「任务管理」权限的成员可创建</div>
      <div v-for="t in tasks" :key="t.id" class="task-card" :class="t.status">
        <div class="tc-top">
          <b>{{ t.title }}</b>
          <el-tag size="small" :type="STATUS[t.status].tag">{{ STATUS[t.status].label }}</el-tag>
        </div>
        <div v-if="t.desc" class="tc-desc">
          {{ t.desc }}
          <el-button v-if="canEditTask(t)" size="small" text type="primary" class="desc-edit" title="编辑任务说明" @click="openDesc(t)"><Pencil :size="13" /></el-button>
        </div>
        <div v-else-if="canEditTask(t)" class="tc-desc"><el-button size="small" text type="primary" @click="openDesc(t)"><Pencil :size="13" />添加说明</el-button></div>
        <div class="tc-meta">
          <span v-if="t.assignee_name"><UserRound :size="13" />{{ memberName(t, 'assignee_name') }}</span>
          <span v-if="t.deadline"><Clock3 :size="13" />{{ t.deadline }}</span>
          <span class="tc-date">创建 {{ fmtDateOnly(t.create_time) }}</span>
        </div>
        <div class="tc-progress">
          <el-progress :percentage="t.progress || 0" :stroke-width="8" :status="t.status === 'done' ? 'success' : undefined" style="flex:1" />
          <template v-if="canEditTask(t)">
            <el-select v-model="t.status" size="small" style="width: 100px" @change="(v) => updateTask(t, { status: v })">
              <el-option v-for="(s, k) in STATUS" :key="k" :value="k" :label="s.label" />
            </el-select>
            <el-input-number v-model="t.progress" :min="0" :max="100" size="small" style="width: 110px"
              @change="(v) => updateTask(t, { progress: v })" />
            <el-button v-if="perms.task" size="small" text type="danger" @click="removeTask(t)">删除</el-button>
          </template>
        </div>
      </div>
    </div>

    <!-- ============ 周期打卡 / 定时汇报 ============ -->
    <div class="ci-sec">
      <div class="tp-tools">
        <h4>
          <CalendarDays :size="16" />打卡任务（{{ visibleSchedules.length }}<template v-if="scheduleTotal > visibleSchedules.length"> / {{ scheduleTotal }}</template>）
          <span v-if="checkinRefreshing || scheduleLoadingMore" class="ci-sync">后台同步中</span>
        </h4>
        <el-button v-if="perms.task" size="small" type="primary" plain @click="openSchedCreate"><span>＋ 新建打卡任务</span></el-button>
      </div>
      <div v-if="checkinStatus === 'loading' && !schedules.length" class="tp-empty">打卡任务加载中…</div>
      <div v-else-if="checkinStatus === 'error' && !schedules.length" class="tp-empty checkin-retry">
        <span>打卡数据加载失败（网络波动或服务暂不可用），历史打卡不会丢失</span>
        <el-button link type="primary" size="small" @click="retryCheckin"><RefreshCw :size="13" />点击重试</el-button>
      </div>
      <div v-else-if="!schedules.length" class="tp-empty">还没有打卡任务 — 有「任务管理」权限的成员可建每日/每周打卡或定时汇报</div>
      <div v-for="s in visibleSchedules" :key="s.id" class="ci-card">
        <div class="ci-head">
          <b>{{ s.title }}</b>
          <el-tag size="small" :type="s.kind === 'once' ? 'danger' : 'primary'" effect="plain">
            {{ s.kind === 'once' ? '定时' : (s.freq === 'daily' ? '每日' : '每周') }}
          </el-tag>
          <el-tag v-if="!s.allow_late" size="small" type="info" effect="plain">不可补交</el-tag>
          <el-tag v-if="s.need_self_progress || s.need_self_rating" size="small" type="success" effect="plain">
            需自评{{ s.need_self_progress ? '进度' : '' }}{{ s.need_self_progress && s.need_self_rating ? '+' : '' }}{{ s.need_self_rating ? '效果' : '' }}
          </el-tag>
          <span class="ci-freq">{{ schedFreqText(s) }}</span>
          <span class="spacer" style="margin-left:auto"></span>
          <el-button size="small" text @click="openBoard(s)"><BarChart3 :size="13" />看板</el-button>
          <el-button v-if="perms.task" size="small" text type="primary" @click="openSchedEdit(s)">设置</el-button>
          <el-button v-if="perms.task" size="small" text type="danger" @click="removeSched(s)">删除</el-button>
        </div>
      </div>
      <div v-if="hasMoreSchedules" ref="scheduleMore" class="ci-more" @click="revealMoreSchedules">
        <span v-if="scheduleLoadingMore">正在加载更多打卡任务…</span>
        <span v-else-if="visibleScheduleCount < schedules.length">已显示 {{ visibleSchedules.length }} / {{ schedules.length }}，继续显示</span>
        <span v-else>继续加载剩余打卡任务</span>
      </div>
    </div>

    <!-- ============ 优秀汇报墙（当期常显 / 往期折叠） ============ -->
    <div class="ci-sec" v-if="featured.length">
      <div class="tp-tools">
        <h4>
          <template v-if="featuredGroups.head && !featuredGroups.head.isFallback">
            <Award :size="16" />当期优秀汇报<template v-if="featuredGroups.currentKey !== 'unknown'"> · {{ weekRangeLabel(featuredGroups.currentKey) }}</template>（{{ featuredGroups.head.items.length }}）
          </template>
          <template v-else-if="featuredGroups.head"><Award :size="16" />最新优秀汇报 · {{ featuredGroups.head.label }}（{{ featuredGroups.head.items.length }}）</template>
        </h4>
      </div>
      <!-- 本期暂无优秀：回退常显最新一期往期，并明确标注来源期，避免误认为本期 -->
      <div v-if="featuredGroups.head?.isFallback" class="ft-fallback-tip">本期暂无优秀汇报，先展示最近一期（{{ featuredGroups.head.label }}）</div>
      <div class="ft-grid" v-if="featuredGroups.head">
        <div v-for="f in featuredGroups.head.items" :key="f.id" class="ft-card">
          <div class="ft-head">
            <span class="lb-avatar" v-if="f.avatar"><img :src="f.avatar" alt="" /></span>
            <span class="lb-avatar no-img" v-else>{{ (memberName(f) || '?').slice(0, 1) }}</span>
            <b class="u-link" @click="toProfile(f)">{{ memberName(f) }}</b>
            <el-tag size="small" type="warning" effect="dark"><Star :size="11" />{{ f.score || '—' }}</el-tag>
            <el-tag size="small" effect="plain" v-if="f.schedule_title">{{ f.schedule_title }}</el-tag>
            <span class="ft-date">{{ fmtShort(f.create_time) }}</span>
          </div>
          <div class="ft-body log-rich" :class="{ clamp: !expandedFt.has(f.id) }" v-html="f.content"
            @click="(e) => onRichClick(e, f)"></div>
          <AttachmentList v-if="f.attachments?.length" :attachments="f.attachments"
            :team-id="teamId" :log-id="f.id" />
          <div v-if="f.review" class="ft-review">组长评语：{{ f.review }}</div>
          <el-button v-if="(f.content || '').replace(/<[^>]*>/g, '').length > 120" link size="small"
            @click="toggleFt(f.id)">{{ expandedFt.has(f.id) ? '收起' : '展开全文' }}</el-button>
        </div>
      </div>
      <div v-else class="tp-empty">暂无优秀汇报</div>
      <template v-if="featuredGroups.pastPeriods.length">
        <div class="ft-collapse-head" @click="pastFtOpen = !pastFtOpen">
          <span class="ft-arrow" :class="{ open: pastFtOpen }">▾</span>
          <b><History :size="15" />往期优秀汇报（{{ featuredGroups.pastPeriods.length }} 期 · {{ featuredPastCount }} 份）</b>
          <span class="ft-collapse-hint">{{ pastFtOpen ? '收起' : '展开' }}</span>
        </div>
        <div class="ft-past" v-if="pastFtOpen">
          <div v-for="p in featuredGroups.pastPeriods" :key="p.key" class="ft-past-period">
            <div class="ft-period"><CalendarDays :size="14" />{{ p.label }}<span class="ft-period-count">（{{ p.items.length }} 份）</span></div>
            <div class="ft-grid">
              <div v-for="f in p.items" :key="f.id" class="ft-card">
          <div class="ft-head">
            <span class="lb-avatar" v-if="f.avatar"><img :src="f.avatar" alt="" /></span>
            <span class="lb-avatar no-img" v-else>{{ (memberName(f) || '?').slice(0, 1) }}</span>
            <b class="u-link" @click="toProfile(f)">{{ memberName(f) }}</b>
            <el-tag size="small" type="warning" effect="dark"><Star :size="11" />{{ f.score || '—' }}</el-tag>
            <el-tag size="small" effect="plain" v-if="f.schedule_title">{{ f.schedule_title }}</el-tag>
            <span class="ft-date">{{ fmtShort(f.create_time) }}</span>
          </div>
          <div class="ft-body log-rich" :class="{ clamp: !expandedFt.has(f.id) }" v-html="f.content"
            @click="(e) => onRichClick(e, f)"></div>
          <AttachmentList v-if="f.attachments?.length" :attachments="f.attachments"
            :team-id="teamId" :log-id="f.id" />
          <div v-if="f.review" class="ft-review">组长评语：{{ f.review }}</div>
          <el-button v-if="(f.content || '').replace(/<[^>]*>/g, '').length > 120" link size="small"
            @click="toggleFt(f.id)">{{ expandedFt.has(f.id) ? '收起' : '展开全文' }}</el-button>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- 进度汇报时间线 -->
    <div class="tp-logs">
      <h4><MessageSquareText :size="16" />成员进度汇报</h4>
      <!-- 直跳横幅：主按钮「编写汇报」进飞书后，本站唯一的同步/导入入口（弹窗需点「✏️ 修改」才有） -->
      <div v-if="lastLog" class="rp-banner">
        <span><Feather :size="13" />最近从飞书编写：</span>
        <a :href="lastLog.url" target="_blank" rel="noopener"><FileText :size="13" />在飞书打开</a>
        <el-button size="small" :loading="feishuBusy" @click="feishuSyncLog"><RefreshCw :size="13" />从飞书同步</el-button>
        <el-button size="small" @click="impDlg = true"><Import :size="13" />从飞书导入</el-button>
        <el-button size="small" text class="banner-close" aria-label="关闭横幅" @click="lastLog = null"><CircleX :size="14" /></el-button>
      </div>
      <template v-if="logs.length">
        <div v-for="g in logGroups" :key="g.key" class="week-group" :class="{ open: weekOpen(g) }">
          <div class="week-head" :class="{ static: !g.collapsible }" @click="g.collapsible && toggleWeek(g.key)">
            <span v-if="g.collapsible" class="week-arrow">▾</span>
            <span class="week-title"><Pencil v-if="g.free" :size="13" /><CalendarDays v-else :size="13" />{{ g.free ? '自由汇报' : g.label }}</span>
            <span class="week-meta">
              <span class="week-count">{{ g.count }} 份汇报</span>
              <el-tag v-if="g.late" size="small" type="warning" effect="plain">迟交 {{ g.late }}</el-tag>
              <el-tag v-if="g.featured" size="small" type="danger" effect="dark">优秀 {{ g.featured }}</el-tag>
            </span>
            <span v-if="g.avatars.length" class="week-avatars">
              <img v-for="(a, i) in g.avatars" :key="i" :src="a" alt="" />
            </span>
          </div>
          <el-timeline v-if="weekOpen(g)" class="week-body">
            <el-timeline-item v-for="l in g.logs" :key="l.id" :timestamp="fmtShort(l.create_time)">
              <!-- 作者行：汇报者 + 修改/撤回（本人或组长） -->
              <div class="log-head">
                <span class="log-avatar u-link" v-if="l.avatar" @click="toProfile(l)"><img :src="l.avatar" alt="" /></span>
                <span class="log-author u-link" @click="toProfile(l)">{{ memberName(l) || '未知成员' }}</span>
                <el-tag v-for="rn in roleNamesOf(l.user_id)" :key="rn" size="small" effect="plain">{{ rn }}</el-tag>
                <el-tag v-if="Number(l.user_id) === Number(me.user_id)" size="small" type="info">我</el-tag>
                <span class="log-actions">
                  <el-button v-if="canEditLog(l)" size="small" text type="primary" @click="editLog(l)"><Pencil :size="13" />修改</el-button>
                  <el-button v-if="canEditLog(l)" size="small" text type="danger" @click="removeLog(l)"><History :size="13" />撤回</el-button>
                </span>
              </div>
              <!-- 嵌入式查看：该汇报已关联飞书文档 → 徽标 + 在飞书打开 -->
              <div v-if="l.feishu_url" class="rp-feishu-link">
                <Feather :size="13" />已关联飞书文档
                <a :href="l.feishu_url" target="_blank" rel="noopener">在飞书打开</a>
              </div>
              <!-- 周期打卡条目：任务标签 + 状态 + 优秀徽标 -->
              <div v-if="l.schedule_id" class="ci-log-tags">
                <el-tag size="small" type="primary" effect="plain"><CalendarDays :size="11" />{{ l.schedule_title || '打卡' }} · {{ l.period_key }}</el-tag>
                <el-tag v-if="l.is_late" size="small" type="warning" effect="plain">迟交</el-tag>
                <el-tag v-if="l.featured" size="small" type="danger" effect="dark"><Award :size="11" />优秀</el-tag>
              </div>
              <div v-if="l.schedule_id && (l.self_progress != null || l.self_rating != null)" class="ci-self">
                <span v-if="l.self_progress != null">自评进度 <b>{{ l.self_progress }}%</b></span>
                <el-progress v-if="l.self_progress != null" :percentage="l.self_progress" :stroke-width="6"
                  :show-text="false" style="width:120px" />
                <span v-if="l.self_rating != null">自评效果 <b>{{ '★'.repeat(l.self_rating) }}</b></span>
              </div>
              <div v-if="l.content" class="log-rich" :class="{ 'log-clamp': logLong(l) && !expandedLogs.has(l.id) }" v-html="l.content" @click="(e) => onRichClick(e, l)"></div>
              <el-button v-if="logLong(l)" link size="small" class="log-toggle" @click="toggleLog(l.id)">{{ expandedLogs.has(l.id) ? '收起' : '展开全文' }}</el-button>
              <div v-if="l.schedule_id && !htmlToText(l.content) && l.attachments?.length" class="ci-att-report-note">
                本周周报以附件形式提交，点击下方文件查看或预览
              </div>
              <AttachmentList v-if="l.attachments?.length" :attachments="l.attachments"
                :team-id="teamId" :log-id="l.id" />
              <!-- 组长评价区：评分 / 评语 / 优秀（task 权限者可操作） -->
              <div v-if="l.schedule_id" class="ci-review">
                <template v-if="perms.task">
                  <el-rate :model-value="l.score || 0" :max="5" size="small" @change="(v) => reviewScore(l, v)" />
                  <el-button size="small" text @click="reviewComment(l)"><MessageCircle :size="13" />评语</el-button>
                  <el-button size="small" text :type="l.featured ? 'danger' : 'default'"
                    @click="reviewToggleFeatured(l)">{{ l.featured ? '取消优秀' : '选为优秀' }}</el-button>
                </template>
                <span v-if="l.score" class="ci-review-show">组长评分 <b>{{ '★'.repeat(l.score) }}</b></span>
                <span v-if="l.review" class="ci-review-show">“{{ l.review }}”</span>
              </div>
              <CommentThread :team-id="teamId" type="log" :target="l" :members="members" />
            </el-timeline-item>
          </el-timeline>
        </div>
      </template>
      <div v-else class="tp-empty">还没有汇报 — 点上方「写汇报」记录进展</div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.tp-head { margin-bottom: 16px;
  .tp-overall { display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    .tp-label { font-size: 13px; color: var(--text-2); white-space: nowrap; }
  }
}
.tp :deep(.el-button) { gap: 4px; }
.tp :deep(.el-tag) { gap: 3px; }
.tp-tools h4, .tp-tasks .tp-tools h4, .ci-sec .tp-tools h4, .tp-logs h4 {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
}
.rp-feishu { display: flex; gap: 6px; margin-bottom: 6px; flex-wrap: wrap; }
// 嵌入式查看：飞书文档徽标（时间线条目顶部）
.rp-feishu-link {
  display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
  font-size: 12.5px; color: var(--text-2); background: var(--primary-tint); border: 1px solid color-mix(in srgb, var(--primary) 30%, white);
  border-radius: 8px; padding: 6px 12px; margin: 4px 0 8px;
  a { display: inline-flex; align-items: center; gap: 3px; color: var(--primary); font-weight: 600; text-decoration: none; &:hover { text-decoration: underline; } }
}
// 编写留窗状态条：飞书打开后提示回站同步
.rp-feishu-open {
  display: flex; align-items: center; gap: 5px;
  font-size: 12.5px; color: var(--success-fg); background: var(--success-tint); border: 1px solid var(--success-border);
  border-radius: 8px; padding: 6px 12px; margin-bottom: 6px;
}
// 直跳横幅：时间线顶部（最近一次飞书编写的同步/导入入口）
.rp-banner {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  font-size: 12.5px; color: var(--primary-dark); background: var(--primary-tint); border: 1px solid color-mix(in srgb, var(--primary) 30%, white);
  border-radius: 8px; padding: 6px 12px; margin-bottom: 10px;
  span, a { display: inline-flex; align-items: center; gap: 3px; }
  a { color: var(--primary); font-weight: 600; text-decoration: none; &:hover { text-decoration: underline; } }
  .banner-close { margin-left: auto; }
}
.rp-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 10px;
  .att-chips { display: flex; gap: 4px; flex-wrap: wrap; }
  // 附件名不换行：过长省略号 + title 悬浮全名（断行会竖排挤压排版）
  .att-tag {
    max-width: 240px; vertical-align: middle;
    :deep(.el-tag__content) {
      display: inline-block; max-width: 200px; overflow: hidden;
      text-overflow: ellipsis; white-space: nowrap; vertical-align: middle;
    }
  }
  .rp-tip { margin-left: auto; color: #94a3b8; font-size: 12px; }
}
.log-rich { line-height: 1.8; font-size: 13.5px;
  :deep(img) { max-width: 100%; max-height: 320px; border-radius: 8px; cursor: zoom-in; }
  :deep(video) { max-width: 100%; max-height: 320px; border-radius: 8px; }
  :deep(a) { color: var(--primary); }
}
.tp-tasks {
  .tp-tools { display: flex; justify-content: space-between; align-items: center; h4 { margin: 0 0 10px; } }
  .task-new { display: flex; gap: 8px; flex-wrap: wrap; background: var(--surface-3); border: 1px dashed var(--border); border-radius: 10px; padding: 10px; margin-bottom: 10px; }
  .tp-empty { color: #94a3b8; font-size: 13px; padding: 14px 0; }
  .task-card {
    border: 1px solid var(--border); border-left: 3px solid #94a3b8; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px;
    &.done { border-left-color: #16a34a; background: var(--success-tint); }
    &.doing { border-left-color: #f59e0b; }
    .tc-top { display: flex; justify-content: space-between; align-items: center; b { font-size: 14px; } }
    .tc-desc { color: var(--text-2); font-size: 13px; margin: 4px 0;
      .desc-edit { margin-left: 2px; padding: 0 4px; }
    }
    .tc-meta { display: flex; gap: 12px; color: var(--text-2); font-size: 12px; margin-bottom: 6px; flex-wrap: wrap;
      span { display: inline-flex; align-items: center; gap: 4px; }
      .tc-date { margin-left: auto; }
    }
    .tc-progress { display: flex; align-items: center; gap: 8px; }
  }
  // 移动端：进度条独占一行，状态/进度/删除控件换到下一行（窄屏单行放不下）
  @media (max-width: 768px) {
    .tc-progress { flex-wrap: wrap; }
    .tc-progress .el-progress { flex: 1 1 100% !important; } /* 压过内联 style="flex:1" */
  }
}
// ==================== 汇报按周折叠 ====================
.week-group {
  border: 1px solid var(--border); border-radius: 12px; margin-bottom: 10px;
  background: var(--card-bg, #fff); overflow: hidden;
  &.open { box-shadow: 0 1px 4px rgba(15, 23, 42, .05); }
}
.week-head {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 10px 14px; cursor: pointer; user-select: none;
  background: color-mix(in srgb, var(--primary) 6%, white);
  &.static { cursor: default; }
  .week-arrow { display: inline-flex; font-size: 12px; color: var(--text-2); transition: transform .2s ease; }
  .week-title { display: inline-flex; align-items: center; gap: 4px; font-size: 13.5px; font-weight: 700; }
  .week-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    .week-count { font-size: 12px; color: var(--text-2); } }
  .week-avatars { margin-left: auto; display: flex;
    img { width: 24px; height: 24px; border-radius: 50%; border: 2px solid #fff; object-fit: cover;
      margin-left: -8px; &:first-child { margin-left: 0; } } }
}
.week-group:not(.open) .week-head .week-arrow { transform: rotate(-90deg); }
.week-body { padding: 12px 14px 4px; margin: 0; }
.tp-logs { margin-top: 18px; h4 { margin: 0 0 10px; } .tp-empty { color: #94a3b8; font-size: 13px; padding: 14px 0; } }
.log-head {
  display: flex; align-items: center; gap: 8px; margin-bottom: 8px;
  .log-avatar {
    width: 26px; height: 26px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--primary)1a; border: 1px solid var(--primary)33;
    img { width: 100%; height: 100%; object-fit: cover; }
  }
  .log-author { font-size: 13.5px; font-weight: 600; }
  .u-link { cursor: pointer; &:hover { color: var(--primary); } }
  .log-actions { margin-left: auto; display: flex; gap: 2px; }
}
.log-rich {
  :deep(video) { max-width: 100%; max-height: 320px; border-radius: 8px; }
  :deep(iframe) { width: 100%; max-width: 640px; height: 360px; border-radius: 8px; border: none; }
  &.log-clamp { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
}
.log-toggle { margin-top: 2px; padding: 0; height: auto; }
.ci-att-report-note {
  margin-top: 6px; padding: 7px 10px; border-radius: 8px;
  color: var(--text-2); background: var(--surface-2); font-size: 12.5px;
}
.board-loading-state {
  min-height: 220px; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 10px; color: var(--text-2); font-size: 13px;
  &.error { color: #b45309; }
}

// ==================== 周期打卡 ====================
.ci-due { margin: 12px 0 4px; display: flex; flex-direction: column; gap: 8px; }
.due-card {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px;
  background: color-mix(in srgb, var(--primary) 6%, white);
  &.submitted { background: var(--success-tint, #f0fdf4); border-color: var(--success-border, #bbf7d0); }
  &.late_window { background: #fffbeb; border-color: #fcd34d; }
  &.missed { background: #f8fafc; opacity: .85; }
  .due-main { display: flex; align-items: center; gap: 10px; }
  .due-icon {
    display: inline-flex; width: 34px; height: 34px; flex: 0 0 34px;
    align-items: center; justify-content: center; border-radius: 9px;
    color: var(--text-2); background: var(--card-bg); border: 1px solid var(--border);
  }
  .due-text { display: flex; flex-direction: column; b { font-size: 14px; } }
  .due-sub { font-size: 12px; color: var(--text-2); }
  .due-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
}
.ci-sec { margin-top: 20px;
  .tp-tools { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; h4 { margin: 0; } }
}
.ci-sync {
  margin-left: 6px; color: var(--text-2); font-size: 11.5px; font-weight: 400;
}
.ci-more, .ci-more-link {
  display: block; width: 100%; padding: 10px 0; text-align: center;
  color: var(--text-2); font-size: 12.5px;
}
.ci-more {
  border: 1px dashed var(--border); border-radius: 8px; cursor: pointer;
  background: color-mix(in srgb, var(--primary) 4%, transparent);
  &:hover { color: var(--primary); border-color: var(--primary); }
}
.tp-empty { color: #94a3b8; font-size: 13px; padding: 12px 0; }
.tp-empty.checkin-retry {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  color: #b45309;
  .el-button { margin-left: 2px; }
}
.ci-card { border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; margin-bottom: 8px; }
.ci-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  b { font-size: 13.5px; } .ci-freq { font-size: 12px; color: var(--text-2); }
  .el-button { margin-left: 2px; }
}
.ci-form {
  .wd-row { display: flex; gap: 6px; flex-wrap: wrap; }
  .ci-hint { margin-top: 6px; font-size: 12px; line-height: 1.6; color: var(--text-2); }
  .ci-dash { margin: 0 8px; color: var(--text-2); }
  .ci-opts { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
  .ci-auto { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-2); }
}
.ur-targets { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.ur-meta {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  font-size: 12.5px; color: var(--text-2); margin-bottom: 8px;
  .ur-period { color: var(--text-2); }
}
.ur-status {
  border-radius: 8px; padding: 7px 10px; margin-bottom: 8px;
  font-size: 12.5px; line-height: 1.5;
  &.is-waiting { color: #1d4ed8; background: #eff6ff; }
  &.is-late { color: #b45309; background: #fffbeb; }
  &.is-done { color: #15803d; background: #f0fdf4; }
  &.is-free { color: var(--text-2); background: var(--surface-2, #f8fafc); }
}
.ci-dlg-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 12.5px; color: var(--text-2);
  .ci-period-range { color: var(--text-2); }
}
.ci-self-form { margin-top: 12px; border-top: 1px dashed var(--border); padding-top: 10px;
  .ci-self-item { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; flex-wrap: wrap; }
}

// 时间线内的打卡标签 / 自评 / 评分区
.ci-log-tags { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0 6px; }
.ci-self { display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: var(--text-2); margin-bottom: 6px; flex-wrap: wrap;
  b { color: var(--primary); }
}
.ci-review { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 8px;
  padding-top: 6px; border-top: 1px dashed var(--border);
  .ci-review-show { font-size: 12.5px; color: var(--text-2); b { color: #f59e0b; letter-spacing: 1px; } }
}

// 头像小圆圈（排行榜移至成员页后，优秀墙仍复用）
.lb-avatar { width: 28px; height: 28px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center; font-size: 12px;
  background: color-mix(in srgb, var(--primary) 12%, white); color: var(--primary);
  img { width: 100%; height: 100%; object-fit: cover; }
  &.no-img { font-weight: 600; }
}

// 优秀墙往期折叠头
.ft-collapse-head {
  display: flex; align-items: center; gap: 8px; margin-top: 14px;
  padding: 10px 14px; border: 1px solid var(--border); border-radius: 10px;
  background: color-mix(in srgb, var(--primary) 6%, white);
  cursor: pointer; user-select: none;
  b { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; }
  .ft-arrow { display: inline-flex; font-size: 12px; color: var(--text-2); transition: transform .2s ease; transform: rotate(-90deg); }
  .ft-arrow.open { transform: none; }
  .ft-collapse-hint { margin-left: auto; font-size: 12px; color: var(--text-2); }
}
.ft-past { margin-top: 12px; }
.ft-past-period { margin-bottom: 14px; }
.ft-past-period:last-child { margin-bottom: 0; }
// 往期分期小标题（第几期/周范围）
.ft-period {
  display: flex; align-items: center; gap: 6px;
  font-size: 13px; font-weight: 700; color: var(--text-2);
  margin: 12px 0 8px; padding-left: 9px; border-left: 3px solid var(--primary);
}
.ft-period-count { font-weight: 400; color: #94a3b8; font-size: 12px; }
// 本期空缺回退提示
.ft-fallback-tip {
  font-size: 12.5px; color: #b45309; background: #fef3c7;
  border: 1px solid #fde68a; border-radius: 8px; padding: 7px 12px; margin-bottom: 10px;
}
html.ghost-mode .ft-fallback-tip { background: #422006; color: #fcd34d; border-color: #78350f; }
// 优秀墙
.ft-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.ft-card { border: 1px solid var(--border); border-radius: 12px; padding: 12px; background: var(--card-bg);
  box-shadow: 0 1px 3px rgba(0,0,0,.05); display: flex; flex-direction: column; gap: 8px;
  .ft-head { display: flex; align-items: center; gap: 8px; font-size: 13px; flex-wrap: wrap; }
  .ft-date { margin-left: auto; font-size: 11.5px; color: #94a3b8; }
  .ft-body { font-size: 13px; line-height: 1.7; overflow: hidden;
    &.clamp { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; }
  }
  .ft-review { font-size: 12.5px; color: var(--text-2); background: var(--surface-3, #f8fafc);
    border-radius: 8px; padding: 6px 10px; }
}

// 看板：角色筛选小方块 + 成员方块网格（成员多时在弹窗内滚动，避免显示不全）
.board-wrap { min-width: 0; }
.board-filter { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 10px; flex-wrap: wrap;
  .bf-count { margin-left: auto; font-size: 12.5px; color: var(--text-2); padding-top: 6px; white-space: nowrap; }
}
.board-role-tags { display: flex; gap: 7px; flex-wrap: wrap; flex: 1; }
.board-role-chip {
  border: 1px solid var(--border); background: var(--card-bg); color: var(--text-2);
  border-radius: 999px; padding: 5px 11px; font-size: 12.5px; cursor: pointer; transition: all .15s;
  span { color: #94a3b8; margin-left: 3px; }
  &:hover { border-color: color-mix(in srgb, var(--primary) 45%, white); color: var(--primary); }
  &.active { background: var(--primary); border-color: var(--primary); color: #fff; span { color: rgba(255,255,255,.82); } }
}
.board-member-scroll {
  padding: 10px;
}
.board-member-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(142px, 1fr)); gap: 10px;
}
.board-member-card {
  position: relative; text-align: left; border: 1px solid var(--border); background: var(--card-bg);
  border-radius: 14px; padding: 12px; min-height: 138px; cursor: pointer; transition: all .15s;
  display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
  &:hover { transform: translateY(-1px); border-color: color-mix(in srgb, var(--primary) 45%, white); box-shadow: 0 4px 14px color-mix(in srgb, var(--primary) 10%, transparent); }
  &.me { background: var(--primary-tint); border-color: color-mix(in srgb, var(--primary) 30%, white); }
}
.bm-avatar {
  width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; display: inline-flex;
  align-items: center; justify-content: center; overflow: hidden; font-size: 15px; font-weight: 600;
  background: var(--primary); color: #fff;
  &.large { width: 48px; height: 48px; font-size: 19px; }
  img { width: 100%; height: 100%; object-fit: cover; }
}
.bm-name {
  max-width: 100%; font-size: 13.5px; line-height: 1.25; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
}
.bm-role { display: inline-flex; align-items: center; gap: 3px; color: var(--text-2); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
  em { font-style: normal; color: #94a3b8; }
}
.bm-current {
  display: inline-flex; align-items: center; gap: 3px; max-width: 100%;
  font-size: 11.5px; border-radius: 999px; padding: 3px 7px; white-space: nowrap;
  &.on { color: #15803d; background: #dcfce7; }
  &.late { color: #b45309; background: #fef3c7; }
  &.miss { color: #b91c1c; background: #fee2e2; }
  &.wait { color: var(--text-2); background: rgba(148,163,184,.14); }
  i { font-style: normal; }
}
.bm-dots { display: flex; gap: 4px; margin-top: auto;
  i { width: 9px; height: 9px; border-radius: 50%; background: #cbd5e1; }
  i.on { background: #22c55e; }
  i.late { background: #f59e0b; }
  i.miss { background: #ef4444; }
}
.bm-count { font-size: 11.5px; color: #94a3b8; }
.b-empty { text-align: center; color: #94a3b8; padding: 24px 0; }
.board-legend { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }

// 看板成员详情
.bm-detail { display: flex; flex-direction: column; gap: 14px; }
.bmd-head { display: flex; align-items: center; gap: 12px; }
.bmd-title { flex: 1; min-width: 0; }
.bmd-name-line { display: flex; align-items: center; gap: 7px; flex-wrap: wrap;
  b { font-size: 16px; }
}
.bmd-roles { display: flex; align-items: center; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
.bmd-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;
  span { border-radius: 10px; padding: 8px 10px; font-size: 12.5px; text-align: center; background: var(--surface-3, #f8fafc); }
  .ok { color: #15803d; background: #dcfce7; }
  .late { color: #b45309; background: #fef3c7; }
  .miss { color: #b91c1c; background: #fee2e2; }
  .wait { color: var(--text-2); background: rgba(148,163,184,.14); }
}
.bmd-periods { display: flex; flex-direction: column; gap: 8px; max-height: 48vh; overflow: auto; padding-right: 2px; }
.bmd-period { border: 1px solid var(--border); border-left-width: 4px; border-radius: 10px; padding: 9px 11px;
  display: flex; flex-direction: column; gap: 6px;
  &.on { border-left-color: #22c55e; }
  &.late { border-left-color: #f59e0b; }
  &.miss { border-left-color: #ef4444; }
  &.wait { border-left-color: #cbd5e1; }
}
.bmd-period-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  b { font-size: 13px; }
}
.bmd-due { color: var(--text-2); font-size: 12px; }
.bmd-period-sub { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--text-2); font-size: 12px;
  .el-button { margin-left: auto; }
}
.bmd-miss { color: #b91c1c; }
.bmd-wait { color: var(--text-2); }
.bmd-loading { color: var(--text-2); font-size: 12.5px; padding: 14px 0; text-align: center; }
.bmd-report {
  margin-top: 6px; border-top: 1px dashed var(--border); padding-top: 8px;
  .bmd-report-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 4px;
    .el-button { margin-left: auto; }
  }
  .att-list { margin-top: 6px; }
}
.bmd-log-miss { color: #b91c1c; font-size: 12px; }

@media (max-width: 768px) {
  .ci-head { .ci-freq { width: 100%; } }
  .ft-grid { grid-template-columns: 1fr; }
}
</style>
