import { defineConfig } from 'vite';
import uni from '@dcloudio/vite-plugin-uni';
import { fileURLToPath, URL } from 'node:url';

function stripUnsafeIconfontBundle() {
  return {
    name: 'strip-unsafe-iconfont-bundle',
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/iconfont(?:\.min)?\.js$/i.test(fileName)) delete bundle[fileName];
      }
    },
  };
}

// uni-app 工程：编译目标微信小程序（npm run dev:mp-weixin），产物在 dist/dev/mp-weixin
// 用微信开发者工具导入 dist/dev/mp-weixin（开发）或 dist/build/mp-weixin（发布）
export default defineConfig({
  plugins: [uni(), stripUnsafeIconfontBundle()],
  resolve: {
    alias: {
      '@manual-shared': fileURLToPath(new URL('../shared', import.meta.url)),
    },
  },
});
