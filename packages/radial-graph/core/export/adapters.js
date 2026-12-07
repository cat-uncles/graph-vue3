/**
 * radialGraph 数据 → 通用导出数据（columns / nodes / edges）+ 画布分页。
 *
 * 导出方法来自 @edustd/logic-export（本目录 lib/ 为去类型后的 JS 移植）：
 * 它们只认 columns[{key,label,color,bg}] / nodes[{id,label,column}] / edges[{source,target}]，
 * 这里把 radialGraph 的 { cols } 转成那套形状。
 */

/** 节点 id：与引擎 relations.keyOf 一致（c<列>i<行>） */
export function nodeIdOf(ci, ii) {
  return 'c' + ci + 'i' + ii;
}

/** 每列默认颜色（调用方可传 opts.colors 覆盖） */
const DEFAULT_COLORS = ['#ef4550', '#e8a012', '#2f8fd0', '#7c3aed', '#059669', '#0891b2'];

function toCss(color, fallback) {
  if (color == null) return fallback;
  if (typeof color === 'string') return color;
  const n = Number(color);
  if (!Number.isFinite(n)) return fallback;
  return '#' + (n & 0xffffff).toString(16).padStart(6, '0');
}

/**
 * @param {{cols:Array}} graphData radialGraph 列数据
 * @param {{colors?:Array}} [options]
 * @returns {{columns:Array, nodes:Array, edges:Array}}
 */
export function graphToSources(graphData, options) {
  const opts = options || {};
  const cols = graphData && Array.isArray(graphData.cols) ? graphData.cols : [];
  const palette = Array.isArray(opts.colors) ? opts.colors : [];
  const columns = [];
  const nodes = [];
  const edges = [];

  cols.forEach((col, ci) => {
    if (!col) return;
    const key = col.id != null ? String(col.id) : 'c' + ci;
    const fallback = DEFAULT_COLORS[ci % DEFAULT_COLORS.length];
    const color = toCss(palette[ci], fallback);
    columns.push({ key: key, label: col.name || '第 ' + (ci + 1) + ' 列', color: color, bg: color });

    const items = Array.isArray(col.items) ? col.items : [];
    items.forEach((item, ii) => {
      /* 展开 item 的属性：属性列（能力类型 / 通用程度 / 要求程度…）靠它取原始值 */
      nodes.push(Object.assign({}, item, {
        id: nodeIdOf(ci, ii),
        label: (item && (item.fullName || item.name)) || '',
        column: key
      }));
    });

    const nextCol = cols[ci + 1];
    if (nextCol) {
      const relNext = Array.isArray(col.relNext) ? col.relNext : [];
      relNext.forEach((targets, ii) => {
        (Array.isArray(targets) ? targets : []).forEach(ti => {
          const targetItem = nextCol.items && nextCol.items[ti];
          if (!targetItem) return;
          edges.push({ source: nodeIdOf(ci, ii), target: nodeIdOf(ci + 1, ti) });
        });
      });
    }
    /* 反向（右→左）：本列 relPrev 指向上一列；数据导出始终包含，视觉是否显示由 wireDirection 决定 */
    const prevCol = cols[ci - 1];
    if (prevCol) {
      const relPrev = Array.isArray(col.relPrev) ? col.relPrev : [];
      relPrev.forEach((targets, ii) => {
        (Array.isArray(targets) ? targets : []).forEach(ti => {
          const targetItem = prevCol.items && prevCol.items[ti];
          if (!targetItem) return;
          edges.push({ source: nodeIdOf(ci, ii), target: nodeIdOf(ci - 1, ti) });
        });
      });
    }
  });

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

/** 画布 → 分页 Blob 列表（radioGraph 整张画布一页） */
export async function canvasPages(canvas, mime) {
  const blob = await canvasToBlob(canvas, mime);
  return blob ? [blob] : [];
}

/**
 * 按导出勾选裁列 / 节点，并把关系沿原始 relNext 接到「下一个选中列」——
 * **data 模式的图片 / JSON 导出**用（表格类交给 buildGraphRows，不用它）。
 *
 * @param {Array} cols radialGraph 列数据
 * @param {{columns?:string[], nodeIds?:string[]}|null} selection 导出勾选
 * @returns {{cols:Array}}
 */
export function selectionToCols(cols, selection) {
  const list = Array.isArray(cols) ? cols : [];
  const wanted = selection && Array.isArray(selection.columns) ? selection.columns : null;
  const allowedIds = selection && Array.isArray(selection.nodeIds) ? new Set(selection.nodeIds) : null;

  const keep = [];
  list.forEach((col, ci) => {
    if (!col) return;
    const key = col.id != null ? String(col.id) : 'c' + ci;
    if (wanted && wanted.indexOf(key) < 0) return;
    const items = Array.isArray(col.items) ? col.items : [];
    const idxs = [];
    items.forEach((item, ii) => {
      if (allowedIds && !allowedIds.has(nodeIdOf(ci, ii))) return;
      idxs.push(ii);
    });
    keep.push({ ci: ci, col: col, idxs: idxs });
  });

  const outCols = keep.map(entry => ({
    /* id 与 graphToSources 的列 key 口径一致：没有 id 时回落 c<ci> */
    id: entry.col.id != null ? entry.col.id : 'c' + entry.ci,
    name: entry.col.name,
    type: entry.col.type,
    speed: entry.col.speed,
    loop: entry.col.loop,
    items: [],
    relNext: [],
    relPrev: [],
    coreLinks: []
  }));

  const pos = new Map();
  keep.forEach((entry, k) => {
    entry.idxs.forEach((ii, i) => {
      outCols[k].items.push(entry.col.items ? entry.col.items[ii] : null);
      outCols[k].relNext.push([]);
      outCols[k].relPrev.push([]);
      pos.set(nodeIdOf(entry.ci, ii), { ci: k, i: i });
    });
  });

  /* 关系：选中列两两相邻，沿原始 relNext 穿过未选中列，接到下一个选中列里的节点 */
  for (let k = 0; k < keep.length - 1; k += 1) {
    const from = keep[k];
    const to = keep[k + 1];
    const toSet = new Set(to.idxs);
    from.idxs.forEach(ii => {
      let cur = new Set([ii]);
      for (let c = from.ci; c < to.ci && cur.size; c += 1) {
        const next = (list[c] && list[c].relNext) || [];
        const nxt = new Set();
        cur.forEach(idx => (next[idx] || []).forEach(j => nxt.add(j)));
        cur = nxt;
      }
      const fromPos = pos.get(nodeIdOf(from.ci, ii));
      if (!fromPos) return;
      cur.forEach(j => {
        if (!toSet.has(j)) return;
        const toPos = pos.get(nodeIdOf(to.ci, j));
        if (toPos) outCols[fromPos.ci].relNext[fromPos.i].push(toPos.i);
      });
    });
    /* 反向：右列 relPrev 穿过未选中列接到左列选中节点 */
    const fromSet = new Set(from.idxs);
    to.idxs.forEach(ii => {
      let cur = new Set([ii]);
      for (let c = to.ci; c > from.ci && cur.size; c -= 1) {
        const prev = (list[c] && list[c].relPrev) || [];
        const nxt = new Set();
        cur.forEach(idx => (prev[idx] || []).forEach(j => nxt.add(j)));
        cur = nxt;
      }
      const toPos = pos.get(nodeIdOf(to.ci, ii));
      if (!toPos) return;
      cur.forEach(j => {
        if (!fromSet.has(j)) return;
        const fromPos = pos.get(nodeIdOf(from.ci, j));
        if (fromPos) outCols[toPos.ci].relPrev[toPos.i].push(fromPos.i);
      });
    });
  }

  /* 圆心 → 第一个选中列的 coreLinks（沿原始 relNext 穿过未选中列） */
  if (keep.length) {
    const first = keep[0];
    const coreLinks = (list[0] && list[0].coreLinks) || [];
    const targets = new Set();
    coreLinks.forEach(i => {
      let cur = new Set([i]);
      for (let c = 0; c < first.ci && cur.size; c += 1) {
        const next = (list[c] && list[c].relNext) || [];
        const nxt = new Set();
        cur.forEach(idx => (next[idx] || []).forEach(j => nxt.add(j)));
        cur = nxt;
      }
      cur.forEach(j => targets.add(j));
    });
    const coreIdx = [];
    targets.forEach(j => {
      const at = first.idxs.indexOf(j);
      if (at >= 0) coreIdx.push(at);
    });
    outCols[0].coreLinks = coreIdx;
  }

  /* positions: 原节点 id（c<ci>i<ii>）→ 子集里的 { ci, i }（批量导出按节点取链路用） */
  return { cols: outCols, positions: pos };
}
