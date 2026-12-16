<template>
  <view class="v2-page account-page">
    <view class="account-hero">
      <view class="account-avatar" @click="loggedIn && openProfile()">
        <image
          v-if="loggedIn && avatarPreview && !profileOpen"
          :src="avatarPreview"
          mode="aspectFill"
        />
        <image
          v-else-if="loggedIn && auth.user?.avatar"
          :src="auth.user.avatar"
          mode="aspectFill"
        />
        <text v-else>{{ avatarText }}</text>
      </view>
      <view class="account-copy">
        <view class="account-name">{{ loggedIn ? auth.user.nickname || auth.user.username : '未登录' }}</view>
        <view class="account-meta">{{ accountMeta }}</view>
        <view v-if="loggedIn" class="account-status">
          <StatusPill :label="auth.user.real_name ? '已实名' : '未实名'" :tone="auth.user.real_name ? 'green' : 'orange'" />
          <StatusPill :label="auth.user.phone ? '已绑定手机' : '未绑定手机'" :tone="auth.user.phone ? 'neutral' : 'orange'" />
          <StatusPill :label="auth.user.email ? '已绑定邮箱' : '未绑定邮箱'" :tone="auth.user.email ? 'neutral' : 'orange'" />
        </view>
      </view>
      <button v-if="loggedIn" class="account-edit" @click="openProfile">编辑</button>
    </view>

    <view v-if="!loggedIn" class="account-login">
      <view>
        <view class="account-login-title">登录后管理账号与安全</view>
        <view class="account-login-copy">实名认证、资源预约和团队数据会与账号同步。</view>
      </view>
      <button class="v2-button v2-button-primary" @click="goLogin">去登录</button>
    </view>

    <block v-else>
      <view class="v2-section">
        <SectionHeading title="个人资料与身份" note="头像、联系方式与实名信息" tone="ink" />
        <view class="module-grid">
          <ModuleTile title="编辑资料" icon="members" @select="openProfile" />
          <ModuleTile
            title="绑定邮箱"
            :badge="auth.user.email ? '已绑定' : '未绑定'"
            icon="notice"
            tone="green"
            @select="openEmail"
          />
          <ModuleTile
            title="手机号"
            :badge="auth.user.phone ? '已绑定' : '未绑定'"
            icon="team"
            @select="openPhone"
          />
          <ModuleTile
            title="实名认证"
            :badge="auth.user.real_name ? '已完成' : '待完成'"
            icon="help"
            @select="openRealName"
          />
        </view>
      </view>

      <view class="v2-section">
        <SectionHeading title="账号安全与应用" note="密码、订阅、提醒与版本更新" tone="orange" />
        <view class="module-grid">
          <ModuleTile title="修改密码" icon="admin" tone="orange" @select="openPassword" />
          <ModuleTile
            v-if="miniProgram"
            title="消息订阅"
            description="微信服务通知授权"
            icon="notice"
            tone="coral"
            @select="openSubscribe"
          />
          <ModuleTile
            title="通知与提醒"
            description="App 系统提醒与测试"
            icon="notice"
            tone="green"
            @select="openNotificationSettings"
          />
          <ModuleTile
            :title="versionActionTitle"
            :badge="`v${appVersion}`"
            :description="versionActionDesc"
            icon="admin"
            tone="green"
            featured
            @select="handleVersionAction"
          />
        </view>
      </view>

      <view class="v2-section">
        <button class="v2-button v2-button-secondary v2-button-block" @click="doLogout">
          退出登录
        </button>
      </view>
    </block>

    <view v-if="profileOpen" class="v2-sheet-mask" @click="closeProfile">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">编辑个人资料</view>
            <view class="sheet-subtitle">头像支持 jpg、png、webp</view>
          </view>
          <button class="v2-sheet-close" @click="closeProfile">×</button>
        </view>

        <view class="avatar-editor">
          <view class="avatar-editor-preview">
            <image v-if="avatarPreview" :src="avatarPreview" mode="aspectFill" />
            <text v-else>{{ avatarText }}</text>
          </view>
          <view class="avatar-editor-actions">
            <button class="v2-button v2-button-secondary" @click="pickAvatar">选择头像</button>
            <button v-if="avatarPreview" class="avatar-clear" @click="clearAvatar">清除头像</button>
          </view>
        </view>

        <text class="v2-form-label">昵称</text>
        <input v-model="nicknameInput" class="v2-input" placeholder="1-20 个字符" maxlength="20" />
        <button class="v2-button v2-button-primary v2-button-block sheet-primary" :disabled="savingProfile" @click="saveProfile">
          {{ savingProfile ? '保存中…' : '保存资料' }}
        </button>
      </view>
    </view>

    <view v-if="emailOpen" class="v2-sheet-mask" @click="emailOpen = false">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">绑定登录邮箱</view>
            <view class="sheet-subtitle">更换邮箱需要验证新地址</view>
          </view>
          <button class="v2-sheet-close" @click="emailOpen = false">×</button>
        </view>
        <text class="v2-form-label">新邮箱</text>
        <input v-model="emailInput" class="v2-input" placeholder="name@example.com" />
        <text class="v2-form-label">验证码</text>
        <view class="code-row">
          <input v-model="emailCode" class="v2-input code-input" placeholder="6 位验证码" maxlength="6" />
          <button
            class="v2-button v2-button-secondary code-button"
            :disabled="emailCooldown > 0 || sendingEmailCode"
            @click="sendEmailCode"
          >
            {{ emailCooldown > 0 ? `${emailCooldown}s` : '获取验证码' }}
          </button>
        </view>
        <text v-if="emailError" class="form-error">{{ emailError }}</text>
        <button class="v2-button v2-button-primary v2-button-block sheet-primary" :disabled="savingEmail" @click="saveEmail">
          {{ savingEmail ? '绑定中…' : '确认绑定' }}
        </button>
      </view>
    </view>

    <view v-if="passwordOpen" class="v2-sheet-mask" @click="passwordOpen = false">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">修改密码</view>
            <view class="sheet-subtitle">可使用旧密码或邮箱验证码验证</view>
          </view>
          <button class="v2-sheet-close" @click="passwordOpen = false">×</button>
        </view>

        <view class="v3-segmented password-mode">
          <button
            class="v3-segment"
            :class="{ active: passwordMode === 'old' }"
            @click="passwordMode = 'old'"
          >
            旧密码
          </button>
          <button
            class="v3-segment"
            :class="{ active: passwordMode === 'email' }"
            :disabled="!auth.user.email"
            @click="auth.user.email && (passwordMode = 'email')"
          >
            邮箱验证
          </button>
        </view>

        <template v-if="passwordMode === 'old'">
          <text class="v2-form-label">旧密码</text>
          <input v-model="oldPassword" class="v2-input" password placeholder="请输入当前密码" />
        </template>
        <template v-else>
          <text class="v2-form-label">验证码</text>
          <view class="code-row">
            <input v-model="passwordCode" class="v2-input code-input" placeholder="6 位验证码" maxlength="6" />
            <button class="v2-button v2-button-secondary code-button" :disabled="passwordCooldown > 0" @click="sendPasswordCode">
              {{ passwordCooldown > 0 ? `${passwordCooldown}s` : '获取验证码' }}
            </button>
          </view>
        </template>

        <text class="v2-form-label">新密码</text>
        <input v-model="newPassword" class="v2-input" password placeholder="至少 6 位" maxlength="64" />
        <text class="v2-form-label">确认新密码</text>
        <input v-model="confirmPassword" class="v2-input" password placeholder="再次输入新密码" maxlength="64" />
        <text v-if="passwordError" class="form-error">{{ passwordError }}</text>
        <button class="v2-button v2-button-primary v2-button-block sheet-primary" :disabled="savingPassword" @click="savePassword">
          {{ savingPassword ? '保存中…' : '更新密码' }}
        </button>
      </view>
    </view>

    <view v-if="phoneOpen" class="v2-sheet-mask" @click="phoneOpen = false">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">手机号</view>
            <view class="sheet-subtitle">用于负责人联系，留空可解绑</view>
          </view>
          <button class="v2-sheet-close" @click="phoneOpen = false">×</button>
        </view>
        <input v-model="phoneInput" class="v2-input" type="number" maxlength="11" placeholder="11 位大陆手机号" />
        <button class="v2-button v2-button-primary v2-button-block sheet-primary" :disabled="savingPhone" @click="savePhone">
          {{ savingPhone ? '保存中…' : '保存手机号' }}
        </button>
      </view>
    </view>

    <view v-if="realNameOpen" class="v2-sheet-mask" @click="closeRealName">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">实名认证</view>
            <view class="sheet-subtitle">资源预约、报销和采购需要实名</view>
          </view>
          <button class="v2-sheet-close" @click="closeRealName">×</button>
        </view>
        <text class="realname-note">真实姓名仅用于业务署名与管理追责，不会公开展示。</text>
        <text class="v2-form-label">真实姓名</text>
        <input v-model="realName" class="v2-input" placeholder="请输入真实姓名" :maxlength="24" @input="realNameErr = ''" />
        <text v-if="realNameErr" class="form-error">{{ realNameErr }}</text>
        <text class="v2-form-label">学号</text>
        <input
          v-model="studentNo"
          class="v2-input"
          type="number"
          placeholder="4-20 位数字"
          :maxlength="20"
          @input="studentNoErr = ''"
        />
        <text v-if="studentNoErr" class="form-error">{{ studentNoErr }}</text>
        <button class="v2-button v2-button-primary v2-button-block sheet-primary" :disabled="savingRealName" @click="saveRealName">
          {{ savingRealName ? '保存中…' : '保存实名信息' }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShow, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import ModuleTile from '../../components/ModuleTile.vue';
import SectionHeading from '../../components/SectionHeading.vue';
import StatusPill from '../../components/StatusPill.vue';
import { auth, isLoggedIn, patchUser, clearAuth } from '../../utils/auth.js';
import { resetAppNotificationState } from '../../utils/appNotifications.js';
import { logout } from '../../utils/wechat.js';
import { api } from '../../utils/api.js';
import { chooseImageAsBase64 } from '../../utils/fileBase64.js';
import { loadSubscribeConfig, requestSubscribe, hasSubscribeConfig } from '../../utils/subscribe.js';
import { enableShareMenu, shareApp, shareTimeline } from '../../utils/share.js';
import { checkForAndroidUpdate, getCurrentAppVersion } from '../../utils/appUpdate.js';
import { isH5Runtime, isIOSApp, isMiniProgram } from '../../utils/platform.js';

const loggedIn = computed(() => isLoggedIn() && !!auth.user);
const appVersion = getCurrentAppVersion().versionName;
const miniProgram = isMiniProgram();
const versionActionTitle = miniProgram
  ? '小程序版本'
  : (isH5Runtime() ? '当前网页版本' : '检查更新');
const versionActionDesc = miniProgram
  ? '微信会随发布版本自动更新'
  : (isIOSApp() ? '通过 App Store 或 TestFlight 更新' : '检查当前版本与可用更新');
const pendingFocus = ref('');
const avatarText = computed(() => {
  if (!loggedIn.value) return '访';
  return String(auth.user.nickname || auth.user.username || '用').slice(0, 1).toUpperCase();
});
const accountMeta = computed(() => {
  if (!loggedIn.value) return '登录后同步账号数据';
  return auth.user.email || auth.user.username || '账号已登录';
});

const REALNAME_RE = /^[一-龥A-Za-z][一-龥A-Za-z·•.\s]{0,18}[一-龥A-Za-z.]$/;

const profileOpen = ref(false);
const nicknameInput = ref('');
const avatarPreview = ref('');
const avatarChanged = ref(false);
const savingProfile = ref(false);

const emailOpen = ref(false);
const emailInput = ref('');
const emailCode = ref('');
const emailCooldown = ref(0);
const emailError = ref('');
const sendingEmailCode = ref(false);
const savingEmail = ref(false);

const passwordOpen = ref(false);
const passwordMode = ref('old');
const oldPassword = ref('');
const passwordCode = ref('');
const passwordCooldown = ref(0);
const newPassword = ref('');
const confirmPassword = ref('');
const passwordError = ref('');
const savingPassword = ref(false);

const phoneOpen = ref(false);
const phoneInput = ref('');
const savingPhone = ref(false);

const realNameOpen = ref(false);
const realName = ref('');
const studentNo = ref('');
const realNameErr = ref('');
const studentNoErr = ref('');
const savingRealName = ref(false);

function startCooldown(target, seconds = 60) {
  target.value = seconds;
  const timer = setInterval(() => {
    target.value -= 1;
    if (target.value <= 0) clearInterval(timer);
  }, 1000);
}

function goLogin() {
  uni.navigateTo({
    url: `/pages/login/main?redirect=${encodeURIComponent('/pages/me/main')}`,
  });
}

function openProfile() {
  nicknameInput.value = auth.user.nickname || auth.user.username || '';
  avatarPreview.value = auth.user.avatar || '';
  avatarChanged.value = false;
  profileOpen.value = true;
}

function closeProfile() {
  if (savingProfile.value) return;
  profileOpen.value = false;
}

async function pickAvatar() {
  try {
    const image = await chooseImageAsBase64(4);
    const dataUrl = `data:${image.mime};base64,${image.data}`;
    if (dataUrl.length > 150000) return uni.showToast({ title: '头像过大，请换一张', icon: 'none' });
    avatarPreview.value = dataUrl;
    avatarChanged.value = true;
  } catch {
    // User cancelled the picker.
  }
}

function clearAvatar() {
  avatarPreview.value = '';
  avatarChanged.value = true;
}

async function saveProfile() {
  const nickname = nicknameInput.value.trim();
  if (!nickname) return uni.showToast({ title: '昵称不能为空', icon: 'none' });
  savingProfile.value = true;
  try {
    const payload = { nickname };
    if (avatarChanged.value) payload.avatar = avatarPreview.value;
    const result = await api.updateProfile(payload);
    patchUser(result.user);
    profileOpen.value = false;
    uni.showToast({ title: '资料已保存', icon: 'success' });
  } finally {
    savingProfile.value = false;
  }
}

function openEmail() {
  emailInput.value = auth.user.email || '';
  emailCode.value = '';
  emailError.value = '';
  emailOpen.value = true;
}

async function sendEmailCode() {
  const email = emailInput.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    emailError.value = '请输入正确的邮箱地址';
    return;
  }
  sendingEmailCode.value = true;
  try {
    await api.sendCode(email, 'bind');
    emailError.value = '';
    startCooldown(emailCooldown);
    uni.showToast({ title: '验证码已发送', icon: 'success' });
  } catch (error) {
    emailError.value = error.message || '验证码发送失败';
  } finally {
    sendingEmailCode.value = false;
  }
}

async function saveEmail() {
  const email = emailInput.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    emailError.value = '请输入正确的邮箱地址';
    return;
  }
  if (!emailCode.value.trim()) {
    emailError.value = '请输入验证码';
    return;
  }
  savingEmail.value = true;
  emailError.value = '';
  try {
    const result = await api.bindEmail({ email, code: emailCode.value.trim() });
    patchUser(result.user);
    emailOpen.value = false;
    uni.showToast({ title: '邮箱已绑定', icon: 'success' });
  } catch (error) {
    emailError.value = error.message || '邮箱绑定失败';
  } finally {
    savingEmail.value = false;
  }
}

function openPassword() {
  passwordMode.value = 'old';
  oldPassword.value = '';
  passwordCode.value = '';
  newPassword.value = '';
  confirmPassword.value = '';
  passwordError.value = '';
  passwordOpen.value = true;
}

async function sendPasswordCode() {
  if (!auth.user.email) {
    passwordError.value = '当前账号未绑定邮箱';
    return;
  }
  try {
    await api.sendCode(auth.user.email, 'reset');
    startCooldown(passwordCooldown);
    passwordError.value = '';
    uni.showToast({ title: '验证码已发送', icon: 'success' });
  } catch (error) {
    passwordError.value = error.message || '验证码发送失败';
  }
}

async function savePassword() {
  passwordError.value = '';
  if (newPassword.value.length < 6) {
    passwordError.value = '新密码至少 6 位';
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = '两次输入的新密码不一致';
    return;
  }
  if (passwordMode.value === 'old' && !oldPassword.value) {
    passwordError.value = '请输入旧密码';
    return;
  }
  if (passwordMode.value === 'email' && !passwordCode.value.trim()) {
    passwordError.value = '请输入邮箱验证码';
    return;
  }
  savingPassword.value = true;
  try {
    const payload = { new_password: newPassword.value };
    if (passwordMode.value === 'old') payload.old_password = oldPassword.value;
    else payload.code = passwordCode.value.trim();
    const result = await api.changePassword(payload);
    if (result.user) patchUser(result.user);
    passwordOpen.value = false;
    uni.showToast({ title: '密码已更新', icon: 'success' });
  } catch (error) {
    passwordError.value = error.message || '密码修改失败';
  } finally {
    savingPassword.value = false;
  }
}

function openPhone() {
  phoneInput.value = auth.user.phone || '';
  phoneOpen.value = true;
}

async function savePhone() {
  const phone = phoneInput.value.trim();
  if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
    return uni.showToast({ title: '手机号格式不正确', icon: 'none' });
  }
  savingPhone.value = true;
  try {
    const result = await api.setPhone(phone);
    patchUser(result.user);
    phoneOpen.value = false;
    uni.showToast({ title: '手机号已保存', icon: 'success' });
  } finally {
    savingPhone.value = false;
  }
}

function normalizeName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function validateRealName(value) {
  const text = normalizeName(value);
  const length = Array.from(text).length;
  if (length < 2 || length > 20) return '姓名长度需为 2-20 个字符';
  if (!REALNAME_RE.test(text)) return '姓名仅支持汉字、英文字母、空格和间隔号';
  if ((text.match(/[一-龥A-Za-z]/g) || []).length < 2) return '姓名不能为纯数字、纯符号或单字';
  return '';
}

function openRealName() {
  realName.value = auth.user.real_name || '';
  studentNo.value = auth.user.student_no || '';
  realNameErr.value = '';
  studentNoErr.value = '';
  realNameOpen.value = true;
}

function closeRealName() {
  if (savingRealName.value) return;
  realNameOpen.value = false;
}

async function saveRealName() {
  const name = normalizeName(realName.value);
  const student = studentNo.value.trim();
  realNameErr.value = validateRealName(name);
  studentNoErr.value = student && !/^\d{4,20}$/.test(student) ? '学号须为 4-20 位数字' : '';
  if (realNameErr.value || studentNoErr.value) return;
  savingRealName.value = true;
  try {
    const result = await api.setRealName(name);
    patchUser({ real_name: result.user?.real_name || name });
    if (student && student !== (auth.user.student_no || '')) {
      const studentResult = await api.setStudentNo(student);
      patchUser({ student_no: studentResult.user?.student_no || student });
    }
    realNameOpen.value = false;
    uni.showToast({ title: '实名信息已保存', icon: 'success' });
  } catch (error) {
    const message = error.message || '保存失败，请重试';
    if (message.includes('姓名')) realNameErr.value = message;
    else if (message.includes('学号')) studentNoErr.value = message;
  } finally {
    savingRealName.value = false;
  }
}

function openSubscribe() {
  if (!hasSubscribeConfig()) {
    loadSubscribeConfig(true).then(() => {
      uni.showToast({
        title: hasSubscribeConfig() ? '请再点一次开启订阅' : '后台尚未配置订阅模板',
        icon: 'none',
      });
    });
    return;
  }
  requestSubscribe(undefined, { silent: false });
}

function openNotificationSettings() {
  uni.navigateTo({ url: '/pages/profile/main?sheet=notifications' });
}

function handleVersionAction() {
  if (miniProgram) {
    uni.showModal({
      title: '小程序版本',
      content: `当前版本 v${appVersion}\n\n微信小程序会随正式发布自动更新。如仍显示旧页面，可删除小程序后重新搜索打开。`,
      showCancel: false,
      confirmText: '知道了',
    });
    return;
  }
  if (isH5Runtime()) {
    uni.showToast({ title: `当前网页版本 v${appVersion}`, icon: 'none' });
    return;
  }
  checkUpdate();
}

function checkUpdate() {
  checkForAndroidUpdate({ manual: true }).catch(() => {});
}

function applyPendingFocus() {
  const focus = pendingFocus.value;
  pendingFocus.value = '';
  if (focus === 'profile') return openProfile();
  if (focus === 'realname') return openRealName();
  if (focus === 'contact') return openPhone();
  return undefined;
}

function doLogout() {
  uni.showModal({
    title: '退出登录',
    content: '确认退出当前账号吗？',
    success: (result) => {
      if (!result.confirm) return;
      logout();
      clearAuth();
      resetAppNotificationState();
      uni.showToast({ title: '已退出登录', icon: 'success' });
    },
  });
}

onLoad((options = {}) => {
  pendingFocus.value = String(options.focus || '');
});

onShow(() => {
  enableShareMenu();
  if (!isLoggedIn()) {
    clearAuth();
    resetAppNotificationState();
    return;
  }
  if (pendingFocus.value) {
    applyPendingFocus();
    return;
  }
  if (uni.getStorageSync('ec_pending_realname')) {
    uni.removeStorageSync('ec_pending_realname');
    openRealName();
  }
});

onShareAppMessage(() => shareApp());
onShareTimeline(() => shareTimeline());
</script>

<style lang="scss" scoped>
.account-page {
  padding-top: 18rpx;
}

.account-hero {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 24rpx;
  border-radius: 16rpx;
  background: #172033;
  color: #ffffff;
}

.account-avatar {
  width: 92rpx;
  height: 92rpx;
  flex: 0 0 92rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: #ffffff;
  color: #172033;
  font-size: 34rpx;
  font-weight: 800;
}

.account-avatar image {
  width: 100%;
  height: 100%;
}

.account-copy {
  min-width: 0;
  flex: 1;
}

.account-name {
  font-size: 31rpx;
  font-weight: 800;
}

.account-meta {
  margin-top: 6rpx;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.64);
  font-size: 21rpx;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-status {
  display: flex;
  flex-wrap: wrap;
  gap: 7rpx;
  margin-top: 10rpx;
}

.account-edit {
  min-height: 62rpx;
  margin: 0;
  padding: 0 18rpx;
  border-radius: 10rpx;
  background: #ffffff;
  color: #172033;
  font-size: 21rpx;
  font-weight: 750;
}

.account-edit::after {
  border: 0;
}

.account-login {
  display: flex;
  align-items: center;
  gap: 18rpx;
  margin-top: 20rpx;
  padding: 22rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.account-login > view {
  min-width: 0;
  flex: 1;
}

.account-login-title {
  color: #172033;
  font-size: 25rpx;
  font-weight: 750;
}

.account-login-copy {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.5;
}

.account-login .v2-button {
  min-height: 66rpx;
  padding: 0 20rpx;
  font-size: 22rpx;
}

.account-info-list {
  overflow: hidden;
  border-radius: 14rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.account-info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
  min-height: 88rpx;
  padding: 0 20rpx;
  border-top: 1rpx solid #edf0f4;
  color: #687386;
  font-size: 21rpx;
}

.account-info-row:first-child {
  border-top: 0;
}

.account-info-row text:last-child {
  min-width: 0;
  color: #172033;
  text-align: right;
  word-break: break-all;
}

.sheet-subtitle {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.45;
}

.avatar-editor {
  display: flex;
  align-items: center;
  gap: 22rpx;
  margin-bottom: 22rpx;
}

.avatar-editor-preview {
  width: 112rpx;
  height: 112rpx;
  flex: 0 0 112rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: #172033;
  color: #ffffff;
  font-size: 40rpx;
  font-weight: 800;
}

.avatar-editor-preview image {
  width: 100%;
  height: 100%;
}

.avatar-editor-actions {
  min-width: 0;
  flex: 1;
}

.avatar-editor-actions .v2-button {
  min-height: 66rpx;
  font-size: 22rpx;
}

.avatar-clear {
  margin-top: 8rpx;
  padding: 0;
  background: transparent;
  color: #b53d38;
  font-size: 20rpx;
}

.avatar-clear::after {
  border: 0;
}

.sheet-primary {
  margin-top: 22rpx;
}

.code-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.code-input {
  min-width: 0;
  flex: 1;
}

.code-button {
  width: 190rpx;
  flex: 0 0 190rpx;
  min-height: 84rpx;
  padding: 0 12rpx;
  font-size: 21rpx;
}

.form-error {
  display: block;
  margin-top: 10rpx;
  color: #b53d38;
  font-size: 20rpx;
  line-height: 1.5;
}

.password-mode {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-bottom: 6rpx;
}

.realname-note {
  display: block;
  padding: 14rpx 16rpx;
  margin-bottom: 4rpx;
  border-radius: 10rpx;
  background: #fff5e6;
  color: #7c5a35;
  font-size: 20rpx;
  line-height: 1.55;
}
</style>
