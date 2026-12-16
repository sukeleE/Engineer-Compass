<template>
  <view class="team-context-bar">
    <view class="team-context-dot"></view>
    <view class="team-context-copy">
      <text class="team-context-title">{{ teamName }} · {{ moduleLabel }}</text>
      <text class="team-context-meta">{{ identityText }}</text>
    </view>
    <slot></slot>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { api } from '../utils/api.js';

const props = defineProps({
  teamId: { type: [Number, String], default: 0 },
  moduleLabel: { type: String, default: '' },
  detail: { type: Object, default: null },
});

const remote = ref(null);

watch(
  () => [props.teamId, props.detail],
  async ([teamId, detail]) => {
    if (detail || !Number(teamId)) return;
    try {
      remote.value = await api.teamDetail(Number(teamId));
    } catch {
      remote.value = null;
    }
  },
  { immediate: true }
);

const source = computed(() => props.detail || remote.value || null);
const teamName = computed(() => source.value?.team?.name || '当前小组');
const myMember = computed(() => {
  const data = source.value;
  if (!data) return null;
  const uid = data.me?.user_id || data.me?.id;
  return (data.members || []).find((member) => Number(member.id || member.user_id) === Number(uid))
    || (data.members || []).find((member) => member.is_me)
    || null;
});
const identityText = computed(() => {
  const data = source.value;
  if (!data) return '正在读取身份…';
  if (data.me?.is_owner) return '组长 · 可管理全部模块';
  const dept = myMember.value?.department_name || data.me?.department_name;
  const role = myMember.value?.role_name || myMember.value?.role_names?.[0] || data.me?.role?.name || '成员';
  return [dept, role].filter(Boolean).join(' · ');
});
</script>

<style lang="scss" scoped>
.team-context-bar {
  display: flex;
  min-height: 70rpx;
  align-items: center;
  gap: 11rpx;
  margin-bottom: 14rpx;
  padding: 12rpx 15rpx;
  border: 1rpx solid #dce5df;
  border-radius: 12rpx;
  background: #f2f8f5;
}

.team-context-dot {
  width: 11rpx;
  height: 11rpx;
  flex: 0 0 11rpx;
  border-radius: 50%;
  background: #16836b;
  box-shadow: 0 0 0 5rpx #e1f0ea;
}

.team-context-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2rpx;
}

.team-context-title {
  overflow: hidden;
  color: #264b42;
  font-size: 19rpx;
  font-weight: 720;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-context-meta {
  overflow: hidden;
  color: #638178;
  font-size: 16rpx;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
