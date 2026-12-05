import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const router = express.Router();
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const downloadDir = path.resolve(currentDir, '../public/downloads');
const versionFile = path.join(downloadDir, 'android-version.json');
const apkFile = path.join(downloadDir, 'EngineerCompass-Android-latest.apk');

router.get('/version', (req, res) => {
  try {
    const config = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
    res.set('Cache-Control', 'no-store');
    res.json(config);
  } catch {
    res.status(500).json({ error: 'Android 版本配置不可用' });
  }
});

router.get('/download/latest.apk', (req, res) => {
  if (!fs.existsSync(apkFile)) {
    return res.status(404).json({ error: 'Android 安装包不存在' });
  }
  res.set('Content-Type', 'application/vnd.android.package-archive');
  res.set('Content-Disposition', 'attachment; filename="EngineerCompass-Android-latest.apk"');
  res.set('Cache-Control', 'public, max-age=60, must-revalidate');
  res.sendFile(apkFile);
});

export default router;
