<script setup>
// 竞赛详情弹窗：4个Tab（基础信息 / 备赛流程 / 树状技术栈 / 参赛选择）
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  BookOpen, Bot, BrainCircuit, Building2, CalendarDays, Check, CircleAlert, CircleCheck,
  Clock3, Code2, ExternalLink, Feather, FileText, GitBranch, Import, Library, Link2,
  MessageCircle, MonitorPlay, Music2, Sparkles,
} from '@lucide/vue';
import auth from '../auth.js';
import { api } from '../api.js';
import { exportPlanToFeishu } from '../utils/planExport.js';
import TechTreeChart from './TechTreeChart.vue';
import PlanChat from './PlanChat.vue';
import ImportPlanDialog from './ImportPlanDialog.vue';

const props = defineProps({ open: Boolean, compId: Number });
const emit = defineEmits(['close']);
const router = useRouter();

const comp = ref(null);
const loading = ref(false);
const activeTab = ref('info');
const selProcess = ref(null);
const joined = ref(null); // 加入日程的结果 { id, plan, note }
const joining = ref(false);
const showChat = ref(false); // AI 对话生成备赛日程弹窗
const importDlg = ref(false); // 文档导入备赛日程（只做格式划分）

const TYPE_COLORS = {
  电子机器人: '#3b82f6', 机械: '#f59e0b', 综合: '#10b981', 数学基础: '#8b5cf6',
  设计艺术: '#ec4899', 经管商科: '#14b8a6', 医学技能: '#ef4444',
};
const colorOf = (t) => TYPE_COLORS[t] || '#64748b';

// 媒体平台元数据（学习资源 Tab）
const PLATFORM_META = {
  bilibili: { name: 'B站', icon: MonitorPlay, color: '#00a1d6' },
  zhihu: { name: '知乎', icon: BrainCircuit, color: '#0084ff' },
  csdn: { name: 'CSDN', icon: Code2, color: '#cf0000' },
  wechat: { name: '微信公众号', icon: MessageCircle, color: '#07c160' },
  douyin: { name: '抖音', icon: Music2, color: '#3b3b3b' },
  cnki: { name: '知网', icon: Library, color: '#0b4da2' },
  github: { name: 'GitHub', icon: GitBranch, color: '#181717' },
  docs: { name: '官方文档', icon: FileText, color: '#2563eb' },
  mooc: { name: '公开课', icon: BookOpen, color: '#7c3aed' },
  video: { name: '视频', icon: MonitorPlay, color: '#dc2626' },
  article: { name: '文章', icon: FileText, color: '#475569' },
  tencent: { name: '腾讯视频', icon: MonitorPlay, color: '#ff7218' },
  robomaster: { name: 'RoboMaster', icon: Bot, color: '#b08d00' },
  official: { name: '官网', icon: Building2, color: 'var(--primary)' },
};
const metaOf = (p) => PLATFORM_META[p] || { name: p, icon: Link2, color: '#64748b' };

const selectedStackNode = ref(null);
const curatedMedia = computed(() => (comp.value?.media || []).filter((m) => m.source_type !== 'search'));
const curatedKnowledge = computed(() => curatedMedia.value.filter((m) => m.category === 'knowledge'));
const introProcessMedia = computed(() => curatedMedia.value.filter((m) => m.category === 'intro' || m.category === 'process'));
const knowledgeGroups = computed(() => []);
// 学习资源只展示已核实的真实链接；平台搜索模板不再冒充课程资源
const mediaByCat = (cat) => curatedMedia.value.filter((m) => m.category === cat);

function onStackSelect(node) {
  selectedStackNode.value = node;
}

function resourceTypeLabel(type) {
  return { docs: '文档', course: '课程', video: '视频', project: '项目', tool: '工具', article: '文章' }[type] || '资源';
}

watch(
  () => props.compId,
  async (id) => {
    if (!id) return;
    loading.value = true;
    joined.value = null;
    activeTab.value = 'info';
    try {
      comp.value = await api.competition(id);
      selectedStackNode.value = null;
      const firstWithTree = comp.value.process.find((p) => p.tech_stack?.length) || comp.value.process[0];
      selProcess.value = firstWithTree?.id ?? null;
    } catch (e) {
      ElMessage.error(`加载详情失败：${e.message}`);
    } finally {
      loading.value = false;
    }
  },
  { immediate: true }
);

const curProcess = computed(() => comp.value?.process.find((p) => p.id === selProcess.value) || null);
const processOptions = computed(() =>
  (comp.value?.process || []).map((p) => ({ id: p.id, label: p.phase_name, hasTree: !!p.tech_stack?.length }))
);

async function join() {
  joining.value = true;
  try {
    joined.value = await api.scheduleAdd(props.compId);
    ElMessage.success('备赛日程已保存，可在「计划」页查看');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    joining.value = false;
  }
}

// 对话式生成完成（后端已保存）→ 展示计划
// 导出到飞书：新建飞书文档写入当前计划（md 下载走 scheduleExportUrl，见上方按钮）
const fsBusy = ref(false);
async function exportFs() {
  if (fsBusy.value || !joined.value?.plan) return;
  fsBusy.value = true;
  try {
    const r = await exportPlanToFeishu(comp.value?.name || '备赛计划', joined.value.plan);
    ElMessage.success(`已创建飞书文档：${r.title}`);
  } catch (e) { ElMessage.error(e.message); } finally { fsBusy.value = false; }
}

async function onChatDone(r) {
  showChat.value = false;
  joined.value = { id: r.plan_id, plan: r.plan };
  ElMessage.success('备赛日程已按对话生成，可在「计划」页查看');
}

// 文档导入完成（scheduleManual 返回 { id, plan }）→ 就地展示计划
function onImportCreated(r) {
  importDlg.value = false;
  joined.value = { id: r.id, plan: r.plan };
  ElMessage.success('备赛日程已导入，可在「计划」页查看');
}

// 窄屏 el-descriptions 降为 1 列（880px 弹窗在手机上靠全局兜底自适应）
const narrowMq = window.matchMedia('(max-width: 768px)');
const isNarrow = ref(narrowMq.matches);
narrowMq.addEventListener('change', (e) => { isNarrow.value = e.matches; });
// 窄屏 tab 标签换短文案（5 个 tab 全标签在 375px 放不下）
function lab(full, short) { return isNarrow.value ? short : full; }
</script>

<template>
  <el-dialog
    :model-value="open" width="880px" destroy-on-close
    :title="comp?.name || '竞赛详情'"
    @update:model-value="(v) => !v && emit('close')"
  >
    <div v-loading="loading" class="comp-dialog">
      <template v-if="comp">
        <!-- AI 收录标记 -->
        <div v-if="comp.source_type !== 'official'" class="ai-notice">
          <CircleAlert :size="14" />AI 收集信息，待核实 · 来源：
          <a v-if="comp.source_url" :href="comp.source_url" target="_blank">{{ comp.source_url }}</a>
          <span v-else>无来源链接</span>
        </div>

        <el-tabs v-model="activeTab">
          <!-- Tab1 基础信息 -->
          <el-tab-pane :label="lab('基础信息', '信息')" name="info">
            <!-- 竞赛官网横幅 -->
            <a v-if="comp.official_url" class="official-banner" :href="comp.official_url" target="_blank">
              <span class="ob-icon"><Building2 :size="22" /></span>
              <span class="ob-text">
                <b>竞赛官网</b>
                <em>{{ comp.official_url.replace(/^https?:\/\//, '').replace(/\/$/, '') }}</em>
              </span>
              <span class="ob-go">前往官网<ExternalLink :size="13" /></span>
            </a>
            <div v-else class="official-missing">
              <span class="ob-icon"><Building2 :size="20" /></span>
              <span>官网未收录 — 可去「AI 收录」补充</span>
            </div>
            <el-descriptions :column="isNarrow ? 1 : 2" border>
              <el-descriptions-item label="全称">{{ comp.name }}</el-descriptions-item>
              <el-descriptions-item label="简称">{{ comp.short_name || '—' }}</el-descriptions-item>
              <el-descriptions-item label="赛道">
                <el-tag :style="{ background: colorOf(comp.type) + '1a', color: colorOf(comp.type), borderColor: colorOf(comp.type) + '55' }">
                  {{ comp.type }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="难度">
                <span style="color:#f59e0b">{{ '★'.repeat(comp.difficulty || 0) }}</span>
                <span style="color:#e2e8f0">{{ '☆'.repeat(5 - (comp.difficulty || 0)) }}</span>
                <span v-if="comp.difficulty" style="margin-left:6px;color:#94a3b8">（{{ comp.difficulty }}/5）</span>
              </el-descriptions-item>
              <el-descriptions-item label="举办周期">{{ comp.cycle || '—' }}</el-descriptions-item>
              <el-descriptions-item label="组队">{{ comp.team || '—' }}</el-descriptions-item>
              <el-descriptions-item label="时间线">
                <span class="timeline-text">{{ comp.timeline_raw || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="报名开始">
                <span class="date-value">{{ comp.registration_start_date || '官方未公布' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="报名截止">
                <span class="date-value deadline">{{ comp.registration_deadline || '官方未公布' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="比赛开始">
                <span class="date-value">{{ comp.competition_start_date || '官方未公布' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="比赛结束">
                <span class="date-value">{{ comp.competition_end_date || '官方未公布' }}</span>
              </el-descriptions-item>
              <el-descriptions-item label="日期状态">
                <el-tag size="small" :type="comp.date_status === 'exact' ? 'success' : comp.date_status === 'partial' ? 'warning' : 'info'">
                  {{ { exact: '已精确到日', partial: '部分日期明确', month_only: '仅公布月份', unknown: '待官方公布' }[comp.date_status] || '待核验' }}
                </el-tag>
                <a v-if="comp.date_source_url" :href="comp.date_source_url" target="_blank" class="date-source">日期来源</a>
              </el-descriptions-item>
              <el-descriptions-item label="适合专业">{{ comp.suitable_major || '—' }}</el-descriptions-item>
              <el-descriptions-item label="数据状态">
                <el-tag size="small" :type="comp.status === 'pending' ? 'warning' : 'success'">
                  {{ comp.status === 'pending' ? '待审核' : '正式' }}
                </el-tag>
                <el-tag v-if="comp.source_type === 'ai_search'" size="small" type="warning" style="margin-left:6px">AI收录</el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="简介" :span="isNarrow ? 1 : 2">{{ comp.intro || '—' }}</el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <!-- Tab2 备赛流程 -->
          <el-tab-pane :label="lab('备赛流程', '流程')" name="process">
            <el-timeline v-if="comp.process?.length">
              <el-timeline-item
                v-for="p in comp.process" :key="p.id"
                :timestamp="p.suggest_month ? `建议启动：${p.suggest_month}月` : '启动时间以官网为准'"
                placement="top"
              >
                <div class="phase">
                  <div class="phase-name">{{ p.phase_name }}</div>
                  <div v-if="p.phase_desc" class="phase-desc">{{ p.phase_desc }}</div>
                  <div v-if="p.check_standard" class="phase-check"><CircleCheck :size="13" />达标要求：{{ p.check_standard }}</div>
                </div>
              </el-timeline-item>
            </el-timeline>
            <el-empty v-else description="暂无备赛流程数据" />
          </el-tab-pane>

          <!-- Tab3 树状技术栈（lazy：切到该 tab 才挂载，避免树图在隐藏容器里以 0 宽初始化） -->
          <el-tab-pane :label="lab('树状技术栈', '技术栈')" name="stack" lazy>
            <div class="stack-toolbar">
              <span class="stack-label">选择子赛项：</span>
              <el-select v-model="selProcess" style="width: 380px" placeholder="选择子赛项查看技术栈">
                <el-option v-for="p in processOptions" :key="p.id" :value="p.id" :label="p.label" />
              </el-select>
            </div>
            <template v-if="curProcess">
              <TechTreeChart
                :process="curProcess"
                :resources="curatedKnowledge"
                @select="onStackSelect"
              />
              <div v-if="selectedStackNode" class="node-resource-panel">
                <div class="nr-head">
                  <b>{{ selectedStackNode.name }}</b>
                  <span>{{ selectedStackNode.resources.length }} 条已收录资源</span>
                </div>
                <div v-if="selectedStackNode.resources.length" class="nr-list">
                  <a
                    v-for="resource in selectedStackNode.resources"
                    :key="resource.id"
                    :href="resource.url"
                    target="_blank"
                    class="nr-item"
                  >
                    <span class="nr-type">{{ resourceTypeLabel(resource.resource_type) }}</span>
                    <span class="nr-title">{{ resource.title }}</span>
                    <span class="nr-provider">{{ resource.provider || metaOf(resource.platform).name }}</span>
                  </a>
                </div>
                <el-empty v-else description="这个知识点暂时没有找到合适资源，管理员可人工补充" :image-size="50" />
              </div>
            </template>
            <el-empty v-else description="该竞赛暂无技术栈数据" />
          </el-tab-pane>

          <!-- Tab4 学习资源（视频/文章，按分类 + 技术栈节点） -->
          <el-tab-pane :label="lab('学习资源', '资源')" name="media">
            <el-alert
              title="知识点资源请在「树状技术栈」中点击具体节点查看；这里只展示竞赛介绍和备赛流程资源。"
              type="info"
              :closable="false"
              style="margin-bottom:12px"
            />
            <el-empty v-if="!introProcessMedia.length" description="暂无已核实的竞赛介绍或流程资源" />
            <template v-else>
              <!-- 竞赛介绍 -->
              <div v-if="mediaByCat('intro').length" class="media-block">
                <h4 class="media-title"><MonitorPlay :size="16" />竞赛介绍 · 视频与文章</h4>
                <div class="plat-grid">
                  <a
                    v-for="m in mediaByCat('intro')" :key="m.id"
                    class="plat-card" :href="m.url" target="_blank"
                    :style="{ borderTopColor: metaOf(m.platform).color }"
                  >
                    <span class="p-icon"><component :is="metaOf(m.platform).icon" :size="18" /></span>
                    <div class="p-info">
                      <b>{{ metaOf(m.platform).name }}</b>
                      <span class="p-kw">{{ m.title }}</span>
                    </div>
                    <span class="p-go"><ExternalLink :size="14" /></span>
                    <span v-if="m.source_type === 'manual'" class="p-badge">已核实</span>
                  </a>
                </div>
              </div>

              <!-- 备赛流程 -->
              <div v-if="mediaByCat('process').length" class="media-block">
                <h4 class="media-title"><CalendarDays :size="16" />备赛流程 · 视频与攻略</h4>
                <div class="plat-grid">
                  <a
                    v-for="m in mediaByCat('process')" :key="m.id"
                    class="plat-card" :href="m.url" target="_blank"
                    :style="{ borderTopColor: metaOf(m.platform).color }"
                  >
                    <span class="p-icon"><component :is="metaOf(m.platform).icon" :size="18" /></span>
                    <div class="p-info">
                      <b>{{ metaOf(m.platform).name }}</b>
                      <span class="p-kw">{{ m.title }}</span>
                    </div>
                    <span class="p-go"><ExternalLink :size="14" /></span>
                    <span v-if="m.source_type === 'manual'" class="p-badge">已核实</span>
                  </a>
                </div>
              </div>

              <!-- 知识点（按子赛项分组，联动技术栈） -->
              <div v-if="knowledgeGroups.length" class="media-block">
                <h4 class="media-title"><BookOpen :size="16" />相关知识点视频 <span class="media-sub">（按阶段/子赛项分组）</span></h4>
                <el-collapse>
                  <el-collapse-item v-for="g in knowledgeGroups" :key="g.processName" :title="g.processName">
                    <div v-for="nd in g.nodes" :key="nd.name" class="kn-row">
                      <b class="kn-name">{{ nd.name }}</b>
                      <div class="kn-links">
                        <a
                          v-for="m in nd.items" :key="m.id"
                          class="kn-chip" :href="m.url" target="_blank"
                          :style="{ borderColor: metaOf(m.platform).color, color: metaOf(m.platform).color }"
                        >
                          <component :is="metaOf(m.platform).icon" :size="12" />{{ metaOf(m.platform).name }}
                        </a>
                      </div>
                    </div>
                  </el-collapse-item>
                </el-collapse>
              </div>
            </template>
          </el-tab-pane>

          <!-- Tab5 参赛选择 -->
          <el-tab-pane :label="lab('参赛选择', '参赛')" name="join">
            <template v-if="!joined">
              <!-- 2026-09-05 收紧：备赛日程登录私有（后端 authRequired），未登录只给登录引导 -->
              <template v-if="auth.token">
                <div class="join-intro">
                  <p>确认要参加 <b>{{ comp.name }}</b> 吗？</p>
                  <p class="join-tip"><MessageCircle :size="14" />对话：AI 先确认基础与周期再出日程；<Sparkles :size="14" />一键：按当前日期直接生成</p>
                </div>
                <div class="join-actions">
                  <el-button type="primary" size="large" @click="showChat = true"><Bot :size="16" />AI 对话生成备赛日程</el-button>
                  <el-button size="large" :loading="joining" @click="join"><Sparkles :size="16" />一键生成</el-button>
                  <el-button size="large" plain @click="importDlg = true"><Import :size="16" />导入计划</el-button>
                </div>
              </template>
              <el-empty v-else description="登录后生成备赛日程（按账号私有，仅本人可见）" :image-size="80">
                <el-button type="primary" @click="router.push('/login?redirect=/')">去登录</el-button>
              </el-empty>
            </template>
            <template v-else>
              <div class="plan-head">
                <h3><FileText :size="17" />{{ comp.short_name || comp.name }} 备赛计划</h3>
                <div>
                  <el-button size="small" type="primary" plain tag="a" :href="api.scheduleExportUrl(joined.id)" target="_blank">
                    导出 Markdown
                  </el-button>
                  <el-button size="small" plain :disabled="fsBusy" @click="exportFs">
                    <Feather :size="14" />导出到飞书
                  </el-button>
                </div>
              </div>
              <el-alert v-if="joined.note" :title="joined.note" type="info" :closable="false" style="margin-bottom:10px" />
              <div v-for="(ph, i) in (joined.plan.phases || [])" :key="i" class="phase plan-phase">
                <div class="phase-name">阶段{{ i + 1 }}：{{ ph.phase || ph.阶段名称 }}</div>
                <div v-if="ph.date" class="phase-date"><CalendarDays :size="13" />{{ ph.date }}</div>
                <ul class="task-list">
                  <li v-for="(t, j) in (ph.tasks || ph.任务清单 || [])" :key="j">
                    <span class="plan-li-check" :class="{ on: typeof t === 'object' && t?.done }">
                      <Check v-if="typeof t === 'object' && t?.done" :size="11" />
                    </span>
                    {{ typeof t === 'string' ? t : t.text }}
                  </li>
                </ul>
                <div v-if="ph.check_standard || ph.达标要求" class="phase-check">
                  <CircleCheck :size="13" />达标要求：{{ ph.check_standard || ph.达标要求 }}
                </div>
                <div v-if="ph.week_hours" class="phase-week">
                  <Clock3 :size="13" />每周最低学习时长：{{ ph.week_hours }} 小时
                </div>
              </div>
              <el-button size="small" @click="joined = null">重新生成</el-button>
            </template>
          </el-tab-pane>
        </el-tabs>

        <!-- AI 对话生成备赛日程（先确认水平/周期/投入，再生成） -->
        <PlanChat v-model="showChat" mode="schedule" :comp-id="comp.id" @done="onChatDone" />
        <!-- 文档导入备赛日程（AI 只做格式划分，保留原文） -->
        <ImportPlanDialog v-model="importDlg" mode="schedule" @created="onImportCreated" />
      </template>
    </div>
  </el-dialog>
</template>

<style lang="scss" scoped>
.comp-dialog { min-height: 320px; }

.ai-notice {
  display: flex; align-items: center; gap: 5px;
  background: var(--badge-tint); color: var(--badge-fg); border: 1px solid var(--badge-border);
  border-radius: 8px; padding: 8px 12px; margin-bottom: 12px; font-size: 13px;
  a { color: var(--badge-fg); word-break: break-all; }
}

.timeline-text { white-space: normal; }
.date-value { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text); }
.date-value.deadline { color: #dc2626; font-weight: 600; }
.date-source { margin-left: 10px; color: var(--primary-dark); font-size: 12px; }

// 官网横幅
.official-banner {
  display: flex; align-items: center; gap: 12px; text-decoration: none;
  background: #172033;
  color: #fff; border-radius: 13px; padding: 12px 16px; margin-bottom: 14px;
  transition: background .2s;
  &:hover { background: #22314b; }
  .ob-icon { display: inline-flex; width: 38px; height: 38px; align-items: center; justify-content: center; border-radius: 10px; background: rgba(255,255,255,.1); flex: none; }
  .ob-text { flex: 1; min-width: 0;
    b { display: block; font-size: 15px; }
    em { font-style: normal; font-size: 12.5px; opacity: .85; word-break: break-all; }
  }
  .ob-go {
    display: inline-flex; align-items: center; gap: 4px;
    font-size: 13px; font-weight: 600; white-space: nowrap;
    background: rgba(255, 255, 255, .18); border: 1px solid rgba(255, 255, 255, .35);
    border-radius: 999px; padding: 5px 14px;
  }
}
.official-missing {
  display: flex; align-items: center; gap: 8px;
  background: var(--surface-2); border: 1px dashed #cbd5e1; color: #94a3b8;
  border-radius: 10px; padding: 10px 14px; margin-bottom: 14px; font-size: 13px;
  .ob-icon { display: inline-flex; width: 32px; height: 32px; align-items: center; justify-content: center; border-radius: 9px; background: var(--card-bg); border: 1px solid var(--border); flex: none; }
}

.phase {
  background: var(--surface-3); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px;
  .phase-name { font-weight: 600; margin-bottom: 4px; }
  .phase-desc { color: var(--text-2); font-size: 13px; line-height: 1.6; white-space: normal; }
  .phase-check { display: flex; align-items: center; gap: 4px; margin-top: 6px; color: #047857; font-size: 13px; }
  &.plan-phase { margin-bottom: 10px; .task-list { margin: 6px 0; padding-left: 0; list-style: none; color: var(--text-2); li { display: flex; align-items: center; gap: 6px; line-height: 1.7; } } }
}

.stack-toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.stack-label { color: var(--text-2); font-size: 13px; }
.node-resource-panel {
  margin-top: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-3);
  padding: 10px 12px;
}
.nr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  b { font-size: 14px; }
  span { color: var(--text-2); font-size: 12px; }
}
.nr-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 7px; }
.nr-item {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--text);
  text-decoration: none;
  background: var(--card-bg);
  &:hover { border-color: var(--primary); background: var(--surface-2); }
}
.nr-type { flex-shrink: 0; font-size: 11px; color: #fff; background: var(--primary); border-radius: 4px; padding: 1px 5px; }
.nr-title { flex: 1; min-width: 0; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nr-provider { flex-shrink: 0; color: var(--text-2); font-size: 11px; }

.join-intro { margin-bottom: 16px; p { margin: 6px 0; } .join-tip { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; color: var(--text-2); font-size: 13px; } }
.join-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }

// 学习资源
.media-block { margin-bottom: 16px;
  .media-title { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 0 0 10px; font-size: 14px;
    .media-sub { font-size: 12px; color: var(--text-2); font-weight: 400; }
  }
}
.plat-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 8px;
  .plat-card {
    display: flex; align-items: center; gap: 8px; text-decoration: none; color: var(--text);
    background: var(--surface-3); border: 1px solid var(--border); border-top: 3px solid var(--border);
    border-radius: 8px; padding: 8px 10px; position: relative; transition: all .2s;
    &:hover { background: var(--surface-2); transform: translateY(-2px); box-shadow: 0 4px 10px rgba(0,0,0,.08); }
    .p-icon { display: inline-flex; width: 34px; height: 34px; flex: 0 0 34px; align-items: center; justify-content: center; border-radius: 9px; color: var(--text-2); background: var(--card-bg); border: 1px solid var(--border); }
    .p-info { flex: 1; min-width: 0; b { display: block; font-size: 13px; }
      .p-kw { font-size: 11.5px; color: var(--text-2); display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    .p-go { display: inline-flex; align-items: center; color: #94a3b8; }
    .p-badge {
      position: absolute; top: -7px; right: -5px; font-size: 10px; color: #fff;
      background: #16a34a; border-radius: 4px; padding: 1px 5px;
    }
  }
}
.kn-row {
  display: flex; align-items: center; gap: 10px; padding: 7px 4px; flex-wrap: wrap;
  border-bottom: 1px dashed var(--border);
  &:last-child { border-bottom: none; }
  .kn-name { min-width: 130px; font-size: 13px; }
  .kn-links { display: flex; gap: 6px; flex-wrap: wrap;
    .kn-chip {
      display: inline-flex; align-items: center; gap: 4px;
      font-size: 12px; text-decoration: none; border: 1px solid; border-radius: 999px;
      padding: 2px 10px; background: var(--card-bg); transition: all .2s;
      &:hover { background: var(--surface-2); }
    }
  }
}
.plan-head { display: flex; justify-content: space-between; align-items: center; h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 10px; } }
.phase-week { display: flex; align-items: center; gap: 4px; margin-top: 4px; color: var(--primary-dark); font-size: 13px; }
.phase-date { display: flex; align-items: center; gap: 4px; margin-top: 4px; color: var(--text-2); font-size: 13px; }
.plan-li-check {
  display: inline-flex; width: 14px; height: 14px; flex: 0 0 14px; align-items: center; justify-content: center;
  border: 1px solid #cbd5e1; border-radius: 4px; color: #fff;
  &.on { background: #16836b; border-color: #16836b; }
}
</style>
