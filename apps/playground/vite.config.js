import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

const r = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: './',
  optimizeDeps: {
    include: ['jszip', 'pako']
  },
  plugins: [vue()],
  resolve: {
    // 一个文件夹一种图谱：@graph/radial-graph = Vue 组件，@graph/radial-graph/core = 纯 JS 引擎。
    // 用数组形式保证 core 子路径先于包根匹配，避免被根别名吞掉。
    alias: [
      { find: '@graph/shared', replacement: r('../../packages/shared/src') },
      { find: '@graph/radial-graph/core', replacement: r('../../packages/radial-graph/core') },
      { find: '@graph/radial-graph', replacement: r('../../packages/radial-graph/view') },
      { find: '@graph/map-3d/core', replacement: r('../../packages/map-3d/core') },
      { find: '@graph/map-3d', replacement: r('../../packages/map-3d/view') },
      { find: '@graph/org-graph/core', replacement: r('../../packages/org-graph/core') },
      { find: '@graph/org-graph', replacement: r('../../packages/org-graph/view') }
    ]
  },
  server: {
    port: 5174,
    open: false
  }
});
