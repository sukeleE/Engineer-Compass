import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  isUpdateAvailable,
  normalizeUpdateConfig,
} from '../src/utils/appUpdate.js';
import {
  RELEASE_PLATFORMS,
  getLatestRelease,
  notesForPlatform,
  releaseNotes,
} from '../../shared/release-notes.js';

const root = path.resolve('..');
const manifest = JSON.parse(fs.readFileSync(path.resolve('src/manifest.json'), 'utf8'));
const configPath = path.join(root, 'backend/public/downloads/android-version.json');
const apkPath = path.join(root, 'backend/public/downloads/EngineerCompass-Android-latest.apk');

const normalized = normalizeUpdateConfig({
  latestVersion: '1.6.0',
  versionCode: 160,
  downloadUrl: 'https://gkjsdh.xyz/downloads/app.apk',
  notes: ['更新一', '', '更新二'],
  force: true,
});
assert.equal(normalized.latestVersion, '1.6.0');
assert.equal(normalized.versionCode, 160);
assert.deepEqual(normalized.notes, ['更新一', '更新二']);
assert.equal(normalized.force, true);
assert.equal(isUpdateAvailable({ versionCode: 150 }, normalized), true);
assert.equal(isUpdateAvailable({ versionCode: 160 }, normalized), false);

assert.ok(fs.existsSync(configPath), 'android update config is missing');
assert.ok(fs.existsSync(apkPath), 'published Android APK is missing');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

assert.equal(config.platform, 'android');
assert.equal(config.packageName, 'xyz.gkjsdh.compass');
assert.equal(config.latestVersion, manifest.versionName);
assert.equal(Number(config.versionCode), Number(manifest.versionCode));
assert.ok(config.downloadUrl.startsWith('https://'));

assert.ok(releaseNotes.length > 0, 'shared release notes are empty');
const latestRelease = getLatestRelease();
assert.equal(latestRelease.version, manifest.versionName, 'latest shared release must match manifest version');
assert.equal(Number(latestRelease.versionCode), Number(manifest.versionCode), 'latest shared release code must match manifest');
assert.deepEqual(
  notesForPlatform(latestRelease, 'android'),
  config.notes,
  'Android update popup notes must match shared release notes',
);
for (const platform of RELEASE_PLATFORMS) {
  assert.ok(
    notesForPlatform(latestRelease, platform).length > 0,
    `latest release has no visible notes for ${platform}`,
  );
}
for (let i = 1; i < releaseNotes.length; i += 1) {
  assert.ok(
    Number(releaseNotes[i - 1].versionCode) > Number(releaseNotes[i].versionCode),
    'shared release notes must stay in newest-first order',
  );
}

const apk = fs.readFileSync(apkPath);
assert.equal(apk.length, Number(config.sizeBytes), 'published APK size mismatch');
const sha256 = crypto.createHash('sha256').update(apk).digest('hex').toUpperCase();
assert.equal(sha256, String(config.sha256).toUpperCase(), 'published APK SHA-256 mismatch');

const appSource = fs.readFileSync(path.resolve('src/App.vue'), 'utf8');
assert.ok(appSource.includes('checkForAndroidUpdate'), 'automatic update check is not wired into App.vue');
assert.ok(appSource.includes('maybeShowReleaseNotes'), 'automatic what-changed notice is not wired into App.vue');
const accountSource = fs.readFileSync(path.resolve('src/pages/me/main.vue'), 'utf8');
assert.ok(accountSource.includes('checkForAndroidUpdate'), 'manual update check is missing from account settings');
assert.ok(accountSource.includes('showReleaseNotes'), 'mini-program manual update action does not show release notes');
assert.ok(accountSource.includes('查看本次版本更新了什么'), 'version row does not explain release notes');
const webAppSource = fs.readFileSync(path.join(root, 'frontend/src/App.vue'), 'utf8');
assert.ok(webAppSource.includes('ReleaseNotesDialog'), 'web app does not show release notes');
assert.ok(webAppSource.includes('queueReleaseNotes'), 'web release notes are not queued behind announcements');

console.log(JSON.stringify({
  ok: true,
  versionName: config.latestVersion,
  versionCode: config.versionCode,
  releaseNotes: releaseNotes.length,
  apkBytes: apk.length,
  sha256,
}, null, 2));
