/**
 * 勾选集里整列的键：`col:<key>`（只给「这一列没有节点」时用）。
 *
 * 包装自 @edustd/logic-export 的 columnValue（lib/selection.js）。
 */
import { columnValue as implement } from './lib/selection.js';

export function columnValue(key) {
  return implement(key);
}
