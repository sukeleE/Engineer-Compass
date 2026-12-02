// 微信小程序订阅消息下发（与登录解耦：未配置模板 ID / 未绑定微信的用户静默跳过）
// 语义：一次用户授权 = 一次下发。小程序 requestSubscribeMessage 返回 accept 后调
// POST /api/auth/wechat-subscribe-grant 记账，本模块每次成功下发扣 1 条额度。
// 配置：backend/.env 填 WECHAT_APPID / WECHAT_SECRET / WECHAT_TPL_BOOKING|CHECKIN|TEAM
// 关键词（模板字段 ID）随公众平台所选模板而定，可用 *_FIELDS 覆盖，顺序与语义槽位固定：
//   booking 槽位：项目名称, 时间, 状态, 备注     默认 WECHAT_TPL_BOOKING_FIELDS=thing1,time2,phrase3,thing4
//   checkin 槽位：任务名称, 截止时间, 说明       默认 WECHAT_TPL_CHECKIN_FIELDS=thing1,time2,thing3
//   team    槽位：标题, 详情, 状态               默认 WECHAT_TPL_TEAM_FIELDS=thing1,thing2,phrase3
// 字段 ID 见公众平台「我的模板 → 详情 → 详细内容」示例 JSON（如 thing1 / time2 / phrase3 / character_string4）
import db from '../db/database.js';

const TPL = {
  booking: {
    env: 'WECHAT_TPL_BOOKING',
    fieldsEnv: 'WECHAT_TPL_BOOKING_FIELDS',
    defaultFields: ['thing1', 'time2', 'phrase3', 'thing4'],
    page: 'packageOps/pages/booking/projects',
    values: (p) => [p.title, p.time, p.status || '已更新', p.remark || ''],
  },
  checkin: {
    env: 'WECHAT_TPL_CHECKIN',
    fieldsEnv: 'WECHAT_TPL_CHECKIN_FIELDS',
    defaultFields: ['thing1', 'time2', 'thing3'],
    page: 'packageTeam/pages/checkin/main',
    values: (p) => [p.title, p.time, p.remark || ''],
  },
  team: {
    env: 'WECHAT_TPL_TEAM',
    fieldsEnv: 'WECHAT_TPL_TEAM_FIELDS',
    defaultFields: ['thing1', 'thing2', 'phrase3'],
    page: 'pages/team/main',
    values: (p) => [p.title, p.remark || '', p.status || '已更新'],
  },
};

export const TEMPLATE_KEYS = Object.keys(TPL);
const QUOTA_CAP = 10; // 防止重复授权无限累计；微信侧对单模板也有订阅次数限制

function cut(s, n) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '—';
  return t.length <= n ? t : t.slice(0, Math.max(1, n - 1)) + '…';
}

// 微信 time 字段口径：YYYY年MM月DD日 HH:mm（接受 'YYYY-MM-DD HH:mm' / 'YYYY-MM-DD'）
function fmtTime(t) {
  const s = String(t || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) return cut(s, 24);
  return `${m[1]}年${m[2]}月${m[3]}日${m[4] ? ` ${m[4]}:${m[5]}` : ''}`;
}

// 按字段类型格式化：thing 20 / phrase 5 / time 24 / name 10 / character_string 32 / number 32 / amount 10
function fmtField(fieldId, v) {
  const type = String(fieldId).replace(/\d+$/, '');
  if (type === 'time') return fmtTime(v);
  if (type === 'date') return cut(v, 10);
  if (type === 'phrase') return cut(v, 5);
  if (type === 'short_thing') return cut(v, 5);
  if (type === 'name') return cut(v, 10);
  if (type === 'character_string') return cut(v, 32);
  if (type === 'number') return (String(v ?? '').replace(/[^\d.-]/g, '').slice(0, 32) || '0');
  if (type === 'amount') return (String(v ?? '').replace(/[^\d.]/g, '').slice(0, 10) || '0');
  return cut(v, 20);
}

// 关键词字段 ID 列表：未配置时用默认；过滤掉非法 ID，避免把错误字段发给微信
function fieldIds(key) {
  const def = TPL[key];
  if (!def) return [];
  const raw = String(process.env[def.fieldsEnv] || '').trim();
  const ids = (raw ? raw.split(',') : def.defaultFields).map((s) => s.trim()).filter(Boolean);
  return ids.filter((id) => /^[a-z_]{2,32}\d+$/.test(id)); // 兼容 thing/time/phrase/date/name/number/amount/phone_number/car_number/short_thing/const 等
}

function buildData(key, payload) {
  const def = TPL[key];
  if (!def) return {};
  const values = def.values(payload || {});
  const out = {};
  fieldIds(key).forEach((id, i) => {
    if (i < values.length) out[id] = { value: fmtField(id, values[i]) };
  });
  return out;
}

export function templateId(key) {
  const def = TPL[key];
  return def ? String(process.env[def.env] || '').trim() : '';
}

// 小程序启动拉取：模板 ID 非机密，前端 requestSubscribeMessage 需要它
export function publicConfig() {
  const templates = {};
  for (const key of TEMPLATE_KEYS) templates[key] = templateId(key);
  return {
    configured: TEMPLATE_KEYS.some((k) => templates[k]),
    templates,
    env_names: Object.fromEntries(TEMPLATE_KEYS.map((k) => [k, TPL[k].env])),
    fields: Object.fromEntries(TEMPLATE_KEYS.map((k) => [k, fieldIds(k)])),
  };
}

// 通知类型 → 模板 key（与各路由 personal_notice.type 对应）
export function templateKeyForNotice(type) {
  const t = String(type || '');
  if (t.startsWith('bk_')) return 'booking';
  if (t.startsWith('checkin_')) return 'checkin';
  if (t.startsWith('attendance_') || t.startsWith('team_')) return 'team';
  return null;
}

// ---- access_token：stable_token 优先（不会顶掉其它服务的 token），内存缓存 2 小时 ----
const TOKEN = { value: '', expireAt: 0, fetching: null };

async function fetchToken() {
  const appid = process.env.WECHAT_APPID || '';
  const secret = process.env.WECHAT_SECRET || '';
  if (!appid || !secret) return { error: 'WECHAT_APPID/WECHAT_SECRET 未配置' };
  const resp = await fetch('https://api.weixin.qq.com/cgi-bin/stable_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!data.access_token) {
    return { error: `获取 access_token 失败（${data.errcode || '?'}）：${data.errmsg || '未知错误'}` };
  }
  TOKEN.value = data.access_token;
  TOKEN.expireAt = Date.now() + Math.max(60, (Number(data.expires_in) || 7200) - 300) * 1000;
  return { token: TOKEN.value };
}

function accessToken(force = false) {
  if (!force && TOKEN.value && TOKEN.expireAt > Date.now()) return Promise.resolve({ token: TOKEN.value });
  if (!TOKEN.fetching) TOKEN.fetching = fetchToken().finally(() => { TOKEN.fetching = null; });
  return TOKEN.fetching;
}

// ---- 额度记账 ----
function remainingOf(userId, key) {
  const row = db.prepare('SELECT remaining FROM wechat_subscription WHERE user_id = ? AND template_key = ?')
    .get(Number(userId), key);
  return row ? Number(row.remaining) : 0;
}

function adjustQuota(userId, key, delta, reset = false) {
  const uid = Number(userId);
  if (!uid) return;
  if (reset) {
    db.prepare(`INSERT INTO wechat_subscription (user_id, template_key, remaining, update_time)
        VALUES (?, ?, 0, datetime('now','localtime'))
        ON CONFLICT(user_id, template_key) DO UPDATE SET remaining = 0, update_time = datetime('now','localtime')`)
      .run(uid, key);
    return;
  }
  if (delta > 0) {
    db.prepare(`INSERT INTO wechat_subscription (user_id, template_key, remaining, update_time)
        VALUES (?, ?, 1, datetime('now','localtime'))
        ON CONFLICT(user_id, template_key) DO UPDATE SET
          remaining = MIN(?, remaining + 1), update_time = datetime('now','localtime')`)
      .run(uid, key, QUOTA_CAP);
    return;
  }
  db.prepare(`UPDATE wechat_subscription
      SET remaining = MAX(0, remaining + ?), update_time = datetime('now','localtime')
      WHERE user_id = ? AND template_key = ?`)
    .run(delta, uid, key);
}

// 小程序 requestSubscribeMessage 成功后上报 accepted 列表：[{ key }] 或 ['booking', ...]
export function grantSubscriptions(userId, accepted) {
  const keys = [...new Set(
    (Array.isArray(accepted) ? accepted : [])
      .map((x) => (typeof x === 'string' ? x : x && x.key))
      .filter((k) => TPL[k]),
  )].slice(0, 3);
  for (const key of keys) adjustQuota(userId, key, +1);
  return keys;
}

export function getQuotas(userId) {
  const rows = db.prepare('SELECT template_key, remaining FROM wechat_subscription WHERE user_id = ?')
    .all(Number(userId));
  const quota = Object.fromEntries(TEMPLATE_KEYS.map((k) => [k, 0]));
  for (const r of rows) quota[r.template_key] = Number(r.remaining);
  return quota;
}

// ---- 下发 ----
export async function sendSubscribe(userId, key, payload, pageOverride) {
  const def = TPL[key];
  if (!def) return { skipped: 'unknown-template-key' };
  const tplId = templateId(key);
  if (!tplId) return { skipped: 'template-not-configured' };
  const user = db.prepare('SELECT id, wechat_openid FROM user WHERE id = ?').get(Number(userId));
  if (!user || !user.wechat_openid) return { skipped: 'wechat-not-bound' };
  if (remainingOf(user.id, key) <= 0) return { skipped: 'no-quota' };

  const data = buildData(key, payload);
  if (!Object.keys(data).length) return { skipped: 'no-valid-fields' };
  const body = {
    touser: user.wechat_openid,
    template_id: tplId,
    page: pageOverride || def.page,
    data,
    miniprogram_state: process.env.NODE_ENV === 'production' ? 'formal' : 'developer',
    lang: 'zh_CN',
  };

  let tok = await accessToken(false);
  if (tok.error) return { skipped: 'token-error', error: tok.error };
  const call = async (token) => {
    const resp = await fetch(
      `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${encodeURIComponent(token)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    );
    return resp.json().catch(() => ({}));
  };
  let out = await call(tok.token);
  if ([40001, 42001].includes(Number(out.errcode))) {
    tok = await accessToken(true);
    if (!tok.error) out = await call(tok.token);
  }
  if (Number(out.errcode) === 0) {
    adjustQuota(user.id, key, -1);
    return { ok: true };
  }
  if (Number(out.errcode) === 43101) { // 用户拒收/无有效订阅，清空额度避免反复失败
    adjustQuota(user.id, key, 0, true);
    return { skipped: 'user-refused' };
  }
  console.warn(`[wechat-push] 下发失败 ${key} user=${user.id} errcode=${out.errcode || '?'} ${out.errmsg || ''}`);
  return { error: out.errmsg || `errcode ${out.errcode || '?'}` };
}

// 主流程之外异步下发：绝不阻塞/影响业务接口，失败仅打日志
export function pushToUsers(userIds, key, payloadFor, pageOverride) {
  const def = TPL[key];
  if (!def || !templateId(key)) return;
  const ids = [...new Set((userIds || []).map(Number).filter(Boolean))];
  for (const uid of ids) {
    const payload = typeof payloadFor === 'function' ? payloadFor(uid) : payloadFor;
    sendSubscribe(uid, key, payload, pageOverride)
      .catch((e) => console.warn(`[wechat-push] 下发异常 ${key} user=${uid}:`, e.message));
  }
}
