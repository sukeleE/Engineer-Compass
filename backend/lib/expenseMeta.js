// 报销整理·分类元数据（后端权威副本）
// ⚠️ 与前端 src/utils/expenseMeta.js 保持同步 —— 改本文件必须同步改前端，反之亦然
// row.data 的 JSON 键使用中文（与 Excel 列名同源）；金额存 JSON number；是/否为三态 ''|'是'|'否'
export const CATEGORIES = [
  { key: 'reg', zh: '报名费', num: '①', folder: '01报名费', sumKey: '金额' },
  { key: 'train', zh: '车票', num: '②', folder: '02车票', sumKey: '金额' },
  { key: 'hotel', zh: '住宿', num: '③', folder: '03住宿', sumKey: '实付金额' },
  { key: 'mail', zh: '邮寄费', num: '④', folder: '04邮寄费', sumKey: '金额' },
  { key: 'prop', zh: '耗材道具', num: '⑤', folder: '05耗材道具', sumKey: '金额' },
  // ⑥零散票据（2026-09-03）：含多人/跨队的一张票据文件，仅"全项目统一支付"区可录（队行 misc 400）
  { key: 'misc', zh: '零散票据', num: '⑥', folder: '06零散票据', sumKey: '金额' },
];
export const CAT_KEYS = CATEGORIES.map((c) => c.key);
export const catMeta = (cat) => CATEGORIES.find((c) => c.key === cat);

// 字段定义（type: text | money | yn | textarea | date | multi；text 默认 ≤40 字，max 可覆盖）
// 2026-09-03 下午：帮付三件套（是否帮付/帮付人/车票是否已付款）全部场景删除 —— 帮谁付由
// 「统一支付范围」表达（涵盖的人）；行归属=出钱人口径保留
export const FIELDS = {
  reg: [
    { key: '金额', label: '金额(元)', type: 'money' },
    { key: '备注', label: '备注', type: 'textarea' },
    { key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 },
  ],
  train: [
    // 起止日期：日历选择、精确到日（键保留旧"时间"名以便存量数据原样展示；label/type 为日历）
    { key: '出发时间', label: '出发日期', type: 'date' },
    { key: '到达时间', label: '到达日期', type: 'date' },
    { key: '出发地', label: '出发地', type: 'text' },
    { key: '到达地', label: '到达地', type: 'text' },
    // 车次：票面号码；同车次聚合按 出发日期+车次+座位等级 分组（历史行无键显示为空/归「未填车次」）
    { key: '车次', label: '车次', type: 'text', max: 20, placeholder: '如 G1234 / D123 / K123' },
    { key: '座位等级', label: '座位等级', type: 'text', placeholder: '如 二等座' },
    { key: '金额', label: '金额(元)', type: 'money' },
    { key: '备注', label: '备注', type: 'textarea' },
    { key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 },
  ],
  hotel: [
    { key: '酒店名称', label: '酒店名称', type: 'text' },
    { key: '房号', label: '房号', type: 'text' },
    { key: '入住日期', label: '入住日期', type: 'date' },
    { key: '退房日期', label: '退房日期', type: 'date' },
    { key: '实付金额', label: '实付金额(元)', type: 'money' },
    { key: '备注', label: '备注', type: 'textarea' },
    { key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 },
  ],
  mail: [
    { key: '金额', label: '金额(元)', type: 'money' },
    { key: '备注', label: '备注(用途/单号可写此处)', type: 'textarea' },
    { key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 },
  ],
  prop: [
    { key: '购买人', label: '购买人', type: 'text', max: 20, placeholder: '姓名或”队伍”' },
    { key: '物品名称', label: '物品名称', type: 'text', max: 50 },
    { key: '金额', label: '金额(元)', type: 'money' },
    { key: '是否日常家用', label: '是否日常/家用物品', type: 'yn' },
    { key: '备注', label: '备注(用途/使用场合)', type: 'textarea' },
    { key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 },
  ],
  // 零散票据：命名+金额(选填)+备注+涵盖的人（勾选或整个项目全体）；附件=票据文件本身
  misc: [
    { key: '票据名称', label: '票据名称', type: 'text', max: 60, placeholder: '如：7-20 打车发票×3、报名缴费凭证' },
    { key: '金额', label: '金额(元)', type: 'money' },
    { key: '备注', label: '备注', type: 'textarea' },
    { key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 },
  ],
};

// 附件槽位（ASCII 键存 DB/URL/目录；label 仅在展示层出现）
export const SLOTS = {
  reg: [
    { key: 'invoice', label: '发票(PDF)' },
    { key: 'invoiceCheck', label: '发票查验(PDF)' },
    { key: 'payProof', label: '付款凭证(截图)' },
  ],
  train: [
    { key: 'invoice', label: '发票(PDF)' },
    { key: 'payProof', label: '付款凭证(截图)' },
  ],
  hotel: [
    { key: 'invoice', label: '发票(PDF)' },
    { key: 'invoiceCheck', label: '发票查验(PDF)' },
    { key: 'lodgingList', label: '住宿清单(图)' },
    { key: 'payProof', label: '付款凭证(截图)' },
  ],
  mail: [
    { key: 'invoice', label: '发票(PDF)' },
    { key: 'invoiceCheck', label: '发票查验(PDF)' },
    { key: 'waybill', label: '运单(截图/单号)' },
    { key: 'paymentProof', label: '支付凭证(截图)' },
  ],
  prop: [
    { key: 'invoice', label: '发票(PDF)' },
    { key: 'invoiceCheck', label: '发票查验(PDF)' },
    { key: 'orderShot', label: '订单界面(截图)' },
    { key: 'usagePhoto', label: '项目使用图(照片)' },
  ],
  misc: [
    { key: 'ticket', label: '票据/凭证(图或PDF)' },
  ],
};

export const YN_VALUES = ['', '是', '否'];

export const EXPENSE_PRESETS = [
  { key: 'full', name: '完整费用报销', categories: ['reg', 'train', 'hotel', 'mail', 'prop', 'misc'] },
  { key: 'travel', name: '差旅报销', categories: ['train', 'hotel', 'mail'] },
  { key: 'event', name: '参赛报名与行程', categories: ['reg', 'train', 'hotel'] },
  { key: 'material', name: '物料与邮寄', categories: ['prop', 'mail'] },
  { key: 'custom', name: '自定义模板', categories: [] },
];

const NUMERALS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫'];
const CUSTOM_FIELDS = {
  date: { key: '日期', label: '日期', type: 'date' },
  item: { key: '事项', label: '报销事项', type: 'text', max: 60 },
  merchant: { key: '商家', label: '商家/收款方', type: 'text', max: 40 },
  quantity: { key: '数量', label: '数量', type: 'text', max: 20 },
  unit: { key: '单位', label: '单位', type: 'text', max: 10 },
  unitPrice: { key: '单价', label: '单价(元)', type: 'money' },
  note: { key: '备注', label: '备注', type: 'textarea' },
};
const CUSTOM_SLOTS = {
  invoice: { key: 'invoice', label: '发票/票据' },
  invoiceCheck: { key: 'invoiceCheck', label: '发票查验' },
  payProof: { key: 'payProof', label: '付款凭证' },
  orderShot: { key: 'orderShot', label: '订单/购买截图' },
  other: { key: 'other', label: '其他凭证' },
};

export function categoryOf(categories, key) {
  return (categories || []).find((category) => category.key === key) || null;
}

export function fieldsOfCategory(category) {
  if (!category) return [];
  return Array.isArray(category.fields) && category.fields.length
    ? category.fields
    : (FIELDS[category.key] || []);
}

export function slotsOfCategory(category) {
  if (!category) return [];
  return Array.isArray(category.slots) && category.slots.length
    ? category.slots
    : (SLOTS[category.key] || []);
}

export function normalizeExpenseTemplate(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const preset = EXPENSE_PRESETS.some((item) => item.key === source.preset) ? source.preset : 'full';
  const input = Array.isArray(source.categories) && source.categories.length
    ? source.categories
    : (EXPENSE_PRESETS.find((item) => item.key === preset)?.categories || [])
      .map((key) => ({ key }));
  const categories = [];
  const seen = new Set();
  for (const item of input.slice(0, 12)) {
    if (item?.key && CAT_KEYS.includes(item.key)) {
      if (seen.has(item.key)) continue;
      const base = catMeta(item.key);
      const category = {
        key: base.key,
        name: String(item.name || base.zh).trim().slice(0, 20) || base.zh,
        num: NUMERALS[categories.length],
        schema: 'builtin',
        sumKey: base.sumKey,
        fields: FIELDS[base.key],
        slots: SLOTS[base.key],
      };
      seen.add(category.key);
      categories.push(category);
      continue;
    }
    const name = String(item?.name || '').trim().slice(0, 20);
    if (!name) continue;
    const key = `custom_${categories.length + 1}`;
    if (seen.has(key)) continue;
    const requested = Array.isArray(item.fields) ? item.fields : ['date', 'item', 'note'];
    const optional = requested.map((field) => {
      if (field && typeof field === 'object') {
        const type = ['text', 'money', 'date', 'textarea', 'yn', 'multi'].includes(field.type) ? field.type : 'text';
        const key = String(field.key || '').trim();
        if (!key || key === '金额') return null;
        return {
          key,
          label: String(field.label || key).trim().slice(0, 30),
          type,
          ...(field.max ? { max: Number(field.max) || undefined } : {}),
        };
      }
      return CUSTOM_FIELDS[field];
    }).filter(Boolean);
    const fields = [
      { key: '金额', label: '金额(元)', type: 'money' },
      ...optional.filter((field) => field.key !== '金额'),
    ];
    if (!fields.some((field) => field.key === '统一支付范围')) {
      fields.push({ key: '统一支付范围', label: '统一支付范围', type: 'multi', max: 200 });
    }
    const slotKeys = Array.isArray(item.slots) && item.slots.length ? item.slots : ['invoice', 'payProof'];
    const slots = slotKeys.map((slot) => {
      if (slot && typeof slot === 'object') {
        const key = String(slot.key || '').trim();
        return key ? { key, label: String(slot.label || key).trim().slice(0, 30) } : null;
      }
      return CUSTOM_SLOTS[slot];
    }).filter(Boolean);
    categories.push({
      key,
      name,
      num: NUMERALS[categories.length],
      schema: 'custom',
      sumKey: '金额',
      fields,
      slots: slots.length ? slots : [CUSTOM_SLOTS.invoice, CUSTOM_SLOTS.payProof],
    });
    seen.add(key);
  }
  if (!categories.length) {
    return normalizeExpenseTemplate({ preset: 'full', categories: EXPENSE_PRESETS[0].categories.map((key) => ({ key })) });
  }
  return { preset, categories };
}

export function expenseTemplateOfProject(project) {
  if (!project) return normalizeExpenseTemplate(null);
  if (project.template && typeof project.template === 'object') {
    return normalizeExpenseTemplate(project.template);
  }
  let raw = null;
  try { raw = project.template_json ? JSON.parse(project.template_json) : null; } catch { raw = null; }
  return normalizeExpenseTemplate(raw);
}

export function categoriesOfProject(project) {
  return expenseTemplateOfProject(project).categories;
}

export function normDataForCategory(category, raw) {
  if (!category) return { ok: false, error: '费用类别不存在' };
  const rawObj = raw && typeof raw === 'object' ? raw : {};
  const data = {};
  const warnings = [];
  for (const field of fieldsOfCategory(category)) {
    const value = rawObj[field.key];
    if (field.type === 'money') {
      if (value === '' || value === null || value === undefined) {
        data[field.key] = '';
        continue;
      }
      const number = Math.round(Number(value) * 100) / 100;
      if (!Number.isFinite(number) || number < 0) return { ok: false, error: `「${field.label}」格式不正确` };
      data[field.key] = number;
    } else if (field.type === 'yn') {
      data[field.key] = YN_VALUES.includes(String(value ?? '')) ? String(value ?? '') : '';
    } else {
      data[field.key] = String(value ?? '').trim().slice(0, field.max || TYPE_MAX[field.type] || 40);
    }
  }
  return { ok: true, data, warnings };
}

export function sumMoneyForCategory(category, dataObj) {
  const number = Number(dataObj?.[category?.sumKey || '金额']);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

const TYPE_MAX = { text: 40, textarea: 200, money: 14, yn: 2 };

export function slotLabel(cat, slot) {
  return SLOTS[cat]?.find((s) => s.key === slot)?.label || slot;
}

// 读取容错：坏 JSON 按 {} 展示/跳过（防历史脏数据，见仓库 §7-6）
export function safeParseData(str) {
  try {
    const v = JSON.parse(str || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// 白名单归一：只保留 FIELDS 里的键；类型/枚举/长度校验；金额负值或非数拒绝
// 返回 { ok:true, data, warnings } 或 { ok:false, error }
export function normData(cat, raw) {
  const meta = catMeta(cat);
  if (!meta) return { ok: false, error: '分类不存在' };
  const rawObj = raw && typeof raw === 'object' ? raw : {};
  const data = {};
  const warnings = [];
  for (const f of FIELDS[cat]) {
    const v = rawObj[f.key];
    if (f.type === 'money') {
      if (v === '' || v === null || v === undefined) { data[f.key] = ''; continue; }
      const n = Math.round(Number(v) * 100) / 100;
      if (!Number.isFinite(n) || n < 0) return { ok: false, error: `「${f.label}」格式不正确` };
      data[f.key] = n;
    } else if (f.type === 'yn') {
      data[f.key] = YN_VALUES.includes(String(v ?? '')) ? String(v ?? '') : '';
    } else {
      const s = String(v ?? '').trim();
      data[f.key] = s.slice(0, f.max || TYPE_MAX[f.type] || 40);
    }
  }
  // （帮付软校验已于 2026-09-03 下午随帮付字段一并移除；"是否日常家用=是缺使用图"由前端提示）
  return { ok: true, data, warnings };
}

// 金额求和（xlsx/统计用）
export function sumMoney(cat, dataObj) {
  const meta = catMeta(cat);
  const n = Number(dataObj?.[meta.sumKey]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// 文件名清洗（zip 条目 / Content-Disposition）：剥非法字符与路径分隔符，防穿越
export function sanitizeName(name, max = 120) {
  let s = String(name ?? '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '').trim();
  s = s.replace(/[. ]+$/g, ''); // 去尾点/尾空格（Windows 保留名隐患）
  if (!s) s = '无标题';
  if (s.length > max) {
    const ext = s.match(/\.([a-zA-Z0-9]{1,10})$/);
    const cut = max - (ext ? ext[0].length : 0);
    s = s.slice(0, Math.max(1, cut)) + (ext ? ext[0] : '');
  }
  return s;
}

// 扩展名 → 规范 mime（不信任客户端）；仅白名单内联（图片/PDF），其余一律附件下载
const EXT_MIME = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg',
  png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
};
export function mimeByExt(origName) {
  const ext = String(origName).split('.').pop().toLowerCase();
  return EXT_MIME[ext] || 'application/octet-stream';
}
export function isInlineMime(mime) {
  return mime === 'application/pdf' || mime.startsWith('image/');
}

export function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}
