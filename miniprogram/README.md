# Engineer-Compass 微信小程序（uni-app + Vue3 + Vite）

这是与既有 H5（`../frontend`）和 Express 后端（`../backend`）**长期并存**的微信小程序端，不是 H5 改造版。三端共用同一套数据库、会话 token 和业务 API：

- H5：继续承载完整管理后台、复杂文件处理、OAuth/外部工具等桌面端能力。
- 小程序：聚焦移动端高频场景，覆盖竞赛、备赛、小组、考勤、社交、分享、运营协作和轻量审核。
- 后端：`Authorization: Bearer <token>` 会话机制天然适配小程序；微信 openid 只作为新增登录绑定，不替换原账号体系。

当前已注册 **64 个页面**：主包 15 页 + 8 个分包 49 页；`npm run build:mp-weixin` 和 `npm run build:app` 均通过。

## 0. 移动端 V2（2026-12-05）

底部导航采用 5 个一级入口：**首页 / 竞赛 / 计划 / 协作 / 服务**。个人中心与消息通知进入所有主页面右上角的头像/铃铛入口，不再把业务模块集中在“我的 → 完整功能”。

```text
首页汇总 → 竞赛发现 → 规则生成计划 → 任务执行 → 小组协作 → 服务与运营
```

新增页面：

| 页面 | 路径 | 能力 |
| --- | --- | --- |
| 首页 | `pages/home/main` | 今日任务、近期竞赛、小组动态、常用服务 |
| 竞赛 | `pages/discover/main` | 本地画像推荐、搜索、方向筛选、近期竞赛窗口 |
| 计划 | `pages/plans/main` | 真实日程读取、当前阶段、任务勾选与进度保存 |
| 协作 | `pages/collaboration/main` | 小组切换、任务、进度、考勤、打卡、文件、设备和群聊 |
| 服务 | `pages/services/main` | 报销、采购、预约、资源分享、资源库、荣誉墙、帮助和管理 |
| 我的 | `pages/profile/main` | 由全局头像进入；专业/年级/兴趣/每周时间设置 |
| 竞赛详情 V2 | `pages/competition-detail/main` | 适配理由、参赛信息、来源、准备顺序 |
| 计划设置 V2 | `pages/plan-create/main` | 规则生成计划，不依赖 AI，调用 `/schedule/manual` |

旧版竞赛时间轴、日程、小组、资源和账号页仍保留，并从对应的新模块首页进入。历史页面不删除，避免现有功能回退；产品主路径中不再出现“完整功能”入口。

新增验证脚本：

```bash
node scripts/verify-mobile-v2.mjs
node scripts/verify-mobile-v2-ui.mjs
node scripts/verify-mobile-v2-flow.mjs
node scripts/verify-mobile-navigation-ui.mjs
```

分别覆盖规则算法、390px/320px 页面渲染、登录态计划读取、任务保存和计划生成请求。

## 0.1 Android App 打包准备（2026-12-05）

当前已增加 Android App 构建目标：

```bash
npm run build:app
```

App 资源输出到 `dist/build/app`，最终 APK 需要用 HBuilderX 打开该构建产物或原项目后执行 App 云打包。

已完成：

- Android 包名 `xyz.gkjsdh.compass`
- minSdk 23、targetSdk 35
- 48 / 72 / 96 / 144 / 192px 应用图标
- 竖屏、状态栏、启动页等待首页渲染
- Android 邮箱密码 / 验证码 / 注册流程
- 首次启动隐私与使用说明确认
- 最小网络与媒体权限

本机 HBuilderX 便携版：

```text
C:\Users\78505\AppData\Local\Programs\EngineerCompassTools\HBuilderX-5.38b\HBuilderX\HBuilderX.exe
```

APK 已使用 DCloud 云打包和自有证书构建成功，安装包位于 `../deliverables/android/EngineerCompass-Android-v1.0.0.apk`。静态配置验证：

```bash
node scripts/verify-app-config.mjs
```

## 1. 技术栈与目录

```text
miniprogram/
├── package.json
├── vite.config.js
├── index.html
└── src/
    ├── App.vue
    ├── main.js
    ├── manifest.json          # mp-weixin.appid 上线前必填
    ├── pages.json             # 主包、tabBar、7 个分包路由
    ├── env.js                 # BASE_URL 唯一切换入口
    ├── uni.scss
    ├── components/            # 通用组件（EmptyState、TechTree 等）
    ├── utils/
    │   ├── api.js             # 全模块接口封装，命名与 H5 对齐
    │   ├── request.js         # uni.request、Bearer token、401/实名门禁/60s 超时
    │   ├── auth.js            # uni.storage 登录态
    │   ├── wechat.js          # wx.login/绑定流程
    │   ├── upload.js          # wx.uploadFile multipart 封装（采购票据/发票、资源库上传）
    │   ├── fileBase64.js      # 选图转 base64（头像/汇报/聊天图片契约）
    │   ├── preview.js         # 图片/文档/base64 附件预览
    │   ├── guard.js           # 登录门禁与 toast
    │   └── format.js          # 时间、金额、Markdown、技术栈等格式化
    ├── pages/                 # 主包页面
    ├── packageCompetition/    # 竞赛详情、AI 问答、未知竞赛收录
    ├── packagePlan/           # 备赛/学习计划、笔记、计划对话
    ├── packageTeam/           # 小组、任务、进度、文件、设备、考勤
    ├── packageSocial/         # 通知、好友、私信、反馈
    ├── packageShare/          # 资源分享、荣誉墙、公开用户主页
    ├── packageOps/            # 报销、采购、资源预约
    └── packageAdmin/          # 移动端轻量审核端
```

## 2. 页面地图

### 主包（15 页）

| 页面 | 路径 | 能力 |
| --- | --- | --- |
| 首页 V2 | `pages/home/main` | 当前底部 Tab；今日任务、近期竞赛、小组摘要、常用服务 |
| 竞赛 V2 | `pages/discover/main` | 当前底部 Tab；推荐、搜索、筛选、竞赛窗口 |
| 计划 V2 | `pages/plans/main` | 当前底部 Tab；真实日程、任务完成度、进度保存 |
| 协作 V2 | `pages/collaboration/main` | 当前底部 Tab；小组切换与 8 个团队工具 |
| 服务 V2 | `pages/services/main` | 当前底部 Tab；运营服务、内容资产、帮助与管理 |
| 我的 V2 | `pages/profile/main` | 全局头像入口；推荐设置与账号能力 |
| 竞赛详情 V2 | `pages/competition-detail/main` | 适配度、关键信息、准备阶段、生成计划入口 |
| 计划设置 V2 | `pages/plan-create/main` | 每周时间、基础、开始日期、规则计划生成 |
| 竞赛时间轴（旧） | `pages/timeline/main` | 完整筛选、搜索、收录入口、公告 |
| 备赛日程（旧） | `pages/schedule/main` | 多计划展开、学习日程、月历、进度勾选 |
| 项目小组（旧） | `pages/team/main` | 我的小组、创建/加入小组 |
| 资源中心（旧） | `pages/resource/main` | 公告、分享、协作运营、消息反馈聚合入口 |
| 我的（旧） | `pages/me/main` | 头像/昵称/手机号编辑、实名、微信绑定、资源库 |
| 登录/绑定 | `pages/login/main` | 微信一键登录 → 未绑定则询问有无邮箱账号（有：密码/验证码绑定；无：填邮箱+实名+学号+手机创建账号），不再展示重复微信按钮 |

### packageCompetition（3 页）

- `pages/detail/main`：竞赛详情、备赛流程、技术栈、学习资源。
- `pages/chat/main`：单竞赛 AI 问答，60 秒超时保护。
- `pages/ingest/main`：提交未知竞赛，进入后台审核。

### packagePlan（7 页）

- 学习计划：`pages/study/list`、`pages/study/detail`、`pages/study/create`（AI 生成 / 自编双模式）。
- 自编备赛计划：`pages/schedule/edit`（多阶段多任务，可关联竞赛，走 `/schedule/manual`）。
- 学习笔记：`pages/notes/main`、`pages/notes/edit`。
- AI 计划对话：`pages/planchat/main`。

### packageTeam（10 页）

- 小组：`pages/create/main`、`pages/detail/main`、`pages/members/main`（角色权限/转让组长/自选角色）。
- 协作：`pages/tasks/main`（计划 CRUD、任务拆分、AI 智能拆解与智能分组）、`pages/progress/main`（汇报与评论）、`pages/chat/main`、`pages/files/main`、`pages/devices/main`。
- 考勤：`pages/attendance/main`，含今日打卡、签到码、近 14 天、请假/补签、签到码发布、请假审批、代签、月度统计和规则设置。
- 周期打卡：`pages/checkin/main`，待办/任务/看板/排行四 Tab，覆盖补交、自评、组长评分、精选与优秀墙。

### packageSocial（4 页）

- `pages/notifications/main`：系统通知、公告归档（已读/未读可回看）、评论、点赞、收藏和未读状态；悬浮窗消息中心直达。
- `pages/friends/main`：好友、申请、搜索。
- `pages/dm/main`：私信轮询、已读状态。
- `pages/feedback/main`：意见反馈。

### packageShare（6 页）

- `pages/posts/main`：资源分享列表、排序、标签、分页。
- `pages/post/detail`：帖子详情、Markdown、附件、点赞、收藏、评论、编辑、开源/私密切换、项目文件删除、删帖。
- `pages/post/publish`：发布/编辑图文附件分享，图片以 base64 契约提交。
- `pages/library/main`：个人资源库，multipart 上传、配额条、站内/飞书分享链接生成与撤销、删除、鉴权下载预览。
- `pages/honor/main`：公开荣誉墙，免登录可读。
- `pages/user/main`：公开用户主页、小组/备赛/学习进度、加好友。

### packageOps（8 页）

- 报销：`pages/expense/list`、`pages/expense/detail`。与网页端共用同一套项目/队伍/名单/费用行数据：支持邀请码与最近项目进入、匿名认领和放弃认领、成员自助录入、全项目统一支付与零散票据、按类别附加/预览/识别票据、负责人代录纠错、队伍与成员管理、截止重开、Excel/ZIP 导出。
- 采购：`pages/purchase/list`、`pages/purchase/detail`、`pages/purchase/create`。支持档案 CRUD 与关闭重开、审批人管理（用户搜索/负责人/老师）、申请、审批/驳回、购买截图与发票 multipart 上传及删除、个人/全档案统计。
- 资源预约：`pages/booking/projects`、`pages/booking/detail`、`pages/booking/mine`。支持项目设置、资源 CRUD/归档/恢复、30 分钟整点预约、提交前实时冲突预检、先到先得/审批制、审批、取消、时段总览（甘特数据降级列表）和预约详情轨迹；临时借用无需预定时段，临时借用与长期预约均可点击「使用完成」拍照登记归还，完成后立即释放资源占用。

### packageAdmin（1 页，4 个 Tab）

- `pages/review/main`：待审竞赛采纳/删除；用户搜索、封禁/禁言/解除限制；反馈查看与删除；公告增删改和置顶。无对应权限的 Tab 按后端 403 静默置空。

## 3. 本地开发

```bash
cd miniprogram
npm install
npm run dev:mp-weixin      # watch，产物：dist/dev/mp-weixin
npm run build:mp-weixin    # 生产构建，产物：dist/build/mp-weixin
```

1. 打开微信开发者工具，选择「导入项目」。
2. 开发阶段可导入 `dist/dev/mp-weixin`；发布验收导入 `dist/build/mp-weixin`。
3. 没有正式 AppID 时可使用测试号；正式 AppID 填入 `src/manifest.json` 的 `mp-weixin.appid`。
4. 后端地址在 `src/env.js` 唯一配置：模拟器单机可用 `http://localhost:3000`；**真机调试必须改成电脑局域网 IP**（如 `http://192.168.1.121:3000`，`ipconfig` 查看，换网络后同步修改），手机与电脑连同一 Wi-Fi。开发者工具勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」（manifest 已设 `urlCheck:false`，真机调试模式生效；预览/体验版需 HTTPS 合法域名）。Windows 防火墙需放通 Node.js 入站（首次弹窗点允许，或在高级防火墙中确认 Private/Public 入站规则）。
5. 启动后端：

```bash
cd ../backend
npm install
npm start
```

## 4. 后端联调与微信登录

唯一 API 地址入口：`src/env.js`。

```js
// 三档环境，切换 src/env.js 后重新构建（dev/build 两个产物目录都要编译）
// 线上（当前默认）：https://gkjsdh.xyz —— 已部署微信路由，HTTPS+备案，提审/体验/真机调试均用它
// 局域网真机：http://192.168.1.121:3000（电脑 npm start，手机同 Wi-Fi）
// 模拟器单机：http://localhost:3000
export const BASE_URL = 'https://gkjsdh.xyz';
export const API_BASE = `${BASE_URL}/api`;
```

服务器部署要点（2026-11-06 已上线微信路由）：后端由 root 的 PM2 进程 `compass` 托管（`sudo pm2 restart compass`）；`routes/wechat.js` 上线后 `user` 表经 `database.js` 迁移链自动加 `wechat_openid` 列与部分唯一索引；服务器未设 `NODE_ENV`，故 mock 联调可用，配好 `WECHAT_APPID/WECHAT_SECRET` 后自动切真实 `jscode2session`；预览/体验版需在微信公众平台把 `https://gkjsdh.xyz` 加入 request/uploadFile/downloadFile 合法域名。


> Windows 开发机注意：pdfjs 5 的 legacy 构建在模块加载期需要 `DOMMatrix/ImageData/Path2D`，缺少 `@napi-rs/canvas` 的 win32 原生绑定时会让整个后端启动即崩。`backend/lib/pdf-dom-shim.js` 已在 `pdfDoc.js`/`importPlan.js` 引入 pdf-parse 前注入最小垫片（有真绑定时不覆盖），仅 PDF 光栅化降级，文字层解析与全部非 PDF 路由不受影响；Linux 服务器行为不变。


微信相关路由：

- `GET /api/auth/wechat-status`：查询后端是否配置微信凭证、mock 登录是否可用。
- `POST /api/auth/wechat-login`：`{ code }`；已绑定直接返回 token，未绑定返回 `need_bind` 和一次性 `bind_ticket`。
- `POST /api/auth/wechat-bind`：支持密码绑定、邮箱验证码绑定、注册新账号后绑定。
- 一键登录在微信端直接调用 `wx.login`；状态接口会返回后端 AppID，用于与当前小程序 AppID 自动比对。AppID/AppSecret 错误、code 失效和微信服务超时都会在登录页显示可操作提示。
- `GET /api/auth/wechat-subscribe-config`：订阅消息模板 ID（未配置时为空串，小程序自动跳过授权弹窗）。
- `POST /api/auth/wechat-subscribe-grant`：`{ accepted: ['booking','checkin','team'] }`，授权后按模板累计可下发次数。
- `GET /api/auth/wechat-subscribe-status`：模板配置 + 当前剩余可下发次数。

订阅消息（微信服务通知）配置与验证步骤见 `docs/wechat-subscribe-messages.md`。

后端未配置 `WECHAT_APPID` / `WECHAT_SECRET` 且非生产环境时，小程序会自动生成并持久化 `mock:dev_*` code 做端到端联调；同设备重复登录会映射到同一个 mock openid，生产环境会拒绝 mock code。密钥只能保存在后端 `.env`，不能写进小程序。

## 5. 关键实现约束

- `uni.*` 调用参数保持普通对象，避免在注入参数中使用可选链或对象展开。
- 弹窗使用遮罩 `@click` 关闭、内部 `@click.stop` 阻止冒泡。
- 递归组件显式 `import` 自身。
- `wx.request` 单次请求最长 60 秒，AI 接口统一设置 60 秒超时。
- base64 附件契约为 `{ name, size, mime, data }`，`data` 不带 data URL 前缀；图片 data URL 可直接交给 `image` 组件渲染。
- multipart 上传（采购截图/发票、个人资源库）统一走 `utils/upload.js` 的 `wx.uploadFile`，字段名 `file`；发票支持拍照/相册与聊天记录 PDF 两个来源。
- 主包页面引用工具/组件使用 `../../`，分包页面使用 `../../../`。
- 后端实名门禁返回 403 且 `code === 'need_real_name'` 时，由 `request.js` 统一弹窗引导实名认证。
- 预约、报销、采购三个模块均以后端真实姓名门禁为准。
- AI 功能统一由 `src/utils/features.js` 的 `AI_UI_ENABLED` 控制，当前为关闭状态：聊天、AI 计划、智能拆解/分组、BOM 与票据识别、智能导入等入口均隐藏，确认和保存流程保留人工操作；底层 API 封装仍在，但关闭期间会直接拒绝调用。
- 报销整理针对手机端使用紧凑布局：仅展示已有费用类别、新增统一从顶部进入，队长操作使用底部弹层与系统动作面板，列表/详情支持下拉刷新并保证 320px 宽度无横向溢出。
- 赛事首页使用本地 SWR 缓存 + 每批 24 条的增量渲染，避免一次铺开全部竞赛卡片；`displayName`、`download`、`expenseMeta`、`adminPerms`、`swrCache` 等分包专用工具已移入对应分包，主包不再携带仅分包使用的 JS。
- 小程序启动时关闭调试模式（`wx.setEnableDebug(false)`，构建配置 `debug:false`）；构建插件会剔除任何名为 `iconfont.js` 的产物，避免其 DOM 检测代码在正式版造成白屏。Iconfont 字体本身使用 CSS/字体文件，不依赖该脚本。
- 学习浮标：5 个 tab 右下角统一挂 FloatingDock（仿网页版 ToolDock），可自由拖动（位置持久化、自动避开屏幕边界，靠近顶部/左侧时展开方向自动翻转），展开番茄钟/倒数日/学习笔记/消息中心；番茄钟状态跨页共享并按结束时间校准，倒数日存本地 storage；消息中心未读红点包含未读公告，读过的公告在消息中心「公告」tab 归档可回看。
- 公告：5 个 tab 统一挂载 AnnouncementBanner；仅未读公告显示顶部横幅，用户打开/关闭后立即标记已读并撤掉横幅；popup 公告首次进入自动弹窗；已读公告统一归档到消息中心「公告」tab 可回看。
- 分享：首页/日程/小组/资源/我的、竞赛详情、小组邀请、帖子、用户主页、荣誉墙、资源分享列表均实现 onShareAppMessage + onShareTimeline（小组详情仅好友分享，链接带邀请码 code，落地页自动拉起加入弹窗；私密帖隐藏朋友圈分享）。

## 6. 隔离 smoke 验收

本地已用数据库副本和临时 PDF loader 做过零污染 smoke：不触碰 `backend/data/compass.db`。主冒烟 `smoke-miniprogram.mjs` 覆盖 117 个断言，补充冒烟 `smoke-new-features.mjs` 覆盖 69 个断言（共 186 个），包括：

- 注册、实名、会话、微信 mock 登录与绑定。
- 备赛日程、学习计划、每日笔记。
- 小组、考勤规则、签到码、请假审批、补签任务。
- 好友、私信、通知、反馈。
- 发帖、点赞、收藏、评论、公开用户主页、荣誉墙。
- 公告和待审竞赛管理入口。
- 预约项目/资源/审批制/先到先得/冲突预检/资源编辑归档/时段总览/我的预约。
- 采购档案/审批人/申请/审批/驳回/统计/截图与发票 multipart 上传删除。
- 报销项目/队伍/成员/认领重置；小程序端邀请码进入、成员认领与自助填报使用同一组 `/expense/o/:code` 接口。
- 资料（昵称/头像/手机号）、用户封禁禁言、反馈处理、个人资源库、AI 任务拆解。

Windows 本地若遇到 `DOMMatrix is not defined`，来自 `pdfjs-dist` 的可选原生画布依赖 `@napi-rs/canvas` 缺失；Linux 生产环境安装完整依赖后不受影响。本地 smoke 可临时桩掉 `lib/pdfDoc.js` 与 `pdf-parse`，只验证非 PDF 解析业务链。

## 7. 刻意不移植的 H5 能力（保留在网页版）

小程序以移动端高频场景为边界，下列后端能力已封装但刻意不接线（审计 `audit-api-usage.mjs` 的 unused 白名单）：

- 邮箱密码注册/登录/改密/重置/换绑：小程序以微信一键登录为主，账号体系仍与 H5 互通。
- Ghost 幽灵帖巡检、Gitee 仓库树与一键同步、飞书深度绑定：桌面管理/外部集成场景。
- 公开 slug 主页（`/share/u/:username`、`/share/p/:username/:slug`）：面向搜索引擎的外部门户，小程序内用 id 制 `userPublic`/`sharePost` 等价页面替代。
- `teamInvite`：邀请码已随小组详情内联返回，无需单独拉取；`attendanceRedeem` 与签到码打卡（`checkin` 带 `code`）同逻辑，保留单入口；`teamMyTasks` 的聚合能力已被 `/schedule/calendar` 月历覆盖；`shareComments` 是帖子详情接口的别名，评论随详情返回。
- `collabMessageUpdate`：H5 同样未启用消息编辑，组内聊天保留长按删除。

## 8. 上线 checklist

- [ ] `src/manifest.json` 填入真实 `mp-weixin.appid`。
- [ ] `src/env.js` 的 `BASE_URL` 改为 `https://gkjsdh.xyz`。
- [ ] 微信小程序后台配置 request、uploadFile、downloadFile 合法域名。
- [ ] 后端 `.env` 配置 `WECHAT_APPID`、`WECHAT_SECRET`，并确认 HTTPS 证书有效。
- [ ] 完成小程序主体注册、备案、服务类目、隐私保护指引和用户授权说明。
- [ ] UGC 场景接入微信内容安全检测（文本/图片）并保留举报入口。
- [ ] 用微信开发者工具重新检查主包/整包体积、弱网、超时、登录失效和实名门禁。
- [ ] 真机验证拍照/选图、文件预览、下载、下拉刷新、分页和 60 秒 AI 超时提示。
- [ ] 发布前再次执行 `npm run build:mp-weixin`，导入 `dist/build/mp-weixin` 上传体验版。

