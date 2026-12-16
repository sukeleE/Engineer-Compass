<template>
  <view class="page-wrap detail">
    <view v-if="loading" class="empty"><view class="empty-text">加载中…</view></view>
    <block v-else-if="comp">
      <!-- 待核实提示（AI/用户收录未转正）-->
      <view v-if="comp.status === 'pending'" class="verify-banner">
        <StatusPill label="待核实" tone="orange" dot />
        <text>该竞赛由用户提交，信息待管理员核实，请以官网为准。</text>
      </view>

      <!-- 基础信息 -->
      <view class="card comp-head">
        <text class="comp-kicker">竞赛详情</text>
        <view class="comp-title">{{ comp.name }}</view>
        <view class="meta-row">
          <text class="tag" :style="{ background: typeColor(comp.type) + '1a', color: typeColor(comp.type) }">{{ comp.type || '未分类' }}</text>
          <text class="difficulty">难度 {{ comp.difficulty || '待评估' }}</text>
          <text v-if="comp.cycle" class="text-muted text-small">{{ comp.cycle }}</text>
        </view>
        <view v-if="comp.intro" class="intro">{{ comp.intro }}</view>

        <view class="info-grid">
          <view v-if="comp.suitable_major" class="info-item">
            <text class="info-label">适合专业</text><text class="info-value">{{ comp.suitable_major }}</text>
          </view>
          <view v-if="comp.sign_start || comp.sign_end" class="info-item">
            <text class="info-label">报名时间</text><text class="info-value">{{ comp.sign_start || '?' }} ~ {{ comp.sign_end || '?' }}</text>
          </view>
          <view class="info-item">
            <text class="info-label">报名开始</text><text class="info-value mono">{{ comp.registration_start_date || '官方未公布' }}</text>
          </view>
          <view class="info-item">
            <text class="info-label">报名截止</text><text class="info-value mono deadline">{{ comp.registration_deadline || '官方未公布' }}</text>
          </view>
          <view class="info-item">
            <text class="info-label">比赛开始</text><text class="info-value mono">{{ comp.competition_start_date || '官方未公布' }}</text>
          </view>
          <view class="info-item">
            <text class="info-label">比赛结束</text><text class="info-value mono">{{ comp.competition_end_date || '官方未公布' }}</text>
          </view>
          <view v-if="comp.date_status || comp.date_source_url" class="info-item">
            <text class="info-label">日期状态</text>
            <text class="info-value">{{ dateStatusText(comp.date_status) }}</text>
          </view>
          <view v-if="comp.date_source_url" class="info-item" @click="copyLink(comp.date_source_url)">
            <text class="info-label">日期来源</text>
            <text class="info-value source-link">点击复制官方来源链接</text>
          </view>
          <view v-if="comp.province_time" class="info-item">
            <text class="info-label">省赛时间</text><text class="info-value">{{ comp.province_time }}</text>
          </view>
          <view v-if="comp.national_time" class="info-item">
            <text class="info-label">国赛时间</text><text class="info-value">{{ comp.national_time }}</text>
          </view>
        </view>

        <view v-if="comp.source_url" class="source" @click="copyLink(comp.source_url)">
          <text class="text-small text-muted">信息来源（点击复制）：</text>
          <text class="source-url ellipsis">{{ comp.source_url }}</text>
        </view>
      </view>

      <!-- 分段切换 -->
      <view class="v3-segmented detail-tabs">
        <button v-for="t in tabs" :key="t.key" class="v3-segment" :class="{ active: tab === t.key }" @click="tab = t.key">{{ t.label }}</button>
      </view>

      <!-- 备赛流程 -->
      <block v-if="tab === 'process'">
        <view v-for="(p, i) in comp.process" :key="p.id" class="card phase-card">
          <view class="phase-head">
            <text class="phase-index">{{ i + 1 }}</text>
            <text class="phase-name">{{ p.phase_name }}</text>
            <text v-if="p.suggest_month" class="tag tag-gray">{{ p.suggest_month }}月启动</text>
          </view>
          <view v-if="p.phase_desc" class="phase-desc">{{ p.phase_desc }}</view>
          <view v-if="p.check_standard" class="standard">
            <text class="standard-label">达标要求</text>
            <text class="standard-text">{{ p.check_standard }}</text>
          </view>
        </view>
        <EmptyState v-if="!comp.process?.length" text="暂无备赛流程数据" />
      </block>

      <!-- 技术栈树 -->
      <block v-else-if="tab === 'tree'">
        <view class="card">
          <TechTree
            v-if="tree.length"
            :nodes="tree"
            :resources-by-node="techResources"
            :default-expand-level="1"
          />
          <EmptyState v-else text="暂无技术栈数据" />
        </view>
      </block>

      <!-- 学习资源 -->
      <block v-else>
        <view v-for="g in mediaGroups" :key="g.category" class="media-group">
          <SectionHeading :title="g.label" :note="`${g.items.length} 条资源`" />
          <view v-for="m in g.items" :key="m.id" class="card media-item" @click="copyLink(m.url)">
            <view class="media-title ellipsis">{{ m.title || m.keyword || '学习资源' }}</view>
            <view class="media-meta">
              <text class="tag tag-blue">{{ platformName(m.platform) }}</text>
              <text class="tag tag-gray">{{ resourceTypeName(m.resource_type) }}</text>
              <text v-if="m.provider" class="text-small text-muted ellipsis">{{ m.provider }}</text>
              <text v-if="m.tech_node" class="text-small text-muted ellipsis">{{ m.tech_node }}</text>
            </view>
          </view>
        </view>
        <EmptyState v-if="!mediaGroups.length" text="暂无已核实的真实学习资源" />
      </block>
    </block>

    <!-- 底部操作栏 -->
    <view v-if="comp" class="action-bar">
      <button v-if="AI_UI_ENABLED" class="btn btn-ghost" @click="openChat">AI 问答</button>
      <button v-if="AI_UI_ENABLED" class="btn btn-primary" :disabled="adding" @click="addSchedule">{{ adding ? '生成中…' : '加入备赛日程' }}</button>
      <button v-else class="btn btn-primary" @click="writeManualPlan">手动编写备赛计划</button>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue';
import { onLoad, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { AI_UI_ENABLED } from '../../../utils/features.js';
import { buildTree, typeColor } from '../../../utils/format.js';
import { isLoggedIn } from '../../../utils/auth.js';
import { enableShareMenu, shareContent, shareTimelineContent } from '../../../utils/share.js';
import TechTree from '../../../components/TechTree.vue';
import EmptyState from '../../../components/EmptyState.vue';
import SectionHeading from '../../../components/SectionHeading.vue';
import StatusPill from '../../../components/StatusPill.vue';

const compId = ref(null);
const comp = ref(null);
const loading = ref(true);
const adding = ref(false);
const tab = ref('process');
const tabs = [
  { key: 'process', label: '备赛流程' },
  { key: 'tree', label: '技术栈' },
  { key: 'media', label: '学习资源' },
];

const tree = computed(() => {
  const rows = (comp.value?.process || []).flatMap((p) => p.tech_stack || []);
  return buildTree(rows);
});
const techResources = computed(() => {
  const map = {};
  for (const item of comp.value?.media || []) {
    if (item.category !== 'knowledge' || item.source_type === 'search' || !item.tech_node_id) continue;
    const key = String(item.tech_node_id);
    if (!map[key]) map[key] = [];
    map[key].push(item);
  }
  return map;
});

const MEDIA_CATEGORY = { intro: '竞赛介绍', process: '备赛流程', knowledge: '知识点' };
const mediaGroups = computed(() => {
  const map = new Map();
  for (const m of comp.value?.media || []) {
    if (m.source_type === 'search' || m.category === 'knowledge') continue;
    if (!map.has(m.category)) map.set(m.category, { category: m.category, label: MEDIA_CATEGORY[m.category] || m.category, items: [] });
    map.get(m.category).items.push(m);
  }
  return [...map.values()];
});

function platformName(p) {
  const names = { bilibili: 'B站', zhihu: '知乎', csdn: 'CSDN', wechat: '公众号', douyin: '抖音', cnki: '知网', github: 'GitHub', docs: '官方文档', mooc: '公开课', video: '视频', article: '文章', tencent: '腾讯', robomaster: 'RoboMaster' };
  return names[p] || p || '网络';
}
function resourceTypeName(type) {
  return { docs: '文档', course: '课程', video: '视频', project: '项目', tool: '工具', article: '文章' }[type] || '资源';
}
function dateStatusText(status) {
  return { exact: '已精确到日', partial: '部分日期明确', month_only: '仅公布月份', unknown: '待官方公布' }[status] || '待核验';
}

function copyLink(url) {
  if (!url) return;
  uni.setClipboardData({
    data: url,
    success: () => uni.showToast({ title: '链接已复制，到浏览器打开', icon: 'none' }),
  });
}

function openChat() {
  if (!AI_UI_ENABLED) return;
  const compName = comp.value?.name || '';
  const url = `/packageCompetition/pages/chat/main?id=${compId.value}&name=${encodeURIComponent(compName)}`;
  uni.navigateTo({ url });
}

function writeManualPlan() {
  if (!isLoggedIn()) {
    uni.showModal({
      title: '需要登录',
      content: '备赛日程需登录后保存到你的账号，是否前往登录？',
      confirmText: '去登录',
      success: (m) => { if (m.confirm) uni.navigateTo({ url: '/pages/login/main' }); },
    });
    return;
  }
  uni.navigateTo({ url: `/packagePlan/pages/schedule/edit?comp_id=${compId.value}` });
}

async function addSchedule() {
  if (!AI_UI_ENABLED) return;
  if (!isLoggedIn()) {
    uni.showModal({
      title: '需要登录',
      content: '备赛日程需登录后保存到你的账号，是否前往登录？',
      confirmText: '去登录',
      success: (m) => { if (m.confirm) uni.navigateTo({ url: '/pages/login/main' }); },
    });
    return;
  }
  adding.value = true;
  uni.showLoading({ title: 'AI 生成计划中…', mask: true });
  try {
    await api.scheduleAdd(compId.value);
    uni.hideLoading();
    uni.showModal({
      title: '已加入日程',
      content: 'AI 备赛计划已生成，是否立即查看？',
      confirmText: '去查看',
      success: (m) => { if (m.confirm) uni.switchTab({ url: '/pages/plans/main' }); },
    });
  } catch (e) {
    uni.hideLoading();
    // request 层已统一 toast
  } finally {
    adding.value = false;
  }
}

onLoad((options) => {
  enableShareMenu();
  compId.value = Number(options.id);
  api.competition(compId.value)
    .then((data) => { comp.value = data; })
    .finally(() => { loading.value = false; });
});
onShareAppMessage(() => shareContent({
  title: comp.value?.name || '竞赛详情',
  path: `/packageCompetition/pages/detail/main?id=${compId.value}`,
}));
onShareTimeline(() => shareTimelineContent({
  title: comp.value?.name || '竞赛详情',
  query: `id=${compId.value}`,
}));
</script>

<style lang="scss" scoped>
.verify-banner {
  background: #fef3c7;
  color: #b45309;
  font-size: 25rpx;
  border-radius: 14rpx;
  padding: 18rpx 24rpx;
  margin-bottom: 20rpx;
}
.comp-title { font-size: 38rpx; font-weight: 800; color: #1e293b; line-height: 1.35; }
.meta-row { display: flex; align-items: center; gap: 16rpx; margin-top: 18rpx; flex-wrap: wrap; }
.tag { display: inline-flex; padding: 4rpx 14rpx; border-radius: 8rpx; font-size: 22rpx; }
.stars { color: #f59e0b; font-size: 24rpx; letter-spacing: 2rpx; }
.intro { margin-top: 20rpx; color: #475569; font-size: 27rpx; line-height: 1.7; }
.info-grid { margin-top: 20rpx; border-top: 1rpx solid #f1f5f9; padding-top: 16rpx; }
.info-item { display: flex; padding: 10rpx 0; gap: 20rpx; }
.info-label { color: #94a3b8; font-size: 25rpx; width: 130rpx; flex-shrink: 0; }
.info-value { color: #334155; font-size: 25rpx; flex: 1; }
.info-value.mono { font-family: monospace; }
.info-value.deadline { color: #dc2626; font-weight: 700; }
.info-value.source-link { color: #2563eb; }
.source { display: flex; align-items: center; margin-top: 14rpx; gap: 8rpx; }
.source-url { color: #2563eb; font-size: 24rpx; flex: 1; }

.seg {
  display: flex;
  background: #fff;
  border-radius: 16rpx;
  padding: 8rpx;
  margin-bottom: 20rpx;
  border: 1rpx solid #e2e8f0;
}
.seg-item {
  flex: 1;
  text-align: center;
  height: 68rpx;
  line-height: 68rpx;
  font-size: 27rpx;
  color: #64748b;
  border-radius: 12rpx;
}
.seg-item.active { background: #2563eb; color: #fff; font-weight: 600; }

.phase-head { display: flex; align-items: center; gap: 14rpx; }
.phase-index {
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background: #2563eb;
  color: #fff;
  text-align: center;
  line-height: 44rpx;
  font-size: 25rpx;
  font-weight: 700;
  flex-shrink: 0;
}
.phase-name { font-size: 30rpx; font-weight: 700; color: #1e293b; flex: 1; }
.phase-desc { margin-top: 16rpx; color: #475569; font-size: 26rpx; line-height: 1.7; }
.standard { margin-top: 16rpx; background: #f0fdf4; border-radius: 12rpx; padding: 16rpx 20rpx; }
.standard-label { color: #166534; font-size: 24rpx; font-weight: 700; display: block; margin-bottom: 6rpx; }
.standard-text { color: #15803d; font-size: 25rpx; line-height: 1.6; }

.media-group { margin-bottom: 10rpx; }
.media-item { margin-bottom: 14rpx; }
.media-title { font-size: 28rpx; font-weight: 600; color: #1e293b; }
.media-meta { display: flex; align-items: center; gap: 12rpx; margin-top: 12rpx; }
.tag-blue { background: #eff6ff; color: #2563eb; }
.tag-gray { background: #f1f5f9; color: #64748b; }

/* v3 competition detail */
.detail { padding-bottom: calc(150rpx + env(safe-area-inset-bottom)); }
.verify-banner {
  display: flex;
  align-items: flex-start;
  gap: 10rpx;
  margin-bottom: 12rpx;
  padding: 13rpx 15rpx;
  border: 1rpx solid #ead7bd;
  border-radius: 10rpx;
  background: #fff8ec;
  color: #8a5b0a;
  font-size: 19rpx;
  line-height: 1.55;
}
.comp-head { padding: 18rpx; }
.comp-kicker { display: block; color: #244f9e; font-size: 18rpx; font-weight: 700; }
.comp-title { margin-top: 5rpx; color: #172033; font-size: 30rpx; line-height: 1.4; }
.meta-row { gap: 9rpx; margin-top: 11rpx; }
.difficulty { color: #586376; font-size: 19rpx; }
.intro { margin-top: 12rpx; color: #4f5a6c; font-size: 21rpx; line-height: 1.65; }
.info-grid { margin-top: 12rpx; padding-top: 9rpx; border-color: #edf0f4; }
.info-item { gap: 12rpx; padding: 7rpx 0; }
.info-label { width: 122rpx; color: #8a94a3; font-size: 19rpx; }
.info-value { color: #303a4b; font-size: 20rpx; line-height: 1.5; }
.info-value.deadline { color: #a33a35; }
.info-value.source-link { color: #244f9e; }
.source { margin-top: 9rpx; padding-top: 9rpx; border-top: 1rpx solid #edf0f4; }
.source-url { color: #244f9e; font-size: 19rpx; }
.detail-tabs { margin: 13rpx 0 12rpx; }
.phase-card { padding: 16rpx; }
.phase-head { align-items: flex-start; gap: 10rpx; }
.phase-index {
  width: 38rpx;
  height: 38rpx;
  background: #172033;
  font-size: 19rpx;
  line-height: 38rpx;
}
.phase-name { color: #172033; font-size: 23rpx; }
.phase-desc { margin-top: 10rpx; color: #4f5a6c; font-size: 20rpx; line-height: 1.6; }
.standard { margin-top: 10rpx; padding: 10rpx 12rpx; border-radius: 8rpx; background: #e8f4f0; }
.standard-label { margin-bottom: 3rpx; color: #126b58; font-size: 18rpx; }
.standard-text { color: #126b58; font-size: 20rpx; }
.media-group { margin-bottom: 9rpx; }
.media-item { margin-bottom: 9rpx; padding: 15rpx 16rpx; }
.media-title { color: #303a4b; font-size: 22rpx; }
.media-meta { gap: 7rpx; margin-top: 8rpx; flex-wrap: wrap; }
.action-bar { padding: 12rpx 16rpx calc(12rpx + env(safe-area-inset-bottom)); border-color: #e2e7ee; background: rgba(255, 255, 255, 0.98); }
.action-bar .btn { min-height: 66rpx; height: 66rpx; font-size: 21rpx; }
</style>
