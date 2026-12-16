<template>
  <view class="v2-page with-bottom">
    <view v-if="loading" class="v2-empty">
      <text class="v2-empty-title">正在准备计划设置</text>
      <text class="v2-empty-copy">读取竞赛阶段与技能信息。</text>
    </view>

    <block v-else-if="comp">
      <view class="v2-detail-hero">
        <view class="v2-detail-title">制定你的备赛计划</view>
        <view class="v2-detail-copy">
          根据竞赛阶段、每周投入时间和当前基础，安排一份可以直接执行的计划。
        </view>
      </view>

      <view class="plan-preview-summary">
        <view class="plan-preview-item">
          <text class="plan-preview-value">{{ previewWeeks }}</text>
          <text class="plan-preview-label">预计周数</text>
        </view>
        <view class="plan-preview-item">
          <text class="plan-preview-value">{{ phaseCount }}</text>
          <text class="plan-preview-label">备赛阶段</text>
        </view>
        <view class="plan-preview-item">
          <text class="plan-preview-value">{{ weeklyHours }}</text>
          <text class="plan-preview-label">每周小时</text>
        </view>
      </view>

      <SectionHeading title="计划节奏" note="生成后仍可在计划页调整" tone="orange" />
      <view class="v2-form-card">
        <text class="v2-form-label">每周可投入时间</text>
        <view class="v2-choice-row">
          <button
            v-for="hours in [4, 6, 8, 10]"
            :key="hours"
            class="v2-choice"
            :class="{ active: weeklyHours === hours }"
            @click="weeklyHours = hours"
          >
            {{ hours }} 小时
          </button>
        </view>

        <text class="v2-form-label">当前基础</text>
        <view class="v2-choice-row">
          <button
            v-for="item in skillOptions"
            :key="item.value"
            class="v2-choice"
            :class="{ active: skillLevel === item.value }"
            @click="skillLevel = item.value"
          >
            {{ item.label }}
          </button>
        </view>

        <text class="v2-form-label">计划开始日期</text>
        <picker mode="date" :value="startDate" :start="today" @change="onStartDate">
          <view class="v2-picker-value">{{ startDate }}</view>
        </picker>

        <view class="v2-plan-preview">
          预计 {{ previewWeeks }} 周完成。计划将覆盖 {{ phaseCount }} 个阶段，每周安排约
          {{ weeklyHours }} 小时，并在每个阶段保留一次验收或复盘任务。
        </view>
      </view>

      <view v-if="!loggedIn" class="v2-inline-note">
        生成计划需要登录，计划将保存到你的账号并同步到“计划”页。
      </view>
    </block>

    <view v-if="comp" class="v2-bottom-bar">
      <button
        class="v2-button v2-button-primary v2-button-block"
        :disabled="submitting"
        @click="submit"
      >
        {{ submitting ? '正在生成计划…' : '生成我的计划' }}
      </button>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { api } from '../../utils/api.js';
import { auth, isLoggedIn } from '../../utils/auth.js';
import {
  buildRulePlan,
  estimatePlanWeeks,
  loadProfile,
  saveProfile,
  toDateInput,
} from '../../utils/mobileV2.js';
import SectionHeading from '../../components/SectionHeading.vue';

const compId = ref(null);
const comp = ref(null);
const loading = ref(true);
const submitting = ref(false);
const startDate = ref(toDateInput(new Date()));
const today = startDate.value;
const weeklyHours = ref(6);
const skillLevel = ref('zero');
const loggedIn = computed(() => isLoggedIn() && !!auth.user);

const skillOptions = [
  { value: 'zero', label: '零基础' },
  { value: 'basic', label: '有基础' },
  { value: 'project', label: '做过项目' },
];

const profile = computed(() => ({
  ...loadProfile(),
  weeklyHours: weeklyHours.value,
  skillLevel: skillLevel.value,
}));

const previewWeeks = computed(() =>
  comp.value
    ? estimatePlanWeeks(comp.value, profile.value, new Date(startDate.value))
    : 8
);

const phaseCount = computed(() => {
  const count = comp.value?.process?.length || 3;
  return Math.max(1, Math.min(6, count));
});

function onStartDate(event) {
  startDate.value = event.detail.value;
}

function goLogin() {
  const redirect = `/pages/plan-create/main?id=${compId.value}`;
  uni.navigateTo({
    url: `/pages/login/main?redirect=${encodeURIComponent(redirect)}`,
  });
}

async function submit() {
  if (!loggedIn.value) {
    uni.showModal({
      title: '需要登录',
      content: '备赛计划需要保存到账号，是否前往登录？',
      confirmText: '去登录',
      success: (result) => {
        if (result.confirm) goLogin();
      },
    });
    return;
  }

  submitting.value = true;
  uni.showLoading({ title: '生成计划中…', mask: true });
  try {
    const plan = buildRulePlan(comp.value, {
      weeklyHours: weeklyHours.value,
      skillLevel: skillLevel.value,
      startDate: startDate.value,
      profile: profile.value,
    });
    await api.scheduleManual({
      title: plan.title,
      comp_id: plan.comp_id,
      phases: plan.phases,
    });
    saveProfile({
      weeklyHours: weeklyHours.value,
      skillLevel: skillLevel.value,
    });
    uni.hideLoading();
    uni.showToast({ title: '计划已生成', icon: 'success' });
    setTimeout(() => {
      uni.switchTab({ url: '/pages/plans/main' });
    }, 500);
  } catch {
    uni.hideLoading();
  } finally {
    submitting.value = false;
  }
}

onLoad(async (options) => {
  compId.value = Number(options?.id);
  try {
    const savedProfile = loadProfile();
    weeklyHours.value = Number(savedProfile.weeklyHours) || 6;
    skillLevel.value = savedProfile.skillLevel || 'zero';
    comp.value = await api.competition(compId.value);
  } finally {
    loading.value = false;
  }
});
</script>

<style lang="scss" scoped>
.plan-preview-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  overflow: hidden;
  margin-bottom: 28rpx;
  border-radius: 14rpx;
  background: #fff3e4;
  border: 1rpx solid #f0d8bd;
}

.plan-preview-item {
  padding: 20rpx 10rpx;
  text-align: center;
  border-left: 1rpx solid #efddca;
}

.plan-preview-item:first-child {
  border-left: 0;
}

.plan-preview-value {
  display: block;
  color: #b85f1f;
  font-size: 36rpx;
  font-weight: 850;
  line-height: 1;
}

.plan-preview-label {
  display: block;
  margin-top: 8rpx;
  color: #7c5a35;
  font-size: 20rpx;
}

.v2-form-card {
  border-color: #e2e7ee;
}
</style>
