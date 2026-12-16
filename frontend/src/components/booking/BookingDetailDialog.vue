<template>
  <el-dialog model-value @close="emit('close')" :title="isReg ? `临时借用 #${id}` : `预约 #${id}`" width="560px" append-to-body destroy-on-close>
    <div v-loading="loading">
      <template v-if="data">
        <div class="bd-head">
          <el-tag :type="STATUS_META[b.status]?.type || 'info'" size="large">{{ STATUS_META[b.status]?.label || b.status }}</el-tag>
          <el-tag v-if="isReg" :type="b.item_kind === 'room' ? 'warning' : 'success'" size="small" effect="plain">
            <Building2 v-if="b.item_kind === 'room'" :size="12" /><Package v-else :size="12" />
            {{ REG_KIND_META[b.item_kind]?.label }}
          </el-tag>
          <template v-else>
            <el-tag v-if="b.use_mode === 'temporary'" type="warning" size="small" effect="plain"><Zap :size="11" />临时借用</el-tag>
            <el-tag v-else-if="b.approve_mode === 'first_come'" type="success" size="small" effect="plain">先到先得</el-tag>
            <el-tag v-else type="warning" size="small" effect="plain">需审批</el-tag>
          </template>
        </div>

        <dl v-if="!isReg" class="bd-dl">
          <div><dt>项目</dt><dd>{{ b.project_name }}</dd></div>
          <div><dt>资源</dt><dd><Building2 v-if="b.kind === 'space'" :size="14" /><Package v-else :size="14" />{{ b.resource_name }}<span v-if="b.is_space">（空间）</span></dd></div>
          <div><dt>{{ b.use_mode === 'temporary' ? '借用' : '时间' }}</dt>
            <dd v-if="b.use_mode === 'temporary'">借用于 {{ b.start_time }}（即时使用，完成后归还）</dd>
            <dd v-else>{{ b.start_time }} <b>～</b> {{ b.end_time }}<span class="bd-dur">（{{ durationLabel(b.start_time, b.end_time) }}）</span></dd></div>
          <div><dt>{{ b.is_space ? '人数' : '借用数量' }}</dt>
            <dd><UsersRound v-if="b.is_space" :size="14" />{{ b.is_space ? `${b.headcount} 人` : `×${b.qty} ${b.unit || '件'}` }}</dd></div>
          <div><dt>预约人</dt><dd>{{ b.booker_name }}<span class="bd-src">{{ SRC_ZH[b.source] || '' }}</span></dd></div>
          <div v-if="b.purpose"><dt>用途</dt><dd>{{ b.purpose }}</dd></div>
          <div v-if="b.source === 'guest' && b.guest_phone"><dt>手机号</dt><dd>{{ b.guest_phone }}</dd></div>
          <div v-if="b.source === 'guest' && b.guest_org"><dt>单位/班级</dt><dd>{{ b.guest_org }}</dd></div>
          <div v-if="b.source === 'guest' && b.guest_expire_time"><dt>建议归还</dt><dd>{{ b.guest_expire_time }}</dd></div>
          <div v-if="b.status === 'rejected' && b.reject_reason"><dt>驳回理由</dt><dd class="bd-reject">{{ b.reject_reason }}</dd></div>
          <div v-if="b.approver_name"><dt>审批</dt><dd>{{ b.approver_name }} · {{ b.approve_time }}</dd></div>
          <div v-if="b.status === 'canceled' && b.cancel_by_name"><dt>取消人</dt>
            <dd>{{ b.cancel_by_name }} · {{ b.cancel_time }}</dd></div>
          <div v-if="b.status === 'completed'"><dt>归还</dt>
            <dd>{{ b.return_by_name || b.booker_name }} · {{ b.return_time }}</dd></div>
        </dl>

        <!-- 临时借用：即时使用，无固定时段/库存概念 -->
        <dl v-else class="bd-dl">
          <div><dt>所属项目</dt><dd>{{ b.project_name }}</dd></div>
          <div><dt>类型</dt><dd><Building2 v-if="b.item_kind === 'room'" :size="14" /><Package v-else :size="14" />{{ b.item_kind === 'room' ? '教室借用' : '设备借用' }}</dd></div>
          <div><dt>{{ b.item_kind === 'room' ? '教室编号' : '物品名称' }}</dt><dd><b>{{ b.item_name }}</b></dd></div>
          <div><dt>登记时间</dt><dd>{{ b.start_time }}</dd></div>
          <div><dt>登记人</dt><dd>{{ b.booker_name }}<span v-if="b.booker_student_no" class="bd-src">学号 {{ b.booker_student_no }}</span></dd></div>
          <div v-if="b.purpose"><dt>备注</dt><dd>{{ b.purpose }}</dd></div>
          <div v-if="b.status === 'canceled' && b.cancel_by_name"><dt>取消人</dt>
            <dd>{{ b.cancel_by_name }} · {{ b.cancel_time }}</dd></div>
          <div v-if="b.status === 'completed'"><dt>归还</dt>
            <dd>{{ b.return_by_name || b.booker_name }} · {{ b.return_time }}</dd></div>
        </dl>
        <img v-if="isReg && b.item_image" :src="b.item_image" class="bd-photo" alt="借用照片"
          @click="openImage(b.item_image, b.item_name || '借用照片')" />
        <img v-if="b.return_image" :src="b.return_image" class="bd-photo return-photo" alt="归还照片"
          @click="openImage(b.return_image, (isReg ? b.item_name : b.resource_name) + '归还照片')" />

        <!-- 参与人头像组 -->
        <div v-if="!isReg" class="bd-people">
          <span class="bp-label">参与人（{{ b.participants?.length || 0 }}）</span>
          <div class="bp-list">
            <span v-for="p in b.participants" :key="p.user_id" class="bp-person">
              <el-avatar :size="24" :src="p.avatar || undefined">{{ (p.user_name || '?').charAt(0) }}</el-avatar>
              <span>{{ p.user_name }}<i v-if="p.is_booker" class="bp-booker">预约</i></span>
            </span>
          </div>
        </div>

        <!-- 轨迹 -->
        <el-timeline class="bd-log">
          <el-timeline-item v-for="l in logs" :key="l.id" :type="LOG_META[l.action]?.type || 'info'"
            :timestamp="l.create_time" placement="top">
            {{ LOG_META[l.action]?.label || l.action }} · {{ l.actor_name }}<span v-if="l.comment">：{{ l.comment }}</span>
          </el-timeline-item>
        </el-timeline>
      </template>
    </div>

    <template #footer>
      <template v-if="data">
        <el-button v-if="perm.canApprove && !isReg" type="success" :loading="acting" @click="doApprove"><Check :size="14" />通过</el-button>
        <el-button v-if="perm.canReject && !isReg" type="danger" plain :loading="acting" @click="doReject"><XCircle :size="14" />驳回</el-button>
        <el-button v-if="perm.canComplete" type="success" :loading="returning" @click="pickReturn"><CircleCheck :size="14" />使用完成</el-button>
        <el-button v-if="perm.canCancel" type="warning" plain :loading="acting" @click="doCancel">
          <Ban :size="14" />{{ isReg ? '取消临时借用' : '取消预约' }}
        </el-button>
        <input ref="returnInput" type="file" accept="image/*" hidden @change="onReturnFile" />
        <el-button @click="emit('close')">关闭</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Ban, Building2, Check, CircleCheck, Package, UsersRound, XCircle, Zap } from '@lucide/vue';
import { api } from '../../api.js';
import { STATUS_META, KIND_MAP, REG_KIND_META, isRegBooking, durationLabel } from '../../utils/booking.js';
import { openImage } from '../../utils/imageViewer.js';
import { compressImage } from '../../utils/imageCompress.js';

const props = defineProps({ id: { type: [Number, String], required: true } });
const emit = defineEmits(['close', 'changed']);

const data = ref(null);
const loading = ref(false);
const acting = ref(false);
const returning = ref(false);
const returnInput = ref(null);
const b = computed(() => data.value?.booking);
const logs = computed(() => data.value?.logs || []);
const perm = computed(() => b.value?.perm || {});
const isReg = computed(() => isRegBooking(b.value));

const SRC_ZH = { solo: '（单人）', team: '（固定组队）', custom: '（临时组队）', guest: '（游客扫码）' };
const LOG_META = {
  created: { label: '提交预约', type: 'primary' },
  approved: { label: '审批通过', type: 'success' },
  rejected: { label: '驳回', type: 'danger' },
  completed: { label: '使用完成并归还', type: 'success' },
  canceled: { label: '取消预约', type: 'info' },
};

async function load() {
  loading.value = true;
  try {
    data.value = await api.bookingDetail(props.id);
  } catch (e) {
    ElMessage.error(e.message);
    emit('close');
  } finally {
    loading.value = false;
  }
}
async function doApprove() {
  try {
    await ElMessageBox.confirm('确认通过该预约？通过后时段正式占用。', '审批通过', { type: 'success' });
  } catch { return; }
  acting.value = true;
  try {
    await api.bookingApprove(b.value.id);
    ElMessage.success('已通过');
    await load();
    emit('changed');
  } catch (e) { ElMessage.error(e.message); } finally { acting.value = false; }
}
async function doReject() {
  let reason = '';
  try {
    const r = await ElMessageBox.prompt('请填写驳回理由（将通知预约人）', '驳回预约', {
      confirmButtonText: '确认驳回', cancelButtonText: '取消', inputType: 'textarea',
      inputValidator: (v) => (v && v.trim() ? true : '驳回必须填写理由'),
    });
    reason = r.value;
  } catch { return; }
  acting.value = true;
  try {
    await api.bookingReject(b.value.id, reason.trim());
    ElMessage.success('已驳回');
    await load();
    emit('changed');
  } catch (e) { ElMessage.error(e.message); } finally { acting.value = false; }
}
async function doCancel() {
  try {
    await ElMessageBox.confirm(
      isReg.value ? '确认取消这条临时借用？' : '确认取消该预约？取消后时段立即释放。',
      isReg.value ? '取消临时借用' : '取消预约', { type: 'warning' });
  } catch { return; }
  acting.value = true;
  try {
    await api.bookingCancel(b.value.id);
    ElMessage.success(isReg.value ? '临时借用已取消' : '预约已取消');
    await load();
    emit('changed');
  } catch (e) { ElMessage.error(e.message); } finally { acting.value = false; }
}
function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('照片读取失败'));
    reader.readAsDataURL(file);
  });
}
function pickReturn() {
  if (returning.value) return;
  ElMessageBox.confirm(
    '归还照片为可选项。上传照片便于后续核对，也可以不上传直接完成。',
    '使用完成',
    {
      confirmButtonText: '上传照片',
      cancelButtonText: '直接完成',
      distinguishCancelAndClose: true,
      type: 'info',
    },
  ).then(() => returnInput.value?.click()).catch((action) => {
    if (action === 'cancel') completeWithoutPhoto();
  });
}
async function completeWithoutPhoto() {
  returning.value = true;
  try {
    await api.bookingComplete(b.value.id, {});
    ElMessage.success('使用完成，归还登记成功');
    await load();
    emit('changed');
  } catch (e) {
    ElMessage.error(e.message || '登记失败');
  } finally {
    returning.value = false;
  }
}
async function onReturnFile(e) {
  const raw = e.target.files?.[0];
  e.target.value = '';
  if (!raw) return;
  if (!String(raw.type || '').startsWith('image/')) return ElMessage.error('请选择照片');
  returning.value = true;
  try {
    let file = await compressImage(raw, { maxEdge: 1200, quality: 0.72 });
    let image = await readAsDataUrl(file);
    if (image.length > 380000) {
      file = await compressImage(raw, { maxEdge: 900, quality: 0.55 });
      image = await readAsDataUrl(file);
    }
    if (image.length > 400000) throw new Error('归还照片过大，请重新拍摄');
    await ElMessageBox.confirm('确认已完成使用，并上传该照片登记归还？', '使用完成', { type: 'success' });
    await api.bookingComplete(b.value.id, { return_image: image });
    ElMessage.success('使用完成，归还登记成功');
    await load();
    emit('changed');
  } catch (e) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e.message || '登记失败');
  } finally {
    returning.value = false;
  }
}
onMounted(load);
defineExpose({ reload: load });
</script>

<style lang="scss" scoped>
.bd-head { display: flex; gap: 8px; margin-bottom: 14px; }
.bd-dl {
  margin: 0; display: flex; flex-direction: column; gap: 8px;
  div { display: flex; gap: 12px; font-size: 13.5px; }
  dt { width: 64px; flex: none; color: var(--text-3); }
  dd { display: flex; align-items: center; gap: 4px; margin: 0; color: var(--text); }
}
.bd-dur { color: var(--text-3); font-size: 12.5px; }
.bd-src { color: var(--text-3); margin-left: 6px; font-size: 12px; }
.bd-reject { color: var(--danger-fg); }
.bd-people { margin-top: 14px; }
.bp-label { font-size: 12.5px; color: var(--text-3); }
.bp-list { display: flex; flex-wrap: wrap; gap: 10px 14px; margin-top: 8px; }
.bp-person { display: inline-flex; align-items: center; gap: 5px; font-size: 13px;
  :deep(.el-avatar) { background: var(--primary); font-size: 12px; }
}
.bp-booker { font-style: normal; font-size: 11px; color: var(--primary); border: 1px solid var(--primary);
  border-radius: 999px; padding: 0 6px; margin-left: 2px; }
.bd-log { margin-top: 16px; padding-left: 4px; }
.bd-photo {
  display: block; margin-top: 12px; width: 100%; max-height: 320px; object-fit: contain;
  border-radius: 10px; border: 1px solid var(--border); cursor: zoom-in; background: var(--surface-2);
}
.bd-photo.return-photo { border-color: #86efac; }
</style>
