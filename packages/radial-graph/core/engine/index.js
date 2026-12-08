/**
 * Canvas 2D 驾驶舱渲染引擎 —— 引擎入口。
 *
 * 设计（对齐原 PixiJS 版的性能策略）：
 *   1) 节点卡片预烘焙到离屏 canvas，逐帧 drawImage 批绘制（非 DOM/非每帧重绘文字）
 *   2) 轨道 / 连线 / 列车 / 光晕全部用 Canvas 2D 路径绘制
 *   3) 弧位移 / 滚动 offset 纯数学计算，不触发 layout
 *   4) board rect 只在 resize 时读一次并缓存
 *
 * 数据由页面通过 startEngine({ cols }) 注入（关系板三列：多列节点），
 * 组件本身不再包含任何静态 mock 数据。
 * 逐帧图层顺序：orbit → rail → wire → labels → coreFx → nodes → trains
 */
import { S, COLS, TRAIN_TPL, DEFAULT_CTRL, ZMIN, ZMAX } from './state';
import { resolveTheme } from '../theme';
import { $, on, offAll } from './dom';
import { readBR, makeArcCx, fitColsZoom, updateZoomUI, headOffsetTarget, viewS, viewX, viewY, contentOffsetY, stepHeadShift, stepSearchFit, searchFitTarget, stepPanAnim } from './geometry';
import { stepLayoutAnim, applyLegendLayout } from './layout';
import { buildRelations, beginRelationsBuild, buildRelationsForChunk } from './relations';
import { normalizeLinks } from './links';
import { buildFullGraphSvg } from './svg';
import { buildTextures, rebuildColumnTextures, invalidateNodeTextures } from './textures';
import { buildNodes, beginNodesBuild, beginColumnBuild, appendColumnBuild, finishColumnBuild, finishNodesBuild, measureListContent, frameNodes, drawWires, drawNodes, drawPorts, applyColumnFilter, warmVisibleTextures } from './nodes';
import { drawOrbit, drawCoreFx } from './core';
import { buildLabels, drawRails, drawLabels, drawEmptyColumns, applyFitCenter } from './rails';
import { buildTrains, moveTrains, drawTrains } from './trains';
import { drawPageBars } from './pagebars';
import { bindInteraction, bindToolbar, applyBgMode, updatePlayBtn, buildLegend, buildNodeWidthControls, buildNodeHeightControls, refreshHeadNodeWidths, drawBirdView, clearSelection, openNodeDrawer, positionColFilterPanel, closeColFilter, exportGraphJson, pickGraphFile, toggleFullscreen, positionScrollCtrls, applyPendingCenter, pageBarsBand, applyControlLayout, toggleColumn, setColumnVisible, getHiddenCols, getColumnColors } from './interaction';
import { DISPLAY_TEXTS } from '../config/displayTexts';
import { yieldMain } from '@graph/shared/utils/yieldMain';

/* 当前运行实例的 stop；重复调用 startEngine 时先停掉上一个实例 */
let activeStop = null;

/**
 * 整图导出（`renderFullGraphPages`）进行中。
 *
 * ⚠️ 导出按「固定倍率 + 逐块平移」截图再拼页：中途只要有一次 `recalc()`
 * （ResizeObserver / 窗口 resize / 全屏切换），`resizeCanvas()` 会把 S.DPR 改回屏幕值、
 * `fitColsZoom()` 会把 S.Z 改回适配值 —— 后面的分块就按另一套倍率截出来，
 * 拼图大小 / 位置对不上（用户看到的「导出图片断裂」）。所以导出期间锁住 recalc。
 */
let fullGraphRendering = false;
/** 整图导出期间被挡下的数据刷新（页面轮询 / 重新生成）—— 导出收尾后再应用 */
let pendingGraphData = null;

/** 按钮级显隐开关（页面 props 注入，默认 true）。 */
const FEATURE_OPTION_KEYS = [
  'showColumnCount',
  'showColumnAdd',
  'showColumnImport',
  'showColumnExport',
  'showColumnFilter',
  'showNodeDrag',
  'showNodeCheckbox',
  'showNodeRadio',
  'showNodeAdd',
  'showNodeInfo',
  'showNodeEdit',
  'showNodeDelete',
  'showNodeJump',
  'showWires',
  'showWireDelete',
  'showWireCreate'
];

/* ---------- 画布尺寸（DPR 处理，等价于 Pixi autoDensity） ---------- */

/*
 * 交互期降分辨率：拖动 / 滚轮 / 缩放 / 鸟瞰拖动时按 DPR=1 渲染（像素数降到 1/4，高 DPI
 * 屏上拖动才会跟手），停止交互约 220ms 后自动恢复屏幕 DPR（静止时依旧高清）。
 */
let renderFast = false;

function resizeCanvas() {
  const w = Math.max(320, S.boardEl.clientWidth);
  const h = Math.max(320, S.boardEl.clientHeight);
  S.DPR = renderFast ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(w * S.DPR);
  const ph = Math.round(h * S.DPR);
  /*
   * ⚠️ 给 canvas.width/height 赋**相同的值也会清空画布**。
   * 启动时 recalc 可能被 rAF / 260ms 定时器 / ResizeObserver 重复调用；
   * 每次都 resize + 重建节点会让画面「闪一下空白再重画」。尺寸没变就只同步 CSS。
   */
  if (S.canvas.width !== pw) S.canvas.width = pw;
  if (S.canvas.height !== ph) S.canvas.height = ph;
  S.canvas.style.width = w + 'px';
  S.canvas.style.height = h + 'px';
}

/* ---------- 主循环 ---------- */

/* 页头 / 页尾列带：把当前可见列带的 left/width/centers/top/bottom（CSS px）推给 Vue。
   「跟随列宽」「自定义宽度对齐」、条目与列头逐一对齐，以及「跟随图谱」的纵向定位都要它；
   铺满模式也照常推送。值没变（取整后）就不重复推送。
   ⚠️ 与画布**逐帧同帧**推送（只保留 16ms 合并）：页头 / 页尾要和图谱一体移动，
   不能节流成「先画布动、条带稍后追」，拖动时会明显脱节。 */
let pageBarsBandKey = '';
let pageBarsBandAt = 0;
function syncPageBarsBand(now) {
  if (typeof S.OPTIONS.onPageBarsLayout !== 'function') return;
  if (now - pageBarsBandAt < 16) return;
  pageBarsBandAt = now;
  const band = pageBarsBand();
  if (!band) {
    if (pageBarsBandKey === 'none') return;
    pageBarsBandKey = 'none';
    S.OPTIONS.onPageBarsLayout(null);
    return;
  }
  const key = Math.round(band.left) + '|' + Math.round(band.width) + '|' +
    band.centers.map((c) => Math.round(c)).join(',') + '|' +
    Math.round(band.top) + '|' + (band.bottom == null ? 'x' : Math.round(band.bottom));
  if (key === pageBarsBandKey) return;
  pageBarsBandKey = key;
  S.OPTIONS.onPageBarsLayout(band);
}

/**
 * 是否存在「持续动画」：
 * 有 → 每帧重绘；没有 → 空闲时按 200ms 节流（脏渲染，见 drawFrame）。
 * 注意把所有随时间变化的来源列全：平移/缩放/布局缓动、列自动滚动、动车、流光点、
 * 端口脉冲、面板联动缓动、列头/搜索条的过渡位移。
 */
function sceneAnimating() {
  if (S.panDrag || S.dragCi >= 0 || S.dragNode || S.wireDrag) return true;
  if (S.BIRD && S.BIRD.drag) return true; // 鸟瞰图拖动视口：保持逐帧重绘，视口框跟手
  if (S.panAnim || S.zoomAnim || S.layoutAnim || S.fitCentering || S.centerPendingKey) return true;
  if (S.CTRL.contentSpeed > 0) {
    for (let i = 0; i < COLS.length; i += 1) {
      const c = COLS[i];
      if (!c) continue;
      // 只有真正会跑自动滚动的列才逐帧重绘；行程不足一张卡而静止的列不在此列
      if (c.autoScroll || (S.hasSelection && (c.focusMaxOff || 0) > 0)) return true;
    }
  }
  if (S.CTRL.colTrainsVisible || S.CTRL.coreTrainVisible) return true;
  if (S.CTRL.wireFlow && S.OPTIONS.showWires) return true;
  if (S.hoverPortKey) return true;
  if (Math.abs(S.pvTarget.s - S.pv.s) > 0.002 ||
    Math.abs(S.pvTarget.x - S.pv.x) > 0.3 ||
    Math.abs(S.pvTarget.y - S.pv.y) > 0.3) return true;
  if (Math.abs(S.headShift - headOffsetTarget()) > 0.2) return true;
  if (Math.abs(S.searchFit - searchFitTarget()) > 0.002) return true;
  for (let i = 0; i < COLS.length; i += 1) {
    if (COLS[i] && COLS[i].offAnim) return true;
  }
  return false;
}

/**
 * 构建完成后先**同步画一帧**，再通知 onReady。
 * 否则 onReady（压测页据此收起 loading 遮罩）会先于首帧执行：10 万 / 100 万首帧
 * 还要同步烘焙可见卡片纹理，遮罩收起后画面会先空一下再出现，看起来像「闪了两次」。
 * 画完再收起遮罩，用户看到的就是「遮罩 → 图谱」一次切换。
 */
function drawFirstFrame() {
  S.needFrame = true;
  S.last = performance.now();
  S.fpsT = S.last;
  try {
    drawFrame(S.last);
  } catch (e) {
    if (!S.frameErrorLogged) {
      S.frameErrorLogged = true;
      if (typeof console !== 'undefined' && console.error) console.error('[radialGraph] first frame error', e);
    }
  }
}

function frame(now) {
  if (!S.alive) return;
  /*
   * 整帧兜底：任何一处绘制抛错都不能让 requestAnimationFrame 循环断掉。
   * 循环一旦断掉，画布停在半帧状态 —— 后续节点还在旧坐标、posMap 也缺项，
   * 表现就是「线和节点脱离」；这里保证错误只影响当前帧本身，下一帧继续。
   */
  try {
    drawFrame(now);
  } catch (e) {
    if (!S.frameErrorLogged) {
      S.frameErrorLogged = true;
      if (typeof console !== 'undefined' && console.error) console.error('[radialGraph] frame error', e);
    }
  } finally {
    // 帧率按 rAF 循环统计（脏渲染跳过的帧也算，避免空闲时 FPS 显示掉到 5）
    S.frames += 1;
    if (now - S.fpsT >= 1000) {
      const fps = $('#fps');
      if (fps) fps.textContent = Math.round((S.frames * 1000) / (now - S.fpsT));
      S.frames = 0;
      S.fpsT = now;
    }
    if (S.alive) S.rafId = requestAnimationFrame(frame);
  }
}

/** 指针输入会影响画面的状态签名：签名没变就不用重绘（同一张卡内 / 空白处移动） */
function inputVisualSig() {
  let colHover = '';
  for (let i = 0; i < COLS.length; i += 1) colHover += COLS[i] && COLS[i].hover ? '1' : '0';
  return (S.hoveredKey || '') + '|' + (S.hoverPortKey || '') + '|' + (S.hoverPortSide || '') +
    '|' + (S.hoverIcon || '') + '|' + (S.hoverWire || '') + '|' + (S.hoverColBtn || '') +
    '|' + S.hoverColEmpty + '|' + S.hoverColFilter + '|' + colHover;
}

function drawFrame(now) {
  const ctx = S.ctx;
  const dt = Math.min(50, now - S.last);
  S.last = now;
  /*
   * 脏渲染：场景静止（无交互 / 无持续动画 / 无数据变更）时跳过绘制，
   * 每 200ms 兜底重绘一次（异步图片加载、外部数据变更最迟 200ms 内可见）。
   * 交互和动画仍走每帧 60fps，不影响拖动 / 悬停手感。
   */
  const animating = sceneAnimating();
  // 交互期降分辨率：拖动 / 滚轮 / 缩放 / 鸟瞰拖动（或交互后 220ms 内）走 DPR=1，
  // 静止后恢复屏幕 DPR。仅在高 DPI（>1.05）时才需要；切换时重设画布并强制重画一帧。
  const devDpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const interacting = !fullGraphRendering && devDpr > 1.05 && (
    S.panDrag || S.dragCi >= 0 || S.dragNode || S.wireDrag ||
    (S.BIRD && S.BIRD.drag) ||
    (now - (S.interactUntil || 0) < 220)
  );
  if (interacting !== renderFast) {
    renderFast = interacting;
    resizeCanvas();
    S.needFrame = true;
  }
  if (!S.needFrame && !animating && now - S.lastDraw < 200) return;
  // 指针移动驱动的重绘：悬停状态没变化就不画（同一张卡内移动 / 空白处移动）
  if (S.inputFrame && !animating) {
    const sig = inputVisualSig();
    S.inputFrame = false;
    if (sig === S.lastInputSig && now - S.lastDraw < 200) return;
    S.lastInputSig = sig;
  } else {
    S.inputFrame = false;
  }
  S.needFrame = false;
  S.lastDraw = now;
  stepHeadShift(dt);
  stepSearchFit(dt);
  const pvE = Math.min(1, dt * 0.012);
  S.pv.s += (S.pvTarget.s - S.pv.s) * pvE;
  S.pv.x += (S.pvTarget.x - S.pv.x) * pvE;
  S.pv.y += (S.pvTarget.y - S.pv.y) * pvE;
  if (Math.abs(S.pvTarget.s - S.pv.s) < 0.002 && Math.abs(S.pvTarget.x - S.pv.x) < 0.3 && Math.abs(S.pvTarget.y - S.pv.y) < 0.3) {
    S.pv.s = S.pvTarget.s;
    S.pv.x = S.pvTarget.x;
    S.pv.y = S.pvTarget.y;
  }
  stepLayoutAnim(now);
  stepPanAnim(now); // 聚焦模式：节点居中平移缓动
  // 适配居中：绘制前按真实列头 / 卡片布局校正 panX（布局过渡期间逐帧跟随，首帧即正确不抖）
  if (S.fitCentering && !fullGraphRendering) {
    if (S.viewTouched || (S.CTRL.viewMode || 'fit') !== 'fit') S.fitCentering = false;
    else {
      applyFitCenter();
      if (!S.layoutAnim && !S.zoomAnim) S.fitCentering = false; // 过渡结束、pan 稳定后关闭
    }
  }
  // 搜索条占位：整体等比缩放（顶部锚定 + 水平居中），列头不会被裁掉
  const fit = S.searchFit;
  const sc = S.DPR * viewS() * fit;
  const tx = S.DPR * (fit * viewX() + (1 - fit) * (S.BR.left + S.BR.width / 2));
  const ty = S.DPR * (fit * (viewY() + contentOffsetY()));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S.canvas.width, S.canvas.height);
  ctx.setTransform(sc, 0, 0, sc, tx, ty);
  ctx.imageSmoothingEnabled = true;
  // 固定 high 质量重采样（与参考实现一致）：不再按输入/运动在 low/high 间切换。
  // 切换本身就会让卡片文字时粗时细、滚动观感发跳；参考项目全程 high 也足够流畅。
  ctx.imageSmoothingQuality = 'high';
  drawOrbit();
  drawRails();
  frameNodes(now, dt); // 传入本帧时长：列滚动按时间推进，掉帧 / 高刷屏都保持匀速平滑
  applyPendingCenter(); // 聚焦模式：按本帧最终布局位置开始居中缓动
  const running = !S.globalPause && !S.globalSearchPause;
  drawCoreFx(dt, running);
  moveTrains(dt, running);
  drawTrains();
  drawWires(now); // 连线层级高于轨道 / 动车，低于节点卡片
  drawNodes();
  drawPorts(); // 源/目标端口圆点画在节点之上
  drawEmptyColumns(); // 空列占位（虚线框 + 新增按钮）
  drawLabels(); // 列头工具栏永远在最上层：节点滚动 / 悬停操作栏都不能盖住它
  drawPageBars(); // 页头 / 页尾总览条：作为画布内容绘制（与图谱同坐标 / 同裁剪）
  syncPageBarsBand(now); // 列带推送（Vue 侧仍用于横向对齐等）
  positionScrollCtrls(); // 每列「上滑/下滑」按钮跟随列底部
  if (S.colFilterCi >= 0) positionColFilterPanel(); // 列筛选面板跟随列头（缩放 / 平移 / 布局动画）
  if (S.BIRD.open) drawBirdView(); // 鸟瞰图小地图（独立 canvas，跟随缩放 / 平移每帧刷新）
}

/**
 * 启动时的 rAF / 260ms 定时器 / ResizeObserver 都会调 recalc。
 * 如果画板尺寸、DPR、搜索条占位都没变，重复 recalc 只会重建 10 万 / 100 万节点
 * （且 resizeCanvas 会清空画布）→ 视觉上「渲染一次、空白、再渲染一次」。
 * 这里做一次轻量判断，真正有变化才重算。
 */
function recalcNeeded() {
  const w = Math.max(320, S.boardEl.clientWidth);
  const h = Math.max(320, S.boardEl.clientHeight);
  if (w !== S.BR.width || h !== S.BR.height) return true;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (dpr !== S.DPR) return true;
  const bar = document.querySelector('.stage-search');
  const barVisible = !!(bar && bar.getClientRects && bar.getClientRects().length);
  const atTop = !!(bar && bar.dataset.vpos === 'top' && S.OPTIONS.searchVisible);
  if (atTop !== S.searchAtTop) return true;
  if (barVisible && S.OPTIONS.searchVisible && !atTop) {
    const bh = bar.getBoundingClientRect().height;
    if (Math.abs(bh - (S.bottomBarH || 0)) > 0.5) return true;
    const br = S.boardEl.getBoundingClientRect();
    const sr = bar.getBoundingClientRect();
    const fit = Math.max(0.5, searchFitTarget());
    const ub = S.BR.top + (sr.top - br.top) / fit - 12;
    if (S.usableBottomY == null || Math.abs(ub - S.usableBottomY) > 0.5) return true;
  } else if (!S.OPTIONS.searchVisible && (S.bottomBarH || 0) !== 0) {
    return true;
  }
  return false;
}

/** 量画板尺寸 / 搜索条占位（recalc 与渐进式构建共用）。 */
function measureSceneInputs() {
  readBR();
  resizeCanvas();
  const bar = document.querySelector('.stage-search');
  // 搜索栏在画布上半部（data-vpos=top）时改用「画板顶部让位」（见 applyControlLayout 写的
  // --rg-search-top），不再按底部留白缩放，也不再限制悬停栏的底部边界。
  S.searchAtTop = !!(bar && bar.dataset.vpos === 'top' && S.OPTIONS.searchVisible);
  // 搜索条被页面隐藏（如全屏时 show-search=false）→ display:none，尺寸量出来是 0。
  // 这时沿用上次量到的高度：否则预留空间突然归零，圆心区域会跟着可用中心跳一下。
  const barVisible = !!(bar && bar.getClientRects && bar.getClientRects().length);
  if (barVisible) {
    S.bottomBarH = S.searchAtTop ? 0 : bar.getBoundingClientRect().height;
  } else if (!S.OPTIONS.searchVisible) {
    S.bottomBarH = 0;
  }
  // 可用区下沿：把搜索条上沿换算到世界坐标（内容按 searchFit 顶部锚定缩放）
  if (S.boardEl && bar && barVisible && S.OPTIONS.searchVisible && !S.searchAtTop) {
    const br = S.boardEl.getBoundingClientRect();
    const sr = bar.getBoundingClientRect();
    const fit = Math.max(0.5, searchFitTarget());
    S.usableBottomY = S.BR.top + (sr.top - br.top) / fit - 12;
    // 搜索条上沿（画板内 CSS 坐标）：悬停操作栏的边界每次按当前缩放 / 平移换算到世界坐标，
    // 不能用上面按 /fit 估算的 usableBottomY（缩放后偏低，导致明明还有位置却提前翻转）
    S.barTopCss = sr.top - br.top;
  } else {
    S.usableBottomY = null;
    S.barTopCss = null;
  }
}

/** 构建完成后按画板尺寸校正视图（recalc 与渐进式构建共用）。 */
function finalizeView() {
  // 节点副本已重建：专注布局缓存作废，下一帧按当前选中重建
  S.focusLayout = new Map();
  S.focusSig = '';
  // 首次挂载 / 尺寸变化（ResizeObserver、全屏）后，若用户还没手动平移缩放，
  // 按新尺寸重新适配居中 —— 否则 panY 仍按旧高度计算，列头会被画布顶部裁掉、整体偏上。
  if (!S.viewTouched) {
    fitColsZoom();
  } else if (S.CTRL.layoutMode === 'list') {
    // 尺寸变化（全屏 / 窗口）后即使保留用户视图，也保证列头不被画布顶部裁掉
    const headTop = 6 * S.K;
    const fit = S.searchFit || 1;
    const pct = S.CTRL.listTopPadPct != null ? S.CTRL.listTopPadPct : 0;
    const safe = Math.max(24 * S.K, (S.BR.height || 1) * (pct / 100));
    const screenTop = fit * (headTop * S.Z + S.panY);
    if (screenTop < safe) S.panY += (safe - screenTop) / fit;
  }
}

/** 画板尺寸变化后重建标签 / 节点 / 动车，并更新底部搜索条占位高度。 */
function recalc() {
  /* 整图导出中：不重排（会改画布尺寸 / DPR / 视图），否则分块截图倍率对不上 */
  if (fullGraphRendering) return;
  S.needFrame = true; // 布局 / 尺寸变化后必须重绘一次
  measureSceneInputs();
  // 全量展开：先量出内容总高，弧线几何（buildLabels / buildNodes 都读它）才是对的
  measureListContent();
  buildLabels();
  buildNodes();
  buildTrains();
  finalizeView();
}

/* ---------- 启动 / 停止 ---------- */

/**
 * 由 graphData 构造引擎内部 cols 数组（摆位用）。
 * - columns 提供时：按 columns 顺序建列，node.column 先按 id 匹配、数字再按下标；
 * - columns 省略时：按 node.column 首次出现顺序派生列（demo/压测常用）。
 * 节点对象原样进 items（带各自 display 字段 + id + column）。
 */
function buildCols(data) {
  const rawCols = data && Array.isArray(data.columns) ? data.columns : [];
  const nodes = data && Array.isArray(data.nodes) ? data.nodes : [];
  const cols = rawCols.map(c => Object.assign({}, c, { items: [] }));
  const idToCi = new Map();
  cols.forEach((c, ci) => { if (c.id != null) idToCi.set(String(c.id), ci); });
  const implicit = new Map();
  const ensure = (val) => {
    const key = String(val);
    if (idToCi.has(key)) return idToCi.get(key);
    if (implicit.has(key)) return implicit.get(key);
    const ci = cols.length;
    cols.push({ id: val, name: key, type: 'point', speed: 1, items: [] });
    idToCi.set(key, ci);
    implicit.set(key, ci);
    return ci;
  };
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (!node) continue;
    let cv = node.column;
    if (cv == null) cv = node.ci;
    let ci;
    if (rawCols.length && typeof cv === 'number' && cv >= 0 && cv < rawCols.length) ci = cv;
    else if (cv != null) ci = ensure(cv);
    else ci = ensure('_default');
    cols[ci].items.push(node);
  }
  return cols;
}

/** 注入一份 graphData：{ columns?, nodes, links }。规范化边表 + 重建 COLS。 */
function setData(data) {
  const cols = buildCols(data);
  S.links = normalizeLinks(data && data.links);
  setCols(cols);
}

/** 把注入的列结构写入共享 COLS（原地替换，保持数组引用）。列只负责摆位，不含连线。 */
function setCols(cols) {
  COLS.length = 0;
  S.hiddenCols = new Set(); // 新数据：图例隐藏状态复位
  S.colFilter = {}; // 新数据：列筛选复位
  S.colFilterCi = -1;
  S.hoverColFilter = -1;
  S.nodeSel = new Set(); // 节点选择复位
  S.dragNode = null;
  S.colSelRects = [];
  S.colFilterRects = [];
  S.removedRels = new Set(); // 新数据：手动取消的关联复位
  S.extraRels = []; // 新数据：手动新增的关联复位
  S.wireDrag = null;
  S.wireDeleteRects = [];
  S.hoverWire = '';
  (cols || []).forEach((c) => {
    COLS.push({ ...c, off: 0, pause: false, hover: false, drag: false, dir: c.dir || 1 });
  });
  S.R_FRAC = COLS.map((c, i) => i);
  S.ARC_CX = makeArcCx(COLS.length || 3);
  S.ARC_CX_TO = S.ARC_CX.slice();
  S.layoutAnim = null;
  S.TRAIN_CFG = COLS.map((c, i) => ({ ci: i, ...TRAIN_TPL[i % TRAIN_TPL.length] }));
}

/** 重进页面时把运行态恢复为初始值。 */
function resetRuntime(data, ctrl) {
  S.alive = true;
  S.frameErrorLogged = false;
  S.globalPause = false;
  S.globalSearchPause = false;
  S.hasSelection = false;
  S.activeKeys = new Set();
  S.activeRels = new Set();
  S.hitKeys = new Set();
  S.selectedKey = null;
  S.weakOnly = false;
  S.dragCi = -1;
  S.panDrag = false;
  S.spaceDown = false;
  S.OPTIONS.dragEnabled = false;
  S.OPTIONS.zoomEnabled = false;
  S.OPTIONS.searchVisible = false;
  S.OPTIONS.onPageBarsChange = null;
  S.OPTIONS.onPageBarsLayout = null;
  FEATURE_OPTION_KEYS.forEach((k) => {
    S.OPTIONS[k] = true;
  });
  S.searchFit = 1;
  S.usableBottomY = null;
  S.barTopCss = null;
  S.CONTENT_Y0 = 0;
  S.CONTENT_H = 0;
  S.Z = 1;
  S.panX = 0;
  S.panY = 0;
  S.pv = { s: 1, x: 0, y: 0 };
  S.pvTarget = { s: 1, x: 0, y: 0 };
  S.panAnim = null;
  /*
   * 视图相关状态是模块级单例、会在引擎实例之间残留 —— 必须在这里复位：
   * 否则用户手动缩放过（viewTouched=true）之后再重挂引擎（切换视图方式 / 模式 / 重新生成），
   * finalizeView() 会因残留的 viewTouched 跳过 fitColsZoom，新实例停在 Z=1、pan=0，
   * 表现为「适配全景 / 自适应等操作全部失效」。
   */
  S.viewTouched = false;
  S.fitCentering = false;
  S.zoomAnim = null;
  S.layoutAnim = null;
  S.centerPendingKey = '';
  S.frames = 0;
  S.needFrame = true;
  S.lastDraw = 0;
  S.inputFrame = false;
  S.lastInputSig = '';
  S.progressiveBuildRunning = false;
  S.coreTrainAng = 0;
  S.TEX = {};
  S.nodeSprites = [];
  S.colSprites = [];
  S.visibleSprites = [];
  S.forceAllSprites = false;
  S.TRAINS = [];
  S.railGeom = [];
  S.railLabels = [];
  S.colHeads = [];
  S.headRects = [];
  S.colHeadButtons = [];
  S.hoverColBtn = '';
  S.colEmptyAddRects = [];
  S.hoverColEmpty = -1;
  S.hoverIcon = '';
  S.headShift = 0;
  S.relations = [];
  S.adjacency = new Map();
  S.relMap = new Map();
  S.children = new Map();
  S.parents = new Map();
  S.posMap = new Map();
  S.removedRels = new Set();
  S.extraRels = [];
  S.links = [];
  S.nodeIndex = new Map();
  S.keyId = new Map();
  S.wireDrag = null;
  S.wireDeleteRects = [];
  S.hoverWire = '';
  S.focusLayout = new Map();
  S.focusSig = '';
  S.focusRev = 0;
  S.focusWasActive = false;
  S.listeners = [];
  S.timers = [];
  // 运行控制重置为 ControlModal.vue 的 DEFAULT_CTRL（唯一维护点），再叠加页面传入的 ctrl 预设
  Object.assign(S.CTRL, DEFAULT_CTRL, ctrl || {});
  // 节点宽度 / 高度按列 id 存储，列数/列配置是动态的，不能挂在 DEFAULT_CTRL 上共享引用
  S.CTRL.nodeWidths = {};
  S.CTRL.nodeHeights = {};
  setData(data);
}

/** 写入圆心文案 / 徽标；空值回落 DISPLAY_TEXTS（大屏默认校名）。 */
function applyCoreOptions(core) {
  const c = core || {};
  S.CORE = {
    title: c.title || DISPLAY_TEXTS.schoolName,
    type: c.type || DISPLAY_TEXTS.drawer.coreType,
    desc: c.desc || DISPLAY_TEXTS.drawer.coreDesc,
    // coreLogo: 空 / null = 不画（默认）；字符串 = 自定义图片
    logoSrc: Object.prototype.hasOwnProperty.call(c, 'logoSrc') ? c.logoSrc : null
  };
}

/**
 * 启动引擎（Vue mounted 后调用）。
 * @param {{ graphData?: {columns?:Array, nodes:Array, links:Array}, dragEnabled?: boolean, zoomEnabled?: boolean, onNodeActivate?: Function }} [options]
 * @returns {{ stop: Function, setInteractionOptions: Function, setGraphData: Function }}
 */
export function startEngine(options) {
  fullGraphRendering = false; // 上一个实例若在导出中被停掉，锁不能带过来
  pendingGraphData = null;
  const opts = options || {};
  const onReady = typeof opts.onReady === 'function' ? opts.onReady : null;
  /*
   * 构建进度回调（Vue 加载层用）：percent 0–100（纯渲染构建），phase 见下，detail 附节点/列进度。
   * 只按整数百分比节流上报（最多约 100 次）；回调异常绝不影响构建。
   */
  const onBuildProgress = typeof opts.onBuildProgress === 'function' ? opts.onBuildProgress : null;
  let lastBuildPercent = -1;
  function reportBuild(percent, phase, detail) {
    if (!onBuildProgress) return;
    try {
      const p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
      if (p === lastBuildPercent && phase !== 'done') return;
      lastBuildPercent = p;
      onBuildProgress({ percent: p, phase: phase, detail: detail || null });
    } catch (e) {
      /* 进度回调异常不能打断构建 */
    }
  }
  const graphData = opts.graphData || { columns: opts.columns, nodes: opts.nodes, links: opts.links };
  const nodes = graphData && Array.isArray(graphData.nodes) ? graphData.nodes : [];
  const boardEl = $('#board');
  if (!boardEl || !nodes.length) {
    return {
      stop() {},
      setInteractionOptions() {},
      setGraphData() {}
    };
  }

  // 防御：同一页面若被重复初始化，先停掉上一个循环
  if (activeStop) activeStop();

  resetRuntime(graphData, opts.ctrl);
  if (typeof window !== 'undefined') { window.__rgS = S; window.__rgCols = COLS; } // TEMP DEBUG
  // 换肤：node/head/core/track/train 皮肤名 + 每列颜色 + 连线颜色（见 theme/）
  S.THEME = resolveTheme(opts.theme);
  applyCoreOptions(opts.core);
  S.OPTIONS.dragEnabled = !!opts.dragEnabled;
  S.OPTIONS.wheelEnabled = !!opts.wheelEnabled;
  S.OPTIONS.zoomEnabled = !!opts.zoomEnabled;
  S.OPTIONS.searchVisible = !!opts.searchVisible;
  // 图例 / 鸟瞰图面板：进来是否展开（页面 props legendOpen / birdOpen，默认展开）
  S.OPTIONS.defaultLegendOpen = opts.legendOpen !== false;
  S.OPTIONS.defaultBirdOpen = opts.birdOpen !== false;
  // 每列「新增」显隐：支持 true/false（全部列）、数组（列 id 白名单）、对象（列 id → bool）、
  // 或函数 (column, index) => boolean —— 页面按自己的业务（能创建哪些列）自行判断
  (function normalizeColumnAdd() {
    const v = opts.columnAddMap;
    if (typeof v === 'function') {
      S.OPTIONS.columnAddPred = v;
    } else if (v === true) {
      S.OPTIONS.columnAddPred = () => true;
    } else if (v === false) {
      S.OPTIONS.columnAddPred = () => false;
    } else if (Array.isArray(v)) {
      const set = new Set(v.map(String));
      S.OPTIONS.columnAddPred = (col) => !!(col && set.has(String(col.id)));
    } else {
      const map = v && typeof v === 'object' ? v : {};
      S.OPTIONS.columnAddPred = (col, ci) => {
        const id = col && col.id != null && String(col.id) !== '' ? String(col.id) : 'ci' + ci;
        return map[id];
      };
    }
  })();
  // 按钮级显隐：未传 = 显示；显式传 false 才隐藏
  FEATURE_OPTION_KEYS.forEach((k) => {
    S.OPTIONS[k] = opts[k] !== false;
  });
  // 连线「取消」按列排除：列 id 数组（这些列相关的连线不显示红 ✕）
  S.OPTIONS.wireDeleteExclude = Array.isArray(opts.wireDeleteExclude) ? opts.wireDeleteExclude.map(String) : [];
  S.ACTIONS.onNodeActivate = typeof opts.onNodeActivate === 'function' ? opts.onNodeActivate : null;
  S.ACTIONS.onNodeAction = typeof opts.onNodeAction === 'function' ? opts.onNodeAction : null;
  S.ACTIONS.onColumnAction = typeof opts.onColumnAction === 'function' ? opts.onColumnAction : null;
  S.ACTIONS.onGraphImport = typeof opts.onGraphImport === 'function' ? opts.onGraphImport : null;
  /* 导入按钮点击：存在时由页面自定义导入窗口（不再弹默认文件选择器） */
  S.ACTIONS.onImportRequest = typeof opts.onImportRequest === 'function' ? opts.onImportRequest : null;
  S.ACTIONS.onWireCreate = typeof opts.onWireCreate === 'function' ? opts.onWireCreate : null;
  S.ACTIONS.onWireDelete = typeof opts.onWireDelete === 'function' ? opts.onWireDelete : null;
  S.ACTIONS.onViewChange = typeof opts.onViewChange === 'function' ? opts.onViewChange : null;
  S.ACTIONS.onNodeReorder = typeof opts.onNodeReorder === 'function' ? opts.onNodeReorder : null;
  S.ACTIONS.onNodeSelection = typeof opts.onNodeSelection === 'function' ? opts.onNodeSelection : null;
  S.ACTIONS.onNodeClick = typeof opts.onNodeClick === 'function' ? opts.onNodeClick : null;
  S.ACTIONS.onNodeClear = typeof opts.onNodeClear === 'function' ? opts.onNodeClear : null;
  S.ACTIONS.onNodeInfo = typeof opts.onNodeInfo === 'function' ? opts.onNodeInfo : null;
  /* 列显隐变化（内建图例 / 外部图例 / 搜索跳转都会触发） */
  S.ACTIONS.onColumnVisibility = typeof opts.onColumnVisibility === 'function' ? opts.onColumnVisibility : null;
  // 页头 / 页尾总览条显隐 / 尺寸回调（bindToolbar 里绑定开关并立即同步一次）
  S.OPTIONS.onPageBarsChange = typeof opts.onPageBarsChange === 'function' ? opts.onPageBarsChange : null;
  // 「跟随列宽」列带推送（主循环里节流；只在 pageBarWidthMode === 'cols' 时计算）
  S.OPTIONS.onPageBarsLayout = typeof opts.onPageBarsLayout === 'function' ? opts.onPageBarsLayout : null;
  pageBarsBandKey = '';
  pageBarsBandAt = 0;

  S.boardEl = boardEl;
  S.recalcFn = recalc;
  // 页头 / 页尾总览条条目（画在画布内容里；readBR 会按它上下内缩内容区）
  S.PAGEBARS = {
    header: Array.isArray(opts.pageHeaderItems) ? opts.pageHeaderItems : [],
    footer: Array.isArray(opts.pageFooterItems) ? opts.pageFooterItems : []
  };
  // 先应用控件位置（顶部搜索条会写 --rg-search-top，画板顶部让位），再量画板尺寸
  applyControlLayout();
  const canvas = document.createElement('canvas');
  canvas.className = 'pixi-canvas';
  boardEl.appendChild(canvas);
  S.canvas = canvas;
  S.ctx = canvas.getContext('2d', { alpha: true });

  readBR();
  resizeCanvas();
  reportBuild(0, 'prepare');
  buildTextures();
  reportBuild(15, 'prepare');
  /*
   * 渐进式构建（压测页通过 ctrl.progressiveBuild 开启）：
   * 关系按「相邻列」分块、节点按「列」分块，每块之间 setTimeout 让出主线程，
   * loading 动画不会冻住，也不会出现一条几百 ms 的同步长任务。
   * 构建期间不启动主循环；完成后统一 finalizeView + 预热首屏纹理再开始绘制。
   */
  const progressive = !!(S.CTRL && S.CTRL.progressiveBuild);
  if (progressive) {
    bindToolbar();
    bindInteraction();
    applyBgMode();
    updatePlayBtn();
    S.progressiveBuildRunning = true;
    startProgressiveBuild();
  } else {
    buildRelations();
    reportBuild(45, 'relations');
    recalc();
    reportBuild(85, 'layout');
    fitColsZoom();
    // 首屏纹理预热（挂载阶段、画面尚未出现）：避免第一帧逐张烘焙造成启动卡顿
    warmVisibleTextures();
    reportBuild(96, 'textures');
    bindToolbar();
    bindInteraction();
    applyBgMode();
    updatePlayBtn();
    // 首帧先画出来，再通知页面收遮罩（见 drawFirstFrame 注释）
    drawFirstFrame();
    reportBuild(100, 'done');
    if (onReady) setTimeout(() => { if (S.alive && onReady) onReady(); }, 0);
  }

  /** 渐进式构建：关系逐列间隔 → 节点逐列，每块让出主线程，最后开始绘制。 */
  function startProgressiveBuild() {
    measureSceneInputs();
    const ctx = beginRelationsBuild();
    /* 进度权重：关系 15→30，节点 30→95，收尾 98，完成 100（buildTextures 已上报 15） */
    const relTotal = ctx ? ctx.total : 1;
    let relDone = 0;
    let totalNodes = 0;
    for (let i = 0; i < COLS.length; i += 1) {
      totalNodes += (COLS[i] && Array.isArray(COLS[i].items)) ? COLS[i].items.length : 0;
    }
    totalNodes = Math.max(1, totalNodes);
    let nodesDone = 0;
    reportBuild(15, 'relations', { done: 0, total: relTotal });
    const REL_CHUNK = 2000; // 每帧最多建 2000 条关系
    function stepGaps() {
      if (!S.alive) { S.progressiveBuildRunning = false; return; }
      if (ctx && relDone < relTotal) {
        const end = Math.min(relTotal, relDone + REL_CHUNK);
        buildRelationsForChunk(ctx, relDone, end);
        relDone = end;
        reportBuild(15 + Math.min(15, Math.round(15 * relDone / Math.max(1, relTotal))), 'relations', { done: relDone, total: relTotal });
        yieldMain().then(stepGaps);
        return;
      }
      measureListContent();
      buildLabels();
      beginNodesBuild();
      reportBuild(30, 'nodes', { done: 0, total: totalNodes, column: 1, columns: COLS.length });
      let ci = 0;
      let colPlan = null;
      let colK = 0;
      const NODE_BUILD_CHUNK = 2000; // 每帧最多建 2000 个精灵，单块保持 ~10–20ms
      function stepColumns() {
        if (!S.alive) { S.progressiveBuildRunning = false; return; }
        if (ci < COLS.length) {
          if (!colPlan) { colPlan = beginColumnBuild(ci); colK = 0; }
          const end = Math.min(colPlan.n, colK + NODE_BUILD_CHUNK);
          appendColumnBuild(colPlan, colK, end);
          nodesDone += end - colK;
          colK = end;
          reportBuild(30 + Math.min(65, Math.round(65 * nodesDone / totalNodes)), 'nodes', {
            done: nodesDone,
            total: totalNodes,
            column: ci + 1,
            columns: COLS.length
          });
          if (colK < colPlan.n) { yieldMain().then(stepColumns); return; }
          finishColumnBuild(colPlan);
          colPlan = null;
          ci += 1;
          yieldMain().then(stepColumns);
          return;
        }
        finishNodesBuild();
        buildTrains();
        finalizeView();
        warmVisibleTextures();
        reportBuild(98, 'textures');
        S.progressiveBuildRunning = false;
        drawFirstFrame(); // 先画首帧，再收遮罩
        reportBuild(100, 'done');
        S.rafId = requestAnimationFrame(frame);
        if (onReady) onReady();
      }
      stepColumns();
    }
    stepGaps();
  }

  // 窗口尺寸 / 全屏变化后重建几何（整图导出中跳过，见 fullGraphRendering）
  on(window, 'resize', () => {
    clearTimeout(window._rz);
    window._rz = setTimeout(() => {
      if (S.alive && !fullGraphRendering) recalc();
    }, 160);
  });
  on(document, 'fullscreenchange', () => {
    setTimeout(() => {
      if (S.alive && !fullGraphRendering) recalc();
    }, 220);
  });

  // 画板尺寸变化（挂载时布局尚未定型 / 字体加载后高度变化）也要重建几何，
  // 否则画布停在挂载瞬间的高度，内容按旧高度居中，看起来整体偏上。
  let ro = null;
  let roRaf = 0;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      if (!S.alive || roRaf) return;
      roRaf = requestAnimationFrame(() => {
        roRaf = 0;
        if (S.alive && !fullGraphRendering && recalcNeeded()) recalc();
      });
    });
    ro.observe(boardEl);
  }
  // 首帧后再补一次（搜索条高度 / 布局定型可能晚于挂载）；尺寸没变就不重复重建
  const settleTimer = setTimeout(() => {
    if (S.alive && recalcNeeded()) recalc();
  }, 260);
  requestAnimationFrame(() => {
    if (S.alive && recalcNeeded()) recalc();
  });

  // 渐进式构建由 startProgressiveBuild 在构建完成后启动主循环
  if (!progressive) {
    S.last = performance.now();
    S.fpsT = S.last;
    S.rafId = requestAnimationFrame(frame);
  }

  function stop() {
    if (!S.alive) return;
    S.progressiveBuildRunning = false;
    S.alive = false;
    activeStop = null;
    cancelAnimationFrame(S.rafId);
    S.timers.forEach(clearInterval);
    S.timers = [];
    clearTimeout(window._rz);
    clearTimeout(settleTimer);
    if (roRaf) cancelAnimationFrame(roRaf);
    if (ro) ro.disconnect();
    ro = null;
    offAll();
    if (S.canvas && S.canvas.parentNode) S.canvas.parentNode.removeChild(S.canvas);
    const wm = document.getElementById('wireModal');
    if (wm && wm.parentNode) wm.parentNode.removeChild(wm);
    S.boardEl = null;
    S.canvas = null;
    S.ctx = null;
    S.ACTIONS.onNodeActivate = null;
    S.ACTIONS.onNodeAction = null;
    S.ACTIONS.onColumnAction = null;
    S.ACTIONS.onGraphImport = null;
    S.ACTIONS.onWireCreate = null;
    S.ACTIONS.onWireDelete = null;
    S.ACTIONS.onViewChange = null;
    S.ACTIONS.onNodeReorder = null;
    S.ACTIONS.onNodeSelection = null;
    S.ACTIONS.onNodeClick = null;
    S.ACTIONS.onNodeClear = null;
    S.ACTIONS.onNodeInfo = null;
  }

  /**
   * 运行期切换交互开关（对应页面 props 的 watch）。
   * 关闭拖动时顺便结束进行中的平移/列拖动，避免卡在拖拽状态。
   */
  function setInteractionOptions(next) {
    if (!S.alive || !next) return;
    /* 整图导出中：卡片宽度 / 列头变化会触发重排 + 重置缩放，跳过 */
    if (fullGraphRendering) return;
    S.needFrame = true;
    if (typeof next.dragEnabled === 'boolean') S.OPTIONS.dragEnabled = next.dragEnabled;
    if (typeof next.wheelEnabled === 'boolean') S.OPTIONS.wheelEnabled = next.wheelEnabled;
    if (typeof next.zoomEnabled === 'boolean') S.OPTIONS.zoomEnabled = next.zoomEnabled;
    /* 搜索栏运行期显隐（设置面板「界面」页签）：显隐会改变占位 / 让位，需要重新量画板 */
    if (typeof next.searchVisible === 'boolean' && S.OPTIONS.searchVisible !== next.searchVisible) {
      S.OPTIONS.searchVisible = next.searchVisible;
      // 渐进式构建期间不重排（否则会和分帧构建抢同一份列/节点状态）
      if (typeof S.recalcFn === 'function' && !S.progressiveBuildRunning) S.recalcFn();
    }
    if (Array.isArray(next.wireDeleteExclude)) S.OPTIONS.wireDeleteExclude = next.wireDeleteExclude.map(String);
    // 页面 watcher 每次都会传全部开关，只有列头三段按钮的**值**真的变了才需要重烘「列头同宽」的卡片
    let columnBtnsChanged = false;
    let cardLeadChanged = false;
    const filterWasOn = !!S.OPTIONS.showColumnFilter;
    FEATURE_OPTION_KEYS.forEach((k) => {
      if (typeof next[k] !== 'boolean') return;
      const changed = S.OPTIONS[k] !== next[k];
      if (changed && k.indexOf('showColumn') === 0) columnBtnsChanged = true;
      if (changed && (k === 'showNodeDrag' || k === 'showNodeCheckbox' || k === 'showNodeRadio')) {
        cardLeadChanged = true;
      }
      S.OPTIONS[k] = next[k];
    });
    if (columnBtnsChanged) {
      refreshHeadNodeWidths();
      buildNodeWidthControls();
      buildNodeHeightControls();
    }
    // 卡内「拖动 / 选择框」显隐会改变卡片内容排版（圆点右移）+ 列头全选框宽度 → 重烘 + 重排
    if (cardLeadChanged) {
      if (!S.OPTIONS.showNodeCheckbox && !S.OPTIONS.showNodeRadio) S.nodeSel = new Set();
      COLS.forEach((c, ci) => rebuildColumnTextures(ci));
      buildLabels();
      applyLegendLayout(true);
      S.focusSig = '';
    }
    // 关掉「列筛选」：清掉已生效的筛选并复位，否则筛选会留在画面上却无从取消
    if (filterWasOn && !S.OPTIONS.showColumnFilter) {
      closeColFilter();
      if (Object.keys(S.colFilter || {}).length) {
        S.colFilter = {};
        measureListContent();
        buildNodes();
        buildLabels();
        S.focusSig = '';
      }
    }
    // 关掉拖拽建连（或整层连线）时顺便结束进行中的拖拽，避免卡在 wireDrag 状态
    if (!S.OPTIONS.showWireCreate || !S.OPTIONS.showWires) {
      S.wireDrag = null;
      if (S.canvas) S.canvas.style.cursor = '';
    }
    // 关掉连线删除（或整层连线）时清掉悬停红线状态
    if (!S.OPTIONS.showWireDelete || !S.OPTIONS.showWires) S.hoverWire = '';
    if (!S.OPTIONS.dragEnabled) {
      if (S.dragCi >= 0 && COLS[S.dragCi]) COLS[S.dragCi].drag = false;
      S.dragCi = -1;
      S.panDrag = false;
      if (S.canvas) S.canvas.style.cursor = '';
    }
  }

  /** 运行期替换列数据（重新拉取 graph 时使用）。 */
  function setGraphData(data, opts) {
    /* 整图导出中：数据重排会把画布 / 缩放打回屏幕口径，先记下，导出收尾后再应用 */
    if (fullGraphRendering) {
      pendingGraphData = { data: data, opts: opts };
      return;
    }
    const nodes = data && Array.isArray(data.nodes) ? data.nodes : [];
    if (!S.alive || !nodes.length) return;
    // 写操作后的数据刷新：保留当前缩放 / 平移，避免每次都像刷新页面一样重新缩放
    const keepView = !!(opts && opts.keepView);
    const prevView = keepView ? { z: S.Z, x: S.panX, y: S.panY } : null;
    setData(data);
    S.hasSelection = false;
    S.activeKeys = new Set();
    S.activeRels = new Set();
    S.hitKeys = new Set();
    S.selectedKey = null;
    S.pvTarget = { s: 1, x: 0, y: 0 };
    buildRelations();
    buildTextures();
    recalc();
    if (prevView) {
      S.zoomAnim = null;
      S.Z = prevView.z;
      S.panX = prevView.x;
      S.panY = prevView.y;
      updateZoomUI();
    } else {
      fitColsZoom();
    }
    buildLegend();
    // 列变了：设置里的「节点宽度 / 高度」按列重新生成（按列 id 保留已设置的值）
    buildNodeWidthControls();
    buildNodeHeightControls();
  }

  /** 当前视图（页面可用于保存/恢复平移缩放，如自定义画布） */
  function getView() {
    return { z: S.Z, x: S.panX, y: S.panY };
  }

  /** 恢复视图；程序化设置不触发 onViewChange（避免页面保存时自激） */
  function setView(view) {
    if (!S.alive || !view) return;
    S.needFrame = true;
    S.zoomAnim = null;
    const z = Number(view.z);
    if (Number.isFinite(z)) S.Z = Math.max(ZMIN, Math.min(ZMAX, z));
    if (Number.isFinite(Number(view.x))) S.panX = Number(view.x);
    if (Number.isFinite(Number(view.y))) S.panY = Number(view.y);
    updateZoomUI();
  }

  /** 当前 graphData 快照（{columns,nodes,links}）—— 导出前临时替换 / 恢复用 */
  function snapshotData() {
    const columns = COLS.map(c => ({
      id: c.id, name: c.name, type: c.type, speed: c.speed, loop: c.loop, cardWidth: c.cardWidth
    }));
    const nodes = [];
    for (let ci = 0; ci < COLS.length; ci += 1) {
      const c = COLS[ci];
      const items = Array.isArray(c.items) ? c.items : [];
      const colRef = c.id != null ? c.id : ci;
      for (let ii = 0; ii < items.length; ii += 1) {
        const node = items[ii];
        if (!node) continue;
        // 节点缺 column 时补一份浅拷贝，避免恢复时落进隐式列
        if (node.column == null && node.ci == null) nodes.push(Object.assign({}, node, { column: colRef }));
        else nodes.push(node);
      }
    }
    const links = (S.links || []).map(l => ({ from: l.from, to: l.to, dir: l.dir, kind: l.kind }));
    return { columns, nodes, links };
  }

  /** 某列当前可见的 item 下标（应用图例隐藏 / 列筛选） */
  function visibleItemIdx(ci) {
    const c = COLS[ci];
    if (!c || !Array.isArray(c.items)) return [];
    /* 存在筛选（哪怕是空集 = 一个都不选）就按集合走；只有没有条目才是「不筛选」 */
    const set = S.colFilter && S.colFilter[ci];
    const use = set instanceof Set ? set : null;
    const out = [];
    for (let i = 0; i < c.items.length; i += 1) if (!use || use.has(i)) out.push(i);
    return out;
  }

  /**
   * 「按如图导出」用的数据：当前可见列 + 列筛选后的节点 + 当前画出来的关系。
   * 与画布同一口径（隐藏列沿 relNext 组合可达；手动增删关联已在 S.relations 里）。
   */
  function getLiveGraphData() {
    const columns = [];
    const nodes = [];
    const keptIds = new Set();
    for (let ci = 0; ci < COLS.length; ci += 1) {
      if (S.hiddenCols.has(ci)) continue;
      const c = COLS[ci];
      const colId = c.id != null ? c.id : ('c' + ci);
      columns.push({ id: colId, name: c.name, type: c.type, speed: c.speed, loop: c.loop, cardWidth: c.cardWidth });
      const idxs = visibleItemIdx(ci);
      for (let k = 0; k < idxs.length; k += 1) {
        const ii = idxs[k];
        const node = c.items[ii];
        if (!node) continue;
        nodes.push(node);
        keptIds.add(node.id != null ? String(node.id) : ('c' + ci + 'i' + ii));
      }
    }
    // 当前画出来的关系（手动增删已在 S.relations 里），按 id 回写，不再需要下标重映射
    const links = [];
    for (const rel of S.relations || []) {
      if (rel.fromId == null || rel.toId == null) continue;
      if (!keptIds.has(String(rel.fromId)) || !keptIds.has(String(rel.toId))) continue;
      links.push({
        from: rel.fromId,
        to: rel.toId,
        dir: rel.both ? 'both' : (rel.dir === 'rtl' ? 'rtl' : 'ltr'),
        kind: rel.kind
      });
    }
    return { columns, nodes, links };
  }

  /**
   * 导出前临时按一份列数据重绘（data 模式图片导出：按勾选裁剪后出图）。
   * 返回 restore()：完整恢复列数据与引擎运行态。
   *
   * ⚠️ `setCols` 会把图例隐藏 / 列筛选 / 节点勾选 / 手动增删的连线 / 列滚动偏移
   * 一并复位（它是「换数据」的语义），所以恢复必须发生在 setGraphData **之后**，
   * 并按原状态重建关系与列布局。
   */
  function beginExportRender(data) {
    const nodes = data && Array.isArray(data.nodes) ? data.nodes : [];
    if (!S.alive || !nodes.length) return { restore() {} };
    const saved = {
      data: snapshotData(),
      view: getView(),
      hidden: new Set(S.hiddenCols),
      filter: Object.assign({}, S.colFilter),
      nodeSel: new Set(S.nodeSel),
      removedRels: new Set(S.removedRels),
      extraRels: (S.extraRels || []).slice(),
      selection: {
        selectedKey: S.selectedKey,
        hasSelection: S.hasSelection,
        activeKeys: new Set(S.activeKeys),
        activeRels: new Set(S.activeRels),
        hitKeys: new Set(S.hitKeys),
        hoveredKey: S.hoveredKey,
        pvTarget: Object.assign({}, S.pvTarget)
      },
      rowState: COLS.map(c => ({ off: c.off || 0, pause: !!c.pause, hover: !!c.hover })),
      rFrac: Array.isArray(S.R_FRAC) ? S.R_FRAC.slice() : null,
      trainCfg: (S.TRAIN_CFG || []).map(cfg => Object.assign({}, cfg))
    };
    closeColFilter();
    S.hiddenCols = new Set();
    S.colFilter = {};
    setGraphData(data, { keepView: false });
    return {
      restore() {
        if (!S.alive) return;
        setGraphData(saved.data, { keepView: true });
        /* setCols 复位过的运行态：数据重建之后按原值恢复 */
        S.hiddenCols = saved.hidden;
        S.colFilter = saved.filter;
        S.nodeSel = saved.nodeSel;
        S.removedRels = saved.removedRels;
        S.extraRels = saved.extraRels;
        if (saved.rFrac) S.R_FRAC = saved.rFrac;
        if (saved.trainCfg && saved.trainCfg.length) S.TRAIN_CFG = saved.trainCfg;
        saved.rowState.forEach((state, ci) => {
          const c = COLS[ci];
          if (!c) return;
          c.off = state.off;
          c.pause = state.pause;
          c.hover = state.hover;
          c.drag = false;
        });
        /* 恢复后的关系 / 筛选列 / 隐藏列要重新生效 */
        buildRelations();
        Object.keys(saved.filter).forEach(key => {
          const ci = Number(key);
          if (Number.isFinite(ci) && COLS[ci]) applyColumnFilter(ci);
        });
        applyLegendLayout(true);
        buildLegend();
        /* 选中态 / 悬停 / 聚焦（focusSig 清空 = 下一帧按恢复的集合重算） */
        const sel = saved.selection;
        S.selectedKey = sel.selectedKey;
        S.hasSelection = sel.hasSelection;
        S.activeKeys = sel.activeKeys;
        S.activeRels = sel.activeRels;
        S.hitKeys = sel.hitKeys;
        S.hoveredKey = sel.hoveredKey;
        S.pvTarget = sel.pvTarget;
        S.focusSig = '';
        setView(saved.view);
      }
    };
  }

  /** 等一帧（分块渲染整图用） */
  function nextEngineFrame() {
    return new Promise(resolve => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 16);
    });
  }

  /** 整图导出前的运行态快照（分页截图 / 矢量 SVG 共用）。 */
  function saveFullGraphState() {
    return {
      dpr: S.DPR,
      width: S.canvas.width,
      height: S.canvas.height,
      cssW: S.canvas.style.width,
      cssH: S.canvas.style.height,
      z: S.Z,
      x: S.panX,
      y: S.panY,
      pv: { s: S.pv.s, x: S.pv.x, y: S.pv.y },
      pvTarget: { s: S.pvTarget.s, x: S.pvTarget.x, y: S.pvTarget.y },
      searchFit: S.searchFit,
      headShift: S.headShift,
      zoomAnim: S.zoomAnim,
      panAnim: S.panAnim,
      centerPendingKey: S.centerPendingKey,
      viewTouched: S.viewTouched,
      globalPause: S.globalPause,
      layoutMode: S.CTRL ? S.CTRL.layoutMode : null,
      viewMode: S.CTRL ? S.CTRL.viewMode : null,
      nodeLodPx: S.CTRL ? S.CTRL.nodeLodPx : null,
      searchVisible: S.OPTIONS ? S.OPTIONS.searchVisible : null,
      hoveredKey: S.hoveredKey,
      hoverWire: S.hoverWire,
      hoverColBtn: S.hoverColBtn,
      hoverColFilter: S.hoverColFilter,
      hoverIcon: S.hoverIcon,
      nodeSel: new Set(S.nodeSel)
    };
  }

  /**
   * 进入整图导出态：全量展开、关 LOD、关搜索占位、清交互痕迹、暂停动画，并锁住 recalc。
   *
   * ⚠️ `recalc()` 必须在 `fullGraphRendering = true` **之前**跑 —— 锁上之后 recalc 会直接 return。
   */
  function enterFullGraphMode(saved) {
    if (S.CTRL) {
      S.CTRL.layoutMode = 'list';
      S.CTRL.viewMode = 'fit';
      S.CTRL.nodeLodPx = 0;
    }
    if (S.OPTIONS) S.OPTIONS.searchVisible = false;
    /* 清掉悬停 / 勾选态：导出图里不要这些交互痕迹 */
    S.hoveredKey = '';
    S.hoverWire = '';
    S.hoverColBtn = '';
    S.hoverColFilter = -1;
    S.hoverIcon = '';
    S.nodeSel = new Set();
    S.pv = { s: 1, x: 0, y: 0 };
    S.pvTarget = { s: 1, x: 0, y: 0 };
    S.searchFit = 1;
    S.zoomAnim = null;
    S.panAnim = null;
    S.centerPendingKey = '';
    S.headShift = headOffsetTarget();
    recalc();
    fitColsZoom();
    /*
     * 冻结整图导出期间的一切「会改倍率 / 列位置」的东西：
     *   - 锁 recalc（异步的 ResizeObserver / resize 不会再改 DPR / Z）
     *   - 取消列布局缓动，并直接落到目标列位（否则 620ms 内列还在滑，分块各截各的）
     *   - 暂停内容滚动 / 动车 / 光效（同一块画布多次截图才拼得起来）
     */
    fullGraphRendering = true;
    // 整图导出需要全部节点坐标（尤其 SVG 一次成图）→ 布局走全量遍历
    S.forceAllSprites = true;
    S.layoutAnim = null;
    S.zoomAnim = null;
    if (Array.isArray(S.ARC_CX_TO) && S.ARC_CX_TO.length) S.ARC_CX = S.ARC_CX_TO.slice();
    buildLabels();
    S.viewTouched = true;
    S.globalPause = true;
  }

  /** 退出整图导出态：解锁、恢复布局 / 倍率 / 视图，并处理导出期间被挡下的数据刷新。 */
  function leaveFullGraphMode(saved) {
    /* 先解锁：下面的 recalc() 要按恢复后的屏幕口径重算画布 / 视图 */
    fullGraphRendering = false;
    S.forceAllSprites = false;
    S.viewTouched = saved.viewTouched;
    S.globalPause = saved.globalPause;
    /* 倍率恢复成默认（已烘好的高分辨率纹理留着，LRU 会淘汰，屏幕绘制只是降采样） */
    S.EXPORT_TEX_SCALE = 0;
    if (S.CTRL) {
      if (saved.layoutMode !== null) S.CTRL.layoutMode = saved.layoutMode;
      if (saved.viewMode !== null) S.CTRL.viewMode = saved.viewMode;
      if (saved.nodeLodPx !== null) S.CTRL.nodeLodPx = saved.nodeLodPx;
    }
    if (S.OPTIONS && saved.searchVisible !== null) S.OPTIONS.searchVisible = saved.searchVisible;
    S.nodeSel = saved.nodeSel;
    S.centerPendingKey = saved.centerPendingKey;
    recalc();
    S.hoveredKey = saved.hoveredKey;
    S.hoverWire = saved.hoverWire;
    S.hoverColBtn = saved.hoverColBtn;
    S.hoverColFilter = saved.hoverColFilter;
    S.hoverIcon = saved.hoverIcon;
    S.Z = saved.z;
    S.panX = saved.x;
    S.panY = saved.y;
    S.pv = saved.pv;
    S.pvTarget = saved.pvTarget;
    S.searchFit = saved.searchFit;
    S.headShift = saved.headShift;
    S.zoomAnim = saved.zoomAnim;
    S.panAnim = saved.panAnim;
    updateZoomUI();
    /*
     * 导出期间被挡下的数据刷新（页面轮询 / 重新生成）放到宏任务里应用：
     * 组件在导出返回后还会执行 beginExportRender 的 restore()（恢复导出前的数据），
     * 这里等它跑完再把最新数据盖上去，避免「导出一次把新数据吃回去」。
     */
    if (pendingGraphData) {
      const pending = pendingGraphData;
      pendingGraphData = null;
      setTimeout(() => {
        if (S.alive && pending) setGraphData(pending.data, pending.opts);
      }, 0);
    }
  }

  /**
   * 导出**整图（高清、1:1、可分页）** —— 不缩小画面，按设计尺寸分块渲染：
   *   1. 临时切「全量展开」布局（fixed 模式也铺全）、关 LOD、关搜索占位、清交互痕迹
   *   2. 只做宽度适配定横向范围；纵向按真实内容高度（不压缩）
   *   3. 以 1:1 设计尺寸 × 倍率（1x–4x）分块截图；**优先一张长图** ——
   *      倍率装不下浏览器单画布上限时自动降到能一张装下的最高倍率，1x 都装不下才分页
   *   4. 结束后完整还原屏幕状态
   * 返回 { pages: canvas[], width, height, pageWidth, pageHeight, pagesX, pagesY, dpr }
   */
  async function renderFullGraphPages(scale, shouldCancel) {
    if (!S.alive || !S.canvas || !S.boardEl) return null;
    const saved = saveFullGraphState();
    try {
      enterFullGraphMode(saved);
      const fitZ = S.Z || 1;
      const fitOffsetY = contentOffsetY();
      const x0 = (0 - S.panX) / fitZ;
      const x1 = (S.BR.width - S.panX) / fitZ;
      const y0 = (0 - S.panY - fitOffsetY) / fitZ;
      const viewH = S.BR.height / fitZ;
      /* 底部多留一点：全量展开时轨道 / 动车在内容下方还会伸出约 30K（见 geomForBend），
         不留会把最后一列的车头 / 轨道端点切掉，看起来像「没导全」。 */
      const nodeBottom = S.CONTENT_H > 0 ? (S.CONTENT_Y0 + S.CONTENT_H + 34 * S.K) : (y0 + viewH);
      const y1 = Math.max(y0 + viewH, nodeBottom);
      const contentW = Math.max(1, x1 - x0);
      const contentH = Math.max(1, y1 - y0);

      /* 倍率：1x / 2x / 3x / 4x（弹窗里选，非整数会取整） */
      const requested = Math.max(1, Math.min(4, Math.round(Number(scale) || 1)));
      const MAX_SIDE = 32767; // Chrome 单画布边长上限
      const MAX_PIXELS = 128e6; // 单画布面积上限（约 512MB）——再大容易 toBlob 失败 / 掉帧
      const sizeAt = d => ({
        w: Math.max(1, Math.ceil(contentW * d)),
        h: Math.max(1, Math.ceil(contentH * d))
      });
      const fitsOne = (w, h) => w <= MAX_SIDE && h <= MAX_SIDE && w * h <= MAX_PIXELS;
      /* 默认优先「一张长图」：请求的倍率装不下单张时，自动降到仍能一张装下的最高倍率
         （不低于 1x），避免动辄变成 -01/-02 分页 zip。1x 都装不下才真正分页。 */
      let dpr = requested;
      let full = sizeAt(dpr);
      if (!fitsOne(full.w, full.h)) {
        const at1 = sizeAt(1);
        if (fitsOne(at1.w, at1.h)) {
          let lo = 1;
          let hi = dpr;
          for (let i = 0; i < 24; i += 1) {
            const mid = (lo + hi) / 2;
            const f = sizeAt(mid);
            if (fitsOne(f.w, f.h)) lo = mid;
            else hi = mid;
          }
          dpr = Math.max(1, Math.floor(lo * 100) / 100);
          full = sizeAt(dpr);
        }
      }
      /* 连 1x 都装不下一张的超大图才会分页 —— 此时所有分页画布同时在内存里，
         整份导出的总像素再压一道预算（约 800MB），避免 4x 直接把标签页打爆。 */
      const MAX_TOTAL = 200e6;
      if (contentW * contentH * dpr * dpr > MAX_TOTAL) {
        let lo = 1;
        let hi = dpr;
        for (let i = 0; i < 24; i += 1) {
          const mid = (lo + hi) / 2;
          if (contentW * contentH * mid * mid <= MAX_TOTAL) lo = mid;
          else hi = mid;
        }
        dpr = Math.max(1, Math.floor(lo * 100) / 100);
        full = sizeAt(dpr);
      }
      const fullW = full.w;
      const fullH = full.h;
      const pageW = Math.min(fullW, MAX_SIDE);
      const pagesX = Math.max(1, Math.ceil(fullW / pageW));
      const pageH = Math.min(fullH, MAX_SIDE, Math.max(1, Math.floor(MAX_PIXELS / pageW)));
      const pagesY = Math.max(1, Math.ceil(fullH / pageH));
      const pages = [];
      for (let py = 0; py < pagesY; py += 1) {
        for (let px = 0; px < pagesX; px += 1) {
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.min(pageW, fullW - px * pageW));
          cv.height = Math.max(1, Math.min(pageH, fullH - py * pageH));
          pages.push(cv);
        }
      }
      const pageCtxs = pages.map(cv => cv.getContext('2d'));
      /* 页面预铺白底：拼页后直接编码，不再需要额外一份同尺寸的 flatten 画布 */
      pageCtxs.forEach((c2, index) => {
        if (!c2) return;
        c2.fillStyle = '#ffffff';
        c2.fillRect(0, 0, pages[index].width, pages[index].height);
      });

      /* 卡片纹理按导出倍率重烘（懒加载 + LRU 60 张，内存可控）：3x/4x 导出要真像素，
         不能把 3× 纹理再放大 —— 那样字号边缘会发糊。 */
      S.EXPORT_TEX_SCALE = Math.ceil(dpr);
      invalidateNodeTextures();

      S.DPR = dpr;
      S.canvas.width = Math.round(S.BR.width * dpr);
      S.canvas.height = Math.round(S.BR.height * dpr);
      S.canvas.style.width = S.BR.width + 'px';
      S.canvas.style.height = S.BR.height + 'px';
      S.Z = 1;
      S.pv = { s: 1, x: 0, y: 0 };
      S.pvTarget = { s: 1, x: 0, y: 0 };
      S.searchFit = 1;
      S.headShift = headOffsetTarget();
      S.zoomAnim = null;
      S.panAnim = null;
      S.centerPendingKey = '';
      updateZoomUI();

      const tileW = S.BR.width;
      const tileH = S.BR.height;
      const cols = Math.max(1, Math.ceil(contentW / tileW));
      const rows = Math.max(1, Math.ceil(contentH / tileH));
      const tilePxW = S.canvas.width;
      const tilePxH = S.canvas.height;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (typeof shouldCancel === 'function' && shouldCancel()) return null;
          /*
           * 兜底：万一还有别的路径把倍率 / 画布尺寸 / 缩放改了（外部 recalc、别的导出），
           * 这一块就会按屏幕口径截出来、和前后块接不上 —— 每块截图前按本次导出口径重设。
           */
          if (S.DPR !== dpr || S.canvas.width !== tilePxW || S.canvas.height !== tilePxH) {
            S.DPR = dpr;
            S.canvas.width = tilePxW;
            S.canvas.height = tilePxH;
          }
          S.Z = 1;
          S.pv = { s: 1, x: 0, y: 0 };
          S.pvTarget = { s: 1, x: 0, y: 0 };
          S.searchFit = 1;
          S.headShift = headOffsetTarget();
          S.zoomAnim = null;
          S.panAnim = null;
          S.layoutAnim = null;
          if (Array.isArray(S.ARC_CX_TO) && S.ARC_CX_TO.length) S.ARC_CX = S.ARC_CX_TO.slice();
          S.panX = -(x0 + c * tileW);
          S.panY = -(y0 + r * tileH) - contentOffsetY();
          await nextEngineFrame();
          await nextEngineFrame();
          const tx0 = c * tilePxW;
          const ty0 = r * tilePxH;
          const tx1 = tx0 + tilePxW;
          const ty1 = ty0 + tilePxH;
          for (let index = 0; index < pages.length; index += 1) {
            const cv = pages[index];
            const octx = pageCtxs[index];
            if (!octx) continue;
            const px = index % pagesX;
            const py = Math.floor(index / pagesX);
            const px0 = px * pageW;
            const py0 = py * pageH;
            const px1 = px0 + cv.width;
            const py1 = py0 + cv.height;
            const ix0 = Math.max(tx0, px0);
            const iy0 = Math.max(ty0, py0);
            const ix1 = Math.min(tx1, px1);
            const iy1 = Math.min(ty1, py1);
            if (ix1 <= ix0 || iy1 <= iy0) continue;
            octx.drawImage(
              S.canvas,
              ix0 - tx0, iy0 - ty0, ix1 - ix0, iy1 - iy0,
              ix0 - px0, iy0 - py0, ix1 - ix0, iy1 - iy0
            );
          }
        }
      }
      return { pages, width: fullW, height: fullH, pageWidth: pageW, pageHeight: pageH, pagesX, pagesY, dpr };
    } finally {
      leaveFullGraphMode(saved);
    }
  }

  /**
   * 导出**整图（真矢量 SVG）** —— 不分页、不截图：
   * 复用 `enterFullGraphMode` 的全量展开 / 清交互 / 暂停，再按世界坐标把整张图
   * 交给 `engine/svg.js` 生成一个 SVG 文档；PNG / PDF 由调用方按倍率栅格化。
   *
   * 返回 `{ svg, width, height }`；`null` = 取消 / 没有可导出的内容。
   */
  async function renderFullGraphSvg(options) {
    if (!S.alive || !S.canvas || !S.boardEl) return null;
    const saved = saveFullGraphState();
    try {
      enterFullGraphMode(saved);
      /* 竖排确定性：不吃上一次滚动 / 平滑滚动残留的列偏移 */
      COLS.forEach(c => {
        c.off = 0;
        c.offAnim = null;
        c.pause = false;
        c.drag = false;
        c.hover = false;
      });
      /* 先跑一次列头绘制：三列无轨道时节点按 S.headRects 对齐，矢量导出要用最新值 */
      drawLabels();
      /* frameNodes 会填 S.posMap（全量展开 + 全局暂停，不会滚动） */
      frameNodes(performance.now());
      return await buildFullGraphSvg(options);
    } finally {
      leaveFullGraphMode(saved);
    }
  }

  activeStop = stop;
  // clearSelection 暴露给页面：删除确认里选「取消高亮」时调用
  /** 运行期修改圆心文案 / 徽标（能力图谱内嵌时按页面切换）。 */
  function setCoreTexts(core) {
    /* 整图导出中：重排会改画布 / 缩放，跳过 */
    if (fullGraphRendering) return;
    if (!S.alive) return;
    applyCoreOptions(core);
    recalc();
  }

  /** 运行期换肤：重建卡片 / 动车纹理与列头，再重排（轨道 / 圆心的颜色按帧读取，无需重建）。 */
  function setTheme(theme) {
    /* 整图导出中：换肤会重建纹理 / 列布局并重置缩放，跳过 */
    if (fullGraphRendering) return;
    if (!S.alive) return;
    S.needFrame = true;
    S.THEME = resolveTheme(theme);
    buildTextures(); // 卡片 + 动车纹理（配色烘焙在纹理里）
    buildNodes();
    buildLabels();
    applyLegendLayout(true);
    S.focusSig = '';
    if (typeof drawBirdView === 'function' && S.BIRD.open) drawBirdView();
  }

  /** 运行期更新页头 / 页尾总览条条目（Vue 的 pageHeaderItems / pageFooterItems 变化时调用） */
  function setPageBarItems(header, footer) {
    S.PAGEBARS = {
      header: Array.isArray(header) ? header : [],
      footer: Array.isArray(footer) ? footer : []
    };
    S.needFrame = true;
    if (S.alive && typeof S.recalcFn === 'function') S.recalcFn(); // 条带有无 → 内容区上下内缩变化
  }

  return { stop, setInteractionOptions, setGraphData, clearSelection, openNodeDrawer, setTheme, setCoreTexts, getView, setView, resetView: () => fitColsZoom(), setPageBarItems, getCtrlOptions: () => Object.assign({}, S.CTRL), getCanvas: () => S.canvas, getLiveGraphData, beginExportRender, renderFullGraphPages, renderFullGraphSvg, exportGraph: exportGraphJson, importGraph: pickGraphFile, toggleFullscreen, toggleColumn, setColumnVisible, getHiddenCols, getColumnColors, isBuilding: () => !!S.progressiveBuildRunning };
}
