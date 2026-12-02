<template>
  <view class="return-mask" @click="$emit('close')">
    <view class="return-sheet" @click.stop>
      <view class="rs-head">
        <view>
          <text class="rs-title">使用完成 · 拍照归还</text>
          <text class="rs-sub">{{ title }}</text>
        </view>
        <text class="rs-close" @click="$emit('close')">×</text>
      </view>

      <view class="rs-body">
        <text class="rs-label">归还照片（必拍）</text>
        <view class="photo-box" @click="choosePhoto">
          <image v-if="image" :src="image" class="photo" mode="aspectFill" />
          <view v-else class="photo-empty">
            <text class="photo-icon">📷</text>
            <text>拍摄资源归还后的状态或存放位置</text>
          </view>
        </view>
        <text class="rs-tip">照片会随借用记录留档，用于确认物品已归还、设备或教室已恢复原状。</text>
      </view>

      <view class="rs-actions">
        <button class="btn btn-ghost rs-btn" :disabled="busy" @click="$emit('close')">取消</button>
        <button class="btn btn-primary rs-btn" :disabled="busy || !image" @click="submit">
          {{ busy ? '登记中…' : '确认使用完成' }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch } from 'vue';
import { toast } from '../../../../utils/guard.js';

const props = defineProps({
  title: { type: String, default: '' },
  busy: Boolean,
});
const emit = defineEmits(['close', 'confirm']);

const image = ref('');
const thumb = ref('');

watch(() => props.title, () => {
  image.value = '';
  thumb.value = '';
});

function readFileBase64(fp) {
  return new Promise((resolve, reject) => {
    uni.getFileSystemManager().readFile({
      filePath: fp,
      encoding: 'base64',
      success: (r) => resolve(r.data),
      fail: reject,
    });
  });
}

async function choosePhoto() {
  if (props.busy) return;
  const res = await new Promise((resolve, reject) => {
    uni.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      sizeType: ['compressed'],
      success: resolve,
      fail: reject,
    });
  }).catch(() => null);
  if (!res) return;
  let fp = res.tempFiles[0].tempFilePath;
  let url = 'data:image/jpeg;base64,' + await readFileBase64(fp);
  if (url.length > 380000) {
    try {
      const c = await new Promise((resolve, reject) => uni.compressImage({ src: fp, quality: 60, success: resolve, fail: reject }));
      fp = c.tempFilePath;
      url = 'data:image/jpeg;base64,' + await readFileBase64(fp);
    } catch (e) { /* backend size guard */ }
  }
  if (url.length > 380000) return toast('归还照片过大，请重新拍摄');
  image.value = url;
  thumb.value = '';
  try {
    const t = await new Promise((resolve, reject) => uni.compressImage({ src: fp, quality: 40, compressedWidth: 240, success: resolve, fail: reject }));
    const turl = 'data:image/jpeg;base64,' + await readFileBase64(t.tempFilePath);
    if (turl.length <= 60000) thumb.value = turl;
  } catch (e) { /* thumbnail is optional */ }
}

function submit() {
  if (!image.value) return toast('请先拍摄归还照片');
  emit('confirm', { return_image: image.value, return_thumb: thumb.value });
}

</script>

<style lang="scss" scoped>
.return-mask {
  position: fixed;
  inset: 0;
  z-index: 220;
  display: flex;
  align-items: flex-end;
  background: rgba(15, 23, 42, 0.48);
}
.return-sheet {
  width: 100%;
  background: #fff;
  border-radius: 28rpx 28rpx 0 0;
  padding-bottom: env(safe-area-inset-bottom);
}
.rs-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 28rpx 30rpx 18rpx;
  border-bottom: 1rpx solid #e2e8f0;
}
.rs-title { display: block; color: #0f172a; font-size: 32rpx; font-weight: 800; }
.rs-sub { display: block; margin-top: 6rpx; color: #64748b; font-size: 23rpx; }
.rs-close { color: #94a3b8; font-size: 48rpx; line-height: 1; padding: 0 4rpx; }
.rs-body { padding: 24rpx 30rpx; }
.rs-label { display: block; color: #334155; font-size: 26rpx; font-weight: 700; margin-bottom: 14rpx; }
.photo-box {
  height: 300rpx;
  border: 2rpx dashed #93c5fd;
  border-radius: 18rpx;
  overflow: hidden;
  background: #eff6ff;
}
.photo { width: 100%; height: 100%; }
.photo-empty {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  color: #2563eb;
  font-size: 24rpx;
  text-align: center;
  padding: 0 36rpx;
}
.photo-icon { font-size: 56rpx; }
.rs-tip { display: block; margin-top: 14rpx; color: #94a3b8; font-size: 22rpx; line-height: 1.6; }
.rs-actions { display: flex; gap: 16rpx; padding: 16rpx 30rpx 24rpx; }
.rs-btn { flex: 1; height: 86rpx; font-size: 28rpx; }
</style>
