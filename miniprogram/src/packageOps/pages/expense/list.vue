<template>
  <view class="page-wrap">
    <view class="hero">
      <text class="hero-kicker">费用报销整理</text>
      <text class="hero-title">建项目、认领姓名，各自上传票据</text>
      <text class="hero-desc">负责人预录队伍和名单；队员凭邀请码进入，只填自己名下的记录。支持五类费用、全项目统一支付、零散票据与附件归档。</text>
    </view>

    <view class="card enter-card">
      <text class="card-title">已有邀请码</text>
      <input v-model="draft" class="code-input" maxlength="300" placeholder="输入 8 位邀请码，或粘贴邀请链接" />
      <button class="btn btn-primary btn-block enter-btn" @click="enterCode">进入报销项目</button>
    </view>

    <view v-if="recent.length" class="card">
      <view class="card-head">
        <text class="card-title">最近进入</text>
        <text class="text-action danger" @click="clearRecent">清空</text>
      </view>
      <view v-for="r in recent" :key="r.code" class="recent-row" @click="goProject(r.code)">
        <view class="recent-main">
          <text class="recent-name">{{ r.name }}</text>
          <text class="recent-code">{{ r.code }}</text>
        </view>
        <text class="text-action" @click.stop="dropRecent(r.code)">移除</text>
      </view>
    </view>

    <view v-if="mine" class="card">
      <view class="card-head">
        <text class="card-title">我的报销项目</text>
        <button class="mini-primary" @click="openCreate">＋ 新建项目</button>
      </view>
      <EmptyState v-if="!list.length" icon="🧾" text="还没有报销项目，创建后即可邀请队员填报" compact />
      <view v-for="p in list" :key="p.id" class="project-row" @click="goProject(p.code)">
        <view class="project-main">
          <view class="project-title-line">
            <text class="project-name">{{ p.name }}</text>
            <text class="tag" :class="p.status === 'open' ? 'tag-green' : 'tag-gray'">{{ p.status === 'open' ? '收集中' : '已截止' }}</text>
          </view>
          <text v-if="p.event" class="project-event">{{ p.event }}</text>
          <text class="project-stats">{{ p.team_count }} 队 · {{ p.member_count }} 人（已认领 {{ p.claimed_count }}）· {{ p.row_count }} 条记录</text>
          <text class="project-code">邀请码 {{ p.code }}</text>
        </view>
        <view class="project-actions">
          <text class="text-action" @click.stop="goProject(p.code)">进入</text>
          <text class="text-action danger" @click.stop="remove(p)">删除</text>
        </view>
      </view>
    </view>

    <view v-else class="card login-card">
      <text class="card-title">想创建报销项目？</text>
      <text class="login-text">登录后可创建项目、管理队伍名单、导出汇总，也能随时看到自己的全部报销项目。</text>
      <button class="btn btn-primary btn-block" @click="goLogin">登录 / 注册</button>
    </view>

    <view v-if="createOpen" class="modal-mask" @click="createOpen = false">
      <view class="modal" @click.stop>
        <text class="modal-title">新建报销项目</text>
        <input v-model="form.name" class="modal-input" maxlength="40" placeholder="项目名称（必填，如：电赛省赛报销）" />
        <input v-model="form.event" class="modal-input" maxlength="60" placeholder="关联竞赛（选填）" />
        <view class="modal-actions">
          <button class="btn btn-ghost modal-btn" @click="createOpen = false">取消</button>
          <button class="btn btn-primary modal-btn" @click="submitCreate">创建</button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import auth from '../../../utils/auth.js';
import { confirm, toast, ensureLogin } from '../../../utils/guard.js';
import EmptyState from '../../../components/EmptyState.vue';

const list = ref([]);
const mine = ref(false);
const recent = ref([]);
const draft = ref('');
const createOpen = ref(false);
const form = reactive({ name: '', event: '' });

function loadRecent() {
  const old = uni.getStorageSync('expense_recent') || [];
  recent.value = Array.isArray(old) ? old.filter((x) => x && x.code).slice(0, 8) : [];
}

async function load() {
  loadRecent();
  mine.value = !!auth.token;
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
  const fromQuery = text.match(/(?:\?|&|^)code=([A-Za-z0-9]{8})(?:$|[&#])/i);
  const bare = text.match(/\b([A-Za-z0-9]{8})\b/);
  return (fromQuery ? fromQuery[1] : (bare ? bare[1] : '')).toUpperCase();
}

function enterCode() {
  const next = extractCode(draft.value);
  if (!next) return toast('没认出邀请码，请粘贴完整邀请链接或 8 位邀请码');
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
  createOpen.value = true;
}

async function submitCreate() {
  if (!form.name.trim()) return toast('请填写项目名称');
  try {
    const res = await api.expenseCreate({ name: form.name.trim(), event: form.event.trim() });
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

function clearRecent() {
  recent.value = [];
  uni.removeStorageSync('expense_recent');
}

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
</style>
