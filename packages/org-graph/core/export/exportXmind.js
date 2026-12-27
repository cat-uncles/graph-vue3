/**
 * 导出 XMind（.xmind）—— logic-export 的 buildGraphXmind 单独包成一个函数。
 */
import { buildGraphXmind } from './lib/graph-xmind.js';
import { downloadBlob } from './lib/download.js';
import { graphToSources } from './adapters';

export async function exportXmind(options) {
  const opts = options || {};
  const sources = graphToSources(opts.graphData, opts);
  const filename = opts.filename || '能力图谱.xmind';
  const blob = await buildGraphXmind({
    columns: sources.columns,
    nodes: sources.nodes,
    edges: sources.edges,
    fields: opts.fields || [],
    selection: opts.selection,
    title: opts.title || '图谱'
  });
  downloadBlob(blob, filename);
  return { ok: true, filename: filename };
}
