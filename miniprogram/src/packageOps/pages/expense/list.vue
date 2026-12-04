<template>
  <view class="page-wrap">
    <view class="hero">
      <text class="hero-kicker">报销项目</text>
      <text class="hero-title">按项目管理票据与成员费用</text>
      <text class="hero-desc">负责人创建项目、预录队伍名单；队员凭邀请码进入并认领姓名，只维护自己名下的记录。</text>
      <view class="hero-actions">
        <button class="mini-action" @click="inviteOpen = true">输入邀请码</button>
        <button class="mini-action primary" @click="openCreate">＋ 创建项目</button>
      </view>
    </view>

    <view class="stats-grid">
      <view class="stat"><text class="stat-num">{{ mineCount }}</text><text class="stat-label">我负责的项目</text></view>
      <view class="stat"><text class="stat-num">{{ openCount }}</text><text class="stat-label">收集中</text></view>
      <view class="stat"><text class="stat-num">{{ closedCount }}</text><text class="stat-label">已截止</text></view>
      <view class="stat"><text class="stat-num">{{ recent.length }}</text><text class="stat-label">最近进入</text></view>
    </view>

    <view class="seg project-tabs">
      <view class="seg-item" :class="{ on: tab === 'mine' }" @click="tab = 'mine'">我负责的项目</view>
      <view class="seg-item" :class="{ on: tab === 'recent' }" @click="tab = 'recent'">最近参与</view>
    </view>

    <block v-if="tab === 'mine'">
      <EmptyState v-if="!list.length" icon="🧾" text="暂无报销项目" btnText="创建报销项目" @action="openCreate" />
      <view v-for="p in list" :key="p.id" class="card project-card" @click="goProject(p.code)">
        <view class="project-head">
          <text class="project-name ellipsis">📁 {{ p.name }}</text>
          <text class="tag" :class="p.status === 'open' ? 'tag-green' : 'tag-gray'">{{ p.status === 'open' ? '收集中' : '已截止' }}</text>
        </view>
        <text class="project-event ellipsis">{{ p.event || '未填写关联竞赛' }}</text>
        <view class="project-meta">
          <text>{{ p.team_count }} 队</text>
          <text>{{ p.member_count }} 人 · 认领 {{ p.claimed_count }}</text>
          <text>{{ p.row_count }} 条记录</text>
          <text v-if="Number(p.is_primary) === 0">共同负责人</text>
        </view>
        <view class="project-foot">
          <text class="project-code">{{ p.code }}</text>
          <text class="project-go">进入 ›</text>
        </view>
      </view>
    </block>

    <block v-else>
      <EmptyState v-if="!recent.length" icon="🕘" text="暂无最近参与的报销项目" />
      <view v-for="r in recent" :key="r.code" class="card project-card" @click="goProject(r.code)">
        <view class="project-head">
          <text class="project-name ellipsis">🧾 {{ r.name }}</text>
          <text class="tag tag-blue">最近</text>
        </view>
        <text class="project-event">邀请码 {{ r.code }}</text>
        <view class="project-foot">
          <text class="project-code">{{ recentStatus(r.code) }}</text>
          <view class="recent-actions">
            <text class="text-action danger" @click.stop="dropRecent(r.code)">移除</text>
            <text class="project-go">继续进入 ›</text>
          </view>
        </view>
      </view>
    </block>

    <view class="login-tip" v-if="!auth.token">
      <text>登录后可创建报销项目并管理队伍名单</text>
      <text class="text-action" @click="goLogin">去登录</text>
    </view>

    <view v-if="inviteOpen" class="modal-mask" @click="inviteOpen = false">
      <view class="modal" @click.stop>
        <text class="modal-title">进入报销项目</text>
        <input v-model="draft" class="modal-input" maxlength="300" placeholder="输入 8 位邀请码或邀请链接" />
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="inviteOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="enterInvite">进入项目</button>
        </view>
      </view>
    </view>

    <view v-if="createOpen" class="modal-mask" @click="createOpen = false">
      <view class="modal" @click.stop>
        <text class="modal-title">新建报销项目</text>
        <input v-model="form.name" class="modal-input" maxlength="40" placeholder="项目名称（必填，如：电赛省赛报销）" />
        <input v-model="form.event" class="modal-input" maxlength="60" placeholder="关联竞赛（选填）" />
        <text class="form-label">报销模板</text>
        <ExpenseTemplateEditor v-model:preset="templatePreset" v-model:categories="customCategories" />
        <view class="roster-import">
          <button class="mini-action" :loading="rosterLoading" @click="chooseRoster">
            {{ rosterLoading ? 'AI 识别中…' : 'AI 智能识别 Excel' }}
          </button>
          <text class="roster-hint">自动处理合并单元格和不固定表头，识别后请预览核对</text>
        </view>
        <view v-if="roster" class="roster-preview">
          <view class="roster-head">
            <text class="roster-file ellipsis">{{ roster.file_name }}</text>
            <view class="roster-head-meta">
              <text class="tag" :class="roster.source === 'ai' ? 'tag-blue' : 'tag-green'">
                {{ roster.source === 'ai' ? 'AI 识别' : '规则识别' }}
              </text>
              <text class="roster-count">{{ roster.total_teams }} 队 · {{ roster.total_members }} 人</text>
            </view>
          </view>
          <view v-for="team in roster.teams.slice(0, 8)" :key="team.name" class="roster-row">
            <text class="roster-team">{{ team.name }}</text>
            <text class="roster-members ellipsis">{{ team.members.length ? team.members.join('、') : '暂无成员' }}</text>
          </view>
          <text v-if="roster.teams.length > 8" class="roster-hint">另有 {{ roster.teams.length - 8 }} 个队伍将一并导入</text>
        </view>
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="createOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" :loading="rosterLoading" @click="submitCreate">创建</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, reactive } from 'vue';
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import auth from '../../../utils/auth.js';
import { confirm, toast, ensureLogin } from '../../../utils/guard.js';
import EmptyState from '../../../components/EmptyState.vue';
import { buildExpenseTemplate, expenseTemplateIssue } from '../../utils/expenseMeta.js';
import ExpenseTemplateEditor from './components/ExpenseTemplateEditor.vue';

const list = ref([]);
const recent = ref([]);
const draft = ref('');
const tab = ref('mine');
const inviteOpen = ref(false);
const createOpen = ref(false);
const rosterLoading = ref(false);
const roster = ref(null);
const templatePreset = ref('full');
const customCategories = ref([]);
const form = reactive({ name: '', event: '' });
const mineCount = computed(() => list.value.length);
const openCount = computed(() => list.value.filter((p) => p.status === 'open').length);
const closedCount = computed(() => list.value.filter((p) => p.status !== 'open').length);

function loadRecent() {
  const old = uni.getStorageSync('expense_recent') || [];
  recent.value = Array.isArray(old) ? old.filter((x) => x && x.code).slice(0, 8) : [];
}

async function load() {
  loadRecent();
  if (!auth.token) {
    list.value = [];
    return;
  }
  try {
    list.value = await api.expenseList();
  } catch (e) {
    list.value = [];
  }
}

function extractCode(raw) {
  const text = String(raw || '').replace(/\s+/g, '');
  const fromPath = text.match(/\/expense\/([A-Za-z0-9]{8})(?:$|[?#])/i);
  const fromQuery = text.match(/(?:\?|&|^)code=([A-Za-z0-9]{8})(?:$|[&#])/i);
  const bare = text.match(/\b([A-Za-z0-9]{8})\b/);
  return (fromPath?.[1] || fromQuery?.[1] || bare?.[1] || '').toUpperCase();
}

function enterInvite() {
  const next = extractCode(draft.value);
  if (!next) return toast('没认出邀请码，请粘贴完整邀请链接或 8 位邀请码');
  inviteOpen.value = false;
  draft.value = '';
  goProject(next);
}

function goProject(code) {
  uni.navigateTo({ url: '/packageOps/pages/expense/detail?code=' + encodeURIComponent(code) });
}

function goLogin() {
  uni.navigateTo({ url: '/pages/login/main?redirect=' + encodeURIComponent('/packageOps/pages/expense/list') });
}

function openCreate() {
  if (!ensureLogin('登录后才能创建报销项目')) return;
  form.name = '';
  form.event = '';
  templatePreset.value = 'full';
  customCategories.value = [];
  roster.value = null;
  createOpen.value = true;
}

function chooseRoster() {
  uni.chooseMessageFile({
    count: 1,
    type: 'file',
    extension: ['xlsx', 'xls', 'csv'],
    success: async (res) => {
      const file = res.tempFiles?.[0];
      if (!file) return;
      rosterLoading.value = true;
      try {
        roster.value = await api.expenseRosterPreview(file.path);
        const mode = roster.value.source === 'ai' ? 'AI' : '规则';
        toast(`${mode}已识别 ${roster.value.total_teams} 队、${roster.value.total_members} 人`, 'success');
      } catch (e) {
        roster.value = null;
      } finally {
        rosterLoading.value = false;
      }
    },
  });
}

async function submitCreate() {
  if (!form.name.trim()) return toast('请填写项目名称');
  const templateIssue = expenseTemplateIssue(templatePreset.value, customCategories.value);
  if (templateIssue) return toast(templateIssue);
  try {
    const res = await api.expenseCreate({
      name: form.name.trim(),
      event: form.event.trim(),
      teams: roster.value?.teams || [],
      template: buildExpenseTemplate(templatePreset.value, customCategories.value),
    });
    createOpen.value = false;
    toast('项目已创建，邀请码已生成', 'success');
    goProject(res.code);
  } catch (e) { /* request already shows error */ }
}

async function remove(p) {
  if (!(await confirm('删除报销项目「' + p.name + '」？全部队伍、名单、记录和附件原件都会清除且不可恢复。', '高危操作'))) return;
  try {
    await api.expenseDelete(p.id);
    toast('已删除', 'success');
    await load();
  } catch (e) { /* handled */ }
}

function dropRecent(code) {
  recent.value = recent.value.filter((x) => String(x.code) !== String(code));
  uni.setStorageSync('expense_recent', recent.value);
}

const recentStatus = (code) => {
  const project = list.value.find((p) => String(p.code) === String(code));
  return project ? (project.status === 'open' ? '收集中' : '已截止') : '本机最近进入';
};

onShow(load);
onPullDownRefresh(async () => {
  await load();
  uni.stopPullDownRefresh();
});
</script>

<style lang="scss" scoped>
.hero { padding: 12rpx 4rpx 24rpx; }
.hero-kicker { display: block; color: #2563eb; font-size: 22rpx; font-weight: 700; letter-spacing: 2rpx; }
.hero-title { display: block; color: #0f172a; font-size: 36rpx; line-height: 1.32; font-weight: 800; margin-top: 8rpx; }
.hero-desc { display: block; color: #64748b; font-size: 23rpx; line-height: 1.65; margin-top: 12rpx; }
.hero-actions { display: flex; gap: 14rpx; margin-top: 20rpx; }
.mini-action { flex: 1; margin: 0; height: 72rpx; line-height: 72rpx; border-radius: 16rpx; background: #fff; border: 1rpx solid #cbd5e1; color: #334155; font-size: 24rpx; }
.mini-action.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14rpx; margin-bottom: 18rpx; }
.stat { background: #fff; border: 1rpx solid #e2e8f0; border-left: 6rpx solid #cbd5e1; border-radius: 16rpx; padding: 20rpx; display: flex; flex-direction: column; gap: 5rpx; }
.stat:nth-child(2) { border-left-color: #22c55e; }
.stat:nth-child(3) { border-left-color: #f59e0b; }
.stat:nth-child(4) { border-left-color: #2563eb; }
.stat-num { color: #0f172a; font-size: 34rpx; line-height: 1.1; font-weight: 800; }
.stat-label { color: #64748b; font-size: 22rpx; }
.project-tabs { display: flex; background: #fff; border: 1rpx solid #e2e8f0; border-radius: 16rpx; padding: 8rpx; margin-bottom: 18rpx; }
.seg-item { flex: 1; text-align: center; padding: 14rpx 8rpx; border-radius: 12rpx; color: #64748b; font-size: 25rpx; }
.seg-item.on { background: #2563eb; color: #fff; font-weight: 700; }
.project-card { display: flex; flex-direction: column; gap: 10rpx; }
.project-head { display: flex; align-items: center; justify-content: space-between; gap: 14rpx; }
.project-event { display: block; color: #64748b; font-size: 23rpx; }
.project-meta { display: flex; flex-wrap: wrap; gap: 10rpx 18rpx; color: #94a3b8; font-size: 21rpx; }
.project-foot { display: flex; align-items: center; gap: 12rpx; padding-top: 10rpx; border-top: 1rpx dashed #e2e8f0; }
.project-code { color: #2563eb; font-size: 22rpx; letter-spacing: 1rpx; }
.project-go { margin-left: auto; color: #2563eb; font-size: 23rpx; font-weight: 700; }
.recent-actions { margin-left: auto; display: flex; align-items: center; gap: 8rpx; }
.recent-actions .project-go { margin-left: 0; }
.login-tip { display: flex; justify-content: space-between; align-items: center; margin-top: 16rpx; padding: 20rpx 4rpx; color: #64748b; font-size: 22rpx; }
.enter-card { border-color: #bfdbfe; }
.card-title { display: block; color: #1e293b; font-size: 29rpx; font-weight: 800; }
.code-input { height: 88rpx; box-sizing: border-box; margin-top: 16rpx; background: #f8fafc; border: 1rpx solid #cbd5e1; border-radius: 14rpx; padding: 0 22rpx; font-size: 30rpx; }
.enter-btn { margin-top: 16rpx; }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; }
.mini-primary { margin: 0; height: 68rpx; line-height: 68rpx; border-radius: 34rpx; padding: 0 22rpx; background: #2563eb; color: #fff; font-size: 23rpx; }
.recent-row { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; min-height: 92rpx; padding: 12rpx 0; border-top: 1rpx solid #f1f5f9; }
.project-row { display: block; padding: 20rpx 0; border-top: 1rpx solid #f1f5f9; }
.recent-row:first-of-type, .project-row:first-of-type { border-top: none; }
.recent-main, .project-main { flex: 1; min-width: 0; }
.recent-name { display: block; color: #1e293b; font-size: 27rpx; font-weight: 700; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.recent-code { display: block; color: #64748b; font-size: 22rpx; margin-top: 4rpx; letter-spacing: 2rpx; }
.text-action { display: inline-flex; align-items: center; justify-content: center; min-height: 64rpx; color: #2563eb; font-size: 24rpx; padding: 0 12rpx; }
.text-action.danger { color: #dc2626; }
.project-title-line { display: flex; align-items: center; gap: 10rpx; flex-wrap: wrap; }
.project-name { color: #1e293b; font-size: 28rpx; font-weight: 800; }
.project-event, .project-stats, .project-code { display: block; color: #64748b; font-size: 22rpx; margin-top: 4rpx; }
.project-code { color: #2563eb; letter-spacing: 1rpx; }
.project-actions { display: flex; justify-content: flex-end; gap: 14rpx; margin-top: 12rpx; padding-top: 10rpx; border-top: 1rpx dashed #e2e8f0; }
.login-card { text-align: left; }
.login-text { display: block; color: #64748b; font-size: 23rpx; line-height: 1.65; margin: 10rpx 0 20rpx; }
.modal-mask { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.48); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 48rpx; }
.modal { width: 100%; background: #fff; border-radius: 24rpx; padding: 32rpx; }
.modal-title { display: block; font-size: 32rpx; font-weight: 800; text-align: center; margin-bottom: 20rpx; }
.modal-input { height: 88rpx; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 0 22rpx; font-size: 29rpx; margin-bottom: 16rpx; }
.modal-actions { display: flex; gap: 18rpx; margin-top: 8rpx; }
.modal-btn { flex: 1; height: 80rpx; font-size: 28rpx; }
.roster-import { display: flex; flex-direction: column; gap: 8rpx; margin-bottom: 16rpx; }
.form-label { display: block; color: #64748b; font-size: 23rpx; font-weight: 700; margin: 8rpx 4rpx 10rpx; }
.form-label.small { font-weight: 400; font-size: 21rpx; margin: 0; }
.template-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10rpx; margin-bottom: 12rpx; }
.template-item { border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 14rpx; background: #f8fafc; display: flex; flex-direction: column; gap: 5rpx; }
.template-item.on { border-color: #2563eb; background: #eff6ff; }
.template-name { color: #1e293b; font-size: 24rpx; font-weight: 700; }
.template-desc { color: #64748b; font-size: 20rpx; line-height: 1.45; }
.preset-tags { display: flex; flex-wrap: wrap; gap: 8rpx; margin-bottom: 14rpx; }
.custom-template-list { display: flex; flex-direction: column; gap: 12rpx; margin-bottom: 16rpx; }
.custom-template-card { border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 14rpx; background: #f8fafc; display: flex; flex-direction: column; gap: 12rpx; }
.custom-template-head { display: flex; align-items: center; gap: 10rpx; }
.custom-name-input { flex: 1; height: 72rpx; box-sizing: border-box; background: #fff; border: 1rpx solid #e2e8f0; border-radius: 12rpx; padding: 0 18rpx; font-size: 24rpx; }
.custom-field-grid { display: flex; flex-wrap: wrap; gap: 8rpx 16rpx; }
.custom-check { display: inline-flex; align-items: center; gap: 6rpx; color: #475569; font-size: 22rpx; }
.roster-import .mini-action { width: 100%; }
.roster-hint { display: block; color: #64748b; font-size: 21rpx; line-height: 1.5; }
.roster-preview { border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 16rpx; margin-bottom: 16rpx; background: #f8fafc; }
.roster-head { display: flex; justify-content: space-between; gap: 14rpx; padding-bottom: 10rpx; border-bottom: 1rpx dashed #cbd5e1; }
.roster-file { flex: 1; color: #1e293b; font-size: 23rpx; font-weight: 700; }
.roster-head-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 5rpx; }
.roster-count { flex: none; color: #64748b; font-size: 21rpx; }
.roster-row { display: flex; gap: 12rpx; padding: 9rpx 0; border-bottom: 1rpx solid #e2e8f0; font-size: 22rpx; }
.roster-team { width: 120rpx; flex: none; color: #2563eb; font-weight: 700; }
.roster-members { flex: 1; color: #64748b; }
</style>
