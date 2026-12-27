/**
 * 导出图谱 JSON（columns / nodes / links）—— 与引擎右下角「导出」同一口径。
 */
import { downloadBlob } from './lib/download.js';

export function exportJson(options) {
  const opts = options || {};
  const graphData = opts.graphData || { nodes: [], links: [] };
  const filename = opts.filename || 'relation-graph.json';
  const payload = {
    exportedAt: new Date().toISOString(),
    columns: (graphData.columns || []).map(col => ({
      id: col.id,
      name: col.name,
      type: col.type,
      speed: col.speed,
      loop: col.loop,
      cardWidth: col.cardWidth
    })),
    nodes: graphData.nodes || [],
    links: (graphData.links || []).map(l => ({ from: l.from, to: l.to, dir: l.dir, kind: l.kind }))
  };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), filename);
  return { ok: true, filename: filename };
}
