// 微信小程序分享统一口径：好友分享（onShareAppMessage）+ 朋友圈（onShareTimeline）
// 页面需在点击手势之外的生命周期里调用 enableShareMenu() 才显示右上角分享菜单。
export const APP_NAME = '工科竞赛助手';
export const APP_SHARE_TITLE = '工科竞赛助手｜竞赛日历 · 备赛规划 · 小组协作';

export function enableShareMenu(withTimeline = true) {
  // #ifdef MP-WEIXIN
  uni.showShareMenu({
    withShareTicket: true,
    ...(withTimeline ? { menus: ['shareAppMessage', 'shareTimeline'] } : {}),
  });
  // #endif
}

export function hideTimelineShare() {
  // #ifdef MP-WEIXIN
  uni.hideShareMenu({ menus: ['shareTimeline'] });
  // #endif
}

// 整站分享（首页/个人中心等无具体内容对象的页面）
export function shareApp(overrides = {}) {
  return {
    title: APP_SHARE_TITLE,
    path: '/pages/timeline/main',
    ...overrides,
  };
}

export function shareTimeline(overrides = {}) {
  return {
    title: APP_SHARE_TITLE,
    query: '',
    ...overrides,
  };
}

// 内容页分享：标题自动带应用名，path/query 指向具体内容
export function shareContent({ title, path, imageUrl } = {}) {
  return {
    title: title ? `${title}｜${APP_NAME}` : APP_SHARE_TITLE,
    path: path || '/pages/timeline/main',
    ...(imageUrl ? { imageUrl } : {}),
  };
}

export function shareTimelineContent({ title, query, imageUrl } = {}) {
  return {
    title: title ? `${title}｜${APP_NAME}` : APP_SHARE_TITLE,
    query: query || '',
    ...(imageUrl ? { imageUrl } : {}),
  };
}
