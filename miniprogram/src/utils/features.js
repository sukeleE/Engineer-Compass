// 功能开关：接口与页面源码保留，关闭时不得在 UI 中暴露入口或发起调用。
export const AI_UI_ENABLED = false;
export const AI_DISABLED_MESSAGE = 'AI 功能暂时关闭，请使用手动方式完成。';

export function aiUnavailableError() {
  const err = new Error(AI_DISABLED_MESSAGE);
  err.code = 'AI_DISABLED';
  err.status = 503;
  return err;
}
