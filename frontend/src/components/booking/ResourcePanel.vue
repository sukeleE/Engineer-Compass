<template>
  <div class="rp-wrap">
    <div class="rp-bar">
      <el-input v-model="keyword" size="small" clearable class="rp-search"
        placeholder="🔍 搜索资源名 / 位置 / 规格 / 分组" />
      <span v-if="kwNorm" class="rp-hit dim">匹配 {{ filteredResources.length }} 项</span>
      <template v-if="project.canManage">
        <el-dropdown split-button type="primary" size="small" @click="formOpen = true" @command="handleAddCommand">
          ＋ 添加资源
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="manual">✍️ 手动添加</el-dropdown-item>
              <el-dropdown-item command="import">📥 导入表格（AI 自动识别/多工作表分组）</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-radio-group v-model="showStatus" size="small" style="margin-left: auto">
          <el-radio-button value="active">在用</el-radio-button>
          <el-radio-button value="all">全部（含归档）</el-radio-button>
        </el-radio-group>
      </template>
    </div>

    <div v-loading="loading">
      <el-empty v-if="!filteredResources.length"
        :description="kwNorm ? `没有匹配「${keyword.trim()}」的资源` : '暂无资源'" :image-size="90" />
      <div v-for="grp in resourceGroups" :key="grp.name || 'ungrouped'" class="rp-group">
        <h4>
          <span class="rp-gicon">🗂️</span>{{ grp.label }}
          <span class="rp-gcount">{{ grp.list.length }}</span>
          <el-button v-if="project.canManage && grp.name" link type="primary" size="small" @click="renameGroup(grp)">
            ✏️ 重命名分组
          </el-button>
        </h4>
        <template v-for="kg in grp.kindGroups" :key="kg.key">
          <div v-if="kg.list.length" class="rp-kindline">
            <span class="rp-gicon">{{ kg.icon }}</span>{{ kg.label }}
            <span class="rp-gcount">{{ kg.list.length }}</span>
          </div>
          <div v-if="kg.list.length" class="rp-cards">
            <article v-for="r in kg.list" :key="r.id" class="rs-card" :class="{ archived: r.status === 'archived' }">
              <img v-if="r.image" :src="r.image" class="rs-photo" alt="资源照片" @click="openDetail(r)" />
              <div class="rs-main">
                <b class="rs-name" @click="openDetail(r)">{{ r.name }}</b>
                <el-tag size="small" :type="r.approve_mode === 'first_come' ? 'success' : 'warning'" effect="plain">
                  {{ MODE_ZH[r.approve_mode] }}
                </el-tag>
                <el-tag v-if="r.status === 'archived'" size="small" type="info">已归档</el-tag>
                <el-tag v-if="!r.is_space" size="small" :type="r.usage_kind === 'consumable' ? 'info' : 'success'" effect="plain">
                  {{ r.usage_kind === 'consumable' ? '一次性耗材' : '工具' }}
                </el-tag>
              </div>
              <div class="rs-meta">
                <template v-if="r.is_space">
                  <span>👥 容量 {{ r.capacity }} 人</span>
                  <span v-if="r.location">📍 {{ r.location }}</span>
                  <span v-for="e in r.params?.equipment" :key="e" class="rs-tag">🛠 {{ e }}</span>
                </template>
                <template v-else>
                  <span>📦 总库存 {{ r.quantity }} {{ r.unit }}</span>
                  <span v-if="r.consumed_qty">已使用 {{ r.consumed_qty }} {{ r.unit }}</span>
                  <span>可用 {{ r.available_qty }} {{ r.unit }}</span>
                  <span v-if="r.spec">📐 {{ r.spec }}</span>
                  <span v-if="r.location">📍 {{ r.location }}</span>
                </template>
              </div>
              <div v-if="r.status === 'active' && project.status === 'open'" class="rs-book-actions">
                <el-button v-if="!r.is_space && r.usage_kind === 'consumable'" type="primary" size="small"
                  :disabled="!r.available_qty" @click="openConsume(r)">
                  {{ r.available_qty ? '直接使用' : '已用完' }}
                </el-button>
                <template v-else>
                  <el-button v-if="r.allow_temporary" type="warning" plain size="small"
                    :disabled="!r.available_qty" @click="openTemporary(r)">临时借用</el-button>
                  <el-button type="primary" size="small" @click="emit('book', r)">预约此资源</el-button>
                </template>
              </div>
              <div v-if="project.canManage" class="rs-actions">
                <el-button link type="primary" size="small" @click="openDetail(r)">详情</el-button>
                <el-button link type="primary" size="small" @click="edit(r)">编辑</el-button>
                <el-button v-if="r.status === 'active'" link type="warning" size="small" @click="archive(r)">归档</el-button>
                <el-button v-else link type="success" size="small" @click="restore(r)">恢复</el-button>
                <el-button link type="danger" size="small" @click="remove(r)">删除</el-button>
              </div>
            </article>
          </div>
        </template>
        <p v-if="!grp.list.length" class="rp-empty dim">暂无资源</p>
      </div>
    </div>

    <ResourceFormDialog v-if="formOpen" :model-value="formOpen" :project="project" :resource="editing"
      :group-options="groupOptions" :location-options="locationOptions" @close="formOpen = false" @saved="onSaved" />
    <ResourceImportDialog v-if="importOpen" :model-value="importOpen" :project="project"
      :existing-names="resources.map((r) => r.name)" :location-options="locationOptions"
      @close="importOpen = false" @saved="onSaved" />
    <ResourceDetailDialog v-if="detailRes" :resource="detailRes" @close="detailRes = null" />
    <el-dialog v-model="consumeOpen" :title="`直接使用「${consumeRes?.name || ''}」`" width="420px" append-to-body>
      <p class="consume-tip">一次性耗材无需预约和归还，登记后将从可用库存中扣减。</p>
      <el-form v-if="consumeRes" label-position="top">
        <el-form-item :label="`使用数量（可用 ${consumeRes.available_qty} ${consumeRes.unit || '件'}）`" required>
          <el-input-number v-model="consumeQty" :min="1" :max="consumeRes.available_qty" :precision="0" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="consumeOpen = false">取消</el-button>
        <el-button type="primary" :loading="consumeSubmitting" @click="submitConsume">确认使用</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="tempOpen" :title="`临时借用「${tempRes?.name || ''}」`" width="420px" append-to-body>
      <p class="temp-tip">立即开始使用，无需选择预约时间；使用结束后在预约记录中点击「使用完成」登记归还，照片可选。</p>
      <el-form v-if="tempRes && !tempRes.is_space" label-position="top">
        <el-form-item :label="`借用数量（可用 ${tempRes.available_qty} ${tempRes.unit || '件'}）`" required>
          <el-input-number v-model="tempQty" :min="1" :max="tempRes.available_qty" :precision="0" style="width: 100%" />
        </el-form-item>
      </el-form>
      <el-form label-position="top">
        <el-form-item label="用途（选填）">
          <el-input v-model="tempPurpose" type="textarea" :rows="2" maxlength="200" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="tempOpen = false">取消</el-button>
        <el-button type="primary" :loading="tempSubmitting" @click="submitTemporary">确认临时借用</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api } from '../../api.js';
import { KINDS, MODE_ZH } from '../../utils/booking.js';
import ResourceFormDialog from './ResourceFormDialog.vue';
import ResourceImportDialog from './ResourceImportDialog.vue';
import ResourceDetailDialog from './ResourceDetailDialog.vue';

const props = defineProps({ project: { type: Object, required: true } });
const emit = defineEmits(['changed', 'book']);

const resources = ref([]);
const loading = ref(false);
// 关键字搜索：匹配名称/规格/位置/分组，纯前端过滤；普通成员也能搜（搜索框不依赖 canManage）
const keyword = ref('');
const kwNorm = computed(() => keyword.value.trim().toLowerCase());
function matchKeyword(r) {
  const kw = kwNorm.value;
  if (!kw) return true;
  return [r.name, r.spec, r.location, r.group_name]
    .some((v) => v != null && String(v).toLowerCase().includes(kw));
}
const filteredResources = computed(() => resources.value.filter(matchKeyword));
const showStatus = ref('active');
const formOpen = ref(false);
const importOpen = ref(false);
const editing = ref(null);
const detailRes = ref(null);
const consumeOpen = ref(false);
const consumeRes = ref(null);
const consumeQty = ref(1);
const consumeSubmitting = ref(false);
const tempOpen = ref(false);
const tempRes = ref(null);
const tempQty = ref(1);
const tempPurpose = ref('');
const tempSubmitting = ref(false);
function openDetail(r) { detailRes.value = r; }
function openConsume(r) {
  consumeRes.value = r;
  consumeQty.value = Math.min(1, r.available_qty);
  consumeOpen.value = true;
}
async function submitConsume() {
  if (!consumeRes.value || consumeSubmitting.value) return;
  consumeSubmitting.value = true;
  try {
    const d = await api.bookingResourceConsume(consumeRes.value.id, Number(consumeQty.value));
    consumeRes.value = d.resource;
    consumeOpen.value = false;
    ElMessage.success(d.message || '耗材使用已登记');
    load();
    emit('changed');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    consumeSubmitting.value = false;
  }
}
function openTemporary(r) {
  tempRes.value = r;
  tempQty.value = 1;
  tempPurpose.value = '';
  tempOpen.value = true;
}
async function submitTemporary() {
  if (!tempRes.value || tempSubmitting.value) return;
  tempSubmitting.value = true;
  try {
    await api.bookingTemporaryBorrow(props.project.id, {
      resource_id: tempRes.value.id,
      qty: tempRes.value.is_space ? 1 : Number(tempQty.value),
      purpose: tempPurpose.value.trim(),
    });
    tempOpen.value = false;
    ElMessage.success('临时借用成功，使用完成后请登记归还');
    emit('changed');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    tempSubmitting.value = false;
  }
}
function handleAddCommand(cmd) {
  if (cmd === 'import') importOpen.value = true;
  else formOpen.value = true;
}

// 先按导入分组（工作表名），组内再按物品/空间两类展示，结构与原表一致；搜索词联动隐藏空组
const resourceGroups = computed(() => {
  const map = new Map();
  for (const r of filteredResources.value) {
    const key = r.group_name || '';
    if (!map.has(key)) map.set(key, { name: key, label: key || '未分组', list: [], kindGroups: [] });
    map.get(key).list.push(r);
  }
  const groups = [...map.values()];
  for (const g of groups) {
    g.kindGroups = KINDS.map((k) => ({
      ...k,
      list: g.list.filter((r) => r.kind === k.key),
    })).filter((k) => k.list.length);
  }
  return groups;
});
// 手动新建/编辑资源时的分组候选（项目内已有分组名）
const groupOptions = computed(() => [...new Set(resources.value.map((r) => r.group_name).filter(Boolean))]);
// 存放位置记忆：项目内已保存过的位置去重后作为下拉候选；首次没有候选时手动输入，保存后下次即可选
const locationOptions = computed(() => [...new Set(resources.value.map((r) => r.location).filter(Boolean))]);

async function load() {
  loading.value = true;
  try {
    resources.value = (await api.bookingResources(props.project.id, { status: showStatus.value })).resources;
  } finally {
    loading.value = false;
  }
}
function onSaved() {
  formOpen.value = false;
  importOpen.value = false;
  load();
  emit('changed');
}
function edit(r) {
  editing.value = r;
  formOpen.value = true;
}
async function renameGroup(grp) {
  let value;
  try {
    ({ value } = await ElMessageBox.prompt('请输入新的分组名称（同组内资源名不可重复）', '重命名分组', {
      confirmButtonText: '保存',
      cancelButtonText: '取消',
      inputValue: grp.name,
      inputValidator: (v) => (v && v.trim().length <= 30) || '分组名不能为空且不超过 30 字',
    }));
  } catch { return; }
  const to = value.trim();
  if (to === grp.name) return;
  try {
    const d = await api.bookingResourceGroupRename(props.project.id, grp.name, to);
    ElMessage.success(d.message || '分组已重命名');
    load();
  } catch (e) {
    ElMessage.error(e.message);
  }
}
async function archive(r) {
  try {
    await ElMessageBox.confirm(`归档「${r.name}」后不再接受新预约（历史预约保留），确认？`, '归档资源', { type: 'warning' });
  } catch { return; }
  await api.bookingResourceArchive(r.id);
  ElMessage.success('已归档');
  load();
  emit('changed');
}
async function restore(r) {
  await api.bookingResourceRestore(r.id);
  ElMessage.success('已恢复');
  load();
  emit('changed');
}
async function remove(r) {
  try {
    await ElMessageBox.confirm(`确认删除资源「${r.name}」？此操作不可恢复。`, '删除资源', { type: 'warning' });
  } catch { return; }
  try {
    await api.bookingResourceDelete(r.id);
    ElMessage.success('已删除');
    load();
  } catch (e) {
    ElMessage.error(e.message);
  }
}
watch(showStatus, load);
onMounted(load);
defineExpose({ reload: load });
</script>

<style lang="scss" scoped>
.rp-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; }
.rp-search { width: 240px; max-width: 58vw; }
.rp-hit { font-size: 12.5px; white-space: nowrap; }
.rp-group { margin-bottom: 18px;
  h4 { margin: 0 0 8px; font-size: 14px; display: flex; align-items: center; gap: 6px; }
}
.rp-gicon { font-size: 16px; }
.rp-gcount { font-size: 12px; color: var(--text-3); font-weight: 400; }
.rp-kindline {
  display: flex; align-items: center; gap: 6px;
  font-size: 12.5px; color: var(--text-3); margin: 8px 0 6px;
  .rp-gicon { font-size: 14px; }
}
.rp-empty { font-size: 12.5px; margin: 0 0 6px; }
.rp-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.rs-card {
  border: 1px solid var(--border-2); border-radius: 10px; padding: 12px 14px;
  background: var(--card-bg); display: flex; flex-direction: column; gap: 8px;
  &.archived { opacity: .6; }
}
.rs-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rs-name { font-size: 14px; }
.rs-name { cursor: pointer; &:hover { color: var(--primary); } }
.rs-photo {
  width: 100%; aspect-ratio: 16 / 8; object-fit: cover; border-radius: 8px;
  border: 1px solid var(--border-2); cursor: zoom-in; background: var(--surface-2);
}
.rs-meta { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 12.5px; color: var(--text-2); }
.rs-book-actions { display: flex; gap: 8px; }
.consume-tip { margin: 0 0 14px; padding: 10px 12px; border-radius: 8px; background: var(--surface-2); color: var(--text-2); font-size: 13px; line-height: 1.6; }
.temp-tip { margin: 0 0 14px; padding: 10px 12px; border-radius: 8px; background: var(--primary-tint); color: var(--primary-dark); font-size: 13px; line-height: 1.6; }
.rs-tag { color: var(--text-3); }
.rs-actions { margin-top: auto; padding-top: 4px; border-top: 1px dashed var(--border-2); }
</style>
