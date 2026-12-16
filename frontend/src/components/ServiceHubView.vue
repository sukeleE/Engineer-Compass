<script setup>
import { computed } from 'vue';
import {
  BookOpen,
  Building2,
  ChevronRight,
  FileArchive,
  Medal,
  ReceiptText,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  UserRoundCheck,
} from '@lucide/vue';
import auth from '../auth.js';

const services = [
  {
    to: '/booking',
    icon: Building2,
    tone: 'green',
    title: '资源预约',
    desc: '空间、物品、甘特排期、借用登记与审批',
  },
  {
    to: '/share',
    icon: FileArchive,
    tone: 'blue',
    title: '资源分享',
    desc: '项目文件、Gitee 仓库、文档与讨论',
  },
  {
    to: '/expense',
    icon: ReceiptText,
    tone: 'amber',
    title: '报销整理',
    desc: '队伍名单、票据归档、统计与导出',
  },
  {
    to: '/purchase',
    icon: ShoppingCart,
    tone: 'coral',
    title: '物料采购',
    desc: 'BOM 识别、申请审批、发票与金额统计',
  },
  {
    to: '/honor',
    icon: Medal,
    tone: 'amber',
    title: '荣誉墙',
    desc: '登记比赛奖状、成员和获奖信息',
  },
  {
    to: '/manual',
    icon: BookOpen,
    tone: 'slate',
    title: '使用说明书',
    desc: '完整功能说明、搜索、打印和导出',
  },
];

const signedIn = computed(() => !!auth.token);
const realNameReady = computed(() => !!auth.user?.real_name);
</script>

<template>
  <div class="service-hub">
    <section class="service-hub-head">
      <div>
        <span class="service-hub-kicker">SERVICE CENTER</span>
        <h1>服务</h1>
        <p>项目协作之外的资源、事务与公开内容入口。</p>
      </div>
      <div class="service-account" :class="{ ready: signedIn && realNameReady }">
        <UserRoundCheck :size="18" />
        <div>
          <strong>{{ signedIn ? (realNameReady ? '账号与实名已就绪' : '待完成实名认证') : '尚未登录' }}</strong>
          <span>{{ signedIn ? (auth.user?.real_name || '实名后可预约、采购和报销') : '登录后可用个人事务' }}</span>
        </div>
      </div>
    </section>

    <section class="service-section">
      <div class="service-section-head">
        <h2>事务与资源</h2>
        <span>6 个服务入口</span>
      </div>
      <div class="service-grid">
        <router-link
          v-for="item in services"
          :key="item.to"
          :to="item.to"
          class="service-card"
          :class="item.tone"
        >
          <span class="service-icon"><component :is="item.icon" :size="22" /></span>
          <span class="service-copy">
            <strong>{{ item.title }}</strong>
            <small>{{ item.desc }}</small>
          </span>
          <ChevronRight :size="18" class="service-arrow" />
        </router-link>
      </div>
    </section>

    <section class="service-section">
      <div class="service-section-head">
        <h2>客户端与账号</h2>
        <span>跨端使用</span>
      </div>
      <div class="service-compact-grid">
        <a class="service-compact" href="/api/app/download/latest.apk" download>
          <Smartphone :size="19" />
          <span><strong>Android App</strong><small>下载或覆盖升级最新版</small></span>
        </a>
        <router-link class="service-compact" to="/account-security">
          <ShieldCheck :size="19" />
          <span><strong>账号安全</strong><small>密码、邮箱、手机与第三方绑定</small></span>
        </router-link>
      </div>
    </section>
  </div>
</template>

<style scoped>
.service-hub {
  width: 100%;
  padding: 24px;
}
.service-hub-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--card-bg);
}
.service-hub-kicker {
  color: var(--text-3);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .08em;
}
.service-hub-head h1 {
  margin: 6px 0 4px;
  color: var(--text);
  font-size: 30px;
  line-height: 1.2;
}
.service-hub-head p {
  margin: 0;
  color: var(--text-2);
  font-size: 14px;
}
.service-account {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 230px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-3);
  color: var(--text-2);
}
.service-account.ready {
  border-color: color-mix(in srgb, #16836b 35%, var(--border));
  background: color-mix(in srgb, #16836b 8%, var(--card-bg));
  color: #16836b;
}
.service-account div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.service-account strong {
  color: var(--text);
  font-size: 13px;
}
.service-account span {
  color: var(--text-2);
  font-size: 11px;
}
.service-section {
  margin-top: 24px;
}
.service-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.service-section-head h2 {
  margin: 0;
  font-size: 18px;
}
.service-section-head span {
  color: var(--text-3);
  font-size: 12px;
}
.service-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.service-card {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 13px;
  padding: 17px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--card-bg);
  color: var(--text);
  text-decoration: none;
  transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease;
}
.service-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--primary) 35%, var(--border));
  box-shadow: 0 8px 22px rgba(23, 32, 51, .07);
}
.service-icon {
  display: flex;
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text-2);
}
.service-card.green .service-icon { background: #e8f5f0; color: #16836b; }
.service-card.blue .service-icon { background: #edf2ff; color: #244f9e; }
.service-card.amber .service-icon { background: #fff5e6; color: #9d551c; }
.service-card.coral .service-icon { background: #fff0ec; color: #b14d3d; }
.service-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4px;
}
.service-copy strong {
  font-size: 15px;
}
.service-copy small {
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.45;
}
.service-arrow {
  flex: 0 0 auto;
  color: var(--text-3);
}
.service-compact-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.service-compact {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card-bg);
  color: var(--text);
  text-decoration: none;
}
.service-compact > span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.service-compact strong { font-size: 13px; }
.service-compact small { color: var(--text-2); font-size: 11px; }
@media (max-width: 980px) {
  .service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
  .service-hub { padding: 16px 14px 104px; }
  .service-hub-head { align-items: stretch; flex-direction: column; padding: 20px 18px; }
  .service-account { min-width: 0; }
  .service-grid, .service-compact-grid { grid-template-columns: 1fr; }
}
</style>
