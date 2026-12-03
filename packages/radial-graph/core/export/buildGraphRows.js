/**
 * 「列 + 节点 + 边」→ 表格行（Excel / Word 共用的那套铺行规则）。
 * 只算不下载，返回 `{ columns, fieldColumns, rows, fieldValues }`。
 * 入参形状同 logic-export：`{ columns, nodes, edges, selection?, fields?, sheetName? }`；
 * radialGraph 的 `{ cols }` 先用 `graphToSources` 转一次。
 *
 * 包装自 @edustd/logic-export 的 buildGraphRows（lib/graph-excel.js）。
 */
import { buildGraphRows as implement } from './lib/graph-excel.js';

export function buildGraphRows(input) {
  return implement(input);
}
