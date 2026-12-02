// 微信订阅消息：一次用户授权 = 一次下发。
// 模板 ID 由后端 /auth/wechat-subscribe-config 下发并本地缓存（公众平台后台配置），
// requestSubscribe 必须在用户点击手势里同步调用，避免网络等待错过 tap 时机。
import { api } from './api.js';

const CACHE_KEY = 'ec_sub_tpl';
const TTL = 6 * 3600 * 1000;
const EMPTY_TTL = 10 * 60 * 1000;
export const SUB_KEYS = ['booking', 'checkin', 'team'];
let loading = null;

function hasTemplates(c) {
  return !!(c && c.templates && Object.keys(c.templates).some((k) => c.templates[k]));
}

export async function loadSubscribeConfig(force = false) {
  const cached = uni.getStorageSync(CACHE_KEY);
  const ttl = hasTemplates(cached) ? TTL : EMPTY_TTL; // 未配置时短缓存，后台刚配好可尽快生效
  if (!force && cached && cached.at && Date.now() - cached.at < ttl) return cached;
  if (loading) return loading;
  loading = api.wechatSubscribeConfig()
    .then((r) => {
      const c = { at: Date.now(), templates: r.templates || {} };
      uni.setStorageSync(CACHE_KEY, c);
      return c;
    })
    .catch(() => cached || { at: Date.now(), templates: {} })
    .finally(() => { loading = null; });
  return loading;
}

export function hasSubscribeConfig() {
  return hasTemplates(uni.getStorageSync(CACHE_KEY));
}

// keys：['booking','checkin','team'] 子集；opts.silent 为 true 时不弹结果 toast（自动流程用）
export function requestSubscribe(keys = SUB_KEYS, opts = {}) {
  // #ifdef MP-WEIXIN
  const cached = uni.getStorageSync(CACHE_KEY);
  const map = (cached && cached.templates) || {};
  const list = keys.filter((k) => map[k]).slice(0, 3); // 微信一次弹窗最多 3 个模板
  if (!list.length) {
    loadSubscribeConfig(); // 模板还没拉到：本次跳过，下次点击可用
    return;
  }
  uni.requestSubscribeMessage({
    tmplIds: list.map((k) => map[k]),
    success: (res) => {
      const accepted = list.filter((k) => res[map[k]] === 'accept');
      if (accepted.length) api.wechatSubscribeGrant({ accepted }).catch(() => {});
      if (!opts.silent) {
        uni.showToast({
          title: accepted.length ? '已开启消息提醒' : '未授权，可稍后再开',
          icon: accepted.length ? 'success' : 'none',
        });
      }
    },
    fail: () => {
      if (!opts.silent) uni.showToast({ title: '订阅设置未完成，可稍后重试', icon: 'none' });
    },
  });
  // #endif
}
