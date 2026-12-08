/**
 * radialGraph 数据（{ columns?, nodes, links }）→ 通用导出数据（columns / nodes / edges）+ 画布分页。
 *
 * 导出方法来自 @edustd/logic-export（本目录 lib/ 为去类型后的 JS 移植）：
 * 它们只认 columns[{key,label,color,bg}] / nodes[{id,label,column}] / edges[{source,target}]。
 * 新模型里 nodes/links 已是按 id 的通用形状，这里主要做列样式与字段映射。
 */
import { normalizeLinks, contractLinks } from '../engine/links';

/** 位置 key（兼容旧调用）：列号 + 行号。 */
export function nodeIdOf(ci, ii) {
  return 'c' + ci + 'i' + ii;
}

const DEFAULT_COLORS = ['#ef4550', '#e8a012', '#2f8fd0', '#7c3aed', '#059669', '#0891b2'];

function toCss(color, fallback) {
  if (color == null) return fallback;
  if (typeof color === 'string') return color;
  const n = Number(color);
  if (!Number.isFinite(n)) return fallback;
  return '#' + (n & 0xffffff).toString(16).padStart(6, '0');
}

/** 由 nodes 派生列定义（按 node.column 首次出现顺序）。 */
function deriveColumns(nodes) {
  const cols = [];
  const idx = new Map();
  (nodes || []).forEach((n) => {
    const cv = n && n.column != null ? n.column : (n && n.ci != null ? n.ci : '_default');
    const key = String(cv);
    if (!idx.has(key)) {
      idx.set(key, cols.length);
      cols.push({ id: cv, name: key, type: 'point', speed: 1 });
    }
  });
  return cols;
}

/** 列 id（字符串）数组，与列下标一一对应。 */
function columnKeys(cols) {
  return (cols || []).map((c, i) => (c && c.id != null ? String(c.id) : 'c' + i));
}

/**
 * @param {{columns?:Array, nodes:Array, links:Array}} graphData
 * @param {{colors?:Array}} [options]
 * @returns {{columns:Array, nodes:Array, edges:Array}}
 */
export function graphToSources(graphData, options) {
  const opts = options || {};
  const nodesIn = graphData && Array.isArray(graphData.nodes) ? graphData.nodes : [];
  const cols = (graphData && Array.isArray(graphData.columns) && graphData.columns.length)
    ? graphData.columns
    : deriveColumns(nodesIn);
  const keys = columnKeys(cols);
  const keyToCi = new Map(keys.map((k, i) => [k, i]));
  const palette = Array.isArray(opts.colors) ? opts.colors : [];

  const columns = cols.map((c, i) => {
    const key = keys[i];
    const fallback = DEFAULT_COLORS[i % DEFAULT_COLORS.length];
    const color = toCss(palette[i], fallback);
    return { key: key, label: (c && c.name) || '第 ' + (i + 1) + ' 列', color: color, bg: color };
  });

  const counters = new Map();
  const nodes = nodesIn.map((n) => {
    const cv = n && n.column != null ? n.column : (n && n.ci != null ? n.ci : '_default');
    const key = String(cv);
    const ci = keyToCi.has(key) ? keyToCi.get(key) : -1;
    let id = n && n.id != null && n.id !== '' ? String(n.id) : null;
    if (id == null) {
      const pos = counters.get(key) || 0;
      counters.set(key, pos + 1);
      id = 'c' + ci + 'i' + pos;
    }
    return Object.assign({}, n, {
      id: id,
      label: (n && (n.fullName || n.name)) || '',
      column: key
    });
  });

  const links = normalizeLinks(graphData && graphData.links);
  const edges = links.map(l => ({ source: l.from, target: l.to }));

  return { columns: columns, nodes: nodes, edges: edges };
}

/** canvas → Blob（导出 PNG / PDF 用）；画布不存在时返回 null */
export function canvasToBlob(canvas, mime) {
  if (!canvas) return Promise.resolve(null);
  const type = mime || 'image/png';
  return new Promise(resolve => {
    if (canvas.toBlob) {
      canvas.toBlob(blob => resolve(blob), type);
      return;
    }
    try {
      const url = canvas.toDataURL(type);
      const bin = atob(url.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
      resolve(new Blob([arr], { type: type }));
    } catch (e) {
      resolve(null);
    }
  });
}

/** 画布 → 分页 Blob 列表（整张画布一页）。 */
export async function canvasPages(canvas, mime) {
  const blob = await canvasToBlob(canvas, mime);
  return blob ? [blob] : [];
}

/**
 * 按导出勾选裁列 / 节点，并把穿过「未保留节点」的边收缩到保留端点。
 * **data 模式的图片 / JSON 导出**用（表格类交给 buildGraphRows）。
 *
 * @param {{columns?:Array, nodes:Array, links:Array}} graphData
 * @param {{columns?:string[], nodeIds?:string[]}|null} selection 导出勾选
 * @returns {{columns:Array, nodes:Array, links:Array, positions:Map}}
 */
export function selectionToGraph(graphData, selection) {
  const nodesIn = graphData && Array.isArray(graphData.nodes) ? graphData.nodes : [];
  const cols = (graphData && Array.isArray(graphData.columns) && graphData.columns.length)
    ? graphData.columns
    : deriveColumns(nodesIn);
  const keys = columnKeys(cols);
  const keyToCi = new Map(keys.map((k, i) => [k, i]));

  const wanted = selection && Array.isArray(selection.columns) ? new Set(selection.columns.map(String)) : null;
  const allowedIds = selection && Array.isArray(selection.nodeIds) ? new Set(selection.nodeIds.map(String)) : null;

  const keptColCi = [];
  cols.forEach((c, i) => {
    if (!wanted || wanted.has(keys[i])) keptColCi.push(i);
  });
  const keptColSet = new Set(keptColCi);

  const counters = new Map();
  const nodes = [];
  const keptIds = new Set();
  nodesIn.forEach((n) => {
    const cv = n && n.column != null ? n.column : (n && n.ci != null ? n.ci : '_default');
    const key = String(cv);
    const ci = keyToCi.has(key) ? keyToCi.get(key) : -1;
    if (!keptColSet.has(ci)) return;
    let id = n && n.id != null && n.id !== '' ? String(n.id) : null;
    if (id == null) {
      const pos = counters.get(key) || 0;
      counters.set(key, pos + 1);
      id = 'c' + ci + 'i' + pos;
    }
    if (allowedIds && !allowedIds.has(id)) return;
    keptIds.add(id);
    nodes.push(Object.assign({}, n, { id: id }));
  });

  const columns = keptColCi.map((ci) => {
    const c = cols[ci] || {};
    return { id: keys[ci], name: c.name, type: c.type, speed: c.speed, loop: c.loop, cardWidth: c.cardWidth };
  });

  // 边：穿过被裁掉的节点收缩到保留端点（与隐藏列同一套收缩逻辑）
  const linksNorm = normalizeLinks(graphData && graphData.links);
  const contracted = contractLinks(linksNorm, id => !keptIds.has(id), { hasHidden: true });
  const links = [];
  for (let i = 0; i < contracted.length; i += 1) {
    const p = contracted[i];
    if (!keptIds.has(p.fromId) || !keptIds.has(p.toId)) continue;
    if (p.fromId === p.toId) continue;
    links.push({ from: p.fromId, to: p.toId, dir: p.both ? 'both' : 'ltr', kind: p.kind });
  }

  // positions: node.id → { ci（保留列内下标）, i（列内序号） }，批量导出按节点取链路用
  const positions = new Map();
  const seenCol = new Map();
  nodes.forEach((n) => {
    const key = String(n.column);
    const ciOrig = keyToCi.has(key) ? keyToCi.get(key) : -1;
    const ci = keptColCi.indexOf(ciOrig);
    const i = seenCol.get(key) || 0;
    seenCol.set(key, i + 1);
    positions.set(String(n.id), { ci: ci, i: i });
  });

  return { columns: columns, nodes: nodes, links: links, positions: positions };
}
