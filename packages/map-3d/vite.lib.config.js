import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

const r = (p) => fileURLToPath(new URL(p, import.meta.url));

/**
 * 3D 地图包独立打包配置（Vue 3）。
 *
 * 产物（dist/）：
 *   index.js    Vue 组件入口（含核心引擎，可直接给 Vue 3 宿主用）
 *   core.js     纯 JS 引擎入口（不带 Vue，可供非 Vue 页面 / 子路径单独引用）
 *   style.css   组件样式（单文件，需宿主显式 import）
 */
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: '@graph/map-3d/core', replacement: r('./core') },
      { find: '@graph/map-3d', replacement: r('./view') }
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
      external: ['vue'],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (info) => (info.name && info.name.endsWith('.css') ? 'style.css' : 'assets/[name][extname]')
      }
    }
  }
});
