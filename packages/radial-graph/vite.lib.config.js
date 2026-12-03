import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

const r = (p) => fileURLToPath(new URL(p, import.meta.url));

/**
 * 图谱包独立打包配置（Vue 3）。
 *
 * 产物（dist/）：
 *   index.js    Vue 组件入口（含核心引擎，可直接给 Vue 3 宿主用）
 *   core.js     纯 JS 引擎入口（不带 Vue，可供非 Vue 页面 / 子路径单独引用）
 *   style.css   组件样式（单文件，需宿主显式 import）
 *
 * 外部化：vue（peer）、jszip / pako（依赖，按需懒加载）；@graph/shared 体量很小，打进包里，
 * 保证这个包本身可独立安装使用，不要求再发布一个 shared。
 */
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: '@graph/shared', replacement: r('../shared/src') },
      { find: '@graph/radial-graph/core', replacement: r('./core') },
      { find: '@graph/radial-graph', replacement: r('./view') }
    ]
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: {
        index: r('./view/index.js'),
        core: r('./core/index.js')
      },
      formats: ['es']
    },
    rollupOptions: {
      external: ['vue', 'jszip', 'pako'],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (info) => (info.name && info.name.endsWith('.css') ? 'style.css' : 'assets/[name][extname]')
      }
    }
  }
});
