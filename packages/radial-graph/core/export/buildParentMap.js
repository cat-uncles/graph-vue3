/**
 * 父级关系 `Map<childId, parentId>` —— 列序靠左的是父级，反向边按列序翻。
 * Excel / Word / XMind 三套格式共用同一条归属规则。
 *
 * 包装自 @edustd/logic-export 的 buildParentMap（lib/graph-excel.js）。
 */
import { buildParentMap as implement } from './lib/graph-excel.js';

export function buildParentMap(columns, nodes, edges) {
  return implement(columns, nodes, edges);
}
