<template>
  <main class="guest-use-page">
    <section class="guest-shell">
      <header class="guest-brand">
        <div class="guest-logo">EC</div>
        <div>
          <b>工科竞赛导航</b>
          <span>资源临时使用登记</span>
        </div>
      </header>

      <div v-if="loading" class="guest-state">
        <span class="guest-spinner"></span>
        正在读取资源信息…
      </div>

      <div v-else-if="loadError" class="guest-state error">
        <h1>二维码不可用</h1>
        <p>{{ loadError }}</p>
      </div>

      <template v-else-if="resource">
        <section class="resource-hero">
          <div class="resource-mark"><Building2 v-if="resource.is_space" :size="24" /><Package v-else :size="24" /></div>
          <div class="resource-copy">
            <span>{{ resource.project_name }}</span>
            <h1>{{ resource.name }}</h1>
            <p>
              {{ resource.is_space ? '即时使用登记' : `可用库存 ${resource.available_qty} ${resource.unit}` }}
              <template v-if="resource.location"> · {{ resource.location }}</template>
            </p>
          </div>
          <span class="guest-badge">扫码登记</span>
        </section>

        <AppDownloadPromo />

        <section v-if="!identityMode" class="identity-card">
          <span class="identity-eyebrow">请先选择使用身份</span>
          <h2>你是否为网站用户？</h2>
          <p>网站用户请登录后按正常预约/借用规则办理；非网站用户可填写信息临时使用。</p>
          <div class="identity-actions">
            <button type="button" class="identity-option website" @click="chooseWebsite">
              <span class="identity-icon"><UserRound :size="21" /></span>
              <span>
                <b>我是网站用户</b>
                <em>{{ authenticated ? '当前已登录，前往网站办理' : '长期预约或借用需注册/登录成为网站用户' }}</em>
              </span>
            </button>
            <button type="button" class="identity-option guest" :disabled="authenticated" @click="chooseGuest">
              <span class="identity-icon"><Smartphone :size="21" /></span>
              <span>
                <b>我不是网站用户</b>
                <em>{{ authenticated ? '当前设备已登录，请使用网站流程' : '无需登录，填写姓名和学号临时使用' }}</em>
              </span>
            </button>
          </div>
          <p class="long-term-note">临时使用仅限本次即时使用。如需长期预约或借用资源，请注册/登录成为网站用户。</p>
        </section>

        <template v-else-if="identityMode === 'guest'">
        <button type="button" class="identity-back" @click="identityMode = ''"><ChevronLeft :size="14" />重新选择身份</button>

        <section v-if="completed" class="result-card success">
          <span class="result-icon"><Check :size="17" /></span>
          <div>
            <h2>使用已完成</h2>
            <p>资源占用已释放，可以关闭此页面。</p>
          </div>
        </section>

        <section v-else-if="active && active.status === 'confirmed'" class="result-card active">
          <span class="result-icon"><Clock3 :size="17" /></span>
          <div>
            <h2>正在使用中</h2>
            <p>{{ active.guest_name }} · 学号 {{ active.guest_student_no }}</p>
            <p>开始时间：{{ active.start_time }}<template v-if="active.expire_time"> · 建议在 {{ active.expire_time }} 前完成</template></p>
          </div>
          <button class="guest-primary compact" @click="mode = 'finish'">登记使用完成</button>
        </section>

        <section class="guest-form-card">
          <div class="mode-tabs">
            <button type="button" :class="{ on: mode === 'start' }" @click="mode = 'start'">开始使用</button>
            <button type="button" :class="{ on: mode === 'finish' }" @click="mode = 'finish'">结束使用</button>
          </div>

          <p class="mode-note">
            {{ mode === 'start'
              ? '首次扫码请填写信息开始临时使用；使用结束后需要再次扫码登记。'
              : '再次扫码时填写与开始使用时相同的姓名和学号，即可完成使用。' }}
          </p>

          <div class="guest-form">
            <label>
              <span>姓名 <i>必填</i></span>
              <input v-model.trim="form.name" maxlength="30" autocomplete="name" placeholder="请输入姓名" />
            </label>
            <label>
              <span>学号 <i>必填</i></span>
              <input v-model.trim="form.student_no" maxlength="40" autocomplete="off" placeholder="请输入学号" />
            </label>
            <label v-if="mode === 'start' && !resource.is_space && Number(resource.available_qty) > 1">
              <span>使用数量</span>
              <input v-model.number="form.qty" type="number" min="1" :max="resource.available_qty" inputmode="numeric" />
            </label>
            <label v-if="hasField('phone')">
              <span>手机号 <em>选填</em></span>
              <input v-model.trim="form.phone" maxlength="30" inputmode="tel" autocomplete="tel" placeholder="便于资源负责人联系" />
            </label>
            <label v-if="hasField('org')">
              <span>单位 / 班级 <em>选填</em></span>
              <input v-model.trim="form.org" maxlength="60" placeholder="如：机械学院 2024 级" />
            </label>
            <label v-if="hasField('purpose')" class="full">
              <span>用途说明 <em>选填</em></span>
              <textarea v-model.trim="form.purpose" maxlength="200" rows="3" placeholder="简单说明使用用途" />
            </label>

            <div v-if="mode === 'finish'" class="photo-field full" @click="pickPhoto">
              <input ref="photoRef" type="file" accept="image/*" capture="environment" hidden @change="onPhoto" />
              <img v-if="returnImage" :src="returnImage" alt="使用完成照片" />
              <template v-else>
                <b><Camera :size="16" />上传使用完成照片</b>
                <span>选填，可以不上传直接完成</span>
              </template>
            </div>
          </div>

          <p v-if="formError" class="guest-error">{{ formError }}</p>
          <p v-if="successMessage" class="guest-success">{{ successMessage }}</p>

          <button class="guest-primary" :disabled="submitting" @click="submit">
            {{ submitting ? '提交中…' : (mode === 'start' ? '确认开始使用' : '确认使用完成') }}
          </button>
          <p class="guest-rule">姓名和学号用于匹配本次使用记录，请两次扫码时保持一致。</p>
        </section>
        </template>

        <footer class="guest-footer">
          <span>Engineer-Compass</span>
          <button type="button" class="footer-link" @click="chooseWebsite">网站用户登录办理</button>
        </footer>
      </template>
    </section>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { Building2, Camera, Check, ChevronLeft, Clock3, Package, Smartphone, UserRound } from '@lucide/vue';
import { api } from '../../api.js';
import { compressImage } from '../../utils/imageCompress.js';
import AppDownloadPromo from '../AppDownloadPromo.vue';

const route = useRoute();
const token = computed(() => String(route.params.token || ''));
const storageKey = computed(() => `ec_guest_use_${token.value}`);
const resource = ref(null);
const active = ref(null);
const loading = ref(true);
const submitting = ref(false);
const loadError = ref('');
const formError = ref('');
const successMessage = ref('');
const completed = ref(false);
const mode = ref('start');
const identityMode = ref('');
const authenticated = ref(false);
const websiteRedirect = ref('');
const returnImage = ref('');
const photoRef = ref(null);
const form = reactive({
  name: '', student_no: '', phone: '', org: '', purpose: '', qty: 1,
});

function hasField(key) {
  return Array.isArray(resource.value?.form_fields) && resource.value.form_fields.includes(key);
}
function saveSession(booking) {
  localStorage.setItem(storageKey.value, JSON.stringify({
    session_token: booking.session_token,
    name: booking.guest_name,
    student_no: booking.guest_student_no,
  }));
}
function readSession() {
  try { return JSON.parse(localStorage.getItem(storageKey.value) || 'null'); } catch { return null; }
}
function clearSession() {
  localStorage.removeItem(storageKey.value);
}
function fillIdentity(identity) {
  if (!identity) return;
  form.name = identity.name || identity.guest_name || '';
  form.student_no = identity.student_no || identity.guest_student_no || '';
}
function chooseWebsite() {
  const target = websiteRedirect.value
    || `/booking/${resource.value?.project_id || ''}?resource=${resource.value?.resource_id || ''}&use=1`;
  if (authenticated.value) {
    window.location.href = target;
    return;
  }
  window.location.href = `/login?redirect=${encodeURIComponent(target)}`;
}
async function chooseGuest() {
  if (authenticated.value) return;
  identityMode.value = 'guest';
  const saved = readSession();
  if (saved) {
    fillIdentity(saved);
    await lookup(saved);
  }
}
async function lookup(identity) {
  if (!identity?.session_token || !identity?.name || !identity?.student_no) return;
  try {
    const d = await api.publicResourceUseLookup(token.value, {
      guest_session_token: identity.session_token,
      name: identity.name,
      student_no: identity.student_no,
    });
    active.value = d.booking;
    mode.value = 'finish';
  } catch {
    clearSession();
  }
}
async function load() {
  loading.value = true;
  try {
    const d = await api.publicResourceUse(token.value);
    resource.value = d.resource;
    authenticated.value = !!d.authenticated;
    websiteRedirect.value = d.redirect || '';
  } catch (error) {
    loadError.value = error.message || '二维码已失效';
  } finally {
    loading.value = false;
  }
}
function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('照片读取失败'));
    reader.readAsDataURL(file);
  });
}
function pickPhoto() {
  photoRef.value?.click();
}
async function onPhoto(event) {
  const raw = event.target.files?.[0];
  event.target.value = '';
  if (!raw) return;
  try {
    let file = await compressImage(raw, { maxEdge: 1200, quality: 0.72 });
    let url = await toDataUrl(file);
    if (url.length > 380000) {
      file = await compressImage(raw, { maxEdge: 900, quality: 0.55 });
      url = await toDataUrl(file);
    }
    returnImage.value = url;
  } catch (error) {
    formError.value = error.message || '照片处理失败';
  }
}
async function submit() {
  formError.value = '';
  successMessage.value = '';
  if (!form.name || !form.student_no) {
    formError.value = '姓名和学号必填';
    return;
  }
  submitting.value = true;
  try {
    if (mode.value === 'start') {
      const d = await api.publicResourceUseStart(token.value, {
        name: form.name,
        student_no: form.student_no,
        phone: form.phone,
        org: form.org,
        purpose: form.purpose,
        qty: Number(form.qty || 1),
      });
      active.value = d.booking;
      saveSession(d.booking);
      successMessage.value = '使用已开始。完成使用后请再次扫描同一个二维码。';
    } else {
      const saved = readSession();
      const d = await api.publicResourceUseComplete(token.value, {
        guest_session_token: saved?.session_token || '',
        name: form.name,
        student_no: form.student_no,
        return_image: returnImage.value,
      });
      active.value = d.booking;
      completed.value = true;
      clearSession();
      successMessage.value = d.message || '使用已完成';
    }
  } catch (error) {
    formError.value = error.message || '提交失败';
  } finally {
    submitting.value = false;
  }
}
onMounted(load);
</script>

<style scoped>
.guest-use-page {
  min-height: 100vh;
  padding: 24px 14px 40px;
  background: linear-gradient(160deg, #eef6ff 0%, #f8fafc 44%, #eef7f2 100%);
  color: #0f172a;
}
.guest-shell { width: min(560px, 100%); margin: 0 auto; }
.guest-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
.guest-logo {
  width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center;
  background: #0f766e; color: white; font-weight: 800; font-size: 13px;
}
.guest-brand b { display: block; font-size: 15px; }
.guest-brand span { display: block; margin-top: 2px; font-size: 12px; color: #64748b; }
.guest-state {
  min-height: 50vh; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 12px; text-align: center; color: #64748b;
}
.guest-state.error h1 { margin: 0; color: #0f172a; font-size: 22px; }
.guest-spinner {
  width: 24px; height: 24px; border-radius: 999px; border: 3px solid #cbd5e1; border-top-color: #0f766e;
  animation: spin .8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.resource-hero {
  display: flex; align-items: center; gap: 14px; padding: 18px;
  border-radius: 8px; background: #fff; border: 1px solid #dbe5ee; box-shadow: 0 10px 28px rgba(15, 23, 42, .06);
}
.resource-mark { width: 48px; height: 48px; display: grid; place-items: center; border-radius: 8px; background: #ecfdf5; font-size: 25px; }
.resource-copy { min-width: 0; flex: 1; }
.resource-copy span { font-size: 12px; color: #64748b; }
.resource-copy h1 { margin: 3px 0 5px; font-size: clamp(21px, 7vw, 28px); line-height: 1.25; overflow-wrap: anywhere; }
.resource-copy p { margin: 0; font-size: 13px; color: #64748b; line-height: 1.5; }
.guest-badge { align-self: flex-start; border-radius: 999px; padding: 4px 9px; background: #dbeafe; color: #1d4ed8; font-size: 11px; white-space: nowrap; }
.identity-card {
  margin-top: 12px; padding: 20px; border-radius: 8px; background: #fff; border: 1px solid #dbe5ee;
  box-shadow: 0 12px 32px rgba(15, 23, 42, .05);
}
.identity-eyebrow { font-size: 11.5px; color: #0f766e; font-weight: 700; letter-spacing: .04em; }
.identity-card h2 { margin: 6px 0 7px; font-size: 21px; }
.identity-card > p { margin: 0; font-size: 13px; color: #64748b; line-height: 1.65; }
.identity-actions { display: grid; gap: 10px; margin-top: 16px; }
.long-term-note { margin: 14px 0 0; padding: 10px 12px; border-radius: 7px; background: #fffbeb; color: #92400e; font-size: 12px; line-height: 1.6; }
.identity-option {
  display: flex; align-items: center; gap: 12px; width: 100%; border: 1px solid #dbe5ee; border-radius: 8px;
  padding: 15px; background: #fff; text-align: left; color: #0f172a; cursor: pointer;
}
.identity-option:hover:not(:disabled) { border-color: #0f766e; background: #f0fdfa; }
.identity-option:disabled { opacity: .5; cursor: not-allowed; }
.identity-option.website { border-color: #bfdbfe; background: #f8fbff; }
.identity-icon { width: 38px; height: 38px; border-radius: 8px; display: grid; place-items: center; background: #e2e8f0; font-size: 20px; flex: none; }
.identity-option span:last-child { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.identity-option b { font-size: 14.5px; }
.identity-option em { font-style: normal; font-size: 12px; line-height: 1.5; color: #64748b; }
.identity-back {
  border: 0; padding: 10px 0; margin-top: 4px; background: transparent; color: #0f766e;
  font-size: 12.5px; cursor: pointer;
}
.result-card {
  margin-top: 12px; padding: 14px 16px; border-radius: 8px; display: flex; align-items: center; gap: 12px;
  border: 1px solid #bbf7d0; background: #f0fdf4;
}
.result-card.active { border-color: #bfdbfe; background: #eff6ff; }
.result-icon { width: 34px; height: 34px; border-radius: 999px; display: grid; place-items: center; background: #16a34a; color: #fff; font-weight: 800; flex: none; }
.result-card.active .result-icon { background: #2563eb; }
.result-card div { flex: 1; min-width: 0; }
.result-card h2 { margin: 0; font-size: 16px; }
.result-card p { margin: 4px 0 0; font-size: 12.5px; color: #64748b; line-height: 1.5; }
.guest-form-card {
  margin-top: 12px; padding: 18px; border-radius: 8px; background: #fff; border: 1px solid #dbe5ee;
  box-shadow: 0 12px 32px rgba(15, 23, 42, .05);
}
.mode-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 4px; border-radius: 8px; background: #f1f5f9; }
.mode-tabs button { border: 0; border-radius: 6px; padding: 10px; background: transparent; color: #64748b; font-size: 14px; cursor: pointer; }
.mode-tabs button.on { background: #fff; color: #0f766e; font-weight: 700; box-shadow: 0 2px 8px rgba(15, 23, 42, .08); }
.mode-note { margin: 12px 0 16px; font-size: 12.5px; line-height: 1.6; color: #64748b; }
.guest-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.guest-form label { display: flex; flex-direction: column; gap: 6px; }
.guest-form label.full, .photo-field { grid-column: 1 / -1; }
.guest-form label span { font-size: 13px; font-weight: 600; color: #334155; }
.guest-form label i { color: #dc2626; font-style: normal; font-size: 11px; margin-left: 3px; }
.guest-form label em { color: #94a3b8; font-style: normal; font-size: 11px; margin-left: 3px; }
.guest-form input, .guest-form textarea {
  width: 100%; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 7px;
  padding: 11px 12px; background: #fff; color: #0f172a; font: inherit; font-size: 14px; outline: none;
}
.guest-form input:focus, .guest-form textarea:focus { border-color: #0f766e; box-shadow: 0 0 0 3px rgba(15, 118, 110, .1); }
.guest-form textarea { resize: vertical; }
.photo-field {
  min-height: 120px; border: 1px dashed #94a3b8; border-radius: 8px; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
  color: #0f766e; background: #f8fafc; cursor: pointer; text-align: center; padding: 12px;
}
.photo-field img { width: 100%; max-height: 230px; object-fit: contain; }
.photo-field span { font-size: 12px; color: #94a3b8; }
.guest-primary {
  width: 100%; margin-top: 16px; border: 0; border-radius: 8px; padding: 13px 18px;
  background: #0f766e; color: #fff; font-size: 15px; font-weight: 700; cursor: pointer;
}
.guest-primary:disabled { opacity: .55; cursor: wait; }
.guest-primary.compact { width: auto; margin: 0; padding: 9px 12px; font-size: 12.5px; white-space: nowrap; }
.guest-rule { margin: 10px 0 0; text-align: center; color: #94a3b8; font-size: 11.5px; line-height: 1.55; }
.guest-error, .guest-success { margin: 12px 0 0; padding: 10px 12px; border-radius: 7px; font-size: 13px; }
.guest-error { color: #b91c1c; background: #fef2f2; }
.guest-success { color: #166534; background: #f0fdf4; }
.guest-footer { display: flex; justify-content: space-between; gap: 12px; margin-top: 18px; font-size: 12px; color: #94a3b8; }
.footer-link { border: 0; padding: 0; background: transparent; color: #0f766e; font: inherit; cursor: pointer; }
@media (max-width: 520px) {
  .guest-use-page { padding: 16px 10px 30px; }
  .resource-hero { align-items: flex-start; padding: 14px; }
  .guest-badge { display: none; }
  .guest-form { grid-template-columns: 1fr; }
  .guest-form label.full, .photo-field { grid-column: auto; }
  .result-card { align-items: flex-start; flex-wrap: wrap; }
  .guest-primary.compact { width: 100%; }
}
</style>
