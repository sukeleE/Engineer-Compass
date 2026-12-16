<template>
  <view class="v2-page login-page">
    <view v-if="mockMode" class="mock-banner">
      当前为开发联调模式，微信登录凭证将以测试方式交换，仅限非生产环境。
    </view>

    <view class="card hero">
      <image class="logo" src="/static/app-icons/icon-96.png" mode="aspectFill" />
      <view class="title">工科竞赛助手</view>
      <view class="subtitle">竞赛选择、备赛计划与团队协作</view>
    </view>

    <!-- 1. App 使用邮箱登录；小程序使用微信登录 -->
    <template v-if="step === 'welcome'">
      <view v-if="previewLoginEnabled" class="card preview-login-card">
        <view class="preview-login-head">
          <view class="preview-login-mark">预览</view>
          <view>
            <view class="preview-login-title">本地演示账号</view>
            <view class="preview-login-sub">包含计划、笔记、小组、采购、预约和报销示例数据</view>
          </view>
        </view>
        <button class="btn btn-primary btn-block" @click="previewLogin">一键预览登录</button>
        <view class="preview-login-tip">仅在 localhost 预览环境显示，不会进入正式安装包。</view>
      </view>

      <!-- #ifdef APP-PLUS -->
      <view class="card bind-panel">
        <view class="panel-title">登录工科竞赛助手</view>
        <view class="bind-tip">App 使用邮箱账号登录，游客也可以先浏览竞赛。</view>
        <view class="mode-seg">
          <view class="mode-item" :class="{ active: appLoginMode === 'password' }" @click="appLoginMode = 'password'">邮箱密码</view>
          <view class="mode-item" :class="{ active: appLoginMode === 'email-code' }" @click="appLoginMode = 'email-code'">验证码</view>
        </view>
        <template v-if="appLoginMode === 'password'">
          <input v-model="form.account" class="field" placeholder="邮箱或用户名" />
          <input v-model="form.password" class="field" placeholder="密码" password />
        </template>
        <template v-else>
          <input v-model="form.email" class="field" placeholder="邮箱地址" />
          <view class="code-row">
            <input v-model="form.code" class="field code-field" placeholder="6 位邮箱验证码" type="number" maxlength="6" />
            <button class="btn btn-outline code-btn" :disabled="cooldown > 0" @click="sendCode">{{ cooldown > 0 ? cooldown + 's' : '获取验证码' }}</button>
          </view>
          <view class="tips-line">未注册邮箱将自动创建账号</view>
        </template>
        <button class="btn btn-primary btn-block" :disabled="submitting" @click="appLogin">
          {{ submitting ? '登录中…' : '登录' }}
        </button>
        <button class="btn btn-outline btn-block choice-gap" @click="step = 'app-register'">
          注册新账号
        </button>
        <view v-if="loginError" class="login-error">
          <text class="login-error-title">登录未完成</text>
          <text class="login-error-text">{{ loginError }}</text>
        </view>
      </view>
      <!-- #endif -->

      <!-- #ifndef APP-PLUS -->
      <button class="btn btn-primary btn-block" :disabled="busy" @click="startWechat">
        {{ busy ? '正在调起微信…' : '微信一键登录' }}
      </button>
      <view class="tips-line">首次使用会在微信登录后引导绑定或创建账号</view>
      <view v-if="loginError" class="login-error">
        <text class="login-error-title">微信登录未完成</text>
        <text class="login-error-text">{{ loginError }}</text>
        <button class="btn btn-outline btn-block retry-login" :disabled="busy" @click="startWechat">
          {{ busy ? '正在重试…' : '重新尝试一键登录' }}
        </button>
      </view>
      <!-- #endif -->
    </template>

    <!-- 2. 微信已授权：先问是否有邮箱账号 -->
    <view v-else-if="step === 'choose'" class="card bind-panel">
      <view class="panel-title">微信已授权</view>
      <view class="bind-tip">你之前用邮箱注册过工科竞赛助手吗？</view>
      <button class="btn btn-primary btn-block" :disabled="busy" @click="step = 'bind'">有，绑定已有邮箱账号</button>
      <button class="btn btn-outline btn-block choice-gap" :disabled="busy" @click="step = 'register'">没有，创建新账号</button>
      <view class="refresh-ticket" @click="refreshTicket">不是我的微信？重新登录</view>
    </view>

    <!-- 3a. 绑定已有邮箱账号 -->
    <view v-else-if="step === 'bind'" class="card bind-panel">
      <view class="panel-title">绑定已有邮箱账号</view>
      <view class="bind-tip">绑定后网页版和小程序共用同一账号</view>
      <view class="mode-seg">
        <view class="mode-item" :class="{ active: bindMode === 'password' }" @click="bindMode = 'password'">邮箱密码</view>
        <view class="mode-item" :class="{ active: bindMode === 'email-code' }" @click="bindMode = 'email-code'">邮箱验证码</view>
      </view>
      <template v-if="bindMode === 'password'">
        <input v-model="form.account" class="field" placeholder="邮箱 / 用户名" />
        <input v-model="form.password" class="field" placeholder="密码" password />
      </template>
      <template v-else>
        <input v-model="form.email" class="field" placeholder="已注册邮箱" />
        <view class="code-row">
          <input v-model="form.code" class="field code-field" placeholder="6 位邮箱验证码" type="number" maxlength="6" />
          <button class="btn btn-outline code-btn" :disabled="cooldown > 0" @click="sendCode">{{ cooldown > 0 ? cooldown + 's' : '获取验证码' }}</button>
        </view>
      </template>
      <button class="btn btn-primary btn-block" :disabled="submitting" @click="submitBind">
        {{ submitting ? '绑定中…' : '绑定并登录' }}
      </button>
      <view class="back-link" @click="backToChoose">
        <text class="app-chevron left sm"></text>
        <text>返回上一步</text>
      </view>
    </view>

    <!-- 3b. App 邮箱注册 -->
    <view v-else-if="step === 'app-register'" class="card bind-panel">
      <view class="panel-title">创建邮箱账号</view>
      <view class="bind-tip">注册后可在 App 和网页端共用同一账号与备赛计划。</view>
      <view class="form-label">邮箱（必填）</view>
      <input v-model="form.email" class="field" placeholder="you@example.com" />
      <view class="form-label">昵称（选填）</view>
      <input v-model="form.nickname" class="field" placeholder="默认使用邮箱前缀" maxlength="20" />
      <view class="form-label">密码（必填）</view>
      <input v-model="form.password" class="field" placeholder="至少 6 位" password />
      <button class="btn btn-primary btn-block" :disabled="submitting" @click="appRegister">
        {{ submitting ? '创建中…' : '创建账号并登录' }}
      </button>
      <view class="back-link" @click="step = 'welcome'">
        <text class="app-chevron left sm"></text>
        <text>返回登录</text>
      </view>
    </view>

    <!-- 3c. 微信注册 + 实名 / 联系方式 -->
    <view v-else class="card bind-panel">
      <view class="panel-title">创建新账号</view>
      <view class="bind-tip">邮箱用于网页版登录；实名与联系方式用于资源预约、报销等功能</view>

      <view class="form-label">邮箱（必填）</view>
      <input v-model="form.email" class="field" placeholder="用于网页版登录" />
      <view class="form-label">昵称（选填）</view>
      <input v-model="form.nickname" class="field" placeholder="默认取邮箱前缀" maxlength="20" />
      <view class="form-label">密码（选填）</view>
      <input v-model="form.password" class="field" placeholder="不填将使用初始密码" password />

      <view class="form-divider">实名与联系方式</view>
      <view class="form-label">真实姓名（必填）</view>
      <input v-model="form.real_name" class="field" placeholder="2-20 个汉字/字母" maxlength="20" />
      <view v-if="realNameError" class="field-error">{{ realNameError }}</view>
      <view class="form-label">学号（必填）</view>
      <input v-model="form.student_no" class="field" placeholder="4-20 位数字" type="number" maxlength="20" />
      <view v-if="studentNoError" class="field-error">{{ studentNoError }}</view>
      <view class="form-label">手机号（选填）</view>
      <input v-model="form.phone" class="field" placeholder="11 位大陆手机号" type="number" maxlength="11" />
      <view v-if="phoneError" class="field-error">{{ phoneError }}</view>

      <button class="btn btn-primary btn-block" :disabled="submitting" @click="submitRegister">
        {{ submitting ? '创建中…' : '创建账号并登录' }}
      </button>
      <view class="back-link" @click="backToChoose">
        <text class="app-chevron left sm"></text>
        <text>返回上一步</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { api } from '../../utils/api.js';
import { loginWithWechat, bindAndLogin } from '../../utils/wechat.js';
import { navigateAfterLogin } from '../../utils/request.js';
import { patchUser, setAuth } from '../../utils/auth.js';
import {
  loginAsPreview,
  loginAsTeamPreview,
  previewLoginEnabled,
  teamPreviewLoginEnabled,
} from '../../utils/previewAuth.js';

const step = ref('welcome'); // welcome | choose | bind | register | app-register
const busy = ref(false);
const submitting = ref(false);
const bindTicket = ref('');
const bindMode = ref('password');
const appLoginMode = ref('password');
const mockMode = ref(false);
const loginError = ref('');
const cooldown = ref(0);
const redirect = ref('');
const realNameError = ref('');
const studentNoError = ref('');
const phoneError = ref('');
const form = reactive({
  account: '', email: '', password: '', code: '', nickname: '',
  real_name: '', student_no: '', phone: '',
});

async function startWechat() {
  loginError.value = '';
  busy.value = true;
  try {
    await loginWithWechat();
    uni.showToast({ title: '登录成功', icon: 'success' });
    setTimeout(() => navigateAfterLogin(redirect.value), 500);
  } catch (e) {
    if (e.needBind) {
      bindTicket.value = e.bindTicket;
      mockMode.value = !!e.mock;
      step.value = 'choose';
    } else {
      loginError.value = String(e.message || '微信登录失败') + (e.hint ? '。' + e.hint : '');
    }
  } finally {
    busy.value = false;
  }
}

function previewLogin() {
  loginError.value = '';
  try {
    const user = loginAsPreview();
    uni.showToast({ title: '已进入预览模式', icon: 'success' });
    const target = redirect.value && !redirect.value.startsWith('/pages/login/main')
      ? redirect.value
      : '';
    setTimeout(() => navigateAfterLogin(target), 350);
    return user;
  } catch (error) {
    loginError.value = error.message || '预览登录不可用';
  }
}

function backToChoose() {
  realNameError.value = '';
  studentNoError.value = '';
  phoneError.value = '';
  step.value = 'choose';
}

function refreshTicket() {
  bindTicket.value = '';
  step.value = 'welcome';
  loginError.value = '';
  startWechat();
}

async function sendCode() {
  const email = form.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return uni.showToast({ title: '请输入正确的邮箱', icon: 'none' });
  await api.sendCode(email, 'login');
  uni.showToast({ title: '验证码已发送', icon: 'success' });
  cooldown.value = 60;
  const timer = setInterval(() => {
    cooldown.value -= 1;
    if (cooldown.value <= 0) clearInterval(timer);
  }, 1000);
}

async function appLogin() {
  loginError.value = '';
  const account = form.account.trim();
  const email = form.email.trim();
  if (appLoginMode.value === 'password') {
    if (!account || !form.password) {
      loginError.value = '请输入邮箱账号和密码';
      return;
    }
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !form.code.trim()) {
    loginError.value = '请输入有效邮箱和验证码';
    return;
  }

  submitting.value = true;
  try {
    const result = appLoginMode.value === 'password'
      ? await api.login({ email: account, password: form.password })
      : await api.emailLogin(email, form.code.trim());
    setAuth(result.token, result.user);
    uni.showToast({ title: '登录成功', icon: 'success' });
    setTimeout(() => navigateAfterLogin(redirect.value), 450);
  } catch (error) {
    loginError.value = String(error.message || '登录失败，请稍后重试');
  } finally {
    submitting.value = false;
  }
}

async function appRegister() {
  loginError.value = '';
  const email = form.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    loginError.value = '请输入正确的邮箱';
    return;
  }
  if (String(form.password || '').length < 6) {
    loginError.value = '密码至少 6 位';
    return;
  }

  submitting.value = true;
  try {
    const result = await api.register({
      email,
      password: form.password,
      nickname: form.nickname.trim(),
    });
    setAuth(result.token, result.user);
    uni.showToast({ title: '账号已创建', icon: 'success' });
    setTimeout(() => navigateAfterLogin(redirect.value), 550);
  } catch (error) {
    loginError.value = String(error.message || '注册失败，请稍后重试');
  } finally {
    submitting.value = false;
  }
}

async function submitBind() {
  if (!bindTicket.value) return uni.showToast({ title: '请先微信登录获取票据', icon: 'none' });
  let payload;
  if (bindMode.value === 'password') {
    if (!form.account.trim() || !form.password) return uni.showToast({ title: '请输入账号和密码', icon: 'none' });
    payload = { mode: 'password', username: form.account.trim(), password: form.password };
  } else {
    if (!form.email.trim() || !form.code.trim()) return uni.showToast({ title: '请输入邮箱和验证码', icon: 'none' });
    payload = { mode: 'email-code', email: form.email.trim(), code: form.code.trim() };
  }
  submitting.value = true;
  try {
    await bindAndLogin(bindTicket.value, payload);
    uni.showToast({ title: '绑定成功', icon: 'success' });
    setTimeout(() => navigateAfterLogin(redirect.value), 500);
  } catch (e) {
    if (e.status === 400 && String(e.message).includes('票据')) {
      bindTicket.value = '';
      step.value = 'welcome';
    }
  } finally {
    submitting.value = false;
  }
}

function normName(v) {
  return String(v == null ? '' : v).trim().replace(/\s+/g, ' ');
}
function validateRealName(v) {
  const s = normName(v);
  const len = Array.from(s).length;
  if (len < 2 || len > 20) return '姓名长度需为 2-20 个字符';
  if (!/^[一-龥A-Za-z][一-龥A-Za-z·•.\s]{0,18}[一-龥A-Za-z.]$/.test(s)) return '姓名仅支持汉字、英文字母、空格和间隔号（·）';
  if ((s.match(/[一-龥A-Za-z]/g) || []).length < 2) return '姓名不能为纯数字、纯符号或单字';
  return '';
}

async function submitRegister() {
  if (!bindTicket.value) return uni.showToast({ title: '请先微信登录获取票据', icon: 'none' });
  realNameError.value = '';
  studentNoError.value = '';
  phoneError.value = '';
  const email = form.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return uni.showToast({ title: '请输入正确的邮箱', icon: 'none' });
  const realName = normName(form.real_name);
  realNameError.value = validateRealName(realName);
  if (realNameError.value) return;
  const sno = form.student_no.trim();
  if (!/^\d{4,20}$/.test(sno)) {
    studentNoError.value = '学号须为 4-20 位数字';
    return;
  }
  const phone = form.phone.trim();
  if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
    phoneError.value = '手机号格式不正确（11 位大陆手机号）';
    return;
  }

  submitting.value = true;
  try {
    const res = await bindAndLogin(bindTicket.value, {
      mode: 'register',
      email,
      nickname: form.nickname.trim(),
      password: form.password,
    });
    // 账号已创建并绑定微信；继续补实名/学号/手机号。任一失败不回滚账号，提示到「我的」补充即可。
    let profile = res.user;
    let incomplete = false;
    try { profile = (await api.setRealName(realName)).user || profile; } catch { incomplete = true; }
    try { profile = (await api.setStudentNo(sno)).user || profile; } catch { incomplete = true; }
    if (phone) {
      try { profile = (await api.setPhone(phone)).user || profile; } catch (e) {
        incomplete = true;
        phoneError.value = e.message || '手机号保存失败';
      }
    }
    if (profile) patchUser(profile);
    uni.showToast({
      title: incomplete ? '账号已创建，部分资料待补充' : '账号已创建',
      icon: incomplete ? 'none' : 'success',
    });
    setTimeout(() => navigateAfterLogin(redirect.value), 700);
  } catch (e) {
    if (e.status === 400 && String(e.message).includes('票据')) {
      bindTicket.value = '';
      step.value = 'welcome';
    }
  } finally {
    submitting.value = false;
  }
}

onLoad(async (options) => {
  redirect.value = options.redirect ? decodeURIComponent(options.redirect) : '';
  if (options.preview === 'team' && teamPreviewLoginEnabled) {
    loginAsTeamPreview();
    setTimeout(() => navigateAfterLogin(redirect.value), 250);
    return;
  }
  // #ifdef APP-PLUS
  step.value = 'welcome';
  return;
  // #endif
  // #ifndef APP-PLUS
  if (options.bind_ticket) {
    // 从「我的」微信登录过来：已拿到 openid，不再显示第二个微信登录按钮
    bindTicket.value = options.bind_ticket;
    mockMode.value = options.mock === '1';
    step.value = 'choose';
    return;
  }
  try {
    const st = await api.wechatStatus();
    mockMode.value = !st.configured && !!st.mock_enabled;
  } catch { /* 登录时再判断 */ }
  // #endif
  // 不自动发起 wx.login：避免 401 → 登录页 → 自动登录 → 再 401 的导航循环
});
</script>

<style lang="scss" scoped>
.mock-banner {
  background: #fff3e4;
  color: #8b541d;
  font-size: 23rpx;
  line-height: 1.6;
  border-radius: 14rpx;
  padding: 18rpx 22rpx;
  margin-bottom: 20rpx;
}
.preview-login-card {
  margin-bottom: 18rpx;
  border-color: #cde5dd;
  background: #f4fbf8;
}
.preview-login-head { display: flex; align-items: flex-start; gap: 12rpx; margin-bottom: 16rpx; }
.preview-login-mark {
  width: 54rpx;
  height: 44rpx;
  flex: 0 0 54rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8rpx;
  background: #16836b;
  color: #ffffff;
  font-size: 16rpx;
  font-weight: 800;
}
.preview-login-title { color: #172033; font-size: 25rpx; font-weight: 800; }
.preview-login-sub { margin-top: 4rpx; color: #687386; font-size: 19rpx; line-height: 1.5; }
.preview-login-tip { margin-top: 10rpx; color: #8a94a3; font-size: 18rpx; text-align: center; }
.login-page { padding-bottom: calc(40rpx + env(safe-area-inset-bottom)); }
.hero { text-align: center; padding: 38rpx 28rpx 32rpx; }
.logo { width: 84rpx; height: 84rpx; margin: 0 auto; border-radius: 20rpx; }
.title { font-size: 38rpx; font-weight: 800; color: #172033; margin-top: 16rpx; }
.subtitle { color: #687386; font-size: 24rpx; margin-top: 8rpx; }
.tips-line { text-align: center; color: #94a3b8; font-size: 23rpx; margin-top: 22rpx; }
.login-error {
  margin-top: 22rpx;
  padding: 20rpx;
  border: 1rpx solid #fecaca;
  border-radius: 14rpx;
  background: #fef2f2;
}
.login-error-title { display: block; color: #b91c1c; font-size: 25rpx; font-weight: 700; }
.login-error-text { display: block; margin-top: 8rpx; color: #7f1d1d; font-size: 23rpx; line-height: 1.65; }
.retry-login { margin-top: 16rpx; height: 72rpx; font-size: 24rpx; }

.bind-panel { margin-top: 24rpx; }
.panel-title { font-size: 32rpx; font-weight: 800; color: #172033; text-align: center; margin-bottom: 12rpx; }
.bind-tip { font-size: 24rpx; color: #687386; line-height: 1.6; margin-bottom: 22rpx; }
.choice-gap { margin-top: 18rpx; }
.mode-seg { display: flex; background: #f1f5f9; border-radius: 14rpx; padding: 6rpx; margin-bottom: 24rpx; }
.mode-item {
  flex: 1;
  text-align: center;
  height: 64rpx;
  line-height: 64rpx;
  font-size: 25rpx;
  color: #64748b;
  border-radius: 10rpx;
}
.mode-item.active { background: #fff; color: #2e63c8; font-weight: 700; box-shadow: 0 2rpx 8rpx rgba(15, 23, 42, 0.08); }
.field {
  width: 100%;
  box-sizing: border-box;
  height: 92rpx;
  background: #f6f8fb;
  border: 1rpx solid #e2e7ee;
  border-radius: 14rpx;
  padding: 0 24rpx;
  font-size: 27rpx;
  margin-bottom: 18rpx;
}
.form-label { font-size: 24rpx; color: #687386; margin: 6rpx 4rpx 10rpx; }
.form-divider {
  font-size: 25rpx;
  font-weight: 700;
  color: #1e293b;
  margin: 26rpx 0 16rpx;
  padding-top: 22rpx;
  border-top: 1rpx solid #e2e8f0;
}
.field-error { color: #dc2626; font-size: 22rpx; margin: -8rpx 4rpx 12rpx; }
.code-row { display: flex; gap: 16rpx; }
.code-field { flex: 1; }
.code-btn { width: 220rpx; height: 92rpx; font-size: 25rpx; padding: 0; margin-bottom: 18rpx; }
.code-btn[disabled] { color: #94a3b8; border-color: #cbd5e1; }
.refresh-ticket { text-align: center; color: #94a3b8; font-size: 24rpx; margin-top: 22rpx; text-decoration: underline; }
.back-link { display: flex; align-items: center; justify-content: center; gap: 6rpx; color: #64748b; font-size: 24rpx; margin-top: 20rpx; }
</style>
