<script>
import { loadSubscribeConfig } from './utils/subscribe.js';
import { checkForAndroidUpdate, resumePendingAndroidUpdate } from './utils/appUpdate.js';
import { maybeShowReleaseNotes } from './utils/releaseNotes.js';
import { startAppNotificationWatcher, stopAppNotificationWatcher } from './utils/appNotifications.js';
import { maybeShowAppPromotionNotice } from './utils/appPromotion.js';

export default {
  onLaunch() {
    // 登录态在 utils/auth.js 模块加载时已从 storage 恢复
    console.log('[Engineer-Compass] miniprogram launched');
    // #ifdef APP-PLUS
    if (!uni.getStorageSync('ec_app_privacy_accepted_v1')) {
      setTimeout(() => {
        uni.reLaunch({ url: '/pages/privacy-consent/main' });
      }, 0);
    }
    // #endif
    // #ifdef MP-WEIXIN
    if (typeof wx.setEnableDebug === 'function') {
      wx.setEnableDebug({ enableDebug: false, fail() {} });
    }
    // #endif
    // 预取订阅消息模板 ID：requestSubscribeMessage 必须在点击手势里同步调用，不能现场等网络
    loadSubscribeConfig();
    // #ifdef APP-PLUS
    if (uni.getStorageSync('ec_app_privacy_accepted_v1')) {
      setTimeout(() => {
        checkForAndroidUpdate()
          .then((result) => {
            if (!result?.available) return maybeShowReleaseNotes();
            return null;
          })
          .catch(() => {});
      }, 2500);
    }
    // #endif
    // #ifdef MP-WEIXIN
    setTimeout(() => {
      maybeShowReleaseNotes().catch(() => {});
    }, 1200);
    // #endif
  },
  onShow() {
    // #ifdef APP-PLUS
    if (!uni.getStorageSync('ec_app_privacy_accepted_v1')) return;
    // #endif
    startAppNotificationWatcher();
    // #ifdef APP-PLUS
    resumePendingAndroidUpdate();
    // #endif
    setTimeout(() => {
      maybeShowAppPromotionNotice();
    }, 700);
  },
  onHide() {
    stopAppNotificationWatcher();
  },
};
</script>

<style lang="scss">
@import './styles/mobile-v2.scss';
@import './styles/motion.scss';
@import './styles/team-ui.scss';

/* 全局公共样式（小程序 wxss 不支持 * 选择器，全部用类名） */
page {
  background: #f4f6f9;
  color: #172033;
  font-size: 28rpx;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}

/* #ifdef H5 */
/* body 已负责纵向滚动，关闭内层滚动避免页面切换时出现双滚动条 */
uni-page-body {
  overflow: visible !important;
}
/* #endif */

.page-wrap { padding: 20rpx 20rpx calc(168rpx + env(safe-area-inset-bottom)); }

.card {
  background: #ffffff;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 18rpx;
  border: 1rpx solid #e2e7ee;
  box-shadow: none;
}

.section-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #1e293b;
  margin: 24rpx 8rpx 16rpx;
  display: flex;
  align-items: center;
}
.section-title::before {
  content: '';
  width: 8rpx;
  height: 30rpx;
  border-radius: 4rpx;
  background: #2e63c8;
  margin-right: 12rpx;
}

.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 88rpx;
  border-radius: 44rpx;
  font-size: 30rpx;
  font-weight: 600;
  border: none;
}
.btn::after { border: none; }
.btn:active { opacity: 0.9; }
.btn-primary { background: #2e63c8; color: #fff; }
.btn-primary[disabled] { background: #93ade0; color: #fff; }
.btn-ghost { background: #edf2ff; color: #2e63c8; }
.btn-outline { background: #fff; color: #2e63c8; border: 1rpx solid #9bb3e4; }
.btn-danger { background: #fee2e2; color: #ef4444; }
.btn-block { width: 100%; }

.tag {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 14rpx;
  border-radius: 8rpx;
  font-size: 22rpx;
  line-height: 1.5;
  margin-right: 10rpx;
}
.tag-blue { background: #eff6ff; color: #2563eb; }
.tag-gray { background: #f1f5f9; color: #64748b; }
.tag-amber { background: #fef3c7; color: #b45309; }
.tag-purple { background: #ede9fe; color: #6d28d9; }
.tag-green { background: #f0fdf4; color: #166534; }
.tag-red { background: #fee2e2; color: #b91c1c; }

.text-muted { color: #64748b; font-size: 24rpx; }
.text-small { font-size: 24rpx; }
.text-bold { font-weight: 700; }
.ellipsis { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ellipsis-2 {
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.app-chevron {
  display: inline-block;
  width: 12rpx;
  height: 12rpx;
  flex: 0 0 12rpx;
  box-sizing: border-box;
  border-right: 2.5rpx solid currentColor;
  border-bottom: 2.5rpx solid currentColor;
  color: inherit;
  vertical-align: middle;
  transition: transform 180ms cubic-bezier(0.2, 0, 0, 1);
}

.app-chevron.sm {
  width: 10rpx;
  height: 10rpx;
  flex-basis: 10rpx;
  border-width: 2rpx;
}

.app-chevron.lg {
  width: 16rpx;
  height: 16rpx;
  flex-basis: 16rpx;
  border-width: 3rpx;
}

.app-chevron.right { transform: rotate(-45deg); }
.app-chevron.down { transform: rotate(45deg); }
.app-chevron.left { transform: rotate(135deg); }
.app-chevron.up { transform: rotate(-135deg); }

.empty {
  padding: 100rpx 40rpx;
  text-align: center;
  color: #94a3b8;
}
.empty .empty-icon { font-size: 80rpx; margin-bottom: 20rpx; }
.empty .empty-text { font-size: 28rpx; margin-bottom: 32rpx; }

.safe-bottom { height: calc(40rpx + env(safe-area-inset-bottom)); }

/* 悬浮操作条 */
.action-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  gap: 20rpx;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background: rgba(255, 255, 255, 0.96);
  border-top: 1rpx solid #e2e8f0;
  z-index: 50;
}
.action-bar .btn { flex: 1; }

input, textarea {
  caret-color: #2e63c8;
}

/* Secondary-page visual system */
.page-wrap {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 20rpx 28rpx calc(100rpx + env(safe-area-inset-bottom));
  background: #f4f6f9;
}

.page-wrap .card {
  box-sizing: border-box;
  padding: 22rpx;
  margin-bottom: 14rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 16rpx;
  background: #ffffff;
  box-shadow: none;
}

.page-wrap .section-title {
  display: flex;
  align-items: center;
  min-height: 50rpx;
  margin: 28rpx 0 14rpx;
  color: #172033;
  font-size: 31rpx;
  font-weight: 800;
  line-height: 1.35;
}

.page-wrap .section-title::before {
  width: 8rpx;
  height: 28rpx;
  margin-right: 12rpx;
  border-radius: 4rpx;
  background: #2e63c8;
}

.page-wrap .btn {
  min-height: 82rpx;
  padding: 0 24rpx;
  border-radius: 12rpx;
  font-size: 26rpx;
  font-weight: 700;
  line-height: 1.35;
}

.page-wrap .btn::after {
  border: 0;
}

.page-wrap .btn-primary {
  background: #2e63c8;
  color: #ffffff;
}

.page-wrap .btn-primary:active {
  background: #244f9e;
}

.page-wrap .btn-primary[disabled] {
  background: #93ade0;
  color: #ffffff;
}

.page-wrap .btn-ghost {
  background: #edf2ff;
  color: #244f9e;
}

.page-wrap .btn-outline {
  border: 1rpx solid #9bb3e4;
  background: #ffffff;
  color: #2e63c8;
}

.page-wrap .btn-danger {
  background: #fdecea;
  color: #a33a35;
}

.page-wrap .btn-sm {
  min-height: 64rpx;
  height: 64rpx;
  padding: 0 22rpx;
  border-radius: 10rpx;
  font-size: 22rpx;
}

.page-wrap .tag {
  display: inline-flex;
  align-items: center;
  min-height: 36rpx;
  padding: 3rpx 10rpx;
  border-radius: 7rpx;
  font-size: 18rpx;
  font-weight: 700;
  line-height: 1.35;
}

.page-wrap .tag-blue {
  background: #eaf0ff;
  color: #244f9e;
}

.page-wrap .tag-gray {
  background: #eef1f5;
  color: #586376;
}

.page-wrap .tag-amber {
  background: #fff1e4;
  color: #9d551c;
}

.page-wrap .tag-green {
  background: #e8f4f0;
  color: #126b58;
}

.page-wrap .tag-red {
  background: #fdecea;
  color: #a33a35;
}

.page-wrap .mini-btn {
  min-height: 56rpx;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 18rpx;
  border: 1rpx solid #d7dfeb;
  border-radius: 9rpx;
  background: #ffffff;
  color: #244f9e;
  font-size: 21rpx;
  font-weight: 650;
}

.page-wrap .mini-btn.danger {
  border-color: #f0cfcc;
  background: #fdecea;
  color: #a33a35;
}

.page-wrap .mini-btn.ai-entry {
  border-color: #cde5dd;
  background: #e8f4f0;
  color: #126b58;
}

.page-wrap .form-label,
.page-wrap .field-label {
  color: #4f5a6c;
  font-size: 22rpx;
  font-weight: 650;
}

.page-wrap .text-muted {
  color: #687386;
}

.page-wrap .empty {
  padding: 64rpx 24rpx;
  color: #8a94a3;
}

.modal-mask {
  background: rgba(23, 32, 51, 0.52);
}

.modal-mask .modal {
  width: calc(100vw - 56rpx);
  max-width: 680rpx;
  max-height: 84vh;
  box-sizing: border-box;
  padding: 26rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 18rpx;
  background: #ffffff;
}

.modal-mask .modal-title {
  margin-bottom: 18rpx;
  color: #172033;
  font-size: 30rpx;
  font-weight: 800;
}

.modal-mask .modal-desc {
  color: #687386;
  font-size: 21rpx;
  line-height: 1.55;
}

.modal-mask .modal-input,
.modal-mask .modal-textarea,
.modal-mask .picker-like {
  box-sizing: border-box;
  border: 1rpx solid #e2e7ee;
  border-radius: 11rpx;
  background: #f6f8fb;
  color: #172033;
  font-size: 24rpx;
}

.modal-mask .modal-input,
.modal-mask .picker-like {
  min-height: 82rpx;
}

.modal-mask .modal-textarea {
  min-height: 140rpx;
  padding: 18rpx;
  line-height: 1.55;
}

.modal-mask .modal-actions {
  gap: 12rpx;
  margin-top: 16rpx;
}

.modal-mask .modal-btn {
  min-height: 74rpx;
  border-radius: 10rpx;
  font-size: 23rpx;
}

/* Scoped page styles add an attribute selector, so these selectors intentionally
   carry one extra class specificity to keep the shared secondary-page system. */
.page-wrap[class] .mini-btn {
  min-height: 56rpx;
  padding: 0 18rpx;
  border: 1rpx solid #d7dfeb;
  border-radius: 9rpx;
  background: #ffffff;
  color: #244f9e;
  font-size: 21rpx;
  font-weight: 650;
}

.page-wrap[class] .mini-btn.danger {
  border-color: #f0cfcc;
  background: #fdecea;
  color: #a33a35;
}

.page-wrap[class] .mini-btn.success {
  border-color: #cde5dd;
  background: #e8f4f0;
  color: #126b58;
}

.page-wrap[class] .mini-btn.ghost {
  border-color: #dfe4eb;
  background: #f4f6f9;
  color: #586376;
}

.page-wrap[class] .btn-sm {
  min-height: 64rpx;
  height: 64rpx;
  padding: 0 22rpx;
  border-radius: 10rpx;
  font-size: 22rpx;
  line-height: 1.35;
}

.page-wrap[class] .btn-success {
  border: 1rpx solid #16836b;
  background: #16836b;
  color: #ffffff;
}

.modal-mask[class] .modal {
  width: calc(100vw - 56rpx);
  max-width: 680rpx;
  max-height: 84vh;
  box-sizing: border-box;
  padding: 26rpx;
  border: 1rpx solid #e2e7ee;
  border-radius: 18rpx;
  background: #ffffff;
}

.modal-mask[class] .modal-input,
.modal-mask[class] .modal-textarea,
.modal-mask[class] .picker-like {
  box-sizing: border-box;
  border: 1rpx solid #e2e7ee;
  border-radius: 11rpx;
  background: #f6f8fb;
  color: #172033;
  font-size: 24rpx;
}

.modal-mask[class] .modal-title {
  color: #172033;
  font-size: 30rpx;
  font-weight: 800;
}
</style>
