/**
 * PNG 分页落盘 —— 单张直接下载 `.png`，多张按 `-01/-02` 编号打 zip。
 * `pages` 是 Blob 列表（`exportPng` 内部用的也是它）。
 *
 * 包装自 @edustd/logic-export 的 downloadPngPages（lib/graph-png.js）。
 */
import { downloadPngPages as implement } from './lib/graph-png.js';

export async function downloadPngPages(pages, filename) {
  return implement(pages, filename);
}
