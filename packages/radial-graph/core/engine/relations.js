/**
 * 节点关系图。
 *
 * 连线规则（与原实现一致）：
 *   1. 圆心 -> 首列指定节点（核心关联）
 *   2. 相邻列一对一比例连线（ci -> ci+1），不跨列、不跨级
 * 关系同时维护一份邻接表，供选中节点时做二跳高亮。
 */
import { S, COLS } from './state';

/** 节点 key：列号 + 行号。圆心固定使用 'core:0'。 */
export function keyOf(ci, ii) {
  return 'c' + ci + 'i' + ii;
}

/**
 * 追加一条关系（a → b）。
 *
 * 去重直接用 relMap：relMap 在 beginRelationsBuild 里清空，且只存 a>b 正向键，
 * 所以「已存在」等价于「a>b 已建」——省掉原先单独维护的 relSeen Set（100 万节点约 80 万条时
 * 每次关系少一次 Set.has + Set.add，构建快一大截、内存也少一份）。
 * 邻接表值用普通数组：addRel 已按 a>b 去重，同一对邻居不会重复 push；
 * 消费方只做 forEach（见 interaction / forEachVisibleRelation），不需要 Set API。
 */
function addRel(a, b, kind, dir) {
  if (!a || !b) return;
  const k = a + '>' + b;
  if (S.removedRels && S.removedRels.has(k)) return; // 手动取消的关联不再重建
  if (S.relMap && S.relMap.get(k)) return;
  // id = 构建顺序（唯一、稳定）：逐帧去重 / 抽样用数字 Set，比每次拼 'a>b' 字符串快得多
  const rel = { a, b, kind, dir: dir || 'ltr', id: S.relations.length };
  S.relations.push(rel);
  if (S.relMap) S.relMap.set(k, rel); // a>b 正向索引，供「只遍历可见连线」用
  let na = S.adjacency.get(a);
  if (!na) { na = []; S.adjacency.set(a, na); }
  na.push(b);
  let nb = S.adjacency.get(b);
  if (!nb) { nb = []; S.adjacency.set(b, nb); }
  nb.push(a);
  // ⚠️ 不再维护全局 children/parents 数组：10 万 / 100 万节点时每条关系多 4 次 Map/数组操作，
  // 构建明显变慢且吃内存。高亮时由 interaction 从 adjacency + relMap 的方向按需推导。
}

/**
 * 只遍历「两端都在当前可见 posMap 里」的连线（每条一次）。
 * 10w 节点时每帧不再扫全量 relations，而是从可见节点出发查邻接表，
 * 复杂度 ≈ 可见节点数 × 平均度数（几十个），与总节点数无关。
 */
export function forEachVisibleRelation(cb) {
  // 去重用关系的自增 id（数字 Set）：缩小后 posMap 可达上千上万条，
  // 每次拼 'a>b' / 'b>a' 字符串做两遍 Set 操作会成为每帧的固定开销。
  const seen = new Set();
  let idx = 0;
  S.posMap.forEach((_, key) => {
    const nbrs = S.adjacency.get(key);
    if (!nbrs || !nbrs.length) return;
    for (let i = 0; i < nbrs.length; i += 1) {
      const nb = nbrs[i];
      // 不要求对端也在 posMap：全量展开时对端可能被视口裁剪，
      // 由 drawWires 用静态坐标补端点，保证「节点在，线就在」。
      const rel = S.relMap.get(key + '>' + nb) || S.relMap.get(nb + '>' + key);
      if (!rel) continue;
      const id = rel.id != null ? rel.id : rel.a + '>' + rel.b;
      if (seen.has(id)) continue;
      seen.add(id);
      cb(rel, idx++);
    }
  });
}

/**
 * 从列 ci 的节点 i 出发，沿 relNext 逐列推到 toCi，返回目标列节点下标集合。
 * 中间列被图例隐藏时继续往下推，用于「隐藏二级 → 一级直连三级」。
 */
function reachSet(ci, i, toCi) {
  let cur = new Set([i]);
  for (let c = ci; c < toCi && cur.size; c++) {
    const next = (COLS[c] && COLS[c].relNext) || [];
    const nxt = new Set();
    cur.forEach(idx => (next[idx] || []).forEach(j => nxt.add(j)));
    cur = nxt;
  }
  return cur;
}

/** 某节点 key 的下一级**可见**列（圆心取第一个可见列）；没有则 -1。 */
function nextVisibleColOfKey(key) {
  if (!key) return -1;
  if (key.indexOf('core') === 0) {
    for (let i = 0; i < COLS.length; i++) if (!S.hiddenCols.has(i)) return i;
    return -1;
  }
  const m = /^c(\d+)i\d+$/.exec(key);
  if (!m) return -1;
  const next = +m[1] + 1;
  return next < COLS.length && !S.hiddenCols.has(next) ? next : -1;
}

/**
 * 列内换序后同步**关系索引**（relNext / coreLinks 都是按下标存的）。
 *
 * 节点从 from 移到 to 后，列内下标整体按「移动插入」重排：
 *   k === from          → to
 *   from < k <= to      → k - 1
 *   to <= k < from      → k + 1
 *   其它                → k
 * 需要同步三处：
 *   1) 本列 relNext 的**行**（每个节点指向下一列的下标数组）；
 *   2) 上一列 relNext 里的**值**（它们指向本列的下标）；
 *   3) 首列的 coreLinks（圆心连到首列的哪些节点）。
 * 换序后必须 rebuildRelations（buildRelations），否则连线还挂在旧下标上。
 */
export function remapColumnOrder(ci, from, to) {
  const c = COLS[ci];
  if (!c || from === to || from < 0 || to < 0) return;
  const perm = (k) => {
    if (k === from) return to;
    if (from < to) return k > from && k <= to ? k - 1 : k;
    return k >= to && k < from ? k + 1 : k;
  };
  // 1) 本列 relNext：行重排
  if (Array.isArray(c.relNext)) {
    const n = c.relNext.length;
    const next = new Array(n);
    for (let k = 0; k < n; k++) next[perm(k)] = c.relNext[k];
    // 保险：缺的槽位补空数组（数据长度与 items 不一致时）
    for (let k = 0; k < n; k++) if (!next[k]) next[k] = [];
    c.relNext = next;
  }
  // 1b) 本列 relPrev（右→左）：行重排
  if (Array.isArray(c.relPrev)) {
    const n = c.relPrev.length;
    const prevRows = new Array(n);
    for (let k = 0; k < n; k++) prevRows[perm(k)] = c.relPrev[k];
    for (let k = 0; k < n; k++) if (!prevRows[k]) prevRows[k] = [];
    c.relPrev = prevRows;
  }
  // 2) 上一列 relNext：值重排（指向本列的下标）
  const prev = COLS[ci - 1];
  if (prev && Array.isArray(prev.relNext)) {
    prev.relNext = prev.relNext.map((arr) => (Array.isArray(arr) ? arr.map(perm) : arr));
  }
  // 2b) 下一列 relPrev：值重排（指向本列的下标）
  const nextCol = COLS[ci + 1];
  if (nextCol && Array.isArray(nextCol.relPrev)) {
    nextCol.relPrev = nextCol.relPrev.map((arr) => (Array.isArray(arr) ? arr.map(perm) : arr));
  }
  // 3) 首列 coreLinks：值重排
  if (ci === 0 && Array.isArray(COLS[0].coreLinks)) {
    COLS[0].coreLinks = COLS[0].coreLinks.map(perm);
  }
}

/**
 * 关系构建拆成「初始化 → 逐列间隔 → 收尾」三步，供渐进式构建分帧调用。
 * 同步路径 `buildRelations()` 只是把它们串起来，行为不变。
 */
export function beginRelationsBuild() {
  S.relations = [];
  S.adjacency = new Map();
  S.relMap = new Map();
  S.children = new Map();
  S.parents = new Map();
  if (!COLS.length) return null;
  // 可见列（图例可隐藏某列）；关系只在可见列之间重建
  const vis = [];
  for (let ci = 0; ci < COLS.length; ci++) if (!S.hiddenCols.has(ci)) vis.push(ci);
  if (!vis.length) return null;
  const first = vis[0];
  // 圆心 -> 第一个可见列：从首列 coreLinks 出发，沿隐藏列组合可达节点
  const coreLinks = (COLS[0] && COLS[0].coreLinks) || [];
  const coreTargets = new Set();
  coreLinks.forEach(i => reachSet(0, i, first).forEach(j => coreTargets.add(j)));
  coreTargets.forEach(i => addRel('core:0', keyOf(first, i), 'core'));
  return vis;
}

/** 构建一对相邻可见列之间的全部关系。 */
export function buildRelationsGap(from, to) {
  buildRelationsGapPrev(from, to);
  const next = COLS[from].relNext || [];
  if (to === from + 1) {
    // 常见路径（没有隐藏列）：直接展开 relNext，不经过 reachSet。
    // 10 万 / 100 万节点时每行 new Set([i]) + Set 迭代是构建的主要开销之一。
    for (let i = 0; i < next.length; i++) {
      const dst = next[i];
      if (!dst || !dst.length) continue;
      const a = keyOf(from, i);
      for (let k = 0; k < dst.length; k++) addRel(a, keyOf(to, dst[k]), 'normal');
    }
    return;
  }
  for (let i = 0; i < next.length; i++) {
    reachSet(from, i, to).forEach(j => addRel(keyOf(from, i), keyOf(to, j), 'normal'));
  }
}

/** 反向（右→左）：右列 relPrev 指向左列；只在 wireDirection='both' 时建。 */
function buildRelationsGapPrev(from, to) {
  if (S.CTRL.wireDirection !== 'both') return;
  const prev = (COLS[to] && COLS[to].relPrev) || [];
  if (!prev.length) return;
  if (to === from + 1) {
    for (let i = 0; i < prev.length; i += 1) {
      const src = prev[i];
      if (!src || !src.length) continue;
      const a = keyOf(to, i);
      for (let k = 0; k < src.length; k += 1) addRel(a, keyOf(from, src[k]), 'normal', 'rtl');
    }
    return;
  }
  for (let i = 0; i < prev.length; i += 1) {
    reachPrevSet(to, i, from).forEach(j => addRel(keyOf(to, i), keyOf(from, j), 'normal', 'rtl'));
  }
}

/** 从右列 ci 的节点 i 出发，沿 relPrev 逐列推到 toCi（向左），返回左列节点下标集合。 */
function reachPrevSet(ci, i, toCi) {
  let cur = new Set([i]);
  for (let c = ci; c > toCi && cur.size; c -= 1) {
    const prev = (COLS[c] && COLS[c].relPrev) || [];
    const nxt = new Set();
    cur.forEach(idx => (prev[idx] || []).forEach(j => nxt.add(j)));
    cur = nxt;
  }
  return cur;
}

/** 收尾：手动拖拽新增的关联（addRel 内部会跳过已取消的 key 并去重）。 */
export function finishRelationsBuild() {
  // 只保留「源 → 目标」在同一对相邻可见列上的手动关联（ltr / rtl 各按自己的方向校验）
  (S.extraRels || []).forEach(e => {
    if (!e || !e.a || !e.b) return;
    const dir = e.dir || 'ltr';
    const ma = /^c([0-9]+)i[0-9]+$/.exec(e.a);
    const mb = /^c([0-9]+)i[0-9]+$/.exec(e.b);
    if (!ma || !mb) return;
    if (dir === 'rtl') {
      // e.a 是右列节点、e.b 是左列节点：左列的下一可见列应当就是 e.a 所在列
      if (+ma[1] !== nextVisibleColOfKey(e.b)) return;
      addRel(e.a, e.b, e.kind || 'normal', 'rtl');
      return;
    }
    if (+mb[1] !== nextVisibleColOfKey(e.a)) return;
    addRel(e.a, e.b, e.kind || 'normal', 'ltr');
  });
}

export function buildRelations() {
  const vis = beginRelationsBuild();
  if (!vis) return;
  for (let k = 0; k < vis.length - 1; k++) {
    buildRelationsGap(vis[k], vis[k + 1]); // 内部已同时构建 relNext / relPrev
  }
  finishRelationsBuild();
}
