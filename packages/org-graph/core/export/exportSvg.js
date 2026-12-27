/**
 * 导出 SVG —— 两条路：
 *   有 layout / tokens / measurer  走 buildExportSvg 重画**真矢量**（logic-export 的 graph-svg）
 *   没有布局（本组件的画布）       画布快照以 <image> 嵌入 SVG
 * 也可以传 opts.buildSvg(canvas) 自行生成。
 */
import { downloadText } from './lib/download.js';
import { buildExportSvg } from './lib/graph-svg.js';
import { canvasToBlob } from './adapters';

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function exportSvg(options) {
  const opts = options || {};
  const filename = opts.filename || '能力图谱.svg';
  if (opts.layout && opts.tokens && opts.measurer) {
    const text = buildExportSvg({
      layout: opts.layout,
      edges: opts.edges || [],
      tokens: opts.tokens,
      measurer: opts.measurer,
      viewBox: opts.viewBox,
      width: opts.width,
      height: opts.height,
      emphasisIds: opts.emphasisIds,
      hideNonEmphasis: opts.hideNonEmphasis
    });
    downloadText(text, filename, 'image/svg+xml');
    return { ok: true, filename: filename };
  }
  if (typeof opts.buildSvg === 'function') {
    const text = await opts.buildSvg(opts.canvas);
    downloadText(text, filename, 'image/svg+xml');
    return { ok: true, filename: filename };
  }
  const canvas = opts.canvas;
  if (!canvas) throw new Error('缺少画布');
  const png = await canvasToBlob(canvas, 'image/png');
  if (!png) throw new Error('画布快照失败');
  const href = await blobToDataUrl(png);
  const w = canvas.width;
  const h = canvas.height;
  const svg =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
    'width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
    '<image x="0" y="0" width="' + w + '" height="' + h + '" xlink:href="' + href + '"/></svg>';
  downloadText(svg, filename, 'image/svg+xml');
  return { ok: true, filename: filename };
}
