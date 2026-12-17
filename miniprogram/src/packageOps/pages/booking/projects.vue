<template>
  <view class="v2-page booking-projects-page">
    <button class="booking-scan-hero" @click="scanResource">
      <view class="booking-scan-icon">
        <image src="/static/icons/modules/scan.png" mode="aspectFit" />
      </view>
      <view class="booking-scan-copy">
        <view class="booking-scan-title">扫码使用资源</view>
        <view class="booking-scan-text">扫描设备或场地二维码，直接进入预约与临时使用</view>
      </view>
      <text class="booking-scan-arrow app-chevron right"></text>
    </button>

    <view class="booking-actions">
      <button class="booking-action" @click="goMine">
        <text class="booking-action-title">我的预约</text>
        <text class="booking-action-note">查看进行中记录</text>
      </button>
      <button class="booking-action primary" @click="openCreate">
        <text class="booking-action-title">新建项目</text>
        <text class="booking-action-note">登记新的场地或物品</text>
      </button>
    </view>

    <button v-if="canLab" class="booking-records" @click="goRecords">
      <view>
        <view class="booking-records-title">借用记录管理</view>
        <view class="booking-records-note">预约与临时借用统一台账</view>
      </view>
      <text class="app-chevron right"></text>
    </button>

    <view class="v2-section">
      <SectionHeading title="预约项目" :note="`${list.length} 个可见项目`" tone="green" />

      <view v-if="loading && !list.length" class="v2-empty">
        <text class="v2-empty-title">正在读取预约项目</text>
        <text class="v2-empty-copy">同步场地、设备和物品信息。</text>
      </view>

      <view v-else-if="loadError" class="v2-empty" @click="load">
        <text class="v2-empty-title">项目加载失败</text>
        <text class="v2-empty-copy">{{ loadError }} · 点击重试</text>
      </view>

      <view v-else-if="!list.length" class="v2-empty">
        <text class="v2-empty-title">暂无预约项目</text>
        <text class="v2-empty-copy">创建项目后可以登记场地、设备与物品资源。</text>
      </view>

      <view v-else class="booking-project-list">
        <button
          v-for="project in list"
          :key="project.id"
          class="booking-project"
          @click="openDetail(project)"
        >
          <view class="booking-project-head">
            <view class="booking-project-name">{{ project.name }}</view>
            <StatusPill
              :label="project.status === 'open' ? '开放中' : '已关闭'"
              :tone="project.status === 'open' ? 'green' : 'neutral'"
            />
          </view>
          <view v-if="project.description" class="booking-project-desc">{{ project.description }}</view>
          <view class="booking-project-metrics">
            <text>{{ project.resource_count }} 个资源</text>
            <text v-if="project.canManage" class="pending">待审 {{ project.pending_count }}</text>
            <text>我的预约 {{ project.my_booking_count }}</text>
          </view>
          <view class="booking-project-foot">
            <text>负责人：{{ managerText(project) }}</text>
            <view class="booking-project-go">
              <text>进入</text>
              <text class="app-chevron right sm"></text>
            </view>
          </view>
        </button>
      </view>
    </view>

    <view v-if="createOpen" class="v2-sheet-mask" @click="createOpen = false">
      <view class="v2-sheet" @click.stop>
        <view class="v2-sheet-head">
          <view>
            <view class="v2-sheet-title">新建预约项目</view>
            <view class="booking-sheet-note">先创建项目，再添加场地和设备资源。</view>
          </view>
          <button class="v2-sheet-close" @click="createOpen = false">×</button>
        </view>
        <text class="v2-form-label">项目名称</text>
        <input v-model="form.name" class="v2-input" maxlength="40" placeholder="例如：机器人实验室设备预约" />
        <text class="v2-form-label">项目说明</text>
        <textarea
          v-model="form.description"
          class="booking-textarea"
          maxlength="500"
          placeholder="说明可预约的场地、设备和规则"
        />
        <text class="v2-form-label">默认审批模式</text>
        <picker :range="modeLabels" :value="modeIndex" @change="onMode">
          <view class="v2-picker-value">{{ modeLabels[modeIndex] }}</view>
        </picker>
        <button class="v2-button v2-button-primary v2-button-block booking-sheet-submit" @click="submitCreate">
          创建预约项目
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app';
import SectionHeading from '../../../components/SectionHeading.vue';
import StatusPill from '../../../components/StatusPill.vue';
import { api } from '../../../utils/api.js';
import { ensureLogin, toast } from '../../../utils/guard.js';
import { openResourceScanner } from '../../../utils/resourceScan.js';
import { canAdmin } from '../../utils/adminPerms.js';
import auth from '../../../utils/auth.js';

const canLab = computed(() => canAdmin('lab', auth.user));
const list = ref([]);
const loading = ref(false);
const loadError = ref('');
const createOpen = ref(false);
const form = reactive({ name: '', description: '', default_approve_mode: 'approval' });
const modeLabels = ['审批制（提交后负责人审批）', '先到先得（提交即确认）'];
const modeIndex = ref(0);

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const result = await api.bookingProjects();
    list.value = result.projects || [];
  } catch (error) {
    loadError.value = error.message || '请稍后重试';
  } finally {
    loading.value = false;
  }
}

function managerText(project) {
  const managers = project.managers;
  if (!Array.isArray(managers) || !managers.length) return project.creator_name || '未设置';
  return managers.length === 1 ? managers[0].name : `${managers[0].name} 等 ${managers.length} 人`;
}

function scanResource() {
  openResourceScanner('booking-projects');
}

function openDetail(project) {
  uni.navigateTo({ url: `/packageOps/pages/booking/detail?id=${project.id}` });
}

function goMine() {
  uni.navigateTo({ url: '/packageOps/pages/booking/mine' });
}

function goRecords() {
  uni.navigateTo({ url: '/packageOps/pages/booking/records' });
}

function openCreate() {
  if (!ensureLogin('登录后才能创建预约项目')) return;
  form.name = '';
  form.description = '';
  form.default_approve_mode = 'approval';
  modeIndex.value = 0;
  createOpen.value = true;
}

function onMode(event) {
  modeIndex.value = Number(event.detail.value);
  form.default_approve_mode = modeIndex.value === 0 ? 'approval' : 'first_come';
}

async function submitCreate() {
  if (!form.name.trim()) return toast('请填写项目名称');
  await api.bookingProjectCreate({
    name: form.name.trim(),
    description: form.description.trim(),
    default_approve_mode: form.default_approve_mode,
  });
  createOpen.value = false;
  toast('项目已创建', 'success');
  await load();
}

onShow(load);
onPullDownRefresh(async () => {
  try { await load(); } finally { uni.stopPullDownRefresh(); }
});
</script>

<style lang="scss" scoped>
.booking-projects-page {
  padding-top: 18rpx;
}

.booking-scan-hero {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 18rpx;
  margin: 0;
  padding: 24rpx;
  border-radius: 16rpx;
  background: #126b58;
  color: #ffffff;
  text-align: left;
}

.booking-scan-hero::after {
  border: 0;
}

.booking-scan-icon {
  width: 66rpx;
  height: 66rpx;
  flex: 0 0 66rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14rpx;
  background: #ffffff;
}

.booking-scan-icon image {
  width: 40rpx;
  height: 40rpx;
}

.booking-scan-copy {
  min-width: 0;
  flex: 1;
}

.booking-scan-title {
  font-size: 29rpx;
  font-weight: 800;
}

.booking-scan-text {
  margin-top: 6rpx;
  color: rgba(255, 255, 255, 0.68);
  font-size: 20rpx;
  line-height: 1.5;
}

.booking-scan-arrow {
  color: rgba(255, 255, 255, 0.6);
  font-size: 34rpx;
}

.booking-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14rpx;
  margin-top: 14rpx;
}

.booking-action {
  min-height: 98rpx;
  margin: 0;
  padding: 15rpx 18rpx;
  border-radius: 14rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
  text-align: left;
}

.booking-action::after {
  border: 0;
}

.booking-action.primary {
  background: #edf2ff;
  border-color: #cdd9f2;
}

.booking-action-title {
  display: block;
  color: #172033;
  font-size: 24rpx;
  font-weight: 750;
}

.booking-action-note {
  display: block;
  margin-top: 5rpx;
  color: #687386;
  font-size: 19rpx;
}

.booking-records {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-top: 14rpx;
  padding: 18rpx 20rpx;
  border-radius: 14rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
  text-align: left;
}

.booking-records::after {
  border: 0;
}

.booking-records-title {
  color: #172033;
  font-size: 23rpx;
  font-weight: 750;
}

.booking-records-note {
  margin-top: 4rpx;
  color: #687386;
  font-size: 19rpx;
}

.booking-project-list {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
}

.booking-project {
  width: 100%;
  margin: 0;
  padding: 22rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e2e7ee;
  text-align: left;
}

.booking-project::after {
  border: 0;
}

.booking-project-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.booking-project-name {
  min-width: 0;
  flex: 1;
  color: #172033;
  font-size: 28rpx;
  font-weight: 800;
}

.booking-project-desc {
  display: -webkit-box;
  overflow: hidden;
  margin-top: 9rpx;
  color: #687386;
  font-size: 21rpx;
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.booking-project-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx 18rpx;
  margin-top: 13rpx;
  color: #687386;
  font-size: 20rpx;
}

.booking-project-metrics .pending {
  color: #b56622;
  font-weight: 700;
}

.booking-project-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  margin-top: 14rpx;
  padding-top: 12rpx;
  border-top: 1rpx solid #edf0f4;
  color: #8a94a3;
  font-size: 19rpx;
}

.booking-project-go {
  display: inline-flex;
  align-items: center;
  gap: 5rpx;
}

.booking-sheet-note {
  margin-top: 5rpx;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.5;
}

.booking-textarea {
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

.booking-sheet-submit {
  margin-top: 22rpx;
}
</style>
