export const ANDROID_APP_DOWNLOAD_URL = 'https://gkjsdh.xyz/api/app/download/latest.apk';

function showBrowserDownloadTip() {
  uni.showModal({
    title: '下载 Android App',
    content: '微信内不能直接安装 APK。复制下载链接后，请打开手机浏览器粘贴访问并安装。',
    confirmText: '复制链接',
    cancelText: '取消',
    success(result) {
      if (!result.confirm) return;
      uni.setClipboardData({
        data: ANDROID_APP_DOWNLOAD_URL,
        success: () => uni.showToast({ title: '下载链接已复制', icon: 'success' }),
      });
    },
  });
}

export function openAndroidAppDownload() {
  // #ifdef APP-PLUS
  uni.showToast({ title: '当前已在使用 Android App', icon: 'none' });
  return;
  // #endif

  // #ifdef MP-WEIXIN
  showBrowserDownloadTip();
  return;
  // #endif

  // #ifdef H5
  if (/MicroMessenger/i.test(window.navigator.userAgent)) {
    showBrowserDownloadTip();
    return;
  }
  const link = document.createElement('a');
  link.href = ANDROID_APP_DOWNLOAD_URL;
  link.download = '';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return;
  // #endif

  showBrowserDownloadTip();
}
