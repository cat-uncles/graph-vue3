/**
 * 请求取消 —— 长循环每轮用 `isExportCancelled()` 查一次。
 *
 * 包装自 @edustd/logic-export 的 requestExportCancel（lib/progress.js）。
 */
import { requestExportCancel as implement } from './lib/progress.js';

export function requestExportCancel() {
  return implement();
}
