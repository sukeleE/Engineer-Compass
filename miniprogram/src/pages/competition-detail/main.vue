<template>
  <view class="v2-page with-bottom">
    <view v-if="loading" class="v2-empty">
      <text class="v2-empty-title">正在读取竞赛详情</text>
      <text class="v2-empty-copy">信息来自竞赛知识库。</text>
    </view>

    <block v-else-if="comp">
      <view v-if="comp.status === 'pending'" class="v2-inline-note">
        该竞赛由用户提交，信息尚未完成人工核验，请以官方通知为准。
      </view>

      <view class="v2-detail-hero">
        <view class="v2-detail-kicker">
          <text>{{ comp.type || '工科竞赛' }}</text>
          <text>·</text>
          <text>难度 {{ comp.difficulty || '待定' }}</text>
        </view>
        <view class="v2-detail-title">{{ comp.name }}</view>
        <view v-if="comp.intro" class="v2-detail-copy">{{ comp.intro }}</view>
        <view class="v2-source-line">
          <view class="v2-source-dot"></view>
          <text>{{ sourceState }}</text>
        </view>
      </view>

      <view class="v2-fit-panel">
        <view class="v2-fit-head">
          <view>
            <view class="detail-section-label">匹配判断</view>
            <view class="v2-fit-title">为什么适合你</view>
          </view>
          <StatusPill :label="`${fit.score} 适配`" :tone="fitTone" dot />
        </view>
        <view class="v2-progress">
          <view class="v2-progress-fill" :style="{ width: fit.score + '%' }"></view>
        </view>
        <view class="v2-fit-reasons">
          <text v-for="reason in fit.reasons" :key="reason" class="v2-fit-reason">{{ reason }}</text>
        </view>
      </view>

      <view class="v2-block">
        <SectionHeading title="参赛信息" note="报名、赛程与组队要求" tone="blue" />
        <view class="v2-info-list">
          <view v-if="comp.suitable_major" class="v2-info-row">
            <text class="v2-info-label">适合专业</text>
            <text class="v2-info-value">{{ comp.suitable_major }}</text>
          </view>
          <view v-if="comp.team" class="v2-info-row">
            <text class="v2-info-label">组队要求</text>
            <text class="v2-info-value">{{ comp.team }}</text>
          </view>
          <view v-if="comp.sign_start || comp.sign_end" class="v2-info-row">
            <text class="v2-info-label">报名时间</text>
            <text class="v2-info-value">{{ comp.sign_start || '待公布' }} - {{ comp.sign_end || '待公布' }}</text>
          </view>
          <view v-if="comp.registration_deadline" class="v2-info-row">
            <text class="v2-info-label">报名截止</text>
            <text class="v2-info-value emphasis">{{ comp.registration_deadline }}</text>
          </view>
          <view v-if="comp.competition_start_date || comp.national_time" class="v2-info-row">
            <text class="v2-info-label">比赛时间</text>
            <text class="v2-info-value">{{ comp.competition_start_date || comp.national_time }}</text>
          </view>
          <view v-if="comp.timeline_raw" class="v2-info-row">
            <text class="v2-info-label">赛程节奏</text>
            <text class="v2-info-value">{{ comp.timeline_raw }}</text>
          </view>
          <view v-if="sourceLink" class="v2-info-row" @click="copyLink(sourceLink)">
            <text class="v2-info-label">信息来源</text>
            <text class="v2-info-value link">点击复制官方来源链接</text>
          </view>
        </view>
      </view>

      <view class="v2-block">
        <SectionHeading title="推荐准备顺序" note="按阶段完成技术与验收任务" tone="orange" />
        <view v-if="comp.process?.length" class="v2-stage-list">
          <view v-for="(phase, index) in comp.process" :key="phase.id" class="v2-stage">
            <view class="v2-stage-head">
              <text class="v2-stage-index">{{ String(index + 1).padStart(2, '0') }}</text>
              <text class="v2-stage-title">{{ phase.phase_name }}</text>
            </view>
            <view v-if="phase.phase_desc" class="v2-stage-copy">{{ phase.phase_desc }}</view>
            <view v-if="phase.check_standard" class="v2-stage-check">
              阶段验收：{{ phase.check_standard }}
            </view>
          </view>
        </view>
        <view v-else class="v2-empty">
          <text class="v2-empty-title">备赛流程待完善</text>
          <text class="v2-empty-copy">仍可生成基础计划，后续再补充技术资料。</text>
        </view>
      </view>
    </block>

    <view v-if="comp" class="v2-bottom-bar">
      <button class="v2-button v2-button-primary v2-button-block" @click="openPlanCreate">
        生成备赛计划
      </button>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { api } from '../../utils/api.js';
import { enableShareMenu, shareContent, shareTimelineContent } from '../../utils/share.js';
import { fitCompetition, loadProfile } from '../../utils/mobileV2.js';
import SectionHeading from '../../components/SectionHeading.vue';
import StatusPill from '../../components/StatusPill.vue';

const compId = ref(null);
const comp = ref(null);
const loading = ref(true);
const profile = ref(loadProfile());

const fit = computed(() => fitCompetition(comp.value || {}, profile.value));
const fitTone = computed(() => {
  const score = Number(fit.value.score) || 0;
  if (score >= 80) return 'green';
  if (score >= 65) return 'blue';
  return 'neutral';
});

const sourceLink = computed(() => {
  return comp.value?.date_source_url || comp.value?.official_url || comp.value?.source_url || '';
});

const sourceState = computed(() => {
  if (sourceLink.value) {
    return comp.value?.date_updated_at
      ? `官方信息 · ${String(comp.value.date_updated_at).slice(0, 10)} 更新`
      : '官方信息可追溯';
  }
  if (comp.value?.date_status === 'month_only') return '报名月份已整理 · 具体日期以官网为准';
  return '信息已收录 · 报名日期待官方公布';
});

function copyLink(url) {
  if (!url) return;
  uni.setClipboardData({
    data: url,
    success: () => uni.showToast({ title: '官方链接已复制', icon: 'none' }),
  });
}

function openPlanCreate() {
  uni.navigateTo({ url: `/pages/plan-create/main?id=${compId.value}` });
}

onLoad(async (options) => {
  enableShareMenu();
  profile.value = loadProfile();
  compId.value = Number(options?.id);
  try {
    comp.value = await api.competition(compId.value);
  } finally {
    loading.value = false;
  }
});

onShareAppMessage(() => shareContent({
  title: comp.value?.name || '竞赛详情',
  path: `/pages/competition-detail/main?id=${compId.value}`,
}));

onShareTimeline(() => shareTimelineContent({
  title: comp.value?.name || '竞赛详情',
  query: `id=${compId.value}`,
}));
</script>

<style lang="scss" scoped>
.detail-section-label {
  color: #687386;
  font-size: 20rpx;
  font-weight: 700;
}

.v2-fit-panel {
  background: #ffffff;
  border-color: #e2e7ee;
}

.v2-fit-head {
  align-items: center;
}

.v2-info-list,
.v2-stage {
  border-color: #e2e7ee;
}
</style>
