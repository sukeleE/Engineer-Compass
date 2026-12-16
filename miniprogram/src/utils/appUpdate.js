import { API_BASE } from '../env.js';
import { getRuntimeOS } from './platform.js';

const UPDATE_URL = `${API_BASE}/app/version`;
const LAST_CHECK_KEY = 'ec_android_update_last_check';
const SNOOZE_KEY = 'ec_android_update_snooze';
const FALLBACK_VERSION_NAME = '1.7.5';
const FALLBACK_VERSION_CODE = 175;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const SNOOZE_MS = 24 * 60 * 60 * 1000;

export function getCurrentAppVersion() {
  let versionName = FALLBACK_VERSION_NAME;
  let versionCode = FALLBACK_VERSION_CODE;
  // #ifdef APP-PLUS
  versionName = String(plus.runtime.version || versionName);
  versionCode = Number(plus.runtime.versionCode || versionCode);
  // #endif
  return { versionName, versionCode };
}

export function normalizeUpdateConfig(raw) {
  const config = raw || {};
  return {
    latestVersion: String(config.latestVersion || ''),
    versionCode: Number(config.versionCode || 0),
    downloadUrl: String(config.downloadUrl || ''),
    notes: Array.isArray(config.notes) ? config.notes.map(String).filter(Boolean) : [],
    force: config.force === true,
    sha256: String(config.sha256 || ''),
  };
}

export function isUpdateAvailable(current, latest) {
  const currentCode = Number(current?.versionCode || 0);
  const latestCode = Number(latest?.versionCode || 0);
  return latestCode > currentCode;
}

function requestJson(url) {
  return new Promise((resolve, reject) => {
    uni.request({
      url: `${url}?t=${Date.now()}`,
      method: 'GET',
      timeout: 12000,
      success: (response) => {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data || {});
          return;
        }
        reject(new Error(`版本检查失败（${response.statusCode}）`));
      },
      fail: () => reject(new Error('暂时无法连接更新服务')),
    });
  });
}

function updateModalContent(current, latest) {
  const notes = latest.notes.length ? latest.notes.slice(0, 5).map((item) => `· ${item}`) : [];
  return [
    `当前版本：${current.versionName}`,
    `最新版本：${latest.latestVersion}`,
    '',
    ...(notes.length ? notes : ['包含功能与体验优化，建议及时更新。']),
  ].join('\n');
}

function openDownloadFallback(url) {
  if (typeof plus !== 'undefined') {
    plus.runtime.openURL(url);
    return;
  }
  uni.setClipboardData({
    data: url,
    success: () => uni.showToast({ title: '下载地址已复制', icon: 'none' }),
  });
}

function installAndroidUpdate(url) {
  if (getRuntimeOS() !== 'android') {
    uni.showToast({ title: '当前系统不支持安装 Android 安装包', icon: 'none' });
    return;
  }
  if (!url) {
    uni.showToast({ title: '更新地址未配置', icon: 'none' });
    return;
  }
  // #ifdef APP-PLUS
  uni.showLoading({ title: '正在下载更新…', mask: true });
  const task = uni.downloadFile({
    url: `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`,
    timeout: 300000,
    success: (result) => {
      uni.hideLoading();
      if (result.statusCode !== 200) {
        uni.showModal({
          title: '下载失败',
          content: '安装包下载失败，是否改用浏览器打开？',
          confirmText: '浏览器打开',
          success: (modal) => {
            if (modal.confirm) openDownloadFallback(url);
          },
        });
        return;
      }
      plus.runtime.install(
        result.tempFilePath,
        { force: false },
        () => uni.showToast({ title: '安装程序已打开', icon: 'none' }),
        () => {
          uni.showModal({
            title: '无法自动安装',
            content: '请允许安装未知来源应用，或在浏览器中打开下载地址。',
            confirmText: '浏览器打开',
            cancelText: '取消',
            success: (modal) => {
              if (modal.confirm) openDownloadFallback(url);
            },
          });
        },
      );
    },
    fail: () => {
      uni.hideLoading();
      uni.showModal({
        title: '下载失败',
        content: '请检查网络后重试，或改用浏览器下载。',
        confirmText: '浏览器打开',
        cancelText: '取消',
        success: (modal) => {
          if (modal.confirm) openDownloadFallback(url);
        },
      });
    },
  });
  if (task && typeof task.onProgressUpdate === 'function') {
    let lastPercent = 0;
    task.onProgressUpdate((progress) => {
      const percent = Number(progress.progress || 0);
      if (percent >= lastPercent + 10) {
        lastPercent = percent;
        uni.showLoading({ title: `正在下载 ${percent}%`, mask: true });
      }
    });
  }
  // #endif
}

function showUpdatePrompt(current, latest) {
  return new Promise((resolve) => {
    uni.showModal({
      title: `发现新版本 ${latest.latestVersion}`,
      content: updateModalContent(current, latest),
      confirmText: '立即更新',
      cancelText: '稍后',
      showCancel: !latest.force,
      success: (result) => {
        if (result.confirm) {
          installAndroidUpdate(latest.downloadUrl);
          resolve('update');
          return;
        }
        uni.setStorageSync(SNOOZE_KEY, {
          versionCode: latest.versionCode,
          until: Date.now() + SNOOZE_MS,
        });
        resolve('snooze');
      },
      fail: () => resolve('cancel'),
    });
  });
}

export async function checkForAndroidUpdate(options = {}) {
  const manual = options.manual === true;
  // #ifdef H5
  if (manual) uni.showToast({ title: 'App 更新仅适用于 Android 客户端', icon: 'none' });
  return { supported: false };
  // #endif

  // #ifndef APP-PLUS
  if (manual) uni.showToast({ title: '请在 Android App 中检查更新', icon: 'none' });
  return { supported: false };
  // #endif

  // #ifdef APP-PLUS
  const runtimeOS = getRuntimeOS();
  if (runtimeOS === 'ios') {
    if (manual) {
      uni.showModal({
        title: 'iOS 版本更新',
        content: `当前版本：${getCurrentAppVersion().versionName}\n\niOS 版本通过 App Store 或 TestFlight 更新，请前往对应分发渠道检查新版本。`,
        showCancel: false,
        confirmText: '知道了',
      });
    }
    return { supported: false, platform: 'ios', current: getCurrentAppVersion() };
  }
  if (runtimeOS && runtimeOS !== 'android') {
    if (manual) uni.showToast({ title: '当前系统暂不支持应用内更新', icon: 'none' });
    return { supported: false, platform: runtimeOS, current: getCurrentAppVersion() };
  }
  const now = Date.now();
  const lastCheck = Number(uni.getStorageSync(LAST_CHECK_KEY) || 0);
  if (!manual && now - lastCheck < CHECK_INTERVAL_MS) {
    return { skipped: true, reason: 'cooldown' };
  }
  uni.setStorageSync(LAST_CHECK_KEY, now);

  const current = getCurrentAppVersion();
  let raw;
  try {
    raw = await requestJson(UPDATE_URL);
  } catch (error) {
    if (manual) uni.showToast({ title: error.message || '检查更新失败', icon: 'none' });
    return { available: false, error: error.message };
  }

  const latest = normalizeUpdateConfig(raw);
  if (!latest.latestVersion || !latest.versionCode || !latest.downloadUrl) {
    if (manual) uni.showToast({ title: '更新配置不完整', icon: 'none' });
    return { available: false, error: 'invalid-config' };
  }
  if (!isUpdateAvailable(current, latest)) {
    if (manual) uni.showToast({ title: '当前已是最新版本', icon: 'success' });
    return { available: false, current, latest };
  }

  const snooze = uni.getStorageSync(SNOOZE_KEY) || {};
  if (
    !manual &&
    !latest.force &&
    Number(snooze.versionCode) === latest.versionCode &&
    Number(snooze.until || 0) > now
  ) {
    return { available: true, skipped: true, reason: 'snoozed', current, latest };
  }

  const action = await showUpdatePrompt(current, latest);
  return { available: true, action, current, latest };
  // #endif
}
