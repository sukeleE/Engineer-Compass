<template>
  <div class="template-editor">
    <div class="template-grid">
      <button v-for="item in EXPENSE_PRESETS" :key="item.key" type="button"
        class="template-card" :class="{ on: preset === item.key }" @click="preset = item.key">
        <b>{{ item.name }}</b>
        <span>{{ item.desc }}</span>
      </button>
    </div>
    <div v-if="preset !== 'custom'" class="template-categories">
      <el-tag v-for="category in presetCategories" :key="category.key" size="small" effect="plain">
        {{ category.num }} {{ category.zh }}
      </el-tag>
    </div>
    <div v-else class="custom-template-list">
      <div v-for="(category, index) in categories" :key="index" class="custom-template-card">
        <div class="custom-template-head">
          <el-input v-model="category.name" maxlength="20" placeholder="费用类别名称，如：签证费" />
          <el-button link type="danger" @click="removeCategory(index)">移除</el-button>
        </div>
        <div class="custom-option-row">
          <span class="custom-option-label">填写字段</span>
          <el-checkbox-group v-model="category.fields" size="small">
            <el-checkbox v-for="field in CUSTOM_FIELD_OPTIONS" :key="field.key" :value="field.key">
              {{ field.label }}
            </el-checkbox>
          </el-checkbox-group>
        </div>
        <div class="custom-option-row">
          <span class="custom-option-label">附件</span>
          <el-checkbox-group v-model="category.slots" size="small">
            <el-checkbox v-for="slot in CUSTOM_SLOT_OPTIONS" :key="slot.key" :value="slot.key">
              {{ slot.label }}
            </el-checkbox>
          </el-checkbox-group>
        </div>
      </div>
      <el-button plain @click="addCategory">＋ 添加自定义费用类别</el-button>
      <p class="template-hint">金额字段会自动包含；项目产生费用记录后将锁定模板。</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import {
  CATEGORIES, CUSTOM_FIELD_OPTIONS, CUSTOM_SLOT_OPTIONS, EXPENSE_PRESETS,
} from '../../utils/expenseMeta.js';

const preset = defineModel('preset', { type: String, default: 'full' });
const categories = defineModel('categories', { type: Array, default: () => [] });

const selectedPreset = computed(() => EXPENSE_PRESETS.find((item) => item.key === preset.value) || EXPENSE_PRESETS[0]);
const presetCategories = computed(() => selectedPreset.value.categories
  .map((key) => CATEGORIES.find((item) => item.key === key))
  .filter(Boolean));

function addCategory() {
  categories.value = [
    ...(categories.value || []),
    { name: '', fields: ['date', 'item', 'note'], slots: ['invoice', 'payProof'] },
  ];
}

function removeCategory(index) {
  categories.value = (categories.value || []).filter((_, itemIndex) => itemIndex !== index);
}
</script>

<style scoped>
.template-editor { width: 100%; }
.template-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
.template-card { text-align: left; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: var(--surface-1); color: var(--text); cursor: pointer; display: flex; flex-direction: column; gap: 4px; }
.template-card span { color: var(--text-2); font-size: 11.5px; line-height: 1.45; }
.template-card.on { border-color: var(--primary); background: var(--primary-tint); }
.template-categories { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.custom-template-list { display: flex; flex-direction: column; gap: 10px; width: 100%; }
.custom-template-card { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: var(--surface-1); display: flex; flex-direction: column; gap: 10px; }
.custom-template-head { display: flex; gap: 8px; align-items: center; }
.custom-template-head .el-input { flex: 1; }
.custom-option-row { display: grid; grid-template-columns: 70px minmax(0, 1fr); gap: 8px; align-items: start; }
.custom-option-label { color: var(--text-2); font-size: 12px; line-height: 24px; }
.template-hint { margin: 0; color: var(--text-2); font-size: 11.5px; line-height: 1.5; }
@media (max-width: 640px) {
  .template-grid { grid-template-columns: 1fr; }
  .custom-option-row { grid-template-columns: 1fr; gap: 3px; }
}
</style>
