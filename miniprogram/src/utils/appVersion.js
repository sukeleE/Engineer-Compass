const FALLBACK_VERSION_NAME = '1.7.7';
const FALLBACK_VERSION_CODE = 177;

export function getCurrentAppVersion() {
  let versionName = FALLBACK_VERSION_NAME;
  let versionCode = FALLBACK_VERSION_CODE;
  // #ifdef APP-PLUS
  versionName = String(plus.runtime.version || versionName);
  versionCode = Number(plus.runtime.versionCode || versionCode);
  // #endif
  return { versionName, versionCode };
}
