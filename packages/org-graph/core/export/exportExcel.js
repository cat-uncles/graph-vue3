/**
 * 导出 Excel（.xlsx）—— logic-export 的 buildGraphExcel 单独包成一个函数。
 *
 *   import { exportExcel } from '@/components/graph/radialGraph/export'
 *   exportExcel({ graphData, filename: '专业能力图谱.xlsx', sheetName: '专业能力图谱' })
 */
import { buildGraphExcel } from './lib/graph-excel.js';
import { downloadBlob } from './lib/download.js';
import { graphToSources } from './adapters';

export async function exportExcel(options) {
  const opts = options || {};
  const sources = graphToSources(opts.graphData, opts);
  const filename = opts.filename || '能力图谱.xlsx';
  const blob = await buildGraphExcel({
    columns: sources.columns,
    nodes: sources.nodes,
    edges: sources.edges,
    fields: opts.fields || [],
    selection: opts.selection,
    sheetName: opts.sheetName || '图谱'
  });
  downloadBlob(blob, filename);
  return { ok: true, filename: filename };
}
