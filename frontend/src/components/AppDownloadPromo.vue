<template>
  <section class="app-download-promo" :class="{ compact }">
    <div class="app-download-main">
      <img class="app-download-icon" src="/icon-192.png" alt="工科竞赛助手 App" />
      <div class="app-download-copy">
        <div class="app-download-kicker">
          <span>Android App</span>
          <b>推荐</b>
        </div>
        <h2>扫码预约，用 App 随时跟进</h2>
        <p>与网页账号互通，预约审批、资源状态和新消息提醒集中处理。</p>
      </div>
    </div>
    <div class="app-download-action">
      <a class="app-download-button" :href="downloadUrl" download="EngineerCompass-Android-latest.apk">
        <span>下载 <span class="app-download-button-os">Android </span>App</span>
        <span aria-hidden="true">↓</span>
      </a>
      <small>Android 安装包约 19 MB，可直接覆盖升级</small>
    </div>
    <button
      v-if="dismissible"
      type="button"
      class="app-download-close"
      aria-label="关闭 App 推荐"
      @click="$emit('close')"
    >×</button>
  </section>
</template>

<script setup>
defineProps({
  compact: {
    type: Boolean,
    default: false,
  },
  dismissible: {
    type: Boolean,
    default: false,
  },
});

defineEmits(['close']);

const downloadUrl = '/api/app/download/latest.apk';
</script>

<style scoped>
.app-download-promo {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 22px max(22px, calc((100vw - 1180px) / 2));
  background: #16352f;
  color: #fff;
}
.app-download-promo.compact {
  padding-top: 14px;
  padding-bottom: 14px;
}
.app-download-main {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 14px;
}
.app-download-icon {
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  border-radius: 11px;
  background: #fff;
}
.app-download-copy {
  min-width: 0;
}
.app-download-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #8fd5c6;
  font-size: 11px;
  font-weight: 750;
  letter-spacing: .04em;
  text-transform: uppercase;
}
.app-download-kicker b {
  padding: 2px 7px;
  border-radius: 999px;
  background: #f4b860;
  color: #3d2a0e;
  font-size: 10px;
}
.app-download-copy h2 {
  margin: 4px 0 3px;
  color: #fff;
  font-size: 18px;
  line-height: 1.35;
}
.app-download-copy p {
  margin: 0;
  color: rgba(255, 255, 255, .68);
  font-size: 12.5px;
  line-height: 1.55;
}
.app-download-action {
  flex: 0 0 250px;
  display: grid;
  gap: 6px;
}
.app-download-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 38px;
  padding: 0 16px;
  border-radius: 8px;
  background: #f4b860;
  color: #33220a;
  font-size: 13.5px;
  font-weight: 800;
  text-decoration: none;
}
.app-download-button:hover {
  background: #ffc978;
}
.app-download-action small {
  color: rgba(255, 255, 255, .48);
  font-size: 10.5px;
  line-height: 1.45;
  text-align: center;
}
.app-download-close {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(255, 255, 255, .58);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.app-download-close:hover {
  background: rgba(255, 255, 255, .1);
  color: #fff;
}
@media (max-width: 700px) {
  .app-download-promo,
  .app-download-promo.compact {
    align-items: stretch;
    flex-direction: column;
    gap: 13px;
    padding: 16px;
  }
  .app-download-icon {
    width: 42px;
    height: 42px;
    flex-basis: 42px;
  }
  .app-download-copy h2 {
    font-size: 16px;
  }
  .app-download-copy p {
    font-size: 12px;
  }
  .app-download-action {
    flex-basis: auto;
  }
  .app-download-button {
    min-height: 42px;
  }
  .app-download-close {
    top: 5px;
    right: 5px;
  }
}
</style>
