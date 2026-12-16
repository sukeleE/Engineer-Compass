<script setup>
// 报销项目工作区（/expense/:code）：
// 负责人登录=管理态 / 成员认领=只可写自己名下 / 访客=只读
// 2026-09-06：一个账户一项目只占一个名字（认领=占名，可放弃换名）；成员只能新增/改/删/传附件「自己名下」的行
//   （队伍行与全项目统一支付区同一口径，出钱人=本人）；他人已填的信息——本队队友/跨队/项目级一律只读；主体按「横向标签」切换查看
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  BarChart3, FileSpreadsheet, Package, Pencil, Plus, ReceiptText, Settings, Share2,
  TrainFront, Trash2, UserRound, UsersRound, WalletCards,
} from '@lucide/vue';
import { api } from '../api.js';
import auth from '../auth.js';
import {
  CATEGORIES, buildExpenseTemplate, expenseTemplateForm, expenseTemplateIssue,
  fieldsForCategory, moneyForCategory, slotsForCategory,
} from '../utils/expenseMeta.js';
import RowCard from './expense/RowCard.vue';
import RowFormDialog from './expense/RowFormDialog.vue';
import TemplateEditor from './expense/TemplateEditor.vue';
import WebPageHeader from './common/WebPageHeader.vue';

const route = useRoute();
const router = useRouter();

const code = ref(String(route.params.code || '').toUpperCase());
const pld = ref(null); // GET /o/:code 完整 payload
const loading = ref(false);
const errMsg = ref('');
const pageTab = ref('ledger');
const claimOpen = ref(false);
const categories = computed(() => pld.value?.categories?.length ? pld.value.categories : CATEGORIES);
const categoryOf = (key) => categories.value.find((category) => category.key === key) || null;
const amountOfRow = (row) => moneyForCategory(categoryOf(row?.category), row?.data);

// 最近进入的项目供大厅复用；进入项目成功后立即更新本机记录。
const RECENT_KEY = 'expense_recent';
function rememberProject(c, name) {
  try {
    const list = (JSON.parse(localStorage.getItem(RECENT_KEY)) || []).filter((x) => x && x.code && String(x.code) !== String(c));
    list.unshift({ code: String(c), name: String(name || c).slice(0, 40), ts: Date.now() });
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
  } catch { /* localStorage 不可用（隐私模式）则静默不记 */ }
}

const isOwner = computed(() => pld.value?.me?.role === 'owner');
const isPrimary = computed(() => !!pld.value?.me?.isPrimary);
const myMember = computed(() => pld.value?.me?.member || null); // 成员=认领条目；负责人=自己的 is_owner 条目（可能同时是队员）
const status = computed(() => pld.value?.project?.status || 'open');
const myRole = computed(() => pld.value?.me?.role || 'guest');
const teamNameOf = (id) => pld.value?.teams.find((t) => t.id === id)?.name || '';
const teamLabel = (name) => {
  const value = String(name || '');
  return value.endsWith('队') ? value : `${value}队`;
};

// ---- 数据加载 ----
// soft=true = 已在项目内的 after-change 刷新（上传/编辑/删除附件等，滚动位置要保住）：
//   失败时保留现有内容原地报错，不整页清空；普通进入/切项目的全新加载失败仍走整页错误页
function onRowChanged() {
  load(code.value, { soft: true });
}
function onClaimLost() {
  api.expenseClearClaim(code.value);
  load(code.value, { soft: true });
}
async function load(c, { soft = false } = {}) {
  if (!c) return;
  loading.value = true;
  errMsg.value = '';
  // 切到别的项目：先清掉旧内容走整页 spinner（防旧项目内容串台）；
  // 同项目重载（soft 刷新）保留内容挂载 —— 页面不卸载就不会跳回顶部
  if (pld.value && pld.value.project?.code !== c) pld.value = null;
  try {
    const d = await api.expenseOpen(c);
    pld.value = d;
    rememberProject(c, d.project?.name); // 打开成功 → 记入本机「最近进入的项目」（再次进入免邀请码）
    // 本地存了认领 token 但服务端已不认（被重置/项目换了）→ 清掉引导重认领
    if (myRole.value === 'guest' && api.expenseClaimTok(c)) {
      api.expenseClearClaim(c);
      ElMessage.warning('身份已失效，请重新认领');
    }
  } catch (e) {
    if (soft && pld.value) {
      // 页内软刷新失败（偶发网络）→ 保留现有内容原地报错，不整页清空（也不会跳顶）
      ElMessage.error('刷新失败：' + e.message);
    } else {
      pld.value = null;
      errMsg.value = e.message;
    }
  } finally {
    loading.value = false;
  }
}

watch(() => route.params.code, (c) => {
  code.value = String(c || '').toUpperCase();
  if (code.value) {
    pageTab.value = 'ledger';
    activeTab.value = PROJ_TAB;
    trainOpenG.value = new Set();
    trainOpenS.value = new Set();
    load(code.value);
  } else {
    pld.value = null;
    errMsg.value = '';
  }
});
onMounted(() => {
  code.value = String(route.params.code || '').toUpperCase();
  if (code.value) {
    activeTab.value = PROJ_TAB;
    load(code.value);
  }
});

// ---- 身份 ----
// 2026-09-06 收紧：成员只能操作「自己名下」的行 —— 队伍行与项目级行（全项目统一支付）同一口径：
//   新增时出钱人=本人（服务端强制），改/删/传附件仅限自己名下；本队队友已填的、公用行、跨队行一律只读；
//   他人已填的费用信息只有负责人能删改 —— 服务端 rowWriteError 同规则兜底
const open = () => status.value === 'open';
const myTeamId = computed(() => myMember.value?.team_id || null);
const myName = computed(() => myMember.value?.name || '');
const canEditRow = (row) =>
  row.team_id != null && (isOwner.value || (myRole.value === 'member' && open() && String(row.owner_name) === String(myName.value)));
const canEditMemberRow = (row) => canEditRow(row) && myRole.value === 'member'; // 成员态自己的行（prop 购买人字段冻结用）
// 能否在某队名下新增记录（负责人 or 本队已认领成员；同队级"＋ 添加记录"按钮口径）
const canAddIn = (t) => isOwner.value || (myRole.value === 'member' && myTeamId.value === t.id && open());
// 全项目统一支付 pane 可见：owner 恒可见（代录/纠错）；成员 open 可见（需自理入口）；有行即可见（含读他人行）
const PROJ_TAB = 'proj';
// 标签条横向滚动辅助：内容溢出时，鼠标纵向滚轮(或触控板双指)直接横滚标签；未溢出则放行页面滚动
function tabWheel(e) {
  const el = e.currentTarget;
  if (!el || el.scrollWidth <= el.clientWidth + 2) return;
  e.preventDefault();
  el.scrollLeft += (e.deltaX || e.deltaY) * (e.shiftKey ? 1.6 : 1);
}
const projPaneVisible = computed(() => isOwner.value || projPayRows.value.length > 0
  || (myRole.value === 'member' && open()));
// 项目级区新增入口（owner or 成员且 open）；成员服务端强制归属=自己，前端同口径
const projCanAdd = computed(() => isOwner.value || (myRole.value === 'member' && open()));
// 项目级行可写：owner 全行；成员仅自己名下且 open（closed 后只读 —— 与服务端 rowWriteError 一致）
const canEditProjRow = (row) => isOwner.value
  || (myRole.value === 'member' && open() && String(row.owner_name) === String(myName.value));

// 认领（一账户一项目只占一个名字）：request 带已有 token 且名字不同 = 后端原子换名（旧名自动释放）
async function claim(name) {
  try {
    const d = await api.expenseClaim(code.value, name);
    api.expenseSaveClaim(code.value, d.token);
    ElMessage.success(d.switchedFrom
      ? `已放弃「${d.switchedFrom}」、换认领为「${name}」`
      : `你好，${name}！现在可以填报/管理自己名下的记录了（出钱人自动=你本人，本队与全项目统一支付区都能录）`);
    claimOpen.value = false;
    await load(code.value);
  } catch (e) {
    ElMessage.error(e.message);
  }
}
// 放弃认领：释放当前名字回到只读（想换名：先放弃，再点任意空名字）
async function releaseClaim() {
  if (!myMember.value) return;
  const nm = myMember.value.name;
  try {
    await ElMessageBox.confirm(`放弃认领「${nm}」？\n\n放弃后本浏览器/账户在该项目里不再占任何名字：不能填报或编辑记录（回到只读），随时可以重新认领任意空名字。`, '放弃认领', { type: 'warning', confirmButtonText: '放弃认领', cancelButtonText: '再想想' });
  } catch { return; }
  try {
    await api.expenseRelease(code.value);
    api.expenseClearClaim(code.value);
    ElMessage.success(`已放弃「${nm}」，现在是只读访客`);
    await load(code.value);
  } catch (e) {
    ElMessage.error(e.message);
  }
}
const claimState = computed(() => {
  if (!pld.value) return '';
  if (myRole.value === 'owner') return 'owner';
  if (myRole.value === 'member') return 'member';
  return 'guest';
});

// ---- 统计 ----
const fmt = (n) => (Number.isFinite(n) && n > 0 ? n.toFixed(2) : '0.00');
const catAgg = computed(() => {
  const m = {};
  for (const c of categories.value) m[c.key] = { total: 0, count: 0 };
  for (const r of pld.value?.rows || []) {
    const d = amountOfRow(r);
    if (d) m[r.category].total += d;
    m[r.category].count++;
  }
  return m;
});
const teamCats = computed(() => categories.value.filter((c) => c.key !== 'misc'));
const grandTotal = computed(() => categories.value.reduce((s, c) => s + (catAgg.value[c.key]?.total || 0), 0));
const claimedTotal = computed(() => (pld.value?.members || []).filter((m) => m.claimed).length);
const teamAgg = (teamId) => {
  const m = {};
  for (const c of categories.value) m[c.key] = { total: 0, count: 0 };
  for (const r of (pld.value?.rows || []).filter((x) => x.team_id === teamId)) {
    const d = amountOfRow(r);
    if (d) m[r.category].total += d;
    m[r.category].count++;
  }
  return m;
};
const teamSummary = computed(() => (pld.value?.teams || []).map((team) => {
  const agg = teamAgg(team.id);
  return {
    ...team,
    rows: (pld.value?.rows || []).filter((r) => r.team_id === team.id).length,
    members: membersOf(team.id).length,
    claimed: membersOf(team.id).filter((m) => m.claimed).length,
    total: categories.value.reduce((sum, cat) => sum + (agg[cat.key]?.total || 0), 0),
  };
}));
const rowsOf = (teamId, cat) => (pld.value?.rows || []).filter((x) => x.team_id === teamId && x.category === cat);
// ---- 同车次车票三级聚合（2026-09-14 改为可下钻；纯前端，跨队伍、含项目级行）----
// 大类 = 出发日期(出发时间)+车次（不再含座位等级）→ 座位等级小类 → 一张张乘客票（叶子）。
// 与后端 expenseExcel.js 的 trainStatArrays 是**镜像实现**：哨兵（车次空='unfilled' 单一沉底组、
//   座位空='__none__' 小类沉底）与排序口径改动必须两处同步；金额口径=rowMoney（与 ②小计 / Excel 同源）。
// 车次为空的历史行/漏填行归唯一一个「未填车次」大类沉底（不按日期拆），叶子自带各自日期。
const trainTree = computed(() => {
  const gs = new Map();
  for (const r of pld.value?.rows || []) {
    if (r.category !== 'train') continue;
    const d = r.data || {};
    const date = String(d['出发时间'] || '').trim();
    const train = String(d['车次'] || '').trim();
    const seat = String(d['座位等级'] || '').trim();
    const no = !train;
    const gk = no ? 'unfilled' : `g|${date}|${train}`;
    let g = gs.get(gk);
    if (!g) { g = { k: gk, no, date, train, n: 0, money: 0, seats: new Map() }; gs.set(gk, g); }
    const sk = `${gk}|s|${seat || '__none__'}`;
    let s = g.seats.get(sk);
    if (!s) { s = { k: sk, seat, noSeat: !seat, n: 0, money: 0, rows: [] }; g.seats.set(sk, s); }
    const money = moneyForCategory(categoryOf('train'), d);
    g.n += 1; s.n += 1; g.money += money; s.money += money;
    s.rows.push({
      id: r.id, row: r,
      name: String(r.owner_name || ''),
      teamName: r.team_id == null ? '全项目统一支付' : teamNameOf(r.team_id),
      date,
      from: String(d['出发地'] || '').trim(),
      to: String(d['到达地'] || '').trim(),
      money,
    });
  }
  const arr = [...gs.values()];
  arr.sort((a, b) => (a.no !== b.no ? (a.no ? 1 : -1)
    : a.date < b.date ? -1 : a.date > b.date ? 1
      : a.train < b.train ? -1 : a.train > b.train ? 1 : 0));
  for (const g of arr) {
    g.seatArr = [...g.seats.values()];
    g.seatArr.sort((a, b) => (a.noSeat !== b.noSeat ? (a.noSeat ? 1 : -1)
      : a.seat < b.seat ? -1 : a.seat > b.seat ? 1 : 0));
    for (const s of g.seatArr) s.rows.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id));
  }
  return arr;
});
const trainTotalN = computed(() => trainTree.value.reduce((s, g) => s + g.n, 0));
// 展开态：大类 / 小类各一个 Set（仿 ShareFileTree；复制新 Set 才触发响应式）。切项目清空，soft 刷新保留
const trainOpenG = ref(new Set());
const trainOpenS = ref(new Set());
// 注意：模板里 ref 自动解包，不能把 ref 本身当参数传进来（拿到的是 Set，赋 .value 不触发更新）——用 'G'/'S' 标识在函数内取 ref
function toggleTrain(which, k) {
  const refSet = which === 'S' ? trainOpenS : trainOpenG;
  const n = new Set(refSet.value);
  if (n.has(k)) n.delete(k); else n.add(k);
  refSet.value = n;
}
// 名单里的票点开编辑：弹窗按 code+row.id 保存，跨队/项目级行无需切换主体 tab
const canEditTrainLeaf = (row) => (row.team_id == null ? canEditProjRow(row) : canEditRow(row));
// ---- 全项目统一支付（项目级区块：team_id 空的行 —— 不属任何队伍：统一垫付 ＋ ⑥零散票据）----
// 注意：头部统计条 catAgg/grandTotal 本就遍历全部行（含项目级），与 Excel 总计口径一致
const projPayRows = computed(() => (pld.value?.rows || []).filter((r) => r.team_id == null));
const projRowsOf = (cat) => projPayRows.value.filter((r) => r.category === cat);
const projPayMoney = (cat) => projPayRows.value.reduce(
  (s, r) => (r.category === cat ? s + amountOfRow(r) : s), 0);
const myTotal = computed(() => {
  if (!myMember.value) return 0;
  let s = 0;
  for (const r of pld.value?.rows || []) {
    if (r.owner_name === myMember.value.name) s += amountOfRow(r);
  }
  return s;
});
const membersOf = (teamId) => (pld.value?.members || []).filter((m) => m.team_id === teamId);
// 某队员名下垫付合计（口径与 Excel 一致：金额记出钱人/垫付人名下）
const memberMoney = (teamId, name) => (pld.value?.rows || []).reduce(
  (s, r) => (r.team_id === teamId && String(r.owner_name) === String(name) ? s + amountOfRow(r) : s), 0);

// ---- 横向标签（可查看主体：全项目统一支付为第一个 + 每队一个；激活键失效即钳回第一个） ----
const activeTab = ref(PROJ_TAB); // 'proj'（字符串哨兵）或队伍 id（number）
const viewTabs = computed(() => {
  const arr = [];
  if (projPaneVisible.value) arr.push({ key: PROJ_TAB, name: '全项目统一支付', cnt: projPayRows.value.length });
  for (const t of pld.value?.teams || []) {
    arr.push({ key: t.id, name: t.name, roster: membersOf(t.id).length,
      claimed: membersOf(t.id).filter((x) => x.claimed).length });
  }
  return arr;
});
watch(viewTabs, (tabs) => {
  // 队伍被删/项目切换/认领态变化致主体增减：当前键不在列表则回到第一个（单主体直排时也会把 'proj' 钳到唯一队伍）
  if (tabs.length && !tabs.some((x) => x.key === activeTab.value)) activeTab.value = tabs[0].key;
});
const activeTeam = computed(() => (activeTab.value === PROJ_TAB ? null
  : (pld.value?.teams.find((t) => t.id === activeTab.value) || null)));

// ---- 新增/编辑行 ----
const dlg = ref({ open: false, mode: 'create', row: null, teamId: null, initialCat: '', prefill: null });
function openCreate(teamId, catKey = '') {
  dlg.value = { open: true, mode: 'create', row: null, teamId, initialCat: catKey, prefill: null };
}
// 全项目统一支付区块的新增入口：teamId=0 哨兵（弹窗内据此识别项目级模式）
function openProjCreate(catKey = '') {
  dlg.value = { open: true, mode: 'create', row: null, teamId: 0, initialCat: catKey, prefill: null };
}
// prefill：行卡片图片附件「🔍识别」后打开编辑弹窗，识别结果 {fields,extra} 在弹窗内预填（人工核对后保存）
function openEdit(row, prefill = null) {
  dlg.value = { open: true, mode: 'edit', row, teamId: row.team_id || 0, initialCat: row.category, prefill };
}
function onSaved(msg) {
  dlg.value.open = false;
  if (msg) ElMessage.success(msg);
  load(code.value);
}

// ---- 负责人管理工具 ----
const inviteUrl = computed(() => `${location.origin}/expense/${code.value}`);
const settings = reactive({ name: '', event: '', open: true, allowMemberTeams: false });
const savingSettings = ref(false);
const templatePreset = ref('full');
const customTemplateCategories = ref([]);
const managerPick = ref(null);
const managerOptions = ref([]);
const managerSearching = ref(false);
const canEditTemplate = computed(() => (pld.value?.rows?.length || 0) === 0);
watch(() => pld.value?.project, (project) => {
  if (!project) return;
  settings.name = project.name;
  settings.event = project.event || '';
  settings.open = project.status === 'open';
  settings.allowMemberTeams = !!project.allow_member_teams;
  const template = expenseTemplateForm(project.template);
  templatePreset.value = template.preset;
  customTemplateCategories.value = template.categories;
}, { immediate: true });
async function saveSettings() {
  if (!settings.name.trim()) return ElMessage.warning('项目名称不能为空');
  const templateIssue = canEditTemplate.value
    ? expenseTemplateIssue(templatePreset.value, customTemplateCategories.value)
    : '';
  if (templateIssue) return ElMessage.warning(templateIssue);
  savingSettings.value = true;
  try {
    const body = {
      name: settings.name.trim(),
      event: settings.event.trim(),
      status: settings.open ? 'open' : 'closed',
      allow_member_teams: settings.allowMemberTeams,
    };
    if (canEditTemplate.value) {
      body.template = buildExpenseTemplate(templatePreset.value, customTemplateCategories.value);
    }
    await api.expensePatch(pld.value.project.id, body);
    ElMessage.success('项目设置已保存');
    await load(code.value);
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    savingSettings.value = false;
  }
}
async function searchManagers(query) {
  if (!query?.trim()) {
    managerOptions.value = [];
    return;
  }
  managerSearching.value = true;
  try {
    managerOptions.value = (await api.expenseUserSearch(query.trim(), pld.value.project.id)).users || [];
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    managerSearching.value = false;
  }
}
async function addManager() {
  if (!managerPick.value) return ElMessage.warning('请先选择用户');
  try {
    await api.expenseManagerAdd(pld.value.project.id, managerPick.value);
    managerPick.value = null;
    managerOptions.value = [];
    await load(code.value);
    ElMessage.success('已添加项目负责人');
  } catch (error) {
    ElMessage.error(error.message);
  }
}
async function removeManager(manager) {
  if (manager.is_primary) return;
  try {
    await ElMessageBox.confirm(`移除项目负责人「${manager.display_name || manager.nickname || manager.username}」？`, '移除负责人', {
      type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消',
    });
    await api.expenseManagerRemove(pld.value.project.id, manager.id);
    await load(code.value);
    ElMessage.success('已移除项目负责人');
  } catch (error) {
    if (error !== 'cancel' && error?.message) ElMessage.error(error.message);
  }
}
async function createSelfTeam() {
  if (!auth.token) return ElMessage.warning('请先登录后再创建小队');
  const name = await promptText('自建小队名称');
  if (name === null) return;
  try {
    await api.expenseSelfTeamCreate(code.value, name);
    ElMessage.success('小队已创建，你是队长');
    await load(code.value);
  } catch (error) {
    ElMessage.error(error.message);
  }
}
// 复制邀请链接：优先 navigator.clipboard（仅 https/localhost 可用）→ execCommand 降级（http 内网也能复制）
// → 都不行则弹窗展示链接供长按/选中手动复制（浏览器拦截复制时最后的兜底）
async function copyInvite() {
  const txt = inviteUrl.value;
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(txt);
      ElMessage.success('邀请链接已复制，发到群里即可');
      return;
    }
  } catch { /* 权限被拒 → 走降级 */ }
  const ta = document.createElement('textarea');
  ta.value = txt;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-999px;left:0;width:1px;height:1px;opacity:0';
  document.body.appendChild(ta);
  let done = false;
  try {
    ta.focus();
    ta.select();
    done = document.execCommand('copy');
  } catch { /* 老浏览器 */ }
  ta.remove();
  if (done) return ElMessage.success('邀请链接已复制，发到群里即可');
  ElMessageBox.alert(
    '一键复制被浏览器拦截（页面非 https 时常见）——请长按/选中下方链接，手动复制后发到群里：<br/><b style="word-break:break-all;color:var(--primary)">' + txt + '</b>',
    '复制邀请链接', { confirmButtonText: '知道了', dangerouslyUseHTMLString: true }
  );
}
async function toggleClose() {
  const next = status.value === 'open' ? 'closed' : 'open';
  try {
    await api.expensePatch(pld.value.project.id, { status: next });
    ElMessage.success(next === 'closed' ? '已截止填报（成员只读，仍可下载/导出）' : '已重新开放填报');
    await load(code.value);
  } catch (e) { ElMessage.error(e.message); }
}
async function deleteProject() {
  const p = pld.value;
  try {
    await ElMessageBox.confirm(
      `删除后不可恢复：项目「${p.project.name}」的 ${p.teams.length} 队 / ${p.members.length} 人名单、全部记录与上传附件原件都会一并删除。`,
      '删除报销项目', { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    );
  } catch { return; }
  try {
    await api.expenseDelete(p.project.id);
    ElMessage.success('项目已删除');
    router.push('/expense');
  } catch (e) { ElMessage.error(e.message); }
}
async function addTeam() {
  const name = await promptText('新队伍名称');
  if (name === null) return;
  try { await api.expenseTeamCreate(pld.value.project.id, name); await load(code.value); }
  catch (e) { ElMessage.error(e.message); }
}
const promptText = (title, val = '') =>
  ElMessageBox.prompt(title, { inputValue: val, inputPattern: /\S+/, inputErrorMessage: '不能为空', confirmButtonText: '确定', cancelButtonText: '取消' })
    .then(({ value }) => String(value || '').trim())
    .catch(() => null);
async function renameTeam(t) {
  const name = await promptText('队伍名称', t.name);
  if (name === null || name === t.name) return;
  try { await api.expenseTeamRename(t.id, name); await load(code.value); }
  catch (e) { ElMessage.error(e.message); }
}
async function delTeam(t) {
  const rows = pld.value.rows.filter((x) => x.team_id === t.id).length;
  try {
    await ElMessageBox.confirm(
      `删除队伍「${t.name}」将同时删除其名单成员、${rows} 条记录与附件原件，不可恢复。`,
      '删除队伍', { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    );
  } catch { return; }
  try { await api.expenseTeamDelete(t.id); await load(code.value); }
  catch (e) { ElMessage.error(e.message); }
}
async function addMember(t) {
  const name = await promptText(`给「${t.name}」添加成员姓名`);
  if (name === null) return;
  try { await api.expenseMemberCreate(pld.value.project.id, t.id, name); await load(code.value); }
  catch (e) { ElMessage.error(e.message); }
}
// 成员操作（下拉）：标记/取消「负责人本人」/ 重置认领 / 改名 / 移出
async function memberCmd(cmd, m) {
  if (cmd === 'owner') {
    // 负责人可能同时是队员：把某名单条目标记/取消为自己的队员身份（登录即占用、队员不可认领）
    const turnOn = !m.isOwner;
    const msg = turnOn
      ? `把「${m.name}」标记为负责人本人的队员身份？标记后该姓名不可被队员认领${m.claimed ? '（若已被抢先认领会立即重置）' : ''}，负责人登录即可填报自己名下的费用。`
      : `取消「${m.name}」的负责人标记？取消后它回到普通队员条目，队员可重新认领该姓名。`;
    try {
      await ElMessageBox.confirm(msg, turnOn ? '标记负责人本人' : '取消负责人标记',
        { type: 'warning', confirmButtonText: turnOn ? '标记' : '取消标记', cancelButtonText: '取消' });
    } catch { return; }
    try {
      await api.expenseMemberPatch(m.id, { is_owner: turnOn });
      ElMessage.success(turnOn ? '已标记 —— 登录即占用该队员身份，队员不可认领' : '已取消标记（回到可认领名单）');
    } catch (e) { ElMessage.error(e.message); }
  } else if (cmd === 'reset') {
    try {
      await ElMessageBox.confirm(`重置「${m.name}」的认领？对方将重新认领（旧设备上的身份立即失效）。`, '重置认领', { type: 'warning', confirmButtonText: '重置', cancelButtonText: '取消' });
    } catch { return; }
    try { await api.expenseMemberReset(m.id); ElMessage.success('已重置'); }
    catch (e) { ElMessage.error(e.message); }
  } else if (cmd === 'rename') {
    const name = await promptText('新姓名', m.name);
    if (name === null || name === m.name) return;
    try { await api.expenseMemberPatch(m.id, { name }); ElMessage.success('已改名（其记录同步更新）'); }
    catch (e) { ElMessage.error(e.message); }
  } else if (cmd === 'move') {
    const teams = pld.value.teams;
    const { value } = await ElMessageBox.prompt('转入哪个队伍？', '转移队伍', {
      inputValue: String(m.team_id), confirmButtonText: '确定', cancelButtonText: '取消',
      inputValidator: (v) => (teams.some((t) => Number(t.id) === Number(v)) ? true : '请输入队伍 id'),
    }).catch(() => null);
    if (!value) return;
    try { await api.expenseMemberPatch(m.id, { team_id: Number(value) }); await load(code.value); }
    catch (e) { ElMessage.error(e.message); }
  } else if (cmd === 'delete') {
    try {
      await ElMessageBox.confirm(
        `移出「${m.name}」将删除其名下 ${m.rowCount} 条记录与附件原件，不可恢复。${m.isOwner ? '（该条目是负责人本人的队员身份，移出后负责人名下记录一并删除）' : ''}`,
        '移出成员', { type: 'warning', confirmButtonText: '移出', cancelButtonText: '取消' }
      );
    } catch { return; }
    try { await api.expenseMemberDelete(m.id); await load(code.value); }
    catch (e) { ElMessage.error(e.message); }
  }
  await load(code.value);
}

</script>

<template>
  <div class="expense-page">
    <!-- busy：同项目 after-change 刷新时内容保持挂载只加遮罩提示，避免上传后跳回顶部 -->
    <div class="exp-wrap" :class="{ busy: loading && pld }">
      <div v-if="loading && !pld" class="center-load"><el-icon class="is-loading" :size="26"><svg viewBox="0 0 1024 1024"><path fill="currentColor" d="M512 64a32 32 0 0 1 32 32v192a32 32 0 0 1-64 0V96a32 32 0 0 1 32-32m0 640a32 32 0 0 1 32 32v192a32 32 0 0 1-64 0V736a32 32 0 0 1 32-32m448-128a32 32 0 0 1-32 32H736a32 32 0 0 1 0-64h192a32 32 0 0 1 32 32m-640 0a32 32 0 0 1-32 32H96a32 32 0 0 1 0-64h192a32 32 0 0 1 32 32M195.2 195.2a32 32 0 0 1 45.248 0L376.32 331.008a32 32 0 0 1-45.248 45.248L195.2 240.448a32 32 0 0 1 0-45.248m452.544 452.544a32 32 0 0 1 45.248 0L828.8 783.552a32 32 0 0 1-45.248 45.248L647.744 692.992a32 32 0 0 1 0-45.248M828.8 195.2a32 32 0 0 1 0 45.248L692.992 376.32a32 32 0 0 1-45.248-45.248L783.552 195.2a32 32 0 0 1 45.248 0m-452.544 452.544a32 32 0 0 1 0 45.248L240.448 828.8a32 32 0 0 1-45.248-45.248l135.808-135.808a32 32 0 0 1 45.248 0"/></svg></el-icon></div>
      <el-empty v-else-if="errMsg" :description="errMsg">
        <el-button type="primary" @click="router.push('/expense')">返回报销大厅</el-button>
      </el-empty>

      <template v-else-if="pld">
        <WebPageHeader
          :icon="ReceiptText"
          eyebrow="EXPENSE PROJECT"
          :title="pld.project.name"
          :description="pld.project.event || '项目费用、队伍名单与票据归档'"
          tone="amber"
          back-to="/expense"
          back-label="返回报销整理"
        >
          <template #actions>
            <el-tag :type="status === 'open' ? 'success' : 'info'">{{ status === 'open' ? '收集中' : '已截止' }}</el-tag>
            <el-button @click="copyInvite"><Share2 :size="15" />分享项目</el-button>
            <el-button v-if="projCanAdd" type="primary" @click="openProjCreate()"><Plus :size="15" />添加记录</el-button>
          </template>
          <template #stats>
            <span class="exp-head-meta">邀请码 {{ pld.project.code }}</span>
            <span class="exp-head-meta">{{ pld.teams.length }} 支队伍</span>
            <span class="exp-head-meta">{{ claimedTotal }}/{{ pld.members.length }} 人已认领</span>
          </template>
        </WebPageHeader>

        <div class="stat-cards">
          <div class="stat-card ok"><span class="sc-label">费用总计</span><b class="sc-num">¥{{ fmt(grandTotal) }}</b></div>
          <div class="stat-card"><span class="sc-label">票据记录</span><b class="sc-num">{{ pld.rows.length }}</b><span class="sc-unit">条</span></div>
          <div class="stat-card primary"><span class="sc-label">队伍</span><b class="sc-num">{{ pld.teams.length }}</b><span class="sc-unit">队</span></div>
          <div class="stat-card warn"><span class="sc-label">已认领</span><b class="sc-num">{{ claimedTotal }}</b><span class="sc-unit">/ {{ pld.members.length }} 人</span></div>
        </div>

        <div class="exp-tabbar">
          <button class="tabchip" :class="{ on: pageTab === 'ledger' }" @click="pageTab = 'ledger'">票据明细</button>
          <button class="tabchip" :class="{ on: pageTab === 'roster' }" @click="pageTab = 'roster'">队伍与名单</button>
          <button class="tabchip" :class="{ on: pageTab === 'stats' }" @click="pageTab = 'stats'">统计汇总</button>
          <button v-if="isOwner" class="tabchip" :class="{ on: pageTab === 'settings' }" @click="pageTab = 'settings'">项目设置</button>
        </div>

        <section v-show="pageTab === 'ledger'">
        <!-- 身份条：负责人本人也可能是队员（名单 is_owner 条目，登录即占用） -->
        <div v-if="claimState === 'owner' && myMember" class="who card">
          <span class="ok-dot"></span>
          <b>负责人</b>
          <span>队员身份：{{ myMember.name }}（{{ teamNameOf(myMember.team_id) }}队）</span>
          <span class="grow"></span>
          <span class="sub2">本人合计 <b class="my-total">¥{{ fmt(myTotal) }}</b> · 可代录和纠错全部记录</span>
        </div>
        <div v-else-if="claimState === 'member'" class="who card">
          <span class="ok-dot"></span>
          <b>{{ myMember.name }}</b>
          <el-tag size="small" type="success">已认领</el-tag>
          <span>{{ teamNameOf(myMember.team_id) }}队 · 本人合计 <b class="my-total">¥{{ fmt(myTotal) }}</b></span>
          <span class="grow"></span>
          <span class="sub2">仅可维护自己名下记录</span>
          <el-button size="small" plain @click="releaseClaim">换名</el-button>
        </div>
        <div v-else class="who card">
          <span class="muted-dot"></span>
          <b>只读访客</b>
          <span class="sub2">认领名单中的姓名后即可维护自己的费用记录</span>
          <span class="grow"></span>
          <el-button type="primary" size="small" @click="claimOpen = true">认领我的姓名</el-button>
        </div>

        <!-- 主体标签条：全项目统一支付 + 各队 -->
        <div v-if="viewTabs.length > 1" class="exp-tabbar" @wheel="tabWheel">
          <button v-for="tb in viewTabs" :key="String(tb.key)" type="button"
                  class="tabchip" :class="{ on: activeTab === tb.key }" @click="activeTab = tb.key">
            <template v-if="tb.key === PROJ_TAB">全项目统一支付<i v-if="tb.cnt" class="tab-sub">{{ tb.cnt }} 条</i></template>
            <template v-else>{{ tb.name }}队<i class="tab-sub">名单 {{ tb.roster }} · 已认领 {{ tb.claimed }}</i></template>
          </button>
        </div>

        <!-- 全项目统一支付 pane（第一标签）：项目级行（team_id 空）—— owner 可记任一名单成员/本人并全权代录纠错；
             成员可新增（服务端强制归属=自己）与改/删自己名下，他人名下只读（closed 后成员只读）；⑥零散票据只在这里 -->
        <section v-if="projPaneVisible && (viewTabs.length === 1 || activeTab === PROJ_TAB)" class="team card pp-card">
          <div class="team-head">
            <div class="pp-head">
              <h3><WalletCards :size="18" />全项目统一支付</h3>
              <p class="sub2">项目级记录（不属任何队伍）：一人统一缴纳的费用可勾选涵盖的人（不必全体），或放一张含多人/跨队的 ⑥ 零散票据；成员可录自己名下（出钱人=本人）；统计进总计、导出 Excel 独立成块</p>
            </div>
            <div class="team-ops">
              <a v-if="isOwner" class="btn-link" :href="api.expenseZipUrl(code, 0)" download>
                <el-button size="small" type="success" plain><Package :size="14" />附件 ZIP</el-button>
              </a>
              <el-button v-if="projCanAdd" size="small" type="primary" @click="openProjCreate()">＋ 添加记录</el-button>
            </div>
          </div>

          <template v-if="projPayRows.length">
            <div v-for="c in categories" :key="'p' + c.key" class="cat-block" :class="'cat-' + c.key">
              <div class="cat-head">
                <span class="cat-title">{{ c.num }} {{ c.name || c.zh }}</span>
                <span v-if="projPayMoney(c.key)" class="cat-total">小计 ¥{{ fmt(projPayMoney(c.key)) }}（{{ projRowsOf(c.key).length }} 条）</span>
                <el-button v-if="projCanAdd" size="small" text type="primary" class="cat-add" @click="openProjCreate(c.key)">＋ 添加{{ c.name || c.zh }}</el-button>
              </div>
              <div v-if="!projRowsOf(c.key).length" class="cat-empty">暂无记录</div>
              <RowCard v-for="row in projRowsOf(c.key)" :key="row.id" :code="code" :row="row"
                       :category="categoryOf(row.category)"
                       :editable="canEditProjRow(row)"
                       :locked-field="myRole === 'member' && canEditProjRow(row) && row.category === 'prop' ? '购买人' : ''"
                       @edit="openEdit(row)" @changed="onRowChanged" @claim-lost="onClaimLost"
                       @edit-prefill="(e) => openEdit(e.row, { fields: e.fields, extra: e.extra })" />
            </div>
          </template>
          <el-empty v-else description="还没有项目级记录" :image-size="60">
            <p v-if="isOwner" class="dim-tip">
              点「＋ 添加记录」：选类别 → 出钱人（任一队成员或你本人）→ 涵盖的人可勾选（可跨队）、选整个项目全体，或先不选人只存档；⑥ 零散票据（一张含多人/跨队的散票）也在这里添加。<template v-if="!pld.teams.length">还没有队伍 —— 可先点上方「＋ 添加队伍」建队预录名单；成员认领后也能自理自己名下的项目级记录。</template>
            </p>
            <p v-else class="dim-tip">认领后可以添加自己名下的统一支付或 ⑥ 零散票据（出钱人自动=你本人）；他人已填的行 —— 无论本队队友/跨队/项目级 —— 一律只读，代他人垫付/公用开销请找负责人录。</p>
          </el-empty>
        </section>

        <!-- 队伍 pane（每队一个标签）：当前激活队伍；单主体时无标签条、直接渲染这唯一一张队伍卡 -->
        <section v-else-if="activeTeam" class="team card">
          <div class="team-head">
            <h3>
              <UsersRound :size="18" />{{ teamLabel(activeTeam.name) }}
              <span class="sub2">队长 {{ activeTeam.leader_name || '未记录' }} · 名单 {{ membersOf(activeTeam.id).length }} 人 · 已认领 {{ membersOf(activeTeam.id).filter((x) => x.claimed).length }}</span>
            </h3>
            <div class="team-ops">
              <a v-if="isOwner" class="btn-link" :href="api.expenseZipUrl(code, activeTeam.id)" download>
                <el-button size="small" type="success" plain><Package :size="14" />附件 ZIP</el-button>
              </a>
              <el-button v-if="canAddIn(activeTeam)" size="small" type="primary" @click="openCreate(activeTeam.id)">＋ 添加记录</el-button>
              <el-button v-if="activeTeam.canAddMember && !isOwner" size="small" @click="addMember(activeTeam)">＋ 添加成员</el-button>
              <el-dropdown v-if="isOwner" trigger="click" @command="(cmd) => { if (cmd === 'rename') renameTeam(activeTeam); if (cmd === 'del') delTeam(activeTeam); if (cmd === 'member') addMember(activeTeam); }">
                <el-button size="small" plain><Settings :size="14" />管理</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="member"><Plus :size="14" />添加成员</el-dropdown-item>
                    <el-dropdown-item command="rename"><Pencil :size="14" />改队名</el-dropdown-item>
                    <el-dropdown-item command="del" divided><Trash2 :size="14" />删除队伍</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>

          <!-- 成员行：负责人可管理（标记本人/改名/重置认领/移出） -->
          <div class="member-row">
            <span v-for="m in membersOf(activeTeam.id)" :key="m.id" class="member-chip">              <span :class="['m-dot', { ok: m.claimed }]"></span>{{ m.name }}
              <el-tag v-if="m.isOwner" size="small" type="danger" effect="plain">负责人</el-tag>
              <el-tag v-if="m.me && !m.isOwner" size="small" type="success">我</el-tag>
              <el-tag v-if="m.claimed && !m.me && !m.isOwner" size="small" type="info">已认领</el-tag>
              <el-tag v-if="m.rowCount" size="small">{{ m.rowCount }} 条</el-tag>
              <el-tag v-if="memberMoney(activeTeam.id, m.name) > 0" size="small" type="warning" effect="plain">¥{{ fmt(memberMoney(activeTeam.id, m.name)) }}</el-tag>
              <el-dropdown v-if="isOwner" trigger="click" @command="(cmd) => memberCmd(cmd, m)">
                <span class="m-more">⋯</span>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="owner">{{ m.isOwner ? '取消「负责人本人」标记' : '标记为负责人本人' }}</el-dropdown-item>
                    <el-dropdown-item command="reset" :disabled="!m.claimed || m.isOwner">重置认领</el-dropdown-item>
                    <el-dropdown-item command="rename">改名（记录同步）</el-dropdown-item>
                    <el-dropdown-item command="move">转队</el-dropdown-item>
                    <el-dropdown-item command="delete" divided>移出（删其记录）</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </span>
            <p v-if="!membersOf(activeTeam.id).length" class="sub2" style="width:100%">
              <template v-if="isOwner">名单为空 —— 点右上「管理 → 添加成员」把队员姓名预录进来，队员才能认领填写</template>
              <template v-else>负责人还没添加成员名单</template>
            </p>
          </div>

          <!-- 队伍块只列五类：⑥零散票据仅全项目统一支付区（后端队行 misc 400 兜底） -->
          <div v-for="c in teamCats" :key="c.key" class="cat-block" :class="'cat-' + c.key">
            <div class="cat-head">
              <span class="cat-title">{{ c.num }} {{ c.name || c.zh }}</span>
              <span v-if="teamAgg(activeTeam.id)[c.key].total" class="cat-total">小计 ¥{{ fmt(teamAgg(activeTeam.id)[c.key].total) }}（{{ teamAgg(activeTeam.id)[c.key].count }} 条）</span>
              <!-- 类别头常驻添加：同类别可多条（如一张车票一行，多张票就加多行），不限于空态 -->
              <el-button v-if="canAddIn(activeTeam)" size="small" text type="primary" class="cat-add" @click="openCreate(activeTeam.id, c.key)">＋ 添加{{ c.name || c.zh }}</el-button>
            </div>
            <div v-if="!rowsOf(activeTeam.id, c.key).length" class="cat-empty">暂无记录</div>
            <RowCard v-for="row in rowsOf(activeTeam.id, c.key)" :key="row.id" :code="code" :row="row" :editable="canEditRow(row)"
                     :category="categoryOf(row.category)"
                     :locked-field="canEditMemberRow(row) && c.key === 'prop' ? '购买人' : ''"
                     @edit="openEdit(row)" @changed="onRowChanged" @claim-lost="onClaimLost"
                     @edit-prefill="(e) => openEdit(e.row, { fields: e.fields, extra: e.extra })" />
          </div>
        </section>

        <!-- 无可查看主体（无队伍 且 无项目级记录；owner/可写成员必达上方 pane —— 此处只可能是访客或闭幕后成员） -->
        <section v-else class="card">
          <el-empty description="还没有可查看的内容">
            <p class="dim-tip">负责人尚未建立队伍，也还没有全项目统一支付记录<template v-if="status === 'closed'">（该项目已截止填报）</template>，稍后再来，或联系负责人。</p>
          </el-empty>
        </section>

        <p class="foot-note">队员各记各的：只能录/改/删「自己名下」的记录，他人记录只读。</p>
        </section>

        <section v-show="pageTab === 'roster'">
          <div class="card roster-head">
            <div>
              <h3><UsersRound :size="18" />队伍与名单</h3>
              <p class="sub2">项目负责人可创建小队；开启组员自建后，组员也能创建小队并成为队长。</p>
            </div>
            <div class="roster-actions">
              <el-button v-if="auth.token && !isOwner && pld.project.allow_member_teams" @click="createSelfTeam">＋ 自建小队</el-button>
              <el-button v-if="isOwner" type="primary" @click="addTeam">＋ 创建小队</el-button>
            </div>
          </div>

          <div class="roster-grid">
            <article v-for="team in pld.teams" :key="team.id" class="card roster-team">
              <div class="team-head">
                <div>
                  <h3><UsersRound :size="18" />{{ teamLabel(team.name) }}</h3>
                  <p class="sub2">
                    队长 {{ team.leader_name || '未记录' }} · 名单 {{ membersOf(team.id).length }} 人 ·
                    已认领 {{ membersOf(team.id).filter((x) => x.claimed).length }}
                  </p>
                </div>
                <el-dropdown v-if="isOwner" trigger="click"
                  @command="(cmd) => { if (cmd === 'rename') renameTeam(team); if (cmd === 'del') delTeam(team); if (cmd === 'member') addMember(team); }">
                  <el-button plain size="small">管理</el-button>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="member"><Plus :size="14" />添加成员</el-dropdown-item>
                      <el-dropdown-item command="rename"><Pencil :size="14" />改队名</el-dropdown-item>
                      <el-dropdown-item command="del" divided><Trash2 :size="14" />删除队伍</el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
              <div class="member-row">
                <span v-for="m in membersOf(team.id)" :key="m.id" class="member-chip">
                  <span :class="['m-dot', { ok: m.claimed }]"></span>{{ m.name }}
                  <el-tag v-if="m.isOwner" size="small" type="danger" effect="plain">负责人</el-tag>
                  <el-tag v-if="m.me && !m.isOwner" size="small" type="success">我</el-tag>
                  <el-tag v-else-if="m.claimed" size="small" type="info">已认领</el-tag>
                  <el-tag v-if="m.rowCount" size="small">{{ m.rowCount }} 条</el-tag>
                  <el-dropdown v-if="isOwner" trigger="click" @command="(cmd) => memberCmd(cmd, m)">
                    <span class="m-more">⋯</span>
                    <template #dropdown>
                      <el-dropdown-menu>
                        <el-dropdown-item command="owner">{{ m.isOwner ? '取消负责人标记' : '标记为负责人本人' }}</el-dropdown-item>
                        <el-dropdown-item command="reset" :disabled="!m.claimed || m.isOwner">重置认领</el-dropdown-item>
                        <el-dropdown-item command="rename">改名</el-dropdown-item>
                        <el-dropdown-item command="move">转队</el-dropdown-item>
                        <el-dropdown-item command="delete" divided>移出名单</el-dropdown-item>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </span>
                <p v-if="!membersOf(team.id).length" class="sub2">名单为空，负责人可先添加成员姓名。</p>
              </div>
              <div class="roster-foot">
                <el-button v-if="team.canAddMember" size="small" @click="addMember(team)">＋ 添加成员</el-button>
                <a v-if="isOwner" class="btn-link" :href="api.expenseZipUrl(code, team.id)" download>
                  <el-button size="small" type="success" plain>附件 ZIP</el-button>
                </a>
              </div>
            </article>
          </div>
          <div v-if="!pld.teams.length" class="card">
            <el-empty description="还没有队伍" :image-size="80">
              <el-button v-if="isOwner" type="primary" @click="addTeam">＋ 添加第一个队伍</el-button>
            </el-empty>
          </div>
        </section>

        <section v-show="pageTab === 'stats'">
          <div class="card">
            <div class="stats-head">
              <div>
                <h3><BarChart3 :size="18" />统计汇总</h3>
                <p class="sub2">按费用类别、队伍和车次汇总。导出 Excel 与页面统计使用同一金额口径。</p>
              </div>
              <a class="btn-link" :href="api.expenseXlsxUrl(code)" download>
                <el-button type="success" plain><FileSpreadsheet :size="15" />导出 Excel</el-button>
              </a>
            </div>
            <div class="summary-grid">
              <div v-for="c in categories" :key="c.key" class="summary-card">
                <span class="summary-name">{{ c.num }} {{ c.name || c.zh }}</span>
                <b>¥{{ fmt(catAgg[c.key].total) }}</b>
                <span class="dim">{{ catAgg[c.key].count }} 条记录</span>
              </div>
            </div>
          </div>

          <div v-if="trainTree.length" class="card train-agg">
            <h3><TrainFront :size="18" />同车次车票</h3>
            <p class="sub2">共 {{ trainTotalN }} 张，¥{{ fmt(trainTree.reduce((s, g) => s + g.money, 0)) }}。点车次展开座位等级，再点座位查看乘客。</p>
            <div class="sum-bar" style="margin-top:10px">
              <button v-for="g in trainTree" :key="g.k" type="button"
                      class="sum-chip tr-chip" :class="{ 'tr-dim': g.no, on: trainOpenG.has(g.k) }"
                      :title="g.no ? '这些车票尚未填写车次' : `${g.n} 张，点击展开座位等级`"
                      @click="toggleTrain('G', g.k)">
                <span class="tr-caret" :class="{ open: trainOpenG.has(g.k) }">▸</span>
                <template v-if="g.no">未填车次</template>
                <template v-else>{{ g.date }} · {{ g.train }}</template>
                <b>×{{ g.n }} 张 ¥{{ fmt(g.money) }}</b>
              </button>
            </div>
            <div class="tr-panels">
              <div v-for="g in trainTree" v-show="trainOpenG.has(g.k)" :key="g.k" class="tr-panel" :class="{ 'tr-dim': g.no }">
                <div class="tr-ghead"><span class="tr-caret open">▸</span><b>{{ g.no ? '未填车次' : `${g.date} · ${g.train}` }}</b><i>×{{ g.n }} 张 ¥{{ fmt(g.money) }}</i></div>
                <div class="tr-seatbar">
                  <button v-for="s in g.seatArr" :key="s.k" type="button" class="tr-seat" :class="{ dim: s.noSeat, on: trainOpenS.has(s.k) }" @click="toggleTrain('S', s.k)">
                    <span class="tr-caret sm" :class="{ open: trainOpenS.has(s.k) }">▸</span>{{ s.noSeat ? '未填座位' : s.seat }}<b>×{{ s.n }} ¥{{ fmt(s.money) }}</b>
                  </button>
                </div>
                <div v-for="s in g.seatArr" v-show="trainOpenS.has(s.k)" :key="s.k" class="tr-leaves">
                  <div v-for="r in s.rows" :key="r.id" class="tr-leaf" :class="{ editable: canEditTrainLeaf(r.row) }"
                    @click="canEditTrainLeaf(r.row) && openEdit(r.row)">
                    <b class="tl-name"><UserRound :size="13" />{{ r.name }}</b><span class="tl-team">{{ r.teamName }}</span>
                    <span class="tl-route">{{ r.from || '?' }} → {{ r.to || '?' }}</span>
                    <span class="tl-money">¥{{ fmt(r.money) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <h3>按队伍汇总</h3>
            <div class="team-summary-list">
              <div v-for="team in teamSummary" :key="team.id" class="team-summary-row">
                <div><b>{{ teamLabel(team.name) }}</b><span class="dim"> {{ team.members }} 人 · {{ team.rows }} 条记录</span></div>
                <b class="money">¥{{ fmt(team.total) }}</b>
              </div>
              <div class="team-summary-row">
                <div><b>全项目统一支付</b><span class="dim"> {{ projPayRows.length }} 条记录</span></div>
                <b class="money">¥{{ fmt(projPayRows.reduce((s, r) => s + amountOfRow(r), 0)) }}</b>
              </div>
            </div>
          </div>
        </section>

        <section v-if="isOwner" v-show="pageTab === 'settings'" class="settings-grid">
          <div class="card">
            <h3><Settings :size="18" />项目设置</h3>
            <el-form label-position="top" class="setting-form">
              <el-form-item label="项目名称"><el-input v-model="settings.name" maxlength="40" show-word-limit /></el-form-item>
              <el-form-item label="关联竞赛"><el-input v-model="settings.event" maxlength="60" show-word-limit /></el-form-item>
              <el-form-item label="报销模板">
                <div v-if="canEditTemplate" class="setting-template">
                  <TemplateEditor v-model:preset="templatePreset" v-model:categories="customTemplateCategories" />
                  <p class="sub2 setting-hint">项目还没有费用记录，可调整费用类别、填写字段和附件类型；保存后生效。</p>
                </div>
                <div v-else class="setting-template locked">
                  <p class="sub2 setting-hint">项目已有 {{ pld.rows.length }} 条费用记录，报销模板已锁定，避免历史数据字段错位。</p>
                  <div class="template-categories">
                    <el-tag v-for="category in categories" :key="category.key" size="small" effect="plain">
                      {{ category.num }} {{ category.name || category.zh }}
                    </el-tag>
                  </div>
                </div>
              </el-form-item>
              <el-form-item label="填报状态">
                <el-switch v-model="settings.open" active-text="收集中" inactive-text="已截止" />
              </el-form-item>
              <el-form-item label="小队创建权限">
                <el-switch v-model="settings.allowMemberTeams" active-text="允许组员自建小队" inactive-text="仅负责人建队" />
                <p class="sub2 setting-hint">开启后，凭邀请码登录的组员可创建小队，创建者自动成为队长。</p>
              </el-form-item>
              <el-button type="primary" :loading="savingSettings" @click="saveSettings">保存项目设置</el-button>
            </el-form>
          </div>
          <div class="card">
            <h3>邀请与导出</h3>
            <p class="sub2">队员通过邀请码进入，认领姓名后即可填报。</p>
            <div class="invite-box">
              <el-input :model-value="inviteUrl" readonly />
              <el-button type="primary" plain @click="copyInvite">复制邀请链接</el-button>
            </div>
            <div class="settings-actions">
              <a class="btn-link" :href="api.expenseXlsxUrl(code)" download><el-button type="success" plain>导出 Excel</el-button></a>
              <a class="btn-link" :href="api.expenseZipUrl(code, 0)" download><el-button type="success" plain>全项目附件 ZIP</el-button></a>
            </div>
            <el-divider v-if="isPrimary" />
            <el-button v-if="isPrimary" type="danger" plain @click="deleteProject">删除报销项目</el-button>
          </div>
          <div v-if="isPrimary" class="card manager-card">
            <h3>项目负责人</h3>
            <p class="sub2">共同负责人可管理全部小队、成员和费用记录；项目创建者不可移除。</p>
            <div class="manager-list">
              <span v-for="manager in pld.managers" :key="manager.id" class="manager-chip">
                <el-tag size="small" :type="manager.is_primary ? 'primary' : 'info'" effect="plain">
                  {{ manager.is_primary ? '创建者' : '负责人' }}
                </el-tag>
                <span>{{ manager.display_name || manager.nickname || manager.username }}</span>
                <el-button v-if="!manager.is_primary" link type="danger" size="small" @click="removeManager(manager)">移除</el-button>
              </span>
            </div>
            <div class="manager-add">
              <el-select v-model="managerPick" filterable remote :remote-method="searchManagers"
                :loading="managerSearching" clearable placeholder="搜索用户名、昵称或真实姓名">
                <el-option v-for="user in managerOptions" :key="user.id" :label="user.display_name || user.username" :value="user.id" />
              </el-select>
              <el-button type="primary" plain @click="addManager">添加负责人</el-button>
            </div>
          </div>
        </section>

        <!-- 录入/编辑弹窗 -->
        <RowFormDialog v-if="dlg.open" v-model="dlg.open" :mode="dlg.mode" :row="dlg.row" :team-id="dlg.teamId"
                       :initial-cat="dlg.initialCat" :prefill="dlg.prefill" :teams="pld.teams" :members="pld.members"
                       :me="pld.me" :code="code" :categories="categories"
                       @saved="onSaved" @claim-lost="onClaimLost" />
        <el-dialog v-model="claimOpen" title="认领我的姓名" width="min(92vw, 620px)" append-to-body>
          <p class="claim-dialog-tip">一个浏览器在同一项目只能认领一个姓名。认领后仅能新增、修改和上传自己名下的记录。</p>
          <div v-for="t in pld.teams" :key="t.id" class="claim-dialog-team">
            <b>{{ teamLabel(t.name) }}</b>
            <div class="claim-chips">
              <el-tag v-for="m in membersOf(t.id)" :key="m.id" class="claim-tag"
                :type="m.isOwner ? 'danger' : (m.claimed ? 'info' : 'primary')" effect="plain"
                :class="{ disabled: m.isOwner || m.claimed }"
                @click="!m.isOwner && !m.claimed && claim(m.name)">
                {{ m.name }}{{ m.isOwner ? ' · 负责人' : m.claimed ? ' · 已认领' : ' · 点击认领' }}
              </el-tag>
            </div>
          </div>
          <el-empty v-if="!pld.teams.length" description="负责人尚未建立队伍和名单" :image-size="72" />
        </el-dialog>
      </template>
    </div>
  </div>
</template>

<style scoped>
.exp-head-meta { color: var(--text-2); font-size: 12px; }
.exp-wrap { width: 100%; max-width: none; margin: 0; }
.card { background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 14px; }
h2 { margin: 0 0 6px; font-size: 20px; }
h3 { margin: 0; font-size: 16px; }
.sub2 { color: var(--text-2); font-size: 12px; margin: 3px 0; }
.pv-hero { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.project-meta { color: var(--text-2); font-size: 12.5px; margin: 7px 0 0; }
.hero-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.stat-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
.stat-card { background: var(--card-bg); border: 1px solid var(--border); border-left: 4px solid var(--border-2);
  border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.stat-card.ok { border-left-color: #22c55e; }
.stat-card.warn { border-left-color: #f59e0b; }
.stat-card.primary { border-left-color: var(--primary); }
.sc-label { color: var(--text-2); font-size: 12px; }
.sc-num { font-size: 20px; color: var(--text); font-variant-numeric: tabular-nums; }
.sc-unit { color: var(--text-3); font-size: 11px; }
.grow { flex: 1; }
.btn-link { text-decoration: none; }
.hero-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }

.hero p { color: var(--text-2); line-height: 1.7; margin: 8px 0 12px; }
.steps { display: flex; flex-wrap: wrap; gap: 8px; }
.steps span { background: var(--surface-2); padding: 4px 10px; border-radius: 20px; font-size: 13px; }

.enter-row { display: flex; gap: 8px; }
.enter-row .el-input { flex: 1; }
.back-row { display: flex; align-items: center; gap: 10px; margin: 2px 0 12px; }
.mi-main { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

.mine-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.mine-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0; border-top: 1px dashed var(--border); flex-wrap: wrap; }
.mi-name { font-weight: 600; margin-right: 6px; }
.mi-sub { color: var(--text-2); font-size: 12px; margin-left: 4px; }

.need-login { text-align: center; }

.center-load { display: flex; justify-content: center; padding: 60px 0; }
/* 同项目刷新忙碌态：内容不卸载（保住滚动位置），半透明禁点 + 顶部浮动"更新中"提示 */
.exp-wrap.busy { opacity: 0.6; pointer-events: none; }
.exp-wrap.busy::after {
  content: '更新中…';
  position: fixed; left: 50%; top: 14px; transform: translateX(-50%);
  background: var(--card-bg); border: 1px solid var(--border); color: var(--text);
  padding: 5px 14px; border-radius: 20px; font-size: 13px; z-index: 3001;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12); pointer-events: none;
}

.head-main .sub2 { margin: 0; }
.sum-bar { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
.sum-chip { background: var(--surface-2); padding: 4px 10px; border-radius: 8px; font-size: 13px; color: var(--text-2); }
.sum-chip b { color: var(--text); }
.sum-chip i { font-style: normal; font-size: 11px; opacity: .7; }
.sum-chip.total { background: var(--primary-tint); color: var(--primary-dark); }
.sum-chip.total b { color: var(--primary); }
.train-agg { margin-top: 8px; }
.sum-chip.tr-dim { opacity: .72; border: 1px dashed var(--border); }
/* 大类 chip 改按钮：reset 回 span 外观 */
.tr-chip { font: inherit; line-height: inherit; border: 1px solid transparent; cursor: pointer;
  display: inline-flex; align-items: center; gap: 4px; }
.tr-chip:hover { border-color: var(--primary); }
.tr-chip.on { background: var(--primary-tint); border-color: var(--primary); }
.tr-chip.on b { color: var(--primary); }
.tr-caret { display: inline-block; transition: transform .15s ease; font-size: 10px; opacity: .6; }
.tr-caret.open { transform: rotate(90deg); opacity: 1; }
.tr-caret.sm { font-size: 9px; }
/* 展开面板：限高内部滚动，避免展开多个大车次把头卡撑得过长 */
.tr-panels { max-height: min(38vh, 320px); overflow-y: auto; margin-top: 6px;
  display: flex; flex-direction: column; gap: 4px; }
.tr-panel { border-top: 1px dashed var(--border); padding: 6px 2px 2px; }
.tr-ghead { display: flex; align-items: baseline; gap: 6px; font-size: 13px; margin-bottom: 2px; }
.tr-ghead i { font-style: normal; font-size: 12px; color: var(--text-2); }
.tr-seatbar { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 2px 14px; }
.tr-seat { font: inherit; font-size: 12px; cursor: pointer; border: 1px solid var(--border);
  background: var(--surface-2); color: var(--text-2); border-radius: 12px; padding: 2px 10px;
  display: inline-flex; align-items: center; gap: 4px; }
.tr-seat b { color: var(--text); font-weight: 600; }
.tr-seat:hover { border-color: var(--primary); }
.tr-seat.on { background: var(--primary-tint); border-color: var(--primary); color: var(--primary-dark); }
.tr-seat.on b { color: var(--primary); }
.tr-seat.dim { opacity: .72; border-style: dashed; }
.tr-leaves { padding-left: 28px; display: flex; flex-direction: column; }
.tr-leaf { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;
  padding: 3px 8px; border-radius: 6px; font-size: 13px; }
.tr-leaf.editable { cursor: pointer; }
.tr-leaf.editable:hover { background: var(--surface-2); }
.tl-team { color: var(--text-2); font-size: 11px; background: var(--surface-3);
  border: 1px solid var(--border); padding: 0 8px; border-radius: 10px; }
.tl-route { color: var(--text-2); font-size: 12px; }
.tl-money { margin-left: auto; font-weight: 600; }
.tl-edit { color: var(--primary); font-size: 12px; }
.head-ops { display: flex; gap: 6px; flex-wrap: wrap; }
.head-ops .el-button, .head-ops a { margin-left: 0; }

.who { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ok-dot { width: 8px; height: 8px; background: #22c55e; border-radius: 50%; display: inline-block; }
.muted-dot { width: 8px; height: 8px; background: var(--border-2); border-radius: 50%; display: inline-block; }
.my-total { color: var(--primary); }
.claim-tip { margin: 0 0 8px; color: var(--text-2); }
.claim-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.claim-group { font-size: 12px; color: var(--text-2); margin-right: 2px; }
.claim-tag { cursor: pointer; }
.claim-tag.disabled { cursor: not-allowed; }
.claim-dialog-tip { color: var(--text-2); font-size: 13px; line-height: 1.7; margin: 0 0 14px; }
.claim-dialog-team { padding: 12px 0; border-top: 1px dashed var(--border); }
.claim-dialog-team > b { display: block; margin-bottom: 8px; }

.team-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.pp-head { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pp-card { border-color: #f59e0b55; } /* 全项目统一支付区块：琥珀描边与普通队伍卡区分 */
.team-ops { display: flex; gap: 6px; }
.team-ops .el-button { margin-left: 0; }
.member-row { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 4px; }
.member-chip { display: inline-flex; align-items: center; gap: 4px; background: var(--surface-3); border: 1px solid var(--border); padding: 3px 8px; border-radius: 14px; font-size: 13px; }
.m-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--border); }
.m-dot.ok { background: #22c55e; }
.m-more { cursor: pointer; color: var(--text-2); padding: 0 2px; }
.roster-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.roster-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.roster-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.roster-team { margin-bottom: 0; }
.roster-foot { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.team-suffix { margin-left: 1px; }
.stats-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 14px; }
.summary-card { border: 1px solid var(--border); border-radius: 8px; padding: 12px; background: var(--surface-1); display: flex; flex-direction: column; gap: 4px; }
.summary-card b { font-size: 18px; color: var(--primary); font-variant-numeric: tabular-nums; }
.summary-name { color: var(--text-2); font-size: 12.5px; }
.team-summary-list { margin-top: 10px; }
.team-summary-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 2px; border-bottom: 1px solid var(--border); }
.money { color: var(--primary); font-variant-numeric: tabular-nums; }
.settings-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(280px, .85fr); gap: 14px; }
.setting-form { margin-top: 14px; }
.setting-hint { width: 100%; margin-top: 5px; }
.setting-template { width: 100%; }
.setting-template.locked { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: var(--surface-1); }
.template-categories { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.invite-box { display: flex; gap: 8px; margin-top: 14px; }
.invite-box .el-input { flex: 1; }
.settings-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.manager-card { grid-column: 1 / -1; }
.manager-list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.manager-chip { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); border-radius: 999px; padding: 4px 8px; font-size: 12.5px; }
.manager-add { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
.manager-add .el-select { flex: 1; min-width: 240px; }

.cat-block { border: 1px solid var(--border); border-radius: 10px; padding: 8px 10px; margin-top: 8px; }
.cat-head { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 6px; }
.cat-add { margin-left: auto; }
.cat-title { font-weight: 600; }
.cat-total { color: var(--text-2); font-size: 12px; margin-left: 8px; }
.cat-empty { color: var(--text-2); font-size: 12px; padding: 4px 2px; }
/* 主体横向标签条（全项目统一支付 + 各队）：溢出可横向滚动 —— 细滚动条可见可拖、鼠标滚轮/触控板横滚 */
.exp-tabbar { display: flex; gap: 6px; align-items: center; overflow-x: auto; overflow-y: hidden; padding: 2px 2px 6px;
  scrollbar-width: thin; scrollbar-color: var(--border) transparent; }
.exp-tabbar::-webkit-scrollbar { height: 6px; }
.exp-tabbar::-webkit-scrollbar-track { background: transparent; }
.exp-tabbar::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
.exp-tabbar::-webkit-scrollbar-thumb:hover { background: var(--primary); }
.tabchip { flex: none; white-space: nowrap; font: inherit; border: 1px solid var(--border); background: var(--surface-2);
  color: var(--text-2); border-radius: 18px; padding: 5px 12px; font-size: 13px; cursor: pointer; transition: all .15s; }
.tabchip:hover { border-color: var(--primary); }
.tabchip.on { background: var(--primary-tint); border-color: var(--primary); color: var(--primary-dark); font-weight: 600; }
.tab-sub { font-style: normal; opacity: .72; font-size: 11px; margin-left: 6px; font-weight: 400; }
.foot-note { text-align: center; color: var(--text-2); font-size: 12px; margin: 4px 0 20px; }
@media (max-width: 768px) {
  .tabchip { font-size: 12px; padding: 4px 9px; }
  .pv-hero, .roster-head, .stats-head { flex-direction: column; }
  .hero-actions { width: 100%; justify-content: flex-start; }
  .stat-cards, .summary-grid { grid-template-columns: repeat(2, 1fr); }
  .roster-grid, .settings-grid { grid-template-columns: 1fr; }
  .invite-box { flex-direction: column; }
  .sc-num { font-size: 17px; }
}
.dim-tip { color: var(--text-2); font-size: 13px; margin: 0 0 10px; line-height: 1.7; }
.dim-tip .el-empty__description + * { margin-top: 8px; }
.exp-wrap h3 > svg { vertical-align: -3px; margin-right: 6px; }
.tl-name { display: inline-flex; align-items: center; gap: 4px; }
.el-dropdown-menu__item svg { vertical-align: -2px; margin-right: 6px; }
</style>
