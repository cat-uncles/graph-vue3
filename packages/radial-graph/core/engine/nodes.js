/**
 * 节点：纹理精灵的构建、逐帧位移、连线、命中检测。
 *
 * 节点不是 DOM 元素，而是普通对象（等价于 Pixi Sprite 的位置/状态容器），
 * 每帧根据列的滚动 offset 计算 y，再沿圆弧求 x，最后批量 drawImage。
 */
import { S, COLS, NW, NODE_GAP, isWireDeleteExcluded } from './state';
import { columnAt, nodeSkinShape, nodeShapeInsets, nodeEdgeX, nodeShapeContains } from '../theme';
import { nodeShapePath } from '../theme/nodeSkins';
import { $ } from './dom';
import { keyOf, buildRelations, forEachVisibleRelation } from './relations';
import {
  circlePos, layerGeom, coreTitleBox, contentTopY, corePortRadius, toWorldY, toWorldX, viewS, fitColsZoom,
  columnBandBottom
} from './geometry';
import { texFor, hoverTexFor, cardSize, nodeLead, rebuildColumnTextures, resetCardHeightCache, NODE_TEX_MAX } from './textures';
import { col, roundRectPath, txt, isLight } from './theme';
import { DISPLAY_TEXTS } from '../config/displayTexts';

/** 某精灵对应节点的形状（item.skin 优先，回退全局皮肤默认 shape）：端口 / 控件 / 命中 / 高亮共用。 */
function spriteShape(ns) {
  if (!ns || ns.core) return 'pill';
  const c = COLS[ns.ci];
  return nodeSkinShape(c && c.items && c.items[ns.ii], S.THEME && S.THEME.node);
}

function mkSprite() {
  return { x: 0, y: 0, alpha: 1, visible: true, rotation: 0, tint: 0xffffff };
}

/**
 * 为每列生成 3 组循环节点（保证滚动时头尾衔接），
 * 圆心单独一个锚点精灵。列高度 groupH 会影响滚动周期。
 */
/** 渐进式构建用：清空节点容器（buildNodes 与分帧构建共用）。 */
export function beginNodesBuild() {
  S.needFrame = true;
  S.nodeSprites = [];
  S.colSprites = []; // 每列精灵（按 baseY 升序），frameNodes 用二分只遍历可视带
  S.visibleSprites = [];
  // 精灵重建后旧位置全部作废：先清空 posMap，避免下一帧前有人拿上一帧的端点画线（线会飘）
  S.posMap = new Map();
}

/** 渐进式构建用：追加一列节点。 */
export function appendColumnNodes(ci) {
  buildColumnNodes(ci);
}

/** 渐进式构建用：收尾（圆心精灵 / 关系计数 / 悬停纹理预热）。 */
export function finishNodesBuild() {
  const c0 = mkSprite();
  S.nodeSprites.push({ sp: c0, ci: -1, key: 'core:0', core: true, fx: 0, fy: 0, tex: S.TEX.core0, hot: false, dim: false });
  const wireCount = $('#wireCount');
  if (wireCount) wireCount.textContent = S.relations.length;
  warmHoverTextures();
}

export function buildNodes() {
  beginNodesBuild();
  for (let ci = 0; ci < COLS.length; ci++) appendColumnNodes(ci);
  finishNodesBuild();
}

/**
 * 只重建某一列的节点精灵（「节点高度」改完后卡片高度/间距变了必须重排）。
 * 保留该列原滚动位置并夹到新范围；其它列与圆心精灵不动。
 */
export function rebuildColumnNodes(ci) {
  const c = COLS[ci];
  if (!c) return;
  const prevOff = c.off || 0;
  c.offAnim = null; // 重建后取消进行中的按钮缓动
  S.nodeSprites = S.nodeSprites.filter(ns => ns.ci !== ci);
  // 该列精灵换了：旧端点一并作废（下一帧 frameNodes 会重建）
  S.posMap = new Map();
  resetCardHeightCache(); // 高度/宽度设置变化后卡片尺寸可能变，缓存作废
  buildColumnNodes(ci);
  if (c.loop === false) {
    c.off = 0; // 静态列固定居中，不保留滚动
  } else {
    c.off = prevOff;
    clampColumnOff(c);
  }
  // 精灵换了：专注布局缓存作废
  S.focusLayout = new Map();
  S.focusSig = '';
}

/**
 * 「全量展开」布局的内容度量：各列按卡片自然高度堆叠后的总高与起点（世界坐标）。
 * geometry 的弧线纵向范围按它放大（rails / trains / circlePos 共用），
 * 所以必须在 buildLabels / buildNodes 之前调用（见 index.js 的 recalc）。
 */
/** 节点卡片的纵向间距（设置「节点纵向间距」，逻辑 px，默认 40）。 */
function nodeVGapK() {
  const v = S.CTRL.nodeVGap;
  return (v != null ? v : 40) * S.K;
}

/**
 * 一列节点的平均卡片高（K 单位，不含间距）：自动滚动的「有效行程」门槛。
 * 可滚动行程不足一张卡时，来回滚动只会在内容带上下口反复露出 / 藏掉同一张卡
 * —— 看起来就是「节点一闪一闪」。这种列保持静止（仍可用滚轮 / 拖动 / 上下按钮手动查看）。
 */
function avgCardHeightK(ci) {
  const c = COLS[ci];
  const arr = S.colSprites && S.colSprites[ci];
  const n = arr ? arr.length : 0;
  if (!c || !n) return 0;
  const gap = nodeVGapK();
  // contentH = Σ卡片高 + (n-1)·间距
  return Math.max(0, ((c.contentH || 0) - (n - 1) * gap) / n);
}

/**
 * 「全量展开」首行相对列头下沿的下移量（逻辑 px）。
 * 悬停时卡片放大 1.05 并带 14px 外阴影，第一张卡贴着列头放会被上沿裁掉，
 * 留出这段空隙后 hover 不会再被截断。
 */
const LIST_TOP_INSET = 20;

/**
 * 某列当前要排布的 item 下标：「列筛选」（列头漏斗）只排所选节点；
 * 没筛选 / 空集合 = 全部。排序保持原顺序，下标仍是 item 的真实下标（key 不变）。
 */
function visibleIdxOf(ci) {
  const c = COLS[ci];
  const n = c && Array.isArray(c.items) ? c.items.length : 0;
  /* 空集 = 「一个都不选」，仍然是一次有效筛选（不能当没筛选） */
  const set = S.colFilter && S.colFilter[ci];
  const use = set instanceof Set ? set : null;
  const out = [];
  for (let i = 0; i < n; i++) if (!use || use.has(i)) out.push(i);
  return out;
}

/** 应用某列的筛选结果（集合本身在 interaction 里写入）：重排该列并刷新全量展开度量。 */
export function applyColumnFilter(ci) {
  if (!COLS[ci]) return;
  measureListContent();
  rebuildColumnNodes(ci);
}

export function measureListContent() {
  if (S.CTRL.layoutMode !== 'list') {
    S.CONTENT_H = 0;
    S.CONTENT_Y0 = 0;
    return;
  }
  const y0 = contentTopY() + LIST_TOP_INSET * S.K;
  const gapK = nodeVGapK();
  let maxH = 0;
  COLS.forEach((c, ci) => {
    let acc = 0;
    const idxs = visibleIdxOf(ci);
    for (let k = 0; k < idxs.length; k++) {
      acc += cardSize(ci, idxs[k]).h * S.K + gapK;
    }
    maxH = Math.max(maxH, Math.max(0, acc - gapK));
  });
  S.CONTENT_Y0 = y0;
  S.CONTENT_H = maxH;
}

/**
 * 固定高度模式「列内容带」（世界坐标）：自适应铺满可视区。
 *   top    = 列头下沿（contentTopY）
 *   bottom = 可视底边（columnBandBottom：已计入页尾条 / 自定义列高）
 * 弧度不参与内容带高度 —— 弧的纵向半高由 geomForBend 扩到覆盖整条带（见 geometry.js），
 * 所以卡片在整个带内都贴着弧，列底也不会空出一截。
 */
export function fixedColumnBand() {
  const top = contentTopY();
  const bottom = columnBandBottom();
  const visibleH = Math.max(120 * S.K, bottom - top);
  return { top, bottom, visibleTop: top, visibleH, h: visibleH };
}

/** 单列节点布局计划（buildNodes / rebuildColumnNodes / 渐进式构建共用）。 */
function columnPlan(ci) {
  const c = COLS[ci];
  const idxs = visibleIdxOf(ci);
  const n = idxs.length;
  const step = [];
  const gapStepK = nodeVGapK();
  let acc = 0;
  // 本列精灵按 baseY 升序；frameNodes 靠它二分定位「可视带」，
  // 10 万 / 100 万节点时不再每帧扫全表。
  const colSprites = [];
  S.colSprites[ci] = colSprites;
  // 按 item 下标索引精灵（专注模式按 key 直接取，避免遍历全表）；列筛选时稀疏数组
  c.spriteByIi = [];
  for (let k = 0; k < n; k++) {
    const h = cardSize(ci, idxs[k]).h * S.K;
    step.push(acc);
    acc += h + gapStepK;
  }
  const plan = { ci, c, idxs, n, step, acc, gapStepK, colSprites, mode: 'loop', cycH: Math.max(1, acc) };
  // 「全量展开」：所有节点从列头下方依次排开 —— 不滚动、不循环、不按端点淡出隐藏。
  if (S.CTRL.layoutMode === 'list') {
    plan.mode = 'list';
    plan.y0 = (S.CONTENT_Y0 || contentTopY() + LIST_TOP_INSET * S.K) - S.BR.top;
    plan.cycH = Math.max(1, acc);
    return plan;
  }
  /*
   * 判断「是否真的放不下」：放得下 → 单组静态列表（与循环列同起点，顶部对齐）；
   * 放不下（哪怕只超出一点）→ 单组循环布局 —— 只要内容被裁掉，就必须能通过滚动看到，
   * 不能出现「内容超出但不滚、最后一张永远看不到」的情况。
   * 注意：这里只决定「滚动布局」；是否**自动**滚动由 frameNodes 按运行时的真实行程
   * 再判一次（行程不足一张卡时静止，避免节点在带口来回闪）。
   */
  const contentH = Math.max(0, acc - gapStepK);
  /*
   * 列内容带（固定高度模式）：自适应铺满可视区（列头下沿 → 可视底边）。
   * 圆弧度不缩内容带（否则列底会空出一截）；弧的纵向范围由 geomForBend 扩到覆盖整条带，
   * 卡片在整个带内都贴着弧。
   */
  const band = fixedColumnBand();
  const boxTop = band.top;
  const viewH = band.visibleH;
  plan.contentTopPad = boxTop - S.BR.top;
  plan.contentViewH = band.h;
  plan.contentH = contentH;
  if (contentH <= viewH) {
    plan.mode = 'static';
    plan.cycH = Math.max(acc, S.BR.height);
    // 顶部对齐（不垂直居中）：与循环列同一起点，各列不错位
    plan.baseY0 = boxTop - S.BR.top;
  } else {
    plan.mode = 'loop';
    plan.cycH = acc;
  }
  return plan;
}

/** 按计划创建 [from, to) 范围内的精灵（渐进式构建按范围分帧调用）。 */
function createColumnSprites(plan, from, to) {
  const { ci, c, idxs, step } = plan;
  for (let k = from; k < to; k++) {
    const ii = idxs[k];
    const sz = cardSize(ci, ii);
    const sp = mkSprite();
    sp.__key = keyOf(ci, ii);
    let baseY;
    if (plan.mode === 'list') baseY = plan.y0 + step[k];
    else if (plan.mode === 'static') baseY = plan.baseY0 + step[k];
    else baseY = step[k];
    const ns = {
      sp,
      ci,
      ii,
      key: sp.__key,
      baseY,
      cycH: plan.cycH,
      tex: null,
      cardW: sz.w,
      cardH: sz.h,
      hot: false,
      dim: false
    };
    S.nodeSprites.push(ns);
    plan.colSprites.push(ns);
    c.spriteByIi[ii] = ns;
  }
}

/** 计划收尾：写入列滚动 / 内容高度等布局参数。 */
function finishColumnPlan(plan) {
  const c = plan.c;
  if (plan.mode === 'list') {
    c.groupH = Math.max(1, plan.acc);
    c.contentH = Math.max(0, plan.acc - plan.gapStepK);
    c.contentViewH = c.contentH;
    c.contentTopPad = 0;
    c.loop = false;
  } else {
    c.contentTopPad = plan.contentTopPad;
    c.contentViewH = plan.contentViewH;
    c.contentH = plan.contentH;
    c.groupH = plan.cycH;
    c.loop = plan.mode === 'loop';
  }
  c.offAnim = null;
  c.off = 0;
  // 运行时「是否自动滚动」在 frameNodes 按当前行程重算；先置 false，避免构建后
  // 用旧的判定逐帧空转（本轮首帧绘制时会立刻按新行程更新）。
  c.autoScroll = false;
}

/** 渐进式构建用：生成某列的布局计划。 */
export function beginColumnBuild(ci) {
  return columnPlan(ci);
}

/** 渐进式构建用：按范围创建精灵。 */
export function appendColumnBuild(plan, from, to) {
  createColumnSprites(plan, from, to);
}

/** 渐进式构建用：列收尾。 */
export function finishColumnBuild(plan) {
  finishColumnPlan(plan);
}

/** 单列节点精灵布局（buildNodes / rebuildColumnNodes 共用）：只排「列筛选」命中的节点。 */
function buildColumnNodes(ci) {
  const plan = columnPlan(ci);
  createColumnSprites(plan, 0, plan.n);
  finishColumnPlan(plan);
}

/** 循环模式下把 offset 规整到 [0, 2*groupH)。 */
export function normalizeOffset(c) {
  const gh = Math.max(1, c.groupH || 1);
  const lim = gh * 2;
  if (!isFinite(c.off)) c.off = gh;
  while (c.off >= lim) c.off -= gh;
  while (c.off < 0) c.off += gh;
}

/**
 * 来回模式的最大 offset：内容真正超出可视区的高度。
 * 来回模式不复制节点，off 只在 [0, maxOff] 内来回，不做取模回绕。
 * 用**当前**列内容带高度（columnBandBottom - 列头下沿）：缩放 / 适配全景后带高会变，
 * 沿用构建时的 contentViewH 会让「滚到底」时内容提前离开带底或越过带底。
 */
export function bounceMaxOff(c) {
  // 用当前「自适应内容带」的实时高度（随缩放 / 列高 / 页尾条变化），与列布局口径一致
  return Math.max(0, (c.contentH || 0) - fixedColumnBand().h);
}

/** 按当前滚动模式规整列 offset：来回模式夹在 [0,maxOff]，循环模式取模。 */
export function clampColumnOff(c) {
  if (S.CTRL.contentMode === 'bounce') {
    if (!isFinite(c.off)) c.off = 0;
    c.off = Math.max(0, Math.min(bounceMaxOff(c), c.off));
  } else {
    normalizeOffset(c);
  }
}

/**
 * 专注列表布局：每列只排关联节点，**间距与普通列一致**（nodeVGapK）。
 *   - 内容放得下：整列在可用区内垂直居中；
 *   - 内容超出：基准 y 从可用区顶部开始，记录 maxOff，滚轮调整 c.off，
 *     超出部分由上下边缘淡出（蒙版）隐藏，滚动后可看到其余节点。
 */
function buildFocusLayout() {
  const layout = new Map();
  const gap = nodeVGapK();
  const top = contentTopY();
  const bottom = S.usableBottomY != null ? Math.min(S.BR.bottom, S.usableBottomY) : S.BR.bottom;
  const listMode = S.CTRL.layoutMode === 'list';
  // 全量展开：内容整列静态排布、弧线纵向半高被放大到内容总高，不能再拿「弧线不淡出段」
  // 当可用区（会落到视口外 → 专注列表看不到 / 不居中）。改用**当前可视世界矩形**。
  const viewTop = toWorldY(0);
  const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
  COLS.forEach((c) => {
    c.focusMaxOff = 0;
  });

  for (let ci = 0; ci < COLS.length; ci += 1) {
    if (S.hiddenCols.has(ci)) continue;
    const list = [];
    S.activeKeys.forEach((k) => {
      const m = /^c(\d+)i(\d+)$/.exec(k);
      if (m && +m[1] === ci) list.push({ key: k, ii: +m[2] });
    });
    if (!list.length) continue;
    list.sort((a, b) => a.ii - b.ii);
    // 高度兜底：个别节点未量到高度时不能把整列布局算成 NaN（会导致整列节点消失）
    const heights = list.map(({ ii }) => {
      const h = Number(cardSize(ci, ii).h) * S.K;
      return Number.isFinite(h) && h > 0 ? h : 60 * S.K;
    });
    const total = heights.reduce((sum, h) => sum + h, 0) + gap * (list.length - 1);
    let areaTop;
    let available;
    if (listMode) {
      // 全量展开：专注列表始终从头排。
      // 只按**当前可视世界矩形**计算，不依赖列头位置 / 列头测量：
      //   列头在视口内且 CONTENT_Y0 可见 → 用初次渲染首行位置（保留列头间距）；
      //   列头已滚出视口（viewTop 大于它）→ 直接从可视区顶部开始，保证列表可见。
      const visTop = viewTop + 8 * S.K;
      const visBottom = viewBottom - 8 * S.K;
      const cy0 = S.CONTENT_Y0 || visTop;
      areaTop = cy0 >= visTop && cy0 <= visBottom ? cy0 : visTop;
      const visibleH = Math.max(120 * S.K, visBottom - visTop);
      if (total <= visibleH) areaTop = Math.min(areaTop, Math.max(visTop, visBottom - total));
      // 专注列表不能排到列头裁剪区之上：卡片会被 drawNodes 的顶部裁剪掉，
      // 只剩下连线和端口圆点悬空（表现就是「线在、节点没了」）
      areaTop = Math.max(areaTop, contentTopY());
      available = Math.max(120 * S.K, visBottom - areaTop);
    } else {
      // 只用「不淡出的弧段」作为聚焦列表的可视高度：否则 maxOff 滚到底时，
      // 最后一个节点正好落在列弧端点 15% 的渐隐区里，始终只能看到蒙版下的淡节点。
      const g = layerGeom(ci);
      const fadeA = Math.max(0, g.a1 - (g.a1 - g.a0) * 0.15);
      const halfOpaque = Math.sin(fadeA) * g.Ry;
      areaTop = Math.max(top, g.cy - halfOpaque);
      const areaBottom = Math.min(bottom, g.cy + halfOpaque);
      available = Math.max(120 * S.K, areaBottom - areaTop);
    }
    const maxOff = Math.max(0, total - available);
    COLS[ci].focusMaxOff = maxOff;
    // 固定高度：放得下在弧段内居中；全量展开：始终从可视区顶部往下排
    let y = listMode ? areaTop : (maxOff <= 0.5 ? areaTop + (available - total) / 2 : areaTop);
    list.forEach(({ key }, idx) => {
      layout.set(key, { y });
      y += heights[idx] + gap;
    });
  }
  return layout;
}

/**
 * 逐帧推进内容滚动并计算每个节点的屏幕位置，同时重建 posMap 供连线使用。
 * 暂停 / 悬停 / 拖拽 / 手动滚动后 1.6s 内不自动滚动。
 *
 * 高亮「专注」只显示关联节点，并排成与普通列同间距的可滚动列表：
 * 放得下时居中；放不下时上下蒙版隐藏、滚轮通过 c.off 查看其余节点。
 */
/* baseY 升序数组中第一个 baseY ≥ y 的下标（frameNodes 的可视带定位） */
function lowerBoundBaseY(arr, y) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].baseY < y) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * 本帧需要参与布局的精灵：只取「可视带 + 缓冲」内的节点。
 *
 * 10 万 / 100 万节点时逐帧遍历全量 `nodeSprites` 是最大开销（实测 100 万拖动
 * frameNodes ~190ms/帧、drawNodes 遍历 100 万也 ~60ms/帧）。每列精灵按 baseY 升序，
 * 这里二分出可视区间（循环列还要处理取模回绕），只遍历几百个。
 *
 * 例外：专注高亮（重排位置）与整图导出（需要全部节点坐标进 posMap）走全量。
 */
function collectFrameSprites(viewTopY, viewBottomY, focusCompacts, padFactor) {
  const out = [];
  if (S.forceAllSprites) {
    for (const ns of S.nodeSprites) out.push(ns);
    return out;
  }
  /*
   * 专注高亮：只遍历当前高亮节点（按 key 直接索引到精灵），不再遍历全表。
   * 10 万 / 100 万节点时选中一个节点后，鼠标移动 / 高亮刷新每帧只处理关联节点，
   * 不会因为「专注模式走全量」而整帧掉到几 fps。
   */
  if (focusCompacts) {
    S.activeKeys.forEach((k) => {
      const m = /^c(\d+)i(\d+)$/.exec(k);
      if (!m) return;
      const c = COLS[+m[1]];
      const ns = c && c.spriteByIi && c.spriteByIi[+m[2]];
      if (ns) out.push(ns);
    });
    const coreNs = S.nodeSprites[S.nodeSprites.length - 1];
    if (coreNs && coreNs.core && S.activeKeys.has(coreNs.key)) out.push(coreNs);
    return out;
  }
  const listMode = S.CTRL.layoutMode === 'list';
  const pad = (viewBottomY - viewTopY) * (padFactor != null ? padFactor : 1.5);
  const lo = viewTopY - S.BR.top - pad;
  const hi = viewBottomY - S.BR.top + pad;
  const appendRange = (arr, from, to) => {
    for (let i = lowerBoundBaseY(arr, from); i < arr.length; i++) {
      const ns = arr[i];
      if (ns.baseY > to) break;
      out.push(ns);
    }
  };
  for (let ci = 0; ci < S.colSprites.length; ci++) {
    const arr = S.colSprites[ci];
    if (!arr || !arr.length) continue;
    const c = COLS[ci];
    if (!c) continue;
    const off = c.off || 0;
    if (listMode || c.loop === false) {
      appendRange(arr, lo + off, hi + off);
    } else if (!c.autoScroll || S.CTRL.contentMode === 'bounce') {
      // 来回模式 / 行程不足一张卡而静止的列：wy = contentTopPad + baseY - off（不取模、不回绕）
      const padTop = c.contentTopPad || 0;
      appendRange(arr, lo + off - padTop, hi + off - padTop);
    } else {
      // 循环列：baseY ≡ wy + off (mod cycH)，可视带可能跨 0 回绕 → 最多两段
      const cyc = Math.max(1, c.groupH || 1);
      const span = Math.min(cyc - 1, hi - lo);
      let start = (lo + off) % cyc;
      if (start < 0) start += cyc;
      const end = start + span;
      if (end <= cyc) appendRange(arr, start, end);
      else {
        appendRange(arr, start, cyc);
        appendRange(arr, 0, end - cyc);
      }
    }
  }
  // 圆心精灵固定是最后一个（ci=-1，不在 colSprites 里）
  const core = S.nodeSprites[S.nodeSprites.length - 1];
  if (core && core.core) out.push(core);
  return out;
}

export function frameNodes(now, dt) {
  S.posMap = new Map();
  const running = !S.globalPause && !S.globalSearchPause;
  /*
   * 列滚动必须按「时间」推进，而不是每帧固定步长：
   *   固定步长在掉帧时会整段变慢（帧少了位移也少了）→ 一卡一卡；
   *   在高刷屏（120/144Hz）上又会成倍加速。
   * 这里用本帧 dt（已在上层夹到 ≤50ms）换算出该走的位移，保证无论帧率如何，
   * 视觉速度一致、运动平滑。从预热 / 非动画帧调用（没有 dt）时按 60fps 兜底。
   */
  const stepMs = Math.min(50, dt != null && dt > 0 ? dt : (1000 / 60));
  // 专注高亮：只显示关联节点，并按列表重新排布。
  //  - 固定高度：压缩列表在弧段内居中 / 可滚动；
  //  - 全量展开：关联节点从**可视区顶部**开始自上而下排，方便从头逐条看
  const focusActive = S.hasSelection && !!S.CTRL.highlightFocus;
  const focusCompacts = focusActive;
  // 进入专注（仅压缩模式）：记住各列原 offset，并从 0 开始（保证专注列表按可用区居中）
  if (focusCompacts && !S.focusWasActive) {
    COLS.forEach((c) => {
      c.focusSavedOff = c.off;
      c.offAnim = null;
      c.off = 0;
    });
  }
  // 退出专注：恢复原滚动位置，清掉专注布局缓存
  if (!focusCompacts && S.focusWasActive) {
    COLS.forEach((c) => {
      if (c.focusSavedOff != null) c.off = c.focusSavedOff;
      c.offAnim = null;
      c.focusSavedOff = null;
      c.focusMaxOff = 0;
    });
    S.focusLayout = new Map();
    S.focusSig = '';
  }
  S.focusWasActive = focusCompacts;
  if (focusCompacts) {
    /*
     * 专注布局签名：不再每帧对 activeKeys / hiddenCols 排序拼接——
     * 高亮集合大时（10 万 / 100 万节点选中枢纽）那会变成每帧 O(k log k) 的字符串拼接。
     * 改为「选中 + 集合大小 + 关系/选择版本号 + 画板尺寸」等标量。
     */
    const sig = (S.selectedKey || '') + '|' + S.activeKeys.size + '|' + (S.focusRev || 0) +
      '|' + S.hiddenCols.size +
      '|' + Math.round(S.BR.width) + 'x' + Math.round(S.BR.height) +
      '|' + Math.round(S.K * 100) + '|' + (S.CTRL.coreDisplay || '');
    if (sig !== S.focusSig) {
      // 全量展开：点高亮节点后是否先把视图回到「适配全景 + 列头」（大屏默认要）。
      // 页面传 ctrlOptions.focusRefit=false 可关掉：保留用户当前缩放 / 平移，
      // 避免点搜索结果 / 高亮节点时整张图突然缩放 + 跳回顶部（会像「线和节点整体移位」）。
      if (S.CTRL.layoutMode === 'list' && S.CTRL.focusRefit !== false) {
        // 与「重置全景」同一套标准视图：fit 居中；内容超高时顶部锚定到列头
        fitColsZoom();
      }
      S.focusLayout = buildFocusLayout();
      S.focusSig = sig;
      // 固定高度：超出时初始滚到中间；全量展开：从顶部第一条开始看
      const listModeInit = S.CTRL.layoutMode === 'list';
      COLS.forEach((c) => {
        c.off = !listModeInit && c.focusMaxOff > 0 ? c.focusMaxOff / 2 : 0;
      });
    }
  }
  const focusTop = contentTopY();
  const focusBottom = S.usableBottomY != null ? Math.min(S.BR.bottom, S.usableBottomY) : S.BR.bottom;
  // 鼠标停在某个节点卡片上时暂停该列滚动；列间空白 / 列头不暂停
  const hoverMatch = /^c(\d+)i/.exec(S.hoveredKey || '');
  const hoverCi = hoverMatch ? +hoverMatch[1] : -1;
  COLS.forEach((c, ci) => {
    // 列滚动按钮点按的平滑滚动：缓动期间直接写 off，不参与自动滚动
    if (c.offAnim) {
      const a = c.offAnim;
      const t = Math.min(1, (now - a.start) / a.dur);
      const e = 1 - Math.pow(1 - t, 3); // easeOutCubic
      c.off = a.from + (a.to - a.from) * e;
      if (t >= 1) {
        c.off = a.to;
        c.offAnim = null;
        // 循环模式允许缓动越过边界，结束后按视觉等价位置规整
        if (S.CTRL.contentMode !== 'bounce') normalizeOffset(c);
      }
    }
    /*
     * 运行时「能否自动滚动」：行程不足一张卡 → 不自动滚。
     * c.loop 只是构建期判定（`contentH > viewH`），缩放 / 列高 / 视口变化后运行时的
     * 真实行程可能只剩几十像素：这时来回滚动只会在内容带上下口反复露出 / 藏掉同一张卡
     * （节点一闪一闪），而且观感上根本没在「滚动」。这种列保持静止，
     * 仍可用滚轮 / 拖动 / 上下按钮手动查看被裁掉的最后一张。
     */
    const scrollSpan = bounceMaxOff(c);
    c.autoScroll = c.loop !== false && scrollSpan > 0 && scrollSpan >= avgCardHeightK(ci);
    // 来回模式：手动滚过的偏移量按当前行程夹紧（行程变小后不能停在带外）
    if (c.loop !== false && S.CTRL.contentMode === 'bounce' && c.off > scrollSpan) c.off = scrollSpan;
    const nodeHover = hoverCi === ci;
    // 仍保留：手动滚轮/拖动后的 1.6s、全局暂停、搜索暂停、按钮缓动中
    const paused = c.pause || c.drag || nodeHover || c.offAnim || (c.manualUntil && now < c.manualUntil) || !running;
    if (focusCompacts) {
      // 专注列表也自动滚动：只在关联节点超出可用高度（focusMaxOff>0）时跑
      const maxOff = c.focusMaxOff || 0;
      if (maxOff > 0 && !paused && S.CTRL.contentSpeed > 0) {
        const m = S.CTRL.contentMode;
        // 基准速度 22 逻辑 px/s × 列速度 × 全局速度；按本帧时长换算位移
        const cs = (c.speed || 1) * 22 * S.CTRL.contentSpeed * (stepMs / 1000);
        if (!c.dir) c.dir = 1;
        if (m === 'bounce') {
          c.off += c.dir * cs;
          if (c.off >= maxOff) {
            c.off = maxOff;
            c.dir = -1;
          } else if (c.off <= 0) {
            c.off = 0;
            c.dir = 1;
          }
        } else {
          c.dir = m === 'topdown' ? -1 : 1;
          c.off += c.dir * cs;
          if (c.off > maxOff) c.off = 0;
          else if (c.off < 0) c.off = maxOff;
        }
      }
    } else if (c.autoScroll && !paused && S.CTRL.contentSpeed > 0) {
      const m = S.CTRL.contentMode;
      // 与上面专注分支同口径：按本帧时长推进，帧率变化时视觉速度保持一致
      const cs = c.speed * 22 * S.CTRL.contentSpeed * (stepMs / 1000);
      if (m === 'bounce') {
        // 来回跑：不复制节点、不取模，off 只在 [0, 内容超出视口的高度] 内往返
        const maxOff = bounceMaxOff(c);
        if (c.off > maxOff) c.off = maxOff;
        if (!c.dir) c.dir = 1;
        c.off += c.dir * cs;
        if (c.off >= maxOff) {
          c.off = maxOff;
          c.dir = -1;
        } else if (c.off <= 0) {
          c.off = 0;
          c.dir = 1;
        }
      } else {
        // 循环: topdown 节点下移(off 减) / bottomup 节点上移(off 增)
        c.dir = m === 'topdown' ? -1 : 1;
        c.off += c.dir * cs;
        normalizeOffset(c);
      }
    }
  });
  // 当前可视世界范围（含缩放 / 平移 / 搜索占位）：全量展开模式下内容可超出画板，
  // 必须按“看得见的世界矩形”裁剪，不能用画板原始范围，否则平移/缩放后节点会被误判为不可见。
  const viewTopY = toWorldY(0);
  const viewBottomY = toWorldY(S.BR.fullHeight || S.BR.height);
  /*
   * 缩小到 LOD（色块）档时把视口外缓冲从 1.5 屏收到 0.5 屏：
   * 缩小后同屏节点数成倍增长，4 屏缓冲会把每帧要布局 / 建立 posMap 的节点
   * 再放大 4 倍，连线的可见遍历（按 posMap 走）也跟着变慢 ——
   * 表现为「全是色块时拖动仍然卡」。色块档下收窄缓冲对观感几乎没有影响。
   */
  const lodPxNow = nodeLodPx();
  const cardPxNow = ((COLS[0] && COLS[0].cardW) || NW) * S.K * viewS() * (S.searchFit || 1);
  const lodActive = lodPxNow > 0 && cardPxNow < Math.max(lodPxNow, NODE_LOD_READABLE_PX);
  // 连线已细到不可见（drawWires 会整层跳过）时，位置表也不再需要视口外缓冲 —— 收到 0.15 屏
  const wiresSubPixel = 1.2 * S.K * (S.DPR || 1) * viewS() * (S.searchFit || 1) < 0.1;
  // 只布局「可视带 + 缓冲」内的节点（10 万 / 100 万时不再每帧扫全表）
  const frameList = collectFrameSprites(viewTopY, viewBottomY, focusCompacts,
    wiresSubPixel ? 0.15 : (lodActive ? 0.5 : 1.5));
  S.visibleSprites = [];
  for (const ns of frameList) {
    // 单个节点布局抛错（异常数据 / 缺字段）只跳过它自己，不能中断整列排布：
    // 否则该节点之后的卡片停在旧坐标、posMap 缺项，连线看起来就和节点脱开了。
    try {
    let x;
    let y;
    let fade = 1;
    // inView=节点是否在可视区（决定是否绘制）；posMap 只为可见节点建立（list 模式例外）
    let headerBottom = null;
    let inView = true;
    const sp = ns.sp;
    if (ns.core) {
      x = ns.fx;
      y = ns.fy;
      // 「仅节点」模式：校名文案框本身当作圆心节点，尺寸在下方 posMap 里换成文案框
    } else {
      // 专注高亮：不在关联集合里的节点直接跳过（固定高度 / 全量展开一致）；
      // 仅固定高度还需要「不在专注压缩布局里」的二次过滤
      if (focusActive && !S.activeKeys.has(ns.key)) {
        sp.visible = false;
        sp.alpha = 0;
        continue;
      }
      if (focusCompacts && !S.focusLayout.has(ns.key)) {
        sp.visible = false;
        sp.alpha = 0;
        continue;
      }
      const c = COLS[ns.ci];
      let wy;
      // 静态列 / 运行时不自动滚动（行程不足一张卡）的列：静态定位、不取模；
      // 循环模式在行程不足时也按同样起点排布，否则会整列贴到列头以上。
      const staticPos = c.loop === false || !c.autoScroll || S.CTRL.contentMode === 'bounce';
      if (staticPos) {
        // 从「不淡出区」顶端开始；maxOff 也让最后一张落在不淡出区底端
        wy = (c.loop === false ? 0 : (c.contentTopPad || 0)) + ns.baseY - c.off;
      } else {
        // 循环模式：单组节点逐个回绕，任意时刻每个节点只出现一次
        wy = (ns.baseY - c.off) % ns.cycH;
        if (wy < 0) wy += ns.cycH;
      }
      y = S.BR.top + wy;
      const ch = (ns.cardH || 30) * S.K; // 卡片像素高（懒加载纹理不参与尺寸计算）
      // 视口外裁剪 + 顶部完整性：卡片顶点一旦越过「列头下沿 + 缓冲」就整张隐藏，
      // 不允许只露出半张被上边界截断的卡片；靠近边界先淡出，避免硬消失。
      // 全量展开：整列静态排布，不做「丢弃」，只按可视区决定是否绘制；
      // 位置与 posMap 始终完整（否则节点/线会整列消失）。
      // 固定高度（滚动）：节点滚出可视区即不画也不再进 posMap —— 连线端点与节点同进同出，
      // 不会出现「端点悬在屏外 / 线穿过卡片」的长线。
      const listModeNow = S.CTRL.layoutMode === 'list';
      /*
       * ⚠️ 专注高亮（focusCompacts）时不按「原始列表位置」裁剪：
       * 焦点进入时 focusRefit 会把视图重置回顶部，而高亮节点（尤其是点图谱下部节点时）
       * 的原始位置在很深的列表里 —— 若先按旧位置判断，它们会整批被当成「视口外」跳过，
       * 下面的专注布局重排永远没机会执行，表现为「点高亮后一个节点都不显示」。
       * 专注模式下 frameList 只含高亮节点（每组几个），不做这层裁剪也不会有性能问题；
       * 重排后的可见性由下面 applyPending/focus 分支按新的 fy 重新判断（inView）。
       */
      if (listModeNow && !focusCompacts) {
        inView = !(y > viewBottomY || y + ch < viewTopY);
        /*
         * 视口外缓冲带：离当前视口超过 1.5 屏的节点不再求圆弧 x / 建 posMap。
         * 全量展开（10w 节点）时这一步是每帧最大开销 —— 逐节点 circlePos + posMap 对象，
         * 100k 实测要 ~220ms/帧；缓冲带外只做一次 y 比较，滚动到附近再补算。
         * 代价：横跨超过 2.5 屏的长连线在两端都远离视口时不再绘制（看不到，无感）。
         */
        const buf = (viewBottomY - viewTopY) * 1.5;
        if (y + ch < viewTopY - buf || y > viewBottomY + buf) {
          sp.visible = false;
          sp.alpha = 0;
          continue;
        }
      } else if (!focusCompacts) {
        headerBottom = contentTopY();
        /*
         * 固定高度 = 「隐藏节点然后滚动」（自适应铺满可视区）：超出内容带的卡片直接隐藏，
         *   上沿：卡片顶点越过列头下沿即隐藏；
         *   下沿：卡片底边越过内容带下沿即隐藏（y + ch > bottomLimit）——
         *         不能等「整卡滚出」（y > bottomLimit + ch），否则带外（页尾条 / 自定义列高
         *         之下）的那一截卡片仍会露出来。
         * 内容带下沿用 columnBandBottom()（页尾条 / 自定义列高已计入）；
         * 底部工具条是浮层，内容铺到它下面 —— 不取 usableBottomY，否则列底会空出一截。
         */
        const bottomLimit = columnBandBottom(); // 自适应内容带下沿（弧已居中覆盖整条带）
        if (y < headerBottom || y + ch > bottomLimit) {
          sp.visible = false;
          sp.alpha = 0;
          continue;
        }
      }
      const p = circlePos(ns.ci, y + ch / 2); // 用卡片垂直中心贴合真圆，消除上下半张卡的采样错位
      const cardW = (ns.cardW || NW) * S.K;
      x = nodeXOf(ns.ci, cardW, p.x, (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * S.K);
      fade = p.fade;
      // 极低倍率（走 LOD 色块）：卡片只有几像素，弧线端点淡出会让整列只露出 1~2 行，
      // 看起来「节点没显示」。此时关掉淡出，把列内容整段画出来；放大 / 关 LOD 后恢复。
      {
        const lodPx = nodeLodPx();
        if (lodPx > 0 && (ns.cardW || NW) * S.K * viewS() * (S.searchFit || 1) < lodPx) fade = 1;
      }
      // 列头下沿淡入只用于「固定高度滚动」；全量展开时第一行正好从列头下沿开始，
      // 再按这个区间衰减会把它算成 alpha=0（整行消失），所以 list 模式不衰减。
      // 固定高度：内容带本身就是弧的纵向范围，端点处仍要完整显示 → 不按弧端点淡出，
      // 只在上下带口各叠加 26px 淡入 / 淡出（与「越过带口即隐藏」精确衔接，不会突然出现 / 消失）。
      if (!focusCompacts && headerBottom != null && S.CTRL.layoutMode !== 'list') {
        fade = 1;
        const fz = Math.min(ch, 26 * S.K);
        if (y < headerBottom + fz) fade *= Math.max(0, (y - headerBottom) / fz);
        const bandBottom = columnBandBottom();
        if (y + ch > bandBottom - fz) fade *= Math.max(0, (bandBottom - y - ch) / fz);
      }
    }
    // 圆心隐藏（coreDisplay='none'）：整块不占位，精灵不画、不进 posMap
    // → 圆心连线 / 端口 / 命中 / 鸟瞰图色块一并消失
    if (ns.core && S.CTRL.coreDisplay === 'none') {
      ns.sp.visible = false;
      ns.sp.alpha = 0;
      continue;
    }
    // 列内拖动换序：记录未位移的槽中心；被拖卡跟随指针，其余节点按让位动画平移一格
    if (!ns.core) {
      const ch = (ns.cardH || 30) * S.K;
      ns.slotY = y + ch / 2;
      const dn = S.dragNode;
      if (dn && dn.ci === ns.ci) {
        if (dn.key === ns.key) {
          y = dn.pointerY - dn.grabDy;
          fade = 1;
        } else {
          y += dragShiftEased(ns.ii, dn);
        }
        // 位置变了要**重新沿圆弧求 x**：否则被拖 / 让位的卡片只是竖直平移，
        // 会脱离弧线（看起来被「拉直」、和同列其它卡片不成弧）。纹理尺寸不变，
        // 所以圆角与长宽比保持原样，只改落点。
        const ch2 = (ns.cardH || 30) * S.K;
        const p2 = circlePos(ns.ci, y + ch2 / 2);
        const cardW2 = (ns.cardW || NW) * S.K;
        x = nodeXOf(ns.ci, cardW2, p2.x, (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * S.K);
      }
    }
    // 「专注」模式：关联节点排成同间距列表；放得下居中，放不下按 c.off 滚动，
    // 超出可用区的卡片由上下边缘淡出（蒙版）隐藏。非关联节点不进入 posMap。
    let hiddenByFocus = false;
    if (focusCompacts) {
      if (ns.core) {
        hiddenByFocus = !S.activeKeys.has('core:0');
      } else {
        const lay = S.focusLayout.get(ns.key);
        if (!lay) {
          hiddenByFocus = true;
        } else {
          const ch = (ns.cardH || 30) * S.K;
          const cardW = (ns.cardW || NW) * S.K;
          const off = COLS[ns.ci].off || 0;
          // 布局坐标异常时退回节点原位置，避免整列被 NaN 弄成不可见
          const fy = Number.isFinite(lay.y) ? lay.y - off : (Number.isFinite(ns.sp.y) ? ns.sp.y : y);
          const p = circlePos(ns.ci, fy + ch / 2);
          x = nodeXOf(ns.ci, cardW, p.x, (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * S.K);
          y = fy;
          if (S.CTRL.layoutMode === 'list') {
            // 全量展开：不做「专注可用区」边缘蒙版（那是固定高度的遮罩口径），
            // 由 list 模式的视口裁剪决定是否绘制；否则列表下溢部分会被整批淡成 0，
            // 只剩连线/端口画在静态兜底坐标上，看起来“关联节点不显示”
            fade = p.fade;
            // ⚠️ inView 是在专注布局覆盖 y **之前**按原列表位置算的：
            // 原位置在视口外的关联节点（如列表第 13 个）会被误判不可见。
            // 专注重排后要按新的 y 重新判断。
            inView = !(fy > viewBottomY || fy + ch < viewTopY);
          } else {
            const edgeTop = Math.min(1, Math.max(0, (fy + ch - focusTop) / (36 * S.K)));
            const edgeBottom = Math.min(1, Math.max(0, (focusBottom - fy) / (36 * S.K)));
            fade = Math.min(p.fade, edgeTop, edgeBottom);
          }
        }
      }
    }
    if (hiddenByFocus) {
      sp.x = x;
      sp.y = y;
      sp.visible = false;
      sp.alpha = 0;
      continue; // 不进入 posMap：与它们相连的线一并消失，也不可命中
    }
    sp.x = x;
    sp.y = y;
    // 被拖动的卡片直接跟手（不参与者位缓动），否则会「拖不动」的拖影感
    if (S.dragNode && S.dragNode.key === ns.key) {
      sp.x = x;
      sp.y = y;
    }
    // 选中聚焦 + 搜索「只亮匹配」模式：不匹配的节点淡出；keep 模式搜索不淡化
    ns.dim = (S.hasSelection && !S.activeKeys.has(ns.key)) ||
      (S.CTRL.searchHighlight === 'focus' && S.hitKeys.size > 0 && !S.hitKeys.has(ns.key));
    // 搜索命中边框只在「只亮匹配」模式画；默认「不淡化」搜索时不改动画布，选了节点才高亮
    ns.hot = (S.CTRL.searchHighlight === 'focus' && S.hitKeys.has(ns.key)) ||
      (S.hasSelection && ns.key === S.selectedKey);
    sp.alpha = inView ? fade * (ns.dim ? 0.16 : 1) : 0;
    // 完全靠 alpha 渐隐淡出；图例隐藏的列整列不显示（也不可命中）
    sp.visible = inView && fade > 0.01 && !S.hiddenCols.has(ns.ci);
    if (sp.visible) S.visibleSprites.push(ns);
    if (!S.posMap.has(ns.key)) S.posMap.set(ns.key, []);
    const cs = ns.core ? 1.3 : 1;
    // 卡片尺寸直接用节点上的逻辑宽高（懒加载纹理没有 tex 也能建索引 / 画连线）
    const cardW = ns.core ? 118 : (ns.cardW || NW);
    const cardH = ns.core ? 118 : (ns.cardH || 30);
    // 「仅节点」模式：圆心尺寸取自校名文案框，端口贴在文案框右缘；
    // 其余模式端口用 corePortRadius()，落在轨道外圈之外，不压校徽 / 钢轨。
    const titleCore = !!ns.core && S.CTRL.coreDisplay === 'title';
    const tb = titleCore ? coreTitleBox() : null;
    // 用缓动后的实际位置建索引，连线 / 命中随动画同步移动
    S.posMap.get(ns.key).push({
      x: sp.x,
      y: sp.y,
      fade,
      core: !!ns.core,
      portR: ns.core && !titleCore ? corePortRadius() : null,
      w: tb ? tb.w : cardW * cs * S.K,
      h: tb ? tb.h : cardH * cs * S.K,
      shape: ns.core ? 'pill' : spriteShape(ns)
    });
    } catch (e) {
      ns.sp.visible = false;
      sp.alpha = 0;
      if (!S.frameErrorLogged) {
        S.frameErrorLogged = true;
        if (typeof console !== 'undefined' && console.error) console.error('[radialGraph] frameNodes error', ns.key, e);
      }
    }
  }
}

/**
 * 节点卡片的 x。
 * - 有轨道：贴合轨道线（弧线 x + 节点间距）；
 * - 三列轨道 = 无：不再占轨道间距，但仍**沿圆弧度**排（x 随 y 变化），
 *   只是把整列横向平移，使列头下方的**中点**按 左缘 / 中线 / 右缘 对齐
 *   （`S.CTRL.nodeAlign`，默认居中）。列头隐藏或首帧没有宽度时退回轨道口径。
 */
/**
 * 节点在小地图里的静态世界坐标（不叠加滚动 offset / 不取模）：
 * 每个节点只排一次，从列头下方依次向下，鸟瞰图用它展示“全部节点”。
 */
export function nodeWorldPos(ns) {
  const K = S.K;
  if (ns.core) return { x: ns.fx, y: ns.fy, w: 118 * K * 1.3, h: 118 * K * 1.3, core: true };
  const c = COLS[ns.ci];
  const base = c && c.loop !== false ? (c.contentTopPad || 0) + ns.baseY : ns.baseY;
  const y = S.BR.top + base;
  const ch = (ns.cardH || 30) * K;
  const cardW = (ns.cardW || NW) * K;
  const p = circlePos(ns.ci, y + ch / 2);
  const x = nodeXOf(ns.ci, cardW, p.x, (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * K);
  return { x, y, w: cardW, h: ch };
}

function nodeXOf(ci, cardW, arcX, gapK) {
  if (S.CTRL.colTrackMode !== 'none') return arcX + gapK;
  // headRects 由 drawLabels 每帧写入，不受 buildLabels 重建 colHeads 影响
  const head = S.headRects[ci];
  if (!head || head.w == null) return arcX + gapK;
  const g = layerGeom(ci);
  const midX = g.cx + g.Rx; // 弧线中点 x（a=0）
  const align = S.CTRL.nodeAlign || 'center';
  const target = align === 'left'
    ? head.x
    : align === 'right'
      ? head.x + head.w - cardW
      : head.x + (head.w - cardW) / 2;
  return arcX + (target - midX); // 保持弧线形状，只整体平移
}

/** 取某个节点在可视区中最靠近中部的一份位置（循环节点有多份）。 */
/** 该 key 是否属于被图例隐藏的列（hiddenCols 只保留位置，不再参与端口 / 连线 / 命中） */
function isHiddenColKey(key) {
  if (!key || key.indexOf('core') === 0) return false;
  const m = /^c(\d+)i\d+$/.exec(key);
  return !!m && S.hiddenCols.has(+m[1]);
}

export function visiblePos(key) {
  if (isHiddenColKey(key)) return null;
  const arr = S.posMap.get(key);
  if (!arr) return null;
  const mid = (S.BR.top + S.BR.bottom) / 2;
  let best = null;
  let bd = 1e9;
  for (const p of arr) {
    // 阈值降到 0.02：配合连线端点缓冲，线条淡出到接近透明才彻底消失，不会中途硬断
    if (p.fade < 0.02) continue;
    const d = Math.abs(p.y - mid);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

/** 某节点在给定侧的端口坐标（世界坐标）；不可见返回 null。 */
export function portPosOf(key, side) {
  const p = visiblePos(key);
  if (!p) return null;
  return portPoint(p, key, side);
}

/** 某列的下一个**可见**列下标；圆心 → 第一个可见列。没有则 -1（不允许跨级）。 */
export function nextVisibleColOf(key) {
  if (!key) return -1;
  if (key.indexOf('core') === 0) {
    for (let i = 0; i < COLS.length; i++) if (!S.hiddenCols.has(i)) return i;
    return -1;
  }
  const m = /^c(\d+)i(\d+)$/.exec(key);
  if (!m) return -1;
  const next = +m[1] + 1;
  return next < COLS.length && !S.hiddenCols.has(next) ? next : -1;
}

/** 某列的上一个**可见**列下标（右侧往左连时用）。圆心没有前一级。 */
export function prevVisibleColOf(key) {
  if (!key || key.indexOf('core') === 0) return -1;
  const m = /^c([0-9]+)i[0-9]+$/.exec(key);
  if (!m) return -1;
  // 跳过图例隐藏的列，取最近的上一个可见列
  for (let i = +m[1] - 1; i >= 0; i -= 1) {
    if (!S.hiddenCols.has(i)) return i;
  }
  return -1;
}

/** 是否同时允许左→右 + 右→左（默认仅左→右）。 */
export function wireModeBoth() {
  return S.CTRL.wireDirection === 'both';
}

/** 一条关系是否右→左（圆心连线永远左→右）。关系上带 dir；旧数据按列号推断。 */
export function wireRtl(r) {
  if (!r || r.kind === 'core') return false;
  if (r.dir) return r.dir === 'rtl';
  const ma = /^c([0-9]+)i/.exec(r.a);
  const mb = /^c([0-9]+)i/.exec(r.b);
  return !!(ma && mb && +ma[1] > +mb[1]);
}

/**
 * 某节点某条边能否作为拖拽源：
 *   ltr 模式：只有右缘（连下一列）；
 *   both 模式：右缘→下一列（ltr），左缘→上一列（rtl）。
 * 圆心始终从右缘出线连首列。
 */
export function wireCanStartEdge(key, edge) {
  if (!key) return false;
  // 任意图：可见节点的左右缘都可作为拖拽源（圆心仅右缘）
  if (key.indexOf('core') === 0) return edge === 'right';
  return edge === 'right' || edge === 'left';
}

/**
 * 某节点某条边能否作为被连接的目标端口。
 * 任意图下目标可以是任意可见节点，左右缘都可接收。
 */
export function wireCanTargetEdge(key, edge) {
  if (!key || key.indexOf('core') === 0) return false;
  return edge === 'left' || edge === 'right';
}

/** 某列当前在 posMap 中的节点 key 列表。 */
export function keysOfCol(ci) {
  const out = [];
  S.posMap.forEach((arr, k) => {
    const m = /^c(\d+)i(\d+)$/.exec(k);
    if (m && +m[1] === ci) out.push(k);
  });
  return out;
}

/** 三次贝塞尔取点（流光点用）。 */

/** 连线所属列：取源端 c{ci}i{ii}；圆心连线取目标列的列号。 */
function relColumn(r) {
  let m = /^c(\d+)i\d+$/.exec(r.a);
  if (!m) m = /^c(\d+)i\d+$/.exec(r.b);
  return m ? +m[1] : 0;
}

/** 节点所属列的主题色（圆心用核心蓝）。 */
function nodeThemeColor(key) {
  if (!key || key.indexOf('core') === 0) return 0x2f6fe4;
  const m = /^c(\d+)i/.exec(key);
  return m ? columnAt(S.THEME, +m[1]).dot : 0x2f6fe4;
}

/**
 * 端口坐标：卡片左/右边框的垂直中点。
 * 卡片纹理的描边内缩 1 逻辑 px，悬停时卡片整体放大 1.05（以中心为基准），
 * 端口按同样倍数贴回边框，保证圆点始终压在边框线中点而不是浮在卡片外。
 */
export function portPoint(pos, key, side) {
  // 圆心：右侧水平线；端口半径由 corePortRadius() 给出（轨道外圈之外）。
  // 「仅节点」模式没有轨道，portR 为空，退回校名文案框右缘。
  if (pos.core) return [pos.x + (pos.portR != null ? pos.portR : pos.w / 2), pos.y];
  const grow = key === S.hoveredKey ? 1.05 : 1;
  const w = pos.w * grow;
  const cx = pos.x + pos.w / 2;
  const cy = pos.y + pos.h / 2;
  const inset = 1 * grow * S.K;
  // 上下端口：同列 / 近垂直连线用（取卡片上缘中点 / 下缘中点）
  if (side === 'top' || side === 'bottom') {
    const hh = pos.h * grow;
    const y = side === 'top' ? cy - hh / 2 + inset : cy + hh / 2 - inset;
    return [cx, y];
  }
  /*
   * side：'left'/'right' 显式取边；'s' 源端（默认右缘）、't' 目标端（默认左缘）。
   * 圆心端口永远在右侧（圆心→首列）。
   */
  const wantRight = side === 'right' || side === 's';
  // 形状边缘：irregular 的右缘是一条斜线，端口贴斜线（取卡片中线高度）而不是矩形右边
  const hh = pos.h * grow;
  const edge = nodeEdgeX(pos.shape || 'pill', w, hh, hh / 2, wantRight ? 'right' : 'left');
  const x0 = cx - w / 2;
  return [wantRight ? x0 + edge - inset : x0 + edge + inset, cy];
}

/** 端口缓存：连线绘制时收集源/目标端口，节点绘制完后再画在最上层。 */
const wirePorts = new Map();
function addPort(key, role, x, y, color, alpha) {
  const pk = key + '|' + role;
  const old = wirePorts.get(pk);
  if (old) {
    old.alpha = Math.max(old.alpha, alpha);
    return;
  }
  wirePorts.set(pk, { x, y, color, alpha });
}

/**
 * 节点关系连线（贝塞尔）：
 * - 默认深蓝、比原来更实；
 * - 「动态」= 按当前列的主题色着色（红/金/蓝），圆心连线用核心蓝；
 * - 选中节点时，直连线最强、二跳关联线次之、其余淡出；
 * - 可选「流光点」：光晕 + 实心点沿连线游走。
 */
/**
 * 画线用的端点：**只认本帧真实位置（posMap）**。
 *
 * 不再用「静态世界坐标」兜底：全量展开的专注列表会重排位置，节点重建未落位时
 * 静态坐标和卡片也对不上，兜底会把线画到空处 —— 表现就是「线和节点脱离」。
 * 节点被视口裁剪时 posMap 里仍有它的真实坐标（list 模式例外保留），
 * 线自然和卡片同进同出；确实没有位置的节点（隐藏列 / 专注排除 / 滤波掉）直接画不出线。
 */
function endpointOf(key) {
  if (isHiddenColKey(key)) return null; // 隐藏列不画
  // 专注高亮：不关联节点的连线 / 端点（端口）一并隐藏
  const focusActive = S.hasSelection && !!S.CTRL.highlightFocus;
  if (focusActive && !S.activeKeys.has(key)) return null;
  return visiblePos(key);
}

/**
 * 连线路径参数：原「直-曲-直」S 形 + 「连线曲线」设置的两点扩展。
 * 默认（X=1、Y=0）与旧版逐像素一致：两端各一段水平直线，中间三次贝塞尔。
 * X 倍率缩放两个控制点的弯曲拉距；Y 倍率叠加纵向偏移——Y 非 0 时改成单条
 * 贝塞尔（保留水平直线段会让直线与斜切控制点之间出现折角）。
 * 两个控制点的拉距之和不超过两端间距，避免交叉自交。
 */
export function wireCtrl(x1, y1, x2, y2) {
  const K = S.K;
  /*
   * dir = 1 左→右 / -1 右→左：控制点始终向「对方」方向拉，
   * 所以 rtl 时得到的是同一条 S 形曲线的水平镜像（默认 ltr 几何与旧版完全一致）。
   */
  const dir = x2 >= x1 ? 1 : -1;
  const dx = Math.abs(x2 - x1);
  // 原实现参数（默认值必须还原旧版几何，不要改成 adx）
  const cd = Math.min(70 * K, Math.max(5 * K, dx * 0.35));
  // 端部直线长度：短、且不超过总跨度 1/4，列距很小时自动缩到 0
  const L = Math.max(0, Math.min(28 * K, dx * 0.12, dx / 4));
  const xa = x1 + dir * L;
  const xb = x2 - dir * L;
  const gap = Math.max(0, (xb - xa) * dir);
  const c = Math.max(0, Math.min(cd, gap / 2));
  // 「连线曲线」设置：两个控制点的拉距倍率（X）与纵向偏移倍率（Y），默认 1 / 0
  const m1 = Math.max(0, S.CTRL.wireCurveX1 != null ? S.CTRL.wireCurveX1 : 1);
  const m2 = Math.max(0, S.CTRL.wireCurveX2 != null ? S.CTRL.wireCurveX2 : 1);
  let c1 = c * m1;
  let c2 = c * m2;
  if (c1 + c2 > gap * 0.98 && c1 + c2 > 0) {
    const s = (gap * 0.98) / (c1 + c2);
    c1 *= s;
    c2 *= s;
  }
  const my1 = S.CTRL.wireCurveY1 || 0;
  const my2 = S.CTRL.wireCurveY2 || 0;
  // Y 偏移沿用「端部直线 + 弯曲拉距」作为基准长度（与 X 倍率解耦，±1 ≈ 45°）
  const baseY = L + c;
  return {
    lead: my1 === 0 && my2 === 0,
    ax: xa,
    ay: y1,
    bx: xb,
    by: y2,
    c1x: xa + dir * c1,
    c1y: y1 + my1 * baseY,
    c2x: xb - dir * c2,
    c2y: y2 + my2 * baseY
  };
}

/** 按 wireCtrl 的结果落一条路径（默认「直-曲-直」/ 调了 Y 后单条贝塞尔）。 */
function traceWirePath(ctx, w, x1, y1, x2, y2) {
  ctx.moveTo(x1, y1);
  if (w.lead) {
    ctx.lineTo(w.ax, w.ay); // 左端水平直线
    ctx.bezierCurveTo(w.c1x, w.c1y, w.c2x, w.c2y, w.bx, w.by); // S 形过渡
    ctx.lineTo(x2, y2); // 右端水平直线
  } else {
    ctx.bezierCurveTo(w.c1x, w.c1y, w.c2x, w.c2y, x2, y2);
  }
}

/** 沿连线路径取点，t∈[0,1]；供流光点 / 命中采样共用。 */
export function wirePointAt(x1, y1, x2, y2, t) {
  const w = wireCtrl(x1, y1, x2, y2);
  const u = Math.max(0, Math.min(1, t));
  if (w.lead) {
    // 与旧版一致的三段参数化（直-曲-直），流光点速度分布不变
    const len1 = Math.abs(w.ax - x1);
    const len2 = Math.abs(w.bx - w.ax) * 0.6 + (len1 || 1);
    const len3 = Math.abs(x2 - w.bx);
    const total = len1 + len2 + len3 || 1;
    const d = u * total;
    if (d <= len1) {
      const k = len1 ? d / len1 : 0;
      return [x1 + (w.ax - x1) * k, y1];
    }
    if (d <= len1 + len2) {
      const v = len2 ? (d - len1) / len2 : 1;
      const mt = 1 - v;
      const A = mt * mt * mt;
      const B = 3 * mt * mt * v;
      const C = 3 * mt * v * v;
      const D = v * v * v;
      return [
        A * w.ax + B * w.c1x + C * w.c2x + D * w.bx,
        A * w.ay + B * w.c1y + C * w.c2y + D * w.by
      ];
    }
    const k = len3 ? (d - len1 - len2) / len3 : 1;
    return [w.bx + (x2 - w.bx) * k, y2];
  }
  const mt = 1 - u;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * u;
  const cc = 3 * mt * u * u;
  const dd = u * u * u;
  return [
    a * x1 + b * w.c1x + cc * w.c2x + dd * x2,
    a * y1 + b * w.c1y + cc * w.c2y + dd * y2
  ];
}

/**
 * 一条连线的纯绘制模型 —— canvas 逐帧绘制与整图 SVG 导出共用同一份端点 / 控制点 /
 * 颜色 / 线宽 / 透明度 / 箭头，避免两处公式漂移。
 *
 * 返回 null = 这条线不该画（端点缺失 / 隐藏列 / 淡到看不见）。
 */
/**
 * 连线的视觉端点（绘制 / 命中 / 端口共用）：
 *   ltr：r.a（左列）作为源、r.b（右列）作为目标；源取右缘、目标取左缘。
 *   rtl：r.b（右列）作为源、r.a（左列）作为目标；源取左缘、目标取右缘。
 *   圆心连线（kind=core）永远 ltr：圆心→首列。
 * 数据里的 relNext 方向不变，只有视觉方向反转。
 */
export function wireEnds(r) {
  const rtl = wireRtl(r);
  // 关系按「源 → 目标」存放：ltr 左→右，rtl 右→左；圆心永远 ltr
  const srcKey = r.a;
  const dstKey = r.b;
  const a = endpointOf(srcKey);
  const b = endpointOf(dstKey);
  if (!a || !b) return null;
  // 端点侧：**只有同列连线**走上下端口（列内边），其余一律左右缘（跨列绝不因上下错位改用上下端口）。
  // 同列判定用构建期存好的列号（r.ciA/r.ciB），这里不再每帧对 key 做正则解析。
  let s1;
  let s2;
  const sameCol = r.ciA != null && r.ciA >= 0 && r.ciA === r.ciB;
  if (!a.core && !b.core && sameCol) {
    const aAbove = (a.y + a.h / 2) <= (b.y + b.h / 2);
    s1 = aAbove ? 'bottom' : 'top';
    s2 = aAbove ? 'top' : 'bottom';
  } else {
    s1 = rtl ? 'left' : 'right';
    s2 = rtl ? 'right' : 'left';
  }
  const [x1, y1] = portPoint(a, srcKey, s1);
  const [x2, y2] = portPoint(b, dstKey, s2);
  return { rtl, srcKey, dstKey, a, b, x1, y1, x2, y2 };
}

export function wirePaintModel(r) {
  if (!S.OPTIONS.showWires || !S.CTRL.wireVisible) return null;
  const ends = wireEnds(r);
  if (!ends) return null;
  const { a, b, srcKey, dstKey, x1, y1, x2, y2 } = ends;
  // 高亮哪些边由 interaction 按「相邻 / 全关联」模式算好（S.activeRels）
  const direct = S.hasSelection && S.activeRels.has(r.a + '>' + r.b);
  // 搜索「只亮匹配」模式：所有连线一并降透明度
  const searchDim = S.CTRL.searchHighlight === 'focus' && S.hitKeys.size > 0;
  const dim = searchDim || (S.hasSelection && !direct);
  // 动态配色 = 视觉源端所在列主题色；圆心连线用核心蓝
  const themeColor = r.kind === 'core' ? S.THEME.wire.core : nodeThemeColor(srcKey);
  const stroke = S.CTRL.wireColor === 'dynamic'
    ? col(themeColor, dim ? 0.1 : 1)
    : col(direct ? S.THEME.wire.direct : S.THEME.wire.base, dim ? 0.08 : 1);
  // 端点缓冲系数：连线 / 端口共用同一个值（卡片→线→端口 一起退场）
  const alpha = Math.min(1, a.fade) * Math.min(1, b.fade);
  if (alpha < 0.02) return null;
  const ctrl = wireCtrl(x1, y1, x2, y2);
  const width = Math.max(0.75, (direct ? 2.4 : 1.2) * S.K);
  // 方向箭头：沿末端切线指向目标（默认控制点同高 → 水平）。箭头与线相切。
  let arrow = null;
  if (S.CTRL.wireArrow) {
    // 末端切线方向（控制点 2 与终点重合时退化，退回整条线的方向）
    let ux = x2 - ctrl.c2x;
    let uy = y2 - ctrl.c2y;
    let ul = Math.hypot(ux, uy);
    if (ul < 1e-6) {
      ux = x2 - x1;
      uy = y2 - y1;
      ul = Math.hypot(ux, uy) || 1;
    }
    ux /= ul;
    uy /= ul;
    const len = (direct ? 10 : 8) * S.K;
    const spread = 0.5;
    const cs = Math.cos(spread);
    const sn = Math.sin(spread);
    const tx = x2 - ux * 1.2 * S.K; // 尖端贴端口，留 1.2K 不压圆点中心
    const ty = y2 - uy * 1.2 * S.K;
    arrow = {
      points: [
        [tx + (-ux * cs - uy * sn) * len, ty + (-uy * cs + ux * sn) * len],
        [tx, ty],
        [tx + (-ux * cs + uy * sn) * len, ty + (-uy * cs - ux * sn) * len]
      ],
      width: Math.max(0.75, (direct ? 2.2 : 1.2) * S.K)
    };
  }
  return { r, a, b, srcKey, dstKey, x1, y1, x2, y2, ctrl, stroke, width, alpha, arrow, direct, dim, searchDim, themeColor };
}

/**
 * 卡片 / 连线 / 端口的统一绘制裁剪区：列头下沿以下 + 可视世界宽度并集。
 * 三者必须用同一块区域 —— 只裁卡片不裁线，节点在列头裁剪带里就会「线在、卡片没了」。
 */
function contentClip(ctx, topLift = 0) {
  // topLift：把上沿再往上放宽的世界像素数 —— 仅用于悬停卡片（放大 1.05x + 外阴影）
  // 让它的顶边 / 阴影能浮出列头下沿，而不是被硬裁成一条直边。
  const clipTop = contentTopY() - topLift;
  const clipX0 = Math.min(toWorldX(0), S.BR.left - S.BR.width * 4);
  const clipX1 = Math.max(toWorldX(S.BR.width), S.BR.left + S.BR.width * 5);
  /*
   * 下沿不能写死（原来固定 1e7 世界像素）：100 万节点时每列内容高度
   * = 节点数 × 卡片步长 × K，可达 1.5e7 世界像素，固定 1e7 会把内容下部整段裁掉 ——
   * 鸟瞰图上明明有色块，主画布拖到那里却一片空白（节点 / 连线一起消失）。
   * 取「实际内容下沿」与「当前视口下沿」的较大者，再留缓冲。
   */
  const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
  let contentBottom = clipTop;
  for (let i = 0; i < COLS.length; i += 1) {
    const c = COLS[i];
    if (!c) continue;
    // 全量展开：节点从 CONTENT_Y0 静态堆叠；固定高度：从列内容顶边（contentTopPad）起
    const bottom = S.CTRL.layoutMode === 'list'
      ? (S.CONTENT_Y0 || 0) + (c.groupH || 0)
      : S.BR.top + (c.contentTopPad || 0) + (c.groupH || 0);
    if (bottom > contentBottom) contentBottom = bottom;
  }
  const clipBottom = Math.max(contentBottom, viewBottom) + 1000 * S.K;
  ctx.save();
  ctx.beginPath();
  ctx.rect(clipX0, clipTop, clipX1 - clipX0, clipBottom - clipTop);
  ctx.clip();
}

export function drawWires(now) {
  wirePorts.clear();
  S.wireDeleteRects = []; // 每帧重建连线中点的「取消」按钮命中区
  if (!S.OPTIONS.showWires || !S.CTRL.wireVisible) return;
  /*
   * 极低倍率（缩到最小）：连线线宽在设备像素上不足 0.1px，实际肉眼不可见，
   * 但每帧仍要逐条计算贝塞尔 / 箭头 / 端口 —— 这是「缩到最小拖动卡」的主因之一。
   * 整层直接跳过（LOD 色块节点照常画），放大到可辨认倍率后自动恢复。
   */
  const devScaleW = (S.DPR || 1) * viewS() * (S.searchFit || 1);
  if (1.2 * S.K * devScaleW < 0.1) return;
  contentClip(S.ctx); // 与卡片同一裁剪区：列头带里不画线、不画端口
  /*
   * 局部坐标绘制（float32 精度问题）：内容世界坐标可达千万级
   * （压测每列 10 万节点 × ~160px ≈ 1600 万像素高），而 canvas 内部的变换矩阵和
   * 路径坐标都是 float32 —— 在这种量级下 1~2px 的描边会因量化而整条消失、
   * 小圆点 / 箭头被压扁变形，且只在图谱靠下的位置出现（鸟瞰图单独画所以正常）。
   * 把绘制原点平移到当前视口左上角附近，传给 canvas 的坐标都变成小数值即可恢复精度。
   * 裁剪已按世界坐标生效（clip 不带 transform），平移不影响它；
   * 这里不单独 save —— 函数末尾 finally 的 restore 会把变换连同裁剪一起还原。
   */
  const LOX = Math.floor(toWorldX(0));
  const LOY = Math.floor(toWorldY(0));
  {
    const m0 = S.ctx.getTransform();
    S.ctx.setTransform(m0.a, m0.b, m0.c, m0.d,
      m0.e + m0.a * LOX + m0.c * LOY, m0.f + m0.b * LOX + m0.d * LOY);
  }
  try {
  const t = now || performance.now();
  const dynamic = S.CTRL.wireColor === 'dynamic';
  const flow = !!S.CTRL.wireFlow;
  const PI2 = Math.PI * 2;
  /*
   * 视口纵向裁剪：全量展开（list）时 posMap 保留全部节点（连线端点要能落到视口外），
   * 不裁的话 500 节点会逐帧把上千条看不见的连线全画一遍。
   * 只有「两端都在视口同一侧之外」才整条跳过 —— 一端在上的长线仍会穿过视口，必须画。
   */
  const viewTop = toWorldY(0);
  const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
  const viewPad = 200 * S.K; // 兼顾「连线曲线」的纵向控制点偏移，别把弯进视口的线裁掉
  /*
   * 批量绘制：同色 / 同宽 / 同透明度的连线合并进一条 Path2D，最后一次性 stroke。
   * 500 节点一屏几百条线，逐条 beginPath+stroke = 几百次栅格化调用（实测每帧 ~650 次），
   * 节点越多拖动越迟滞；合并后通常只剩「每列一种颜色」几次调用。
   * 透明度按 0.05 量化分组：视觉上分辨不出，但能让端点缓冲期的不同 fade 落进同一批。
   */
  const lineBatches = new Map();
  const arrowBatches = new Map();
  const dotBatches = new Map();
  const xHits = [];
  const pathFor = (map, key, extra) => {
    let b = map.get(key);
    if (!b) {
      b = { path: new Path2D() };
      Object.assign(b, extra);
      map.set(key, b);
    }
    return b.path;
  };
  const qA = v => Math.round(v * 20) / 20;
  /*
   * LOD / 缩小档抽样：可见连线可达几千条，逐条算贝塞尔控制点 / 箭头 / 端口是帧率大头。
   * 按关系 id（构建顺序，稳定）取模抽样：图案固定、不随平移闪动，密度观感基本不变。
   */
  const wStep = (() => {
    const n = (S.visibleSprites || []).length;
    return n > 2500 ? Math.ceil(n / 2500) : 1;
  })();
  forEachVisibleRelation((r, ri) => {
    if (wStep > 1 && r.id != null && (r.id % wStep) !== 0) return;
    const pa = visiblePos(r.a);
    const pb = visiblePos(r.b);
    if (pa && pb) {
      const aBottom = pa.y + (pa.h || 0);
      const bBottom = pb.y + (pb.h || 0);
      if ((aBottom < viewTop - viewPad && bBottom < viewTop - viewPad) ||
        (pa.y > viewBottom + viewPad && pb.y > viewBottom + viewPad)) return;
    }
    const wm = wirePaintModel(r);
    if (!wm) return;
    const { a, b, srcKey, dstKey, stroke, width, alpha: wf, direct, dim, searchDim, themeColor } = wm;
    // 世界坐标 → 局部绘制坐标（见函数开头的 float32 精度说明）
    const x1 = wm.x1 - LOX;
    const y1 = wm.y1 - LOY;
    const x2 = wm.x2 - LOX;
    const y2 = wm.y2 - LOY;
    const pc = {
      lead: wm.ctrl.lead,
      ax: wm.ctrl.ax - LOX, ay: wm.ctrl.ay - LOY,
      bx: wm.ctrl.bx - LOX, by: wm.ctrl.by - LOY,
      c1x: wm.ctrl.c1x - LOX, c1y: wm.ctrl.c1y - LOY,
      c2x: wm.ctrl.c2x - LOX, c2y: wm.ctrl.c2y - LOY
    };
    // 源端口 / 目标端口：所有连线从源端口出、进目标端口（同一节点同角色共用一个圆点）。
    // 端口亮度跟随节点：淡化节点端口为 0.15；但 hover 会恢复节点高亮，此时端口必须同步提亮，
    // 避免出现“节点已高亮、端口仍淡化”的层级错觉。
    const nodeA = key => ((S.hasSelection && !S.activeKeys.has(key)) ||
      (searchDim && !S.hitKeys.has(key)) ? 0.15 : 1);
    const ea = Math.min(1, a.fade);
    const eb = Math.min(1, b.fade);
    // 端口透明度 = 原有高亮/淡化规则 × 缓冲系数（不再是满亮 1）
    const srcA = (srcKey === S.hoveredKey ? 1 : nodeA(srcKey)) * ea;
    const dstA = (dstKey === S.hoveredKey ? 1 : nodeA(dstKey)) * eb;
    addPort(srcKey, 's', x1, y1, nodeThemeColor(srcKey), srcA);
    addPort(dstKey, 't', x2, y2, nodeThemeColor(dstKey), dstA);
    const wfQ = qA(wf);
    traceWirePath(
      pathFor(lineBatches, stroke + '|' + width + '|' + wfQ, { stroke, width, alpha: wfQ }),
      pc, x1, y1, x2, y2
    );
    // 箭头与线相切；端口圆点最后绘制、盖在箭头上。
    // 三角用「实心填充」（与连线同色；用户 2026-11-28 要求由开放式 V 形改为实心）。
    if (wm.arrow) {
      const [p0, p1, p2] = wm.arrow.points;
      const ap = pathFor(arrowBatches, stroke + '|' + wfQ, { fill: stroke, alpha: wfQ });
      ap.moveTo(p0[0] - LOX, p0[1] - LOY);
      ap.lineTo(p1[0] - LOX, p1[1] - LOY);
      ap.lineTo(p2[0] - LOX, p2[1] - LOY);
      ap.closePath();
    }
    // 流光点：光晕 + 实心点沿连线匀速游走（直连线两个、更亮；淡出的线不画）
    if (flow && !dim) {
      const dotColor = dynamic ? themeColor : direct ? S.THEME.wire.direct : S.THEME.wire.base;
      const dots = direct ? 2 : 1;
      for (let di = 0; di < dots; di++) {
        const p = (t * 0.00018 + ri * 0.137 + di * 0.5) % 1;
        const [px, py] = wirePointAt(x1, y1, x2, y2, p);
        const rr = (direct ? 2.2 : 1.7) * S.K;
        // 光晕（两层扩散，近似辉光）+ 实心点
        [[0.16, 3.1], [0.3, 1.9], [1, 1]].forEach(([al, scale]) => {
          const fill = col(dotColor, al);
          const dp = pathFor(dotBatches, fill + '|' + wfQ, { fill, alpha: wfQ });
          dp.moveTo(px + rr * scale, py);
          dp.arc(px, py, rr * scale, 0, PI2);
        });
      }
    }
    // 连线中点：红色 ✕ 按钮 —— 只在鼠标移入这条线时显示（点击弹确认框）
    const wk = r.a + '>' + r.b;
    // 排除列（如学院 / 专业群）相关的连线不画取消按钮
    if (S.hoverWire === wk && !isWireDeleteExcluded(r.a, r.b)) {
      const mid = wirePointAt(x1, y1, x2, y2, 0.5);
      xHits.push({ mid, wk, a: r.a, b: r.b });
    }
  });
  // 批量落笔：线 → 箭头 → 流光点 → 取消按钮（与旧绘制顺序同一层级）
  const ctx = S.ctx;
  const flushStrokes = (map, cap, join) => {
    map.forEach(b => {
      ctx.globalAlpha = b.alpha;
      ctx.strokeStyle = b.stroke;
      ctx.lineWidth = b.width;
      ctx.lineCap = cap;
      ctx.lineJoin = join;
      ctx.stroke(b.path);
    });
  };
  flushStrokes(lineBatches, 'butt', 'miter');
  // 箭头：实心三角填充（同色、同透明度合并），不再描边
  arrowBatches.forEach(b => {
    ctx.globalAlpha = b.alpha;
    ctx.fillStyle = b.fill;
    ctx.fill(b.path);
  });
  dotBatches.forEach(b => {
    ctx.globalAlpha = b.alpha;
    ctx.fillStyle = b.fill;
    ctx.fill(b.path);
  });
  ctx.globalAlpha = 1;
  xHits.forEach(({ mid, wk, a, b }) => {
    const br = 6.4 * S.K;
    ctx.beginPath();
    ctx.fillStyle = col(0xe15a66, 0.95);
    ctx.arc(mid[0], mid[1], br, 0, PI2);
    ctx.fill();
    // 白叉：直接写 rgba，不能走 col(0xffffff)（浅色主题的 LIGHT_MAP 会把白色映射成深蓝）
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = Math.max(1, 1.4 * S.K);
    ctx.lineCap = 'round';
    const kd = br * 0.45;
    ctx.beginPath();
    ctx.moveTo(mid[0] - kd, mid[1] - kd);
    ctx.lineTo(mid[0] + kd, mid[1] + kd);
    ctx.moveTo(mid[0] + kd, mid[1] - kd);
    ctx.lineTo(mid[0] - kd, mid[1] + kd);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // mid 是局部绘制坐标，命中区必须换回世界坐标（指针命中的是 toWorldY 后的世界位置）
    S.wireDeleteRects.push({ x: mid[0] + LOX, y: mid[1] + LOY, r: Math.max(12 * S.K, br + 4 * S.K), key: wk, a, b });
  });
  ctx.globalAlpha = 1;
  } finally {
    S.ctx.restore(); // contentClip（异常也要还原画布状态，避免 save 泄漏）
  }
}

/** 源/目标端口：画在节点之上，连线从源端口出、到目标端口进。 */
export function drawPorts() {
  const ctx = S.ctx;
  const PI2 = Math.PI * 2;
  // 极低倍率时端口圆点（半径 3.6K~8.5K 世界像素）在屏幕上不足 0.15px，肉眼不可见：
  // 与连线同一口径整层跳过，省掉每帧上千个圆弧的路径构建。
  const devScaleP = (S.DPR || 1) * viewS() * (S.searchFit || 1);
  if (3.6 * S.K * devScaleP < 0.15) return;
  contentClip(ctx); // 与卡片 / 连线同一裁剪区：列头带里不画端口圆点
  // 与 drawWires 相同的局部坐标原点（同一帧内 toWorldX/Y 不变，两边算出的原点一致）：
  // 千万级世界坐标下 float32 精度会让小圆点压扁变形，见 drawWires 开头的说明。
  const LOX = Math.floor(toWorldX(0));
  const LOY = Math.floor(toWorldY(0));
  {
    const m0 = ctx.getTransform();
    ctx.setTransform(m0.a, m0.b, m0.c, m0.d,
      m0.e + m0.a * LOX + m0.c * LOY, m0.f + m0.b * LOX + m0.d * LOY);
  }
  try {
  if (S.OPTIONS.showWires && S.CTRL.wireVisible) {
    /*
     * 端口批量绘制：每个端口原本 2 次 fill/stroke，500 节点时一帧上千次栅格化调用。
     * 按「颜色 + 透明度」合并成少量 Path2D，一次 fill / stroke；透明度量化到 0.025 分组，
     * 视觉无差别，却能把绝大多数端口并进同几批。
     */
    const fillB = new Map();
    const ringB = new Map();
    wirePorts.forEach(p => {
      const a = Math.min(1, Math.max(0, p.alpha));
      const ak = Math.round(a * 40) / 40;
      const fk = p.color + '|' + ak;
      let fb = fillB.get(fk);
      if (!fb) { fb = { path: new Path2D(), fill: col(p.color, ak) }; fillB.set(fk, fb); }
      fb.path.moveTo(p.x + 2.4 * S.K, p.y);
      fb.path.arc(p.x, p.y, 2.4 * S.K, 0, PI2);
      // 细白描边环（透明度跟随端口，避免淡出的节点端口仍然发亮）
      let rb = ringB.get(ak);
      if (!rb) { rb = { path: new Path2D(), alpha: 0.95 * ak }; ringB.set(ak, rb); }
      rb.path.moveTo(p.x + 3.05 * S.K, p.y);
      rb.path.arc(p.x, p.y, 3.05 * S.K, 0, PI2);
    });
    fillB.forEach(b => { ctx.fillStyle = b.fill; ctx.fill(b.path); });
    ctx.lineWidth = Math.max(1, 1.1 * S.K);
    ringB.forEach(b => {
      ctx.strokeStyle = 'rgba(255,255,255,' + b.alpha.toFixed(3) + ')';
      ctx.stroke(b.path);
    });
  }

  // ---------- 端口拖拽建连：悬停节点的源端口 / 拖拽中的候选目标端口与预览线 ----------
  const drawPortDot = (x, y, color, alpha, r) => {
    ctx.beginPath();
    ctx.fillStyle = col(color, alpha);
    ctx.arc(x, y, r, 0, PI2);
    ctx.fill();
    ctx.beginPath();
    ctx.lineWidth = Math.max(1, 1.1 * S.K);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * alpha).toFixed(3) + ')';
    ctx.arc(x, y, r + 0.65 * S.K, 0, PI2);
    ctx.stroke();
  };
  const portReady = S.OPTIONS.showWires && S.OPTIONS.showWireCreate && S.CTRL.wireVisible;
  // 「端口显示 = 始终显示」：所有可见节点都画出进出口端口（有无连线都显示）
  if (portReady && !S.wireDrag && (S.CTRL.portDisplay || 'hover') === 'always') {
    // 源 / 目标端口由 wireCanStart / wireCanTarget 统一判断（方向、首末列、圆心显隐都包含）
    // 视口外节点的端口不画：全量展开时 posMap 包含全部节点，500 节点会逐帧画上千个
    // 看不见的端口圆点（每个两层圆），是缩放 / 平移卡顿的主要来源之一。
    const viewTop = toWorldY(0);
    const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
    const viewPad = 40 * S.K;
    // 批量：按「颜色 + 半径 + 量化透明度」合并 fill，白环按「半径 + 透明度」合并 stroke
    const fillB = new Map();
    const ringB = new Map();
    const addDot = (x, y, color, alpha, r) => {
      const ak = Math.round(alpha * 40) / 40;
      const rk = Math.round(r * 2) / 2;
      const fk = color + '|' + rk + '|' + ak;
      let fb = fillB.get(fk);
      if (!fb) { fb = { path: new Path2D(), fill: col(color, ak) }; fillB.set(fk, fb); }
      fb.path.moveTo(x + r, y);
      fb.path.arc(x, y, r, 0, PI2);
      const rr = r + 0.65 * S.K;
      const rrk = Math.round(rr * 2) / 2;
      const gk = rrk + '|' + ak;
      let rb = ringB.get(gk);
      if (!rb) { rb = { path: new Path2D(), r: rrk, alpha: 0.95 * ak }; ringB.set(gk, rb); }
      rb.path.moveTo(x + rrk, y);
      rb.path.arc(x, y, rrk, 0, PI2);
    };
    S.posMap.forEach((arr, key) => {
      const p = visiblePos(key);
      if (!p) return;
      if (p.y + (p.h || 0) < viewTop - viewPad || p.y > viewBottom + viewPad) return;
      // 高亮 / 搜索淡化：非关联节点的端口跟随节点一起降透明度（与连线 / 卡片的 0.15 对齐）
      const dimmed = (S.hasSelection && !S.activeKeys.has(key)) ||
        (S.CTRL.searchHighlight === 'focus' && S.hitKeys.size > 0 && !S.hitKeys.has(key));
      const base = dimmed && key !== S.hoveredKey ? 0.15 : 1;
      const color = nodeThemeColor(key);
      ['left', 'right'].forEach((edge) => {
        const srcOk = wireCanStartEdge(key, edge);
        const tgtOk = wireCanTargetEdge(key, edge);
        if (!srcOk && !tgtOk) return;
        const sp = portPoint(p, key, edge);
        if (!sp) return;
        addDot(sp[0] - LOX, sp[1] - LOY, color,
          (srcOk ? 0.85 : 0.7) * base, (srcOk ? 2.5 : 2.2) * S.K);
      });
    });
    fillB.forEach(b => { ctx.fillStyle = b.fill; ctx.fill(b.path); });
    ctx.lineWidth = Math.max(1, 1.1 * S.K);
    ringB.forEach(b => {
      ctx.strokeStyle = 'rgba(255,255,255,' + b.alpha.toFixed(3) + ')';
      ctx.stroke(b.path);
    });
  }
  // 端口悬停：源端 / 被连接的目标端都要放大 + 脉冲；节点 hover 只提示源端
  if (portReady && !S.wireDrag) {
    const hoverPortKey = S.hoverPortKey;
    const side = hoverPortKey ? (S.hoverPortSide || 'right') : 'right';
    const key = hoverPortKey || S.hoveredKey;
    const canShow = key && (wireCanStartEdge(key, side) || wireCanTargetEdge(key, side));
    const sp0 = canShow ? portPosOf(key, side) : null;
    const sp = sp0 ? [sp0[0] - LOX, sp0[1] - LOY] : null; // 局部绘制坐标
    if (sp) {
      const over = !!hoverPortKey;
      const color = nodeThemeColor(key);
      if (over) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 240);
        ctx.beginPath();
        ctx.fillStyle = col(color, 0.16);
        ctx.arc(sp[0], sp[1], (8.5 + pulse * 2.5) * S.K, 0, PI2);
        ctx.fill();
        ctx.beginPath();
        ctx.strokeStyle = col(color, 0.5 + pulse * 0.25);
        ctx.lineWidth = Math.max(1, 1.2 * S.K);
        ctx.arc(sp[0], sp[1], (6.5 + pulse * 3) * S.K, 0, PI2);
        ctx.stroke();
      }
      drawPortDot(sp[0], sp[1], color, 1, (over ? 5.4 : 3.6) * S.K);
    }
  }
  if (S.OPTIONS.showWires && S.OPTIONS.showWireCreate && S.wireDrag) {
    const d = S.wireDrag;
    // 任意图：目标不限定列，只给「当前悬停目标」一个吸附提示点
    if (d.overKey) {
      const targetSide = d.dir === 'rtl' ? 'right' : 'left';
      const p = portPosOf(d.overKey, targetSide) || portPosOf(d.overKey, 'left');
      if (p) drawPortDot(p[0] - LOX, p[1] - LOY, 0x1d56c8, 1, 4.8 * S.K);
    }
    const src0 = portPosOf(d.fromKey, d.edge || 'right') || [d.sx, d.sy]; // 世界坐标
    const src = [src0[0] - LOX, src0[1] - LOY];
    const dcx = d.cx - LOX;
    const dcy = d.cy - LOY;
    // 拖拽期间源端口保持显示（不消失），并放大一档强调「从这里拖出」
    drawPortDot(src[0], src[1], nodeThemeColor(d.fromKey), 1, 4.6 * S.K);
    // 预览线颜色（设置「节点拉线」）：默认深蓝；动态时跟随源节点所在列的主题色
    const dragColor = S.CTRL.wireDragColor === 'dynamic' ? nodeThemeColor(d.fromKey) : 0x2f6fe4;
    // 预览线与正式连线同一条贝塞尔路径（外观一致，含「连线曲线」设置）
    const pc = wireCtrl(src[0], src[1], dcx, dcy);
    ctx.save();
    ctx.setLineDash([5 * S.K, 4 * S.K]);
    ctx.strokeStyle = col(dragColor, 0.75);
    ctx.lineWidth = Math.max(1, 1.6 * S.K);
    ctx.beginPath();
    traceWirePath(ctx, pc, src[0], src[1], dcx, dcy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.beginPath();
    ctx.fillStyle = col(dragColor, 0.9);
    ctx.arc(dcx, dcy, 2.6 * S.K, 0, PI2);
    ctx.fill();
  }
  } finally {
    ctx.restore(); // contentClip（异常也要还原画布状态，避免 save 泄漏）
  }
}

/** 批量绘制节点纹理，选中节点加高亮描边。 */
/**
 * 绘制单个节点；hover 时放大 + 阴影，制造浮起效果。
 *
 * 直接按（可能带小数的）世界坐标绘制，不做设备像素吸附：吸附会把慢速滚动量化成
 * 1px 一跳、看起来一顿一顿的；high 质量重采样下亚像素平移本身就能保持顺滑。
 */
function drawOne(ns, hovered) {
  const ctx = S.ctx;
  const sp = ns.sp;
  const tx = ns.tex || (ns.tex = texFor(ns.ci, ns.ii)); // 懒加载：画到时才烘这一张
  if (!tx) return;
  const cs = ns.core ? 1.3 : 1;
  const w = tx.w * S.K * cs;
  const h = tx.h * S.K * cs;
  let bx;
  let by;
  let bw = w;
  let bh = h;
  ctx.globalAlpha = hovered ? Math.max(sp.alpha, 0.9) : sp.alpha;
  if (ns.core) {
    bx = sp.x - w / 2;
    by = sp.y - h / 2;
    ctx.drawImage(tx.canvas, bx, by, w, h);
  } else if (hovered) {
    // 直接画预烘焙的放大纹理（已含柔和外阴影），避免每帧缩放重采样 / shadowBlur
    const ht = hoverTexFor(tx.key) || tx;
    const padL = ht.pad || 0; // 纹理外扩的阴影留白（逻辑 px）
    bw = (ht.w - padL * 2) * S.K; // 卡片本体（1.05x），供高亮描边使用
    bh = (ht.h - padL * 2) * S.K;
    const bodyX = sp.x - (bw - w) / 2;
    const bodyY = sp.y - (bh - h) / 2;
    bx = bodyX;
    by = bodyY;
    const padPx = padL * S.K;
    ctx.drawImage(ht.canvas, bodyX - padPx, bodyY - padPx, ht.w * S.K, ht.h * S.K);
  } else {
    bx = sp.x;
    by = sp.y;
    ctx.drawImage(tx.canvas, bx, by, w, h);
  }
  if (ns.hot && !ns.core) {
    // 高亮直接描在卡片自身边框上（正好压住烘焙纹理的圆角边），不再向外加一圈框
    const grow = hovered ? 1.05 : 1;
    const inset = 1 * grow * S.K; // 卡片纹理内缩 1 逻辑 px 画底/描边
    ctx.strokeStyle = col(0x9ffff0, 0.95);
    ctx.lineWidth = 1.6 * S.K;
    // 沿真实形状描边：irregular 画斜切轮廓，不再套一个圆角矩形
    nodeShapePath(ctx, ns.core ? 'pill' : spriteShape(ns), bx + inset, by + inset,
      bw - inset * 2, bh - inset * 2,
      Math.min((ns.ci === 0 ? 13 : 14) * grow * S.K, (bh - inset * 2) / 2));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** 悬停卡片右上角的快捷操作栏（与列头「新增/导入/导出」同款分段按钮）；同时写入命中区域。 */
function drawHoverIcons(ns) {
  // 按 props 过滤：某段关闭就不渲染；所有段都关闭 → 整组按钮不显示
  const actions = visibleNodeActions(ns.ci);
  if (!actions.length) return;
  const K = S.K;
  const ctx = S.ctx;
  const sp = ns.sp;
  const w = (ns.cardW || NW) * K;
  const gap = 5 * K; // 操作栏与卡片的间距（同时作为命中区的过渡带，稍大更好点）
  // 悬停到某一段时直接换用「该段已高亮」的预烘焙整图：图标/文字与常态出自同一次烘焙，
  // 切换只换图、不重绘字形，避免 hover 时文字/图标发生视觉跳动或压缩感。
  // 段名可由列数据覆盖（actionLabels，如产业列 jump → 查看图谱）。
  const column = COLS[ns.ci];
  const pill = getPillTexture(actions, S.hoverIcon, column && column.actionLabels);
  const pillW = pill.w * K;
  const pillH = pill.h * K;
  // 「操作栏位置」：优先按设置放节点上 / 下；**边界自动翻转**——
  // 上面被列头挡住放不下就放下边，下面贴到搜索条放不下就放上边；
  // 两边都放不下时选空间更大的一侧，并夹在可用区内。
  const prefersBelow = S.CTRL.nodeActionPos === 'bottom';
  const cardH = (ns.cardH || 30) * K;
  const pillX = sp.x + w - pillW;
  // 边界按「当前可见画布」换算到世界坐标：画布上下沿 + 搜索条上沿（留 12px 缓冲）。
  // 不能用 BR.bottom / usableBottomY：前者是画板 CSS 尺寸、后者按 /fit 估算，缩放后都偏低，
  // 会出现「下面明明还有位置，操作栏却提前翻到上面」。
  const viewTopY = toWorldY(0);
  const viewBottomY = toWorldY(S.BR.fullHeight || S.BR.height);
  const topLimit = Math.max(contentTopY(), viewTopY) + 4 * K; // 列头下沿 / 可见上沿取更严格者
  let bottomLimit = viewBottomY;
  if (S.CTRL.layoutMode !== 'list' && S.barTopCss != null) {
    bottomLimit = Math.min(bottomLimit, toWorldY(S.barTopCss) - 12);
  }
  bottomLimit -= 4 * K;
  const aboveY = sp.y - pillH - gap;
  const belowY = sp.y + cardH + gap;
  const aboveFits = aboveY >= topLimit;
  const belowFits = belowY + pillH <= bottomLimit;
  let below;
  if (aboveFits && belowFits) below = prefersBelow;
  else if (aboveFits) below = false;
  else if (belowFits) below = true;
  else below = bottomLimit - (sp.y + cardH) >= sp.y - topLimit; // 两边都放不下：选空间大的一侧
  const pillY = below
    ? Math.min(belowY, bottomLimit - pillH)
    : Math.max(aboveY, topLimit);
  // 烘焙时四周留了 pad（见 getPillTexture），贴图要按含 pad 的尺寸画，否则描边会被画布边缘裁掉
  const padPx = pill.pad * K;
  ctx.drawImage(pill.canvas, pillX - padPx, pillY - padPx,
    (pill.w + pill.pad * 2) * K, (pill.h + pill.pad * 2) * K);
  const clipTop = contentTopY();
  pill.segments.forEach(seg => {
    // 命中区朝卡片一侧多覆盖 gap，避免鼠标从卡片移到按钮时经过缝隙导致浮层消失；
    // 顶部被列头裁掉的部分同样不可命中（列头按钮优先）
    const ry = below ? pillY - gap : pillY;
    const rh = pillH + gap;
    const top = Math.max(ry, clipTop);
    const h = ry + rh - top;
    if (h <= 0) return;
    S.hoverIconRects.push({
      action: seg.action,
      x: pillX + seg.x * K,
      y: top,
      w: seg.w * K,
      h
    });
  });
}

/* 快捷操作栏预烘焙：每次 hover 只画一张图片，避免逐帧描字/描路径。
   尺寸、配色、段间距、分隔线、悬停高亮全部照搬列头「新增/导入/导出」分段按钮：
   每段按自身文字宽度定宽、图标 + 文字在段内居中。
   每个「悬停段」单独烘焙一份整图（hoverAction），hover 切换时只换图，字形不重绘。 */
const PILL_TEX = {};
/** 图标路径按 8 单位设计；实际图标位宽由皮肤 iconW 决定，按比例缩放 */
const PILL_ICON_BASE = 8;
/** 操作段 → 显隐开关（S.OPTIONS 里的按钮级 props） */
const NODE_ACTION_FLAGS = {
  add: 'showNodeAdd',
  info: 'showNodeInfo',
  edit: 'showNodeEdit',
  delete: 'showNodeDelete',
  jump: 'showNodeJump'
};
/** 当前配置下该列要显示的操作段；列可传 actions 覆盖，否则企业列没有「查看总览」。 */
function visibleNodeActions(ci) {
  const col = COLS[ci];
  let base;
  if (col && Array.isArray(col.actions)) base = col.actions;
  else if (col && col.jump != null) {
    base = col.jump ? ['add', 'info', 'edit', 'delete', 'jump'] : ['add', 'info', 'edit', 'delete'];
  } else base = ci === 0 || ci === 1 ? ['add', 'info', 'edit', 'delete', 'jump'] : ['add', 'info', 'edit', 'delete'];
  // props 覆盖：columnAdd 谓词明确指定该列是否提供「新增」（未返回布尔则沿用列数据）
  const pred = S.OPTIONS.columnAddPred;
  const allowAdd = typeof pred === 'function' ? pred(col, ci) : undefined;
  let actions = base;
  if (allowAdd === true && actions.indexOf('add') < 0) actions = ['add'].concat(actions);
  if (allowAdd === false) actions = actions.filter((a) => a !== 'add');
  return actions.filter(action => S.OPTIONS[NODE_ACTION_FLAGS[action]]);
}
const nodeActionLabel = action => (DISPLAY_TEXTS.nodeActions && DISPLAY_TEXTS.nodeActions[action]) || action;
/** 列可传 actionLabels 覆盖段名（如产业列 jump → 查看图谱），缺省取 DISPLAY_TEXTS.nodeActions */
const actionLabelOf = (action, labels) => (labels && labels[action]) || nodeActionLabel(action);
function getPillTexture(actions, hoverAction, labels) {
  // 皮肤参与缓存 key：换肤后重烘，不会拿旧皮肤的画布
  const PS = S.THEME.pill;
  const skinKey = S.THEME.names.node + '|' + (S.THEME.names.pill || '');
  // 段名参与 key：同一组 actions 在不同列可能有不同文案
  const labelKey = actions.map(a => actionLabelOf(a, labels)).join('|');
  const key = actions.join('|') + '|' + (hoverAction || '') + '|' + skinKey + '|' + labelKey;
  if (PILL_TEX[key]) return PILL_TEX[key];
  const scale = 4;
  const H = PS.height; // 与列头按钮同高（皮肤可调）
  const segPad = PS.pad;
  const font = `${PS.fontSize}px "Microsoft YaHei","PingFang SC",sans-serif`; // 段名不加粗，实测宽度同绘制
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  // 图标位宽 / 间距由皮肤决定（默认 11 / 3），图标路径按 8 单位设计再等比缩放
  const iconW = PS.iconW || 9;
  const iconGap = PS.iconGap || 2.5;
  const iconScale = iconW / PILL_ICON_BASE;
  // 每段宽度按自己的「图标 + 间距 + 文字」实测宽度算（同列头），不取统一最大宽
  let cursor = 0;
  const segments = actions.map(action => {
    const contentW = iconW + iconGap + probe.measureText(actionLabelOf(action, labels)).width;
    const seg = { action, x: cursor, w: contentW + segPad * 2, contentW };
    cursor += seg.w;
    return seg;
  });
  const W = cursor;
  // 四周留出「投影 + 描边」的余量，否则阴影/描边会被画布边缘裁掉
  const PAD = Math.ceil(Math.max(2,
    (PS.shadowBlur || 0) + Math.abs(PS.shadowOffsetX || 0) + Math.abs(PS.shadowOffsetY || 0) + 1));
  const cv = document.createElement('canvas');
  cv.width = Math.round((W + PAD * 2) * scale);
  cv.height = Math.round((H + PAD * 2) * scale);
  const c = cv.getContext('2d');
  c.scale(scale, scale);
  c.translate(PAD, PAD);
  // 皮肤（theme/pillSkins.js）：渐变底 + 柔和投影 + 描边（与节点卡片的 glass / light 同一套视觉）
  const radius = Math.min(PS.radius || H / 2, H / 2);
  c.save();
  if (PS.shadowBlur) {
    c.shadowColor = PS.shadowColor || 'rgba(0,0,0,0.25)';
    c.shadowBlur = PS.shadowBlur;
    c.shadowOffsetX = PS.shadowOffsetX || 0;
    c.shadowOffsetY = PS.shadowOffsetY || 0;
  }
  roundRectPath(c, 0, 0, W, H, radius);
  if (PS.bgTop != null && PS.bgBottom != null) {
    const raw = n => (typeof n === 'string' ? n : '#' + (n >>> 0).toString(16).padStart(6, '0'));
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, raw(PS.bgTop));
    g.addColorStop(1, raw(PS.bgBottom));
    c.fillStyle = g;
  } else {
    c.fillStyle = col(PS.bg, 1);
  }
  c.fill();
  c.restore();
  // 描边不投影，单独再描一遍
  roundRectPath(c, 0, 0, W, H, radius);
  c.lineWidth = PS.borderWidth || 1;
  c.strokeStyle = col(PS.border, 1);
  c.stroke();
  // 悬停段高亮画在底层（裁到胶囊圆角内），图标/文字随后画在上面
  const hoverSeg = segments.find(seg => seg.action === hoverAction);
  if (hoverSeg) {
    // 高亮画在描边「里面」：按描边内缘（内缩半个线宽）裁切，不压到 border 本身
    const inset = 0.5;
    c.save();
    roundRectPath(c, inset, inset, W - inset * 2, H - inset * 2, Math.max(0, radius - inset));
    c.clip();
    c.fillStyle = col(PS.hoverBg, 1);
    c.fillRect(hoverSeg.x, 0, hoverSeg.w, H);
    c.restore();
  }
  const dividerInset = PS.dividerInset != null ? PS.dividerInset : Math.max(4, Math.round(H * 0.27));
  segments.forEach((seg, i) => {
    const startX = seg.x + (seg.w - seg.contentW) / 2; // 段内内容居中
    const icy = H / 2;
    drawIcon(c, seg.action, startX + iconW / 2, icy, 1, PS, iconScale);
    txt(c, actionLabelOf(seg.action, labels), startX + iconW + iconGap, icy, PS.fontSize,
      seg.action === 'delete' ? PS.danger : PS.text, 'normal', null, 0, 0.5);
    if (i < segments.length - 1) {
      c.beginPath();
      c.strokeStyle = col(PS.divider, 1);
      c.lineWidth = 1;
      c.moveTo(seg.x + seg.w, dividerInset);
      c.lineTo(seg.x + seg.w, H - dividerInset);
      c.stroke();
    }
  });
  PILL_TEX[key] = { canvas: cv, w: W, h: H, pad: PAD, segments, hoverAction: hoverAction || '' };
  return PILL_TEX[key];
}

/** 启动时把所有 hover 纹理画一遍（alpha=0），避免首次悬停才上传纹理造成卡顿 */
function warmHoverTextures() {
  const ctx = S.ctx;
  if (!ctx) return;
  ctx.save();
  ctx.globalAlpha = 0;
  Object.keys(S.TEX).forEach((key) => {
    if (key.indexOf('Hover') < 0) return;
    const tex = S.TEX[key];
    ctx.drawImage(tex.canvas, 0, 0, tex.w * S.K, tex.h * S.K);
  });
  // 操作栏：按当前显隐配置，为「学院/产业」「企业」两种操作集各预热常态 + 每个悬停段
  [0, 2].forEach((ci) => {
    const actions = visibleNodeActions(ci);
    if (!actions.length) return;
    const labels = COLS[ci] && COLS[ci].actionLabels;
    [''].concat(actions).forEach((hoverAction) => {
      const pill = getPillTexture(actions, hoverAction, labels);
      ctx.drawImage(pill.canvas, 0, 0, (pill.w + pill.pad * 2) * S.K, (pill.h + pill.pad * 2) * S.K);
    });
  });
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** 用线条绘制统一风格的四个快捷图标（避免彩色 emoji 大小/底色不一致）。 */
function drawIcon(ctx, action, cx, cy, K, PS, iconScale) {
  // 图标颜色同样走皮肤（theme/pillSkins.js），缺省时退回旧的蓝 / 红
  const P = PS || {};
  const color = action === 'delete'
    ? (P.iconDanger != null ? P.iconDanger : 0xe15a66)
    : (P.icon != null ? P.icon : 0x2f6fe4);
  ctx.save();
  ctx.translate(cx, cy);
  if (iconScale && iconScale !== 1) ctx.scale(iconScale, iconScale);
  ctx.strokeStyle = col(color, 1);
  ctx.fillStyle = col(color, 1);
  ctx.lineWidth = 1.3 * K;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (action === 'add') {
    // 加号：与其它段同宽同高，线段端点用圆头
    ctx.beginPath();
    ctx.moveTo(-4 * K, 0);
    ctx.lineTo(4 * K, 0);
    ctx.moveTo(0, -4 * K);
    ctx.lineTo(0, 4 * K);
    ctx.stroke();
  } else if (action === 'info') {
    ctx.beginPath();
    ctx.arc(0, 0, 5 * K, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -2.2 * K, 0.8 * K, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -0.6 * K);
    ctx.lineTo(0, 3.2 * K);
    ctx.stroke();
  } else if (action === 'edit') {
    ctx.beginPath();
    ctx.moveTo(-4 * K, 4 * K);
    ctx.lineTo(-3 * K, 1.4 * K);
    ctx.lineTo(3 * K, -4.4 * K);
    ctx.lineTo(4.4 * K, -3 * K);
    ctx.lineTo(-1.6 * K, 2.8 * K);
    ctx.closePath();
    ctx.stroke();
  } else if (action === 'delete') {
    ctx.beginPath();
    ctx.moveTo(-4 * K, -3 * K);
    ctx.lineTo(4 * K, -3 * K);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.6 * K, -4.4 * K);
    ctx.lineTo(1.6 * K, -4.4 * K);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3 * K, -3 * K);
    ctx.lineTo(-2.4 * K, 4 * K);
    ctx.lineTo(2.4 * K, 4 * K);
    ctx.lineTo(3 * K, -3 * K);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -2 * K);
    ctx.lineTo(0, 3 * K);
    ctx.stroke();
  } else {
    // jump（查看总览）：方框 + 右上箭头（按 24×24 视框缩到约 8 单位，方形端点）
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(-1.5 * K, -4 * K);
    ctx.lineTo(-4 * K, -4 * K);
    ctx.lineTo(-4 * K, 4 * K);
    ctx.lineTo(4 * K, 4 * K);
    ctx.lineTo(4 * K, 1.5 * K);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3.625 * K, -3.625 * K);
    ctx.lineTo(0, 0);
    ctx.moveTo(1 * K, -4 * K);
    ctx.lineTo(4 * K, -4 * K);
    ctx.lineTo(4 * K, -1 * K);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 卡内「拖动换序」+「多选 / 单选」 ---------- */

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** from → over 之间节点的让位位移（上移 / 下移一格）。 */
function slotShiftOf(k, from, over, step) {
  if (from == null || over == null || from === over) return 0;
  if (over > from) return k > from && k <= over ? -step : 0;
  return k >= over && k < from ? step : 0;
}

/** 让位位移的缓动（300ms，从上一个落点滑到新落点；参考 index-pixi.html 的 reflow）。 */
function dragShiftEased(k, dn) {
  const rf = dn.reflow;
  if (!rf || rf.to === rf.from) return rf ? slotShiftOf(k, dn.from, rf.to, dn.step) : 0;
  const t = Math.min(1, (performance.now() - rf.t0) / 300);
  const a = slotShiftOf(k, dn.from, rf.from, dn.step);
  const b = slotShiftOf(k, dn.from, rf.to, dn.step);
  return a + (b - a) * easeInOutCubic(t);
}

/** 开始拖动（按下 ⠿）：暂停该列滚动，清掉悬停操作栏。 */
export function startNodeDrag(ns, worldY) {
  if (!ns || ns.core) return;
  const c = COLS[ns.ci];
  const ch = (ns.cardH || 30) * S.K;
  S.dragNode = {
    ci: ns.ci,
    ii: ns.ii,
    key: ns.key,
    grabDy: worldY - ns.sp.y,
    pointerY: worldY,
    from: ns.ii,
    over: null,
    step: ch + nodeVGapK(),
    reflow: { from: null, to: null, t0: 0 }
  };
  if (c) c.pause = true;
  S.hoveredKey = '';
  S.hoverIconRects = [];
  S.hoverIcon = '';
}

/** 拖动中：指针位置 → 最近槽；落点变化时启动让位动画。 */
export function updateNodeDrag(worldY) {
  const dn = S.dragNode;
  if (!dn) return;
  dn.pointerY = worldY;
  let best = null;
  let bd = 1e9;
  // 只扫该列（已按 baseY 排序），10 万行也不逐帧扫全表
  const dragCol = S.colSprites[dn.ci] || S.nodeSprites;
  for (const ns of dragCol) {
    if (ns.core || ns.ci !== dn.ci || ns.key === dn.key || !ns.sp.visible || ns.slotY == null) continue;
    const d = Math.abs(worldY - ns.slotY);
    if (d < bd) {
      bd = d;
      best = ns;
    }
  }
  const over = best && bd <= dn.step * 0.62 ? best.ii : null;
  if (over !== dn.over) {
    dn.reflow = { from: dn.reflow ? dn.reflow.to : dn.over, to: over, t0: performance.now() };
    dn.over = over;
  }
}

/** 松手：落到有效目标则「移动插入」并重排该列，返回 { ci, from, to }；否则归位。 */
export function endNodeDrag() {
  const dn = S.dragNode;
  if (!dn) return null;
  S.dragNode = null;
  const c = COLS[dn.ci];
  if (c) c.pause = false;
  if (!c || dn.over == null || dn.over === dn.from || dn.from < 0 || dn.from >= c.items.length) return null;
  const moved = c.items.splice(dn.from, 1)[0];
  c.items.splice(Math.min(dn.over, c.items.length), 0, moved);
  clearColumnSelection(dn.ci); // key 里带 ii，顺序变化后旧选择失效
  // 卡片纹理按「列号 + 下标」烘焙（key = n<ci>_<ii>）：items 顺序变了必须**先重烘该列纹理**，
  // 再重建精灵 —— 否则新下标拿到的还是旧下标那张图，内容 / 样式（形状、底色、背景图）不会跟着换位。
  rebuildColumnTextures(dn.ci);
  // 边按 node.id 存：换序只改下标映射，id 不变 → rebuildNodeIndex + 重建即可，无需重映射边
  buildRelations();
  rebuildColumnNodes(dn.ci);
  S.focusSig = '';
  return { ci: dn.ci, from: dn.from, to: dn.over, key: dn.key, column: c };
}

/** 卡内控件的世界坐标矩形（拖动 ⠿ / 选择框）：hover 时卡片放大 1.05，命中同样跟随。 */
function controlRects(ns) {
  const L = nodeLead();
  if (!L.grip && !L.check) return null;
  const cw0 = (ns.cardW || NW) * S.K;
  const ch0 = (ns.cardH || 30) * S.K;
  const grow = ns.key === S.hoveredKey ? 1.05 : 1;
  const bw = cw0 * grow;
  const bh = ch0 * grow;
  const bx = ns.sp.x - (bw - cw0) / 2;
  const by = ns.sp.y - (bh - ch0) / 2;
  // 形状削角：手柄 / 选择框整体右移，不压在斜边上（与纹理内容的 INS.left 同一口径）
  const ins = nodeShapeInsets(spriteShape(ns), bw, bh).left * grow;
  const out = { bx, by, bw, bh, grow };
  if (L.grip) out.grip = { x: bx + ins, y: by, w: (L.grip + 2) * S.K * grow, h: bh };
  if (L.check) {
    const size = 12 * S.K * grow;
    out.check = {
      x: bx + ins + (L.grip + 3) * S.K * grow,
      y: by + (bh - size) / 2,
      w: size,
      h: size
    };
  }
  return out;
}

/** 命中卡内控件：拖动图标 / 选择框（在 pickNode 之前判定）。 */
export function nodeControlAt(gx, gy) {
  const L = nodeLead();
  if (!L.grip && !L.check) return null;
  for (const ns of (S.visibleSprites || S.nodeSprites)) {
    if (ns.core || !ns.sp.visible) continue;
    const r = controlRects(ns);
    if (!r) continue;
    if (r.grip && gx >= r.grip.x && gx <= r.grip.x + r.grip.w && gy >= r.grip.y && gy <= r.grip.y + r.grip.h) {
      return { type: 'grip', ns };
    }
    if (r.check && gx >= r.check.x - 1 && gx <= r.check.x + r.check.w + 1 && gy >= r.check.y - 2 && gy <= r.check.y + r.check.h + 2) {
      return { type: 'check', ns };
    }
  }
  return null;
}

function selectedKeysOf(ci) {
  const out = [];
  const prefix = 'c' + ci + 'i';
  S.nodeSel.forEach(k => {
    if (k.indexOf(prefix) === 0) out.push(k);
  });
  return out;
}

function emitSelection(ci) {
  if (S.ACTIONS.onNodeSelection) S.ACTIONS.onNodeSelection({ ci, keys: selectedKeysOf(ci) });
}

export function clearColumnSelection(ci) {
  const prefix = 'c' + ci + 'i';
  [...S.nodeSel].forEach(k => {
    if (k.indexOf(prefix) === 0) S.nodeSel.delete(k);
  });
}

/** 点击卡内选择框：多选 = 切换；单选 = 本列唯一。 */
export function toggleNodeSelection(ns) {
  if (!ns || ns.core) return;
  const radio = !S.OPTIONS.showNodeCheckbox && !!S.OPTIONS.showNodeRadio;
  if (radio) {
    clearColumnSelection(ns.ci);
    S.nodeSel.add(ns.key);
  } else if (S.nodeSel.has(ns.key)) {
    S.nodeSel.delete(ns.key);
  } else {
    S.nodeSel.add(ns.key);
  }
  emitSelection(ns.ci);
}

/** 某列当前可见节点是否全部已选（列头「全选框」状态）。 */
export function columnAllSelected(ci) {
  const c = COLS[ci];
  if (!c) return false;
  const set = S.colFilter && S.colFilter[ci];
  let has = false;
  for (let ii = 0; ii < c.items.length; ii++) {
    if (set instanceof Set && !set.has(ii)) continue;
    has = true;
    if (!S.nodeSel.has('c' + ci + 'i' + ii)) return false;
  }
  return has;
}

/** 列头「全选框」：全选 / 清空该列（只作用于筛选后可见的节点）。 */
export function toggleColumnSelection(ci) {
  const c = COLS[ci];
  if (!c) return;
  const all = columnAllSelected(ci);
  const set = S.colFilter && S.colFilter[ci];
  for (let ii = 0; ii < c.items.length; ii++) {
    if (set instanceof Set && !set.has(ii)) continue;
    const k = 'c' + ci + 'i' + ii;
    if (all) S.nodeSel.delete(k);
    else S.nodeSel.add(k);
  }
  emitSelection(ci);
}

/** 逐帧叠加卡内选择框（圆角方框 / 圆形；选中填充蓝 + 白勾/白点）。 */
function drawNodeSelectControls() {
  const L = nodeLead();
  if (!L.check) return;
  const radio = !S.OPTIONS.showNodeCheckbox && !!S.OPTIONS.showNodeRadio;
  const ctx = S.ctx;
  for (const ns of (S.visibleSprites || S.nodeSprites)) {
    if (ns.core || !ns.sp.visible) continue;
    const r = controlRects(ns);
    if (!r || !r.check) continue;
    const b = r.check;
    const on = S.nodeSel.has(ns.key);
    ctx.globalAlpha = Math.max(0.55, Math.min(1, ns.sp.alpha + 0.25));
    ctx.beginPath();
    if (radio) ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, Math.PI * 2);
    else roundRectPath(ctx, b.x, b.y, b.w, b.h, 3 * S.K * r.grow);
    // ⚠️ 不能走 col()：主题映射里 0xffffff 会被换成深色（文字用的），
    // 选择框的未选中底色 / 选中勾和圆点要的是**纯白**，直接用 rgba。
    ctx.fillStyle = on ? col(0x2f6fe4, 1) : 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.strokeStyle = col(on ? 0x2f6fe4 : 0x9fb3cc, 1);
    ctx.lineWidth = 1.2 * S.K * r.grow;
    ctx.stroke();
    if (on) {
      if (radio) {
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.26, b.y + b.h * 0.52);
        ctx.lineTo(b.x + b.w * 0.44, b.y + b.h * 0.72);
        ctx.lineTo(b.x + b.w * 0.76, b.y + b.h * 0.3);
        ctx.strokeStyle = 'rgba(255,255,255,1)';
        ctx.lineWidth = 1.8 * S.K * r.grow;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * 低倍率 LOD：卡片屏幕上太小时不烘纹理，直接画简化色块。
 * 纹理是 3× 烘焙（每张约 0.8MB）、LRU 只缓存 60 张；列一多（50 列约 1400 个节点）
 * 逐帧重烘上千张位图会把页面卡死，节点迟迟画不出来。
 * 阈值来自设置「卡片渲染阈值」（S.CTRL.nodeLodPx，默认 36px；0 = 关闭 LOD）：
 * 15 列约 75px 仍是完整卡片，50 列约 23px 走色块；放大后自动恢复卡片。
 */
const NODE_LOD_DEFAULT = 36;
/** 可读性下限（卡片屏幕宽度 px）：低于此值文字已无法辨认，即使缓存容量够也简化 */
const NODE_LOD_READABLE_PX = 70;

function nodeLodPx() {
  const v = S.CTRL && S.CTRL.nodeLodPx;
  return v != null ? v : NODE_LOD_DEFAULT;
}

/** 往 Path2D 追加一个圆角矩形（LOD 批量绘制用；Path2D 没有 roundRect 的兼容写法） */
function roundRectToPath(p, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
}

/**
 * 首屏纹理预热：挂载阶段先算一次可见列表并同步烘焙这些卡片的纹理。
 * 这样第一帧就是完整卡片，不会在画面刚出现时再逐张烘焙造成一次卡顿。
 * 只预热「当前可见 + 缓存容量以内」的一张屏；其余仍在绘制时按需烘焙。
 */
export function warmVisibleTextures(limit) {
  if (S.hasSelection) return; // 专注模式启动时不处理（正常启动没有选中）
  const max = Math.max(0, Math.min(limit == null ? NODE_TEX_MAX : limit, NODE_TEX_MAX));
  frameNodes(performance.now());
  const list = S.visibleSprites || [];
  for (let i = 0; i < list.length && i < max; i += 1) {
    const ns = list[i];
    if (!ns || ns.core || ns.tex) continue;
    ns.tex = texFor(ns.ci, ns.ii);
  }
}

export function drawNodes() {
  S.hoverIconRects = [];
  const ctx = S.ctx;
  // 把节点绘制裁到「列头下沿」以下：卡片滚到顶部 / 悬停操作栏上探时被干净裁掉，
  // 列头始终完整可见（列头本身最后画，层级更高）。裁剪区与连线 / 端口共用 contentClip()。
  contentClip(ctx);
  let hovered = null;
  let dragged = null;
  const visibleScale = viewS() * (S.searchFit || 1);
  const lodPx = nodeLodPx();
  /*
   * 同屏纹理预算（防 LRU 抖动）：一屏能画出的完整卡片数超过纹理缓存容量时，
   * 每帧都会「淘汰旧图 + 重烘新图」（每张 3× 离屏 canvas + 文字排版），帧率直接崩。
   * 按「每列可见卡片数 × 可见列数 ≤ 容量的 80%」反推 LOD 阈值：
   * 卡片屏幕宽度低于该值就改画简化色块 —— 阈值只随缩放变化，观感稳定。
   * 用户把 LOD 设为 0（强制完整卡片）时不覆盖其设置。
   */
  let adaptiveLod = 0;
  if (lodPx > 0) {
    const visCols = Math.max(1, COLS.length - (S.hiddenCols ? S.hiddenCols.size : 0));
    const texBudget = Math.max(1, Math.floor((NODE_TEX_MAX * 0.95) / visCols));
    const gapK = nodeVGapK() / (S.K || 1);
    const viewH = S.BR.height || 1;
    // 返回「屏幕 px」阈值：viewH * (w/h) / budget
    adaptiveLod = (w, h) => (viewH * w) / (texBudget * (h + gapK));
  }
  /*
   * LOD 色块批量绘制：低倍率一屏可能几百个块，逐个 roundRect+fill+stroke 是几百次栅格化调用。
   * 按「颜色 + 透明度 + 圆角」合并 Path2D，最后每批一次 fill / stroke。
   */
  const lodFill = new Map();
  const lodLine = new Map();
  const qA = v => Math.round(v * 20) / 20;
  const lodLineColor = isLight() ? 0xffffff : 0x1b2b45;
  /*
   * LOD 档抽样：缩小后同屏色块可达几千上万个，逐个塞进 Path2D 的路径构建 / 光栅化
   * 是拖动卡顿的主因之一。按节点行号 ii 取模抽样（与屏幕位置无关，平移时图案稳定不闪），
   * 视觉密度几乎不变；只在可见块数量很大时启用，正常缩放不受影响。
   */
  const lodVis = (S.visibleSprites || []).length;
  const lodSample = lodVis > 4000 ? Math.ceil(lodVis / 4000) : 1;
  // 只画本帧可见列表（100 万节点时不再逐帧扫全表）
  for (const ns of (S.visibleSprites || S.nodeSprites)) {
    const sp = ns.sp;
    if (!sp.visible) continue;
    // 可读性下限：文字已不可辨时即使缓存够也简化（用户把 LOD 设为 0 时整体关闭，不覆盖）
    let lod = lodPx > 0 ? Math.max(lodPx, NODE_LOD_READABLE_PX) : 0;
    if (adaptiveLod && !ns.core) {
      const al = adaptiveLod(ns.cardW || NW, ns.cardH || 30);
      if (al > lod) lod = al;
    }
    if (lod > 0 && !ns.core && (ns.cardW || NW) * S.K * visibleScale < lod) {
      // LOD 档抽样：块数量很大时按行号跳绘（见上方 lodSample 说明）
      if (lodSample > 1 && (ns.ii % lodSample) !== 0) continue;
      const w = (ns.cardW || NW) * S.K;
      let h = (ns.cardH || 30) * S.K;
      const a = sp.alpha;
      const fill = columnAt(S.THEME, ns.ci).dot;
      /*
       * 极小尺寸快路径：块在屏幕上不足约 4px 时，圆角和描边完全不可见 ——
       * 改用直角矩形（rect 比圆角路径便宜得多）并跳过描边批次；
       * 抽样时把被跳过行的高度并进这一块，列带保持连续、不会断成虚线。
       */
      const tiny = h * visibleScale * (S.DPR || 1) < 4;
      if (tiny && lodSample > 1) h = (h + nodeVGapK()) * lodSample - nodeVGapK();
      const r = Math.min(6 * S.K, h / 2);
      const rq = tiny ? 0 : Math.round(r * 2) / 2;
      const fk = fill + '|' + qA(0.9 * a) + '|' + rq;
      let fb = lodFill.get(fk);
      if (!fb) { fb = { path: new Path2D(), style: col(fill, qA(0.9 * a)) }; lodFill.set(fk, fb); }
      if (tiny) fb.path.rect(sp.x, sp.y, w, h);
      else roundRectToPath(fb.path, sp.x, sp.y, w, h, r);
      if (!tiny) {
        const lk = lodLineColor + '|' + qA(0.55 * a) + '|' + rq;
        let lb = lodLine.get(lk);
        if (!lb) { lb = { path: new Path2D(), style: col(lodLineColor, qA(0.55 * a)) }; lodLine.set(lk, lb); }
        roundRectToPath(lb.path, sp.x, sp.y, w, h, r);
      }
      continue;
    }
    /*
     * ⚠️ 拖动期不再用 LOD 色块占位：纹理没烘好就**当场同步烘焙**真实卡片再画，
     * 用户看不到「先色块、后卡片」的闪烁。缓存仍由 LRU 管理；
     * 拖动时新进入视口的卡片通常只有几张，逐张烘焙成本远小于视觉上的色块跳变。
     */
    const tx = ns.tex || (ns.tex = texFor(ns.ci, ns.ii));
    if (!tx) continue;
    if (S.dragNode && ns.key === S.dragNode.key) {
      dragged = ns; // 被拖的卡片最后画，浮在最上面
      continue;
    }
    if (!ns.core && ns.key === S.hoveredKey) {
      hovered = ns;
      continue;
    }
    drawOne(ns, false);
  }
  // LOD 批绘落笔：先填色再描边，与原来逐块的绘制顺序同层
  lodFill.forEach(b => { ctx.fillStyle = b.style; ctx.fill(b.path); });
  ctx.lineWidth = 1;
  lodLine.forEach(b => { ctx.strokeStyle = b.style; ctx.stroke(b.path); });
  if (hovered) {
    /*
     * 悬停卡片单独放宽顶部裁剪：卡片放大 1.05x 并带 14px 外阴影，
     * 第一张卡贴着列头下沿（contentTopY）时，顶边 / 阴影会被 contentClip 裁掉。
     * 上沿的溢出量 = 阴影外扩 + 放大带来的额外上半高，再多留 2px 余量。
     * ⚠️ canvas 的 clip 只能求交集、不能外扩，所以必须先 restore 掉函数入口处的
     * 基础裁剪，再用更宽松的上沿重新 contentClip；画完撤掉、再套回基础裁剪供后续绘制。
     * 列头在 drawLabels 里最后绘制、层级更高，不会被这张卡盖住。
     */
    const hoverTopLift = (14 + (hovered.cardH || 30) * 0.03) * S.K + 2 * S.K;
    ctx.restore(); // 撤销入口处的基础 contentClip
    contentClip(ctx, hoverTopLift); // 放宽上沿后重新裁剪
    drawOne(hovered, true);
    drawHoverIcons(hovered);
    ctx.restore(); // 撤销放宽裁剪
    contentClip(ctx); // 重新套回基础裁剪，供拖拽卡 / 选择控件使用
  }
  if (dragged) drawOne(dragged, false);
  drawNodeSelectControls();
  ctx.restore();
}

/** 命中检测：返回鼠标下的节点（圆心纹理按中心锚点算）。 */
export function pickNode(gx, gy) {
  let best = null;
  let bd = 1e9;
  // 列头裁剪线每帧同一值：循环外取一次（鼠标移动时整表扫一遍，别逐节点算）
  const clipTop = contentTopY();
  // 只判本帧可见节点（100 万节点时鼠标移动不再扫全表）
  for (const ns of (S.visibleSprites || S.nodeSprites)) {
    const sp = ns.sp;
    if (!sp.visible) continue;
    // 便宜的矩形粗筛先做：500 节点时鼠标移动只对命中附近的几张卡做形状判定
    if (!ns.core && (gy < sp.y - 1 || gy > sp.y + (ns.cardH || 30) * S.K + 1)) continue;
    const cs = ns.core ? 1.3 : 1;
    // 普通卡片锚点是左上角，圆心锚点是中心：分别算实际宽高与中心点。
    // 尺寸直接取节点上的逻辑宽高（纹理懒加载，未烘也能命中）。
    const tb = ns.core && S.CTRL.coreDisplay === 'title' ? coreTitleBox() : null;
    const cw0 = ns.core ? 118 : (ns.cardW || NW);
    const ch0 = ns.core ? 118 : (ns.cardH || 30);
    const w = tb ? tb.w / 2 : cw0 * S.K * cs;
    const h = tb ? tb.h / 2 : ch0 * S.K * cs;
    const x0 = ns.core ? sp.x - w : sp.x;
    let y0 = ns.core ? sp.y - h : sp.y;
    const cw = ns.core ? w * 2 : w;
    let ch = ns.core ? h * 2 : h;
    // 被列头裁剪掉的上半部分不可命中（列头按钮优先）
    if (y0 + ch <= clipTop) continue;
    if (y0 < clipTop) {
      ch -= clipTop - y0;
      y0 = clipTop;
    }
    if (gx < x0 || gx > x0 + cw || gy < y0 || gy > y0 + ch) continue;
    // 形状命中：irregular 的削角不算卡片（避免点空白处也选中节点）
    if (!ns.core && !nodeShapeContains(spriteShape(ns), cw, ch, gx - x0, gy - y0)) continue;
    if (gx >= x0 && gx <= x0 + cw && gy >= y0 && gy <= y0 + ch) {
      const cx = ns.core ? sp.x : x0 + cw / 2;
      const cy = ns.core ? sp.y : y0 + ch / 2;
      const d = Math.hypot(gx - cx, gy - cy);
      if (d < bd) {
        bd = d;
        best = ns;
      }
    }
  }
  return best;
}

/**
 * 命中哪一列。
 *
 * 旧实现按「列中心 ±13% 画板宽」判断，两列之间的空白也会被算进最近的一列，
 * 所以在列间距里滚轮也会滚动旁边的列。现在改为命中**该列的实际内容带**：
 *   - 列头胶囊本身（顶部一条）；
 *   - 该高度上的轨道带（有轨道时）+ 节点卡片条带（按圆弧度/对齐算出的卡片 x）。
 * 列与列之间的空白不再归属任何列，返回 -1（滚轮/拖动/悬停共用）。
 */
export function colAt(gx, gy) {
  // 全量展开：列不滚动也不响应拖动（拖动 = 平移画布），列命中一律返回 -1
  if (S.CTRL.layoutMode === 'list') return -1;
  const K = S.K;
  const gapK = (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * K;
  for (let k = 0; k < S.R_FRAC.length; k++) {
    const i = S.R_FRAC[k];
    if (S.hiddenCols.has(i)) continue;
    // 列头胶囊（宽度由 drawLabels 写入 headRects）
    const head = S.headRects[i];
    if (head && head.w != null &&
      gy >= S.BR.top && gy <= S.BR.top + 42 * K &&
      gx >= head.x && gx <= head.x + head.w) return i;
    // 该高度上的内容带：轨道在卡片左侧，无轨道时只算卡片
    const p = circlePos(i, gy);
    if (!p) continue;
    const cardW = ((COLS[i] && COLS[i].cardW) || NW) * K;
    const cardX = nodeXOf(i, cardW, p.x, gapK);
    const left = S.CTRL.colTrackMode === 'none' ? cardX : Math.min(cardX, p.x - 24 * K);
    const right = cardX + cardW;
    if (gx >= left && gx <= right) return i;
  }
  return -1;
}
