/**
 * 一个节点在某属性列上的展示文本：数组拼「、」、码表翻译、`column.format` 优先。
 * `column` 形状：`{ key, label, field, options?, format? }`。
 *
 * 包装自 @edustd/logic-export 的 fieldTextOf（lib/graph-excel.js）。
 */
import { fieldTextOf as implement } from './lib/graph-excel.js';

export function fieldTextOf(node, column) {
  return implement(node, column);
}
