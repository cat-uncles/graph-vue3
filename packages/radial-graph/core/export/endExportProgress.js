/**
 * 关闭导出进度浮层。
 *
 * 包装自 @edustd/logic-export 的 endExportProgress（lib/progress.js）。
 */
import { endExportProgress as implement } from './lib/progress.js';

export function endExportProgress() {
  return implement();
}
