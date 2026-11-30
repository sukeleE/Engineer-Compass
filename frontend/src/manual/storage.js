const KEYS = {
  bookmarks: 'ec_manual_bookmarks_v1',
  history: 'ec_manual_history_v1',
  progress: 'ec_manual_progress_v1',
};

function readArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function readObject(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

export function loadBookmarks() {
  return readArray(KEYS.bookmarks).filter((id) => typeof id === 'string');
}

export function toggleBookmark(id) {
  const rows = loadBookmarks();
  const next = rows.includes(id) ? rows.filter((row) => row !== id) : [id, ...rows];
  write(KEYS.bookmarks, next.slice(0, 100));
  return next;
}

export function loadHistory() {
  return readArray(KEYS.history)
    .filter((row) => row && typeof row.id === 'string')
    .slice(0, 20);
}

export function recordHistory(id) {
  const rows = loadHistory().filter((row) => row.id !== id);
  rows.unshift({ id, at: Date.now() });
  write(KEYS.history, rows.slice(0, 20));
  return rows;
}

export function loadProgress() {
  return readObject(KEYS.progress);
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

export function clearArticleProgress(id) {
  const all = loadProgress();
  delete all[id];
  write(KEYS.progress, all);
  return all;
}

export function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
