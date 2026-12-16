<template>
  <div class="pv-wrap ex-hall">
    <WebPageHeader
      :icon="ReceiptText"
      eyebrow="EXPENSE WORKSPACE"
      title="报销整理"
      description="按项目集中管理队伍、成员、票据附件与费用汇总，负责人创建项目，成员凭邀请码认领并维护本人记录。"
      tone="amber"
    >
      <template #actions>
        <el-button @click="inviteOpen = true"><KeyRound :size="15" />输入邀请码</el-button>
        <el-button type="primary" @click="openCreate"><Plus :size="15" />创建报销项目</el-button>
      </template>
    </WebPageHeader>

    <div class="stat-cards">
      <div class="stat-card">
        <span class="sc-label">我负责的项目</span>
        <b class="sc-num">{{ ownerProjects.length }}</b><span class="sc-unit">个</span>
      </div>
      <div class="stat-card ok">
        <span class="sc-label">收集中</span>
        <b class="sc-num">{{ collectingCount }}</b><span class="sc-unit">个</span>
      </div>
      <div class="stat-card warn">
        <span class="sc-label">已截止</span>
        <b class="sc-num">{{ closedCount }}</b><span class="sc-unit">个</span>
      </div>
      <div class="stat-card primary">
        <span class="sc-label">最近进入</span>
        <b class="sc-num">{{ recent.length }}</b><span class="sc-unit">个</span>
      </div>
    </div>

    <div class="exp-tabbar">
      <button class="tabchip" :class="{ on: tab === 'mine' }" @click="tab = 'mine'">我负责的项目</button>
      <button class="tabchip" :class="{ on: tab === 'recent' }" @click="tab = 'recent'">最近参与</button>
      <el-button class="tutorial-link" link @click="router.push('/expense/guide')">使用教程</el-button>
    </div>

    <div v-if="tab === 'mine'">
      <div v-if="!auth.token" class="empty-wrap card">
        <el-empty description="登录后可创建报销项目并查看自己负责的全部项目" :image-size="88">
          <el-button type="primary" @click="router.push('/login?redirect=/expense')">去登录</el-button>
        </el-empty>
      </div>
      <div v-else-if="loading" class="loading-wrap card"><span class="spin"></span> 加载项目…</div>
      <div v-else class="ex-grid">
        <article v-for="p in ownerProjects" :key="p.id" class="ex-proj card" @click="goProject(p.code)">
          <div class="ep-head">
            <h3>{{ p.name }}</h3>
            <el-tag :type="p.status === 'open' ? 'success' : 'info'" size="small" effect="light">
              {{ p.status === 'open' ? '收集中' : '已截止' }}
            </el-tag>
          </div>
          <p class="ep-desc">{{ p.event || '未填写关联竞赛' }}</p>
          <div class="ep-foot">
            <span>{{ p.team_count }} 队</span>
            <span>{{ p.member_count }} 人 · 已认领 {{ p.claimed_count }}</span>
            <span>{{ p.row_count }} 条记录</span>
            <span v-if="Number(p.is_primary) === 0">共同负责人</span>
            <span class="ep-code">{{ p.code }}</span>
            <span class="ep-go">进入 →</span>
          </div>
        </article>
        <div v-if="!ownerProjects.length" class="empty-wrap ex-empty">
          <el-empty description="还没有报销项目，先创建一个比赛或活动报销项目" :image-size="88">
            <el-button type="primary" @click="openCreate">＋ 创建报销项目</el-button>
          </el-empty>
        </div>
      </div>
    </div>

    <div v-else>
      <div class="ex-grid">
        <article v-for="r in recent" :key="r.code" class="ex-proj card" @click="goProject(r.code)">
          <div class="ep-head">
            <h3>{{ r.name }}</h3>
            <el-tag v-if="ownerByCode.get(r.code)" :type="ownerByCode.get(r.code).status === 'open' ? 'success' : 'info'"
              size="small" effect="light">
              {{ ownerByCode.get(r.code).status === 'open' ? '收集中' : '已截止' }}
            </el-tag>
          </div>
          <p class="ep-desc">邀请码 {{ r.code }}</p>
          <div class="ep-foot">
            <span>{{ ownerByCode.get(r.code)?.event || '本机最近进入' }}</span>
            <span class="ep-go">继续进入 →</span>
            <el-button link type="danger" size="small" @click.stop="dropRecent(r.code)">移除</el-button>
          </div>
        </article>
        <div v-if="!recent.length" class="empty-wrap ex-empty">
          <el-empty description="还没有最近参与的报销项目" :image-size="88">
            <el-button type="primary" @click="inviteOpen = true">输入邀请码</el-button>
          </el-empty>
        </div>
      </div>
    </div>

    <el-dialog v-model="inviteOpen" title="进入报销项目" width="min(92vw, 460px)" append-to-body>
      <el-input v-model="inviteDraft" maxlength="300" clearable
        placeholder="输入 8 位邀请码，或粘贴邀请链接" @keyup.enter="enterInvite" />
      <template #footer>
        <el-button @click="inviteOpen = false">取消</el-button>
        <el-button type="primary" @click="enterInvite">进入项目</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="createOpen" title="创建报销项目" width="min(92vw, 480px)" append-to-body destroy-on-close>
      <el-form label-position="top">
        <el-form-item label="项目名称" required>
          <el-input v-model="form.name" maxlength="40" show-word-limit placeholder="如：2026 电赛省赛报销" />
        </el-form-item>
        <el-form-item label="关联竞赛">
          <el-input v-model="form.event" maxlength="60" show-word-limit placeholder="选填" />
        </el-form-item>
        <el-form-item label="报销模板">
          <TemplateEditor v-model:preset="templatePreset" v-model:categories="customCategories" />
        </el-form-item>
        <el-form-item label="分队伍名单">
          <input ref="rosterFileInput" type="file" accept=".xlsx,.xls,.csv" hidden @change="onRosterFile" />
          <div class="roster-import">
            <el-button type="primary" plain :loading="rosterLoading" @click="rosterFileInput?.click()">
              {{ rosterLoading ? 'AI 识别中…' : 'AI 智能识别 Excel' }}
            </el-button>
            <span class="roster-hint">自动处理合并单元格、分组标题和不固定表头；识别后请预览核对</span>
            <el-button v-if="roster" link type="danger" @click="clearRoster">清除</el-button>
          </div>
          <div v-if="roster" class="roster-preview">
            <div class="roster-preview-head">
              <span>
                <b>{{ roster.file_name }}</b>
                <el-tag size="small" :type="roster.source === 'ai' ? 'primary' : 'success'" effect="plain">
                  {{ roster.source === 'ai' ? 'AI 智能识别' : '规则识别' }}
                </el-tag>
              </span>
              <span>{{ roster.total_teams }} 队 · {{ roster.total_members }} 人</span>
            </div>
            <div v-for="team in roster.teams.slice(0, 8)" :key="team.name" class="roster-preview-row">
              <b>{{ team.name }}</b>
              <span>{{ team.members.length ? team.members.join('、') : '暂无成员' }}</span>
            </div>
            <p v-if="roster.teams.length > 8" class="roster-more">另有 {{ roster.teams.length - 8 }} 个队伍，将在创建时一并导入</p>
            <el-alert v-for="warning in roster.warnings.slice(0, 3)" :key="warning" type="warning"
              :title="warning" :closable="false" show-icon class="roster-warning" />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createOpen = false">取消</el-button>
        <el-button type="primary" :loading="creating" :disabled="rosterLoading" @click="createProject">创建并进入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { KeyRound, Plus, ReceiptText } from '@lucide/vue';
import auth from '../auth.js';
import { api } from '../api.js';
import { buildExpenseTemplate, expenseTemplateIssue } from '../utils/expenseMeta.js';
import TemplateEditor from './expense/TemplateEditor.vue';
import WebPageHeader from './common/WebPageHeader.vue';

const RECENT_KEY = 'expense_recent';
const route = useRoute();
const router = useRouter();

const tab = ref('mine');
const ownerProjects = ref([]);
const recent = ref([]);
const loading = ref(false);
const inviteOpen = ref(false);
const inviteDraft = ref('');
const createOpen = ref(false);
const creating = ref(false);
const rosterFileInput = ref(null);
const rosterLoading = ref(false);
const roster = ref(null);
const templatePreset = ref('full');
const customCategories = ref([]);
const form = reactive({ name: '', event: '' });

const collectingCount = computed(() => ownerProjects.value.filter((p) => p.status === 'open').length);
const closedCount = computed(() => ownerProjects.value.filter((p) => p.status !== 'open').length);
const ownerByCode = computed(() => new Map(ownerProjects.value.map((p) => [String(p.code), p])));

function loadRecent() {
  try {
    recent.value = (JSON.parse(localStorage.getItem(RECENT_KEY)) || [])
      .filter((x) => x && x.code)
      .slice(0, 8);
  } catch {
    recent.value = [];
  }
}

async function loadMine() {
  if (!auth.token) {
    ownerProjects.value = [];
    return;
  }
  loading.value = true;
  try {
    ownerProjects.value = (await api.expenseList()) || [];
  } catch (error) {
    ElMessage.error(error.message);
    ownerProjects.value = [];
  } finally {
    loading.value = false;
  }
}

function extractCode(raw) {
  const text = String(raw || '').replace(/\s+/g, '');
  const path = text.match(/\/expense\/([A-Za-z0-9]{8})(?:$|[?#])/);
  const query = text.match(/(?:[?&]|^)code=([A-Za-z0-9]{8})(?:$|[&#])/);
  const bare = text.match(/\b([A-Za-z0-9]{8})\b/);
  return String(path?.[1] || query?.[1] || bare?.[1] || '').toUpperCase();
}

function goProject(code) {
  const normalized = String(code || '').toUpperCase();
  if (!normalized) return;
  router.push(`/expense/${encodeURIComponent(normalized)}`);
}

function enterInvite() {
  const code = extractCode(inviteDraft.value);
  if (!code) return ElMessage.warning('没认出邀请码，请粘贴完整邀请链接或 8 位邀请码');
  inviteOpen.value = false;
  inviteDraft.value = '';
  goProject(code);
}

function openCreate() {
  if (!auth.token) {
    router.push('/login?redirect=/expense');
    return;
  }
  form.name = '';
  form.event = '';
  templatePreset.value = 'full';
  customCategories.value = [];
  roster.value = null;
  createOpen.value = true;
}

async function createProject() {
  if (!form.name.trim()) return ElMessage.warning('请填写项目名称');
  const templateIssue = expenseTemplateIssue(templatePreset.value, customCategories.value);
  if (templateIssue) return ElMessage.warning(templateIssue);
  creating.value = true;
  try {
    const template = buildExpenseTemplate(templatePreset.value, customCategories.value);
    const project = await api.expenseCreate(form.name.trim(), form.event.trim(), roster.value?.teams || [], template);
    ElMessage.success('项目已创建，邀请链接已生成');
    createOpen.value = false;
    goProject(project.code);
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    creating.value = false;
  }
}

async function onRosterFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return ElMessage.warning('仅支持 .xlsx / .xls / .csv');
  if (file.size > 10 * 1024 * 1024) return ElMessage.warning('名单文件不能超过 10MB');
  rosterLoading.value = true;
  try {
    roster.value = await api.expenseRosterPreview(file);
    const mode = roster.value.source === 'ai' ? 'AI' : '规则';
    ElMessage.success(`${mode}已识别 ${roster.value.total_teams} 个队伍、${roster.value.total_members} 名成员`);
  } catch (error) {
    roster.value = null;
    ElMessage.error(error.message + (error.hint ? `（${error.hint}）` : ''));
  } finally {
    rosterLoading.value = false;
  }
}

function clearRoster() {
  roster.value = null;
  if (rosterFileInput.value) rosterFileInput.value.value = '';
}

function dropRecent(code) {
  recent.value = recent.value.filter((x) => String(x.code) !== String(code));
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value)); } catch { /* ignore */ }
}

function openLegacyLink(code) {
  const next = String(code || '').trim().toUpperCase();
  if (next) router.replace(`/expense/${encodeURIComponent(next)}`);
}

watch(() => route.query.code, openLegacyLink, { immediate: true });
onMounted(() => {
  loadRecent();
  loadMine();
});
</script>

<style scoped>
.pv-wrap { max-width: 1060px; margin: 0 auto; padding-bottom: 20px; }
.card { background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 14px; }
h2 { margin: 0 0 6px; font-size: 20px; }
.sub2 { color: var(--text-2); font-size: 12.5px; margin: 4px 0 0; line-height: 1.65; }
.pv-hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.hero-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.stat-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
.stat-card { background: var(--card-bg); border: 1px solid var(--border); border-left: 4px solid var(--border-2); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.stat-card.primary { border-left-color: var(--primary); }
.stat-card.ok { border-left-color: #22c55e; }
.stat-card.warn { border-left-color: #f59e0b; }
.sc-label { color: var(--text-2); font-size: 12px; }
.sc-num { font-size: 20px; color: var(--text); font-variant-numeric: tabular-nums; }
.sc-unit { color: var(--text-3); font-size: 11px; }
.exp-tabbar { display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 2px 2px 8px; }
.tabchip { flex: none; white-space: nowrap; font: inherit; border: 1px solid var(--border); background: var(--surface-2); color: var(--text-2); border-radius: 18px; padding: 5px 12px; font-size: 13px; cursor: pointer; }
.tabchip.on { background: var(--primary-tint); border-color: var(--primary); color: var(--primary-dark); font-weight: 600; }
.tutorial-link { margin-left: auto; flex: none; }
.ex-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.ex-proj { padding: 18px 20px; margin-bottom: 0; cursor: pointer; display: flex; flex-direction: column; gap: 10px; transition: border-color .15s, transform .15s; }
.ex-proj:hover { border-color: var(--primary); transform: translateY(-2px); }
.ep-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ep-head h3 { margin: 0; font-size: 16.5px; }
.ep-desc { margin: 0; min-height: 24px; color: var(--text-2); font-size: 13px; line-height: 1.65; }
.ep-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; color: var(--text-3); font-size: 12.5px; }
.ep-code { color: var(--primary); font-weight: 600; letter-spacing: .5px; }
.ep-go { margin-left: auto; color: var(--primary); font-weight: 600; }
.ex-empty { grid-column: 1 / -1; }
.empty-wrap { padding: 20px 0; }
.loading-wrap { display: flex; justify-content: center; align-items: center; gap: 8px; color: var(--text-2); }
.roster-import { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; width: 100%; }
.roster-hint { color: var(--text-2); font-size: 12px; }
.template-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
.template-card { text-align: left; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: var(--surface-1); color: var(--text); cursor: pointer; display: flex; flex-direction: column; gap: 4px; }
.template-card span { color: var(--text-2); font-size: 11.5px; line-height: 1.45; }
.template-card.on { border-color: var(--primary); background: var(--primary-tint); }
.template-categories { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.custom-template-list { display: flex; flex-direction: column; gap: 10px; width: 100%; }
.custom-template-card { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: var(--surface-1); display: flex; flex-direction: column; gap: 10px; }
.custom-template-head { display: flex; gap: 8px; align-items: center; }
.custom-template-head .el-input { flex: 1; }
.custom-option-row { display: flex; gap: 10px; align-items: flex-start; }
.custom-option-label { flex: none; width: 64px; color: var(--text-2); font-size: 12px; line-height: 24px; }
.custom-option-row :deep(.el-checkbox-group) { line-height: 24px; }
.roster-preview { margin-top: 10px; width: 100%; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: var(--surface-1); }
.roster-preview-head { display: flex; justify-content: space-between; gap: 10px; padding-bottom: 8px; border-bottom: 1px dashed var(--border); font-size: 12.5px; }
.roster-preview-head > span { display: inline-flex; align-items: center; gap: 7px; min-width: 0; flex-wrap: wrap; }
.roster-preview-head span { color: var(--text-2); }
.roster-preview-row { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 10px; padding: 7px 0; font-size: 12.5px; }
.roster-preview-row span { color: var(--text-2); line-height: 1.5; }
.roster-more { margin: 6px 0 0; color: var(--text-2); font-size: 12px; }
.roster-warning { margin-top: 8px; }
.spin { width: 14px; height: 14px; border: 2px solid var(--border-2); border-top-color: var(--primary); border-radius: 50%; animation: ex-spin .7s linear infinite; }
@keyframes ex-spin { to { transform: rotate(360deg); } }
@media (max-width: 768px) {
  .pv-hero { flex-direction: column; }
  .hero-actions { width: 100%; justify-content: flex-start; }
  .stat-cards { grid-template-columns: repeat(2, 1fr); }
  .ex-grid { grid-template-columns: 1fr; }
  .sc-num { font-size: 17px; }
  .tutorial-link { margin-left: 0; }
  .roster-preview-row { grid-template-columns: 1fr; gap: 3px; }
  .template-grid { grid-template-columns: 1fr; }
  .custom-option-row { flex-direction: column; gap: 3px; }
}
</style>
