<script setup>
// 账号安全中心：实名 / 密码 / 邮箱 / 手机号 / 飞书 / GitHub 六张卡。
// 入口在「我的」页，与「退出登录」同级；未登录直接内嵌登录卡（同我的页口径）。
import { ref } from 'vue';
import { ShieldCheck } from '@lucide/vue';
import auth from '../../auth.js';
import AuthView from '../AuthView.vue';
import RealNameCard from './RealNameCard.vue';
import PasswordCard from './PasswordCard.vue';
import EmailCard from './EmailCard.vue';
import PhoneCard from './PhoneCard.vue';
import BindOauthCard from './BindOauthCard.vue';
import WebPageHeader from '../common/WebPageHeader.vue';

const pwCard = ref(null);
</script>

<template>
  <AuthView v-if="!auth.token" />

  <main v-else class="ac-page">
    <WebPageHeader
      :icon="ShieldCheck"
      eyebrow="ACCOUNT SECURITY"
      title="账号安全"
      description="管理实名认证、登录密码、邮箱、手机号与第三方账号绑定。"
      tone="blue"
      back-to="/me"
      back-label="返回我的"
    />

    <el-alert
      v-if="auth.user?.password_set === false"
      type="warning" show-icon :closable="false" class="ac-banner"
      title="你的账号当前使用系统初始密码，请尽快修改为本人密码。">
      <template #default>
        初始密码为系统统一发放，建议立即通过邮箱验证码修改。
        <el-button type="warning" size="small" style="margin-left:8px" @click="pwCard?.open()">立即修改</el-button>
      </template>
    </el-alert>

    <div class="ac-list">
      <RealNameCard />
      <PasswordCard ref="pwCard" />
      <EmailCard />
      <PhoneCard />
      <BindOauthCard platform="feishu" />
      <BindOauthCard platform="github" />
    </div>
  </main>
</template>

<style scoped>
.ac-page { padding: 22px 24px 56px; }
.ac-page :deep(.web-page-header), .ac-banner, .ac-list { max-width: 920px; margin-inline: auto; }
.ac-banner { margin-bottom: 16px; }
.ac-list { display: flex; flex-direction: column; gap: 14px; }
@media (max-width: 768px) {
  .ac-page { padding: 16px 14px 48px; }
}
</style>

<!-- 五张卡共用的卡片样式（.ac- 前缀，全局但不污染其他页面） -->
<style>
.ac-card {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 20px 22px;
  box-shadow: none;
  transition: border-color .16s ease;
  &:hover { border-color: color-mix(in srgb, var(--text-3) 25%, var(--border)); }
}
.ac-head { display: flex; align-items: center; gap: 15px; }
.ac-icon {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 44px;
  width: 44px; height: 44px; border-radius: 12px;
  color: var(--text); background: var(--surface-2); border: 1px solid var(--border);
}
.ac-titles { flex: 1; min-width: 0; }
.ac-titles h3 {
  margin: 0 0 5px; font-size: 17px; line-height: 1.3;
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  .el-tag { margin-left: 0 !important; }
}
.ac-desc { margin: 0; color: var(--text-2); font-size: 13px; line-height: 1.6; word-break: break-word; }
.ac-desc.mono { font-variant-numeric: tabular-nums; }
.ac-actions { display: flex; gap: 8px; flex-shrink: 0; }
.ac-actions .el-button { display: inline-flex; gap: 6px; }
.code-row { display: flex; gap: 8px; width: 100%; }
.oauth-bound {
  display: flex; align-items: center; gap: 10px; width: fit-content;
  margin-top: 12px; padding: 8px 12px 8px 8px;
  background: var(--surface-2); border: 1px solid var(--border); border-radius: 11px;
}
.oauth-info { display: flex; flex-direction: column; gap: 2px; }
.oauth-link { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; color: var(--primary); text-decoration: none; }
.ac-formtip { color: var(--text-3); font-size: 12px; margin: 8px 0 0; }
.pw-mode { margin-bottom: 4px; }
@media (max-width: 560px) {
  .ac-card { padding: 16px; border-radius: 14px; }
  .ac-head { flex-wrap: wrap; align-items: flex-start; gap: 12px; }
  .ac-icon { width: 40px; height: 40px; flex-basis: 40px; }
  .ac-titles { flex-basis: calc(100% - 52px); }
  .ac-actions { width: 100%; justify-content: flex-end; }
  .code-row { flex-direction: column; }
  .code-row .el-button { width: 100% !important; margin-left: 0; }
}
</style>
