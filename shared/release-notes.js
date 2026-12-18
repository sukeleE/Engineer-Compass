// 产品版本更新说明：网页端、Android App、微信小程序与使用说明书共用同一份数据。
// 发布新版本时，在数组顶部追加一条记录，并填写各端真正可感知的更新内容。
export const RELEASE_PLATFORMS = ['web', 'android', 'ios', 'miniprogram'];

export const releaseNotes = [
  {
    version: '1.7.7',
    versionCode: 177,
    releasedAt: '2026-12-18',
    title: '资源预约升级：实时占用、使用时间轴与统一借用记录',
    summary: '资源使用状态更新更及时，预约和临时借用都能集中查看和检索。',
    items: [
      { text: '资源预约实时显示占用与当前可用数量，并自动刷新', platforms: ['web', 'android', 'miniprogram'] },
      { text: '新增资源使用时间轴，只展示实际使用节点', platforms: ['web', 'android', 'miniprogram'] },
      { text: '预约与临时借用统一进入借用记录，支持搜索、筛选和导出', platforms: ['web', 'android', 'miniprogram'] },
      { text: '项目预约记录和“我的预约”支持搜索与加载更多', platforms: ['web', 'android', 'miniprogram'] },
      { text: '扫码临时使用读取实时库存，保障现场使用准确', platforms: ['web', 'android', 'miniprogram'] },
      { text: '修复微信小程序部分页面样式异常，提升页面稳定性', platforms: ['miniprogram'] },
    ],
  },
  {
    version: '1.7.6',
    versionCode: 176,
    releasedAt: '2026-12-17',
    title: '修复应用内更新安装',
    summary: '提升 Android 应用内下载与安装更新的成功率。',
    items: [
      '修复部分安卓手机应用内更新无法安装的问题',
      '更新前检查并引导开启“安装未知应用”权限，返回后自动继续',
      '使用原生下载器保存完整安装包，并显示实时下载进度',
      '优化安装失败时的提示与浏览器下载兜底',
      '提升应用内更新的稳定性与兼容性',
    ],
  },
  {
    version: '1.7.5',
    versionCode: 175,
    releasedAt: '2026-12-15',
    title: '团队、考勤与设备预约管理完善',
    summary: '协作模块进一步拆分个人入口与管理入口，日常操作更清晰。',
    items: [
      '拆分考勤与周期打卡的个人入口、负责人管理入口',
      '成员与角色拆分成员目录、角色权限和团队管理台',
      '设备预约拆分个人预约、设备台账与预约审批',
      '新增我的打卡记录，并收紧个人预约数据范围',
      '优化协作页管理入口、任务与备赛计划跳转及返回逻辑',
    ],
  },
  {
    version: '1.6.1',
    versionCode: 161,
    releasedAt: '2026-12-05',
    title: '应用内更新与移动端体验优化',
    summary: '开始支持 Android 应用内检查更新和下载安装。',
    items: [
      '修复小组详情旧版九宫格界面，统一为团队工作台',
      '新增 App 启动自动检查更新，并支持应用内下载安装',
      '资源预约详情、我的预约和借用记录完成界面统一',
      '协作模块 8 个工具页完成视觉优化',
      '完善账号设置与资源扫一扫流程',
    ],
  },
];

function normalizeItem(item) {
  if (typeof item === 'string') return { text: item, platforms: [...RELEASE_PLATFORMS] };
  const text = String(item?.text || '').trim();
  const platforms = Array.isArray(item?.platforms) && item.platforms.length
    ? item.platforms.map(String)
    : [...RELEASE_PLATFORMS];
  return { text, platforms };
}

export function getLatestRelease() {
  return releaseNotes[0] || null;
}

export function findRelease(versionOrCode) {
  const key = String(versionOrCode ?? '').replace(/^v/i, '').trim();
  if (!key) return null;
  return releaseNotes.find((release) => (
    String(release.version) === key || String(release.versionCode) === key
  )) || null;
}

export function notesForPlatform(release, platform = 'web') {
  if (!release) return [];
  const target = platform === 'mp' ? 'miniprogram' : platform;
  const items = (Array.isArray(release.items) ? release.items : [])
    .map(normalizeItem)
    .filter((item) => item.text);
  const matched = items.filter((item) => item.platforms.includes(target));
  return (matched.length ? matched : items).map((item) => item.text);
}

export function notesForAll(release) {
  if (!release) return [];
  return [...new Set(
    (Array.isArray(release.items) ? release.items : [])
      .map(normalizeItem)
      .map((item) => item.text)
      .filter(Boolean),
  )];
}
