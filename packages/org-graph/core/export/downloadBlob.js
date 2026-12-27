/**
 * 触发浏览器下载（`<a download>`，revoke 延后 1 秒）。
 *
 * 包装自 @edustd/logic-export 的 downloadBlob（lib/download.js）。
 */
import { downloadBlob as implement } from './lib/download.js';

export function downloadBlob(blob, filename) {
  return implement(blob, filename);
}
