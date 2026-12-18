<template>
  <view class="v2-page scan-page">
    <view v-if="loading && !resource" class="scan-state">
      <view class="scan-state-mark loading"></view>
      <view class="scan-state-title">正在读取资源信息</view>
      <view class="scan-state-copy">正在验证二维码与资源状态。</view>
    </view>

    <view v-else-if="loadError" class="scan-state">
      <view class="scan-state-mark error">!</view>
      <view class="scan-state-title">二维码不可用</view>
      <view class="scan-state-copy">{{ loadError }}</view>
      <view class="scan-state-actions">
        <button class="v2-button v2-button-primary" @click="scanAgain">重新扫描</button>
        <button class="v2-button v2-button-secondary" @click="openManual">手动输入资源码</button>
      </view>
    </view>

    <template v-else-if="resource">
      <view class="scan-resource">
        <view class="scan-resource-mark">
          <image src="/static/icons/modules/booking.png" mode="aspectFit" />
        </view>
        <view class="scan-resource-copy">
          <view class="scan-resource-project">{{ resource.project_name }}</view>
          <view class="scan-resource-name">{{ resource.name }}</view>
          <view class="scan-resource-meta">
            {{ resource.is_space
              ? (resource.current_status === 'free' ? '当前空闲' : '当前使用中')
              : `当前可用 ${resource.current_available || 0} / 可预约 ${resource.available_qty} ${resource.unit}` }}
            <text v-if="resource.location"> · {{ resource.location }}</text>
          </view>
        </view>
        <StatusPill label="二维码有效" tone="green" dot />
      </view>

      <view v-if="!identityMode" class="scan-access">
        <view v-if="authenticated" class="scan-auth-state">
          <view class="scan-auth-head">
            <view>
              <view class="scan-section-title">使用身份</view>
              <view class="scan-section-copy">已检测到当前账号</view>
            </view>
            <StatusPill
              :label="realNameReady ? '已实名' : '待实名'"
              :tone="realNameReady ? 'green' : 'orange'"
            />
          </view>
          <view v-if="realNameReady" class="scan-auth-note ready">
            当前账号已登录并完成实名，可以继续办理预约或借用。
          </view>
          <view v-else class="scan-auth-note pending">
            资源预约需要实名。完成实名后会回到原预约流程。
          </view>
          <button
            v-if="realNameReady"
            class="v2-button v2-button-primary v2-button-block scan-main-button"
            @click="continueBooking"
          >
            继续预约 / 借用
          </button>
          <button
            v-else
            class="v2-button v2-button-primary v2-button-block scan-main-button"
            @click="openRealName"
          >
            去完成实名认证
          </button>
        </view>

        <view v-else class="scan-guest-choice">
          <view class="scan-section-title">选择使用方式</view>
          <view class="scan-section-copy">登录用户可长期预约和借用；游客仅限本次临时使用。</view>
          <button class="scan-method primary" @click="loginForBooking">
            <view class="scan-method-mark">
              <image src="/static/icons/modules/members.png" mode="aspectFit" />
            </view>
            <view class="scan-method-copy">
              <view class="scan-method-title">登录后预约 / 借用</view>
              <view class="scan-method-note">按正常预约、审批和归还规则办理</view>
            </view>
            <text class="app-chevron right"></text>
          </button>
          <button class="scan-method" @click="chooseGuest">
            <view class="scan-method-mark secondary">
              <image src="/static/icons/modules/scan.png" mode="aspectFit" />
            </view>
            <view class="scan-method-copy">
              <view class="scan-method-title">临时使用登记</view>
              <view class="scan-method-note">填写姓名和学号，无需注册账号</view>
            </view>
            <text class="app-chevron right"></text>
          </button>
        </view>

        <view class="scan-rule-note">
          临时使用仅限本次即时使用。如需长期预约或借用，请登录并完成实名。
        </view>
      </view>

      <template v-else-if="identityMode === 'guest'">
        <button class="scan-back" @click="backToChoice">返回使用方式</button>

        <view v-if="completed" class="scan-use-status done">
          <view class="scan-use-dot">✓</view>
          <view>
            <view class="scan-use-title">使用已完成</view>
            <view class="scan-use-copy">资源占用已释放，可以退出此页面。</view>
          </view>
        </view>

        <view v-else-if="active" class="scan-use-status active">
          <view class="scan-use-dot">●</view>
          <view class="scan-use-main">
            <view class="scan-use-title">正在使用中</view>
            <view class="scan-use-copy">{{ active.guest_name }} · 学号 {{ active.guest_student_no }}</view>
            <view class="scan-use-copy">
              开始于 {{ active.start_time }}
              <text v-if="active.expire_time"> · 建议在 {{ active.expire_time }} 前完成</text>
            </view>
          </view>
          <button class="scan-compact" @click="mode = 'finish'">登记完成</button>
        </view>

        <view class="scan-form">
          <view class="v3-segmented scan-mode-tabs">
            <button
              class="v3-segment"
              :class="{ active: mode === 'start' }"
              @click="mode = 'start'"
            >
              开始使用
            </button>
            <button
              class="v3-segment"
              :class="{ active: mode === 'finish' }"
              @click="mode = 'finish'"
            >
              结束使用
            </button>
          </view>

          <view class="scan-form-note">
            {{ mode === 'start'
              ? '填写身份信息开始临时使用，使用完成后再次扫码登记。'
              : '填写与开始使用时相同的姓名和学号，即可完成本次使用。' }}
          </view>

          <text class="v2-form-label">姓名</text>
          <input v-model.trim="form.name" class="v2-input" maxlength="30" placeholder="请输入姓名" />

          <text class="v2-form-label">学号</text>
          <input v-model.trim="form.student_no" class="v2-input" maxlength="40" placeholder="请输入学号" />

          <template v-if="mode === 'start' && !resource.is_space && Number(resource.current_available) > 1">
            <text class="v2-form-label">使用数量</text>
            <input v-model.number="form.qty" class="v2-input" type="number" placeholder="使用数量" />
          </template>

          <template v-if="hasField('phone')">
            <text class="v2-form-label">手机号</text>
            <input v-model.trim="form.phone" class="v2-input" type="number" maxlength="30" placeholder="便于负责人联系" />
          </template>

          <template v-if="hasField('org')">
            <text class="v2-form-label">单位 / 班级</text>
            <input v-model.trim="form.org" class="v2-input" maxlength="60" placeholder="例如：机械学院 2024 级" />
          </template>

          <template v-if="hasField('purpose')">
            <text class="v2-form-label">用途说明</text>
            <textarea v-model.trim="form.purpose" class="scan-textarea" maxlength="200" placeholder="简单说明使用用途" />
          </template>

          <view v-if="mode === 'finish'" class="scan-photo" @click="choosePhoto">
            <image v-if="returnImage" :src="returnImage" mode="aspectFill" />
            <template v-else>
              <view class="scan-photo-title">拍摄使用完成照片</view>
              <view class="scan-photo-note">选填，可用于负责人核对资源状态</view>
            </template>
          </view>

          <view v-if="errorMessage" class="scan-message error">{{ errorMessage }}</view>
          <view v-if="successMessage" class="scan-message success">{{ successMessage }}</view>

          <button class="v2-button v2-button-primary v2-button-block scan-submit"
            :disabled="busy || (mode === 'start' && !(Number(resource.current_available) > 0))" @click="submit">
            {{ busy ? '提交中…' : mode === 'start' ? '确认开始使用' : '确认使用完成' }}
          </button>
          <view class="scan-form-rule">姓名和学号用于匹配本次使用记录，两次扫码请保持一致。</view>
        </view>
      </template>
    </template>

    <view v-if="manualOpen" class="v2-sheet-mask" @click="manualOpen = false">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">手动输入资源码</view>
            <view class="scan-sheet-note">可输入二维码中的 token 或完整二维码链接。</view>
          </view>
          <button class="v2-sheet-close" @click="manualOpen = false">×</button>
        </view>
        <input v-model="manualCode" class="v2-input" placeholder="输入资源码或二维码链接" />
        <view v-if="manualError" class="scan-message error">{{ manualError }}</view>
        <button class="v2-button v2-button-primary v2-button-block scan-submit" @click="applyManualCode">
          读取资源
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app';
import StatusPill from '../../../components/StatusPill.vue';
import { api } from '../../../utils/api.js';
import { auth, isLoggedIn, patchUser } from '../../../utils/auth.js';
import { toast } from '../../../utils/guard.js';
import { chooseImageFiles, readFileAsBase64 } from '../../../utils/imagePicker.js';
import { parseResourceQrToken } from '../../../utils/resourceQr.js';
import { openResourceScanner } from '../../../utils/resourceScan.js';

const token = ref('');
const source = ref('scan');
const resource = ref(null);
const loading = ref(true);
const busy = ref(false);
let liveTimer = null;
const loadError = ref('');
const errorMessage = ref('');
const successMessage = ref('');
const identityMode = ref('');
const authenticated = ref(false);
const active = ref(null);
const completed = ref(false);
const mode = ref('start');
const returnImage = ref('');
const manualOpen = ref(false);
const manualCode = ref('');
const manualError = ref('');
const form = reactive({ name: '', student_no: '', phone: '', org: '', purpose: '', qty: 1 });

const realNameReady = computed(() => Boolean(auth.user?.real_name));
const resourceCacheKey = () => `ec_guest_resource_${token.value}`;
const sessionKey = () => `ec_guest_use_${token.value}`;

function hasField(key) {
  return Array.isArray(resource.value?.form_fields) && resource.value.form_fields.includes(key);
}

function saveSession(booking) {
  uni.setStorageSync(sessionKey(), {
    session_token: booking.session_token,
    name: booking.guest_name,
    student_no: booking.guest_student_no,
  });
}

function readSession() {
  return uni.getStorageSync(sessionKey()) || null;
}

function fillIdentity(identity) {
  if (!identity) return;
  form.name = identity.name || identity.guest_name || '';
  form.student_no = identity.student_no || identity.guest_student_no || '';
}

async function load(silent = false) {
  if (!token.value) {
    loading.value = false;
    loadError.value = '二维码地址缺少资源令牌';
    return;
  }
  if (!silent) loading.value = true;
  loadError.value = '';
  try {
    const data = await api.publicResourceUse(token.value);
    resource.value = data.resource;
    authenticated.value = !!data.authenticated;
    uni.setStorageSync(resourceCacheKey(), data.resource);
    if (!silent && authenticated.value && isLoggedIn()) {
      try {
        const me = await api.me();
        if (me.user) patchUser(me.user);
      } catch {
        // The scan page can still use local auth state if profile refresh fails.
      }
    }
  } catch (error) {
    resource.value = null;
    loadError.value = error.message || '二维码已失效或资源暂不可用';
  } finally {
    if (!silent) loading.value = false;
  }
}

function bookingTarget() {
  return `/packageOps/pages/booking/detail?id=${resource.value.project_id}&resource=${resource.value.resource_id}&use=1`;
}

function continueBooking() {
  uni.navigateTo({ url: bookingTarget() });
}

function loginForBooking() {
  const redirect = `/packageOps/pages/booking/scan?token=${encodeURIComponent(token.value)}&from=${encodeURIComponent(source.value)}`;
  uni.navigateTo({ url: `/pages/login/main?redirect=${encodeURIComponent(redirect)}` });
}

function openRealName() {
  uni.setStorageSync('ec_pending_realname', 1);
  uni.navigateTo({ url: '/pages/me/main' });
}

async function chooseGuest() {
  if (authenticated.value) return;
  identityMode.value = 'guest';
  const saved = readSession();
  if (!saved?.session_token || !saved?.name || !saved?.student_no) return;
  fillIdentity(saved);
  try {
    const data = await api.publicResourceUseLookup(token.value, {
      guest_session_token: saved.session_token,
      name: saved.name,
      student_no: saved.student_no,
    });
    active.value = data.booking;
    mode.value = 'finish';
  } catch {
    uni.removeStorageSync(sessionKey());
  }
}

function backToChoice() {
  identityMode.value = '';
  active.value = null;
  completed.value = false;
  mode.value = 'start';
  errorMessage.value = '';
  successMessage.value = '';
}

async function choosePhoto() {
  const files = await chooseImageFiles({ count: 1, compressed: true }).catch(() => null);
  if (!files?.[0]) return;
  let filePath = files[0].path;
  let dataUrl = `data:image/jpeg;base64,${await readFileAsBase64(filePath)}`;
  if (dataUrl.length > 380000) {
    try {
      const compressed = await new Promise((resolve, reject) => {
        uni.compressImage({
          src: filePath,
          quality: 60,
          success: resolve,
          fail: reject,
        });
      });
      filePath = compressed.tempFilePath;
      dataUrl = `data:image/jpeg;base64,${await readFileAsBase64(filePath)}`;
    } catch {
      // The backend will perform the final size check.
    }
  }
  if (dataUrl.length > 380000) return toast('照片过大，请重新拍摄', 'none');
  returnImage.value = dataUrl;
}

async function submit() {
  errorMessage.value = '';
  successMessage.value = '';
  if (!form.name || !form.student_no) {
    errorMessage.value = '姓名和学号必填';
    return;
  }
  busy.value = true;
  try {
    if (mode.value === 'start') {
      const data = await api.publicResourceUseStart(token.value, {
        name: form.name,
        student_no: form.student_no,
        phone: form.phone,
        org: form.org,
        purpose: form.purpose,
        qty: Number(form.qty || 1),
      });
      active.value = data.booking;
      saveSession(data.booking);
      successMessage.value = '使用已开始。完成使用后请再次扫描同一个二维码。';
    } else {
      const saved = readSession();
      const data = await api.publicResourceUseComplete(token.value, {
        guest_session_token: saved?.session_token || '',
        name: form.name,
        student_no: form.student_no,
        return_image: returnImage.value,
      });
      active.value = data.booking;
      completed.value = true;
      uni.removeStorageSync(sessionKey());
      successMessage.value = data.message || '使用已完成';
    }
  } catch (error) {
    errorMessage.value = error.message || '提交失败';
  } finally {
    busy.value = false;
  }
}

function scanAgain() {
  openResourceScanner('scan-error');
}

function openManual() {
  manualCode.value = '';
  manualError.value = '';
  manualOpen.value = true;
}

function applyManualCode() {
  const parsed = parseResourceQrToken(manualCode.value);
  if (!parsed) {
    manualError.value = '未识别到有效资源码';
    return;
  }
  token.value = parsed;
  manualOpen.value = false;
  load();
}

onLoad((options) => {
  token.value = decodeURIComponent(options.token || '');
  source.value = options.from || 'scan';
  const cached = uni.getStorageSync(resourceCacheKey());
  if (cached) resource.value = cached;
});

function startLive() {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = setInterval(() => {
    if (token.value && !busy.value) load(true);
  }, 8000);
}
function stopLive() {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = null;
}

onShow(() => {
  load();
  startLive();
});
onHide(stopLive);
onUnload(stopLive);
</script>

<style lang="scss" scoped>
.scan-page {
  padding-top: 18rpx;
  padding-bottom: calc(44rpx + env(safe-area-inset-bottom));
}

.scan-state {
  padding: 54rpx 26rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
  text-align: center;
}

.scan-state-mark {
  width: 74rpx;
  height: 74rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 18rpx;
  border-radius: 50%;
  background: #fdecea;
  color: #b53d38;
  font-size: 32rpx;
  font-weight: 850;
}

.scan-state-mark.loading {
  width: 44rpx;
  height: 44rpx;
  border: 4rpx solid #dbe3ee;
  border-top-color: #2e63c8;
  background: transparent;
  animation: scan-spin 0.8s linear infinite;
}

@keyframes scan-spin {
  to { transform: rotate(360deg); }
}

.scan-state-title {
  color: #172033;
  font-size: 29rpx;
  font-weight: 800;
}

.scan-state-copy {
  margin-top: 8rpx;
  color: #687386;
  font-size: 22rpx;
  line-height: 1.6;
}

.scan-state-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14rpx;
  margin-top: 24rpx;
}

.scan-state-actions .v2-button {
  min-height: 76rpx;
  font-size: 22rpx;
}

.scan-resource {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 22rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.scan-resource-mark {
  width: 64rpx;
  height: 64rpx;
  flex: 0 0 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #e8f4f0;
}

.scan-resource-mark image {
  width: 40rpx;
  height: 40rpx;
}

.scan-resource-copy {
  min-width: 0;
  flex: 1;
}

.scan-resource-project {
  color: #687386;
  font-size: 20rpx;
}

.scan-resource-name {
  margin-top: 4rpx;
  color: #172033;
  font-size: 29rpx;
  font-weight: 800;
  line-height: 1.4;
}

.scan-resource-meta {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.45;
}

.scan-access,
.scan-form {
  margin-top: 18rpx;
  padding: 22rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
}

.scan-section-title {
  color: #172033;
  font-size: 29rpx;
  font-weight: 800;
}

.scan-section-copy {
  margin-top: 6rpx;
  color: #687386;
  font-size: 21rpx;
  line-height: 1.55;
}

.scan-auth-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16rpx;
}

.scan-auth-note {
  margin-top: 18rpx;
  padding: 14rpx 16rpx;
  border-radius: 10rpx;
  font-size: 21rpx;
  line-height: 1.55;
}

.scan-auth-note.ready {
  background: #e8f4f0;
  color: #126b58;
}

.scan-auth-note.pending {
  background: #fff5e6;
  color: #7c5a35;
}

.scan-main-button {
  margin-top: 20rpx;
}

.scan-guest-choice {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.scan-method {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 15rpx;
  min-height: 116rpx;
  margin: 0;
  padding: 16rpx;
  border-radius: 14rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
  text-align: left;
}

.scan-method.primary {
  background: #edf2ff;
  border-color: #cdd9f2;
}

.scan-method::after {
  border: 0;
}

.scan-method-mark {
  width: 58rpx;
  height: 58rpx;
  flex: 0 0 58rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12rpx;
  background: #ffffff;
}

.scan-method-mark.secondary {
  background: #e8f4f0;
}

.scan-method-mark image {
  width: 36rpx;
  height: 36rpx;
}

.scan-method-copy {
  min-width: 0;
  flex: 1;
}

.scan-method-title {
  color: #172033;
  font-size: 24rpx;
  font-weight: 750;
}

.scan-method-note {
  margin-top: 4rpx;
  color: #687386;
  font-size: 19rpx;
  line-height: 1.45;
}

.scan-method > text {
  color: #9aa3b2;
  font-size: 30rpx;
}

.scan-rule-note {
  margin-top: 18rpx;
  padding: 14rpx 16rpx;
  border-radius: 10rpx;
  background: #fff5e6;
  color: #7c5a35;
  font-size: 20rpx;
  line-height: 1.55;
}

.scan-back {
  margin: 0 0 10rpx;
  padding: 8rpx 0;
  background: transparent;
  color: #2e63c8;
  font-size: 22rpx;
  text-align: left;
}

.scan-back::after {
  border: 0;
}

.scan-use-status {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-top: 14rpx;
  padding: 18rpx;
  border-radius: 14rpx;
  border: 1rpx solid #cdd9f2;
  background: #edf2ff;
}

.scan-use-status.done {
  border-color: #cde5dd;
  background: #e8f4f0;
}

.scan-use-dot {
  width: 48rpx;
  height: 48rpx;
  flex: 0 0 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #2e63c8;
  color: #ffffff;
  font-size: 20rpx;
  font-weight: 800;
}

.scan-use-status.done .scan-use-dot {
  background: #16836b;
}

.scan-use-main {
  min-width: 0;
  flex: 1;
}

.scan-use-title {
  color: #172033;
  font-size: 24rpx;
  font-weight: 800;
}

.scan-use-copy {
  margin-top: 4rpx;
  color: #687386;
  font-size: 19rpx;
  line-height: 1.5;
}

.scan-compact {
  min-height: 58rpx;
  margin: 0;
  padding: 0 14rpx;
  border-radius: 9rpx;
  background: #126b58;
  color: #ffffff;
  font-size: 20rpx;
}

.scan-compact::after {
  border: 0;
}

.scan-mode-tabs {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.scan-form-note {
  margin: 16rpx 0 4rpx;
  color: #687386;
  font-size: 21rpx;
  line-height: 1.6;
}

.scan-textarea {
  width: 100%;
  min-height: 142rpx;
  box-sizing: border-box;
  padding: 18rpx;
  border-radius: 12rpx;
  background: #f6f8fb;
  border: 1rpx solid #e2e7ee;
  color: #172033;
  font-size: 24rpx;
  line-height: 1.55;
}

.scan-photo {
  min-height: 170rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin-top: 18rpx;
  padding: 16rpx;
  overflow: hidden;
  border: 1rpx dashed #aeb8c6;
  border-radius: 14rpx;
  background: #f7f9fc;
  text-align: center;
}

.scan-photo image {
  width: 100%;
  height: 240rpx;
  border-radius: 10rpx;
}

.scan-photo-title {
  color: #2e63c8;
  font-size: 23rpx;
  font-weight: 700;
}

.scan-photo-note {
  margin-top: 6rpx;
  color: #8a94a3;
  font-size: 19rpx;
}

.scan-message {
  margin-top: 14rpx;
  padding: 13rpx 15rpx;
  border-radius: 9rpx;
  font-size: 21rpx;
  line-height: 1.5;
}

.scan-message.error {
  background: #fdecea;
  color: #a33a35;
}

.scan-message.success {
  background: #e8f4f0;
  color: #126b58;
}

.scan-submit {
  margin-top: 20rpx;
}

.scan-form-rule {
  margin-top: 12rpx;
  color: #8a94a3;
  font-size: 19rpx;
  line-height: 1.5;
  text-align: center;
}

.scan-sheet-note {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
}
</style>
