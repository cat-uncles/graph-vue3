/**
 * 把父级不在 `nodes` 里的节点沿原始父指针接到最近的可见祖先（找不到当根）。
 * ⚠️ `all` 必须是**裁剪前**的全量节点。
 *
 * 包装自 @edustd/logic-export 的 reconnectToVisible（lib/reconnect.js）。
 */
import { reconnectToVisible as implement } from './lib/reconnect.js';

export function reconnectToVisible(nodes, all) {
  return implement(nodes, all);
}
