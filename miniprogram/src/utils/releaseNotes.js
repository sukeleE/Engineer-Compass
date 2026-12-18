import {
  findRelease,
  notesForAll,
  notesForPlatform,
  releaseNotes,
} from '../../../shared/release-notes.js';
import { getCurrentAppVersion } from './appVersion.js';

const SEEN_KEY = 'ec_release_notes_seen_version';
let memorySeen = '';

function currentPlatform() {
  let platform = 'web';
  // #ifdef APP-PLUS
  try {
    platform = String(plus.os?.name || '').toLowerCase() === 'ios' ? 'ios' : 'android';
  } catch {
    platform = 'android';
  }
  // #endif
  // #ifdef MP-WEIXIN
  platform = 'miniprogram';
  // #endif
  // #ifdef H5
  platform = 'web';
  // #endif
  return platform;
}

function normalizeRelease(release, platform) {
  if (!release) return null;
  return {
    version: String(release.version || ''),
    versionCode: Number(release.versionCode || 0),
    releasedAt: String(release.releasedAt || ''),
    title: String(release.title || ''),
    summary: String(release.summary || ''),
    items: notesForPlatform(release, platform),
  };
}

export function getSeenReleaseVersion() {
  try {
    return String(uni.getStorageSync(SEEN_KEY) || memorySeen);
  } catch {
    return memorySeen;
  }
}

export function markReleaseSeen(version) {
  const value = String(version || '');
  if (!value) return;
  memorySeen = value;
  try {
    uni.setStorageSync(SEEN_KEY, value);
  } catch {
    // Storage disabled: keep the in-memory acknowledgement.
  }
}

export function getCurrentReleaseInfo() {
  const current = getCurrentAppVersion();
  const release = findRelease(current.versionName);
  if (!release) return null;
  return normalizeRelease(release, currentPlatform());
}

export function getReleaseHistory(limit = 6) {
  return releaseNotes.slice(0, limit).map((release) => ({
    version: String(release.version || ''),
    releasedAt: String(release.releasedAt || ''),
    title: String(release.title || ''),
    items: notesForAll(release),
  }));
}

function formatReleaseContent(info, platform) {
  const lines = [];
  if (info.title) lines.push(info.title);
  if (info.summary) lines.push('', info.summary);
  if (info.items.length) lines.push('', ...info.items.map((item) => `· ${item}`));
  if (platform === 'miniprogram') {
    lines.push('', '微信会在重新打开小程序时自动同步正式发布的版本。');
  }
  return lines.join('\n').trim();
}

export function showReleaseNotes(options = {}) {
  const info = options.info || getCurrentReleaseInfo();
  if (!info || !info.items.length) {
    if (options.manual) uni.showToast({ title: '当前版本暂无更新说明', icon: 'none' });
    return Promise.resolve(false);
  }
  const platform = currentPlatform();
  const title = options.title
    || (platform === 'miniprogram'
      ? `小程序 v${info.version} 更新内容`
      : `v${info.version} 更新内容`);
  return new Promise((resolve) => {
    uni.showModal({
      title,
      content: formatReleaseContent(info, platform),
      showCancel: false,
      confirmText: '我知道了',
      success: () => {
        markReleaseSeen(info.version);
        resolve(true);
      },
      fail: () => resolve(false),
    });
  });
}

export function maybeShowReleaseNotes(options = {}) {
  const info = getCurrentReleaseInfo();
  if (!info) return Promise.resolve(false);
  if (!options.manual && getSeenReleaseVersion() === info.version) return Promise.resolve(false);
  return showReleaseNotes({ ...options, info });
}
