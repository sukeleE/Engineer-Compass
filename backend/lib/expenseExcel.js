// 报销整理·xlsx 导出（SheetJS CE 已在依赖中，importPlan.js 同款用法）
// 布局：Sheet1 汇总 = 队伍→成员 两级展开（成员行×各类金额 + 个人合计，队小计/总计 =SUM 页内公式）
//       全项目统一支付块（team_id 为空的项目级行）在各队伍块之后、总计行之前，同样进 blocks → 计入全部总计
//       Sheet2 同车次统计（2026-09-14，有 train 行才出）：大类 出发日期+车次 → 座位等级小类 → 乘客票，
//         小类/大类/总计 =SUM 公式 + 与汇总表②车票列的跨表对账格（差额应为 0）
//       每队伍一个 sheet + 「全项目统一支付」sheet（各类块纵向堆叠全字段，金额 number，块小计/页底总计 =SUM）
// 行序：队伍内按名单顺序（同人按录入先后），公用"队伍"行置末；项目级 sheet 按录入先后
//       末 Sheet 附件清单（负责人逐槽核对是否交齐）
// 统计口径（2026-09-03 定）：金额记出钱人（垫付人）名下 →（下午修订）帮付三字段已删除，不再有"被代付人"；
//       涵盖的人写在「统一支付范围」列（'全部成员'=本队 / '全体成员'=整个项目 / 顿号名单=勾选，快照文本）
//       公用耗材行（owner_name='队伍'）在汇总单列"队伍（公用耗材）"行，不计入任何成员
//       全项目统一支付块（2026-09-03）：项目级行（team_id 空）在汇总独立块、独立 sheet、附件清单标"全项目统一支付"
//       ⑥零散票据（2026-09-03 下午）：第六类仅项目级行；汇总共六类金额列（C..H），个人合计 =SUM(C:H)
// 注意：CE 无法写单元格样式（无填充/字体）；aoa_to_sheet 不会把 "=…" 字符串当公式
//       → 公式一律旁路收集，sheet 建成后以 {t:'n', f} cell 覆盖
// 行号换算：aoa 索引 i → Excel 显示行 i+1（aoa[0]=第1行）
import * as XLSX from 'xlsx';
import {
  CATEGORIES, safeParseData, sanitizeName, fmtBytes,
  fieldsOfCategory, slotsOfCategory, sumMoneyForCategory,
} from './expenseMeta.js';

const L = (ci) => XLSX.utils.encode_col(ci); // 0-based 列号 → 列字母

// 文本注入防护：以 = + - @ 开头的用户文本会被 Excel 当作公式 → 统一加 ' 前缀
function cellSafe(v) {
  const s = String(v ?? '');
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}
// 金额只落 number；非数/负值兜底空
function cellNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : '';
}

// sheet 名清洗（Excel 非法字符 / ≤31 字 / 重名去重）
function sheetName(name, used) {
  let s = sanitizeName(String(name), 28).replace(/[[\]:*?/\\]/g, '');
  if (!s) s = '队伍';
  let out = s;
  let i = 2;
  while (used.has(out)) out = `${s}(${i++})`;
  used.add(out);
  return out;
}

const catIdx = (key, categories) => categories.findIndex((c) => c.key === key);
const NZERO = (categories) => new Array(categories.length).fill(0);
// 出钱人 → 各类金额合计（口径=垫付合计记出钱人名下）
function ownerSum(rowList, categories) {
  const ot = new Map();
  for (const x of rowList) {
    const idx = catIdx(x.category, categories);
    if (idx < 0) continue;
    if (!ot.has(x.owner_name)) ot.set(x.owner_name, NZERO(categories));
    const category = categories[idx];
    ot.get(x.owner_name)[idx] += sumMoneyForCategory(category, safeParseData(x.data));
  }
  return ot;
}

// 类别块纵向堆叠的明细 sheet 数据（队伍 sheet / 全项目统一支付 sheet 共用）；sortedRows 需已按展示序排好
function detailArrays(sortedRows, attsByRow, categories) {
  const aoaT = [];
  const merges = [];
  const subs = []; // {col(0-based money 列), first, subR}
  let maxCols = 1;
  for (const c of categories) {
    const catRows = sortedRows.filter((x) => x.category === c.key);
    if (!catRows.length) continue;
    const catFields = fieldsOfCategory(c);
    const catSlots = slotsOfCategory(c);
    // 统一支付范围列：仅当该类别内存在统一支付行才带出（meta 每类都含此键，普通表不空列）
    const anyScope = catRows.some((x) => String(safeParseData(x.data)['统一支付范围'] || '').trim());
    const colDefs = anyScope ? catFields : catFields.filter((f) => f.type !== 'multi');
    const cols = ['成员姓名', ...colDefs.map((f) => f.label), '附件文件'];
    const w = cols.length;
    maxCols = Math.max(maxCols, w);
    const titleR = aoaT.length;
    aoaT.push([`${c.num} ${c.name || c.zh}（金额单位：元；附件原件见 ZIP 包）`]);
    merges.push({ s: { r: titleR, c: 0 }, e: { r: titleR, c: w - 1 } });
    aoaT.push(cols);
    const moneyCol = 1 + catFields.findIndex((f) => f.key === c.sumKey);
    const firstD = aoaT.length;
    for (const x of catRows) {
      const d = safeParseData(x.data);
      const rowArr = [cellSafe(x.owner_name)];
      for (const f of colDefs) {
        rowArr.push(f.type === 'money' ? cellNum(d[f.key]) : cellSafe(d[f.key]));
      }
      rowArr.push((attsByRow.get(x.id) || []).map((a) =>
        `${catSlots.find((s) => s.key === a.slot)?.label || a.slot}：${a.orig_name}`).join('；'));
      aoaT.push(rowArr);
    }
    const subR = aoaT.length; // 小计行 aoa idx
    aoaT.push([`小计（${c.name || c.zh}）`]);
    merges.push({ s: { r: subR, c: 0 }, e: { r: subR, c: moneyCol - 1 } });
    subs.push({ col: moneyCol, first: firstD, subR });
  }
  return { aoaT, merges, subs, maxCols };
}

// 同车次三级统计 sheet 数据（2026-09-14）：大类=出发日期+车次 → 座位等级小类 → 乘客票（叶子）
// 与前端 ExpenseView.vue 的 trainTree 是**镜像实现**（前后端不共享模块）——
// 归桶哨兵（车次空='unfilled' 单一沉底组、座位空='__none__' 小类沉底）/排序口径改动必须两处同步。
// 8 列：出发日期|车次|座位等级|成员姓名|队伍|出发地|到达地|金额（H 列）；叶子行 A/B/C 重复填值不合并，便于 Excel 筛选排序
// 返回公式行号：seatSubs 座位小计（区间 SUM）、groupTotals 大类合计（逗号枚举各小类小计格，避免跨区间双算）、
//   grandR 车票总计、checkR 与「汇总」②车票列的对账行
function trainStatArrays(trainRows, teamNameById, { sumSheetName, sumGrandR }) {
  const MONEY_COL = 7; // H
  const groups = new Map();
  for (const x of trainRows) {
    const d = safeParseData(x.data);
    const date = String(d['出发时间'] || '').trim();
    const train = String(d['车次'] || '').trim();
    const seat = String(d['座位等级'] || '').trim();
    const no = !train;
    const gk = no ? 'unfilled' : `g|${date}|${train}`;
    let g = groups.get(gk);
    if (!g) { g = { k: gk, no, date, train, n: 0, money: 0, seats: new Map() }; groups.set(gk, g); }
    const sk = `${gk}|s|${seat || '__none__'}`;
    let s = g.seats.get(sk);
    if (!s) { s = { k: sk, seat, noSeat: !seat, n: 0, money: 0, rows: [] }; g.seats.set(sk, s); }
    const money = sumMoneyForCategory({ sumKey: '金额' }, d);
    g.n += 1; s.n += 1; g.money += money; s.money += money;
    s.rows.push({
      id: x.id,
      name: x.owner_name,
      teamName: x.team_id == null ? '全项目统一支付' : (teamNameById.get(x.team_id) || ''),
      date,
      from: String(d['出发地'] || '').trim(),
      to: String(d['到达地'] || '').trim(),
      money,
    });
  }
  const gArr = [...groups.values()];
  gArr.sort((a, b) => (a.no !== b.no ? (a.no ? 1 : -1)
    : a.date < b.date ? -1 : a.date > b.date ? 1
      : a.train < b.train ? -1 : a.train > b.train ? 1 : 0));
  for (const g of gArr) {
    g.seatArr = [...g.seats.values()];
    g.seatArr.sort((a, b) => (a.noSeat !== b.noSeat ? (a.noSeat ? 1 : -1)
      : a.seat < b.seat ? -1 : a.seat > b.seat ? 1 : 0));
    for (const s of g.seatArr) s.rows.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id));
  }

  const aoaT = [
    ['同车次车票统计：出发日期＋车次 为大类，座位等级为小类（金额单位：元；空白车次/座位为历史行漏填）'],
    ['出发日期', '车次', '座位等级', '成员姓名', '队伍', '出发地', '到达地', '金额'],
  ];
  const merges = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }];
  const seatSubs = [];
  const groupTotals = [];
  let totalN = 0;
  for (const g of gArr) {
    totalN += g.n;
    const subCells = [];
    for (const s of g.seatArr) {
      const first = aoaT.length;
      for (const r of s.rows) {
        aoaT.push([
          g.no ? cellSafe(r.date) : cellSafe(g.date),
          g.no ? '' : cellSafe(g.train),
          cellSafe(s.seat), cellSafe(r.name), cellSafe(r.teamName),
          cellSafe(r.from), cellSafe(r.to), cellNum(r.money),
        ]);
      }
      const subR = aoaT.length;
      aoaT.push([null, null, null, `小计（${s.noSeat ? '未填座位' : s.seat}）`]);
      merges.push({ s: { r: subR, c: 3 }, e: { r: subR, c: 6 } });
      seatSubs.push({ r: subR, first });
      subCells.push(subR);
    }
    const gR = aoaT.length;
    aoaT.push([`合计（${g.no ? '未填车次' : `${g.date} · ${g.train}`} · ${g.n} 张）`]);
    merges.push({ s: { r: gR, c: 0 }, e: { r: gR, c: 6 } });
    groupTotals.push({ r: gR, cells: subCells });
  }
  const grandR = aoaT.length;
  aoaT.push([`车票总计（同车次统计 · ${totalN} 张）`]);
  merges.push({ s: { r: grandR, c: 0 }, e: { r: grandR, c: 6 } });
  let checkR = -1;
  if (sumGrandR >= 0) {
    checkR = aoaT.length;
    aoaT.push(['对账（本总计 －「汇总」表②车票总额，差额应为 0）']);
    merges.push({ s: { r: checkR, c: 0 }, e: { r: checkR, c: 6 } });
  }
  const noteR = aoaT.length;
  aoaT.push(['注：大类按出发日期＋车次聚合，展开座位等级后逐张列出乘客票；队名「全项目统一支付」=项目级行（不属任何队伍）；金额口径与「汇总」表②车票完全一致。生成时间见各队伍明细表。']);
  merges.push({ s: { r: noteR, c: 0 }, e: { r: noteR, c: 7 } });
  return { aoaT, merges, seatSubs, groupTotals, grandR, checkR, totalN, moneyCol: MONEY_COL, sumSheetName };
}

/**
 * rows: [{id, team_id(可空=NULL=全项目统一支付), category, owner_name, data(string JSON)}]
 * atts: [{row_id, slot, orig_name, size}]
 * teams: [{id, name}]（需按展示顺序传入）
 * members: [{id, team_id, name, ord}]（名单；汇总按此列出每个人查漏；缺参时退化为按行 owner 归集）
 * 返回 xlsx Buffer
 */
export function buildExpenseWorkbook({ project, teams, members, rows, atts, categories }) {
  const cats = Array.isArray(categories) && categories.length ? categories : CATEGORIES;
  const wb = XLSX.utils.book_new();
  const pname = cellSafe(project.name || '报销项目');
  const ev = cellSafe(project.event || '');
  const nowStr = new Date().toLocaleString('zh-CN', { hour12: false });
  const attsByRow = new Map();
  for (const a of atts) {
    if (!attsByRow.has(a.row_id)) attsByRow.set(a.row_id, []);
    attsByRow.get(a.row_id).push(a);
  }
  const usedSheets = new Set();
  const projRows = rows.filter((x) => x.team_id == null); // 全项目统一支付行（项目级区块）

  // ---------- Sheet1 汇总：队伍 → 成员 两级 + 全项目统一支付块（均 =SUM 页内公式）----------
  // 名单成员无记录也照列（负责人一望即知谁还没填）；公用耗材行单列"队伍（公用耗材）"
  // 列布局随项目模板类别：0 队伍 / 1 成员 / 2..(1+N) 各类金额 / 2+N 个人合计
  const N = cats.length;
  const moneyLo = 2, moneyHi = 1 + N, totalCol = 2 + N;
  const mSum = [{ s: { r: 0, c: 0 }, e: { r: 0, c: totalCol } }]; // 首行大标题跨全表
  const aoa = [[`「${pname}」费用汇总${ev ? `（${ev}）` : ''}　金额单位：元　成员金额=垫付合计　生成：${nowStr}`],
    ['队伍', '成员', ...cats.map((c) => `${c.num}${c.name || c.zh}`), '个人合计']];
  const blocks = []; // 每队+全项目块 { first: 首行 aoa idx, subR: 小计行 aoa idx }
  for (const t of teams) {
    const tRows = rows.filter((x) => x.team_id === t.id);
    const roster = (members || []).filter((m) => m.team_id === t.id);
    if (!roster.length && !tRows.length) continue;
    const ownerTot = ownerSum(tRows, cats);
    // 行序：名单在前（未认领也列）、其余 owner（如公用"队伍"）按行录入先后追加
    const lines = [...roster.map((m) => m.name)];
    for (const nm of ownerTot.keys()) if (!lines.includes(nm)) lines.push(nm);
    if (!lines.length) continue;
    const first = aoa.length;
    for (let i = 0; i < lines.length; i++) {
      const nm = lines[i];
      // 队行不含零散票据（服务端 400），⑥列对队伍恒 0 —— 与"无记录类别显 0"同风格，不做特判
      aoa.push([i === 0 ? cellSafe(t.name) : '', cellSafe(nm === '队伍' ? '队伍（公用耗材）' : nm),
        ...(ownerTot.get(nm) || NZERO(cats))]);
    }
    const subR = aoa.length; // 小计行将占此 aoa idx
    blocks.push({ first, subR });
    aoa.push([null, '小计']);
    mSum.push({ s: { r: first, c: 0 }, e: { r: subR, c: 0 } }); // 队伍列纵向合并（含小计行）
  }
  // 全项目统一支付块（含⑥零散票据）：紧随队伍块、先于总计行（block 结构同队伍 → 公式自动覆盖）
  if (projRows.length) {
    const ownerTot = ownerSum(projRows, cats);
    const first = aoa.length;
    let firstLine = true;
    for (const nm of ownerTot.keys()) {
      aoa.push([firstLine ? cellSafe('全项目统一支付') : '', cellSafe(nm), ...(ownerTot.get(nm) || NZERO(cats))]);
      firstLine = false;
    }
    const subR = aoa.length;
    blocks.push({ first, subR });
    aoa.push([null, '小计']);
    mSum.push({ s: { r: first, c: 0 }, e: { r: subR, c: 0 } });
  }
  let grandR = -1;
  if (blocks.length) {
    grandR = aoa.length;
    aoa.push(['总计（各队伍小计＋全项目统一支付小计）', null]);
    mSum.push({ s: { r: grandR, c: 0 }, e: { r: grandR, c: 1 } });
  }
  const noteR = aoa.length;
  aoa.push(['注：成员金额=该人名下垫付合计（谁出钱记谁名下）。一张票据涵盖多人时，涵盖的人写在明细的「统一支付范围」列（勾选名单快照）。公用耗材行的"队伍（公用耗材）"不计入成员。"全项目统一支付"块=项目级记录（不属任何队伍：统一垫付 + ⑥零散票据）。附件原件按队伍/项目在网页下载 ZIP。']);
  mSum.push({ s: { r: noteR, c: 0 }, e: { r: noteR, c: totalCol } });
  const wsSum = XLSX.utils.aoa_to_sheet(aoa);
  for (const b of blocks) {
    for (let r = b.first; r < b.subR; r++) { // 每个成员行：个人合计 =SUM(本行各类金额)
      wsSum[XLSX.utils.encode_cell({ r, c: totalCol })] =
        { t: 'n', f: `=SUM(${L(moneyLo)}${r + 1}:${L(moneyHi)}${r + 1})` };
    }
    for (let c = moneyLo; c <= moneyHi; c++) { // 块小计每列 =SUM(本块成员行)
      wsSum[XLSX.utils.encode_cell({ r: b.subR, c })] =
        { t: 'n', f: `=SUM(${L(c)}${b.first + 1}:${L(c)}${b.subR})` };
    }
    // 小计行的"个人合计"格 = 该行各类小计横向之和
    wsSum[XLSX.utils.encode_cell({ r: b.subR, c: totalCol })] =
      { t: 'n', f: `=SUM(${L(moneyLo)}${b.subR + 1}:${L(moneyHi)}${b.subR + 1})` };
  }
  if (grandR >= 0) {
    for (let c = moneyLo; c <= totalCol; c++) { // 全部总计每列 =SUM(各块小计行同列，含全项目统一支付块)
      wsSum[XLSX.utils.encode_cell({ r: grandR, c })] =
        { t: 'n', f: `=SUM(${blocks.map((b) => `${L(c)}${b.subR + 1}`).join(',')})` };
    }
  }
  wsSum['!merges'] = mSum;
  wsSum['!cols'] = [{ wch: 16 }, { wch: 20 }, ...Array(N).fill({ wch: 10 }), { wch: 11 }];
  // 提变量：同车次统计 sheet 的对账公式要跨表引用本名（sheetName 可能去重，不能硬编码「汇总」）
  const sumSheetName = sheetName('汇总', usedSheets);
  XLSX.utils.book_append_sheet(wb, wsSum, sumSheetName);

  // ---------- Sheet2 同车次统计（大类 日期+车次 → 座位等级 → 乘客票；无 train 行则整表跳过）----------
  const trainRowsAll = rows.filter((x) => x.category === 'train');
  if (trainRowsAll.length) {
    const teamNameById = new Map(teams.map((t) => [t.id, t.name]));
    const st = trainStatArrays(trainRowsAll, teamNameById, { sumSheetName, sumGrandR: grandR });
    const wsTr = XLSX.utils.aoa_to_sheet(st.aoaT);
    const HC = L(st.moneyCol);
    for (const s of st.seatSubs) { // 座位小类小计 =SUM(本小类叶子区间)
      wsTr[XLSX.utils.encode_cell({ r: s.r, c: st.moneyCol })] =
        { t: 'n', f: `=SUM(${HC}${s.first + 1}:${HC}${s.r})` };
    }
    for (const g of st.groupTotals) { // 大类合计=枚举各小类小计格（不用跨小计区间，防双算）
      wsTr[XLSX.utils.encode_cell({ r: g.r, c: st.moneyCol })] =
        { t: 'n', f: `=SUM(${g.cells.map((r) => `${HC}${r + 1}`).join(',')})` };
    }
    wsTr[XLSX.utils.encode_cell({ r: st.grandR, c: st.moneyCol })] =
      { t: 'n', f: `=SUM(${st.groupTotals.map((g) => `${HC}${g.r + 1}`).join(',')})` };
    if (st.checkR >= 0 && grandR >= 0) {
      // 汇总表②车票列字母 = moneyLo + catIdx('train')（reg 是第 0 类，train=1 → D）
      const trainColL = L(moneyLo + catIdx('train', cats));
      wsTr[XLSX.utils.encode_cell({ r: st.checkR, c: st.moneyCol })] =
        { t: 'n', f: `=ROUND(${HC}${st.grandR + 1}-'${sumSheetName}'!${trainColL}${grandR + 1},2)` };
    }
    wsTr['!merges'] = st.merges;
    wsTr['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, wsTr, sheetName('同车次统计', usedSheets));
  }

  // ---------- 每队伍一 sheet（原有布局不变）----------
  for (const t of teams) {
    const tRows = rows.filter((x) => x.team_id === t.id);
    if (!tRows.length) continue;
    // 名单顺序排名（同队内）；公用"队伍"置末；名单外的 owner（理论不该有）放名单后
    const mOrder = new Map((members || []).filter((m) => m.team_id === t.id).map((m, i) => [m.name, i]));
    const rankOf = (nm) => (nm === '队伍' ? 9e8 : (mOrder.has(nm) ? mOrder.get(nm) : 5e8));
    const sorted = [...tRows].sort((a, b) => rankOf(a.owner_name) - rankOf(b.owner_name) || a.id - b.id);
    const { aoaT, merges, subs, maxCols } = detailArrays(sorted, attsByRow, cats);
    const grandR = aoaT.length;
    aoaT.push(['本队总计（五类之和）']);
    merges.push({ s: { r: grandR, c: 0 }, e: { r: grandR, c: Math.max(0, maxCols - 2) } });
    const noteR = aoaT.length;
    aoaT.push([`附件原件按队伍在网页「下载附件 ZIP」获取（发票/查验/凭证/清单/使用图）；生成时间 ${nowStr}`]);
    merges.push({ s: { r: noteR, c: 0 }, e: { r: noteR, c: maxCols - 1 } });

    const ws = XLSX.utils.aoa_to_sheet(aoaT);
    for (const s of subs) {
      const colL = L(s.col);
      ws[XLSX.utils.encode_cell({ r: s.subR, c: s.col })] =
        { t: 'n', f: `=SUM(${colL}${s.first + 1}:${colL}${s.subR})` };
    }
    // 页底总计 =SUM(各块小计格)，列取全表最宽列（跨块列号不同也没关系：不同行）
    if (subs.length) {
      ws[XLSX.utils.encode_cell({ r: grandR, c: maxCols - 1 })] =
        { t: 'n', f: `=SUM(${subs.map((s) => `${L(s.col)}${s.subR + 1}`).join(',')})` };
    }
    ws['!merges'] = merges;
    ws['!cols'] = [{ wch: 10 }, ...Array(Math.max(0, maxCols - 1)).fill({ wch: 24 })];
    XLSX.utils.book_append_sheet(wb, ws, sheetName(t.name, usedSheets));
  }

  // ---------- 全项目统一支付 sheet（项目级行明细：统一垫付＋⑥零散票据，不属任何队伍；涵盖的人见各行「统一支付范围」列）----------
  if (projRows.length) {
    const { aoaT, merges, subs, maxCols } = detailArrays([...projRows].sort((a, b) => a.id - b.id), attsByRow, cats);
    const grandR = aoaT.length;
    aoaT.push(['全项目统一支付总计']);
    merges.push({ s: { r: grandR, c: 0 }, e: { r: grandR, c: Math.max(0, maxCols - 2) } });
    const noteR = aoaT.length;
    aoaT.push([`本表为项目级统一支付明细：不属任何队伍（统一垫付＋⑥零散票据），涵盖的人见各行「统一支付范围」列（可跨队勾选）；金额记出钱人（垫付人）名下。附件原件在网页「全项目统一支付」区下载附件 ZIP；生成时间 ${nowStr}`]);
    merges.push({ s: { r: noteR, c: 0 }, e: { r: noteR, c: maxCols - 1 } });

    const ws = XLSX.utils.aoa_to_sheet(aoaT);
    for (const s of subs) {
      const colL = L(s.col);
      ws[XLSX.utils.encode_cell({ r: s.subR, c: s.col })] =
        { t: 'n', f: `=SUM(${colL}${s.first + 1}:${colL}${s.subR})` };
    }
    if (subs.length) {
      ws[XLSX.utils.encode_cell({ r: grandR, c: maxCols - 1 })] =
        { t: 'n', f: `=SUM(${subs.map((s) => `${L(s.col)}${s.subR + 1}`).join(',')})` };
    }
    ws['!merges'] = merges;
    ws['!cols'] = [{ wch: 10 }, ...Array(Math.max(0, maxCols - 1)).fill({ wch: 24 })];
    XLSX.utils.book_append_sheet(wb, ws, sheetName('全项目统一支付', usedSheets));
  }

  // ---------- 附件清单（队伍 + 全项目统一支付行）----------
  const attAoa = [['队伍', '分类', '成员', '附件槽位', '文件名', '大小']];
  const pushAttLines = (tlabel, catRows) => {
    for (const x of catRows) {
      const cf = cats[catIdx(x.category, cats)];
      const list = attsByRow.get(x.id) || [];
      if (!list.length) {
        attAoa.push([tlabel, `${cf.num}${cf.zh}`, cellSafe(x.owner_name), '', '（该行无附件）', '']);
        continue;
      }
      for (const a of list) {
        const slot = slotsOfCategory(cf).find((s) => s.key === a.slot)?.label || a.slot;
        attAoa.push([tlabel, `${cf.num}${cf.name || cf.zh}`, cellSafe(x.owner_name), slot, cellSafe(a.orig_name), fmtBytes(a.size)]);
      }
    }
  };
  for (const t of teams) {
    for (const c of cats) {
      pushAttLines(cellSafe(t.name), rows.filter((x) => x.team_id === t.id && x.category === c.key));
    }
  }
  for (const c of cats) {
    pushAttLines('全项目统一支付', projRows.filter((x) => x.category === c.key));
  }
  if (attAoa.length === 1) attAoa.push(['（暂无记录）']);
  const wsAtt = XLSX.utils.aoa_to_sheet(attAoa);
  wsAtt['!cols'] = [{ wch: 16 }, { wch: 10 }, { wch: 12 }, { wch: 18 }, { wch: 42 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsAtt, sheetName('附件清单', usedSheets));

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
