# Android App 自动更新发布流程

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

1. 修改 `miniprogram/src/manifest.json` 的 `versionName` 和 `versionCode`。
2. 同步修改 `miniprogram/src/utils/appUpdate.js` 中的兜底版本。
3. 构建 Android 安装包。
4. 将新 APK 复制为 `backend/public/downloads/EngineerCompass-Android-latest.apk`。
5. 更新 `backend/public/downloads/android-version.json`：
   - `latestVersion`
   - `versionCode`
   - `sizeBytes`
   - `sha256`
   - `publishedAt`
   - `notes`
   - 是否需要强制更新 `force`
6. 部署后端并重启 PM2。
7. 验证以下地址：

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
版本名：1.6.1
版本号：161
SHA-256：D6573B3A2F100D1978F9DD4C1FD9A4D9F7D23CBB039083DDCA9B055D4495A8DE
```

当前线上已部署并验证：

```text
https://gkjsdh.xyz/api/app/version
https://gkjsdh.xyz/api/app/download/latest.apk
```
