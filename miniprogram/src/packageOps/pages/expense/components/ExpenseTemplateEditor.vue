<template>
  <view class="template-editor">
    <view class="template-grid">
      <view v-for="item in EXPENSE_PRESETS" :key="item.key" class="template-item"
        :class="{ on: preset === item.key }" @click="selectPreset(item.key)">
        <text v-if="preset === item.key" class="template-selected">已选</text>
        <text class="template-name">{{ item.name }}</text>
        <text class="template-desc">{{ item.desc }}</text>
      </view>
    </view>

    <view v-if="preset !== 'custom'" class="preset-tags">
      <text v-for="category in presetCategories" :key="category.key" class="tag tag-blue">
        {{ category.num }} {{ category.zh }}
      </text>
    </view>

    <view v-else class="custom-template-list">
      <view v-for="(category, index) in categories" :key="index" class="custom-template-card">
        <view class="custom-template-head">
          <input class="custom-name-input" :value="category.name" maxlength="20"
            placeholder="费用类别名称，如：签证费" @input="changeName(index, $event)" />
          <button class="mini-btn danger" @click="removeCategory(index)">移除</button>
        </view>
        <text class="form-label small">选择填写字段（金额自动包含）</text>
        <checkbox-group class="custom-field-grid" @change="changeFields(index, $event)">
          <label v-for="field in CUSTOM_FIELD_OPTIONS" :key="field.key" class="custom-check">
            <checkbox :value="field.key" :checked="category.fields.indexOf(field.key) >= 0" color="#2563eb" />
            <text>{{ field.label }}</text>
          </label>
        </checkbox-group>
        <text class="form-label small">附件类型</text>
        <checkbox-group class="custom-field-grid" @change="changeSlots(index, $event)">
          <label v-for="slot in CUSTOM_SLOT_OPTIONS" :key="slot.key" class="custom-check">
            <checkbox :value="slot.key" :checked="category.slots.indexOf(slot.key) >= 0" color="#2563eb" />
            <text>{{ slot.label }}</text>
          </label>
        </checkbox-group>
      </view>
      <button class="mini-btn" @click="addCategory">添加自定义费用类别</button>
      <text class="template-hint">金额字段会自动包含；项目产生费用记录后将锁定模板。</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue';
import {
  CATEGORIES, CUSTOM_FIELD_OPTIONS, CUSTOM_SLOT_OPTIONS, EXPENSE_PRESETS,
} from '../../../utils/expenseMeta.js';

const props = defineProps({
  preset: { type: String, default: 'full' },
  categories: { type: Array, default: () => [] },
});
const emit = defineEmits(['update:preset', 'update:categories']);

const presetCategories = computed(() => {
  const selected = EXPENSE_PRESETS.find((item) => item.key === props.preset) || EXPENSE_PRESETS[0];
  return selected.categories.map((key) => CATEGORIES.find((category) => category.key === key)).filter(Boolean);
});

function selectPreset(key) {
  emit('update:preset', key);
}

function replaceCategory(index, patch) {
  emit('update:categories', (props.categories || []).map((category, itemIndex) => (
    itemIndex === index ? { ...category, ...patch } : category
  )));
}

function changeName(index, event) {
  replaceCategory(index, { name: event.detail.value });
}

function changeFields(index, event) {
  replaceCategory(index, { fields: event.detail.value || [] });
}

function changeSlots(index, event) {
  replaceCategory(index, { slots: event.detail.value || [] });
}

function addCategory() {
  emit('update:categories', [
    ...(props.categories || []),
    { name: '', fields: ['date', 'item', 'note'], slots: ['invoice', 'payProof'] },
  ]);
}

function removeCategory(index) {
  emit('update:categories', (props.categories || []).filter((_, itemIndex) => itemIndex !== index));
}
</script>

<style lang="scss" scoped>
.template-editor { width: 100%; }
.template-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10rpx; margin-bottom: 12rpx; }
.template-item { border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 14rpx; background: #f8fafc; display: flex; flex-direction: column; gap: 5rpx; }
.template-item.on { border-color: #2563eb; background: #eff6ff; }
.template-name { color: #1e293b; font-size: 24rpx; font-weight: 700; }
.template-desc { color: #64748b; font-size: 20rpx; line-height: 1.45; }
.preset-tags { display: flex; flex-wrap: wrap; gap: 8rpx; margin-bottom: 14rpx; }
.custom-template-list { display: flex; flex-direction: column; gap: 12rpx; margin-bottom: 16rpx; }
.custom-template-card { border: 1rpx solid #e2e8f0; border-radius: 14rpx; padding: 14rpx; background: #f8fafc; display: flex; flex-direction: column; gap: 12rpx; }
.custom-template-head { display: flex; align-items: center; gap: 10rpx; }
.custom-name-input { flex: 1; height: 72rpx; box-sizing: border-box; background: #fff; border: 1rpx solid #e2e8f0; border-radius: 12rpx; padding: 0 18rpx; font-size: 24rpx; }
.form-label { display: block; color: #64748b; font-size: 23rpx; font-weight: 700; margin: 8rpx 4rpx 10rpx; }
.form-label.small { font-weight: 400; font-size: 21rpx; margin: 0; }
.custom-field-grid { display: flex; flex-wrap: wrap; gap: 8rpx 16rpx; }
.custom-check { display: inline-flex; align-items: center; gap: 6rpx; color: #475569; font-size: 22rpx; }
.text-action { display: inline-flex; align-items: center; justify-content: center; min-height: 64rpx; color: #2563eb; font-size: 24rpx; padding: 0 12rpx; }
.text-action.danger { color: #dc2626; }
.mini-action { margin: 0; min-height: 72rpx; line-height: 72rpx; padding: 0 22rpx; border-radius: 36rpx; background: #f1f5f9; color: #475569; font-size: 24rpx; }
.template-hint { display: block; color: #64748b; font-size: 21rpx; line-height: 1.5; }

/* v3 template selector */
.template-grid { gap: 9rpx; margin-bottom: 11rpx; }
.template-item {
  position: relative;
  min-height: 104rpx;
  padding: 14rpx;
  border-color: #dfe4eb;
  border-radius: 11rpx;
  background: #ffffff;
}
.template-item.on { border-color: #91ade8; background: #edf2ff; }
.template-selected {
  position: absolute;
  top: 8rpx;
  right: 9rpx;
  padding: 2rpx 7rpx;
  border-radius: 5rpx;
  background: #2e63c8;
  color: #ffffff;
  font-size: 15rpx;
  font-weight: 700;
}
.template-name { padding-right: 50rpx; color: #303a4b; font-size: 22rpx; }
.template-desc { color: #687386; font-size: 18rpx; }
.preset-tags { gap: 7rpx; margin-bottom: 12rpx; }
.custom-template-list { gap: 10rpx; }
.custom-template-card { gap: 10rpx; padding: 14rpx; border-color: #e2e7ee; border-radius: 11rpx; background: #f8fafc; }
.custom-name-input { height: 68rpx; border-color: #dfe4eb; border-radius: 9rpx; font-size: 22rpx; }
.form-label.small { color: #687386; font-size: 19rpx; }
.custom-check { color: #4f5a6c; font-size: 20rpx; }
.mini-btn { margin: 0; }
.template-hint { color: #687386; font-size: 19rpx; }
</style>
