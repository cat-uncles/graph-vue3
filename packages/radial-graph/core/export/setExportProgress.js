/**
 * 改进度浮层的当前文案 / 百分比 /「已完成 x / y」。
 *
 * 包装自 @edustd/logic-export 的 setExportProgress（lib/progress.js）。
 */
import { setExportProgress as implement } from './lib/progress.js';

export function setExportProgress(text, percent, count) {
  return implement(text, percent, count);
}
