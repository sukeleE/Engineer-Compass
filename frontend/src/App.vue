<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import {
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileArchive,
  LayoutGrid,
  Medal,
  Palette,
  ReceiptText,
  ShieldCheck,
  ShoppingCart,
  Target,
  Trophy,
  UserRound,
  UsersRound,
} from '@lucide/vue';
import ToolDock from './components/ToolDock.vue';
import AppDownloadPromo from './components/AppDownloadPromo.vue';
import ImageViewer from './components/ImageViewer.vue';
import RealNameDialog from './components/account/RealNameDialog.vue';
import ReleaseNotesDialog from './components/ReleaseNotesDialog.vue';
import ThemeDialog from './components/ThemeDialog.vue';
import { syncThemeFromUser } from './utils/theme.js';
import { notificationState } from './utils/notificationStore.js';
import { getPendingWebRelease, markWebReleaseSeen } from './utils/releaseNotes.js';
import auth from './auth.js';
import { api } from './api.js';
import { realNameGate, closeGate } from './realNameGate.js';
import { canAdmin } from './utils/adminPerms.js';

const router = useRouter();
const route = useRoute();
const bare = computed(() => !!route.meta.bare);
const isLogin = computed(() => route.name === 'login');
const unread = computed(() => notificationState.counts.total || 0);
const sidebarCollapsed = ref(false);

const primaryNav = [
  { to: '/', label: '竞赛', caption: '时间轴与 AI 收录', icon: Trophy },
  { to: '/schedule', label: '计划', caption: '竞赛、学习与月历', icon: CalendarDays },
  { to: '/team', label: '协作', caption: '任务、考勤与团队', icon: UsersRound },
  { to: '/services', label: '服务', caption: '资源与日常事务', icon: LayoutGrid },
  { to: '/me', label: '我的', caption: '个人主页与设置', icon: UserRound },
];

const mobileNav = primaryNav.slice(0, 4);

const serviceNav = [
  { to: '/share', label: '资源分享', icon: FileArchive },
  { to: '/booking', label: '资源预约', icon: Building2 },
  { to: '/expense', label: '报销整理', icon: ReceiptText },
  { to: '/purchase', label: '物料采购', icon: ShoppingCart },
  { to: '/honor', label: '荣誉墙', icon: Medal },
  { to: '/manual', label: '使用说明', icon: BookOpen },
];

const adminNav = computed(() => {
  if (!auth.user?.is_admin) return [];
  const items = [];
  if (canAdmin('competition')) items.push({ to: '/admin', label: '竞赛审核', icon: ShieldCheck });
  items.push({ to: '/admin-console', label: '管理后台', icon: ShieldCheck });
  return items;
});

const routeTitles = {
  timeline: ['竞赛时间轴', '竞赛信息、时间节点与 AI 收录'],
  schedule: ['计划', '小组任务、备赛、学习与月历'],
  team: ['协作', '项目小组、任务推进与团队管理'],
  services: ['服务', '资源与个人事务统一入口'],
  share: ['资源分享', '开源项目与学习资料'],
  'share-post': ['资源分享', '项目详情'],
  'share-html-frame': ['文件预览', '安全隔离预览'],
  'user-projects': ['用户项目', '公开资源项目'],
  project: ['资源项目', '文件、说明与讨论'],
  'project-tree': ['资源项目', '目录浏览'],
  'project-blob': ['资源项目', '文件预览'],
  expense: ['报销整理', '项目台账与票据归档'],
  'expense-project': ['报销项目', '队伍、费用与统计'],
  'expense-guide': ['报销教程', '使用说明'],
  manual: ['使用说明书', '完整功能指南'],
  'manual-article': ['使用说明书', '功能文档'],
  'manual-print': ['打印说明书', '打印与 PDF'],
  purchase: ['物料采购', '采购申请、审批与发票'],
  'purchase-project': ['采购项目', '审批、统计与设置'],
  booking: ['资源预约', '资源大厅、项目与借用记录'],
  'booking-project': ['预约项目', '资源、甘特与审批'],
  'public-resource-use': ['资源使用', '扫码使用登记'],
  honor: ['荣誉墙', '比赛奖状与成果记录'],
  'ghost-share': ['秘密分享', '专属项目空间'],
  'ghost-share-post': ['秘密分享', '项目详情'],
  me: ['我的', '个人主页、内容与好友'],
  'account-security': ['账号安全', '密码、绑定与实名'],
  'user-profile': ['个人主页', '公开资料与计划'],
  login: ['登录', ''],
  admin: ['竞赛审核', 'AI 收录与数据维护'],
  'admin-console': ['管理后台', '用户、内容与系统管理'],
};

const currentTitle = computed(() => routeTitles[route.name]?.[0] || '工科竞赛助手');
const currentSubtitle = computed(() => routeTitles[route.name]?.[1] || 'Engineer-Compass');

function isNavActive(item) {
  if (item.to === '/') return route.path === '/';
  return route.path === item.to || route.path.startsWith(`${item.to}/`);
}

function isServiceActive(item) {
  if (route.path === item.to || route.path.startsWith(`${item.to}/`)) return true;
  if (item.to === '/share' && ['project', 'project-tree', 'project-blob', 'user-projects', 'share-post', 'ghost-share', 'ghost-share-post'].includes(route.name)) {
    return true;
  }
  if (item.to === '/booking' && ['booking-project', 'public-resource-use'].includes(route.name)) return true;
  if (item.to === '/expense' && ['expense-project', 'expense-guide'].includes(route.name)) return true;
  if (item.to === '/purchase' && route.name === 'purchase-project') return true;
  if (item.to === '/manual' && ['manual-article', 'manual-print'].includes(route.name)) return true;
  return false;
}

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value;
  try { localStorage.setItem('ec_web_sidebar_collapsed', sidebarCollapsed.value ? '1' : '0'); } catch { /* ignore */ }
}

function openMessageCenter() {
  window.dispatchEvent(new CustomEvent('ec-open-tool', { detail: { tool: 'msg' } }));
}

function onRealNameDone() {
  const to = realNameGate.pendingTo;
  closeGate();
  if (to && router.currentRoute.value.fullPath !== to) router.push(to);
}

// 全局公告
const announce = ref(null);
const announceHidden = ref(false);
const announcePopup = ref(false);
const popupAckKey = (id) => `ec_announce_popup_ack_${id}`;
function popupAcked(id) {
  try { return !!localStorage.getItem(popupAckKey(id)); } catch { return false; }
}
function ackAnnouncePopup() {
  try { if (announce.value?.id) localStorage.setItem(popupAckKey(announce.value.id), '1'); } catch { /* ignore */ }
  announcePopup.value = false;
  window.setTimeout(queueReleaseNotes, 220);
}

// 版本更新说明：公告弹窗优先，关闭后再展示本次版本更新，避免两个弹窗重叠
const releaseOpen = ref(false);
const pendingRelease = ref(null);
let releaseQueued = false;
function queueReleaseNotes() {
  if (releaseQueued) return;
  const release = getPendingWebRelease();
  if (!release) return;
  releaseQueued = true;
  pendingRelease.value = release;
  releaseOpen.value = true;
}

onMounted(async () => {
  let announcementPopupOpen = false;
  try {
    announce.value = await api.announcementLatest();
    if (announce.value?.popup && !popupAcked(announce.value.id)) {
      announcePopup.value = true;
      announcementPopupOpen = true;
    }
  } catch { /* 不影响页面 */ }
  if (!announcementPopupOpen) queueReleaseNotes();
});

// 初始密码提醒
const pwHidden = ref(false);
function goAccountSecurity() { router.push('/account-security'); }

// 幽灵模式
const applyGhostClass = (v) => {
  document.documentElement.classList.toggle('ghost-mode', !!v);
  syncThemeFromUser();
};
watch(() => auth.user?.is_ghost, applyGhostClass);
onMounted(() => applyGhostClass(auth.user?.is_ghost));

// 主题
watch(() => (auth.user ? JSON.stringify(auth.user.theme) : ''), () => syncThemeFromUser());
const themeDlg = ref(false);

// App 推荐
const APP_PROMO_HIDE_KEY = 'ec_app_promo_hidden_session';
const appPromoHidden = ref(false);
function hideAppPromo() {
  appPromoHidden.value = true;
  try { sessionStorage.setItem(APP_PROMO_HIDE_KEY, '1'); } catch { /* ignore */ }
}
onMounted(() => {
  try { appPromoHidden.value = sessionStorage.getItem(APP_PROMO_HIDE_KEY) === '1'; } catch { /* ignore */ }
  try { sidebarCollapsed.value = localStorage.getItem('ec_web_sidebar_collapsed') === '1'; } catch { /* ignore */ }
});
</script>

<template>
  <router-view v-if="bare" />

  <div v-else-if="isLogin" class="login-shell">
    <header class="login-brand">
      <span class="brand-mark"><Target :size="20" /></span>
      <div>
        <strong>工科竞赛助手</strong>
        <small>Engineer-Compass</small>
      </div>
    </header>
    <main class="login-content"><router-view /></main>
    <footer class="site-footer">
      <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">赣ICP备2026021386号-1</a>
      <span>·</span>
      <a href="https://beian.mps.gov.cn/#/query/webSearch?code=33041102000737" target="_blank" rel="noreferrer">浙公网安备33041102000737号</a>
    </footer>
  </div>

  <div v-else class="app-shell" :class="{ collapsed: sidebarCollapsed }">
    <aside class="app-sidebar">
      <div class="sidebar-head">
        <router-link to="/" class="sidebar-brand">
          <span class="brand-mark"><Target :size="20" /></span>
          <span class="brand-copy">
            <strong>工科竞赛助手</strong>
            <small>Engineer-Compass</small>
          </span>
        </router-link>
        <button type="button" class="sidebar-toggle" :title="sidebarCollapsed ? '展开导航' : '收起导航'" @click="toggleSidebar">
          <ChevronRight v-if="sidebarCollapsed" :size="17" />
          <ChevronLeft v-else :size="17" />
        </button>
      </div>

      <nav class="sidebar-nav" aria-label="主导航">
        <router-link
          v-for="item in primaryNav"
          :key="item.to"
          :to="item.to"
          class="sidebar-link"
          :class="{ active: isNavActive(item) }"
        >
          <component :is="item.icon" :size="19" />
          <span class="sidebar-label">
            <strong>{{ item.label }}</strong>
            <small>{{ item.caption }}</small>
          </span>
        </router-link>
      </nav>

      <div class="sidebar-section">
        <span class="sidebar-section-title">快捷服务</span>
        <router-link
          v-for="item in serviceNav"
          :key="item.to"
          :to="item.to"
          class="sidebar-service"
          :class="{ active: isServiceActive(item) }"
        >
          <component :is="item.icon" :size="17" />
          <span>{{ item.label }}</span>
        </router-link>
      </div>

      <div v-if="adminNav.length" class="sidebar-section">
        <span class="sidebar-section-title">管理</span>
        <router-link
          v-for="item in adminNav"
          :key="item.to"
          :to="item.to"
          class="sidebar-service"
          :class="{ active: isServiceActive(item) }"
        >
          <component :is="item.icon" :size="17" />
          <span>{{ item.label }}</span>
        </router-link>
      </div>

      <div class="sidebar-foot">
        <button type="button" class="sidebar-theme" title="个性化主题" @click="themeDlg = true">
          <Palette :size="17" />
          <span>外观与主题</span>
        </button>
      </div>
    </aside>

    <div class="app-main">
      <header class="app-topbar">
        <div class="topbar-context">
          <strong>{{ currentTitle }}</strong>
          <span>{{ currentSubtitle }}</span>
        </div>
        <div class="topbar-actions">
          <button type="button" class="top-icon-button" title="主题" @click="themeDlg = true">
            <Palette :size="18" />
          </button>
          <button type="button" class="top-icon-button" title="消息中心" @click="openMessageCenter">
            <Bell :size="18" />
            <span v-if="unread" class="top-badge">{{ unread > 99 ? '99+' : unread }}</span>
          </button>
          <router-link to="/me" class="top-user">
            <span class="top-avatar">
              <img v-if="auth.user?.avatar" :src="auth.user.avatar" alt="" />
              <template v-else>{{ auth.user?.nickname?.charAt(0) || auth.user?.username?.charAt(0) || '登' }}</template>
            </span>
            <span class="top-user-name">{{ auth.user?.nickname || auth.user?.username || '登录' }}</span>
          </router-link>
        </div>
      </header>

      <div v-if="announce && !announceHidden" class="app-alert announce-bar" :title="announce.content">
        <b>{{ announce.title }}</b>
        <span>{{ announce.content }}</span>
        <button type="button" aria-label="关闭公告" @click="announceHidden = true">×</button>
      </div>
      <div v-if="auth.token && auth.user?.password_set === false && !pwHidden" class="app-alert pw-bar">
        <b>账号仍在使用初始密码</b>
        <span>请尽快通过邮箱验证码修改密码。</span>
        <button type="button" class="pw-action" @click="goAccountSecurity">去设置</button>
        <button type="button" aria-label="关闭提醒" @click="pwHidden = true">×</button>
      </div>
      <AppDownloadPromo
        v-if="!appPromoHidden"
        compact
        dismissible
        @close="hideAppPromo"
      />

      <main class="app-content">
        <router-view />
      </main>

      <footer class="site-footer">
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">赣ICP备2026021386号-1</a>
        <span>·</span>
        <a class="police-beian" href="https://beian.mps.gov.cn/#/query/webSearch?code=33041102000737" target="_blank" rel="noreferrer">
          <img src="/beian-police.png" alt="" />浙公网安备33041102000737号
        </a>
        <span>·</span>
        <router-link to="/manual">使用说明书</router-link>
      </footer>
    </div>

    <nav class="mobile-tabbar" aria-label="移动端导航">
      <router-link
        v-for="item in mobileNav"
        :key="item.to"
        :to="item.to"
        :class="{ active: isNavActive(item) }"
      >
        <component :is="item.icon" :size="20" />
        <span>{{ item.label }}</span>
      </router-link>
    </nav>

    <ToolDock />
  </div>

  <el-dialog
    v-model="announcePopup"
    class="announce-popup-dlg"
    width="440px"
    align-center
    :close-on-click-modal="false"
    @close="ackAnnouncePopup"
  >
    <template #header>
      <div class="ap-head"><strong>{{ announce?.title }}</strong></div>
    </template>
    <div class="ap-body">{{ announce?.content }}</div>
    <template #footer>
      <el-button type="primary" class="ap-btn" @click="ackAnnouncePopup">我知道了</el-button>
    </template>
  </el-dialog>

  <ReleaseNotesDialog
    v-model="releaseOpen"
    :release="pendingRelease"
    @seen="markWebReleaseSeen"
  />
  <ThemeDialog v-if="!bare" v-model="themeDlg" />
  <ImageViewer />
  <RealNameDialog :model-value="realNameGate.open" @done="onRealNameDone" />
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  background: var(--web-bg);
  color: var(--text);
}
.app-sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 60;
  display: flex;
  width: 236px;
  flex-direction: column;
  box-sizing: border-box;
  padding: 18px 14px 14px;
  border-right: 1px solid var(--border);
  background: var(--card-bg);
  transition: width .18s ease;
}
.sidebar-head { display: flex; align-items: center; gap: 8px; padding: 0 4px 18px; }
.sidebar-brand { display: flex; min-width: 0; flex: 1; align-items: center; gap: 10px; color: inherit; text-decoration: none; }
.brand-mark {
  display: inline-flex; width: 38px; height: 38px; flex: 0 0 38px; align-items: center; justify-content: center;
  border-radius: var(--ui-radius-lg, 12px); background: #172033; color: #fff;
}
.brand-copy { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.brand-copy strong { font-size: 15px; white-space: nowrap; }
.brand-copy small { color: var(--text-3); font-size: 10px; white-space: nowrap; }
.sidebar-toggle {
  display: inline-flex; width: 28px; height: 28px; flex: 0 0 28px; align-items: center; justify-content: center;
  border: 1px solid var(--border); border-radius: var(--ui-radius-sm, 8px); background: var(--surface-3); color: var(--text-2); cursor: pointer;
}
.sidebar-nav { display: flex; flex-direction: column; gap: 4px; }
.sidebar-link {
  display: flex; min-height: 50px; align-items: center; gap: 11px; padding: 7px 10px; border-radius: var(--ui-radius-lg, 12px);
  color: var(--text-2); text-decoration: none; transition: background .15s, color .15s;
}
.sidebar-link:hover { background: var(--surface-3); color: var(--text); }
.sidebar-link.active { background: #172033; color: #fff; }
.sidebar-label { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.sidebar-label strong { font-size: 14px; }
.sidebar-label small { color: inherit; opacity: .65; font-size: 10px; }
.sidebar-section { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border); }
.sidebar-section-title { display: block; padding: 0 9px 7px; color: var(--text-3); font-size: 10px; font-weight: 750; letter-spacing: .08em; }
.sidebar-service {
  display: flex; min-height: 36px; align-items: center; gap: 9px; padding: 0 9px; border-radius: var(--ui-radius-sm, 8px);
  color: var(--text-2); text-decoration: none; font-size: 12.5px;
}
.sidebar-service:hover, .sidebar-service.active { background: var(--surface-3); color: var(--text); }
.sidebar-service.active { font-weight: 700; }
.sidebar-foot { margin-top: auto; padding-top: 14px; border-top: 1px solid var(--border); }
.sidebar-theme {
  display: flex; width: 100%; height: 38px; align-items: center; gap: 9px; padding: 0 10px;
  border: 0; border-radius: var(--ui-radius-md, 10px); background: transparent; color: var(--text-2); font: inherit; font-size: 12.5px; cursor: pointer;
}
.sidebar-theme:hover { background: var(--surface-3); color: var(--text); }
.app-main { min-width: 0; width: calc(100% - 236px); min-height: 100vh; margin-left: 236px; }
.app-topbar {
  position: sticky; top: 0; z-index: 50; display: flex; height: 64px; align-items: center; justify-content: space-between; gap: 18px;
  padding: 0 24px; border-bottom: 1px solid var(--border); background: color-mix(in srgb, var(--card-bg) 94%, transparent);
  backdrop-filter: blur(12px);
}
.topbar-context { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.topbar-context strong { font-size: 17px; line-height: 1.3; }
.topbar-context span { overflow: hidden; color: var(--text-3); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.topbar-actions { display: flex; align-items: center; gap: 8px; }
.top-icon-button {
  position: relative; display: inline-flex; width: 36px; height: 36px; align-items: center; justify-content: center;
  border: 1px solid var(--border); border-radius: var(--ui-radius-md, 10px); background: var(--card-bg); color: var(--text-2); cursor: pointer;
}
.top-icon-button:hover { color: var(--text); border-color: var(--border-2); }
.top-badge {
  position: absolute; top: -5px; right: -5px; min-width: 17px; height: 17px; padding: 0 4px; box-sizing: border-box;
  border: 2px solid var(--card-bg); border-radius: 999px; background: #c64b45; color: #fff; font-size: 9px; line-height: 13px; text-align: center;
}
.top-user {
  display: inline-flex; height: 38px; align-items: center; gap: 7px; padding: 3px 11px 3px 3px;
  border: 1px solid var(--border); border-radius: 999px; color: var(--text); text-decoration: none;
}
.top-avatar {
  display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; overflow: hidden;
  border-radius: 50%; background: #172033; color: #fff; font-size: 12px; font-weight: 750;
}
.top-avatar img { width: 100%; height: 100%; object-fit: cover; }
.top-user-name { max-width: 84px; overflow: hidden; font-size: 12px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.app-alert {
  display: flex; min-height: 38px; align-items: center; gap: 9px; padding: 7px 20px; box-sizing: border-box;
  font-size: 12px;
}
.app-alert span { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.app-alert button { border: 0; background: transparent; color: inherit; cursor: pointer; }
.announce-bar { background: #172033; color: #fff; }
.announce-bar b { font-size: 12px; white-space: nowrap; }
.announce-bar span { opacity: .72; }
.announce-bar button { width: 26px; height: 26px; border-radius: 7px; color: inherit; font-size: 17px; }
.announce-bar button:hover { background: rgba(255,255,255,.12); }
.pw-bar { background: #fff3d6; color: #8a5312; border-bottom: 1px solid #f1dfb8; }
.pw-bar span { opacity: .82; }
.pw-action { padding: 4px 10px; border-radius: 7px !important; background: #9d551c !important; color: #fff !important; font-size: 11px; }
.app-content { min-height: calc(100vh - 154px); }
.site-footer {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 7px;
  padding: 18px 16px 24px; color: var(--text-3); font-size: 11px;
}
.site-footer a { color: inherit; text-decoration: none; }
.site-footer a:hover { color: var(--primary); }
.police-beian { display: inline-flex; align-items: center; gap: 4px; }
.police-beian img { width: 13px; height: 15px; object-fit: contain; }
.mobile-tabbar { display: none; }
.app-shell :deep(.app-download-promo.compact) {
  margin: 16px 24px 0;
  padding: 12px 44px 12px 16px;
  border-radius: var(--ui-radius-lg, 12px);
}
.app-shell :deep(.app-download-promo.compact .app-download-copy h2) { font-size: 14px; }
.app-shell :deep(.app-download-promo.compact .app-download-copy p) { display: none; }
.app-shell :deep(.app-download-promo.compact .app-download-action) { flex-basis: 176px; }
.app-shell :deep(.app-download-promo.compact .app-download-action small) { display: none; }
.app-shell.collapsed .app-sidebar { width: 72px; padding-inline: 10px; }
.app-shell.collapsed .app-main { width: calc(100% - 72px); margin-left: 72px; }
.app-shell.collapsed .brand-copy,
.app-shell.collapsed .sidebar-label,
.app-shell.collapsed .sidebar-section-title,
.app-shell.collapsed .sidebar-service span,
.app-shell.collapsed .sidebar-theme span { display: none; }
.app-shell.collapsed .sidebar-head { flex-direction: column; }
.app-shell.collapsed .sidebar-brand { flex: 0 0 auto; }
.app-shell.collapsed .sidebar-link { justify-content: center; padding-inline: 0; }
.app-shell.collapsed .sidebar-service { justify-content: center; padding-inline: 0; }
.app-shell.collapsed .sidebar-theme { justify-content: center; padding-inline: 0; }
.login-shell {
  min-height: 100vh; box-sizing: border-box; padding: 22px; background: var(--web-bg, #f4f6f9);
}
.login-brand { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 8px 0 22px; }
.login-brand div { display: flex; flex-direction: column; gap: 2px; }
.login-brand strong { font-size: 17px; }
.login-brand small { color: var(--text-3); font-size: 11px; }
.login-content { width: 100%; }
@media (max-width: 1100px) and (min-width: 769px) {
  .app-sidebar { width: 72px; padding-inline: 10px; }
  .app-main { width: calc(100% - 72px); margin-left: 72px; }
  .brand-copy, .sidebar-label, .sidebar-section-title, .sidebar-service span, .sidebar-theme span { display: none; }
  .sidebar-head { flex-direction: column; }
  .sidebar-link, .sidebar-service, .sidebar-theme { justify-content: center; padding-inline: 0; }
  .sidebar-toggle { display: none; }
}
@media (max-width: 768px) {
  .app-sidebar { display: none; }
  .app-main { width: 100%; margin-left: 0; padding-bottom: 72px; }
  .app-topbar { height: 58px; padding: 0 14px; }
  .topbar-context span { display: none; }
  .topbar-context strong { font-size: 18px; }
  .top-icon-button { width: 34px; height: 34px; }
  .top-user { padding-right: 3px; }
  .top-user-name { display: none; }
  .app-alert { padding-inline: 14px; }
  .announce-bar b { max-width: 36vw; overflow: hidden; text-overflow: ellipsis; }
  .app-shell :deep(.app-download-promo.compact) {
    flex-direction: row;
    align-items: center;
    gap: 10px;
    margin: 12px 14px 0;
    padding: 11px 38px 11px 12px;
  }
  .app-shell :deep(.app-download-promo.compact .app-download-icon) { width: 36px; height: 36px; flex-basis: 36px; }
  .app-shell :deep(.app-download-promo.compact .app-download-action) { flex-basis: 110px; }
  .app-shell :deep(.app-download-promo.compact .app-download-button) { min-height: 34px; padding: 0 8px; font-size: 11px; }
  .mobile-tabbar {
    position: fixed; inset: auto 0 0; z-index: 70; display: grid; grid-template-columns: repeat(4, 1fr);
    padding: 5px 4px calc(5px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--border);
    background: color-mix(in srgb, var(--card-bg) 96%, transparent); backdrop-filter: blur(12px);
  }
  .mobile-tabbar a {
    display: flex; min-width: 0; flex-direction: column; align-items: center; gap: 2px; padding: 4px 0;
    color: var(--text-2); font-size: 10px; text-decoration: none;
  }
  .mobile-tabbar a.active { color: #172033; font-weight: 750; }
  .site-footer { padding-bottom: 16px; }
}
@media (max-width: 420px) {
  .app-shell :deep(.app-download-promo.compact) {
    gap: 8px;
    padding-right: 34px;
  }
  .app-shell :deep(.app-download-promo.compact .app-download-icon) { width: 32px; height: 32px; flex-basis: 32px; }
  .app-shell :deep(.app-download-promo.compact .app-download-main) { align-items: flex-start; gap: 8px; }
  .app-shell :deep(.app-download-promo.compact .app-download-kicker) { display: none; }
  .app-shell :deep(.app-download-promo.compact .app-download-copy h2) {
    margin-top: 0;
    font-size: 13px;
    line-height: 1.35;
  }
  .app-shell :deep(.app-download-promo.compact .app-download-action) { flex-basis: 94px; }
  .app-shell :deep(.app-download-promo.compact .app-download-button) {
    min-height: 36px;
    padding: 0 7px;
    font-size: 10.5px;
    text-align: center;
  }
  .app-shell :deep(.app-download-promo.compact .app-download-button-os) { display: none; }
}
</style>

<style>
.editor-dlg.el-dialog {
  height: 640px;
  max-height: calc(100vh - 40px);
  display: flex;
  flex-direction: column;
}
.editor-dlg .el-dialog__header { flex-shrink: 0; }
.editor-dlg .el-dialog__body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: auto; }
.editor-dlg .el-dialog__footer { flex-shrink: 0; }
.announce-popup-dlg { border-radius: 14px; overflow: hidden; max-width: 92vw; }
.announce-popup-dlg .el-dialog__header { margin: 0; padding: 16px 20px; background: #172033; }
.announce-popup-dlg .el-dialog__headerbtn { top: 16px; right: 18px; z-index: 2; }
.announce-popup-dlg .el-dialog__headerbtn .el-dialog__close { color: #fff; }
.announce-popup-dlg .ap-head { padding-right: 24px; color: #fff; font-size: 16px; }
.announce-popup-dlg .el-dialog__body { padding: 18px 20px 4px; }
.announce-popup-dlg .ap-body {
  max-height: 50vh; overflow-y: auto; color: var(--text); font-size: 14px; line-height: 1.75;
  white-space: pre-wrap; word-break: break-word;
}
.announce-popup-dlg .el-dialog__footer { padding: 14px 20px 20px; text-align: center; }
.announce-popup-dlg .ap-btn { width: 100%; }
</style>
