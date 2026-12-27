import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';
import fs from 'node:fs';

const r = (p) => fileURLToPath(new URL(p, import.meta.url));

/**
 * 库模式下 Vite 会把所有图片一律内联为 base64（10MB+ 素材会撑爆 index.js）。
 * 这里把主题 PNG 素材作为独立文件输出到 dist/assets/org-graph/，
 * 模块默认导出相对当前 chunk 的 URL（new URL(..., import.meta.url)）。
 */
const pngAsFiles = () => {
  const emitted = new Set();
  return {
    name: 'org-graph-png-as-files',
    enforce: 'pre',
    load(id) {
      const clean = id.split('?')[0];
      if (!/\.png$/i.test(clean) || !clean.replace(/\\/g, '/').includes('/assets/theme/')) return null;
      const rel = clean.replace(/\\/g, '/').split('/assets/theme/')[1];
      const fileName = 'assets/org-graph/' + rel.split('/').join('-');
      if (!emitted.has(clean)) {
        emitted.add(clean);
        this.emitFile({ type: 'asset', fileName, source: fs.readFileSync(clean) });
      }
      return `export default new URL(${JSON.stringify('./' + fileName)}, import.meta.url).href`;
    }
  };
};

/**
 * 组织架构图谱包独立打包配置（Vue 3）。
 *
 * 产物（dist/）：
 *   index.js    Vue 组件入口（OrgGraph 页面 + TaskGraph 图谱组件）
 *   core.js     纯 JS 入口（常量 / 格式化工具 / 演示数据，无 Vue 依赖）
 *   style.css   组件样式（单文件，需宿主显式 import）
 *   assets/org-graph/  层级图标 / 3D 主题素材（PNG）
 */
export default defineConfig({
  base: './',
  plugins: [pngAsFiles(), vue()],
  resolve: {
    alias: [
      { find: '@graph/shared', replacement: r('../shared/src') },
      { find: '@graph/org-graph/core', replacement: r('./core') },
      { find: '@graph/org-graph', replacement: r('./view') }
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
