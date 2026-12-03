# Engineer-Compass Native

纯 WinForms 桌面客户端，不包含 WebView、Electron 或网页嵌套。界面使用 ReaLTaiizor 第三方组件和本地原生控件实现，业务数据直接调用 Engineer-Compass 后端 API。

## 原生功能

- 邮箱验证码登录、邮箱密码登录、注册和忘记密码
- GitHub 原生登录：系统浏览器完成授权，桌面端通过一次性票据自动回登
- 工作台、竞赛库、竞赛详情和 AI 备赛计划
- 日程计划、任务勾选与进度同步
- 项目小组：创建、邀请码加入、任务、角色、成员、资料上传下载、群聊、签到码考勤
- 资源分享：浏览、发布、评论、点赞、收藏和整包下载
- 资源预约：项目、资源台账、预约、审批
- 采购申报：档案、申请、明细、审批轨迹
- 费用报销：项目、成员、费用记录与统计
- AI 助手、个人资料、实名/学号、修改密码和消息中心
- 本地完整使用说明书，包含负责人与管理员指南

## 构建

```powershell
cd D:\desktop\03_代码项目\竞赛指导\winform-native
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

输出：

- `bin\EngineerCompass.Native.exe`
- `EngineerCompass-Native-Windows-x64.zip`

客户端数据保存在程序目录的 `data` 文件夹，包括登录态、昵称和说明书书签。
