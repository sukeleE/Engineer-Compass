<template>
  <view class="page-wrap scan-page">
    <view v-if="loading && !resource" class="card state-card">
      <text class="state-icon">⏳</text>
      <text class="state-title">正在读取资源…</text>
    </view>
    <view v-else-if="loadError" class="card state-card">
      <text class="state-icon">⚠️</text>
      <text class="state-title">二维码不可用</text>
      <text class="state-desc">{{ loadError }}</text>
    </view>
    <template v-else-if="resource">
      <view class="card resource-card">
        <text class="resource-icon">{{ resource.is_space ? '🏢' : '📦' }}</text>
        <view class="resource-main">
          <text class="resource-project">{{ resource.project_name }}</text>
          <text class="resource-name">{{ resource.name }}</text>
          <text class="resource-desc">
            {{ resource.is_space ? '即时使用登记' : '可用库存 ' + resource.available_qty + ' ' + resource.unit }}
            <template v-if="resource.location"> · {{ resource.location }}</template>
          </text>
        </view>
      </view>

      <view v-if="!identityMode" class="card choice-card">
        <text class="eyebrow">请先选择使用身份</text>
        <text class="choice-title">你是否为网站用户？</text>
        <text class="choice-desc">网站用户按正常预约/借用规则办理；非网站用户仅限本次临时使用。</text>
        <button class="identity-option website" @click="chooseWebsite">
          <text class="identity-icon">👤</text>
          <view class="identity-copy">
            <text class="identity-title">我是网站用户</text>
            <text class="identity-desc">{{ authenticated ? '前往小程序预约流程' : '长期预约或借用需注册/登录成为网站用户' }}</text>
          </view>
        </button>
        <button class="identity-option" :disabled="authenticated" @click="chooseGuest">
          <text class="identity-icon">📱</text>
          <view class="identity-copy">
            <text class="identity-title">我不是网站用户</text>
            <text class="identity-desc">{{ authenticated ? '当前已登录，请使用网站流程' : '无需登录，登记姓名和学号临时使用' }}</text>
          </view>
        </button>
        <text class="long-term-note">临时使用仅限本次即时使用。如需长期预约或借用资源，请注册/登录成为网站用户。</text>
      </view>

      <template v-else-if="identityMode === 'guest'">
        <button class="back-btn" @click="identityMode = ''">← 重新选择身份</button>

        <view v-if="completed" class="card status-card done">
          <text class="status-icon">✓</text>
          <view>
            <text class="status-title">使用已完成</text>
            <text class="status-desc">资源占用已释放，可以退出此页面。</text>
          </view>
        </view>
        <view v-else-if="active" class="card status-card">
          <text class="status-icon">●</text>
          <view class="status-main">
            <text class="status-title">正在使用中</text>
            <text class="status-desc">{{ active.guest_name }} · 学号 {{ active.guest_student_no }}</text>
            <text class="status-desc">开始于 {{ active.start_time }}</text>
          </view>
          <button class="compact-btn" @click="mode = 'finish'">登记完成</button>
        </view>

        <view class="card form-card">
          <view class="mode-tabs">
            <text :class="{ on: mode === 'start' }" @click="mode = 'start'">开始使用</text>
            <text :class="{ on: mode === 'finish' }" @click="mode = 'finish'">结束使用</text>
          </view>
          <text class="form-note">{{ mode === 'start'
            ? '首次扫码填写信息开始临时使用；使用完成后再次扫码登记。'
            : '填写与开始使用时相同的姓名和学号即可完成使用。' }}</text>

          <view class="field">
            <text class="field-label">姓名 <text class="required">必填</text></text>
            <input v-model.trim="form.name" class="field-input" maxlength="30" placeholder="请输入姓名" />
          </view>
          <view class="field">
            <text class="field-label">学号 <text class="required">必填</text></text>
            <input v-model.trim="form.student_no" class="field-input" maxlength="40" placeholder="请输入学号" />
          </view>
          <view v-if="mode === 'start' && !resource.is_space && Number(resource.available_qty) > 1" class="field">
            <text class="field-label">使用数量</text>
            <input v-model.number="form.qty" class="field-input" type="number" placeholder="使用数量" />
          </view>
          <view v-if="hasField('phone')" class="field">
            <text class="field-label">手机号 <text class="optional">选填</text></text>
            <input v-model.trim="form.phone" class="field-input" type="number" maxlength="30" placeholder="便于资源负责人联系" />
          </view>
          <view v-if="hasField('org')" class="field">
            <text class="field-label">单位 / 班级 <text class="optional">选填</text></text>
            <input v-model.trim="form.org" class="field-input" maxlength="60" placeholder="如：机械学院 2024 级" />
          </view>
          <view v-if="hasField('purpose')" class="field">
            <text class="field-label">用途说明 <text class="optional">选填</text></text>
            <textarea v-model.trim="form.purpose" class="field-textarea" maxlength="200" placeholder="简单说明使用用途" />
          </view>
          <view v-if="mode === 'finish'" class="photo-field" @click="choosePhoto">
            <image v-if="returnImage" :src="returnImage" class="photo-preview" mode="aspectFill" />
            <template v-else>
              <text class="photo-icon">📷</text>
              <text class="photo-title">上传使用完成照片（选填）</text>
              <text class="photo-desc">也可以不上传直接完成</text>
            </template>
          </view>

          <text v-if="errorMessage" class="message error">{{ errorMessage }}</text>
          <text v-if="successMessage" class="message success">{{ successMessage }}</text>
          <button class="btn btn-primary submit-btn" :disabled="busy" @click="submit">
            {{ busy ? '提交中…' : (mode === 'start' ? '确认开始使用' : '确认使用完成') }}
          </button>
          <text class="rule-text">姓名和学号用于匹配使用记录，两次扫码请保持一致。</text>
        </view>
      </template>
    </template>
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { toast } from '../../../utils/guard.js';

const token = ref('');
const resource = ref(null);
const loading = ref(true);
const busy = ref(false);
const loadError = ref('');
const errorMessage = ref('');
const successMessage = ref('');
const identityMode = ref('');
const authenticated = ref(false);
const active = ref(null);
const completed = ref(false);
const mode = ref('start');
const returnImage = ref('');
const form = reactive({ name: '', student_no: '', phone: '', org: '', purpose: '', qty: 1 });

const resourceCacheKey = () => 'ec_guest_resource_' + token.value;
const sessionKey = () => 'ec_guest_use_' + token.value;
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
async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const data = await api.publicResourceUse(token.value);
    resource.value = data.resource;
    authenticated.value = !!data.authenticated;
    uni.setStorageSync(resourceCacheKey(), data.resource);
  } catch (error) {
    loadError.value = error.message || '二维码已失效';
  } finally {
    loading.value = false;
  }
}
function chooseWebsite() {
  const target = `/packageOps/pages/booking/detail?id=${resource.value.project_id}&resource=${resource.value.resource_id}&use=1`;
  if (authenticated.value) {
    uni.navigateTo({ url: target });
    return;
  }
  uni.navigateTo({ url: '/pages/login/main?redirect=' + encodeURIComponent(target) });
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
function readFileBase64(filePath) {
  return new Promise((resolve, reject) => {
    uni.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: (result) => resolve(result.data),
      fail: reject,
    });
  });
}
async function choosePhoto() {
  const media = await new Promise((resolve) => {
    uni.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      sizeType: ['compressed'],
      success: resolve,
      fail: () => resolve(null),
    });
  });
  if (!media?.tempFiles?.[0]) return;
  let filePath = media.tempFiles[0].tempFilePath;
  let dataUrl = 'data:image/jpeg;base64,' + await readFileBase64(filePath);
  if (dataUrl.length > 380000) {
    try {
      const compressed = await new Promise((resolve, reject) => {
        uni.compressImage({ src: filePath, quality: 60, success: resolve, fail: reject });
      });
      filePath = compressed.tempFilePath;
      dataUrl = 'data:image/jpeg;base64,' + await readFileBase64(filePath);
    } catch { /* backend size guard */ }
  }
  if (dataUrl.length > 380000) return toast('照片过大，请重新拍摄');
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
      successMessage.value = '使用已开始，完成使用后请再次扫码。';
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

onLoad((options) => {
  token.value = decodeURIComponent(options.token || '');
  const cached = uni.getStorageSync(resourceCacheKey());
  if (cached) resource.value = cached;
});
onShow(() => {
  if (!token.value) {
    loading.value = false;
    loadError.value = '二维码地址缺少资源令牌';
    return;
  }
  load();
});
</script>

<style lang="scss" scoped>
.scan-page { padding-bottom: 60rpx; }
.state-card { display: flex; flex-direction: column; align-items: center; gap: 14rpx; text-align: center; padding: 80rpx 30rpx; }
.state-icon { font-size: 60rpx; }
.state-title { color: #1e293b; font-size: 30rpx; font-weight: 800; }
.state-desc { color: #94a3b8; font-size: 24rpx; line-height: 1.6; }
.resource-card { display: flex; align-items: center; gap: 20rpx; }
.resource-icon { width: 88rpx; height: 88rpx; display: flex; align-items: center; justify-content: center; border-radius: 18rpx; background: #ecfdf5; font-size: 48rpx; flex: none; }
.resource-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.resource-project { color: #64748b; font-size: 22rpx; }
.resource-name { color: #0f172a; font-size: 33rpx; font-weight: 800; margin-top: 5rpx; }
.resource-desc { color: #64748b; font-size: 23rpx; margin-top: 6rpx; }
.choice-card, .form-card { margin-top: 18rpx; }
.eyebrow { color: #0f766e; font-size: 22rpx; font-weight: 700; }
.choice-title { display: block; color: #0f172a; font-size: 34rpx; font-weight: 800; margin-top: 8rpx; }
.choice-desc { display: block; color: #64748b; font-size: 23rpx; line-height: 1.65; margin: 10rpx 0 18rpx; }
.identity-option { width: 100%; margin: 0 0 16rpx; padding: 22rpx; border: 1rpx solid #dbe5ee; border-radius: 16rpx; background: #fff; display: flex; align-items: center; gap: 18rpx; text-align: left; }
.identity-option.website { border-color: #bfdbfe; background: #f8fbff; }
.identity-option[disabled] { opacity: .48; }
.identity-option::after { border: 0; }
.identity-icon { width: 70rpx; height: 70rpx; display: flex; align-items: center; justify-content: center; border-radius: 14rpx; background: #e2e8f0; font-size: 34rpx; flex: none; }
.identity-copy { display: flex; flex-direction: column; gap: 5rpx; }
.identity-title { color: #0f172a; font-size: 28rpx; font-weight: 700; }
.identity-desc { color: #64748b; font-size: 22rpx; line-height: 1.5; }
.long-term-note { display: block; margin-top: 6rpx; padding: 16rpx 18rpx; border-radius: 12rpx; background: #fffbeb; color: #92400e; font-size: 22rpx; line-height: 1.6; }
.back-btn { margin: 10rpx 0 0; padding: 10rpx 0; border: 0; background: transparent; color: #0f766e; font-size: 23rpx; text-align: left; }
.back-btn::after { border: 0; }
.status-card { margin-top: 14rpx; display: flex; align-items: center; gap: 16rpx; border-color: #bfdbfe; background: #eff6ff; }
.status-card.done { border-color: #bbf7d0; background: #f0fdf4; }
.status-icon { width: 58rpx; height: 58rpx; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #2563eb; color: #fff; font-weight: 800; flex: none; }
.status-card.done .status-icon { background: #16a34a; }
.status-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.status-title { display: block; color: #0f172a; font-size: 28rpx; font-weight: 800; }
.status-desc { display: block; color: #64748b; font-size: 22rpx; line-height: 1.55; margin-top: 4rpx; }
.compact-btn { border: 0; border-radius: 12rpx; background: #0f766e; color: #fff; padding: 12rpx 16rpx; font-size: 22rpx; white-space: nowrap; }
.mode-tabs { display: flex; gap: 10rpx; padding: 8rpx; border-radius: 16rpx; background: #f1f5f9; }
.mode-tabs text { flex: 1; text-align: center; padding: 16rpx 0; border-radius: 12rpx; color: #64748b; font-size: 25rpx; }
.mode-tabs text.on { background: #fff; color: #0f766e; font-weight: 700; }
.form-note { display: block; color: #64748b; font-size: 23rpx; line-height: 1.65; margin: 20rpx 0; }
.field { margin-bottom: 18rpx; }
.field-label { display: block; color: #334155; font-size: 24rpx; font-weight: 700; margin: 0 0 8rpx; }
.required { color: #dc2626; font-size: 20rpx; }
.optional { color: #94a3b8; font-size: 20rpx; }
.field-input, .field-textarea { width: 100%; box-sizing: border-box; border: 1rpx solid #cbd5e1; border-radius: 14rpx; background: #fff; padding: 20rpx 22rpx; font-size: 26rpx; color: #0f172a; }
.field-textarea { min-height: 150rpx; }
.photo-field { min-height: 180rpx; border: 1rpx dashed #94a3b8; border-radius: 16rpx; background: #f8fafc; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6rpx; padding: 20rpx; }
.photo-icon { font-size: 48rpx; }
.photo-title { color: #0f766e; font-size: 24rpx; }
.photo-desc { color: #94a3b8; font-size: 21rpx; }
.photo-preview { width: 100%; height: 260rpx; border-radius: 12rpx; }
.message { display: block; margin-top: 14rpx; padding: 16rpx 18rpx; border-radius: 12rpx; font-size: 23rpx; line-height: 1.5; }
.message.error { color: #b91c1c; background: #fef2f2; }
.message.success { color: #166534; background: #f0fdf4; }
.submit-btn { width: 100%; height: 84rpx; margin-top: 18rpx; font-size: 28rpx; }
.rule-text { display: block; color: #94a3b8; font-size: 21rpx; line-height: 1.55; text-align: center; margin-top: 13rpx; }
</style>
