import { openAndroidAppDownload } from './appDownload.js';

const READ_KEY = 'ec_app_recommendation_notice_read';
const NOTICE_VERSION = '2026-12-app-v1';

let prompting = false;

export function isAppPromotionNoticeRead() {
  try {
    return String(uni.getStorageSync(READ_KEY) || '') === NOTICE_VERSION;
  } catch {
    return false;
  }
}

function markAppPromotionNoticeRead() {
  try {
    uni.setStorageSync(READ_KEY, NOTICE_VERSION);
  } catch {
    // 本地存储不可用时只影响下次是否再次提示
  }
  try {
    uni.$emit('app-promotion:read');
  } catch {
    // 页面尚未挂载时忽略
  }
}

export function showAppPromotionNotice({ force = false } = {}) {
  // #ifdef APP-PLUS
  return false;
  // #endif

  if (prompting || (!force && isAppPromotionNoticeRead())) return false;
  prompting = true;
  uni.showModal({
    title: 'Android App 推荐公告',
    content: 'App 与网页账号互通，扫码预约、审批结果、资源状态和新消息提醒可集中处理。安装包约 15 MB，可直接覆盖升级。',
    confirmText: '下载 App',
    cancelText: '已了解',
    success(result) {
      prompting = false;
      markAppPromotionNoticeRead();
      if (!result.confirm) return;
      setTimeout(() => openAndroidAppDownload(), 120);
    },
    fail() {
      prompting = false;
    },
  });
  return true;
}

export function maybeShowAppPromotionNotice() {
  return showAppPromotionNotice();
}
