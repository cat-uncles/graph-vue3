/**
 * 勾选集里节点的键：`node:<id>`。
 *
 * 包装自 @edustd/logic-export 的 nodeValue（lib/selection.js）。
 */
import { nodeValue as implement } from './lib/selection.js';

export function nodeValue(id) {
  return implement(id);
}
