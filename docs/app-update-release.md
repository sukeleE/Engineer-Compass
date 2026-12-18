# Android App 自动更新发布流程

## 更新说明是发布必填项

每次发布会同时更新网页端、Android App 和微信小程序。发布前必须在
`shared/release-notes.js` 顶部增加一条新版本记录，写明用户能感知到的变化，不能只写“优化体验”。

三端共用这份更新说明：

- 网页端：更新后首次进入站点展示一次“本次更新内容”，并在使用说明中保留版本记录。
- Android App：旧版本通过更新弹窗看到新版本内容；升级后首次启动再次展示已安装版本的更新说明。
- 微信小程序：新版本首次启动展示一次“更新内容”，在“我的 → 版本与更新”中可随时回看。

发布检查：

```bash
cd miniprogram
node scripts/verify-app-update.mjs
```

该检查会确认：

- `shared/release-notes.js` 最新记录与 `manifest.json` 版本一致；
- Android 更新接口的 `notes` 与共享更新说明的 Android 文案一致；
- 每个平台至少有一条可见更新内容；
- 三端都接入了更新说明展示逻辑。

App 启动后会请求：

```text
GET https://gkjsdh.xyz/api/app/version
```

发现服务端 `versionCode` 高于当前安装包时，显示更新弹窗。用户确认后，App 下载：

```text
GET https://gkjsdh.xyz/api/app/download/latest.apk
```

并调用 Android 系统安装器。

## 服务端文件

```text
backend/routes/appUpdates.js
backend/public/downloads/android-version.json
backend/public/downloads/EngineerCompass-Android-latest.apk
```

## 发布新版本

1. 在 `shared/release-notes.js` 顶部新增版本记录，填写标题、摘要和各端更新条目。
2. 修改 `miniprogram/src/manifest.json` 的 `versionName` 和 `versionCode`。
3. 同步修改 `miniprogram/src/utils/appVersion.js` 中的兜底版本。
4. 构建 Android 安装包。
5. 将新 APK 复制为 `backend/public/downloads/EngineerCompass-Android-latest.apk`。
6. 更新 `backend/public/downloads/android-version.json`：
   - `latestVersion`
   - `versionCode`
   - `sizeBytes`
   - `sha256`
   - `publishedAt`
   - `notes`
   - 是否需要强制更新 `force`
7. 运行 `node scripts/verify-app-update.mjs`，确认版本与更新说明一致。
8. 部署后端并重启 PM2，重新构建并发布网页端。
9. 构建并上传新的微信小程序版本。
10. 验证以下地址：

```text
https://gkjsdh.xyz/api/app/version
https://gkjsdh.xyz/api/app/download/latest.apk
```

## 更新策略

- 自动检查间隔：6 小时。
- 用户选择稍后：同版本 24 小时内不再自动提示。
- `force=true`：不显示稍后按钮。
- 手动检查：账号设置中的“检查更新”。
- H5 和微信小程序只提示前往 Android App，不执行 APK 安装。

## 当前版本

```text
版本名：1.7.7
版本号：177
SHA-256：BD3C150AD0476929CDCBB67B2FACCD282F2F57D98537BA52488426B51FFAB34C
```

当前线上已部署并验证：

```text
https://gkjsdh.xyz/api/app/version
https://gkjsdh.xyz/api/app/download/latest.apk
```
