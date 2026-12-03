/**
 * 纯文本下载（SVG 等）—— 包一层 Blob 走 `downloadBlob`。
 *
 * 包装自 @edustd/logic-export 的 downloadText（lib/download.js）。
 */
import { downloadText as implement } from './lib/download.js';

export function downloadText(text, filename, mime) {
  return implement(text, filename, mime);
}
