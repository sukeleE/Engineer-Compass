<template>
  <view class="row-card" :class="{ expanded, incomplete: missingSlots.length }">
    <view class="rc-summary" @click="toggleExpanded">
      <view class="rc-avatar">{{ ownerInitial }}</view>
      <view class="rc-summary-main">
        <view class="rc-name-row">
          <text class="rc-name">{{ row.owner_name || '未命名成员' }}</text>
          <StatusPill v-if="scopeTxt" label="统一支付" tone="orange" />
          <text class="rc-time">{{ String(row.update_time || '').slice(5, 16) }}</text>
          <view class="rc-grow" />
          <button v-if="editable" class="rc-more" @click.stop="toggleMenu">•••</button>
        </view>
        <text class="rc-key">{{ summaryPrimary }}</text>
        <text v-if="summarySecondary" class="rc-secondary">{{ summarySecondary }}</text>
      </view>
      <view class="rc-summary-side">
        <text class="rc-money">¥{{ amountText }}</text>
        <text class="rc-material" :class="materialTone">{{ materialLabel }}</text>
      </view>
      <text class="rc-chevron app-chevron" :class="expanded ? 'down' : 'right'"></text>
    </view>

    <view v-if="menuOpen" class="rc-menu" @click.stop>
      <button class="rc-menu-item" @click="startEdit">编辑记录</button>
      <button class="rc-menu-item danger" @click="startDelete">删除记录</button>
    </view>

    <view v-if="expanded" class="rc-detail">
      <view v-if="visibleDetailFields.length" class="rc-fields">
        <view
          v-for="f in visibleDetailFields"
          :key="f.key"
          class="rc-cell"
          :class="{ full: isLongField(f) }"
        >
          <text class="rc-label">{{ f.label }}</text>
          <text v-if="f.type === 'yn'" class="yn" :class="{ on: row.data[f.key] === '是' }">
            {{ row.data[f.key] }}
          </text>
          <text v-else class="rc-val">{{ row.data[f.key] }}</text>
        </view>
      </view>

      <view v-if="slots.length" class="rc-attachments">
        <view class="rc-detail-head">
          <text class="rc-detail-title">材料附件</text>
          <text class="rc-detail-count">{{ completedSlotCount }} / {{ slots.length }}</text>
        </view>
        <view class="slot-status-grid">
          <button
            v-for="s in slots"
            :key="s.key"
            class="slot-status"
            :class="{ done: attsOf(s.key).length, uploading: uploadingSlot === s.key }"
            @click.stop="onSlotTap(s)"
          >
            <text class="slot-state">{{ attsOf(s.key).length ? '✓' : uploadingSlot === s.key ? '…' : '＋' }}</text>
            <text class="slot-label">{{ shortSlotLabel(s.label) }}</text>
            <text class="slot-hint">{{ slotStatusText(s) }}</text>
          </button>
        </view>

        <view v-if="(row.atts || []).length" class="rc-file-list">
          <view v-for="a in row.atts" :key="a.id" class="rc-file" @click.stop="openAtt(a)">
            <text class="rc-file-type">{{ fileIcon(a) }}</text>
            <text class="rc-file-name">{{ a.orig_name }}</text>
            <text v-if="canRecognize(a)" class="rc-file-action" @click.stop="recognize(a)">
              {{ busyFid === a.id ? '识别中' : '识别' }}
            </text>
            <button v-if="editable" class="rc-file-delete" @click.stop="removeAtt(a)">删除</button>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { api } from '../../../../utils/api.js';
import { AI_UI_ENABLED } from '../../../../utils/features.js';
import { confirm, toast } from '../../../../utils/guard.js';
import { previewFile, previewImages } from '../../../../utils/preview.js';
import { chooseInvoiceFile } from '../../../../utils/upload.js';
import { fieldsForCategory, slotsForCategory, moneyForCategory, scopeTextOf } from '../../../utils/expenseMeta.js';
import StatusPill from '../../../../components/StatusPill.vue';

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
const expanded = ref(false);
const menuOpen = ref(false);
const uploadingSlot = ref('');
const busyFid = ref(0);

const attsOf = (slot) => (props.row.atts || []).filter((a) => a.slot === slot);
const isImage = (a) => String(a?.mime || '').startsWith('image/');
const isPdf = (a) => String(a?.mime || '') === 'application/pdf' || /\.pdf$/i.test(String(a?.orig_name || ''));
const canRecognize = (a) => AI_UI_ENABLED && !!props.editable && !!a && (isImage(a) || isPdf(a));
const fileIcon = (a) => (isImage(a) ? 'IMG' : isPdf(a) ? 'PDF' : 'FILE');
const ownerInitial = String(props.row.owner_name || '成').slice(0, 1);
const amountText = computed(() => {
  const n = moneyForCategory(props.category, props.row.data);
  return n > 0 ? n.toFixed(2) : '0.00';
});
const missingSlots = computed(() => slots.filter((s) => !attsOf(s.key).length));
const completedSlotCount = computed(() => slots.length - missingSlots.value.length);
const materialLabel = computed(() => {
  if (!slots.length) return '无需附件';
  return missingSlots.value.length ? `缺 ${missingSlots.value.length} 项` : '材料齐全';
});
const materialTone = computed(() => (missingSlots.value.length ? 'warn' : 'ok'));
const valueOf = (key) => String(props.row.data?.[key] || '').replace(/\s+/g, ' ').trim();
const joinParts = (parts) => parts.filter(Boolean).join(' · ');
const compactDate = (value) => {
  const match = String(value || '').match(/^\d{4}-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}` : String(value || '').trim();
};
const summaryPrimary = computed(() => {
  if (cat === 'train') {
    const from = valueOf('出发地');
    const to = valueOf('到达地');
    if (from || to) return `${from || '出发地待补'} → ${to || '到达地待补'}`;
    return '车票记录';
  }
  if (cat === 'hotel') return valueOf('酒店名称') || '住宿记录';
  if (cat === 'prop') return valueOf('物品名称') || '耗材道具';
  if (cat === 'misc') return valueOf('票据名称') || valueOf('备注') || '零散票据';
  if (cat === 'reg' || cat === 'mail') {
    return valueOf('备注') || valueOf('票据名称') || (cat === 'reg' ? '报名费记录' : '邮寄费记录');
  }
  const preferredKeys = ['报销事项', '票据名称', '物品名称', '酒店名称', '备注', 'item', 'merchant', 'note'];
  for (const key of preferredKeys) {
    if (valueOf(key)) return valueOf(key);
  }
  const first = fields.find((f) => !['money', 'multi'].includes(f.type) && valueOf(f.key));
  return first ? valueOf(first.key) : (props.category?.name || props.category?.zh || '报销记录');
});
const summarySecondary = computed(() => {
  const parts = [];
  if (cat === 'train') {
    parts.push(compactDate(valueOf('出发时间')));
    parts.push(valueOf('车次'));
    parts.push(valueOf('座位等级'));
  } else if (cat === 'hotel') {
    const from = compactDate(valueOf('入住日期'));
    const to = compactDate(valueOf('退房日期'));
    if (from || to) parts.push(from && to ? `${from} → ${to}` : (from || to));
    parts.push(valueOf('房号') ? `房号 ${valueOf('房号')}` : '');
  } else if (cat === 'prop') {
    parts.push(valueOf('购买人'));
  } else if (cat === 'reg' || cat === 'mail') {
    const note = valueOf('备注');
    if (note !== summaryPrimary.value) parts.push(note);
  } else if (cat === 'misc') {
    const note = valueOf('备注');
    if (note !== summaryPrimary.value) parts.push(note);
  } else {
    const values = fields
      .filter((f) => !['money', 'multi'].includes(f.type) && valueOf(f.key) !== summaryPrimary.value)
      .map((f) => valueOf(f.key));
    parts.push(...values.slice(0, 2));
  }
  if (scopeTxt) parts.push(scopeTextOf(scopeTxt));
  return joinParts(parts);
});
const visibleDetailFields = computed(() => fields.filter((f) => (
  !['money', 'multi'].includes(f.type) && valueOf(f.key)
)));

function isLongField(field) {
  return field.type === 'textarea' || valueOf(field.key).length > 22;
}

function shortSlotLabel(label) {
  return String(label || '').replace(/[（(].*$/, '');
}

function slotStatusText(slot) {
  if (uploadingSlot.value === slot.key) return '上传中';
  const count = attsOf(slot.key).length;
  if (count) return `${count} 个文件`;
  return props.editable ? '待上传' : '未提交';
}

function toggleExpanded() {
  menuOpen.value = false;
  expanded.value = !expanded.value;
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function startEdit() {
  menuOpen.value = false;
  emit('edit', props.row);
}

async function startDelete() {
  menuOpen.value = false;
  await removeRow();
}

function onSlotTap(slot) {
  const files = attsOf(slot.key);
  if (props.editable) {
    pickUpload(slot);
    return;
  }
  if (files[0]) openAtt(files[0]);
}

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
.row-card {
  position: relative;
  margin-top: 10rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 12rpx;
  background: #ffffff;
}
.row-card.incomplete {
  border-color: #eadfce;
}
.row-card.expanded {
  border-color: #cfd8e6;
  background: #fbfcfe;
}
.rc-summary {
  display: flex;
  min-height: 92rpx;
  align-items: center;
  gap: 11rpx;
  padding: 13rpx 12rpx;
}
.rc-avatar {
  display: flex;
  width: 44rpx;
  height: 44rpx;
  flex: 0 0 44rpx;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 17rpx;
  font-weight: 750;
}
.rc-summary-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3rpx;
}
.rc-name-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7rpx;
}
.rc-name {
  overflow: hidden;
  color: #283347;
  font-size: 21rpx;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rc-time {
  margin-left: auto;
  color: #8a94a3;
  font-size: 16rpx;
  white-space: nowrap;
}
.rc-grow {
  flex: 1;
}
.rc-more {
  display: flex;
  width: 42rpx;
  height: 38rpx;
  flex: 0 0 42rpx;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 8rpx;
  background: #f1f4f7;
  color: #687386;
  font-size: 17rpx;
  letter-spacing: 1rpx;
  line-height: 1;
}
.rc-more::after,
.rc-menu-item::after,
.slot-status::after,
.rc-file-delete::after {
  border: 0;
}
.rc-summary-side {
  display: flex;
  min-width: 94rpx;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: flex-end;
  gap: 4rpx;
}
.rc-money {
  color: #172033;
  font-size: 26rpx;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
}
.rc-material {
  padding: 3rpx 7rpx;
  border-radius: 5rpx;
  font-size: 15rpx;
  font-weight: 700;
}
.rc-material.ok {
  background: #e8f4f0;
  color: #126b58;
}
.rc-material.warn {
  background: #fff1e4;
  color: #9d551c;
}
.rc-key {
  display: block;
  overflow: hidden;
  color: #435065;
  font-size: 19rpx;
  font-weight: 650;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rc-secondary {
  display: block;
  overflow: hidden;
  color: #7b8492;
  font-size: 16rpx;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rc-chevron {
  flex: 0 0 auto;
  color: #a3abb7;
  font-size: 28rpx;
  line-height: 1;
  transition: transform 180ms cubic-bezier(0.2, 0, 0, 1);
}
.rc-menu {
  position: absolute;
  z-index: 5;
  top: 58rpx;
  right: 42rpx;
  display: flex;
  width: 176rpx;
  flex-direction: column;
  overflow: hidden;
  border: 1rpx solid #dfe4eb;
  border-radius: 10rpx;
  background: #ffffff;
  box-shadow: 0 10rpx 28rpx rgba(23, 32, 51, 0.14);
}
.rc-menu-item {
  display: flex;
  width: 100%;
  height: 64rpx;
  align-items: center;
  margin: 0;
  padding: 0 16rpx;
  border: 0;
  border-top: 1rpx solid #edf0f4;
  border-radius: 0;
  background: #ffffff;
  color: #435065;
  font-size: 19rpx;
  text-align: left;
}
.rc-menu-item:first-child {
  border-top: 0;
}
.rc-menu-item.danger {
  color: #a33a35;
}
.rc-detail {
  padding: 0 12rpx 13rpx;
  border-top: 1rpx solid #edf0f4;
}
.rc-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11rpx 20rpx;
  padding: 12rpx 0 3rpx;
}
.rc-cell {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3rpx;
}
.rc-cell.full {
  grid-column: 1 / -1;
}
.rc-label {
  color: #8a94a3;
  font-size: 16rpx;
}
.rc-val {
  color: #303a4b;
  font-size: 19rpx;
  line-height: 1.5;
  word-break: break-all;
}
.yn {
  color: #8a94a3;
  font-size: 19rpx;
}
.yn.on {
  color: #9d551c;
}
.rc-attachments {
  margin-top: 9rpx;
  padding-top: 11rpx;
  border-top: 1rpx dashed #dfe4eb;
}
.rc-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  margin-bottom: 9rpx;
}
.rc-detail-title {
  color: #435065;
  font-size: 18rpx;
  font-weight: 700;
}
.rc-detail-count {
  color: #7b8492;
  font-size: 16rpx;
}
.slot-status-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7rpx;
}
.slot-status {
  display: flex;
  min-width: 0;
  min-height: 72rpx;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2rpx;
  margin: 0;
  padding: 8rpx 9rpx;
  border: 1rpx dashed #d7dfeb;
  border-radius: 8rpx;
  background: #f8fafc;
  text-align: left;
}
.slot-status.done {
  border-style: solid;
  border-color: #c9e2d9;
  background: #f3faf7;
}
.slot-status.uploading {
  border-color: #91ade8;
  background: #eef3ff;
}
.slot-state {
  color: #7b8492;
  font-size: 17rpx;
  font-weight: 750;
  line-height: 1;
}
.slot-status.done .slot-state {
  color: #16836b;
}
.slot-label {
  display: block;
  overflow: hidden;
  width: 100%;
  color: #435065;
  font-size: 16rpx;
  font-weight: 650;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.slot-hint {
  display: block;
  overflow: hidden;
  width: 100%;
  color: #8a94a3;
  font-size: 14rpx;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rc-file-list {
  overflow: hidden;
  margin-top: 8rpx;
  border: 1rpx solid #e5e9ef;
  border-radius: 8rpx;
  background: #ffffff;
}
.rc-file {
  display: flex;
  min-height: 54rpx;
  align-items: center;
  gap: 7rpx;
  padding: 7rpx 9rpx;
  border-top: 1rpx solid #edf0f4;
}
.rc-file:first-child {
  border-top: 0;
}
.rc-file-type {
  min-width: 34rpx;
  padding: 2rpx 4rpx;
  border-radius: 4rpx;
  background: #eaf0ff;
  color: #244f9e;
  font-size: 13rpx;
  font-weight: 750;
  text-align: center;
}
.rc-file-name {
  overflow: hidden;
  min-width: 0;
  flex: 1;
  color: #244f9e;
  font-size: 17rpx;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rc-file-action,
.rc-file-delete {
  flex: 0 0 auto;
  color: #9d551c;
  font-size: 16rpx;
}
.rc-file-delete {
  display: flex;
  min-height: 38rpx;
  align-items: center;
  margin: 0;
  padding: 0 3rpx;
  border: 0;
  background: transparent;
  color: #a33a35;
  line-height: 1;
}
</style>
