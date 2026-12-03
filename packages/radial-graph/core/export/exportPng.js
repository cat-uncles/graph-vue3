/**
 * 导出 PNG —— logic-export 的 downloadPngPages 单独包成一个函数（单张直接下载）。
 */
import { downloadPngPages } from './lib/graph-png.js';
import { canvasPages } from './adapters';

export async function exportPng(options) {
  const opts = options || {};
  const filename = opts.filename || '能力图谱.png';
  const pages = opts.pages || (await canvasPages(opts.canvas, 'image/png'));
  return downloadPngPages(pages, filename);
}
