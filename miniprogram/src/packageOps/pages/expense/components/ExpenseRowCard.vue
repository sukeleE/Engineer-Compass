<template>
  <view class="row-card">
    <view class="rc-top">
      <text class="rc-name">{{ row.owner_name }}</text>
      <text v-if="scopeTxt" class="scope-tag">统一支付</text>
      <text class="rc-time">{{ String(row.update_time || '').slice(5, 16) }}</text>
      <view class="grow" />
      <text v-if="editable" class="op" @click.stop="$emit('edit', row)">编辑</text>
      <text v-if="editable" class="op danger" @click.stop="removeRow">删除</text>
    </view>

    <text v-if="scopeTxt" class="scope-line">{{ scopeTextOf(scopeTxt) }}</text>

    <view class="rc-fields">
      <view v-for="f in fields" :key="f.key" class="rc-cell" :class="{ full: f.type === 'text' || f.type === 'textarea' }">
        <block v-if="f.type !== 'multi'">
          <text class="rc-label">{{ f.label }}</text>
          <text v-if="f.type === 'money'" class="rc-money">¥{{ moneyText(row.data[f.key]) }}</text>
          <text v-else-if="f.type === 'yn'" class="yn" :class="{ on: row.data[f.key] === '是' }">{{ row.data[f.key] || '未填' }}</text>
          <text v-else class="rc-val" :class="{ muted: !row.data[f.key] }">{{ row.data[f.key] || '—' }}</text>
        </block>
      </view>
    </view>

    <view class="att-list">
      <view v-for="s in slots" :key="s.key" class="slot-block">
        <view v-if="isMulti" class="multi-atts">
          <view v-for="a in attsOf(s.key)" :key="a.id" class="att-chip">
            <text class="att-ico">{{ fileIcon(a) }}</text>
            <text class="att-name" @click.stop="openAtt(a)">{{ a.orig_name }}</text>
            <text v-if="canRecognize(a)" class="att-op" @click.stop="recognize(a)">{{ busyFid === a.id ? '识别中' : '识别' }}</text>
            <text v-if="editable" class="att-del" @click.stop="removeAtt(a)">×</text>
          </view>
          <text v-if="editable" class="att-add" @click.stop="pickUpload(s)">
            {{ uploadingSlot === s.key ? '上传中…' : '＋' + s.label }}
          </text>
          <text v-else-if="!attsOf(s.key).length" class="att-empty">未交 · {{ s.label }}</text>
        </view>
        <view v-else class="single-atts">
          <view v-if="attOf(s.key)" class="att-chip">
            <text class="att-ico">{{ fileIcon(attOf(s.key)) }}</text>
            <text class="att-name" @click.stop="openAtt(attOf(s.key))">{{ attOf(s.key).orig_name }}</text>
            <text v-if="canRecognize(attOf(s.key))" class="att-op" @click.stop="recognize(attOf(s.key))">
              {{ busyFid === attOf(s.key).id ? '识别中' : '识别' }}
            </text>
            <text v-if="editable" class="att-del" @click.stop="removeAtt(attOf(s.key))">×</text>
          </view>
          <text v-else class="att-add" @click.stop="editable && pickUpload(s)">
            {{ uploadingSlot === s.key ? '上传中…' : s.label + (editable ? ' ＋上传' : ' 未交') }}
          </text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { api } from '../../../../utils/api.js';
import { AI_UI_ENABLED } from '../../../../utils/features.js';
import { confirm, toast } from '../../../../utils/guard.js';
import { previewFile, previewImages } from '../../../../utils/preview.js';
import { chooseInvoiceFile } from '../../../../utils/upload.js';
import { fieldsForCategory, slotsForCategory, moneyForCategory, scopeTextOf } from '../../../utils/expenseMeta.js';

const props = defineProps({
  row: { type: Object, required: true },
  code: { type: String, required: true },
  category: { type: Object, default: null },
  editable: Boolean,
});
const emit = defineEmits(['edit', 'changed', 'edit-prefill', 'claim-lost']);

const cat = props.row.category;
const fields = fieldsForCategory(props.category);
const slots = slotsForCategory(props.category);
const scopeTxt = String(props.row.data?.['统一支付范围'] || '').trim();
const isMulti = props.row.team_id == null || !!scopeTxt;
const uploadingSlot = ref('');
const busyFid = ref(0);

const moneyText = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n.toFixed(2) : '—';
};
const attsOf = (slot) => (props.row.atts || []).filter((a) => a.slot === slot);
const attOf = (slot) => attsOf(slot)[0] || null;
const isImage = (a) => String(a?.mime || '').startsWith('image/');
const isPdf = (a) => String(a?.mime || '') === 'application/pdf' || /\.pdf$/i.test(String(a?.orig_name || ''));
const canRecognize = (a) => AI_UI_ENABLED && !!props.editable && !!a && (isImage(a) || isPdf(a));
const fileIcon = (a) => (isImage(a) ? '图片' : isPdf(a) ? 'PDF' : '文件');

function openAtt(a) {
  const url = api.expenseFileUrl(props.code, a.id);
  if (isImage(a)) previewImages([url]);
  else previewFile(url, a.orig_name);
}

async function pickUpload(slot) {
  if (!props.editable || uploadingSlot.value) return;
  try {
    const file = await chooseInvoiceFile();
    uploadingSlot.value = slot.key;
    await api.expenseAttUpload(props.code, props.row.id, slot.key, file.filePath);
    toast('「' + slot.label + '」已上传', 'success');
    emit('changed');
  } catch (e) {
    if (e && e.errMsg && String(e.errMsg).indexOf('cancel') >= 0) return;
    const msg = String((e && e.message) || '');
    if (/认领|身份/.test(msg)) emit('claim-lost');
  } finally {
    uploadingSlot.value = '';
  }
}

async function removeAtt(a) {
  if (!(await confirm('删除附件「' + a.orig_name + '」？', '删除附件'))) return;
  try {
    await api.expenseAttDelete(props.code, props.row.id, a.id);
    toast('附件已删除', 'success');
    emit('changed');
  } catch (e) {
    if (/认领|身份/.test(e.message || '')) emit('claim-lost');
  }
}

async function removeRow() {
  const zh = props.category?.name || props.category?.zh || cat;
  const n = (props.row.atts || []).length;
  if (!(await confirm('删除这条' + zh + '记录' + (n ? '（含 ' + n + ' 个附件原件）' : '') + '？记录删除后不可恢复。', '删除记录'))) return;
  try {
    await api.expenseRowDelete(props.code, props.row.id);
    toast('记录已删除', 'success');
    emit('changed');
  } catch (e) {
    if (/认领|身份/.test(e.message || '')) emit('claim-lost');
  }
}

async function recognize(a) {
  if (!AI_UI_ENABLED) return;
  if (!canRecognize(a) || busyFid.value) return;
  busyFid.value = a.id;
  try {
    const res = await api.expenseVisionAtt(props.code, props.row.id, a.id);
    emit('edit-prefill', { row: props.row, fields: res.fields || {}, extra: res.extra || [] });
    for (const w of res.warnings || []) toast(w);
    const n = Object.keys(res.fields || {}).length;
    toast(n ? '已识别 ' + n + ' 项，请在编辑弹层中核对后保存' : '已识别，票面可确认项不多，可手动补填', 'success');
  } catch (e) {
    if (/认领|身份/.test(e.message || '')) emit('claim-lost');
    if (e.hint) {
      uni.showModal({ title: e.message || '识别失败', content: e.hint, showCancel: false });
    }
  } finally {
    busyFid.value = 0;
  }
}
</script>

<style lang="scss" scoped>
.row-card { border: 1rpx solid #e2e8f0; border-radius: 16rpx; background: #f8fafc; padding: 18rpx; margin-top: 14rpx; }
.rc-top { display: flex; align-items: center; gap: 10rpx; }
.rc-name { font-size: 26rpx; font-weight: 700; color: #334155; }
.scope-tag { font-size: 20rpx; color: #b45309; background: #fef3c7; border-radius: 8rpx; padding: 2rpx 10rpx; }
.rc-time { color: #94a3b8; font-size: 21rpx; }
.grow { flex: 1; }
.op { display: inline-flex; align-items: center; min-height: 60rpx; color: #2563eb; font-size: 24rpx; padding: 0 8rpx; }
.op.danger { color: #dc2626; }
.scope-line { display: block; color: #b45309; font-size: 22rpx; margin-top: 8rpx; }
.rc-fields { display: flex; flex-wrap: wrap; gap: 10rpx 24rpx; padding: 12rpx 0 4rpx; }
.rc-cell { display: flex; flex-direction: column; min-width: 150rpx; }
.rc-cell.full { flex: 1 1 100%; min-width: 0; }
.rc-label { color: #94a3b8; font-size: 21rpx; }
.rc-val { color: #334155; font-size: 24rpx; word-break: break-all; }
.rc-val.muted { color: #cbd5e1; }
.rc-money { color: #0f172a; font-weight: 700; font-size: 27rpx; }
.yn { color: #94a3b8; font-size: 23rpx; }
.yn.on { color: #b45309; }
.att-list { display: flex; flex-direction: column; gap: 10rpx; margin-top: 12rpx; padding-top: 12rpx; border-top: 1rpx dashed #dbe3ee; }
.slot-block { min-width: 0; }
.multi-atts, .single-atts { display: flex; flex-wrap: wrap; gap: 10rpx; align-items: center; }
.att-chip { display: inline-flex; align-items: center; gap: 8rpx; min-height: 68rpx; box-sizing: border-box; max-width: 100%; background: #fff; border: 1rpx solid #dbeafe; border-radius: 12rpx; padding: 8rpx 12rpx; }
.att-ico { font-size: 20rpx; color: #2563eb; background: #eff6ff; border-radius: 6rpx; padding: 2rpx 6rpx; }
.att-name { max-width: 310rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #2563eb; font-size: 22rpx; }
.att-op { color: #b45309; font-size: 21rpx; }
.att-del { color: #ef4444; font-size: 28rpx; line-height: 1; }
.att-add { display: inline-flex; align-items: center; min-height: 64rpx; box-sizing: border-box; color: #2563eb; background: #eff6ff; border-radius: 10rpx; padding: 8rpx 14rpx; font-size: 23rpx; }
.att-empty { color: #94a3b8; font-size: 22rpx; }
</style>
