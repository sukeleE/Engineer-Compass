export function getRuntimeOS() {
  let os = '';
  // #ifdef APP-PLUS
  try {
    os = String(plus.os?.name || '');
  } catch { /* 非 App 环境 */ }
  // #endif
  return os.toLowerCase();
}

export function isAndroidApp() {
  return getRuntimeOS() === 'android';
}

export function isIOSApp() {
  return getRuntimeOS() === 'ios';
}

export function isMiniProgram() {
  let value = false;
  // #ifdef MP-WEIXIN
  value = true;
  // #endif
  return value;
}

export function isH5Runtime() {
  let value = false;
  // #ifdef H5
  value = true;
  // #endif
  return value;
}
