// 微信登录流程：uni.login 拿 code → 后端换 openid → 已绑定直发 token / 未绑定走绑定页
import { api } from './api.js';
import { setAuth, clearAuth } from './auth.js';
import { resetAppNotificationState } from './appNotifications.js';

const MOCK_CODE_KEY = 'ec_mock_wechat_code';

function wechatLoginErrorMessage(e) {
  const raw = String((e && (e.errMsg || e.errmsg || e.message)) || '');
  if (/access_token\s*missing|需要重新登录/i.test(raw)) {
    return '微信开发者工具登录态已失效。请退出开发者工具，重新微信扫码登录，并确认该微信号已加入当前小程序的开发者成员，然后重新编译。';
  }
  if (/invalid\s+appid|appid.*(?:invalid|错误|不匹配)/i.test(raw)) {
    return '当前小程序的 AppID 无效或与所用微信账号不匹配，请检查项目 AppID 和开发者成员权限。';
  }
  return '微信登录调用失败：' + (raw || '请确认已登录微信开发者工具，并使用有该小程序权限的微信号');
}

export function uniLogin() {
  return new Promise((resolve, reject) => {
    // #ifdef MP-WEIXIN
    wx.login({
      success: (r) => (r.code ? resolve(r.code) : reject(new Error('微信登录未返回 code，请重试'))),
      fail: (e) => reject(new Error(wechatLoginErrorMessage(e))),
    });
    // #endif
    // #ifndef MP-WEIXIN
    uni.login({
      provider: 'weixin',
      success: (r) => (r.code ? resolve(r.code) : reject(new Error('微信登录未返回 code，请重试'))),
      fail: (e) => reject(new Error('当前页面不是微信小程序环境，无法一键登录：' + ((e && (e.errMsg || e.errmsg)) || '请用微信打开'))),
    });
    // #endif
  });
}

function miniProgramAppId() {
  // #ifdef MP-WEIXIN
  try { return String(wx.getAccountInfoSync().miniProgram.appId || ''); }
  catch { return ''; }
  // #endif
  return '';
}

// 未配置微信凭证的本地/测试环境：生成并持久化稳定 mock code，保证同设备多次登录映射到同一个 openid
function devMockCode() {
  let code = uni.getStorageSync(MOCK_CODE_KEY);
  if (!code) {
    code = `mock:dev_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
    uni.setStorageSync(MOCK_CODE_KEY, code);
  }
  return code;
}

// 一键微信登录：成功落库返回；未绑定抛 NEED_BIND 错误（携带 bindTicket 交给登录页）
// opts.mock=true 可强制 mock；默认先查后端 wechat-status，未配置凭证且允许 mock 时自动切换
export async function loginWithWechat(opts = {}) {
  let useMock = opts.mock === true;
  let status = null;
  if (opts.mock === undefined) {
    try {
      status = await api.wechatStatus();
    } catch {
      // 状态探测只是辅助；网络失败时仍继续真实 wx.login，避免因预检把登录彻底卡死。
      status = null;
    }
    const runtimeAppId = miniProgramAppId();
    if (status && status.appid && runtimeAppId && String(status.appid) !== String(runtimeAppId)) {
      throw new Error('后端微信 AppID 与当前小程序不一致：当前小程序 ' + runtimeAppId + '，后端 ' + status.appid + '。请把两端配置为同一个 AppID 后重启后端');
    }
    useMock = !!(status && !status.configured && status.mock_enabled);
  }
  const code = useMock ? devMockCode() : await uniLogin();
  const res = await api.wechatLogin(code);
  if (res.need_bind) {
    const err = new Error('NEED_BIND');
    err.needBind = true;
    err.bindTicket = res.bind_ticket;
    err.mock = !!res.mock;
    throw err;
  }
  setAuth(res.token, res.user);
  return res;
}

// 绑定已有账号 / 注册新账号后登录（bindTicket 来自 loginWithWechat 的 NEED_BIND 错误）
export async function bindAndLogin(bindTicket, payload) {
  const res = await api.wechatBind({ bind_ticket: bindTicket, ...payload });
  setAuth(res.token, res.user);
  return res;
}

export function logout() {
  api.logout().catch(() => {}); // 后端会话失效不阻塞本地清理
  clearAuth();
  resetAppNotificationState();
}
