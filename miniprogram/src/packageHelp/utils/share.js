const APP_NAME = '工科竞赛助手';
const APP_SHARE_TITLE = '工科竞赛助手｜竞赛日历 · 备赛规划 · 小组协作';

export function enableShareMenu(withTimeline = true) {
  // #ifdef MP-WEIXIN
  uni.showShareMenu({
    withShareTicket: true,
    ...(withTimeline ? { menus: ['shareAppMessage', 'shareTimeline'] } : {}),
  });
  // #endif
}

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
