import { API_BASE } from '../env.js';
import { getRuntimeOS } from './platform.js';

const UPDATE_URL = `${API_BASE}/app/version`;
const LAST_CHECK_KEY = 'ec_android_update_last_check';
const SNOOZE_KEY = 'ec_android_update_snooze';
const FALLBACK_VERSION_NAME = '1.7.7';
const FALLBACK_VERSION_CODE = 177;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const SNOOZE_MS = 24 * 60 * 60 * 1000;
let pendingUpdateResume = null;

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

function hasAndroidInstallPermission() {
  // #ifdef APP-PLUS
  try {
    const Build = plus.android.importClass('android.os.Build');
    const sdkInt = Number(Build.VERSION.SDK_INT || 0);
    if (!sdkInt || sdkInt < 26) return true;
    const activity = plus.android.runtimeMainActivity();
    const packageManager = activity.getPackageManager();
    return !!packageManager.canRequestPackageInstalls();
  } catch (error) {
    return true;
  }
  // #endif
  return false;
}

function openAndroidInstallPermissionSettings() {
  // #ifdef APP-PLUS
  try {
    const activity = plus.android.runtimeMainActivity();
    const Intent = plus.android.importClass('android.content.Intent');
    const Settings = plus.android.importClass('android.provider.Settings');
    const Uri = plus.android.importClass('android.net.Uri');
    const intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
    intent.setData(Uri.parse(`package:${activity.getPackageName()}`));
    intent.addFlags(0x10000000);
    activity.startActivity(intent);
    return true;
  } catch (error) {
    return false;
  }
  // #endif
  return false;
}

function promptInstallPermission(resumeCallback, url) {
  pendingUpdateResume = resumeCallback;
  uni.showModal({
    title: '需要开启安装权限',
    content: '请在系统设置中允许“工科竞赛助手”安装应用。开启后返回，应用会自动继续更新。',
    confirmText: '去设置',
    cancelText: '取消',
    success: (modal) => {
      if (!modal.confirm) {
        pendingUpdateResume = null;
        return;
      }
      if (!openAndroidInstallPermissionSettings()) {
        pendingUpdateResume = null;
        uni.showModal({
          title: '无法打开系统设置',
          content: '请在系统设置中手动允许安装未知应用，或改用浏览器下载安装包。',
          confirmText: '浏览器下载',
          cancelText: '取消',
          success: (fallback) => {
            if (fallback.confirm) openDownloadFallback(url);
          },
        });
      }
    },
  });
}

export function resumePendingAndroidUpdate() {
  // #ifdef APP-PLUS
  if (!pendingUpdateResume) return;
  const resume = pendingUpdateResume;
  pendingUpdateResume = null;
  if (!hasAndroidInstallPermission()) {
    uni.showToast({ title: '安装权限尚未开启，请重新检查更新', icon: 'none' });
    return;
  }
  resume();
  // #endif
}

function downloadAndroidApk(url) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    const fullUrl = `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
    let task;
    try {
      task = plus.downloader.createDownload(
        fullUrl,
        {
          filename: `_downloads/EngineerCompass-Update-${Date.now()}.apk`,
          retry: 2,
          retryInterval: 1,
          timeout: 120,
        },
        (download, status) => {
          if (status === 200 && download && download.filename) {
            resolve(download);
            return;
          }
          reject(new Error(`安装包下载失败（${status}）`));
        },
      );
    } catch (error) {
      reject(error);
      return;
    }
    if (task && typeof task.addEventListener === 'function') {
      let lastPercent = 0;
      task.addEventListener('statechanged', () => {
        const total = Number(task.totalSize || 0);
        const downloaded = Number(task.downloadedSize || 0);
        if (!total || !downloaded) return;
        const percent = Math.min(99, Math.floor((downloaded * 100) / total));
        if (percent >= lastPercent + 10) {
          lastPercent = percent;
          uni.showLoading({ title: `正在下载 ${percent}%`, mask: true });
        }
      });
    }
    task.start();
    // #endif
  });
}

function openDownloadedApk(filePath, url) {
  // #ifdef APP-PLUS
  if (!hasAndroidInstallPermission()) {
    promptInstallPermission(() => openDownloadedApk(filePath, url), url);
    return;
  }
  plus.runtime.install(
    filePath,
    { force: false },
    () => uni.showToast({ title: '安装程序已打开', icon: 'none' }),
    () => {
      uni.showModal({
        title: '无法自动安装',
        content: '安装包已下载，但系统未能打开安装器。可重新检查更新，或改用浏览器下载。',
        confirmText: '浏览器下载',
        cancelText: '取消',
        success: (modal) => {
          if (modal.confirm) openDownloadFallback(url);
        },
      });
    },
  );
  // #endif
}

function startAndroidUpdateDownload(url) {
  uni.showLoading({ title: '正在准备更新…', mask: true });
  downloadAndroidApk(url)
    .then((download) => {
      uni.hideLoading();
      const size = Number(download.totalSize || 0);
      if (size > 0 && size < 1024 * 1024) {
        throw new Error('安装包下载不完整');
      }
      openDownloadedApk(download.filename, url);
    })
    .catch((error) => {
      uni.hideLoading();
      uni.showModal({
        title: '更新下载失败',
        content: `${error?.message || '请检查网络后重试'}\n是否改用浏览器下载安装包？`,
        confirmText: '浏览器下载',
        cancelText: '取消',
        success: (modal) => {
          if (modal.confirm) openDownloadFallback(url);
        },
      });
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
  if (!hasAndroidInstallPermission()) {
    promptInstallPermission(() => startAndroidUpdateDownload(url), url);
    return;
  }
  startAndroidUpdateDownload(url);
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
