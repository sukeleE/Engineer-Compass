<script setup>
// 报销记录录入/编辑弹窗：按 FIELDS 元数据生成表单
// 成员态（2026-09-06 收紧）：新增/编辑一律只限自己名下 —— 队行与项目级行统一口径：
//   出钱人固定本人、无下拉，服务端强制（空默认自己、填他人 403）；他人已填的行在前端即不提供入口
// owner：可挑选名单成员或"队伍"（公用耗材），全权代录/纠错
// money→el-input-number(precision2) yn→三态 radio  textarea→textarea
// 2026-09-03 下午：帮付三字段已全部删除（无 yn 联动字段）；prop「是否日常家用=是」仍有使用图软提示
import { reactive, ref, computed, watch, nextTick } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Camera, CircleAlert } from '@lucide/vue';
import { api } from '../../api.js';
import auth from '../../auth.js'; // 负责人本人显示名（全项目统一支付可填"负责人本人"）
import { displayName } from '../../utils/displayName.js';
import { CATEGORIES, fieldsForCategory, slotsForCategory } from '../../utils/expenseMeta.js';

const props = defineProps({
  modelValue: Boolean, mode: String, row: Object, teamId: Number, teams: Array,
  members: Array, code: String, me: Object, // {role, member}
  categories: { type: Array, default: () => CATEGORIES },
  initialCat: String, // 新增时预选类别（类别块"＋添加"直达本类；编辑沿用 row.category）
  prefill: Object, // 图片🔍识别后打开编辑：{fields,extra} 在 initForm 末尾合入当前渲染字段（人工核对后保存；只读识别不落库）
});
const emit = defineEmits(['update:modelValue', 'saved', 'claim-lost']);

const isOwner = computed(() => props.me?.role === 'owner');
const myMember = computed(() => props.me?.member || null);
const isMember = () => !!myMember.value && !isOwner.value; // 成员态（先于 initForm 使用，故放这里）

// 分类（新增时可先选；编辑继承 row.category）
const cat = ref(props.mode === 'create' ? (props.initialCat || '') : props.row.category);
const categoryConfig = computed(() => props.categories.find((x) => x.key === cat.value) || null);
const fields = computed(() => (cat.value ? fieldsForCategory(categoryConfig.value) : []));
const slots = computed(() => (cat.value ? slotsForCategory(categoryConfig.value) : []));
const meta = computed(() => categoryConfig.value);
const teamSel = ref(props.mode === 'create' ? props.teamId : props.row.team_id);
const teamName = computed(() => props.teams?.find((t) => t.id === teamSel.value)?.name || '');
// 出钱人/归属（新增时挑选；编辑冻结不可改）：负责人 = 名单成员 / prop 公用"队伍"；
// 成员 = 恒为本人（认领名；弹窗无下拉 —— 服务端强制归属=自己兜底）
const ownerSel = ref('');
const roster = computed(() => (props.members || []).filter((m) => m.team_id === teamSel.value));

// —— 全项目统一支付（项目级行）：create 从 teamId=0 入口进入；edit 由行 team_id 为空识别 ——
// 2026-09-04：成员也可打开本弹窗（新增自己名下/编辑自己名下行）；出钱人=本人，服务端强制无下拉；
// 范围不必全体：可勾选子集（跨队可）或留空 —— 详见下方 pay-zone 项目级分支
const isProjPay = computed(() => props.mode === 'create' ? Number(props.teamId) === 0
  : !!(props.row && props.row.team_id == null));
// 负责人本人显示名：真名（昵称）；服务端对真名/昵称/用户名/组合名任一命中均视为本人（跨队名单外的兜底出钱人）
const selfName = () => displayName(auth.user);

// —— 统一支付/项目级记录（2026-09-03）：一人垫付多人/全队/整个项目的一笔费用；⑥零散票据=一张
//    可能含多人/跨队成员的票据文件（该类别仅项目级区可选，队行服务端 400 兜底）——
// 行归属=出钱人（与垫付统计口径一致）；「统一支付范围」= 文本快照说明涵盖哪些成员：
//   '全部成员' = 本队全体 · '全体成员' = 整个项目全体 · 顿号名单 = 勾选（可跨队）· 空 = 未标注（票据归档）
// 项目级（isProjPay）范围放开：不必全体 —— 可整个项目/勾选子集/留空（2026-09-03 下午）
const unified = ref(false); // 统一支付模式（create 可切换；edit 由行数据锁定；项目级行恒为 true）
const payMode = ref('team'); // team 本队全部 / proj 整个项目全部 / custom 勾选（可跨队）/ none 留空（仅项目级）
const payNames = ref([]); // 范围 = 勾选的成员名
const canSwitchMode = computed(() => props.mode === 'create');
const scopeText = () => payMode.value === 'proj' ? '全体成员'
  : payMode.value === 'team' ? '全部成员'
    : payMode.value === 'none' ? ''
      : payNames.value.map((s) => String(s).trim()).filter(Boolean).join('、');
// 自定义勾选的候选 = 整个项目所有队伍成员（按队分组带队名，跨队垫付由此表达）
const payPool = computed(() => {
  const byT = new Map();
  for (const m of props.members || []) {
    if (!byT.has(m.team_id)) byT.set(m.team_id, []);
    byT.get(m.team_id).push(m);
  }
  return [...byT.entries()].map(([tid, ms]) => ({
    tid,
    tname: String((props.teams || []).find((t) => t.id === tid)?.name || ''),
    ms,
  }));
});
const hasName = (n) => payNames.value.includes(String(n));
function toggleName(n, on) {
  const i = payNames.value.indexOf(String(n));
  if (on && i < 0) payNames.value.push(String(n));
  else if (!on && i >= 0) payNames.value.splice(i, 1);
}
// 统一支付/项目级行只展示通用字段：金额 / 备注（+ prop 日常家用 yn）；⑥零散票据另带「票据名称」text
// —— 一次集体垫付没有个体明细
const payFields = computed(() => (fields.value || []).filter((f) =>
  f.type === 'money' || f.type === 'yn' || (f.type === 'textarea' && f.key === '备注') ||
  (cat.value === 'misc' && f.type === 'text')));
// 单人行隐藏 meta 的 multi 键（范围区在统一支付模式单独渲染）
const renderFields = computed(() =>
  unified.value ? payFields.value : (fields.value || []).filter((f) => f.type !== 'multi'));

const form = reactive({});
const saving = ref(false);

// ---- 票据图片识别（2026-09-10）：弹窗内「传图识别预填」+ 行卡片🔍识别带 prefill 进编辑 ——
//   识别结果只合入「当前渲染的表单字段」（renderFields 白名单）：
//   统一支付/项目级态只渲染 金额/yn/备注（misc+票据名称）—— 其余键本态保存时本就会被服务端丢弃，填了也白填
const visBusy = ref(false);
const visInput = ref(null);
const visExtra = ref([]); // 票面参考信息（乘车人/发票号码等）：只读 chip，绝不写入表单
const mergeVision = (fields) => {
  const changed = [];
  for (const f of renderFields.value) {
    const v = fields?.[f.key];
    if (v === '' || v === undefined || v === null) continue;
    const nv = f.type === 'money' ? Number(v) : String(v);
    if (String(form[f.key] ?? '') !== String(nv)) {
      form[f.key] = nv;
      changed.push(f.label);
    }
  }
  return changed;
};
function pickVis() { if (!visBusy.value && !saving.value) visInput.value?.click(); }
// 客户端压缩：超 1600px 或 >4MB 的图压到 jpeg(0.85) 再传（视觉走 base64，控制体积；白底垫底防透明 png 变黑）
const visMax = 1600;
function compressImg(file) {
  return new Promise((resolve) => {
    if (!(file.type || '').startsWith('image/')) return resolve(file); // 非图片由后端 400 兜底
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        if (img.naturalWidth <= visMax && img.naturalHeight <= visMax && file.size <= 4 * 1024 * 1024) {
          URL.revokeObjectURL(url);
          return resolve(file); // 已合规：原图直传保真
        }
        const sc = Math.min(1, visMax / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round((img.naturalWidth || 1) * sc));
        c.height = Math.max(1, Math.round((img.naturalHeight || 1) * sc));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((blob) => {
          URL.revokeObjectURL(url);
          resolve(blob && blob.size
            ? new File([blob], `${(file.name || '票据').replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' })
            : file);
        }, 'image/jpeg', 0.85);
      } catch { URL.revokeObjectURL(url); resolve(file); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}
async function onVisionFile(e) {
  const file = e.target.files?.[0];
  if (e.target) e.target.value = '';
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) return ElMessage.error('附件过大（单文件 ≤25MB）');
  if (visBusy.value) return;
  visBusy.value = true;
  try {
    const img = await compressImg(file);
    const res = await api.expenseVisionUpload(props.code, cat.value, img);
    const changed = mergeVision(res.fields || {});
    visExtra.value = res.extra || [];
    // 识别过程提示（如「扫描件 PDF 已转图，本次仅识别前 N 页」）—— 服务端 warnings 此前从未展示，必须接上
    for (const w of res.warnings || []) ElMessage.warning(w);
    if (changed.length) {
      await nextTick();
      ElMessage.warning(`识别预填了：${changed.join('、')} —— 请对照票据核对后保存`);
    } else if (Object.keys(res.fields || {}).length) {
      ElMessage.info('识别结果与已填内容一致，可直接核对保存');
    } else {
      ElMessage.info('未识别到可回填的字段（票据不完整/图片模糊？）—— 可先手动填写');
    }
  } catch (err) {
    if (/认领|身份/.test(err.message)) { api.expenseClearClaim(props.code); emit('claim-lost'); }
    // 带可操作指引的错误（如 PDF 字体未嵌入：截图识别/打印另存）用弹窗，长文案不自动消失
    if (err.hint) ElMessageBox.alert(err.hint, err.message, { type: 'error', confirmButtonText: '我知道了' });
    else ElMessage.error(err.message);
  } finally {
    visBusy.value = false;
  }
}

// date 键只接受 YYYY-MM-DD（日历控件值），存量自由文本/脏值规整为空（null 表示未选）
const normDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null);

// 初始化表单（新增=全空；编辑=回填 row.data）
function initForm() {
  visExtra.value = []; // 识别参考 chips 随表单重建清空
  for (const k of Object.keys(form)) delete form[k];
  if (!cat.value) return;
  for (const f of fields.value) {
    if (f.type === 'multi') continue; // 范围键走统一支付状态，不进表单
    const v = props.mode === 'edit' ? props.row.data?.[f.key] : '';
    form[f.key] = f.type === 'money' ? (v === '' || v === undefined || v === null ? null : v)
      : f.type === 'date' ? normDate(v)
        : String(v ?? '');
  }
  // 统一支付/范围回填（编辑按行数据锁定；新增默认单人）：'全部成员'=本队 / '全体成员'=整个项目 / 其余=勾选名单（可空）
  const sc = String((props.mode === 'edit' ? props.row.data?.['统一支付范围'] : '') || '').trim();
  unified.value = !!sc || isProjPay.value; // 项目级行必走统一支付模式；范围可留空（票据归档）
  if (sc === '全体成员') payMode.value = 'proj';
  else if (sc === '全部成员') payMode.value = 'team';
  else if (sc) { payMode.value = 'custom'; payNames.value = sc.split(/[、,，\s]+/).map((s) => s.trim()).filter(Boolean); }
  else if (isProjPay.value) {
    // 项目级新增默认：五类=整个项目全体（历史口径），⑥零散票据=勾选（多为部分成员）；编辑空范围=留空
    payMode.value = props.mode === 'create' ? (cat.value === 'misc' ? 'custom' : 'proj') : 'none';
    payNames.value = [];
  } else { payMode.value = 'team'; payNames.value = []; }
  if (props.mode === 'edit') ownerSel.value = String(props.row.owner_name);
  // 成员：恒=自己 —— 编辑能打开的本就只能是自己名下的行（父层 :editable 同口径），新增由服务端强制归属=本人
  else if (isMember()) ownerSel.value = String(myMember.value?.name || '') || roster.value[0]?.name || '';
  else if (isProjPay.value) ownerSel.value = selfName() || (props.members || [])[0]?.name || '';
  else ownerSel.value = roster.value[0]?.name || '';
  // prop 成员行「购买人」冻结且须=出钱人（成员出钱人恒=自己）→ 默认同步
  if (props.mode === 'create' && cat.value === 'prop' && isMember()) form['购买人'] = ownerSel.value;
  // 识别预填合入（prefill 仅行卡片🔍识别打开编辑时传）：只写当前渲染字段并 toast 列明改动的键，人工核对后保存
  if (props.prefill?.fields) {
    const changed = mergeVision(props.prefill.fields);
    visExtra.value = props.prefill.extra || [];
    if (changed.length) nextTick(() => ElMessage.warning(`识别预填了：${changed.join('、')} —— 请对照票据核对后保存`));
  }
}
watch(cat, initForm, { immediate: true });
watch(() => props.teamId, (t) => { if (props.mode === 'create' && t) teamSel.value = t; });
watch(teamSel, () => { if (props.mode === 'create' && isOwner.value && roster.value.length) ownerSel.value = roster.value[0].name; });

const lockField = (f) => {
  // 购买人锁定：成员 prop 行必须=本人（服务端同规则强制）；公用"队伍"行编辑也锁
  if (f.key === '购买人' && isMember()) return true;
  if (f.key === '购买人' && props.mode === 'edit' && String(props.row.owner_name) === '队伍') return true;
  return false;
};
const propPhotoTip = computed(() =>
  cat.value === 'prop' && form['是否日常家用'] === '是' && props.mode === 'edit' && !(props.row.atts || []).some((a) => a.slot === 'usagePhoto')
    ? '选了"是"（日常/家用）请记得上传「项目使用图」照片'
    : cat.value === 'prop' && form['是否日常家用'] === '是'
      ? '若属于日常/家用物品，请在录入后上传「项目使用图」照片'
      : '');

// 名称选择区（负责人 = 出钱人；统一支付出钱人必须是个人，公用"队伍"仅单人行可选）
// 全项目统一支付：出钱人 = 项目里任意队伍的成员（跨队）或负责人本人
// is_owner 条目=负责人本人的队员身份：打「负责人」标（可能是负责人在名单里的自己，出钱人首选）
const pickList = computed(() => {
  if (isProjPay.value) {
    const tname = (tid) => String((props.teams || []).find((t) => t.id === tid)?.name || '');
    const ls = (props.members || []).map((m) => ({
      v: m.name,
      label: `${m.name}（${tname(m.team_id)}队${m.isOwner ? '·负责人' : m.claimed ? '' : '·未认领'}）`,
    }));
    const me = selfName();
    if (me && !ls.some((x) => x.v === me)) ls.unshift({ v: me, label: `${me}（负责人本人）` });
    // 编辑回填的原出钱人可能已不在名单（成员改名/移出）→ 兜底展示原值
    if (ownerSel.value && !ls.some((x) => x.v === ownerSel.value)) ls.unshift({ v: ownerSel.value, label: `${ownerSel.value}（原出钱人）` });
    return ls;
  }
  const members = roster.value.map((m) => ({ v: m.name, label: `${m.name}（${m.isOwner ? '负责人·' : ''}成员${m.claimed ? '' : '·未认领'}）` }));
  if (cat.value === 'prop' && isOwner.value && !unified.value) members.unshift({ v: '队伍', label: '队伍（公用耗材，全体分摊）' });
  return members;
});

function close() { emit('update:modelValue', false); }
async function save() {
  if (!cat.value) return ElMessage.warning('先选择费用类别');
  // 队伍行统一支付必须有范围；项目级行（含⑥零散票据）范围可空（仅存档/事后补标注）
  if (unified.value && !isProjPay.value) {
    const scope = scopeText();
    if (!scope) return ElMessage.warning('统一支付需选择涵盖范围（本队全部 / 整个项目全部 / 自定义勾选）');
    if (scope.length > 200) return ElMessage.warning('成员太多放不下了：直接用「本队全部成员」或「整个项目全部成员」');
  }
  if (isOwner.value && !ownerSel.value) {
    return ElMessage.warning(isProjPay.value
      ? '出钱人不能为空：选项目里任一队伍的成员，或负责人本人'
      : '该队还没有名单成员，无法归属 —— 先关掉弹窗，点队伍右上「⚙ 管理 → ＋ 添加成员」预录姓名后再录入');
  }
  const data = {};
  for (const f of renderFields.value) {
    let v = form[f.key];
    if (f.type === 'money') v = v === null || v === undefined || v === '' ? '' : Number(v);
    else v = String(v ?? '').trim();
    data[f.key] = v;
  }
  // 范围写入（白名单键，单人行=空）；后端创建时校验包含者都是本队名单成员
  data['统一支付范围'] = unified.value ? scopeText() : '';
  // prop 购买人：成员=自己（冻结字段，服务端强制=归属）；负责人默认=归属（"队伍"公用行也在此生效）；编辑行沿用原值
  if (cat.value === 'prop') {
    if (!data.购买人) data.购买人 = ownerSel.value || '';
  }
  saving.value = true;
  try {
    let resp;
    if (props.mode === 'create') {
      // 全项目统一支付走项目级分支（后端 team_id=NULL；范围=弹窗所选：整个项目/子集/留空均收），其余=队伍行
      // 归属=所选 ownerSel：负责人=名单成员/队伍或本人；成员队行/项目级行一律固定本人（模板无下拉）
      //   → 服务端仍强制校验（他人名 403 兜底）
      resp = isProjPay.value
        ? await api.expenseRowProjCreate(props.code, cat.value, data, ownerSel.value)
        : await api.expenseRowCreate(props.code, teamSel.value, cat.value, data, ownerSel.value);
    } else {
      resp = await api.expenseRowUpdate(props.code, props.row.id, { data });
    }
    for (const w of resp.warnings || []) ElMessage.warning(w);
    if (cat.value === 'prop' && data.是否日常家用 === '是') ElMessage.warning('是日常/家用物品的话，记得上传「项目使用图」(照片)');
    close();
    emit('saved', props.mode === 'create' ? '已添加记录' : '已保存');
  } catch (e) {
    if (/认领|身份/.test(e.message)) { api.expenseClearClaim(props.code); emit('claim-lost'); }
    ElMessage.error(e.message);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <el-dialog :model-value="modelValue" :title="meta ? `${meta.num} ${meta.name || meta.zh} · ${props.mode === 'create' ? '录入' : '修改'}` : '录入记录'"
             width="min(94vw, 560px)" destroy-on-close @update:model-value="close" append-to-body>
    <template v-if="props.mode === 'create' && !cat">
      <!-- 第一步：选类别（队伍行五类；项目级区含 ⑥零散票据） -->
      <p style="margin:4px 0 10px">{{ isProjPay ? '选择费用类别（全项目统一支付 · 项目级，不属任何队伍；⑥零散票据也在这里）' : `选择费用类别（${teamName}队）` }}</p>
      <div class="cat-pick">
        <el-tag v-for="c in (isProjPay ? props.categories : props.categories.filter((x) => x.key !== 'misc'))" :key="c.key"
                class="cp" @click="cat = c.key" size="large">
          {{ c.num }} {{ c.name || c.zh }}
        </el-tag>
      </div>
      <p class="dim">附件要求：发票 PDF / 发票查验 / 付款凭证截图等按类别不同，录入后在上传区逐个添加</p>
    </template>

    <template v-else>
      <div v-if="isOwner && !roster.length && cat !== 'prop' && !isProjPay" class="tip-warn" style="margin-bottom:8px">
        <CircleAlert :size="14" />该队名单为空：归属选不出成员 —— 先取消，进队伍「管理 → 添加成员」预录姓名；公用物品类（⑤耗材道具）可归属“队伍”代录
      </div>
      <p class="dim line">
        <!-- 全项目统一支付：区块名；出钱人 = 负责人任选（跨队/本人）/ 成员固定自己本人（服务端强制） -->
        <template v-if="isProjPay">
          区块：<b>全项目统一支付</b><el-tag size="small" type="warning" effect="plain" style="margin:0 4px">不属任何队伍 · 涵盖整个项目</el-tag>
          <template v-if="isOwner">
            · 出钱人：
            <el-select v-model="ownerSel" size="small" style="width: 200px" :disabled="props.mode === 'edit'">
              <el-option v-for="o in pickList" :key="o.v" :label="o.label" :value="o.v" />
            </el-select>
          </template>
          <template v-else>
            <!-- 成员新增/编辑项目级行：出钱人无下拉，恒为认领的本人（服务端强制；能打开=自己名下） -->
            · 出钱人：<b>{{ ownerSel }}</b><el-tag size="small" style="margin-left:6px">本人</el-tag>
            <el-tag v-if="props.mode === 'create'" type="info" size="small" style="margin-left:6px">项目级区只能记自己名下（他人的开销找负责人代录）</el-tag>
            <el-tag v-else type="info" size="small" style="margin-left:6px">归属不可改</el-tag>
          </template>
        </template>
        <template v-else>
          队伍：<b>{{ teamName }}</b>
          <!-- 成员新增/编辑：出钱人恒=本人、无下拉 —— 新增由服务端强制归属=自己；编辑能打开必是自己名下行 -->
          <template v-if="isMember()">
            · 出钱人：<b>{{ ownerSel }}</b><el-tag size="small" style="margin-left:6px">本人</el-tag>
            <el-tag v-if="props.mode === 'create'" type="info" size="small" style="margin-left:6px">只能记自己名下（他人开销/公用请找负责人代录）</el-tag>
            <el-tag v-else type="info" size="small" style="margin-left:6px">归属不可改</el-tag>
          </template>
          <template v-else>
            · 归属（出钱人）：
            <el-select v-model="ownerSel" size="small" style="width: 180px" :disabled="props.mode === 'edit'">
              <el-option v-for="o in pickList" :key="o.v" :label="o.label" :value="o.v" />
            </el-select>
          </template>
        </template>
        <template v-if="props.mode === 'edit'"> · 类别：{{ meta.name || meta.zh }}<el-tag type="info" size="small" style="margin-left:6px">类别不可改</el-tag></template>
      </p>

      <!-- 录入方式：单人记录 / 统一支付（一人为多人/全部垫付）；全项目统一支付区块固定=统一支付 -->
      <div v-if="!isProjPay && canSwitchMode" class="mode-bar">
        <el-radio-group v-model="unified" size="small">
          <el-radio-button :value="false">单人记录</el-radio-button>
          <el-radio-button :value="true">统一支付（一人为多人/全部垫付）</el-radio-button>
        </el-radio-group>
      </div>
      <div v-else class="mode-bar mode-locked">
        <template v-if="isProjPay">
          录入方式：
          <el-tag size="small" type="warning" effect="plain">{{ meta?.key === 'misc' ? '⑥ 零散票据 · 项目级存档' : '全项目统一支付 · 项目级垫付' }}</el-tag>
          <span class="dim">类别创建后不可改；涵盖的人可在下方勾选（⑥零散票据也可先留空）</span>
        </template>
        <template v-else>
          录入方式：
          <el-tag size="small" :type="unified ? 'warning' : 'info'" effect="plain">
            {{ unified ? '统一支付（一人为多人垫付）' : '单人记录' }}
          </el-tag>
          <span class="dim">类别与录入方式创建后不可改</span>
        </template>
      </div>
      <p v-if="unified" class="pay-tip">
        <template v-if="isProjPay">
          <template v-if="meta?.key === 'misc'">
            ⑥零散票据：把<b>一张可能含多人/跨队成员</b>的票据文件放这儿（如几张打车票、一次代缴的报名费）——「票据名称」写清这张票是什么，下方勾选涵盖的人（可跨队）；暂不确定可先留空，只作存档。
          </template>
          <template v-else>
            全项目统一支付：出钱人（{{ props.mode === 'create' ? ownerSel || '待选' : ownerSel }}）为下方所选范围内的人垫付一笔「{{ meta?.name || meta?.zh }}」——金额=这一笔合计，统计记出钱人名下；发票/凭证按类别传一份即可。
          </template>
        </template>
        <template v-else>
          统一支付：{{ isOwner ? '所选出钱人' : '你' }}为范围内的人垫付一笔「{{ meta?.name || meta?.zh }}」——范围可勾选多人、其他队伍的成员，或直接选整个项目；金额=这一笔合计，统计记出钱人名下，发票/凭证按类别传一份即可。
        </template>
      </p>

      <!-- 传图识别预填（2026-09-10）：拍照/传票据文件识别当前类别票据 → 回填表单字段（只读识别不落库，保存前人工核对）。
           图片与 PDF 均可（PDF 有文字层走文本模型、扫描件自动转图，用户无需区分）；
           出钱人/涵盖范围/购买人/备注 永不被自动改；看不清宁可不填 -->
      <div v-if="!meta || meta.schema === 'builtin'" class="vis-row">
        <el-button size="small" plain :loading="visBusy" :disabled="saving || visBusy" @click="pickVis"><Camera :size="14" />传图/PDF 识别预填</el-button>
        <span class="dim">识别{{ meta?.name || meta?.zh || '票据' }}图片或电子发票 PDF 自动填本类别字段 —— 保存前请核对票面</span>
        <input ref="visInput" v-show="false" type="file" accept="image/*,.pdf" @change="onVisionFile" />
        <el-tag v-for="x in visExtra" :key="x.k" size="small" type="info" effect="plain"
                :title="'票面参考信息（只读展示，不写入表单）'">{{ x.k }}：{{ x.v }}</el-tag>
      </div>

      <el-form label-width="110px" label-position="left" size="default" @submit.prevent>
        <el-form-item v-for="f in renderFields" :key="f.key" :label="f.label">
          <el-input-number v-if="f.type === 'money'" v-model="form[f.key]" :precision="2" :min="0" :controls="false"
                           placeholder="金额，单位元" style="width:100%" />
          <el-date-picker v-else-if="f.type === 'date'" v-model="form[f.key]" type="date"
                          value-format="YYYY-MM-DD" format="YYYY-MM-DD" style="width:100%"
                          clearable :placeholder="f.placeholder || '点击日历选择日期'" :disabled="lockField(f)" />
          <el-radio-group v-else-if="f.type === 'yn'" v-model="form[f.key]" :disabled="lockField(f)">
            <el-radio-button value="">不涉及</el-radio-button>
            <el-radio-button value="是">是</el-radio-button>
            <el-radio-button value="否">否</el-radio-button>
          </el-radio-group>
          <el-input v-else-if="f.type === 'textarea'" v-model="form[f.key]" type="textarea" :rows="2"
                    maxlength="200" show-word-limit :disabled="lockField(f)" :placeholder="f.placeholder || ''" />
          <el-input v-else v-model="form[f.key]" :maxlength="f.max || 40" :disabled="lockField(f)" :placeholder="f.placeholder || ''" />
        </el-form-item>
      </el-form>

      <!-- 统一支付：本次涵盖范围（本队全部 / 整个项目全部 / 自定义勾选·可跨队）；项目级行=整个项目/勾选/留空 -->
      <div v-if="unified" class="pay-zone">
        <template v-if="isProjPay">
          <div class="pay-row">
            <span class="pay-lb">涵盖的人</span>
            <el-radio-group v-model="payMode" size="small" :disabled="saving">
              <el-radio-button value="proj">整个项目全部（{{ (props.members || []).length }} 人）</el-radio-button>
              <el-radio-button value="custom">自定义勾选（可跨队）</el-radio-button>
              <el-radio-button value="none">暂不选（仅存档）</el-radio-button>
            </el-radio-group>
          </div>
          <template v-if="payMode === 'proj'">
            <p class="pay-hint">将涵盖整个项目的全体成员（{{ payPool.map((g) => `${g.tname}队 ${g.ms.length} 人`).join('、') }}）—— 一人统一缴纳全项目费用时选这项</p>
          </template>
          <template v-else-if="payMode === 'none'">
            <p class="pay-hint">先不标注涵盖的人 —— 记录只作存档；之后想补范围可再点「编辑」</p>
          </template>
          <div v-else class="pay-names">
            <template v-for="g in payPool" :key="g.tid">
              <div class="pay-grp">{{ g.tname }}队</div>
              <div class="pay-line">
                <el-checkbox v-for="m in g.ms" :key="m.id" :model-value="hasName(m.name)" :disabled="saving"
                             @change="toggleName(m.name, $event)">
                  {{ m.name }}<i v-if="m.isOwner" class="pay-uncl">（负责人）</i><i v-else-if="!m.claimed" class="pay-uncl">（未认领）</i>
                </el-checkbox>
              </div>
            </template>
            <p v-if="!payPool.length" class="pay-hint">项目还没有任何名单成员 —— 可先在队伍「管理 → 添加成员」预录后回来勾选，或选「暂不选（仅存档）」</p>
            <p v-else-if="!payNames.length" class="pay-hint">{{ meta?.key === 'misc' ? '勾选这张票据涵盖的成员（可跨队勾选）' : '勾选本次垫付涵盖的成员（可跨队勾选）' }}</p>
            <p v-else class="pay-hint">已勾选：{{ payNames.join('、') }}</p>
          </div>
        </template>
        <template v-else>
          <div class="pay-row">
            <span class="pay-lb">涵盖范围</span>
            <el-radio-group v-model="payMode" size="small" :disabled="saving">
              <el-radio-button value="team" :disabled="!roster.length">本队全部（{{ roster.length }} 人）</el-radio-button>
              <el-radio-button value="proj">整个项目全部（{{ (props.members || []).length }} 人）</el-radio-button>
              <el-radio-button value="custom">自定义勾选</el-radio-button>
            </el-radio-group>
          </div>
          <template v-if="payMode === 'team'">
            <p class="pay-hint">将涵盖本队全部成员：{{ roster.map((m) => m.name).join('、') }}</p>
          </template>
          <template v-else-if="payMode === 'proj'">
            <p class="pay-hint">将涵盖整个项目的全体成员（{{ payPool.map((g) => `${g.tname}队 ${g.ms.length} 人`).join('、') }}）——报名费、全团住宿等由一人统一缴纳时选这项</p>
          </template>
        <div v-else class="pay-names">
          <template v-for="g in payPool" :key="g.tid">
            <div class="pay-grp">{{ g.tname }}队</div>
            <div class="pay-line">
              <el-checkbox v-for="m in g.ms" :key="m.id" :model-value="hasName(m.name)" :disabled="saving"
                           @change="toggleName(m.name, $event)">
                {{ m.name }}<i v-if="m.isOwner" class="pay-uncl">（负责人）</i><i v-else-if="!m.claimed" class="pay-uncl">（未认领）</i>
              </el-checkbox>
            </div>
          </template>
            <p v-if="!payPool.length" class="pay-hint">项目还没有任何名单成员 —— 先在各队「管理 → 添加成员」预录</p>
          <p v-else-if="!payNames.length" class="pay-hint">勾选本次垫付的成员（可跨队伍勾选）</p>
        </div>
        </template>
      </div>

        <div v-if="propPhotoTip" class="tip-warn"><CircleAlert :size="14" />{{ propPhotoTip }}</div>

      <template v-if="props.mode === 'create'">
        <p class="dim" style="margin-top:10px">录入后需上传：{{ slots.map((s) => s.label).join('、') }}（缺的可在卡片上补传）</p>
      </template>
      <div v-if="slots.length" class="slot-tips">
        <span v-for="s in slots" :key="s.key" class="st">{{ s.label }}</span>
      </div>
    </template>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :loading="saving" :disabled="!cat" @click="save">{{ props.mode === 'create' ? '保存并继续传附件' : '保存' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.cat-pick { display: flex; flex-wrap: wrap; gap: 8px; }
.cp { cursor: pointer; font-size: 15px; padding: 8px 14px; }
.dim { color: var(--text-2); font-size: 12px; margin: 2px 0; }
.line { display: flex; align-items: center; gap: 4px; margin-bottom: 10px; }
.tip-warn { color: #b45309; background: #fef3c7; border-radius: 6px; padding: 4px 10px; font-size: 12px; margin: 4px 0; }
.slot-tips { display: flex; flex-wrap: wrap; gap: 6px; }
.st { border: 1px dashed var(--border); border-radius: 6px; padding: 2px 8px; font-size: 12px; color: var(--text-2); }
.mode-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.mode-locked { font-size: 13px; color: var(--text); }
.pay-tip { color: #b45309; background: #fef9ec; border: 1px dashed #fcd34d; border-radius: 6px; padding: 5px 10px; font-size: 12px; margin: 0 0 8px; }
.pay-zone { border: 1px dashed var(--border); border-radius: 8px; padding: 8px 10px; margin-top: 2px; }
.pay-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pay-lb { font-size: 12px; color: var(--text-2); }
.pay-names { margin-top: 6px; }
.pay-grp { font-size: 12px; color: var(--text-2); margin: 8px 0 2px; }
.pay-grp:first-child { margin-top: 0; }
.pay-line { display: flex; flex-wrap: wrap; gap: 2px 10px; }
.pay-line .el-checkbox { margin-right: 0; height: 26px; }
.pay-names .el-checkbox { margin-right: 0; height: 26px; }
.pay-uncl { font-style: normal; color: var(--text-2); font-size: 12px; }
.pay-hint { color: var(--text-2); font-size: 12px; margin: 6px 0 0; }
.vis-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 2px 0 10px; }
</style>
