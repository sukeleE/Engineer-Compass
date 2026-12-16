<template>
  <view>
    <view v-if="notice && bannerVisible" class="card notice-bar" @click="openNotice">
      <text class="nb-icon">📢</text>
      <view class="nb-main">
        <text class="nb-title ellipsis">{{ notice.pinned ? '【置顶】' : '' }}{{ notice.title }}</text>
        <text class="nb-desc ellipsis">{{ notice.content }}</text>
      </view>
      <text class="nb-arrow app-chevron right lg"></text>
      <text class="nb-close" @click.stop="dismissNotice">✕</text>
    </view>

    <view v-if="notice && noticeOpen" class="modal-mask" @click="closeNotice">
      <view class="modal" @click.stop>
        <view class="modal-title">{{ notice.title }}</view>
        <scroll-view scroll-y class="modal-scroll">
          <view class="notice-content">{{ notice.content }}</view>
        </scroll-view>
        <button class="btn btn-primary modal-btn" @click="closeNotice">我知道了</button>
      </view>
    </view>
  </view>
</template>

<script setup>
// 前台公告：仅未读公告显示顶部横幅；用户打开/关闭弹窗即视为已读，横幅立即撤掉并归档到消息中心
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { api } from '../utils/api.js';
import { isAnnouncementRead, markAnnouncementRead } from '../utils/announcements.js';

const notice = ref(null);
const noticeOpen = ref(false);
const bannerVisible = ref(false);

async function reload() {
  try {
    let list = await api.announcementList().catch(() => null);
    if (!Array.isArray(list)) {
      const latest = await api.latestAnnouncement().catch(() => null);
      list = latest ? [latest] : [];
    }
    const n = list.find((x) => x && !isAnnouncementRead(x.id)) || null;
    if (!n) {
      notice.value = null;
      bannerVisible.value = false;
      noticeOpen.value = false;
      return;
    }
    notice.value = n;
    bannerVisible.value = true;
    if (n.popup) {
      // 弹窗公告首次直接展示，并立即视为已读；顶部横幅不再占用
      bannerVisible.value = false;
      noticeOpen.value = true;
      markAnnouncementRead(n.id);
    }
  } catch {
    notice.value = null;
  }
}

function openNotice() {
  if (notice.value) markAnnouncementRead(notice.value.id);
  bannerVisible.value = false;
  noticeOpen.value = true;
}

function closeNotice() {
  noticeOpen.value = false;
  bannerVisible.value = false;
  notice.value = null;
}

function dismissNotice() {
  if (notice.value) markAnnouncementRead(notice.value.id);
  noticeOpen.value = false;
  bannerVisible.value = false;
  notice.value = null;
}

function onAnnouncementRead(id) {
  if (notice.value && Number(notice.value.id) === Number(id)) bannerVisible.value = false;
}

onMounted(() => {
  try { uni.$on('announcement:read', onAnnouncementRead); } catch { /* 忽略 */ }
  reload();
});
onBeforeUnmount(() => {
  try { uni.$off('announcement:read', onAnnouncementRead); } catch { /* 忽略 */ }
});
defineExpose({ reload });
</script>

<style lang="scss" scoped>
.notice-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
  background: linear-gradient(135deg, #eff6ff, #f0f9ff);
}
.nb-icon { font-size: 44rpx; }
.nb-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.nb-title { font-size: 27rpx; font-weight: 700; color: #1e40af; }
.nb-desc { font-size: 23rpx; color: #64748b; }
.nb-arrow { font-size: 40rpx; color: #94a3b8; }
.nb-close { font-size: 24rpx; color: #94a3b8; padding: 10rpx 4rpx 10rpx 10rpx; }
.modal-mask { position: fixed; inset: 0; background: rgba(15,23,42,0.45); z-index: 100; display: flex; align-items: center; justify-content: center; padding: 48rpx; }
.modal { width: 100%; background: #fff; border-radius: 24rpx; padding: 32rpx; max-height: 76vh; display: flex; flex-direction: column; }
.modal-title { font-size: 32rpx; font-weight: 800; text-align: center; margin-bottom: 18rpx; }
.modal-scroll { max-height: 50vh; }
.notice-content { font-size: 27rpx; color: #334155; line-height: 1.8; white-space: pre-wrap; }
.modal-btn { margin-top: 20rpx; }
</style>
