<template>
  <view class="page-wrap">
    <view class="page-head">
      <view class="head-copy">
        <text class="eyebrow">报销整理</text>
        <text class="page-title">费用归集与队伍认领</text>
        <text class="page-desc">按竞赛或项目归集票据，成员认领姓名后只维护自己的费用。</text>
      </view>
    </view>

    <view class="command-grid">
      <button class="command-card" @click="inviteOpen = true">
        <view class="command-mark neutral">码</view>
        <view class="command-copy">
          <text class="command-title">邀请码进入</text>
          <text class="command-note">加入已有报销项目</text>
        </view>
        <text class="command-arrow app-chevron right"></text>
      </button>
      <button class="command-card primary" @click="openCreate">
        <view class="command-mark">建</view>
        <view class="command-copy">
          <text class="command-title">创建项目</text>
          <text class="command-note">建立名单与报销模板</text>
        </view>
        <text class="command-arrow app-chevron right"></text>
      </button>
    </view>

    <view class="stats-grid">
      <view class="stat"><text class="stat-num">{{ mineCount }}</text><text class="stat-label">我负责</text></view>
      <view class="stat"><text class="stat-num accent-green">{{ openCount }}</text><text class="stat-label">收集中</text></view>
      <view class="stat"><text class="stat-num">{{ closedCount }}</text><text class="stat-label">已截止</text></view>
      <view class="stat"><text class="stat-num accent-blue">{{ recent.length }}</text><text class="stat-label">最近进入</text></view>
    </view>

    <view class="v3-segmented project-tabs">
      <button class="v3-segment" :class="{ active: tab === 'mine' }" @click="tab = 'mine'">我负责的项目</button>
      <button class="v3-segment" :class="{ active: tab === 'recent' }" @click="tab = 'recent'">最近参与</button>
    </view>

    <block v-if="tab === 'mine'">
      <EmptyState v-if="!list.length" text="暂无报销项目" btnText="创建报销项目" @action="openCreate" />
      <view v-for="p in list" :key="p.id" class="card project-card" @click="goProject(p.code)">
        <view class="project-head">
          <view class="project-title-wrap">
            <view class="project-mark">报</view>
            <view class="project-title-copy">
              <text class="project-name ellipsis">{{ p.name }}</text>
              <text class="project-event ellipsis">{{ p.event || '未填写关联竞赛' }}</text>
            </view>
          </view>
          <StatusPill
            :label="p.status === 'open' ? '收集中' : '已截止'"
            :tone="p.status === 'open' ? 'green' : 'neutral'"
            dot
          />
        </view>
        <view class="project-meta">
          <text>{{ p.team_count }} 队</text>
          <text>{{ p.member_count }} 人 · 认领 {{ p.claimed_count }}</text>
          <text>{{ p.row_count }} 条记录</text>
          <text v-if="Number(p.is_primary) === 0" class="meta-highlight">共同负责人</text>
        </view>
        <view class="project-foot">
          <view class="project-code-wrap">
            <text class="project-code-label">邀请码</text>
            <text class="project-code">{{ p.code }}</text>
          </view>
          <view class="project-go">
            <text>进入项目</text>
            <text class="app-chevron right sm"></text>
          </view>
        </view>
      </view>
    </block>

    <block v-else>
      <EmptyState v-if="!recent.length" text="暂无最近参与的报销项目" />
      <view v-for="r in recent" :key="r.code" class="card project-card" @click="goProject(r.code)">
        <view class="project-head">
          <view class="project-title-wrap">
            <view class="project-mark recent">近</view>
            <view class="project-title-copy">
              <text class="project-name ellipsis">{{ r.name }}</text>
              <text class="project-event">邀请码 {{ r.code }}</text>
            </view>
          </view>
          <StatusPill label="最近访问" tone="blue" />
        </view>
        <view class="project-foot">
          <text class="project-code">{{ recentStatus(r.code) }}</text>
          <view class="recent-actions">
            <button class="mini-btn danger" @click.stop="dropRecent(r.code)">移除</button>
            <button class="mini-btn" @click.stop="goProject(r.code)">继续进入</button>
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
        <view class="modal-head">
          <view>
            <text class="modal-title">进入报销项目</text>
            <text class="modal-desc">输入邀请码或粘贴完整邀请链接。</text>
          </view>
          <button class="modal-close-icon" @click="inviteOpen = false">×</button>
        </view>
        <input v-model="draft" class="modal-input" maxlength="300" placeholder="输入 8 位邀请码或邀请链接" />
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="inviteOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="enterInvite">进入项目</button>
        </view>
      </view>
    </view>

    <view v-if="createOpen" class="v2-sheet-mask" @click="createOpen = false">
      <view class="v2-sheet create-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <text class="v2-sheet-title">新建报销项目</text>
            <text class="sheet-copy">建立项目、报销模板与队伍名单。</text>
          </view>
          <button class="v2-sheet-close" @click="createOpen = false">×</button>
        </view>
        <scroll-view scroll-y class="create-body">
          <text class="form-label">项目名称</text>
          <input v-model="form.name" class="modal-input" maxlength="40" placeholder="例如：电赛省赛报销" />
          <text class="form-label">关联竞赛</text>
          <input v-model="form.event" class="modal-input" maxlength="60" placeholder="选填" />
          <text class="form-label">报销模板</text>
          <ExpenseTemplateEditor v-model:preset="templatePreset" v-model:categories="customCategories" />
          <view class="roster-import">
            <button class="btn btn-ghost roster-btn" :loading="rosterLoading" @click="chooseRoster">
              {{ rosterLoading ? '识别中…' : '导入队伍名单 Excel' }}
            </button>
            <text class="roster-hint">自动处理合并单元格和不固定表头，识别后请预览核对。</text>
          </view>
          <view v-if="roster" class="roster-preview">
            <view class="roster-head">
              <text class="roster-file ellipsis">{{ roster.file_name }}</text>
              <view class="roster-head-meta">
                <StatusPill
                  :label="roster.source === 'ai' ? 'AI 识别' : '规则识别'"
                  :tone="roster.source === 'ai' ? 'blue' : 'green'"
                />
                <text class="roster-count">{{ roster.total_teams }} 队 · {{ roster.total_members }} 人</text>
              </view>
            </view>
            <view v-for="team in roster.teams.slice(0, 8)" :key="team.name" class="roster-row">
              <text class="roster-team">{{ team.name }}</text>
              <text class="roster-members ellipsis">{{ team.members.length ? team.members.join('、') : '暂无成员' }}</text>
            </view>
            <text v-if="roster.teams.length > 8" class="roster-hint">另有 {{ roster.teams.length - 8 }} 个队伍将一并导入</text>
          </view>
        </scroll-view>
        <view class="sheet-actions">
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
import StatusPill from '../../../components/StatusPill.vue';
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

/* v3 expense workspace */
.page-head { padding: 10rpx 2rpx 18rpx; }
.head-copy { min-width: 0; }
.eyebrow { display: block; color: #244f9e; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 40rpx; font-weight: 800; line-height: 1.25; }
.page-desc { display: block; margin-top: 10rpx; color: #687386; font-size: 22rpx; line-height: 1.6; }
.command-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx; margin-bottom: 14rpx; }
.command-card {
  min-height: 118rpx;
  margin: 0;
  padding: 18rpx;
  display: flex;
  align-items: center;
  gap: 14rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #ffffff;
  text-align: left;
}
.command-card::after { border: 0; }
.command-card.primary { border-color: #cdd9f2; background: #edf2ff; }
.command-mark {
  width: 48rpx;
  height: 48rpx;
  flex: 0 0 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11rpx;
  background: #2e63c8;
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 800;
}
.command-mark.neutral { background: #eef1f5; color: #586376; }
.command-copy { min-width: 0; flex: 1; }
.command-title { display: block; color: #172033; font-size: 24rpx; font-weight: 750; }
.command-note { display: block; margin-top: 4rpx; color: #687386; font-size: 18rpx; line-height: 1.4; }
.command-arrow { color: #8a94a3; font-size: 30rpx; }
.stats-grid { gap: 10rpx; margin-bottom: 14rpx; }
.stat {
  min-height: 92rpx;
  padding: 15rpx 17rpx;
  gap: 3rpx;
  border: 1rpx solid #e2e7ee;
  border-left: 0;
  border-radius: 12rpx;
  background: #ffffff;
}
.stat-num { color: #172033; font-size: 30rpx; }
.stat-num.accent-green { color: #126b58; }
.stat-num.accent-blue { color: #244f9e; }
.stat-label { color: #687386; font-size: 19rpx; }
.project-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 16rpx 0 14rpx; }
.project-tabs .v3-segment { min-height: 62rpx; }
.project-card { gap: 13rpx; padding: 20rpx; }
.project-head { align-items: flex-start; gap: 12rpx; }
.project-title-wrap { min-width: 0; flex: 1; display: flex; align-items: flex-start; gap: 12rpx; }
.project-mark {
  width: 48rpx;
  height: 48rpx;
  flex: 0 0 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11rpx;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 20rpx;
  font-weight: 800;
}
.project-mark.recent { background: #eef1f5; color: #586376; }
.project-title-copy { min-width: 0; flex: 1; }
.project-name { display: block; font-size: 27rpx; font-weight: 800; }
.project-event { margin-top: 4rpx; color: #687386; font-size: 20rpx; }
.project-meta { gap: 8rpx 18rpx; color: #687386; font-size: 19rpx; }
.project-meta .meta-highlight { color: #9d551c; }
.project-foot { margin-top: 2rpx; padding-top: 13rpx; border-top: 1rpx solid #edf0f4; }
.project-code-wrap { min-width: 0; display: flex; align-items: center; gap: 8rpx; }
.project-code-label { color: #8a94a3; font-size: 18rpx; }
.project-code { color: #244f9e; font-size: 19rpx; font-weight: 700; letter-spacing: 1rpx; }
.project-go { display: inline-flex; align-items: center; gap: 5rpx; color: #244f9e; font-size: 20rpx; }
.recent-actions { gap: 8rpx; }
.recent-actions .mini-btn { margin: 0; }
.login-tip { margin-top: 10rpx; padding: 18rpx 2rpx; }
.text-action { min-height: 56rpx; font-size: 21rpx; color: #244f9e; }
.text-action.danger { color: #a33a35; }
.modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; margin-bottom: 18rpx; }
.modal-head .modal-title { margin-bottom: 5rpx; text-align: left; }
.modal-desc { display: block; color: #687386; font-size: 20rpx; line-height: 1.5; }
.modal-close-icon {
  width: 56rpx;
  height: 56rpx;
  flex: 0 0 56rpx;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #eef1f5;
  color: #4f5a6c;
  font-size: 30rpx;
  line-height: 56rpx;
}
.modal-close-icon::after { border: 0; }
.create-sheet { max-height: 90vh; display: flex; flex-direction: column; }
.sheet-copy { display: block; margin-top: 5rpx; color: #687386; font-size: 20rpx; }
.create-body { max-height: 64vh; padding: 2rpx; }
.create-body .form-label { display: block; margin: 17rpx 2rpx 8rpx; }
.create-body .form-label:first-child { margin-top: 0; }
.create-body .modal-input { width: 100%; height: 82rpx; margin-bottom: 0; }
.roster-import { margin-top: 18rpx; }
.roster-btn { width: 100%; }
.roster-preview { margin-top: 12rpx; border-radius: 12rpx; border-color: #e2e7ee; background: #f6f8fb; }
.roster-head { align-items: flex-start; gap: 12rpx; }
.roster-count { color: #687386; font-size: 19rpx; }
.sheet-actions { display: flex; gap: 12rpx; margin-top: 16rpx; padding-top: 16rpx; border-top: 1rpx solid #edf0f4; }
.sheet-actions .modal-btn { flex: 1; margin: 0; }
</style>
