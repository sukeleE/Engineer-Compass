# 使用说明书中心

## 目标

为 Engineer-Compass 提供一套与真实功能同步的操作说明，同时覆盖网页端和微信小程序。说明书可免登录访问，支持按角色、使用端、业务模块和关键词查找。

## 入口

- 网页端：`/manual`，或站点右上角“说明”、页脚“使用说明书”、“我的 → 快捷入口 → 使用说明书”。
- 网页打印：`/manual-print` 打印全书，`/manual-print?article=<id>` 打印单篇。
- 微信小程序：`我的 → 使用说明书`、竞赛首页搜索框右侧“说明书”，以及分享卡片进入 `packageHelp` 分包。

## 网页端能力

- 30 篇完整功能说明，覆盖登录与账号、竞赛、AI、计划、小组、负责人管理、资源、报销、采购、预约、学习工具、管理员后台和故障排查。
- 全文搜索支持标题、摘要、标签、正文和 FAQ；连续中文关键词按两字词块匹配，例如“预约冲突”。
- 按角色和使用端组合筛选，按 9 个业务分类浏览；负责人和管理员拥有独立专章。
- 单篇目录、当前章节高亮、阅读进度自动保存、最近阅读和收藏。
- 打印单篇、打印全书、导出单篇或全书 Markdown。
- 登录后提交说明纠错与建议，反馈会附带当前文章标题和页面地址。
- 桌面三栏布局；移动端目录抽屉、搜索工具栏和单栏正文，无页面级横向溢出。

## 微信小程序能力

- `packageHelp/pages/home/main`：角色/端筛选、分类浏览、全文搜索、快捷路径、最近阅读、收藏和版本说明。
- `packageHelp/pages/article/main`：章节快捷跳转、步骤/要点/提示框/表格/FAQ 渲染、阅读进度、收藏、复制全文、相关文章、上下篇和分享。
- 收藏、最近阅读、阅读进度使用 `uni.setStorageSync` 保存在本机。
- 反馈复用 `/api/feedback`，要求登录；未登录时引导到“我的”完成登录。

## 单一内容源

- 内容与纯函数检索逻辑位于 `shared/manual-content.js`、`shared/manual-utils.js`。
- 两端通过 Vite 别名 `@manual-shared` 引用同一份数据，避免网页和小程序说明内容漂移。
- 修改内容后同时运行两端构建，检查字段、关联文章和图片引用。

## 验证

```powershell
cd frontend
npm run build

cd ..\miniprogram
npm run build:mp-weixin

cd ..
$env:PLAYWRIGHT_BROWSERS_PATH='D:\desktop\03_代码项目\竞赛指导\.tmp\pw-browsers'
npm run probe:manual-ui
npm run probe:manual-mini-h5
```

浏览器探针要求网页端运行在 `http://127.0.0.1:5188`，小程序 H5 预览运行在 `http://127.0.0.1:5189`，可分别用 `MANUAL_BASE`、`MANUAL_MINI_BASE` 覆盖。探针覆盖桌面/移动首页、搜索、筛选、文章、收藏、阅读进度、Markdown 下载、分类页、单篇与整本打印、横向溢出和页面脚本错误。
