/**
 * 按勾选裁节点，并把父指针接回最近的可见祖先（图片导出前的统一准备）。
 * 入参：`{ columns, nodes, selection? }`，返回 `{ columns, sources, edges }` 或 `null`。
 *
 * 包装自 @edustd/logic-export 的 prepareExportSources（lib/export-data.js）。
 */
import { prepareExportSources as implement } from './lib/export-data.js';

export function prepareExportSources(options) {
  return implement(options);
}
