# Engineer-Compass Windows 桌面端

这是网站完整功能的 Windows 桌面客户端。桌面端自带 Electron Chromium 运行内核，不依赖系统 WebView2，不存在网页功能缩水。解压后直接双击 `EngineerCompass.Desktop.exe`。

## 功能

- 完整网站页面：竞赛、日程、项目小组、资源分享、资源预约、采购申报、费用报销、个人中心、管理后台与使用说明书
- 持久登录态，支持邮箱验证码、GitHub 与飞书 OAuth
- 上传、下载、摄像头、麦克风、通知和剪贴板权限
- 原生前进、后退、刷新、快捷导航、F1 打开说明书
- 80% 至 150% 页面缩放
- 单实例运行、下载进度、加载进度与断网状态提示
- 三色界面：中性色、青绿色、暖棕色
- 便携运行：账号缓存与桌面日志保存在 `runtime\data`，不写系统 AppData

## 开发运行

```powershell
cd D:\desktop\03_代码项目\竞赛指导\electron-desktop
npm install
npm start
```

## 构建发布包

```powershell
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

构建产物：

- `dist\EngineerCompass-Desktop\EngineerCompass.Desktop.exe`
- `EngineerCompass-Desktop-Windows-x64-v1.zip`
