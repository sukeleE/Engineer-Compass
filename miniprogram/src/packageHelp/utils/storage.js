const KEYS = {
  bookmarks: 'ec_manual_bookmarks_v1',
  history: 'ec_manual_history_v1',
  progress: 'ec_manual_progress_v1',
};

function read(key, fallback) {
  try {
    const value = uni.getStorageSync(key);
    return value == null || value === '' ? fallback : value;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try { uni.setStorageSync(key, value); } catch { /* storage unavailable */ }
}

export function loadBookmarks() {
  const rows = read(KEYS.bookmarks, []);
  return Array.isArray(rows) ? rows.filter((id) => typeof id === 'string') : [];
}

export function toggleBookmark(id) {
  const rows = loadBookmarks();
  const next = rows.includes(id) ? rows.filter((row) => row !== id) : [id, ...rows];
  write(KEYS.bookmarks, next.slice(0, 100));
  return next;
}

export function loadHistory() {
  const rows = read(KEYS.history, []);
  return Array.isArray(rows)
    ? rows.filter((row) => row && typeof row.id === 'string').slice(0, 20)
    : [];
}

export function recordHistory(id) {
  const rows = loadHistory().filter((row) => row.id !== id);
  rows.unshift({ id, at: Date.now() });
  write(KEYS.history, rows.slice(0, 20));
  return rows;
}

export function loadProgress() {
  const value = read(KEYS.progress, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function saveArticleProgress(id, percent, opts = {}) {
  if (!id) return loadProgress();
  const all = loadProgress();
  const previous = all[id] || {};
  const nextPercent = Math.max(Number(previous.percent) || 0, Math.max(0, Math.min(100, Math.round(percent))));
  all[id] = {
    percent: nextPercent,
    read: !!(previous.read || opts.read || nextPercent >= 90),
    at: Date.now(),
  };
  write(KEYS.progress, all);
  return all;
}
