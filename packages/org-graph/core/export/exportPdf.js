/**
 * 导出 PDF —— logic-export 的 buildGraphPdf 单独包成一个函数。
 * 画布出 JPEG 分页（整张画布一页），再拼最小 PDF。
 */
import { buildGraphPdf } from './lib/graph-pdf.js';
import { downloadBlob } from './lib/download.js';
import { canvasPages } from './adapters';

export async function exportPdf(options) {
  const opts = options || {};
  const filename = opts.filename || '能力图谱.pdf';
  const pages = opts.pages || (await canvasPages(opts.canvas, 'image/jpeg'));
  const blob = await buildGraphPdf(pages);
  downloadBlob(blob, filename);
  return { ok: true, filename: filename, pages: pages.length };
}
