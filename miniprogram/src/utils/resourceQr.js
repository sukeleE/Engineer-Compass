// 兼容轻量扫码页、旧网页扫码路径和纯令牌二维码。
export function parseResourceQrToken(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const decoded = decodeURIComponent(value);
    const byQuery = decoded.match(/[?&]token=([^&#]+)/);
    if (byQuery) return decodeURIComponent(byQuery[1]);
    const legacy = decoded.match(/\/public\/resource-use\/([^/?#]+)/);
    if (legacy) return decodeURIComponent(legacy[1]);
    if (/^[A-Za-z0-9_-]{20,128}$/.test(decoded)) return decoded;
  } catch {
    return '';
  }
  return '';
}
