import { getLatestRelease, notesForPlatform } from '@manual-shared/release-notes.js';

const SEEN_KEY = 'ec_web_release_seen_version';
let memorySeen = '';

function readSeenVersion() {
  try {
    return localStorage.getItem(SEEN_KEY) || memorySeen;
  } catch {
    return memorySeen;
  }
}

export function getPendingWebRelease() {
  const release = getLatestRelease();
  if (!release || !release.version) return null;
  if (readSeenVersion() === String(release.version)) return null;
  return {
    version: String(release.version),
    releasedAt: String(release.releasedAt || ''),
    title: String(release.title || ''),
    summary: String(release.summary || ''),
    items: notesForPlatform(release, 'web'),
  };
}

export function markWebReleaseSeen(version) {
  const value = String(version || '');
  if (!value) return;
  memorySeen = value;
  try {
    localStorage.setItem(SEEN_KEY, value);
  } catch {
    // Private mode / storage disabled: keep the in-memory acknowledgement.
  }
}
