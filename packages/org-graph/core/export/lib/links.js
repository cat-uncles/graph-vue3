/**
 * 全局 id 邻接模型底座。
 *
 * 引擎的边事实来源从「每列下标数组（relNext / relPrev / coreLinks）」改成
 * 一份全局、按 node.id 的边表（links）。本模块负责：
 *   1) normalizeLinks —— 校验/补默认值，统一成 { id, from, to, dir, kind }；
 *   2) buildIdAdjacency / buildIdInAdjacency —— 建 id 邻接；
 *   3) contractLinks —— 隐藏列时「穿过隐藏节点」把边收缩到可见端点。
 *
 * 渲染层不直接用本模块：关系最终仍由 relations.js 转成 position key 的
 * S.relations / S.adjacency，本模块只服务「边的生产者」。
 */

/** 单个隐藏列边收缩时，单条边界边最多展开的隐藏节点数（防高扇出爆炸）。 */
export const DEFAULT_CONTRACTION_CAP = 2000;
/** 一次收缩最多产出的边数（全局内存上限）。 */
export const DEFAULT_GLOBAL_CAP = 200000;

const VALID_DIR = { ltr: 1, rtl: 1, both: 1 };

/** 端点 id 统一成字符串；空值视为无效。圆心 id 固定 'core:0'。 */
function idOf(v) {
  if (v == null || v === '') return null;
  return String(v);
}

/**
 * 规范化边表。丢弃无效端点与自环；dir 缺省/非法落回 'both'（无向）。
 * @param {Array} links
 * @returns {Array<{id:number, from:string, to:string, dir:'ltr'|'rtl'|'both', kind:string}>}
 */
export function normalizeLinks(links) {
  const out = [];
  if (!Array.isArray(links)) return out;
  for (let i = 0; i < links.length; i += 1) {
    const l = links[i];
    if (!l) continue;
    const from = idOf(l.from != null ? l.from : l.source);
    const to = idOf(l.to != null ? l.to : l.target);
    if (from == null || to == null || from === to) continue;
    const dir = VALID_DIR[l.dir] ? l.dir : 'both';
    out.push({ id: out.length, from, to, dir, kind: l.kind || 'normal' });
  }
  return out;
}

function pushAdj(map, a, b, kind, both) {
  let arr = map.get(a);
  if (!arr) { arr = []; map.set(a, arr); }
  arr.push({ to: b, kind, both });
}

/** 有向邻接：from → [{to,kind,both}]；both 边同时入反向。 */
export function buildIdAdjacency(links) {
  const out = new Map();
  for (let i = 0; i < links.length; i += 1) {
    const l = links[i];
    pushAdj(out, l.from, l.to, l.kind, false);
    if (l.dir === 'both') pushAdj(out, l.to, l.from, l.kind, true);
  }
  return out;
}

/** 反向邻接：to → [{to:from,...}]，用于「源端在隐藏区」时反向找可见祖先。 */
export function buildIdInAdjacency(links) {
  const out = new Map();
  for (let i = 0; i < links.length; i += 1) {
    const l = links[i];
    pushAdj(out, l.to, l.from, l.kind, false);
    if (l.dir === 'both') pushAdj(out, l.from, l.to, l.kind, true);
  }
  return out;
}

/**
 * 从隐藏起点出发，沿邻接穿过隐藏节点，收集可见目标（可见即停、不再穿过）。
 * @param {string} start 隐藏起点 id
 * @param {Map} adj 邻接（正向用 out、反向用 in）
 * @param {string} exclude 可见锚点 id（不回报、不穿过）
 * @param {number} cap 展开上限
 * @param {(id:string, kind:string)=>void} emit
 */
function expandHidden(start, adj, exclude, cap, isHidden, emit) {
  const stack = [start];
  const visited = new Set([start, exclude]);
  let expansions = 0;
  while (stack.length) {
    const cur = stack.pop();
    const nbrs = adj.get(cur);
    if (!nbrs) continue;
    for (let i = 0; i < nbrs.length; i += 1) {
      const nb = nbrs[i].to;
      if (visited.has(nb)) continue;
      visited.add(nb);
      if (isHidden(nb)) {
        stack.push(nb);
        expansions += 1;
        if (expansions > cap) return;
      } else {
        emit(nb, nbrs[i].kind);
      }
    }
  }
}

/**
 * 把边收缩到「两端都可见」的端点：
 *   - 两端都可见：原样产出（both 只产出一条，避免无向边画两次）；
 *   - 一端可见、一端隐藏：从隐藏端起，穿隐藏区找到可见目标，连成 可见→可见；
 *   - 两端都隐藏：丢弃。
 * 无隐藏列时走快路径（不建邻接表），保证 10 万节点首屏性能。
 *
 * @param {Array} links normalizeLinks 后的边表
 * @param {(id:string)=>boolean} isHidden 端点是否落在隐藏列
 * @param {{hasHidden?:boolean, cap?:number, globalCap?:number, warn?:Function}} [opts]
 * @returns {Array<{fromId:string, toId:string, kind:string, both:boolean}>}
 */
export function contractLinks(links, isHidden, opts) {
  const o = opts || {};
  const cap = o.cap != null ? o.cap : DEFAULT_CONTRACTION_CAP;
  const globalCap = o.globalCap != null ? o.globalCap : DEFAULT_GLOBAL_CAP;
  const hasHidden = o.hasHidden !== false;

  // 快路径：没有隐藏列 → 直连，不建邻接、不分配中间表。
  if (!hasHidden) {
    const out = new Array(links.length);
    for (let i = 0; i < links.length; i += 1) {
      const l = links[i];
      out[i] = { fromId: l.from, toId: l.to, kind: l.kind, both: l.dir === 'both' };
    }
    return out;
  }

  const outAdj = buildIdAdjacency(links);
  const inAdj = buildIdInAdjacency(links);
  const out = [];
  const warn = o.warn || (() => {});
  let capped = false;

  for (let i = 0; i < links.length; i += 1) {
    const l = links[i];
    const fH = isHidden(l.from);
    const tH = isHidden(l.to);
    const baseBoth = l.dir === 'both';
    if (!fH && !tH) {
      out.push({ fromId: l.from, toId: l.to, kind: l.kind, both: baseBoth });
    } else if (!fH && tH) {
      // 可见 → 隐藏：从隐藏端起正向找可见目标，连成 可见源 → 可见目标
      expandHidden(l.to, outAdj, l.from, cap, isHidden, (w, k) => {
        if (w !== l.from) out.push({ fromId: l.from, toId: w, kind: k || l.kind, both: baseBoth });
      });
    } else if (fH && !tH) {
      // 隐藏 → 可见：从隐藏端起反向找可见祖先，连成 可见祖先 → 可见目标
      expandHidden(l.from, inAdj, l.to, cap, isHidden, (w, k) => {
        if (w !== l.to) out.push({ fromId: w, toId: l.to, kind: k || l.kind, both: baseBoth });
      });
    }
    // 两端都隐藏：丢弃（整段都不可见）

    if (out.length > globalCap) {
      capped = true;
      warn('[radial-graph] 隐藏列边收缩超过上限 ' + globalCap + '，已截断');
      break;
    }
  }
  if (capped) out.length = globalCap;
  return out;
}
