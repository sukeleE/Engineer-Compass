<script setup>
// AI 学习日程：告诉 AI 想学的技能/知识点 → 生成分阶段学习计划 + 推荐各平台学习资料
// 支持 AI 生成 / 自编计划 / 已有计划内容编辑（任务/阶段名/达标/增删阶段）
import { ref, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Bot, BrainCircuit, CalendarDays, ChevronDown, CircleCheck, Clock3, Code2, Compass,
  Download, ExternalLink, FilePlus2, FileText, FileUp, GitBranch, Library, Link2,
  MessageSquareText, MonitorPlay, Music2, Pencil, Sparkles, Target, Trash2, X,
} from '@lucide/vue';
import { api } from '../api.js';
import { fmtDate } from '../utils/noteStatus.js';
import auth from '../auth.js';
import { downloadPlanMd, exportPlanToFeishu } from '../utils/planExport.js';
import ManualPlanDialog from './ManualPlanDialog.vue';
import ImportPlanDialog from './ImportPlanDialog.vue';
import PlanChat from './PlanChat.vue';
import { fmtDateOnly } from '../utils/time.js';
import TaskPanel from './task/TaskPanel.vue';

const form = ref({ topic: '', level: '零基础', goal: '', hours: 10 });
const generating = ref(false);
const list = ref([]);
const detail = ref(null);
const saving = ref(false);
const loadingDetail = ref(false);
const manualDlg = ref(false);
const importDlg = ref(false);
const chatCreate = ref(false); // AI 对话生成学习日程
const chatEdit = ref(false); // AI 对话修改学习日程
const genOpen = ref(false); // AI 生成区默认收起（移动端占屏），点击标题展开
// 任务面板展开映射：`st${日程id}|${阶段i}|${任务j}`（拆分后索引位移，全量收起）
const open = ref({});

// 平台元数据（与 CompDialog 学习资源一致）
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

const LEVEL_OPTIONS = [
  { label: '零基础', value: '零基础' },
  { label: '入门（了解基础概念）', value: '入门' },
  { label: '进阶（有项目经验）', value: '进阶' },
];

const progress = computed(() => {
  const tasks = (detail.value?.plan?.phases || []).flatMap((p) => p.tasks || []);
  const done = tasks.filter((t) => t.done).length;
  return { done, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
});

const detailResources = (kind) => (detail.value?.resources || []).filter((r) => r.kind === kind);

async function loadList() {
  list.value = await api.studyList();
  if (list.value.length && !list.value.some((s) => s.id === detail.value?.id)) select(list.value[0]);
}

async function select(s) {
  loadingDetail.value = true;
  try {
    detail.value = await api.studyDetail(s.id);
  } catch (e) {
    ElMessage.error(`加载失败：${e.message}`);
  } finally {
    loadingDetail.value = false;
  }
}

async function generate() {
  const topic = form.value.topic.trim();
  if (!topic) return ElMessage.warning('先告诉我你想学什么（如：STM32、强化学习、数据结构）');
  generating.value = true;
  try {
    const res = await api.studyPlan({
      topic,
      level: form.value.level,
      goal: form.value.goal.trim() || undefined,
      hours: form.value.hours,
    });
    ElMessage.success('学习日程已生成');
    form.value.topic = '';
    form.value.goal = '';
    await loadList();
    const item = list.value.find((s) => s.id === res.id);
    if (item) select(item);
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    generating.value = false;
  }
}

// 保存计划（勾选/编辑文本/阶段变更都走这里）；返回是否成功（面板评星/链接乐观更新据此回滚）
async function savePlan() {
  saving.value = true;
  try {
    await api.studyUpdate(detail.value.id, detail.value.plan);
    return true;
  } catch (e) {
    ElMessage.error(`保存失败：${e.message}`);
    return false;
  } finally {
    saving.value = false;
  }
}

// 任务面板：行点击展开/收起（编辑态不展开）
function toggleOpen(key, t) {
  if (t._editing) return;
  open.value[key] = !open.value[key];
}
// 评星/链接：乐观更新 → 全量保存，失败回滚
async function setMeta(t, patch) {
  const old = { stars: t.stars, links: t.links };
  Object.assign(t, patch);
  const ok = await savePlan();
  if (!ok) { t.stars = old.stars; t.links = old.links; }
}
// AI 拆分：原位替换子任务 → 收起全部面板（索引位移）→ 保存，失败重拉详情还原
async function applySplit(ph, j, subtasks) {
  ph.tasks.splice(j, 1, ...subtasks.map((text) => ({ text, done: false })));
  open.value = {};
  const ok = await savePlan();
  if (!ok) await select(detail.value);
}

// 勾选任务 → 即时保存（写完成日期 done_at，月历按完成日聚合；失败回滚 done/done_at）
async function toggleTask(t) {
  const old = { done: t.done, done_at: t.done_at };
  t.done = !t.done;
  t.done_at = t.done ? fmtDate(new Date()) : null;
  try {
    await savePlan();
  } catch (e) {
    t.done = old.done;
    t.done_at = old.done_at;
    ElMessage.error(`保存失败：${e.message}`);
  }
}
// ---- 多次任务（本人设定、本人重复完成）：派生完成状态与后端同规则 ----
function deriveDone(t) {
  if (t.mode !== 'multi') return;
  const recs = t.completions || [];
  const target = t.target || 3;
  t.done = recs.length >= target;
  t.done_at = recs[target - 1]?.at || null;
  t.done_by = recs[target - 1]?.by || null;
}
// 完成一次：本地追加完成记录 → 派生 → 全量保存，失败回滚
async function completeOnce(t) {
  const recs = t.completions || [];
  recs.push({ by: auth.user?.nickname || auth.user?.username || '我', at: fmtDate(new Date()), uid: auth.user?.id ?? null });
  const prev = { done: t.done, done_at: t.done_at, done_by: t.done_by };
  deriveDone(t);
  if (!(await savePlan())) {
    recs.pop();
    t.done = prev.done; t.done_at = prev.done_at; t.done_by = prev.done_by;
  }
}
// 撤销第 i 条完成记录（面板已按本人过滤按钮）
async function undoComplete(t, i) {
  const recs = t.completions || [];
  if (!Number.isInteger(i) || i < 0 || i >= recs.length) return;
  const [removed] = recs.splice(i, 1);
  const prev = { done: t.done, done_at: t.done_at, done_by: t.done_by };
  deriveDone(t);
  if (!(await savePlan())) {
    recs.splice(i, 0, removed);
    t.done = prev.done; t.done_at = prev.done_at; t.done_by = prev.done_by;
  }
}
// 切换任务类型：once→multi 保留历史完成（迁移一条记录）；multi→once 清空记录
async function setTaskMode(t, mode) {
  const toMulti = mode === 'multi';
  const prev = { mode: t.mode, target: t.target, completions: t.completions, done: t.done, done_at: t.done_at, done_by: t.done_by };
  if (toMulti) {
    t.mode = 'multi';
    t.target = t.target || 3;
    t.completions = t.completions || [];
    if (prev.mode !== 'multi' && prev.done && (prev.done_at || prev.done_by)) {
      t.completions = [{ by: prev.done_by || '已完成', at: prev.done_at || fmtDate(new Date()), uid: null }];
    }
  } else {
    t.mode = 'once';
    t.target = null;
    t.completions = [];
  }
  deriveDone(t);
  if (!(await savePlan())) {
    t.mode = prev.mode; t.target = prev.target; t.completions = prev.completions;
    t.done = prev.done; t.done_at = prev.done_at; t.done_by = prev.done_by;
  }
}
// 改目标次数（面板已限 1-100；非法输入不保存）
async function setTarget(t, n) {
  const v = Number(n);
  if (!Number.isInteger(v) || v < 1 || v > 100) return;
  const prevTarget = t.target;
  const prev = { done: t.done, done_at: t.done_at, done_by: t.done_by };
  t.target = v;
  deriveDone(t);
  if (!(await savePlan())) {
    t.target = prevTarget;
    t.done = prev.done; t.done_at = prev.done_at; t.done_by = prev.done_by;
  }
}

// ---- 内容编辑：任务文本 / 阶段名 / 达标要求 / 增删阶段 ----
function commitTaskEdit(ph, t) {
  t._editing = false;
  t.text = String(t.text || '').trim();
  if (!t.text) {
    const i = ph.tasks.indexOf(t);
    if (i >= 0) ph.tasks.splice(i, 1);
  }
  savePlan();
}
function removeTaskItem(ph, j) {
  ph.tasks.splice(j, 1);
  savePlan();
}
function commitPhaseEdit(ph) {
  ph._editingName = false;
  ph.phase = String(ph.phase || '').trim() || '未命名阶段';
  savePlan();
}
function commitCheckEdit(ph) {
  ph._editCheck = false;
  ph.check_standard = String(ph.check_standard || '').trim();
  savePlan();
}
function addPhase(i) {
  detail.value.plan.phases.splice(i + 1, 0, { phase: '新阶段', date: '', tasks: [], check_standard: '', week_hours: 0 });
  savePlan();
}
async function removePhase(i) {
  const phases = detail.value.plan.phases;
  if (phases.length <= 1) return ElMessage.warning('至少保留一个阶段');
  try {
    await ElMessageBox.confirm(`删除「${phases[i].phase || `阶段${i + 1}`}」？该阶段任务会一并删除`, '删除阶段', { type: 'warning' });
  } catch { return; }
  phases.splice(i, 1);
  savePlan();
}

// 自编计划创建成功 → 刷新列表并选中新计划
// 对话式生成/修改完成（后端已保存）→ 刷新列表与详情
async function onChatDone(r, isEdit) {
  if (isEdit) {
    chatEdit.value = false;
    detail.value = await api.studyDetail(r.plan_id);
    await loadList();
    ElMessage.success('学习日程已按对话修改');
    return;
  }
  chatCreate.value = false;
  await loadList();
  const item = list.value.find((s) => s.id === r.plan_id);
  if (item) select(item);
  ElMessage.success('学习日程已生成');
}

async function onManualCreated(res) {
  await loadList();
  const item = list.value.find((s) => s.id === res.id);
  if (item) select(item);
}

// 导出：md 文件下载 / 新建飞书文档（导出不落库，飞书文档由用户自助创建）
const fsBusy = ref(false);
function exportMd(s) {
  downloadPlanMd(s.topic || '学习计划', s.topic || '学习计划', s.plan);
  ElMessage.success('已导出 Markdown 文件');
}
async function exportFs(s) {
  if (fsBusy.value) return;
  fsBusy.value = true;
  try {
    const r = await exportPlanToFeishu(s.topic || '学习计划', s.plan);
    ElMessage.success(`已创建飞书文档：${r.title}（新标签页已打开）`);
  } catch (e) { ElMessage.error(e.message); } finally { fsBusy.value = false; }
}

async function removeStudy(s) {
  try {
    await ElMessageBox.confirm(`删除学习日程「${s.topic}」？`, '确认删除', { type: 'warning' });
  } catch { return; }
  try {
    await api.studyDelete(s.id);
    detail.value = null;
    await loadList();
    ElMessage.success('已删除');
  } catch (e) {
    ElMessage.error(e.message);
  }
}

onMounted(() => loadList().catch((e) => ElMessage.error(`加载学习日程失败：${e.message}`)));
</script>

<template>
  <div class="study-page">
    <!-- AI 生成区（默认收起，点击标题展开——移动端不占屏） -->
    <div class="gen-card">
      <div class="gen-head" :class="{ open: genOpen }" @click="genOpen = !genOpen">
        <div>
          <h2><Bot :size="19" />AI 学习日程 <ChevronDown :size="15" class="gen-fold-arrow" /></h2>
          <p class="gen-tip">告诉 AI 想学的技能——生成分阶段计划 + 各平台学习资料</p>
        </div>
        <div class="gen-btns" @click.stop>
          <el-button type="primary" plain @click="manualDlg = true"><FilePlus2 :size="15" />自编计划</el-button>
          <el-button plain @click="importDlg = true"><FileUp :size="15" />导入计划</el-button>
        </div>
      </div>
      <template v-if="genOpen">
        <div class="gen-form">
          <el-input
            v-model="form.topic" size="large" placeholder="学习主题，如：STM32 / 强化学习"
            @keyup.enter="generate"
          />
          <el-select v-model="form.level" size="large" style="width: 160px">
            <el-option v-for="o in LEVEL_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
          </el-select>
          <el-input v-model="form.goal" size="large" placeholder="学习目标（选填），如：做出平衡小车" />
          <el-input-number v-model="form.hours" :min="2" :max="80" size="large" style="width: 130px">
            <template #prefix>周</template>
          </el-input-number>
          <el-button type="primary" size="large" @click="chatCreate = true"><MessageSquareText :size="16" />AI 对话生成</el-button>
          <el-button size="large" :loading="generating" @click="generate"><Sparkles :size="16" />快速生成</el-button>
        </div>
        <div v-if="generating" class="gen-loading">
          <span class="spinner"></span> AI 正在规划学习路径与资料检索关键词…
        </div>
        <div class="gen-chat-tip"><MessageSquareText :size="14" />对话：AI 先确认主题/水平/目标/时间再出计划</div>
      </template>
    </div>

    <!-- 自编计划弹窗（手动编写，不经 AI） -->
    <ManualPlanDialog v-model="manualDlg" mode="study"
      @created="onManualCreated" />

    <!-- 文件导入弹窗（AI 读文档转计划，预览确认后保存） -->
    <ImportPlanDialog v-model="importDlg" mode="study" @created="onManualCreated" />

    <!-- 对话式 AI：生成 / 修改学习日程（AI 先确认主题与投入，已勾选任务自动保留） -->
    <PlanChat v-model="chatCreate" mode="study" @done="(r) => onChatDone(r, false)" />
    <PlanChat v-model="chatEdit" mode="study-edit" :study-id="detail?.id" @done="(r) => onChatDone(r, true)" />

    <!-- 列表 + 详情 -->
    <div class="study-body">
      <!-- 左：日程列表 -->
      <aside class="study-list">
        <div class="list-title"><BookOpen :size="16" />我的学习日程（{{ list.length }}）</div>
        <div v-if="!list.length" class="list-empty">还没有学习日程 — 输入主题后点击「快速生成」</div>
        <div
          v-for="s in list" :key="s.id"
          class="list-item" :class="{ active: s.id === detail?.id }"
          @click="select(s)"
        >
          <div class="li-top">
            <b class="li-topic">{{ s.topic }}</b>
            <el-tag size="small" type="info" effect="plain">{{ s.phaseCount }} 阶段</el-tag>
          </div>
          <div class="li-meta">{{ fmtDateOnly(s.create_time) }}<template v-if="s.level"> · {{ s.level }}</template></div>
          <div class="li-progress">
            <el-progress :percentage="s.total ? Math.round((s.done / s.total) * 100) : 0" :stroke-width="6" :show-text="false" />
            <span>{{ s.done }}/{{ s.total }}</span>
          </div>
        </div>
      </aside>

      <!-- 右：详情 -->
      <section class="study-detail" v-loading="loadingDetail">
        <div v-if="!detail" class="detail-empty">
          <div class="de-icon"><BookOpen :size="28" /></div>
          <p>选择左侧学习日程查看详情</p>
          <p class="de-sub">或输入主题生成第一份学习日程</p>
        </div>
        <template v-else>
          <div class="detail-head">
            <div>
              <h3>{{ detail.topic }}</h3>
              <div class="dh-tags">
                <el-tag v-if="detail.level" size="small">{{ detail.level }}</el-tag>
                <el-tag v-if="detail.goal" size="small" type="warning" effect="plain"><Target :size="11" />{{ detail.goal }}</el-tag>
                <el-tag v-if="detail.hours" size="small" type="success" effect="plain"><Clock3 :size="11" />每周 {{ detail.hours }}h</el-tag>
              </div>
              <p v-if="detail.plan?.summary" class="dh-summary">{{ detail.plan.summary }}</p>
            </div>
            <div class="dh-ops">
              <el-dropdown trigger="click" style="margin: 0 4px">
                <el-button size="small" plain><Download :size="14" />导出</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item @click="exportMd(detail)">Markdown 文件</el-dropdown-item>
                    <el-dropdown-item :disabled="fsBusy" @click="exportFs(detail)"><FileText :size="14" />导出到飞书</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              <el-button size="small" type="success" plain @click="chatEdit = true"><Bot :size="14" />AI 修改</el-button>
              <el-button size="small" type="danger" plain @click="removeStudy(detail)">删除</el-button>
            </div>
          </div>

          <div class="detail-progress">
            <el-progress :percentage="progress.pct" :stroke-width="10" :format="() => `${progress.done}/${progress.total} 已完成`" />
          </div>

          <!-- 分阶段任务（可编辑） -->
          <div v-for="(ph, i) in (detail.plan?.phases || [])" :key="i" class="phase">
            <div class="phase-head">
              <span class="phase-name">阶段{{ i + 1 }}：
                <template v-if="ph._editingName">
                  <el-input v-model="ph.phase" size="small" class="name-edit" autofocus
                    @blur="commitPhaseEdit(ph)" @keyup.enter="commitPhaseEdit(ph)" />
                </template>
                <template v-else>
                  {{ ph.phase }}
                  <el-button text size="small" class="name-edit-btn" title="重命名阶段"
                    @click="ph._editingName = true"><Pencil :size="13" /></el-button>
                </template>
              </span>
              <span class="phase-ops">
                <el-button size="small" text type="primary" title="在此阶段后添加新阶段"
                  @click="addPhase(i)">＋ 阶段</el-button>
                <el-button size="small" text type="danger" title="删除该阶段"
                  @click="removePhase(i)"><Trash2 :size="13" /></el-button>
              </span>
            </div>
            <div v-if="ph.date" class="phase-date"><CalendarDays :size="13" />{{ ph.date }}</div>
            <ul class="task-list">
              <template v-for="(t, j) in (ph.tasks || [])" :key="j">
              <li @click="toggleOpen(`st${detail.id}|${i}|${j}`, t)">
                <div class="task-row" :class="{ done: t.done }">
                  <el-checkbox
                    :model-value="!!t.done" :disabled="saving"
                    @click.stop
                    @change="toggleTask(t)"
                  />
                  <el-input v-if="t._editing" v-model="t.text" size="small" class="t-edit" autofocus
                    @mousedown.stop
                    @blur="commitTaskEdit(ph, t)" @keyup.enter="commitTaskEdit(ph, t)" />
                  <span v-else class="t-text" title="点击编辑任务" @click="t._editing = true">{{ t.text }}</span>
                  <span v-if="t.mode === 'multi'" class="multi-badge" :class="{ ok: t.done }"
                    title="多次任务完成进度">×{{ (t.completions || []).length }}/{{ t.target || 3 }}</span>
                  <span v-if="t.stars" class="star-badge" title="完成评星">★{{ t.stars }}</span>
                  <span class="t-del" title="删除任务" @click.stop="removeTaskItem(ph, j)"><X :size="13" /></span>
                </div>
                <!-- 任务详情面板：完成评星 / 暂存链接 / AI 拆解（点击任务行展开） -->
                <TaskPanel
                  v-if="open[`st${detail.id}|${i}|${j}`]"
                  :task="t" class="tp-in-li"
                  @toggle-done="toggleTask(t)"
                  @update:stars="setMeta(t, { stars: $event })"
                  @update:links="setMeta(t, { links: $event })"
                  @split="applySplit(ph, j, $event)"
                  @complete="completeOnce(t)"
                  @undo="undoComplete(t, $event)"
                  @update:mode="setTaskMode(t, $event)"
                  @update:target="setTarget(t, $event)"
                />
              </li>
              </template>
            </ul>
            <div class="phase-check" v-if="ph.check_standard || ph._editCheck"><CircleCheck :size="13" />达标要求：
              <template v-if="ph._editCheck">
                <el-input v-model="ph.check_standard" size="small" class="check-edit" autofocus
                  @mousedown.stop
                  @blur="commitCheckEdit(ph)" @keyup.enter="commitCheckEdit(ph)" />
              </template>
              <template v-else>
                {{ ph.check_standard }}
                <el-button text size="small" class="meta-edit-btn" title="编辑达标要求"
                  @click="ph._editCheck = true"><Pencil :size="13" /></el-button>
              </template>
            </div>
            <el-button v-else text size="small" class="meta-add-btn" @click="ph._editCheck = true">＋ 达标要求</el-button>
            <div v-if="ph.week_hours" class="phase-week"><Clock3 :size="13" />每周投入：{{ ph.week_hours }} 小时</div>
          </div>

          <!-- 推荐学习资料 -->
          <div class="res-block">
            <h4 class="res-title"><Target :size="16" />主题学习资料 <span class="res-sub">（全平台检索）</span></h4>
            <div class="plat-grid">
              <a
                v-for="(m, i) in detailResources('topic')" :key="i"
                class="plat-card" :href="m.url" target="_blank"
                :style="{ borderTopColor: metaOf(m.platform).color }"
              >
                <span class="p-icon"><component :is="metaOf(m.platform).icon" :size="19" /></span>
                <div class="p-info">
                  <b>{{ metaOf(m.platform).name }}</b>
                  <span class="p-kw">{{ m.title }}</span>
                </div>
                <span class="p-go"><ExternalLink :size="14" /></span>
              </a>
            </div>

            <h4 v-if="detailResources('detail').length" class="res-title"><Compass :size="16" />AI 推荐细分方向 <span class="res-sub">（围绕主题的关键词）</span></h4>
            <div v-if="detailResources('detail').length" class="plat-grid">
              <a
                v-for="(m, i) in detailResources('detail')" :key="i"
                class="plat-card" :href="m.url" target="_blank"
                :style="{ borderTopColor: metaOf(m.platform).color }"
              >
                <span class="p-icon"><component :is="metaOf(m.platform).icon" :size="19" /></span>
                <div class="p-info">
                  <b>{{ metaOf(m.platform).name }}</b>
                  <span class="p-kw">{{ m.title }}</span>
                </div>
                <span class="p-go"><ExternalLink :size="14" /></span>
              </a>
            </div>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.study-page { padding: 20px 24px; max-width: 1280px; margin: 0 auto; }

// 生成区
.gen-card {
  background: linear-gradient(135deg, var(--primary-tint), var(--surface-3));
  border: 1px solid var(--border); border-radius: 14px; padding: 18px 20px; margin-bottom: 18px;
  .gen-head {
    display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
    cursor: pointer; user-select: none;
    .gen-btns { display: flex; gap: 8px; flex-shrink: 0; flex-wrap: wrap; }
    h2 { margin: 0 0 6px; font-size: 18px; display: flex; align-items: center; gap: 6px; }
    .gen-fold-arrow {
      display: inline-block; font-size: 14px; color: var(--primary); transition: transform .2s;
    }
    &.open .gen-fold-arrow { transform: rotate(180deg); }
    &:hover h2 { color: var(--primary); }
  }
  .gen-tip { margin: 0 0 14px; color: var(--text-2); font-size: 13px; }
  .gen-head:not(.open) .gen-tip { margin-bottom: 0; } // 收起态去掉底部空隙
  .gen-form { display: flex; gap: 10px; flex-wrap: wrap;
    .el-input { flex: 1; min-width: 220px; }
  }
  .gen-chat-tip { display: flex; align-items: center; gap: 4px; margin-top: 10px; color: var(--text-2); font-size: 12.5px; }
  .gen-loading { margin-top: 12px; color: var(--primary); font-size: 13px; display: flex; align-items: center; gap: 8px;
    .spinner { width: 14px; height: 14px; border: 2px solid color-mix(in srgb, var(--primary) 30%, white); border-top-color: var(--primary); border-radius: 50%; animation: spin .8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  }
}

// 主体两栏
.study-body { display: grid; grid-template-columns: 290px 1fr; gap: 16px; align-items: start;
  @media (max-width: 900px) { grid-template-columns: 1fr; }
}

// 移动端：生成表单控件铺满
@media (max-width: 768px) {
  .gen-form {
    flex-direction: column;
    .el-input, .el-select, .el-input-number { width: 100% !important; min-width: 0; }
  }
  .study-list { max-height: 300px; overflow-y: auto; }
}

// 左：列表
.study-list {
  background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 12px;
  .list-title { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--text-2); margin-bottom: 10px; }
  .list-empty { color: #94a3b8; font-size: 13px; text-align: center; padding: 24px 0; line-height: 1.8; }
  .list-item {
    border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; margin-bottom: 8px;
    cursor: pointer; transition: all .2s;
    &:hover { border-color: #93c5fd; background: var(--surface-3); }
    &.active { border-color: var(--primary); background: var(--primary-tint); box-shadow: 0 2px 8px color-mix(in srgb, var(--primary) 12%, transparent); }
    .li-top { display: flex; justify-content: space-between; align-items: center; gap: 6px;
      .li-topic { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    .li-meta { color: var(--text-2); font-size: 12px; margin: 3px 0 6px; }
    .li-progress { display: flex; align-items: center; gap: 8px;
      .el-progress { flex: 1; }
      span { font-size: 11px; color: var(--text-2); }
    }
  }
}

// 右：详情
.study-detail {
  background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px;
  min-height: 420px;
  .detail-empty { text-align: center; color: #94a3b8; padding: 90px 0;
    .de-icon {
      display: inline-flex; width: 58px; height: 58px; align-items: center; justify-content: center;
      border-radius: 16px; color: var(--text-2); background: var(--surface-3); border: 1px solid var(--border);
    }
    p { margin: 8px 0 0; } .de-sub { font-size: 12.5px; color: #cbd5e1; }
  }
  .detail-head { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 12px;
    h3 { margin: 0 0 8px; font-size: 18px; }
    .dh-tags { display: flex; gap: 6px; flex-wrap: wrap; }
    .dh-summary { margin: 8px 0 0; color: var(--text-2); font-size: 13px; line-height: 1.7; }
    .dh-ops { display: flex; gap: 8px; flex-shrink: 0; }
  }
  .detail-progress { margin-bottom: 16px; }
}

.phase {
  background: var(--surface-3); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; margin-bottom: 10px;
  .phase-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .phase-name { font-weight: 600; margin-bottom: 4px; display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
    .name-edit { width: 180px; }
    .name-edit-btn { padding: 0 4px; }
  }
  .phase-ops { display: flex; align-items: center; gap: 2px; }
  .phase-date { display: flex; align-items: center; gap: 4px; margin-top: 2px; color: var(--text-2); font-size: 13px; }
  .task-list { list-style: none; margin: 8px 0; padding: 0;
    li { line-height: 1.9; cursor: pointer; border-radius: 6px;
      &:hover .task-row { background: var(--surface-2); }
      .task-row { display: flex; align-items: center; gap: 6px; padding: 2px 6px; border-radius: 6px;
        &.done .t-text { color: #94a3b8; text-decoration: line-through; }
        .t-text { font-size: 13.5px; cursor: text; min-width: 0; overflow-wrap: break-word; /* 长串断行防撑破 */
          &:hover { color: var(--primary); }
        }
        .t-edit { flex: 1; }
        .star-badge { color: #f59e0b; font-size: 12px; font-weight: 600; flex-shrink: 0; }
        .multi-badge { color: #f59e0b; font-size: 12px; font-weight: 600; flex-shrink: 0;
          &.ok { color: #16a34a; }
        }
        .t-del {
          display: inline-flex; align-items: center; color: #cbd5e1; font-size: 12px; padding: 2px 4px; border-radius: 4px; cursor: pointer;
          &:hover { color: #ef4444; background: var(--danger-tint); }
        }
      }
      // 面板内行距不受 li 的 1.9 行高影响
      .tp-in-li { line-height: 1.5; cursor: default; }
    }
  }
  .phase-check { margin-top: 6px; color: #047857; font-size: 13px; display: flex; align-items: center; gap: 4px;
    .check-edit { width: 240px; }
    .meta-edit-btn { padding: 0 4px; }
  }
  .meta-add-btn { color: #94a3b8; padding: 0 4px; }
  .phase-week { display: flex; align-items: center; gap: 4px; margin-top: 4px; color: var(--primary-dark); font-size: 13px; }
}

// 推荐资料（与 CompDialog 学习资源同款卡片）
.res-block { margin-top: 8px;
  .res-title { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 16px 0 10px; font-size: 14px;
    .res-sub { font-size: 12px; color: var(--text-2); font-weight: 400; }
  }
}
.plat-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 8px;
  .plat-card {
    display: flex; align-items: center; gap: 8px; text-decoration: none; color: var(--text);
    background: var(--surface-3); border: 1px solid var(--border); border-top: 3px solid var(--border);
    border-radius: 8px; padding: 8px 10px; transition: all .2s;
    &:hover { background: var(--surface-2); transform: translateY(-2px); box-shadow: 0 4px 10px rgba(0,0,0,.08); }
    .p-icon {
      display: inline-flex; width: 34px; height: 34px; flex: 0 0 34px; align-items: center; justify-content: center;
      border-radius: 9px; color: var(--text-2); background: var(--card-bg); border: 1px solid var(--border);
    }
    .p-info { flex: 1; min-width: 0; b { display: block; font-size: 13px; }
      .p-kw { font-size: 11.5px; color: var(--text-2); display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    .p-go { display: inline-flex; align-items: center; color: #94a3b8; }
  }
}
</style>
