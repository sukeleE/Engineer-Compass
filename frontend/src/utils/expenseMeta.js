// 报销整理·分类元数据（前端镜像副本）
// ⚠️ 与后端 backend/lib/expenseMeta.js 保持同步 —— 改本文件必须同步改后端，反之亦然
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
  { key: 'full', name: '完整费用报销', desc: '报名、交通、住宿、邮寄、物料和零散票据', categories: ['reg', 'train', 'hotel', 'mail', 'prop', 'misc'] },
  { key: 'travel', name: '差旅报销', desc: '车票、住宿和邮寄', categories: ['train', 'hotel', 'mail'] },
  { key: 'event', name: '参赛报名与行程', desc: '报名费、车票和住宿', categories: ['reg', 'train', 'hotel'] },
  { key: 'material', name: '物料与邮寄', desc: '耗材道具和邮寄费', categories: ['prop', 'mail'] },
  { key: 'custom', name: '自定义模板', desc: '自行选择费用类别和录入字段', categories: [] },
];

export const CUSTOM_FIELD_OPTIONS = [
  { key: 'date', label: '日期' },
  { key: 'item', label: '报销事项' },
  { key: 'merchant', label: '商家/收款方' },
  { key: 'quantity', label: '数量' },
  { key: 'unit', label: '单位' },
  { key: 'unitPrice', label: '单价' },
  { key: 'note', label: '备注' },
];

export const CUSTOM_SLOT_OPTIONS = [
  { key: 'invoice', label: '发票/票据' },
  { key: 'invoiceCheck', label: '发票查验' },
  { key: 'payProof', label: '付款凭证' },
  { key: 'orderShot', label: '订单/购买截图' },
  { key: 'other', label: '其他凭证' },
];

const CUSTOM_FIELD_KEY_BY_LABEL = {
  日期: 'date',
  事项: 'item',
  商家: 'merchant',
  数量: 'quantity',
  单位: 'unit',
  单价: 'unitPrice',
  备注: 'note',
};

export function expenseTemplateForm(template) {
  const source = template && typeof template === 'object' ? template : {};
  const preset = EXPENSE_PRESETS.some((item) => item.key === source.preset) ? source.preset : 'full';
  const categories = preset === 'custom'
    ? (source.categories || []).map((category) => ({
      name: String(category.name || '').slice(0, 20),
      fields: (category.fields || [])
        .map((field) => CUSTOM_FIELD_KEY_BY_LABEL[field?.key || field])
        .filter((key) => CUSTOM_FIELD_OPTIONS.some((option) => option.key === key)),
      slots: (category.slots || [])
        .map((slot) => slot?.key || slot)
        .filter((key) => CUSTOM_SLOT_OPTIONS.some((option) => option.key === key)),
    })).filter((category) => category.name)
    : [];
  return { preset, categories };
}

export function expenseTemplateIssue(preset, categories) {
  if (preset !== 'custom') return '';
  if (!categories?.length) return '自定义模板至少添加一个费用类别';
  if (categories.some((category) => !String(category.name || '').trim())) return '请填写自定义费用类别名称';
  const names = categories.map((category) => String(category.name || '').trim());
  if (new Set(names).size !== names.length) return '自定义费用类别名称不能重复';
  return '';
}

export function buildExpenseTemplate(preset, categories) {
  const selected = EXPENSE_PRESETS.find((item) => item.key === preset) || EXPENSE_PRESETS[0];
  if (selected.key === 'custom') {
    return {
      preset: 'custom',
      categories: (categories || []).map((category) => ({
        name: String(category.name || '').trim(),
        fields: (category.fields || []).filter((key) => CUSTOM_FIELD_OPTIONS.some((option) => option.key === key)),
        slots: (category.slots || []).filter((key) => CUSTOM_SLOT_OPTIONS.some((option) => option.key === key)),
      })),
    };
  }
  return { preset: selected.key, categories: selected.categories.map((key) => ({ key })) };
}

export function fieldsForCategory(category) {
  return category?.fields?.length ? category.fields : (FIELDS[category?.key] || []);
}

export function slotsForCategory(category) {
  return category?.slots?.length ? category.slots : (SLOTS[category?.key] || []);
}

export function moneyForCategory(category, data) {
  const number = Number(data?.[category?.sumKey || '金额']);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

export function slotLabel(cat, slot) {
  return SLOTS[cat]?.find((s) => s.key === slot)?.label || slot;
}

// 金额显示/合计：数据归一在服务端，前端只读聚合
export function rowMoney(cat, data) {
  const meta = catMeta(cat);
  const n = Number(data?.[meta.sumKey]);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
