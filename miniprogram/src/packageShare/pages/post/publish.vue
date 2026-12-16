<template>
  <view class="page-wrap">
    <view class="page-head">
      <text class="eyebrow">资源分享</text>
      <text class="page-title">{{ editId ? '编辑分享内容' : '发布开源内容' }}</text>
      <text class="page-desc">整理项目说明、教程或备赛经验，并选择可见范围。</text>
    </view>

    <view class="card form-card">
      <SectionHeading title="基础信息" note="标题和正文会显示在分享详情中" />
      <input v-model="form.title" class="title-input" maxlength="60" placeholder="标题（必填，≤60 字）" />
      <textarea v-model="form.content" class="content-area" maxlength="8000" placeholder="分享内容、经验、教程或项目说明（支持简单 Markdown）" />
      <SectionHeading title="标签" note="最多 5 个，用逗号或空格分隔" />
      <view class="f-label">标签（最多 5 个，用逗号或空格分隔）</view>
      <input v-model="tagText" class="line-input" placeholder="例如：单片机, 电赛, 开源" />
      <view v-if="tags.length" class="tag-row">
        <text v-for="t in tags" :key="t" class="tag tag-blue">#{{ t }}</text>
      </view>

      <SectionHeading title="图片附件" note="最多 6 张，单张不超过 7 MB" />
      <view class="att-grid">
        <view v-for="(a, i) in images" :key="i" class="att-cell">
          <image :src="inlineImageUrl(a)" class="att-img" mode="aspectFill" @click="previewAttachment(a)" />
          <view class="att-del" @click="removeImage(i)">×</view>
        </view>
        <button v-if="images.length < 6" class="att-add" @click="addImage">添加图片</button>
      </view>

      <SectionHeading title="可见范围" note="开源内容可被其他人浏览和分享" />
      <view class="switch-row">
        <view>
          <text class="sw-title">公开开源</text>
          <text class="sw-desc">关闭后仅自己可见</text>
        </view>
        <switch :checked="form.is_public === 1" color="#2563eb" @change="onPublic" />
      </view>

      <button class="btn btn-primary btn-block" :disabled="submitting" @click="submit">{{ submitting ? (editId ? '保存中…' : '发布中…') : (editId ? '保存修改' : '发布分享') }}</button>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref, computed } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { api } from '../../../utils/api.js';
import { toast } from '../../../utils/guard.js';
import { chooseImageAsBase64 } from '../../../utils/fileBase64.js';
import { previewAttachment, inlineImageUrl } from '../../../utils/preview.js';
import SectionHeading from '../../../components/SectionHeading.vue';

const form = reactive({ title: '', content: '', is_public: 1 });
const tagText = ref('');
const images = ref([]);
const submitting = ref(false);
const editId = ref(0);

onLoad((o) => {
  if (!o || !o.id) return;
  editId.value = Number(o.id);
  uni.setNavigationBarTitle({ title: '编辑分享' });
  loadForEdit();
});

async function loadForEdit() {
  const post = await api.sharePost(editId.value);
  form.title = post.title || '';
  form.content = post.content || '';
  form.is_public = post.is_public ? 1 : 0;
  tagText.value = (post.tags || []).join(', ');
  try { images.value = JSON.parse(post.attachments || '[]'); } catch (e) { images.value = []; }
}

const tags = computed(() => tagText.value.split(/[,，\s、]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5));

async function addImage() {
  try {
    const a = await chooseImageAsBase64(7);
    images.value.push(a);
  } catch (error) {
    const message = String(error?.message || '');
    if (!/cancel|取消/i.test(message) && !/too large/i.test(message)) {
      toast(message || '图片读取失败，请重新选择');
    }
  }
}
function removeImage(i) { images.value.splice(i, 1); }
function onPublic(e) { form.is_public = e.detail.value ? 1 : 0; }

async function submit() {
  const title = form.title.trim();
  if (!title) return toast('请填写标题');
  const content = form.content.trim();
  if (!content && !images.value.length) return toast('写点内容或至少附一张图片');
  if (submitting.value) return;
  submitting.value = true;
  try {
    const payload = {
      title,
      content,
      tags: tags.value,
      attachments: images.value,
      is_public: form.is_public,
    };
    if (editId.value) {
      await api.shareUpdate(editId.value, payload);
      toast('修改已保存', 'success');
    } else {
      await api.shareCreate(payload);
      toast('发布成功', 'success');
    }
    setTimeout(() => uni.navigateBack(), 700);
  } finally {
    submitting.value = false;
  }
}
</script>

<style lang="scss" scoped>
.title-input { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 20rpx 22rpx; font-size: 30rpx; font-weight: 700; }
.content-area { width: 100%; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 20rpx 22rpx; font-size: 27rpx; min-height: 320rpx; margin-top: 16rpx; line-height: 1.6; }
.f-label { font-size: 24rpx; color: #64748b; margin: 20rpx 4rpx 10rpx; }
.line-input { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 18rpx 22rpx; font-size: 27rpx; }
.tag-row { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 12rpx; }
.att-grid { display: flex; flex-wrap: wrap; gap: 16rpx; }
.att-cell { position: relative; width: 200rpx; height: 200rpx; }
.att-img { width: 200rpx; height: 200rpx; border-radius: 14rpx; }
.att-del { position: absolute; top: -12rpx; right: -12rpx; width: 40rpx; height: 40rpx; border-radius: 50%; background: rgba(15,23,42,0.7); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 30rpx; }
.att-add { width: 200rpx; height: 200rpx; border: 2rpx dashed #cbd5e1; border-radius: 14rpx; display: flex; align-items: center; justify-content: center; font-size: 60rpx; color: #94a3b8; }
.switch-row { display: flex; justify-content: space-between; align-items: center; margin: 26rpx 0; }
.sw-title { font-size: 28rpx; font-weight: 700; color: #1e293b; display: block; }
.sw-desc { font-size: 22rpx; color: #94a3b8; }

/* v3 publish form */
.page-head { padding: 10rpx 2rpx 18rpx; }
.eyebrow { display: block; color: #244f9e; font-size: 20rpx; font-weight: 750; }
.page-title { display: block; margin-top: 7rpx; color: #172033; font-size: 38rpx; font-weight: 800; line-height: 1.28; }
.page-desc { display: block; margin-top: 9rpx; color: #687386; font-size: 21rpx; line-height: 1.6; }
.form-card { padding: 20rpx; }
.title-input {
  height: 78rpx;
  box-sizing: border-box;
  padding: 0 17rpx;
  border-color: #e2e7ee;
  border-radius: 10rpx;
  background: #f6f8fb;
  color: #172033;
  font-size: 25rpx;
  font-weight: 650;
}
.content-area {
  min-height: 280rpx;
  margin-top: 10rpx;
  padding: 16rpx 17rpx;
  border-color: #e2e7ee;
  border-radius: 10rpx;
  background: #f6f8fb;
  color: #303a4b;
  font-size: 22rpx;
  line-height: 1.65;
}
.f-label { display: none; }
.line-input {
  height: 76rpx;
  box-sizing: border-box;
  padding: 0 17rpx;
  border-color: #e2e7ee;
  border-radius: 10rpx;
  background: #f6f8fb;
  color: #172033;
  font-size: 22rpx;
}
.tag-row { gap: 7rpx; margin-top: 9rpx; }
.att-grid { gap: 10rpx; }
.att-cell { width: 150rpx; height: 150rpx; }
.att-img { width: 150rpx; height: 150rpx; border-radius: 10rpx; }
.att-del {
  top: -8rpx;
  right: -8rpx;
  width: 36rpx;
  height: 36rpx;
  font-size: 24rpx;
}
.att-add {
  width: 150rpx;
  height: 150rpx;
  margin: 0;
  padding: 0 12rpx;
  border: 1rpx dashed #cfd7e4;
  border-radius: 10rpx;
  background: #f8fafc;
  color: #687386;
  font-size: 20rpx;
  line-height: 1.4;
}
.att-add::after { border: 0; }
.switch-row { margin: 10rpx 0 18rpx; padding: 14rpx 0; border-top: 1rpx solid #edf0f4; }
.sw-title { color: #303a4b; font-size: 23rpx; }
.sw-desc { color: #8a94a3; font-size: 19rpx; }
.form-card > .btn { min-height: 76rpx; height: 76rpx; }
</style>
