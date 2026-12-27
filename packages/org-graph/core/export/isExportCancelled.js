/**
 * 本次导出是否已被取消（`beginExportProgress` 会复位）。
 *
 * 包装自 @edustd/logic-export 的 isExportCancelled（lib/progress.js）。
 */
import { isExportCancelled as implement } from './lib/progress.js';

export function isExportCancelled() {
  return implement();
}
