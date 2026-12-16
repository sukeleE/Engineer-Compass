<template>
  <view class="sheet-mask" @click="$emit('close')">
    <view class="sheet" @click.stop>
      <view class="sheet-head">
        <view class="sheet-head-copy">
          <text class="sheet-title">{{ meta ? meta.num + ' ' + (meta.name || meta.zh) : '选择费用类别' }}</text>
          <view class="sheet-subline">
            <text class="sheet-sub">{{ mode === 'create' ? '录入费用记录' : '修改费用记录' }}</text>
            <StatusPill :label="mode === 'create' ? '新增' : '编辑'" :tone="mode === 'create' ? 'blue' : 'orange'" />
          </view>
        </view>
        <button class="sheet-close" @click="$emit('close')">×</button>
      </view>

      <scroll-view scroll-y class="sheet-body">
        <view v-if="mode === 'create' && !cat" class="cat-pick">
          <text class="hint-line">{{ isProj ? '全项目统一支付与零散票据，不归属任何队伍。' : '当前队伍：' + teamName }}</text>
          <view class="chip-wrap">
            <text v-for="c in catOptions" :key="c.key" class="pick-chip" @click="selectCat(c.key)">
              {{ c.num }} {{ c.name || c.zh }}
            </text>
          </view>
          <text class="hint-line">保存记录后，在费用卡片上按槽位上传发票 PDF、查验文件或支付截图。</text>
        </view>

        <template v-else>
          <view class="context-box">
            <text v-if="isProj" class="context-title">全项目统一支付</text>
            <text v-else class="context-title">{{ teamName }}</text>
            <text v-if="mode === 'edit'" class="context-tag">类别不可改</text>
            <text class="context-line">
              {{ isMember ? '出钱人固定为你本人' : '出钱人 / 归属' }}
            </text>
            <picker v-if="!isMember && mode === 'create'" :range="ownerLabels" :value="ownerIndex" @change="onOwnerChange">
              <view class="picker-box">
                <text>{{ ownerName || '请选择' }}</text>
                <view class="caret app-chevron down sm"></view>
              </view>
            </picker>
            <view v-else class="locked-value">{{ ownerName || '待定' }}</view>

            <view v-if="!isProj && mode === 'create'" class="mode-row">
              <text class="field-label">录入方式</text>
              <view class="segment">
                <text class="seg-item" :class="{ on: !unified }" @click="setUnified(false)">单人记录</text>
                <text class="seg-item" :class="{ on: unified }" @click="setUnified(true)">统一支付</text>
              </view>
            </view>
          </view>

          <view v-if="unified" class="pay-tip">
            <text v-if="isProj">
              {{ cat === 'misc' ? '一张可能包含多人、跨队成员的票据放这里，并勾选实际涵盖的人。' : '一人统一垫付的项目级费用，金额按这一笔合计计入出钱人名下。' }}
            </text>
            <text v-else>一人为多人、全队或整个项目垫付时使用；金额填写这一笔合计。</text>
          </view>

          <view v-if="AI_UI_ENABLED && (!meta || meta.schema === 'builtin')" class="vision-row">
            <button class="small-btn" :disabled="visionBusy || saving" @click="recognizeFile">
              {{ visionBusy ? '识别中…' : '识别票据并预填' }}
            </button>
            <text class="vision-tip">识别只预填，保存前请核对票面</text>
          </view>
          <view v-if="AI_UI_ENABLED && meta?.schema === 'builtin' && visionExtra.length" class="extra-wrap">
            <text v-for="x in visionExtra" :key="x.k + x.v" class="extra-chip">{{ x.k }}：{{ x.v }}</text>
          </view>

          <view class="form-list">
            <view v-for="f in renderFields" :key="f.key" class="field-row">
              <text class="field-label">{{ f.label }}</text>
              <input
                v-if="f.type === 'money'"
                v-model="form[f.key]"
                class="field-input"
                type="digit"
                :placeholder="'金额，单位元'"
              />
              <picker v-else-if="f.type === 'date'" mode="date" :value="form[f.key] || today" @change="onDate(f, $event)">
                <view class="picker-box">{{ form[f.key] || '请选择日期' }}</view>
              </picker>
              <view v-else-if="f.type === 'yn'" class="segment">
                <text v-for="v in ['', '是', '否']" :key="v || 'none'" class="seg-item" :class="{ on: form[f.key] === v }" @click="form[f.key] = v">
                  {{ v || '不涉及' }}
                </text>
              </view>
              <textarea
                v-else-if="f.type === 'textarea'"
                v-model="form[f.key]"
                class="field-textarea"
                maxlength="200"
                :placeholder="f.placeholder || '选填'"
              />
              <input
                v-else
                v-model="form[f.key]"
                class="field-input"
                :maxlength="f.max || 40"
                :disabled="isLocked(f)"
                :placeholder="f.placeholder || '选填'"
              />
            </view>
          </view>

          <view v-if="unified" class="scope-box">
            <text class="field-label">涵盖范围</text>
            <view class="chip-wrap">
              <text v-if="!isProj" class="pick-chip" :class="{ on: payMode === 'team' }" @click="payMode = 'team'">本队全部</text>
              <text class="pick-chip" :class="{ on: payMode === 'proj' }" @click="payMode = 'proj'">整个项目</text>
              <text class="pick-chip" :class="{ on: payMode === 'custom' }" @click="payMode = 'custom'">自定义勾选</text>
              <text v-if="isProj" class="pick-chip" :class="{ on: payMode === 'none' }" @click="payMode = 'none'">暂不选</text>
            </view>

            <text v-if="payMode === 'team'" class="scope-hint">本队全部 {{ roster.length }} 人：{{ roster.map((m) => m.name).join('、') }}</text>
            <text v-else-if="payMode === 'proj'" class="scope-hint">整个项目 {{ members.length }} 人，统计时计入出钱人名下。</text>
            <text v-else-if="payMode === 'none'" class="scope-hint">先作为项目级票据存档，之后仍可编辑补充范围。</text>
            <view v-else class="member-groups">
              <view v-for="g in payGroups" :key="g.tid" class="member-group">
                <text class="group-name">{{ g.name }}</text>
                <checkbox-group class="check-grid" @change="onNamesChange">
                  <label v-for="m in g.members" :key="m.id" class="check-item">
                    <checkbox :value="m.name" :checked="payNames.indexOf(m.name) >= 0" color="#2563eb" />
                    <text>{{ m.name }}</text>
                  </label>
                </checkbox-group>
              </view>
              <text v-if="!members.length" class="scope-hint">项目还没有名单成员，可先返回添加队员。</text>
            </view>
          </view>

          <view v-if="cat === 'prop' && form['是否日常家用'] === '是'" class="tip-warn">
            日常/家用物品请在保存后上传「项目使用图」，证明用于本次比赛。
          </view>

          <view class="slot-note">
            <text v-for="s in slots" :key="s.key" class="slot-chip">{{ s.label }}</text>
          </view>
        </template>
      </scroll-view>

      <view class="sheet-actions">
        <button class="btn btn-ghost sheet-btn" @click="$emit('close')">取消</button>
        <button v-if="cat" class="btn btn-primary sheet-btn" :disabled="saving || !cat" @click="save">
          {{ saving ? '保存中…' : (mode === 'create' ? '保存并去传附件' : '保存修改') }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { api } from '../../../../utils/api.js';
import { AI_UI_ENABLED } from '../../../../utils/features.js';
import { toast } from '../../../../utils/guard.js';
import { chooseInvoiceFile } from '../../../../utils/upload.js';
import { displayName } from '../../../utils/displayName.js';
import auth from '../../../../utils/auth.js';
import { CATEGORIES, fieldsForCategory, slotsForCategory } from '../../../utils/expenseMeta.js';
import StatusPill from '../../../../components/StatusPill.vue';

const props = defineProps({
  mode: { type: String, default: 'create' },
  row: { type: Object, default: null },
  teamId: { type: Number, default: 0 },
  teams: { type: Array, default: () => [] },
  members: { type: Array, default: () => [] },
  me: { type: Object, default: () => ({ role: 'guest' }) },
  code: { type: String, required: true },
  categories: { type: Array, default: () => CATEGORIES },
  initialCat: { type: String, default: '' },
  prefill: { type: Object, default: null },
});
const emit = defineEmits(['close', 'saved', 'claim-lost']);

const isOwner = computed(() => props.me.role === 'owner');
const isMember = computed(() => props.me.role === 'member');
const isProj = computed(() => (props.mode === 'create' ? Number(props.teamId) === 0 : props.row && props.row.team_id == null));
const selectedTeamId = computed(() => (props.mode === 'edit' ? props.row?.team_id : props.teamId));
const teamName = computed(() => {
  const name = props.teams.find((t) => Number(t.id) === Number(selectedTeamId.value))?.name || '当前队伍';
  return String(name).endsWith('队') ? String(name) : String(name) + '队';
});
const cat = ref(props.mode === 'create' ? (props.initialCat || '') : (props.row?.category || ''));
const projectCategories = computed(() => props.categories?.length ? props.categories : CATEGORIES);
const meta = computed(() => projectCategories.value.find((c) => c.key === cat.value) || null);
const fields = computed(() => fieldsForCategory(meta.value));
const slots = computed(() => slotsForCategory(meta.value));
const teamCats = computed(() => projectCategories.value.filter((c) => c.key !== 'misc'));
const catOptions = computed(() => (isProj.value ? projectCategories.value : teamCats.value));
const roster = computed(() => props.members.filter((m) => Number(m.team_id) === Number(selectedTeamId.value)));

const form = reactive({});
const ownerName = ref('');
const ownerIndex = ref(0);
const unified = ref(isProj.value);
const payMode = ref(isProj.value ? 'proj' : 'team');
const payNames = ref([]);
const visionBusy = ref(false);
const visionExtra = ref([]);
const saving = ref(false);
const today = new Date().toISOString().slice(0, 10);

const selfName = computed(() => displayName(auth.user));
const ownerOptions = computed(() => {
  const out = [];
  const add = (name) => {
    const v = String(name || '').trim();
    if (v && !out.some((x) => x === v)) out.push(v);
  };
  if (isProj.value) {
    if (selfName.value) add(selfName.value);
    props.members.forEach((m) => add(m.name));
  } else {
    roster.value.forEach((m) => add(m.name));
    if (cat.value === 'prop' && isOwner.value && !unified.value) out.push('队伍');
  }
  if (props.mode === 'edit' && props.row?.owner_name) add(props.row.owner_name);
  return out;
});
const ownerLabels = computed(() => ownerOptions.value);

const renderFields = computed(() => {
  if (!unified.value) return fields.value.filter((f) => f.type !== 'multi');
  return fields.value.filter((f) =>
    f.type === 'money' || f.type === 'yn' || (f.type === 'textarea' && f.key === '备注') ||
    (cat.value === 'misc' && f.type === 'text'));
});

const payGroups = computed(() => {
  const byTeam = new Map();
  for (const m of props.members) {
    if (!byTeam.has(m.team_id)) byTeam.set(m.team_id, []);
    byTeam.get(m.team_id).push(m);
  }
  return [...byTeam.entries()].map(([tid, members]) => ({
    tid,
    name: teamLabel(props.teams.find((t) => Number(t.id) === Number(tid))?.name || '未知队伍'),
    members,
  }));
});

function teamLabel(name) {
  const value = String(name || '');
  return value.endsWith('队') ? value : value + '队';
}

function defaultOwner() {
  if (isMember.value) return props.me.member?.name || '';
  if (props.mode === 'edit') return props.row?.owner_name || ownerOptions.value[0] || '';
  return ownerOptions.value[0] || '';
}

function syncOwnerIndex() {
  const i = ownerOptions.value.indexOf(ownerName.value);
  ownerIndex.value = i >= 0 ? i : 0;
  if (i < 0 && ownerOptions.value.length) ownerName.value = ownerOptions.value[0];
}

function initForm() {
  visionExtra.value = [];
  Object.keys(form).forEach((k) => delete form[k]);
  if (!cat.value) return;
  for (const f of fields.value) {
    if (f.type === 'multi') continue;
    const old = props.mode === 'edit' ? props.row?.data?.[f.key] : '';
    form[f.key] = f.type === 'money' ? (old == null ? '' : String(old)) : String(old || '');
  }
  const scope = String((props.mode === 'edit' ? props.row?.data?.['统一支付范围'] : '') || '').trim();
  unified.value = isProj.value || !!scope;
  if (scope === '全体成员') payMode.value = 'proj';
  else if (scope === '全部成员') payMode.value = 'team';
  else if (scope) {
    payMode.value = 'custom';
    payNames.value = scope.split(/[、,，\s]+/).map((x) => x.trim()).filter(Boolean);
  } else if (isProj.value) {
    payMode.value = props.mode === 'create' && cat.value !== 'misc' ? 'proj' : (props.mode === 'create' ? 'custom' : 'none');
    payNames.value = [];
  } else {
    payMode.value = 'team';
    payNames.value = [];
  }
  ownerName.value = defaultOwner();
  syncOwnerIndex();
  if (cat.value === 'prop' && isMember.value) form['购买人'] = ownerName.value;
  if (props.prefill && props.prefill.fields) mergeVision(props.prefill.fields);
  if (props.prefill && props.prefill.extra) visionExtra.value = props.prefill.extra;
}

function selectCat(key) {
  cat.value = key;
  initForm();
}

function setUnified(v) {
  unified.value = v;
  if (!v) payMode.value = 'team';
  if (cat.value === 'prop') initPropBuyer();
}

function initPropBuyer() {
  if (cat.value !== 'prop') return;
  if (isMember.value) form['购买人'] = ownerName.value;
  else if (!form['购买人']) form['购买人'] = ownerName.value;
}

function onOwnerChange(e) {
  const i = Number(e.detail.value || 0);
  ownerName.value = ownerOptions.value[i] || '';
  ownerIndex.value = i;
  if (cat.value === 'prop' && (!form['购买人'] || props.mode === 'create')) form['购买人'] = ownerName.value;
}

function onDate(f, e) {
  form[f.key] = e.detail.value;
}

function onNamesChange(e) {
  payNames.value = e.detail.value || [];
}

function isLocked(f) {
  return f.key === '购买人' && isMember.value;
}

function scopeText() {
  if (payMode.value === 'proj') return '全体成员';
  if (payMode.value === 'team') return '全部成员';
  if (payMode.value === 'none') return '';
  return payNames.value.map((x) => String(x).trim()).filter(Boolean).join('、');
}

function mergeVision(fieldsIn) {
  const changed = [];
  for (const f of renderFields.value) {
    const v = fieldsIn[f.key];
    if (v === '' || v === undefined || v === null) continue;
    const next = f.type === 'money' ? String(Number(v)) : String(v);
    if (String(form[f.key] ?? '') !== next) {
      form[f.key] = next;
      changed.push(f.label);
    }
  }
  if (changed.length) toast('识别预填了：' + changed.join('、') + '，请核对后保存');
  return changed;
}

async function recognizeFile() {
  if (!AI_UI_ENABLED) return;
  if (!cat.value || visionBusy.value || saving.value) return;
  try {
    const file = await chooseInvoiceFile();
    visionBusy.value = true;
    const res = await api.expenseVisionUpload(props.code, cat.value, file.filePath);
    mergeVision(res.fields || {});
    visionExtra.value = res.extra || [];
    for (const w of res.warnings || []) toast(w);
  } catch (e) {
    if (e && e.errMsg && String(e.errMsg).indexOf('cancel') >= 0) return;
    if (/认领|身份/.test(e.message || '')) emit('claim-lost');
    if (e.hint) uni.showModal({ title: e.message || '识别失败', content: e.hint, showCancel: false });
  } finally {
    visionBusy.value = false;
  }
}

async function save() {
  if (!cat.value) return toast('请先选择费用类别');
  if (unified.value && !isProj.value && !scopeText()) return toast('统一支付需选择涵盖范围');
  if (!isMember.value && !ownerName.value) return toast('请选择出钱人 / 归属');

  const data = {};
  for (const f of renderFields.value) {
    let v = form[f.key];
    if (f.type === 'money') v = v === '' || v == null ? '' : Number(v);
    else v = String(v ?? '').trim();
    data[f.key] = v;
  }
  data['统一支付范围'] = unified.value ? scopeText() : '';
  if (cat.value === 'prop' && !data['购买人']) data['购买人'] = ownerName.value;
  if (cat.value === 'prop' && isMember.value) data['购买人'] = ownerName.value;

  saving.value = true;
  try {
    let res;
    if (props.mode === 'create') {
      res = isProj.value
        ? await api.expenseRowProjCreate(props.code, cat.value, data, ownerName.value)
        : await api.expenseRowCreate(props.code, selectedTeamId.value, cat.value, data, ownerName.value);
    } else {
      res = await api.expenseRowUpdate(props.code, props.row.id, { data });
    }
    for (const w of res.warnings || []) toast(w);
    if (cat.value === 'prop' && data['是否日常家用'] === '是') toast('请记得上传项目使用图');
    toast(props.mode === 'create' ? '记录已添加，请按需上传附件' : '记录已保存', 'success');
    emit('saved');
  } catch (e) {
    if (/认领|身份/.test(e.message || '')) emit('claim-lost');
  } finally {
    saving.value = false;
  }
}

initForm();
</script>

<style lang="scss" scoped>
.sheet-mask { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.48); z-index: 200; display: flex; align-items: flex-end; }
.sheet { width: 100%; max-height: 92vh; background: #fff; border-radius: 28rpx 28rpx 0 0; display: flex; flex-direction: column; overflow: hidden; }
.sheet-head { display: flex; justify-content: space-between; align-items: flex-start; padding: 28rpx 30rpx 18rpx; border-bottom: 1rpx solid #e2e8f0; }
.sheet-title { display: block; font-size: 32rpx; font-weight: 800; color: #0f172a; }
.sheet-sub { display: block; margin-top: 4rpx; font-size: 22rpx; color: #64748b; }
.sheet-close { font-size: 48rpx; line-height: 1; color: #94a3b8; padding: 0 4rpx; }
.sheet-body { flex: 1; max-height: calc(92vh - 190rpx); padding: 22rpx 28rpx calc(32rpx + env(safe-area-inset-bottom)); box-sizing: border-box; }
.sheet-actions { display: flex; gap: 18rpx; padding: 16rpx 30rpx calc(16rpx + env(safe-area-inset-bottom)); border-top: 1rpx solid #e2e8f0; background: #fff; }
.sheet-btn { flex: 1; height: 88rpx; font-size: 29rpx; }
.cat-pick { display: flex; flex-direction: column; gap: 18rpx; }
.hint-line { color: #64748b; font-size: 23rpx; line-height: 1.65; }
.chip-wrap { display: flex; flex-wrap: wrap; gap: 14rpx; }
.pick-chip { display: inline-flex; align-items: center; justify-content: center; min-height: 68rpx; box-sizing: border-box; padding: 10rpx 20rpx; border-radius: 14rpx; background: #f1f5f9; color: #475569; font-size: 25rpx; border: 1rpx solid transparent; }
.pick-chip.on { background: #eff6ff; border-color: #2563eb; color: #1d4ed8; font-weight: 700; }
.context-box { background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 18rpx; padding: 20rpx; }
.context-title { font-size: 28rpx; font-weight: 800; color: #1e293b; }
.context-tag { margin-left: 12rpx; color: #64748b; background: #f1f5f9; border-radius: 8rpx; padding: 2rpx 10rpx; font-size: 20rpx; }
.context-line { display: block; color: #64748b; font-size: 22rpx; margin-top: 10rpx; }
.picker-box { margin-top: 8rpx; min-height: 84rpx; display: flex; align-items: center; justify-content: space-between; background: #fff; border: 1rpx solid #cbd5e1; border-radius: 12rpx; padding: 0 20rpx; font-size: 28rpx; color: #1e293b; box-sizing: border-box; }
.caret { color: #94a3b8; }
.locked-value { margin-top: 8rpx; color: #1e293b; font-size: 26rpx; font-weight: 700; }
.mode-row { display: flex; align-items: center; gap: 20rpx; margin-top: 18rpx; }
.segment { display: inline-flex; background: #e2e8f0; border-radius: 12rpx; padding: 4rpx; }
.seg-item { padding: 10rpx 18rpx; border-radius: 9rpx; color: #64748b; font-size: 23rpx; }
.seg-item.on { background: #fff; color: #1d4ed8; font-weight: 700; box-shadow: 0 2rpx 6rpx rgba(15, 23, 42, 0.08); }
.pay-tip { margin-top: 16rpx; padding: 14rpx 18rpx; border-radius: 12rpx; background: #fffbeb; border: 1rpx dashed #fcd34d; color: #92400e; font-size: 22rpx; line-height: 1.6; }
.vision-row { display: flex; align-items: center; gap: 16rpx; flex-wrap: wrap; margin: 20rpx 0 8rpx; }
.small-btn { margin: 0; height: 76rpx; line-height: 76rpx; border-radius: 38rpx; padding: 0 24rpx; background: #eff6ff; color: #2563eb; font-size: 25rpx; }
.vision-tip { color: #94a3b8; font-size: 21rpx; }
.extra-wrap { display: flex; flex-wrap: wrap; gap: 8rpx; margin: 8rpx 0; }
.extra-chip { background: #f1f5f9; color: #475569; border-radius: 8rpx; padding: 4rpx 10rpx; font-size: 21rpx; }
.form-list { margin-top: 14rpx; }
.field-row { padding: 14rpx 0; border-bottom: 1rpx solid #f1f5f9; }
.field-label { display: block; color: #475569; font-size: 23rpx; font-weight: 600; margin-bottom: 8rpx; }
.field-input, .field-textarea { width: 100%; box-sizing: border-box; background: #f8fafc; border: 1rpx solid #e2e8f0; border-radius: 12rpx; padding: 0 20rpx; color: #1e293b; font-size: 29rpx; }
.field-input { height: 88rpx; }
.field-textarea { min-height: 140rpx; padding-top: 18rpx; padding-bottom: 18rpx; }
.scope-box { margin-top: 20rpx; padding: 18rpx; border: 1rpx dashed #cbd5e1; border-radius: 16rpx; }
.scope-hint { display: block; margin-top: 12rpx; color: #64748b; font-size: 22rpx; line-height: 1.6; }
.member-groups { margin-top: 12rpx; }
.member-group { margin-top: 14rpx; }
.group-name { display: block; color: #64748b; font-size: 22rpx; margin-bottom: 6rpx; }
.check-grid { display: flex; flex-wrap: wrap; gap: 10rpx 20rpx; }
.check-item { display: inline-flex; align-items: center; gap: 6rpx; font-size: 24rpx; color: #334155; }
.tip-warn { margin-top: 16rpx; background: #fef3c7; color: #92400e; border-radius: 12rpx; padding: 12rpx 16rpx; font-size: 22rpx; }
.slot-note { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 20rpx; }
.slot-chip { border: 1rpx dashed #cbd5e1; color: #64748b; border-radius: 9rpx; padding: 5rpx 10rpx; font-size: 21rpx; }

/* v3 expense form sheet */
.sheet-mask { background: rgba(23, 32, 51, 0.52); }
.sheet {
  max-height: 92vh;
  border: 1rpx solid #e2e7ee;
  border-bottom: 0;
  border-radius: 20rpx 20rpx 0 0;
  background: #ffffff;
}
.sheet-head { align-items: flex-start; padding: 24rpx 28rpx 16rpx; border-color: #edf0f4; }
.sheet-head-copy { min-width: 0; flex: 1; }
.sheet-title { color: #172033; font-size: 30rpx; }
.sheet-subline { display: flex; align-items: center; gap: 9rpx; margin-top: 5rpx; }
.sheet-sub { margin: 0; color: #687386; font-size: 20rpx; }
.sheet-close {
  width: 56rpx;
  height: 56rpx;
  flex: 0 0 56rpx;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #eef1f5;
  color: #4f5a6c;
  font-size: 30rpx;
  line-height: 56rpx;
}
.sheet-close::after { border: 0; }
.sheet-body { padding: 20rpx 28rpx calc(28rpx + env(safe-area-inset-bottom)); }
.sheet-actions { gap: 12rpx; padding: 14rpx 28rpx calc(14rpx + env(safe-area-inset-bottom)); border-color: #edf0f4; }
.sheet-btn { min-height: 78rpx; height: 78rpx; font-size: 25rpx; }
.cat-pick { gap: 16rpx; }
.hint-line { color: #687386; font-size: 21rpx; }
.pick-chip {
  min-height: 62rpx;
  padding: 9rpx 17rpx;
  border: 1rpx solid #dfe4eb;
  border-radius: 10rpx;
  background: #ffffff;
  color: #4f5a6c;
  font-size: 22rpx;
}
.pick-chip.on { border-color: #91ade8; background: #eaf0ff; color: #1f4eaa; }
.context-box { padding: 18rpx; border-color: #e2e7ee; border-radius: 14rpx; background: #f6f8fb; }
.context-title { color: #172033; font-size: 25rpx; }
.context-tag { border-radius: 6rpx; background: #eef1f5; color: #586376; font-size: 18rpx; }
.context-line { margin-top: 9rpx; color: #687386; font-size: 20rpx; }
.picker-box { min-height: 76rpx; border-color: #dfe4eb; border-radius: 10rpx; background: #ffffff; font-size: 24rpx; }
.locked-value { color: #172033; font-size: 24rpx; }
.segment { border-radius: 10rpx; background: #e8ecf2; }
.seg-item { padding: 9rpx 16rpx; border-radius: 8rpx; font-size: 21rpx; }
.pay-tip { padding: 12rpx 15rpx; border-radius: 9rpx; border-color: #ead7bd; background: #fff8ec; color: #8a5b0a; font-size: 20rpx; }
.vision-row { gap: 12rpx; margin-top: 16rpx; }
.small-btn {
  height: 66rpx;
  min-height: 66rpx;
  margin: 0;
  padding: 0 20rpx;
  border: 1rpx solid #cde5dd;
  border-radius: 10rpx;
  background: #e8f4f0;
  color: #126b58;
  font-size: 21rpx;
  line-height: 66rpx;
}
.vision-tip { color: #8a94a3; font-size: 19rpx; }
.extra-chip { border-radius: 7rpx; background: #eef1f5; color: #4f5a6c; font-size: 18rpx; }
.form-list { margin-top: 12rpx; }
.field-row { padding: 13rpx 0; border-color: #edf0f4; }
.field-label { color: #4f5a6c; font-size: 21rpx; font-weight: 650; }
.field-input, .field-textarea { border-color: #e2e7ee; border-radius: 10rpx; background: #f6f8fb; color: #172033; font-size: 24rpx; }
.field-input { height: 80rpx; }
.field-textarea { min-height: 124rpx; }
.scope-box { padding: 16rpx; border-color: #dfe4eb; border-radius: 12rpx; }
.scope-hint { font-size: 20rpx; color: #687386; }
.slot-chip { border-radius: 7rpx; border-color: #dfe4eb; color: #687386; font-size: 18rpx; }
</style>
