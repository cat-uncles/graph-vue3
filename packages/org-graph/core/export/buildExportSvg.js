/**
 * 整图 → SVG 字符串（**真矢量**）。入参：`{ layout, edges, tokens, measurer, viewBox?, width?, height?, emphasisIds?, hideNonEmphasis? }`。
 * 需要 logic-diagram 式布局（Layout / EngineTokens / Measurer）；只有画布数据时用 `exportSvg`（快照）。
 *
 * 包装自 @edustd/logic-export 的 buildExportSvg（lib/graph-svg.js）。
 */
import { buildExportSvg as implement } from './lib/graph-svg.js';

export function buildExportSvg(input) {
  return implement(input);
}
