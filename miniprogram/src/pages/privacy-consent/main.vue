<template>
  <view class="privacy-page">
    <view class="privacy-brand">
      <view class="privacy-mark" aria-hidden="true"><view class="privacy-mark-dot"></view></view>
      <view>
        <view class="v2-eyebrow">ENGINEER COMPASS</view>
        <view class="privacy-brand-name">工科竞赛助手</view>
      </view>
    </view>

    <view class="privacy-hero">
      <view class="v2-eyebrow">PRIVACY & TERMS</view>
      <view class="privacy-title">隐私与使用说明</view>
      <view class="privacy-intro">
        在你开始使用前，请了解我们收集哪些信息、如何使用这些信息，以及你可以如何管理自己的数据。
      </view>
    </view>

    <scroll-view scroll-y class="privacy-scroll">
      <view class="privacy-section">
        <view class="privacy-section-title">1. 我们会使用哪些信息</view>
        <view class="privacy-copy">
          登录邮箱、昵称和账号标识用于创建账号和同步数据；专业、年级、兴趣方向和每周可投入时间用于生成竞赛推荐与计划。使用资源预约、报销、采购和团队协作时，还可能使用你主动填写的手机号、真实姓名、学号、项目资料、图片、文件和票据信息。
        </view>
      </view>
      <view class="privacy-section">
        <view class="privacy-section-title">2. 信息如何保存</view>
        <view class="privacy-copy">
          推荐设置保存在本机。登录后，备赛计划和任务进度会保存到 Engineer-Compass 服务器，并与网页端账号同步。
        </view>
      </view>
      <view class="privacy-section">
        <view class="privacy-section-title">3. 设备权限</view>
        <!-- #ifdef APP-PLUS -->
        <view class="privacy-copy">
          网络权限用于访问竞赛、账号和协作数据。只有在你主动扫码、选择头像、发布图片、识别物料或上传归还照片时，才会请求相机、相册或文件访问权限。Android 13 及以上会在你开启新消息提醒时请求通知权限。拒绝相关权限后仍可浏览竞赛和使用不依赖该权限的功能。
        </view>
        <!-- #endif -->
        <!-- #ifdef MP-WEIXIN -->
        <view class="privacy-copy">
          网络能力用于访问竞赛、账号和协作数据。只有在你主动扫码、选择头像、发布图片、识别物料或上传归还照片时，才会请求相机、相册或文件访问。预订、打卡和团队提醒可在你主动点击并同意后，通过微信订阅消息发送。
        </view>
        <!-- #endif -->
        <!-- #ifdef H5 -->
        <view class="privacy-copy">
          网页仅在访问必要业务接口时使用网络能力。只有在你主动选择图片、文件或使用浏览器扫码时，浏览器才会请求相机、相册或文件访问权限。拒绝后仍可浏览竞赛和使用不依赖该权限的功能。
        </view>
        <!-- #endif -->
      </view>
      <view class="privacy-section">
        <view class="privacy-section-title">4. 网络与安全</view>
        <view class="privacy-copy">
          业务请求通过 HTTPS 发送。登录凭证只保存在应用本地存储中，不写入日志，也不会把后端密钥打包进客户端代码。
        </view>
      </view>
      <view class="privacy-section">
        <view class="privacy-section-title">5. 你的权利</view>
        <view class="privacy-copy">
          你可以修改资料和推荐设置、退出登录，或通过 App 内“意见反馈”申请更正、删除账号数据或注销账号。退出登录后会清除本机账号凭证，不再读取上一账号的私有计划。
        </view>
      </view>
      <view class="privacy-section">
        <view class="privacy-section-title">6. 用户内容与团队沟通</view>
        <view class="privacy-copy">
          资源分享、评论、私信和团队聊天由用户主动产生。请勿发布违法、侵权或泄露他人隐私的内容。对违规内容可以通过 App 内反馈渠道举报，运营者会按规则处理并保留必要记录。
        </view>
      </view>
      <view class="privacy-section">
        <view class="privacy-section-title">7. 联系我们</view>
        <view class="privacy-copy">
          如对隐私、账号或数据处理有疑问，请通过应用内“我的 → 意见反馈”联系我们。App 备案号：赣ICP备2026021386号-3A；网站备案号：赣ICP备2026021386号-1。
        </view>
      </view>
    </scroll-view>

    <view class="privacy-actions">
      <label class="privacy-check" @click="agreed = !agreed">
        <text class="privacy-checkbox" :class="{ checked: agreed }">{{ agreed ? '✓' : '' }}</text>
        <text>我已阅读并了解上述隐私与使用说明</text>
      </label>
      <button
        class="v2-button v2-button-primary v2-button-block"
        :disabled="!agreed"
        @click="accept"
      >
        同意并开始使用
      </button>
      <button class="privacy-exit" @click="exitApp">暂不使用</button>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue';

const PRIVACY_KEY = 'ec_app_privacy_accepted_v1';
const agreed = ref(false);

function accept() {
  if (!agreed.value) return;
  uni.setStorageSync(PRIVACY_KEY, {
    accepted: true,
    at: Date.now(),
    version: 1,
  });
  uni.switchTab({ url: '/pages/home/main' });
}

function exitApp() {
  // #ifdef APP-PLUS
  plus.runtime.quit();
  // #endif
  // #ifndef APP-PLUS
  uni.showToast({ title: '请同意后继续使用', icon: 'none' });
  // #endif
}
</script>

<style lang="scss" scoped>
.privacy-page {
  min-height: 100vh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 24rpx 30rpx calc(28rpx + env(safe-area-inset-bottom));
  background: #f3f5f8;
  color: #172033;
}

.privacy-brand {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.privacy-mark {
  position: relative;
  width: 66rpx;
  height: 66rpx;
  border-radius: 50%;
  background: #172033;
}

.privacy-mark::before,
.privacy-mark::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  background: #ffffff;
  transform: translate(-50%, -50%);
}

.privacy-mark::before {
  width: 26rpx;
  height: 2rpx;
}

.privacy-mark::after {
  width: 2rpx;
  height: 26rpx;
}

.privacy-mark-dot {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 12rpx;
  height: 12rpx;
  border: 2rpx solid #ffffff;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}

.privacy-brand-name {
  margin-top: 4rpx;
  font-size: 28rpx;
  font-weight: 800;
}

.privacy-hero {
  padding: 38rpx 0 24rpx;
}

.privacy-title {
  margin-top: 8rpx;
  font-size: 46rpx;
  font-weight: 800;
  line-height: 1.3;
}

.privacy-intro {
  margin-top: 14rpx;
  color: #5c6677;
  font-size: 24rpx;
  line-height: 1.75;
}

.privacy-scroll {
  flex: 1;
  min-height: 0;
  padding: 0 22rpx;
  border-radius: 16rpx;
  background: #ffffff;
  border: 1rpx solid #e1e5ec;
}

.privacy-section {
  padding: 24rpx 0;
  border-top: 1rpx solid #eef0f4;
}

.privacy-section:first-child {
  border-top: 0;
}

.privacy-section-title {
  font-size: 26rpx;
  font-weight: 800;
}

.privacy-copy {
  margin-top: 9rpx;
  color: #5c6677;
  font-size: 23rpx;
  line-height: 1.75;
}

.privacy-actions {
  padding-top: 22rpx;
}

.privacy-check {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  margin-bottom: 18rpx;
  color: #4e5868;
  font-size: 23rpx;
  line-height: 1.55;
}

.privacy-checkbox {
  width: 36rpx;
  height: 36rpx;
  flex: 0 0 36rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 1rpx;
  border: 2rpx solid #b9c1cc;
  border-radius: 8rpx;
  color: transparent;
  font-size: 20rpx;
}

.privacy-checkbox.checked {
  border-color: #285fc7;
  background: #285fc7;
  color: #ffffff;
}

.privacy-exit {
  width: 100%;
  min-height: 72rpx;
  margin-top: 8rpx;
  background: transparent;
  color: #7b8492;
  font-size: 23rpx;
}
</style>
