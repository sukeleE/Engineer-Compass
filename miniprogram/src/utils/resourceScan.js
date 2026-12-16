import { parseResourceQrToken } from './resourceQr.js';

export function resourceScanRoute(raw, source = 'scan') {
  const token = parseResourceQrToken(raw);
  if (!token) return '';
  return `/packageOps/pages/booking/scan?token=${encodeURIComponent(token)}&from=${encodeURIComponent(source)}`;
}

function openAppPermissionSettings() {
  // #ifdef APP-PLUS
  if (typeof uni.openAppAuthorizeSetting === 'function') {
    uni.openAppAuthorizeSetting({
      fail: () => uni.showToast({ title: '请到系统设置中开启相机权限', icon: 'none' }),
    });
    return;
  }
  // #endif
  uni.showToast({ title: '请到系统设置中开启相机权限', icon: 'none' });
}

export function showScanFailure(message = '未识别到有效的资源预约二维码') {
  uni.showModal({
    title: '无法识别二维码',
    content: message,
    confirmText: '重新扫描',
    cancelText: '取消',
    success: (result) => {
      if (result.confirm) openResourceScanner();
    },
  });
}

export function openResourceScanner(source = 'services') {
  // #ifdef H5
  uni.showModal({
    title: '请使用手机 App',
    content: 'H5 暂不支持原生扫一扫，请使用手机 App 或微信小程序扫描资源二维码。',
    showCancel: false,
    confirmText: '知道了',
  });
  return;
  // #endif

  // #ifndef H5
  uni.scanCode({
    scanType: ['qrCode'],
    success: (result) => {
      const route = resourceScanRoute(result.result, source);
      if (!route) return showScanFailure();
      uni.navigateTo({
        url: route,
        fail: () => {
          uni.redirectTo({
            url: route,
            fail: () => uni.showToast({ title: '扫码页面打开失败', icon: 'none' }),
          });
        },
      });
    },
    fail: (error) => {
      const message = String(error.errMsg || '');
      if (message.includes('cancel')) return;
      if (
        message.includes('auth deny') ||
        message.includes('permission') ||
        message.includes('authorize')
      ) {
        uni.showModal({
          title: '需要相机权限',
          content: '扫描资源二维码需要使用相机。首次使用时请在系统提示中允许。',
          confirmText: '去设置',
          cancelText: '稍后',
          success: (result) => {
            if (result.confirm) openAppPermissionSettings();
          },
        });
        return;
      }
      showScanFailure('扫码没有完成，请检查相机状态后重试');
    },
  });
  // #endif
}
