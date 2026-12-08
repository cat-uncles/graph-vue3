/**
 * 节点关系图。
 *
 * 事实来源：全局 id 边表 S.links（[{ from, to, dir, kind }]），可表达任意图
 * （列内边、跳列边、环、无向）。本模块把 id 边解析成 render 用的 position key：
 *   1) 圆心 'core:0' 与普通节点一样，作为边的端点参与（数据里直接给 core 边即可）；
 *   2) 两端 id → keyOf(ci,ii)；落在隐藏列的端点按 contractLinks 收缩到可见端点；
 *   3) 关系维护一份对称邻接表，供选中节点时做二跳高亮。
 *
 * 渲染层只认 S.relations（a/b 为 position key）/ S.adjacency / S.relMap，
 * 因此布局与绘制主循环不感知 node.id。
 */
import { S, COLS } from './state';
import { contractLinks } from './links';

/** 节点 key：列号 + 行号。圆心固定使用 'core:0'。 */
export function keyOf(ci, ii) {
  return 'c' + ci + 'i' + ii;
}

/** 重建 id ↔ 位置索引：node.id → {ci,ii}，以及 position key → node.id。 */
export function rebuildNodeIndex() {
  S.nodeIndex = new Map();
  S.keyId = new Map();
  let syn = 0;
  for (let ci = 0; ci < COLS.length; ci += 1) {
    const c = COLS[ci];
    if (!c) continue;
    const items = c.items || [];
    for (let ii = 0; ii < items.length; ii += 1) {
      const item = items[ii];
      let id = item && item.id != null && item.id !== '' ? String(item.id) : null;
      if (id == null) { id = keyOf(ci, ii); syn += 1; }
      if (S.nodeIndex.has(id)) continue; // 重复 id：首个胜出
      S.nodeIndex.set(id, { ci, ii });
      S.keyId.set(keyOf(ci, ii), id);
    }
  }
  S.nodeIndex.set('core:0', { core: true });
  if (syn && !S.__warnedSynthId) {
    S.__warnedSynthId = true;
    console.warn('[radial-graph] 部分节点缺少 id，已用位置 key 合成；重排后不稳定，建议提供稳定 id。');
  }
}

/** id → { ci, ii }（圆心返回 { core:true }）；未知返回 undefined。 */
export function positionOfId(id) {
  return S.nodeIndex.get(String(id));
}

/** id → position key（圆心即 'core:0'）；未知返回 null。 */
export function keyOfId(id) {
  const s = String(id);
  if (s === 'core:0') return 'core:0';
  const p = S.nodeIndex.get(s);
  return p && !p.core ? keyOf(p.ci, p.ii) : null;
}

/** position key → node.id（交互写 extraRels / 导出回映射用）。 */
export function nodeIdOfKey(key) {
  return S.keyId.get(key);
}

/** 端点是否落在隐藏列（圆心永不隐藏）。 */
export function isHiddenId(id) {
  const p = positionOfId(id);
  return !!(p && !p.core && S.hiddenCols && S.hiddenCols.has(p.ci));
}

/** 端点的列号；圆心 / 未知返回 -1。 */
function colOfId(id) {
  const p = positionOfId(id);
  if (!p || p.core) return -1;
  return p.ci;
}

/**
 * 追加一条关系（a → b）。
 *
 * 去重直接用 relMap：relMap 只存 a>b 正向键，所以「已存在」等价于「a>b 已建」。
 * 邻接表对称（a↔b 都存），消费方只做 forEach 即可；无向边只建一条关系，
 * 高亮 / 遍历由对称邻接保证双向可达，避免画两次。
 */
function addRel(a, b, kind, dir, fromId, toId, both, ciA, ciB) {
  if (!a || !b) return;
  const k = a + '>' + b;
  if (S.relMap && S.relMap.get(k)) return;
  // id = 构建顺序（唯一、稳定）：逐帧去重 / 抽样用数字 Set，比每次拼 'a>b' 字符串快得多
  const rel = {
    a, b, kind, dir: dir || 'ltr', id: S.relations.length,
    fromId, toId, both: !!both,
    // 端点列号（构建期算好）：渲染端点走向时直接读，避免每帧对 key 做正则解析
    ciA: ciA, ciB: ciB
  };
  S.relations.push(rel);
  if (S.relMap) S.relMap.set(k, rel); // a>b 正向索引，供「只遍历可见连线」用
  let na = S.adjacency.get(a);
  if (!na) { na = []; S.adjacency.set(a, na); }
  na.push(b);
  let nb = S.adjacency.get(b);
  if (!nb) { nb = []; S.adjacency.set(b, nb); }
  nb.push(a);
}

/**
 * 只遍历「两端都在当前可见 posMap 里」的连线（每条一次）。
 * 从可见节点出发查邻接表，复杂度 ≈ 可见节点数 × 平均度数，与总节点数无关。
 */
export function forEachVisibleRelation(cb) {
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

/** 把一对可见端点加入关系表（id → position key）。 */
function addPair(fromId, toId, kind, both) {
  if (fromId === toId) return;
  if (isHiddenId(fromId) || isHiddenId(toId)) return; // 端点落在隐藏列：交由收缩处理
  const a = keyOfId(fromId);
  const b = keyOfId(toId);
  if (!a || !b) return;
  const ciA = colOfId(fromId);
  const ciB = colOfId(toId);
  const dir = both ? 'ltr' : (ciB < ciA ? 'rtl' : 'ltr');
  addRel(a, b, kind || 'normal', dir, fromId, toId, both, ciA, ciB);
}

/** 合并 S.links + S.extraRels，剔除 S.removedRels（按 id 对）；重置关系容器。 */
function prepareRelations() {
  S.relations = [];
  S.adjacency = new Map();
  S.relMap = new Map();
  rebuildNodeIndex();
  if (!COLS.length) return null;

  const base = S.links || [];
  const extras = S.extraRels || [];
  const removed = S.removedRels || new Set();
  const merged = extras.length ? base.concat(extras) : base;

  let links = merged;
  if (removed.size) {
    links = [];
    for (let i = 0; i < merged.length; i += 1) {
      const l = merged[i];
      const from = String(l.from);
      const to = String(l.to);
      if (removed.has(from + '>' + to)) continue;
      // 无向边：任一端发起删除都认
      if (l.dir === 'both' && removed.has(to + '>' + from)) continue;
      links.push(l);
    }
  }
  const hasHidden = !!(S.hiddenCols && S.hiddenCols.size);
  return { links, hasHidden, pairs: null, total: Math.max(1, links.length) };
}

/**
 * 关系构建拆成「初始化 → 分块 → 收尾」，供渐进式构建分帧调用。
 * 无隐藏列走快路径（直接把 links 分块），有隐藏列先收缩成 pairs 再分块。
 */
export function beginRelationsBuild() {
  const ctx = prepareRelations();
  if (!ctx) return null;
  if (ctx.hasHidden) {
    ctx.pairs = contractLinks(ctx.links, isHiddenId, { hasHidden: true });
    ctx.total = Math.max(1, ctx.pairs.length);
  }
  return ctx;
}

/** 处理 ctx 在 [start,end) 的片段（links 或收缩后的 pairs）。 */
export function buildRelationsForChunk(ctx, start, end) {
  if (!ctx) return;
  if (ctx.hasHidden) {
    const pairs = ctx.pairs;
    const hi = Math.min(end, pairs.length);
    for (let i = start; i < hi; i += 1) {
      const p = pairs[i];
      addPair(p.fromId, p.toId, p.kind, p.both);
    }
    return;
  }
  const links = ctx.links;
  const hi = Math.min(end, links.length);
  for (let i = start; i < hi; i += 1) {
    const l = links[i];
    addPair(l.from, l.to, l.kind, l.dir === 'both');
  }
}

/** 同步构建全部关系。 */
export function buildRelations() {
  const ctx = beginRelationsBuild();
  if (!ctx) return;
  const total = ctx.hasHidden ? ctx.pairs.length : ctx.links.length;
  buildRelationsForChunk(ctx, 0, total);
}
