/**
 * 导出面板的勾选集 → `ExportSelection`（`node:<id>` / `col:<key>`）。
 * 入参：`{ columns, nodes, checked, fields, checkedFields }`；一列都没进返回 `null`。
 *
 * 包装自 @edustd/logic-export 的 buildExportSelection（lib/selection.js）。
 */
import { buildExportSelection as implement } from './lib/selection.js';

export function buildExportSelection(options) {
  return implement(options);
}
