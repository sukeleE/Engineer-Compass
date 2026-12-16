<template>
  <el-dialog model-value title="使用完成确认" width="460px" append-to-body destroy-on-close @close="emit('close')">
    <p class="br-tip">确认后该预约或临时借用将立即结束并释放占用。照片为可选项，可直接确认完成。</p>
    <div class="br-target" v-if="booking">{{ booking.resource_name || '资源借用' }}</div>
    <div class="br-upload" @click="pickPhoto">
      <img v-if="image" :src="image" alt="归还照片预览" />
      <div v-else class="br-empty">
        <span><Camera :size="27" /></span>
        <b>拍摄或选择使用完成照片（可选）</b>
      </div>
      <span v-if="image" class="br-retake">重新选择</span>
    </div>
    <input ref="fileRef" type="file" accept="image/*" capture="environment" hidden @change="onFile" />
    <el-button v-if="image" link type="danger" size="small" @click="image = ''">移除照片</el-button>
    <template #footer>
      <el-button @click="emit('close')">取消</el-button>
      <el-button type="primary" :loading="busy" @click="submit">确认使用完成</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref } from 'vue';
import { ElMessage } from 'element-plus';
import { Camera } from '@lucide/vue';
import { api } from '../../api.js';
import { compressImage } from '../../utils/imageCompress.js';

const props = defineProps({
  booking: { type: Object, required: true },
});
const emit = defineEmits(['close', 'done']);
const fileRef = ref(null);
const image = ref('');
const busy = ref(false);

function pickPhoto() {
  if (!busy.value) fileRef.value?.click();
}
function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('照片读取失败'));
    reader.readAsDataURL(file);
  });
}
async function onFile(e) {
  const raw = e.target.files?.[0];
  e.target.value = '';
  if (!raw) return;
  if (!String(raw.type || '').startsWith('image/')) return ElMessage.error('请选择照片');
  try {
    let file = await compressImage(raw, { maxEdge: 1200, quality: 0.72 });
    let url = await toDataUrl(file);
    if (url.length > 380000) {
      file = await compressImage(raw, { maxEdge: 900, quality: 0.55 });
      url = await toDataUrl(file);
    }
    if (url.length > 400000) throw new Error('归还照片过大，请重新拍摄');
    image.value = url;
  } catch (error) {
    ElMessage.error(error.message || '照片处理失败');
  }
}
async function submit() {
  if (busy.value) return;
  busy.value = true;
  try {
    await api.bookingComplete(props.booking.id, image.value ? { return_image: image.value } : {});
    ElMessage.success('使用完成，归还登记成功');
    emit('done');
    emit('close');
  } catch (error) {
    ElMessage.error(error.message || '登记失败');
  } finally {
    busy.value = false;
  }
}
</script>

<style lang="scss" scoped>
.br-tip { margin: 0 0 12px; font-size: 13px; line-height: 1.6; color: var(--text-3); }
.br-target { margin-bottom: 10px; font-weight: 600; }
.br-upload {
  position: relative; width: 100%; aspect-ratio: 16 / 8; overflow: hidden;
  border: 1px dashed var(--border); border-radius: 10px; background: var(--surface-2); cursor: pointer;
  img { width: 100%; height: 100%; object-fit: contain; }
}
.br-empty {
  height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; color: var(--text-3); font-size: 13px;
  span { font-size: 30px; }
}
.br-retake {
  position: absolute; right: 8px; bottom: 8px; padding: 3px 9px; border-radius: 999px;
  background: rgba(0, 0, 0, .55); color: #fff; font-size: 12px;
}
</style>
