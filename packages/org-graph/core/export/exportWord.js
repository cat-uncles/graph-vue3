/**
 * 导出 Word（.docx）—— logic-export 的 buildGraphWord 单独包成一个函数。
 */
import { buildGraphWord } from './lib/graph-word.js';
import { downloadBlob } from './lib/download.js';
import { graphToSources } from './adapters';

export async function exportWord(options) {
  const opts = options || {};
  const sources = graphToSources(opts.graphData, opts);
  const filename = opts.filename || '能力图谱.docx';
  const blob = await buildGraphWord({
    columns: sources.columns,
    nodes: sources.nodes,
    edges: sources.edges,
    fields: opts.fields || [],
    selection: opts.selection,
    sheetName: opts.sheetName || opts.title || '图谱'
  });
  downloadBlob(blob, filename);
  return { ok: true, filename: filename };
}
