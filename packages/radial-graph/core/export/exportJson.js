/**
 * 导出图谱 JSON（列 / 节点 / 连线）—— 与引擎右下角「导出」同一口径。
 */
import { downloadBlob } from './lib/download.js';

export function exportJson(options) {
  const opts = options || {};
  const graphData = opts.graphData || { cols: [] };
  const filename = opts.filename || 'relation-graph.json';
  const payload = {
    exportedAt: new Date().toISOString(),
    cols: (graphData.cols || []).map(col => ({
      id: col.id,
      name: col.name,
      type: col.type,
      speed: col.speed,
      items: col.items,
      relNext: col.relNext,
      relPrev: col.relPrev,
      coreLinks: col.coreLinks
    }))
  };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), filename);
  return { ok: true, filename: filename };
}
