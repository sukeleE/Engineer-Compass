<template>
  <div class="rp-wrap">
    <div class="rp-bar">
      <el-input v-model="keyword" size="small" clearable class="rp-search"
        placeholder="搜索资源名 / 位置 / 规格 / 分组" />
      <span v-if="kwNorm" class="rp-hit dim">匹配 {{ filteredResources.length }} 项</span>
      <template v-if="project.canManage">
        <el-dropdown split-button type="primary" size="small" @click="formOpen = true" @command="handleAddCommand">
          ＋ 添加资源
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="manual">手动添加</el-dropdown-item>
              <el-dropdown-item command="import">导入表格（AI 自动识别/多工作表分组）</el-dropdown-item>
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
          <span class="rp-gicon"><FolderKanban :size="15" /></span>{{ grp.label }}
          <span class="rp-gcount">{{ grp.list.length }}</span>
          <el-button v-if="project.canManage && grp.name && grp.list.some((r) => !r.is_space)"
            link type="primary" size="small" @click="openGroupNature(grp)">
            <Settings :size="13" />设置性质
          </el-button>
          <el-button v-if="project.canManage && grp.name" link type="primary" size="small" @click="renameGroup(grp)">
            <Pencil :size="13" />重命名分组
          </el-button>
        </h4>
        <template v-for="kg in grp.kindGroups" :key="kg.key">
          <div v-if="kg.list.length" class="rp-kindline">
            <span class="rp-gicon"><Building2 v-if="kg.key === 'space'" :size="15" /><Package v-else :size="15" /></span>{{ kg.label }}
            <span class="rp-gcount">{{ kg.list.length }}</span>
          </div>
          <div v-if="kg.list.length" class="rp-cards">
            <article v-for="r in kg.list" :key="r.id" class="rs-card" :class="{ archived: r.status === 'archived' }">
              <img v-if="r.image" :src="r.image" class="rs-photo" alt="资源照片" @click="openDetail(r)" />
              <div class="rs-main">
                <b class="rs-name" @click="openDetail(r)">{{ r.name }}</b>
                <el-tag size="small" :type="currentStatus(r).type" effect="light">
                  {{ currentStatus(r).label }}
                </el-tag>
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
                  <span><UsersRound :size="13" />容量 {{ r.capacity }} 人</span>
                  <span class="rs-live" :class="{ busy: r.current_status !== 'free' }">
                    {{ r.current_status === 'free' ? '当前空闲' : '当前占用中' }}
                  </span>
                  <span v-if="r.location"><MapPin :size="13" />{{ r.location }}</span>
                  <span v-for="e in r.params?.equipment" :key="e" class="rs-tag"><Wrench :size="12" />{{ e }}</span>
                </template>
                <template v-else>
                  <span><Package :size="13" />总库存 {{ r.quantity }} {{ r.unit }}</span>
                  <span v-if="r.consumed_qty">已使用 {{ r.consumed_qty }} {{ r.unit }}</span>
                  <span class="rs-live" :class="{ busy: r.current_available <= 0 }">
                    当前可用 {{ r.current_available }} {{ r.unit }}
                  </span>
                  <span>可预约库存 {{ r.available_qty }} {{ r.unit }}</span>
                  <span v-if="r.spec"><Ruler :size="13" />{{ r.spec }}</span>
                  <span v-if="r.location"><MapPin :size="13" />{{ r.location }}</span>
                </template>
                <span v-if="r.current_booking && r.current_booking.use_mode !== 'temporary'" class="rs-next">
                  当前占用至 {{ shortSlot(r.current_booking.end_time) }} · {{ r.current_booking.booker_name }}
                </span>
                <span v-else-if="r.next_booking" class="rs-next">
                  下一占用 {{ shortSlot(r.next_booking.start_time) }}–{{ shortSlot(r.next_booking.end_time) }}
                </span>
              </div>
              <div v-if="r.status === 'active' && project.status === 'open'" class="rs-book-actions">
                <el-button v-if="!r.is_space && r.usage_kind === 'consumable'" type="primary" size="small"
                  :disabled="!r.available_qty" @click="openConsume(r)">
                  {{ r.available_qty ? '直接使用' : '已用完' }}
                </el-button>
                <template v-else>
                  <el-button type="primary" size="small" :disabled="!r.available_qty"
                    @click="openUsageChoice(r)">申请使用</el-button>
                  <el-button v-if="r.my_active_booking" type="success" plain size="small"
                    @click="openReturnBooking(r)">归还</el-button>
                </template>
              </div>
              <div v-if="project.canManage" class="rs-actions">
                <el-button link type="primary" size="small" @click="openDetail(r)">时间轴与详情</el-button>
                <el-button link type="primary" size="small" @click="edit(r)">编辑</el-button>
                <el-button v-if="r.status === 'active' && canGenerateQr(r)" link type="success" size="small" @click="openQr(r)">二维码</el-button>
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
    <BookingReturnDialog v-if="returnBooking" :booking="returnBooking" @close="returnBooking = null"
      @done="onReturnDone" />

    <el-dialog v-model="usageChoiceOpen" :title="`申请使用「${usageChoiceRes?.name || ''}」`"
      width="440px" append-to-body>
      <p class="use-choice-tip">请选择本次使用方式。</p>
      <div class="use-choice-list">
        <button type="button" class="use-choice" :disabled="!usageChoiceRes?.allow_temporary || !(usageChoiceRes?.current_available > 0)"
          @click="chooseTemporary">
          <b><Zap :size="16" />临时借用</b>
          <span>{{
            !usageChoiceRes?.allow_temporary
              ? '管理员已关闭该资源的临时借用'
              : (usageChoiceRes?.current_available > 0
                ? `当前可立即借用 ${usageChoiceRes.current_available} ${usageChoiceRes.unit || '件'}，用完登记归还`
                : '当前已被占用，可预约未来时段')
          }}</span>
        </button>
        <button type="button" class="use-choice" @click="chooseReservation">
          <b><CalendarDays :size="16" />预约使用</b>
          <span>选择日期和时段后提交预约</span>
        </button>
      </div>
      <template #footer>
        <el-button @click="usageChoiceOpen = false">取消</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="groupNatureOpen" title="设置分组资源性质" width="440px" append-to-body>
      <p class="group-nature-tip">将统一修改分组「{{ groupNatureTarget?.label || '' }}」内的全部物品资源，空间资源不受影响。</p>
      <el-radio-group v-model="groupUsageKind">
        <el-radio-button value="tool">工具</el-radio-button>
        <el-radio-button value="consumable">一次性耗材</el-radio-button>
      </el-radio-group>
      <div v-if="groupUsageKind === 'tool'" class="group-nature-switch">
        <span>允许临时借用</span>
        <el-switch v-model="groupAllowTemporary" />
      </div>
      <p class="group-nature-hint">
        {{ groupUsageKind === 'consumable'
          ? '耗材只能直接使用并扣减库存，无需预约和归还。'
          : '工具可预约，并可选择是否允许用户临时借用。' }}
      </p>
      <template #footer>
        <el-button @click="groupNatureOpen = false">取消</el-button>
        <el-button type="primary" :loading="groupNatureSubmitting" @click="submitGroupNature">应用到整个分组</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="qrOpen" :title="`资源二维码「${qrRes?.name || ''}」`" width="520px" append-to-body>
      <div class="qr-config">
        <div class="qr-switch-row">
          <div>
            <b>开放游客扫码临时使用</b>
            <p>非网站用户扫码后可填写姓名、学号并直接临时使用；网站用户仍进入现有预约流程。</p>
          </div>
          <el-switch v-model="qrEnabled" />
        </div>
        <div class="qr-required">必填信息：姓名、学号</div>
        <div class="qr-fields">
          <span>管理员可选附加信息：</span>
          <el-checkbox-group v-model="qrFields">
            <el-checkbox value="phone">手机号</el-checkbox>
            <el-checkbox value="org">单位 / 班级</el-checkbox>
            <el-checkbox value="purpose">用途说明</el-checkbox>
          </el-checkbox-group>
        </div>
      </div>
      <div v-if="qrEnabled && qrDataUrl" class="qr-preview">
        <img :src="qrDataUrl" alt="游客扫码临时使用二维码" />
        <div class="qr-preview-copy">
          <b>扫码临时使用</b>
          <span>{{ qrRes?.location || qrRes?.spec || qrRes?.group_name || '资源二维码' }}</span>
          <el-input :model-value="qrUrl" readonly size="small" />
        </div>
      </div>
      <div v-else-if="qrEnabled" class="qr-empty">保存配置后生成二维码预览</div>
      <div v-else class="qr-empty">游客扫码入口当前已关闭</div>
      <template #footer>
        <div class="qr-footer">
          <el-button v-if="qrEnabled" :loading="qrLoading" @click="saveQr(true)">重新生成</el-button>
          <span></span>
          <el-button @click="qrOpen = false">取消</el-button>
          <el-button type="primary" :loading="qrLoading" @click="saveQr(false)">保存配置</el-button>
          <el-button v-if="qrEnabled && qrDataUrl" type="success" @click="downloadQr">下载二维码</el-button>
        </div>
      </template>
    </el-dialog>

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
import {
  Building2, CalendarDays, FolderKanban, MapPin, Package, Pencil, Ruler, Settings, UsersRound,
  Wrench, Zap,
} from '@lucide/vue';
import { api } from '../../api.js';
import { KINDS, MODE_ZH } from '../../utils/booking.js';
import ResourceFormDialog from './ResourceFormDialog.vue';
import ResourceImportDialog from './ResourceImportDialog.vue';
import BookingReturnDialog from './BookingReturnDialog.vue';

const props = defineProps({
  project: { type: Object, required: true },
  initialResourceId: { type: Number, default: 0 },
  initialUse: { type: Boolean, default: false },
});
const emit = defineEmits(['changed', 'book', 'timeline']);

const resources = ref([]);
const loading = ref(false);
const initialHandled = ref(false);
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
const usageChoiceOpen = ref(false);
const usageChoiceRes = ref(null);
const returnBooking = ref(null);
const groupNatureOpen = ref(false);
const groupNatureTarget = ref(null);
const groupUsageKind = ref('tool');
const groupAllowTemporary = ref(true);
const groupNatureSubmitting = ref(false);
const qrOpen = ref(false);
const qrRes = ref(null);
const qrEnabled = ref(false);
const qrFields = ref([]);
const qrDataUrl = ref('');
const qrUrl = ref('');
const qrLoading = ref(false);
const consumeOpen = ref(false);
const consumeRes = ref(null);
const consumeQty = ref(1);
const consumeSubmitting = ref(false);
const tempOpen = ref(false);
const tempRes = ref(null);
const tempQty = ref(1);
const tempPurpose = ref('');
const tempSubmitting = ref(false);
function openDetail(r) { emit('timeline', r); }
function currentStatus(r) {
  if (r.current_status === 'occupied') return { label: r.is_space ? '使用中' : '已占满', type: 'danger' };
  if (r.current_status === 'partial') return { label: '部分占用', type: 'warning' };
  if (r.current_status === 'pending') return { label: '待审批占位', type: 'warning' };
  if (r.current_status === 'empty') return { label: '暂无库存', type: 'info' };
  return { label: '空闲', type: 'success' };
}
function shortSlot(s) {
  const v = String(s || '');
  const today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
  return v.slice(0, 10) === today ? v.slice(11, 16) : v.slice(5, 16).replace('-', '/');
}
function canGenerateQr(r) {
  return r.is_space || (r.usage_kind === 'tool' && r.allow_temporary);
}
async function openQr(r) {
  qrRes.value = r;
  qrEnabled.value = !!r.public_use_enabled;
  qrFields.value = Array.isArray(r.public_form_fields) ? [...r.public_form_fields] : [];
  qrDataUrl.value = '';
  qrUrl.value = r.public_qr_token ? `${window.location.origin}/public/resource-use/${r.public_qr_token}` : '';
  qrOpen.value = true;
  if (qrEnabled.value) await saveQr(false, true);
}
async function saveQr(rotate = false, silent = false) {
  if (!qrRes.value || qrLoading.value) return;
  qrLoading.value = true;
  try {
    const d = await api.bookingResourcePublicQr(qrRes.value.id, {
      enabled: qrEnabled.value,
      fields: qrFields.value,
      rotate,
    });
    qrDataUrl.value = d.qr_data_url || '';
    qrUrl.value = d.public_url || '';
    qrRes.value.public_use_enabled = d.public_use_enabled;
    qrRes.value.public_form_fields = d.public_form_fields;
    qrRes.value.public_qr_token = d.public_qr_token;
    if (!silent) ElMessage.success(d.message || '二维码配置已保存');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    qrLoading.value = false;
  }
}
async function downloadQr() {
  if (!qrDataUrl.value) return;
  const a = document.createElement('a');
  a.href = qrDataUrl.value;
  a.download = `${qrRes.value?.name || '资源'}-扫码临时使用.png`;
  a.click();
}
function openUsageChoice(r) {
  usageChoiceRes.value = r;
  usageChoiceOpen.value = true;
}
function chooseTemporary() {
  const r = usageChoiceRes.value;
  if (!r) return;
  usageChoiceOpen.value = false;
  openTemporary(r);
}
function chooseReservation() {
  const r = usageChoiceRes.value;
  if (!r) return;
  usageChoiceOpen.value = false;
  emit('book', r);
}
function openReturnBooking(r) {
  if (!r.my_active_booking) return;
  returnBooking.value = { ...r.my_active_booking, resource_name: r.name };
}
function onReturnDone() {
  emit('changed');
}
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

async function load(options = {}) {
  if (!options.silent) loading.value = true;
  try {
    resources.value = (await api.bookingResources(props.project.id, { status: showStatus.value })).resources;
    if (!initialHandled.value && props.initialResourceId && props.initialUse) {
      initialHandled.value = true;
      const target = resources.value.find((r) => r.id === props.initialResourceId);
      if (target && target.status === 'active' && target.usage_kind !== 'consumable') openUsageChoice(target);
    }
  } finally {
    if (!options.silent) loading.value = false;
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
function openGroupNature(grp) {
  const items = grp.list.filter((r) => !r.is_space);
  groupNatureTarget.value = grp;
  groupUsageKind.value = items.length && items.every((r) => r.usage_kind === 'consumable') ? 'consumable' : 'tool';
  groupAllowTemporary.value = items.some((r) => r.allow_temporary);
  groupNatureOpen.value = true;
}
async function submitGroupNature() {
  if (!groupNatureTarget.value || groupNatureSubmitting.value) return;
  groupNatureSubmitting.value = true;
  try {
    const d = await api.bookingResourceGroupUsage(props.project.id, {
      group_name: groupNatureTarget.value.name,
      usage_kind: groupUsageKind.value,
      allow_temporary: groupUsageKind.value === 'tool' && groupAllowTemporary.value,
    });
    groupNatureOpen.value = false;
    ElMessage.success(d.message || '分组资源性质已更新');
    load();
    emit('changed');
  } catch (e) {
    ElMessage.error(e.message);
  } finally {
    groupNatureSubmitting.value = false;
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
function openTemporaryById(resourceId) {
  const target = resources.value.find((r) => r.id === Number(resourceId));
  if (!target) return;
  if (!target.allow_temporary) return ElMessage.warning('该资源不允许临时借用');
  if (!(target.current_available > 0)) return ElMessage.warning('该资源当前已被占用，请选择预约时段');
  openTemporary(target);
}
defineExpose({ reload: load, openTemporaryById });
</script>

<style lang="scss" scoped>
.rp-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; }
.rp-search { width: 240px; max-width: 58vw; }
.rp-hit { font-size: 12.5px; white-space: nowrap; }
.rp-group { margin-bottom: 18px;
  h4 { margin: 0 0 8px; font-size: 14px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
}
.rp-gicon { display: inline-flex; align-items: center; color: var(--text-3); }
.rp-gcount { font-size: 12px; color: var(--text-3); font-weight: 400; }
.rp-kindline {
  display: flex; align-items: center; gap: 6px;
  font-size: 12.5px; color: var(--text-3); margin: 8px 0 6px;
  .rp-gicon { color: var(--text-3); }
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
.rs-meta { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 12.5px; color: var(--text-2);
  > span { display: inline-flex; align-items: center; gap: 4px; }
}
.rs-live { color: var(--success-fg); font-weight: 650; &.busy { color: var(--danger-fg); } }
.rs-next { flex-basis: 100%; color: var(--primary); font-size: 11.5px; }
.rs-book-actions { display: flex; gap: 8px; }
.use-choice-tip { margin: 0 0 12px; color: var(--text-3); font-size: 13px; }
.use-choice-list { display: grid; gap: 10px; }
.use-choice {
  width: 100%; border: 1px solid var(--border); border-radius: 10px; background: var(--card-bg);
  padding: 14px 16px; text-align: left; cursor: pointer; color: var(--text);
  display: flex; flex-direction: column; gap: 5px;
  b { display: inline-flex; align-items: center; gap: 6px; font-size: 15px; }
  span { font-size: 12.5px; color: var(--text-3); }
  &:hover:not(:disabled) { border-color: var(--primary); background: var(--primary-tint); }
  &:disabled { cursor: not-allowed; opacity: .52; }
}
.group-nature-tip { margin: 0 0 14px; font-size: 13px; line-height: 1.6; color: var(--text-2); }
.group-nature-switch { display: flex; align-items: center; gap: 14px; margin-top: 16px; font-size: 13.5px; }
.group-nature-hint { margin: 14px 0 0; font-size: 12.5px; line-height: 1.6; color: var(--text-3); }
.qr-config { border: 1px solid var(--border-2); border-radius: 8px; padding: 14px; background: var(--surface-2); }
.qr-switch-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px;
  b { font-size: 14px; }
  p { margin: 5px 0 0; font-size: 12.5px; line-height: 1.6; color: var(--text-3); }
}
.qr-required { margin-top: 12px; font-size: 12.5px; color: var(--text-2); }
.qr-fields { margin-top: 12px; font-size: 12.5px; color: var(--text-2);
  > span { display: block; margin-bottom: 6px; }
}
.qr-preview { display: flex; gap: 16px; align-items: center; margin-top: 16px; padding: 14px; border: 1px solid var(--border-2); border-radius: 8px;
  img { width: 180px; height: 180px; object-fit: contain; background: #fff; }
}
.qr-preview-copy { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 9px;
  b { font-size: 15px; }
  span { font-size: 12.5px; color: var(--text-3); }
}
.qr-empty { margin-top: 16px; padding: 28px; text-align: center; border: 1px dashed var(--border); border-radius: 8px; color: var(--text-3); font-size: 13px; }
.qr-footer { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  span { flex: 1; }
}
.consume-tip { margin: 0 0 14px; padding: 10px 12px; border-radius: 8px; background: var(--surface-2); color: var(--text-2); font-size: 13px; line-height: 1.6; }
.temp-tip { margin: 0 0 14px; padding: 10px 12px; border-radius: 8px; background: var(--primary-tint); color: var(--primary-dark); font-size: 13px; line-height: 1.6; }
.rs-tag { color: var(--text-3); }
.rs-actions { margin-top: auto; padding-top: 4px; border-top: 1px dashed var(--border-2); }
</style>
