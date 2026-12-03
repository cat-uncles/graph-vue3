/**
 * 打开全屏导出进度浮层（改文案 / 进度 / 取消都在这一组里）。
 * `options`：`{ title?, subtitle?, cancelable? }`。
 *
 * 包装自 @edustd/logic-export 的 beginExportProgress（lib/progress.js）。
 */
import { beginExportProgress as implement } from './lib/progress.js';

export function beginExportProgress(text, options) {
  return implement(text, options);
}
