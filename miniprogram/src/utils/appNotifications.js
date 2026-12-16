import { BASE_URL } from '../env.js';
import { api } from './api.js';
import { isLoggedIn } from './auth.js';
import { getRuntimeOS } from './platform.js';

const ENABLED_KEY = 'ec_app_notify_enabled';
const PROMPTED_KEY = 'ec_app_notify_permission_prompted';
const ERROR_KEY = 'ec_app_notify_last_error';
const POLL_MS = 60 * 1000;
const RECONNECT_MS = 8 * 1000;

let socketTask = null;
let pollTimer = null;
let reconnectTimer = null;
let started = false;
let connecting = false;
let lastUnread = null;

export function getAppNotificationEnabled() {
  const stored = uni.getStorageSync(ENABLED_KEY);
  return stored === '' || stored === undefined ? true : stored !== false;
}

export function setAppNotificationEnabled(enabled) {
  uni.setStorageSync(ENABLED_KEY, !!enabled);
  if (enabled) {
    requestNotificationPermission();
    startAppNotificationWatcher();
  } else {
    stopAppNotificationWatcher();
  }
}

function emitUnread(total) {
  uni.$emit('notification:unread', Number(total) || 0);
  // #ifdef APP-PLUS
  try { plus.runtime.setBadgeNumber(Number(total) || 0); } catch { /* 某些桌面不支 */ }
  // #endif
}

function maybeNotify(previous, next) {
  if (previous == null || next <= previous || !getAppNotificationEnabled()) return;
  const added = next - previous;
  // #ifdef APP-PLUS
  try {
    sendLocalNotification(
      '工科竞赛助手',
      added === 1 ? '你有 1 条新消息' : `你有 ${added} 条新消息`,
    );
  } catch { /* 通知权限或机型能力不可用时只更新角标 */ }
  // #endif
}

function sendLocalNotification(title, content) {
  // #ifdef APP-PLUS
  return createAndroidLocalNotification(title, content);
  // #endif
  return false;
}

function createAndroidLocalNotification(title, content) {
  // #ifdef APP-PLUS
  if (typeof plus === 'undefined' || plus.os?.name !== 'Android' || !plus.android) return false;
  try {
    const main = plus.android.runtimeMainActivity();
    const Context = plus.android.importClass('android.content.Context');
    const NotificationManager = plus.android.importClass('android.app.NotificationManager');
    const Notification = plus.android.importClass('android.app.Notification');
    const Build = plus.android.importClass('android.os.Build');
    const Intent = plus.android.importClass('android.content.Intent');
    const PendingIntent = plus.android.importClass('android.app.PendingIntent');
    const manager = main.getSystemService(Context.NOTIFICATION_SERVICE);
    if (!manager) return false;

    const channelId = 'ec_message_center';
    if (Number(Build.VERSION.SDK_INT) >= 26) {
      const NotificationChannel = plus.android.importClass('android.app.NotificationChannel');
      const channel = plus.android.newObject(
        'android.app.NotificationChannel',
        channelId,
        '消息提醒',
        NotificationManager.IMPORTANCE_DEFAULT,
      );
      channel.setDescription('评论、审批、私信和系统通知');
      manager.createNotificationChannel(channel);
    }

    let appIcon = 0;
    let pendingIntent = null;
    try {
      const applicationInfo = plus.android.invoke(main, 'getApplicationInfo');
      appIcon = Number(plus.android.getAttribute(applicationInfo, 'icon')) || 0;
    } catch { /* 图标读取失败不阻断通知 */ }
    try {
      const packageName = plus.android.invoke(main, 'getPackageName');
      const packageManager = plus.android.invoke(main, 'getPackageManager');
      const launchIntent = plus.android.invoke(
        packageManager,
        'getLaunchIntentForPackage',
        packageName,
      );
      if (launchIntent) {
        plus.android.invoke(
          launchIntent,
          'setFlags',
          Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP,
        );
        const pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        pendingIntent = PendingIntent.getActivity(main, 0, launchIntent, pendingFlags);
      }
    } catch { /* 点击跳转失败时仍发送通知 */ }

    const builder = Number(Build.VERSION.SDK_INT) >= 26
      ? plus.android.newObject('android.app.Notification$Builder', main, channelId)
      : plus.android.newObject('android.app.Notification$Builder', main);
    builder
      .setSmallIcon(appIcon)
      .setContentTitle(title)
      .setContentText(content)
      .setAutoCancel(true);
    if (pendingIntent) builder.setContentIntent(pendingIntent);
    if (Number(Build.VERSION.SDK_INT) < 26) {
      builder.setPriority(Notification.PRIORITY_DEFAULT);
    }
    manager.notify(Number(Date.now() % 2147483647), builder.build());
    uni.removeStorageSync(ERROR_KEY);
    return true;
  } catch (error) {
    uni.setStorageSync(ERROR_KEY, String(error?.message || error || 'native notification failed'));
    return false;
  }
  // #endif
  return false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function testAppNotification() {
  // #ifdef APP-PLUS
  if (getRuntimeOS() !== 'android') {
    return {
      supported: false,
      ok: false,
      error: 'iOS 通知请通过系统设置和正式推送服务验证',
    };
  }
  requestNotificationPermission();
  await sleep(500);
  const ok = sendLocalNotification('工科竞赛助手', '测试通知已发送，通知功能工作正常。');
  return {
    supported: true,
    ok,
    error: ok ? '' : String(uni.getStorageSync(ERROR_KEY) || '通知发送失败'),
  };
  // #endif
  return { supported: false, ok: false, error: '仅 Android App 支持测试通知' };
}

function applyUnread(rawTotal) {
  const next = Number(rawTotal) || 0;
  maybeNotify(lastUnread, next);
  lastUnread = next;
  emitUnread(next);
}

export async function refreshAppNotificationUnread() {
  if (!isLoggedIn()) {
    lastUnread = 0;
    emitUnread(0);
    return 0;
  }
  try {
    const result = await api.unreadCount();
    const total = Number(result.total || result.count || result.unread || 0);
    applyUnread(total);
    return total;
  } catch {
    return lastUnread || 0;
  }
}

export function requestNotificationPermission() {
  // #ifdef APP-PLUS
  if (uni.getStorageSync(PROMPTED_KEY)) return;
  uni.setStorageSync(PROMPTED_KEY, 1);
  try {
    if (plus.os.name === 'Android' && plus.android?.requestPermissions) {
      plus.android.requestPermissions(
        ['android.permission.POST_NOTIFICATIONS'],
        () => {},
        () => {},
      );
    }
  } catch { /* Android 12 及以下不需要该运行时权限 */ }
  // #endif
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  if (!started || !isLoggedIn() || !getAppNotificationEnabled()) return;
  reconnectTimer = setTimeout(connectRealtime, RECONNECT_MS);
}

async function connectRealtime() {
  if (connecting || !started || !isLoggedIn() || !getAppNotificationEnabled()) return;
  connecting = true;
  try {
    const ticket = await api.realtimeTicket();
    if (!ticket?.ticket) throw new Error('realtime ticket unavailable');
    const wsBase = BASE_URL.replace(/^http/i, 'ws');
    const url = `${wsBase}/api/realtime/ws?ticket=${encodeURIComponent(ticket.ticket)}`;
    socketTask = uni.connectSocket({
      url,
      complete: () => {},
    });
    socketTask.onOpen(() => {
      connecting = false;
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    });
    socketTask.onMessage((event) => {
      let data = {};
      try { data = JSON.parse(event.data || '{}'); } catch { return; }
      if (data.event === 'unread_changed' && data.counts) {
        applyUnread(Number(data.counts.total) || 0);
      } else if (data.event === 'notification_new') {
        refreshAppNotificationUnread();
      }
    });
    socketTask.onError(() => {
      connecting = false;
      closeSocket();
      scheduleReconnect();
    });
    socketTask.onClose(() => {
      connecting = false;
      socketTask = null;
      scheduleReconnect();
    });
  } catch {
    connecting = false;
    scheduleReconnect();
  }
}

function closeSocket() {
  try { socketTask?.close?.({}); } catch { /* ignore */ }
  socketTask = null;
}

export function startAppNotificationWatcher() {
  if (started || !isLoggedIn() || !getAppNotificationEnabled()) return;
  started = true;
  requestNotificationPermission();
  refreshAppNotificationUnread();
  connectRealtime();
  clearInterval(pollTimer);
  pollTimer = setInterval(refreshAppNotificationUnread, POLL_MS);
}

export function stopAppNotificationWatcher() {
  started = false;
  clearInterval(pollTimer);
  clearTimeout(reconnectTimer);
  pollTimer = null;
  reconnectTimer = null;
  closeSocket();
}

export function resetAppNotificationState() {
  stopAppNotificationWatcher();
  lastUnread = null;
  emitUnread(0);
}
