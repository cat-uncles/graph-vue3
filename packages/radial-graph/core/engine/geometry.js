/**
 * 几何计算：弧线、缩放、平移、画板尺寸。
 *
 * 核心思路（沿用原实现）：三列是「同一个圆弧」的水平平移拷贝，
 * 半径/曲率完全相同，仅水平错开；圆心放大作焦点，列距略递增。
 */
import { S, COLS, HUB, ARC, ZMIN, ZMAX, CORE_SCALE, NODE_GAP, NW, TRAIN_S } from './state';
import { colSpacingStepOf } from './spacing';
import { DISPLAY_TEXTS } from '../config/displayTexts';
import { $ } from './dom';

/**
 * 垂直居中的基准线（世界坐标）：列头胶囊下方到搜索条上方这段「可用区」的中点。
 * 少量数据的静态居中与专注模式布局都按这条线居中，
 * 避免内容贴着列头、下半屏空出一大块（看起来整体偏上）。
 */
/**
 * 列头胶囊下沿（K 倍数）：胶囊顶 6K + 胶囊高。
 * 高度模式为「自定义」时取 S.CTRL.colHeadHeight，否则退回皮肤 capH（theme/headSkins.js）；
 * 节点起点跟着下移，不会被列头盖住。
 */
function headBottomK() {
  const setH = S.CTRL && S.CTRL.colHeadHeightMode === 'custom' ? S.CTRL.colHeadHeight : 0;
  if (setH > 0) return 6 + setH;
  const capH = S.THEME && S.THEME.head && S.THEME.head.capH ? S.THEME.head.capH : 28;
  return 6 + capH;
}

/**
 * 节点列（列组）的顶边（世界坐标）：列头胶囊下沿 +「列头间距」。
 * 固定高度模式作为滚动区 / 静态居中上沿，全量展开模式作为内容堆叠起点（measureListContent）。
 */
/* contentTopY 在 frameNodes / 命中循环里会被逐节点调用（10 万 / 100 万节点时可上百万次），
   按输入签名缓存，避免每节点重算 headBottomK + 主题读取。 */
let CT_OK = false;
let CT_top = 0;
let CT_val = 0;
let CT_custom = false;
let CT_setH = 0;
let CT_capH = 0;
let CT_gap = 0;
let CT_k = 0;
export function contentTopY() {
  const custom = S.CTRL.colHeadHeightMode === 'custom';
  const setH = custom ? (S.CTRL.colHeadHeight || 0) : 0;
  const capH = S.THEME && S.THEME.head && S.THEME.head.capH ? S.THEME.head.capH : 28;
  const gap = S.CTRL.headGap != null ? S.CTRL.headGap : 8;
  if (CT_OK && CT_custom === custom && CT_setH === setH && CT_capH === capH &&
    CT_gap === gap && CT_k === S.K && CT_top === S.BR.top) {
    return CT_val;
  }
  const headBottom = setH > 0 ? 6 + setH : 6 + capH;
  // +8：列头下方的缓冲带，节点 / 全量展开内容整体再往下让一点，首张卡片不会贴着列头
  CT_val = S.BR.top + (headBottom + Math.max(0, gap) + 8) * S.K;
  CT_OK = true;
  CT_custom = custom;
  CT_setH = setH;
  CT_capH = capH;
  CT_gap = gap;
  CT_k = S.K;
  CT_top = S.BR.top;
  return CT_val;
}

export function usableCenterY() {
  const headH = S.CTRL.colHeadsVisible ? headBottomK() * S.K : 0;
  // 下沿优先用 recalc 时按真实 DOM rect 换算出的世界坐标（内容整体按 searchFit 顶部锚定缩放，
  // 直接拿"画板高 - 搜索条高"会把可用区算短，导致整块偏高、下边留白比上边大）
  const fallback = S.BR.bottom - (S.OPTIONS.searchVisible ? (S.bottomBarH || 0) + 12 : 0);
  const bottom = S.usableBottomY != null ? Math.min(fallback + 200, S.usableBottomY) : fallback;
  const avail = Math.max(120 * S.K, bottom - (S.BR.top + headH));
  return S.BR.top + headH + avail / 2;
}

/**
 * 圆心区域的垂直中心（世界坐标）：
 *   - `仅圆` / `仅节点`：圆心（或文案框中心）对齐可用区中线；
 *   - `圆+节点`（默认）：把「圆 + 下方文案框」当成一个整体，整块垂直居中。
 */
export function coreCenterY() {
  const center = usableCenterY();
  const mode = S.CTRL.coreDisplay || 'both';
  if (mode !== 'both') return center;
  const { h: boxH, CS } = coreTitleBox();
  return center - (13 * CS + boxH) / 2;
}

/**
 * 圆心校名文案框的尺寸（世界坐标，中心在圆心）：
 * 绘制（core.js）与「仅节点」模式下的连线端口 / 命中（nodes.js）共用同一份尺寸，
 * 保证文案框按节点参与连线时端口正好压在框的右缘中点上。
 */
export function coreTitleBox() {
  const CS = S.K * 1.15 * 0.8; // 文案框整体缩小 0.2（×0.8）
  const C = S.CTRL || {};
  // 可调尺寸（设置「圆心文案框」）：空 / 0 表示沿用自适应；长度按逻辑 px × K 缩放
  const fontPx = C.coreTitleFontSize > 0 ? C.coreTitleFontSize * S.K : Math.max(12, 18 * CS);
  const padX = C.coreTitlePadX != null && C.coreTitlePadX >= 0 ? C.coreTitlePadX * S.K : null;
  const h = C.coreTitleHeight > 0 ? C.coreTitleHeight * S.K : 32 * CS;
  const coreTitle = (S.CORE && S.CORE.title) || DISPLAY_TEXTS.schoolName;
  const textW = coreTitle.length * fontPx * 1.08;
  const baseW = textW + (padX != null ? padX * 2 : 24 * CS);
  // 自定义宽度只作「下限」，文字过长时仍以文字宽度为准，避免挤出框
  const w = C.coreTitleWidthMode === 'custom' && C.coreTitleWidth > 0
    ? Math.max(baseW, C.coreTitleWidth * S.K)
    : Math.max(120 * CS, baseW);
  return { w, h, CS, fontPx };
}

/** 渲染/命中统一变换：缩放 × 面板联动缩放 + 平移。 */
export function viewS() {
  return S.Z * S.pv.s;
}

export function viewX() {
  return S.panX * S.pv.s + S.pv.x;
}

export function viewY() {
  return S.panY * S.pv.s + S.pv.y;
}

/**
 * 列头隐藏时顶部不再需要列头空间：整幅内容上移，使轨道 / 节点在画板内垂直居中。
 * 目标位移：列头显示时为 0。
 */
export function headOffsetTarget() {
  return S.CTRL.colHeadsVisible ? 0 : -(HUB.y - 0.5) * S.BR.height;
}

/** 逐帧缓动列头显隐过渡，避免切换时画面瞬间跳变。 */
export function stepHeadShift(dt) {
  const target = headOffsetTarget();
  S.headShift += (target - S.headShift) * Math.min(1, dt * 0.01);
  if (Math.abs(target - S.headShift) < 0.2) S.headShift = target;
}

/**
 * 底部搜索条占位后的等比缩放：把内容压进「画板高 - 搜索条占位」的区域，顶部锚定，
 * 避免单纯上移导致顶部列头被裁掉。最小 0.72，防止小屏缩得过小。
 */
export function searchFitTarget() {
  if (!S.OPTIONS.searchVisible) return 1;
  if (S.searchAtTop) return 1; // 顶部搜索条通过画板顶部让位，不再按底部留白缩放
  const h = S.BR.height || 1;
  const reserve = (S.bottomBarH || 0) + 28;
  return Math.max(0.72, Math.min(1, (h - reserve) / h));
}

/** 逐帧缓动搜索占位缩放。 */
export function stepSearchFit(dt) {
  const target = searchFitTarget();
  S.searchFit += (target - S.searchFit) * Math.min(1, dt * 0.01);
  if (Math.abs(target - S.searchFit) < 0.002) S.searchFit = target;
}

/**
 * 当前（缓动中的）内容纵向位移；渲染、命中、缩放锚点统一叠加，保证过渡期也点到即所得。
 */
export function contentOffsetY() {
  return S.headShift;
}

/** 画布内 CSS x → 世界坐标（含搜索占位等比缩放，水平锚定画板中线）。 */
export function toWorldX(px) {
  const f = S.searchFit;
  const s = f * viewS();
  const ox = f * viewX() + (1 - f) * (S.BR.left + S.BR.width / 2);
  return (px - ox) / (s || 1);
}

/** 画布内 CSS y → 世界坐标（含搜索占位等比缩放，垂直锚定画板顶部）。 */
export function toWorldY(py) {
  const f = S.searchFit;
  const s = f * viewS();
  const oy = f * (viewY() + contentOffsetY());
  return (py - oy) / (s || 1);
}

/**
 * 把世界坐标 (wx, wy) 放到视口中心（鸟瞰图导航用）。
 * 直接按当前 searchFit / 缩放 / 面板联动缩放反解 pan，保证点到即居中。
 */
export function panTargetForWorld(wx, wy) {
  const f = S.searchFit || 1;
  const s = f * viewS();
  const cxW = S.BR.left + S.BR.width / 2;
  const ox = S.BR.width / 2 - wx * s;
  const x = ((ox - (1 - f) * cxW) / f - S.pv.x) / S.pv.s;
  // 视口中心用**画布完整高度**（BR.height 是为页头/页尾内缩后的内容区高度，
  // 拿它居中会让目标点整体偏移约「条带高度/2」，鸟瞰图往上拖就会停在半路）
  const oy = (S.BR.fullHeight || S.BR.height) / 2 - wy * s;
  const y = ((oy / f - contentOffsetY()) - S.pv.y) / S.pv.s;
  return { x, y };
}

export function centerViewAtWorld(wx, wy) {
  S.needFrame = true;
  S.zoomAnim = null; // 鸟瞰图导航 / 手动定位优先
  S.viewTouched = true;
  S.panAnim = null;
  const t = panTargetForWorld(wx, wy);
  S.panX = t.x;
  S.panY = t.y;
}

/**
 * 平滑把世界坐标 (wx, wy) 移到视口中心（聚焦模式用）。
 * 只改 pan，不动缩放；由主循环 stepPanAnim 逐帧缓动，用户拖动 / 缩放会立即打断。
 */
export function easePanToWorld(wx, wy, dur) {
  if (!isFinite(wx) || !isFinite(wy)) return;
  const t = panTargetForWorld(wx, wy);
  S.zoomAnim = null;
  S.panAnim = {
    fromX: S.panX,
    fromY: S.panY,
    toX: t.x,
    toY: t.y,
    start: performance.now(),
    dur: dur || 420
  };
}

/** 每帧推进聚焦平移缓动（easeInOutCubic）。 */
export function stepPanAnim(now) {
  const a = S.panAnim;
  if (!a) return;
  const p = Math.min(1, (now - a.start) / a.dur);
  const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  S.panX = a.fromX + (a.toX - a.fromX) * e;
  S.panY = a.fromY + (a.toY - a.fromY) * e;
  if (p >= 1) {
    S.panX = a.toX;
    S.panY = a.toY;
    S.panAnim = null;
  }
}

/** 面板开合联动：打开面板时图谱等比缩小并居中到左侧可用区，关闭时平滑复位。 */
export function panelViewForOpen() {
  const d = $('#rgDrawer');
  const dw = d ? d.offsetWidth : 300;
  const gap = Math.max(18, Math.min(34, dw * 0.09)); // 面板与图谱的安全间距
  const W = S.BR.width || (S.canvas && S.canvas.clientWidth) || 1400;
  const avail = Math.max(240, W - dw - 16 - gap); // 左侧可用宽度
  const fit = Math.max(0.4, Math.min(1, avail / W)); // 等比缩放因子
  const cx = W / 2;
  const acx = avail / 2; // 内容中心 -> 可用区中心
  return { s: fit, x: acx - cx * fit, y: ((S.BR.height || (S.canvas && S.canvas.clientHeight) || 800) / 2) * (1 - fit) };
}

/** 缩放：以 (cx,cy) 为锚点，保持锚点的世界坐标不变。 */
export function applyZoom(z, cx, cy) {
  S.needFrame = true;
  S.zoomAnim = null; // 手动缩放优先：打断圆心显隐的缩放缓动
  S.panAnim = null; // 打断聚焦模式居中缓动
  S.viewTouched = true;
  z = Math.max(ZMIN, Math.min(ZMAX, z));
  if (cx == null) {
    cx = S.BR.width / 2;
    // 缩放锚点用画布完整高度的中心（BR.height 是页头/页尾内缩后的内容区高）
    cy = (S.BR.fullHeight || S.BR.height) / 2;
  }
  const f = S.searchFit;
  const offY = contentOffsetY();
  const cxW = S.BR.left + S.BR.width / 2;
  const wx = toWorldX(cx);
  const wy = toWorldY(cy);
  const s2 = z * S.pv.s;
  S.Z = z;
  // 反解 pan，使锚点 (cx, cy) 的世界坐标在缩放后保持不变（含搜索占位等比缩放）
  S.panX = (cx - (1 - f) * cxW - f * S.pv.x - f * s2 * wx) / (f * S.pv.s);
  S.panY = (cy / f - offY - s2 * wy - S.pv.y) / S.pv.s;
  updateZoomUI();
}

export function resetZoom() {
  // 重置全景 = 回到当前「视图方式」的标准视图（适配居中 / 原始尺寸都以画板中心为锚点）
  fitColsZoom();
}

/**
 * 全景自适应：
 *   - 适配居中：等比缩放让整块铺满画板宽度（列少也放大、列多才缩小），整块居中，纵向超出可拖动画布；
 *   - 原始尺寸：Z=1（100%），整块默认**从左往右排**（左侧只留 8K 边距），超出部分向右/向下拖动画布查看。
 */
export function fitColsZoom() {
  S.needFrame = true;
  S.viewTouched = false;
  S.zoomAnim = null; // 重设视图（模式切换 / 重置 / 数据重建）时取消进行中的缩放缓动
  S.panAnim = null; // 同理：进行中的聚焦平移缓动会逐帧覆盖 pan，让本次适配看起来「没生效」
  // 按实际列数据统计（不能用 ARC_CX.length：换数据列数变少时它可能还留着旧长度，
  // 9 列切到 2 列仍按 9 列宽度算 → 两列也被缩得很小）
  let n = 0;
  for (let i = 0; i < COLS.length; i++) if (!S.hiddenCols.has(i)) n++;
  if (S.CTRL.viewMode === 'actual') {
    S.Z = 1;
  } else {
    // 1 / width 即「整块宽度 = 画板宽度」的缩放；列少时 >1（放大铺满），列多时按 ZMIN 兜底
    const width = n ? centeredLayout(n).width : 1;
    S.Z = Math.max(ZMIN, Math.min(ZMAX, 1 / Math.max(0.4, width)));
  }
  centerPanForZoom();
  updateZoomUI();
  // 模型宽度（列宽 / 列头宽的实测时机、无轨道时按列头对齐等）与真实内容可能有偏差 →
  // 由 rails.applyFitCenter() 在每帧绘制前按真实列头/卡片布局校正 panX（首帧即正确，不抖）
  S.fitCentering = true;
}

/**
 * 按当前 Z 把整块放到画板中心（水平 / 垂直）。固定高度按画板中线，全量展开按内容范围。
 * 供 fitColsZoom 与缩放缓动（layout.stepLayoutAnim）共用，避免两处公式漂移。
 *
 * ⚠️ 固定高度模式在 **Z > 1** 时**顶部锚定**（panY = 0），不再垂直居中：
 * 适配居中会为了铺满宽度放大（如圆心间距收窄后 3 列 Z≈1.04、2 列 Z≈1.48），
 * 居中会把画板上沿推出屏幕 —— 列头就贴在画板顶部（6K），一放大就整排看不见了。
 * Z ≤ 1 时仍按 H/2*(1-Z) 居中（正位移，顶部留白）。底部由 `searchFit` 预留，溢出可拖动画布。
 *
 * ⚠️ 全量展开模式：内容比视口高时**顶部锚定到列头**（而不是按内容总高中线居中），
 * 否则整块内容一居中，列头就被推到画板上方、首屏完全看不到列头。内容放得下时才居中。
 */
export function centerPanForZoom() {
  const W = S.BR.width || 1;
  const H = S.BR.height || 1;
  const cx = (S.BR.left || 0) + W / 2;
  const listMode = S.CTRL.layoutMode === 'list' && S.CONTENT_H > 0;
  if (S.CTRL.viewMode === 'actual') {
    // 原始尺寸：默认从左往右排 —— 把整块左缘对到画板左侧（留 8K 边距），不再水平居中
    let n = 0;
    for (let i = 0; i < COLS.length; i++) if (!S.hiddenCols.has(i)) n++;
    const width = n ? centeredLayout(n).width : 1;
    const blockLeft = (S.BR.left || 0) + ((1 - width) / 2) * W;
    S.panX = (S.BR.left || 0) + 8 * S.K - blockLeft * S.Z;
  } else {
    S.panX = cx * (1 - S.Z);
  }

  if (listMode) {
    // 全量展开：内容按设计位置排布（panY = 0 时列头正好在页头总览条下方），
    // 「顶部留白」% 只是在它上面再加一段（默认 0 = 不加），向下延伸、超出视口时拖动画布查看。
    const topPct = S.CTRL.listTopPadPct != null ? S.CTRL.listTopPadPct : 0;
    const padK = Math.max(0, H * (topPct / 100)); // 设计 px
    S.panY = S.Z * padK;
    return;
  }

  /*
   * 固定高度：纵向始终顶部锚定（panY = 0）。
   * 之前 Z ≤ 1（如「适配全景」）按 H/2*(1-Z) 垂直居中，整幅画面下移、上方留一大块空白；
   * 固定高度模式下内容带本就该从列头下方铺满视口，居中只会制造空隙。
   * Z > 1 时原本就是顶部锚定（列头不会被推出上沿），这里统一。
   */
  S.panY = 0;
}

export function updateZoomUI() {
  const pct = Math.round(S.Z * 100);
  const bar = $('#zoomBar');
  const val = $('#zoomVal');
  if (bar) bar.value = pct;
  if (val) val.textContent = pct + '%';
}

/** 圆心几何基准单位：与 core.js 的 `u = S.K * 1.15` 同一口径。 */
export function coreUnit() {
  return S.K * 1.15;
}

/** 圆心校徽半径（u）：图片为正方形，半宽 = 63u × 校徽倍率 × 皮肤倍率。 */
export function coreEmblemRadius() {
  const e = (S.CTRL.coreEmblemScale || 1) * ((S.THEME.core && S.THEME.core.emblemScale) || 1);
  return 63 * coreUnit() * e;
}

/**
 * 圆心轨道的**有效缩放**。
 *
 * 轨道半径 R = 90u × CORE_SCALE × scale（CORE_SCALE=0.92 → 82.8u × scale），
 * 钢轨 RAIL = R − 7.8u；轨道内侧还有道砟 / 枕木 / 碎石，最内侧约为：
 *   double: RAIL − 14.5t·W    single: RAIL − 11t·W
 *   pure / line: RAIL − 3t·W
 * 其中 t 是**轨道单位**（S.K×TRAIN_S，与三列轨道同一把尺子），换算回 u（S.K×1.15）为
 * t = u×TRAIN_S/1.15。校徽半宽 = 63u × emblemScale，要保证「校徽不压轨道」且留 10u 安全间距：
 *   RAIL − innerU·(TRAIN_S/1.15)·W ≥ 63u·emblemScale + 10u
 * 解出 scale，和用户「轨道大小」、校徽倍率取最大值。
 * 默认（e=1、double、W=2）scale ≈ 1.22；轨道粗细已与三列一致，不再按旧粗轨道多留一圈。
 * core / nodes / interaction / centeredLayout 共用这一份。
 */
export function coreRingScale() {
  const track = S.CTRL.coreTrackScale || 1;
  const emblem = (S.CTRL.coreEmblemScale || 1) * ((S.THEME.core && S.THEME.core.emblemScale) || 1);
  const mode = S.CTRL.coreTrackMode || 'single';
  if (mode === 'none') return Math.max(track, emblem);
  const W = S.CTRL.coreTrackWidth || 1;
  const innerU = mode === 'double' ? 14.5 : (mode === 'single' ? 11 : 3);
  const innerTrackU = innerU * (TRAIN_S / 1.15); // 轨道单位 t → u
  const needed = (63 * emblem + 10 + 7.8 + innerTrackU * W) / 82.8;
  return Math.max(track, emblem, needed);
}

/** 圆心轨道外圈半径（世界坐标）：core.js / interaction 的鸟瞰图共用。 */
export function coreTrackRadius() {
  return 90 * coreUnit() * CORE_SCALE * coreRingScale();
}

/** 圆心钢轨半径：轨道最外侧的钢轨；端口 / 线头必须落在这之外。 */
export function coreRailRadius() {
  return coreTrackRadius() - 7.8 * coreUnit();
}

/**
 * 圆心连线端口半径：在轨道最外圈（含碎石）之外再留 9u，避免端口压在轨道上。
 * 端口点 = 圆心 + 该半径，落在圆环右侧水平线上。
 */
export function corePortRadius() {
  return coreTrackRadius() + 9 * coreUnit();
}

/** 圆心半径（占画板宽比例）：90 * 1.15 * CORE_SCALE / 1400，实际占位再乘 coreRingScale() */
const CORE_R = (90 * 1.15 * CORE_SCALE) / 1400;
/**
 * 圆心隐藏时「列组」左右的留白（占画板宽比例）：首列 / 末列按各自的可见边缘
 * 对称留白（列的可见左缘 ≈ 弧心 + 节点间距，右缘 = 弧心 + 右缘占位）。
 */
const COL_EDGE_PAD = 0.02;
/**
 * 圆心↔首列的**基准距离**（有效倍率 1×）：滑条 0.5 处即此值。
 * 2026-11-20 从 0.168 收窄到 0.12（≈ −29%）：圆心与首列之间留白仍偏大，
 * 整块居中后列组随之整体左移一点。
 */
const BASE_CORE_GAP = 0.12;

/** 相邻列距：`列间距` 是空白缝隙的倍率（1=基准，0.5=缝隙减半，卡片宽度不变不会重叠）。 */
export function colSpacingStep() {
  const g = S.CTRL.colSpacing != null ? S.CTRL.colSpacing : 1;
  return colSpacingStepOf(g);
}

// 倍率 ↔ px 换算是纯函数（不依赖 S），放在 spacing.js，供设置面板直接引用（避免循环依赖）
export { colGapPxOf, colSpacingForGapPx } from './spacing';

/**
 * 圆心↔首列的距离（圆心中心到首列弧心）：「圆心间距」滑条 0.5 处 = 基准 1×，
 * 有效倍率 = coreGap / 0.5（滑条 1.1 → 2.2×）。
 *
 * 另外给一个下限：圆心轨道外圈 + 端口（corePortRadius）不能压到首列的轨道 / 卡片。
 * 校徽放大 → 轨道外扩时，列会自动右移，避免「轨道 / 端口压到第一列」。
 * 「仅节点 / 隐藏」模式没有圆环，不参与该下限。
 */
export function coreColDist() {
  const g = S.CTRL.coreGap != null ? S.CTRL.coreGap : 0.5;
  const base = BASE_CORE_GAP * (g / 0.5);
  const mode = S.CTRL.coreDisplay || 'both';
  if (mode === 'none' || mode === 'title') return base;
  // 端口半径占画板宽 ≈ CORE_R × scale + 9u/w；再加 0.015 的安全缝。
  const minGap = CORE_R * coreRingScale() + 0.015;
  return Math.max(base, minGap);
}

/**
 * 一列相对**弧心**的可见左右占位（画板宽比例），供「圆心隐藏」时整幅均分用。
 *   - 左缘：弧线最左端 ≈ 弧心 + rx0·cos(a0)（端点处卡片再右移节点间距）；
 *   - 右缘：卡片（弧线中点处）或列头胶囊（弧心 + 凸出 + 间距 + 卡片/2 ± 列头/2）的较大者。
 * ⚠️ 右缘只看**最后一个可见列**自己的卡片 / 列头宽度（列宽可以逐列不同、列头文字长短也不同），
 * 用全列最大值会把末列右侧多留一截，看起来「右留白比左留白大」。
 * 列头宽度是运行时实测（rails.drawLabels / buildLabels 写入 `COLS[ci].headW`），
 * 卡片宽度由 textures.bakeColumn 写入 `COLS[ci].cardW`；未测量时退回默认值。
 */
function columnFoot() {
  const gap = S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP;
  const bend = S.CTRL.colArcBend != null ? S.CTRL.colArcBend : 1;
  const rx0 = ARC.rx * (S.CTRL.colTrackScale || 1) * bend; // 弧线横向凸出（比例）
  const gapFrac = gap / 1400;
  let last = -1;
  for (let i = 0; i < COLS.length; i++) if (!S.hiddenCols.has(i)) last = i;
  const lastCol = last >= 0 ? COLS[last] || {} : {};
  const card = lastCol.cardW != null ? lastCol.cardW : NW;
  const head = lastCol.headW > 0 ? lastCol.headW : 0;
  const cardFrac = card / 1400;
  // 左缘：有轨道时，轨道（道砟/枕木/钢轨）在弧线端点外会向内侧再溢出约 0.006 画板宽
  // （与圆弧度无关、随 K 等比），它比卡片更靠左；无轨道时左缘就是端点处的卡片左缘。
  const trackMode = S.CTRL.colTrackMode || 'single';
  const railOut = trackMode === 'none' ? 0 : 0.006;
  const left = trackMode === 'none'
    ? rx0 * Math.cos(ARC.a0) + gapFrac
    : rx0 * Math.cos(ARC.a0) - railOut;
  const rightCard = rx0 + gapFrac + cardFrac;
  const rightHead = S.CTRL.colHeadsVisible === false || !head
    ? 0
    : rx0 + gapFrac + cardFrac / 2 + (head / 1400) / 2;
  return { left, right: Math.max(rightCard, rightHead) };
}

/**
 * 横向布局（以「圆心 + n 列」这一整块为单位）：
 *   - 列距由「左右间距」决定、圆心↔首列由「圆心间距」决定；
 *   - 整块（圆心左缘 ~ 末列卡片右缘）在画板内**水平居中**，
 *     所以调间距时两边留白一起变大/变小，而不是只挪列。
 * 返回弧心 x 比例数组，以及整块宽度（占画板宽比例）。
 */
export function centeredLayout(n) {
  const count = Math.max(0, n | 0);
  const d = colSpacingStep();
  const coreDist = coreColDist();
  const coreOn = (S.CTRL.coreDisplay || 'both') !== 'none';
  if (coreOn) {
    // 右缘按**实测占位**（末列的卡片 / 列头宽度 + 弧线凸出 + 节点间距），而不是常数 0.2：
    // 列头（含筛选漏斗、增删按钮）实测常达 0.25+，用常数会估小整块宽度 → 适配缩放偏大、
    // 列头被右边可视口截断。两侧再各留 FIT_PAD 呼吸位。
    // 圆心占位随 coreRingScale 变化：校徽放大 → 轨道外扩，整块左边要同步多留。
    const FIT_PAD = 0.01;
    const coreFrac = CORE_R * coreRingScale();
    const width = coreDist + Math.max(0, count - 1) * d + columnFoot().right + coreFrac + FIT_PAD * 2;
    const left = (1 - width) / 2;
    const hub = left + coreFrac;
    const cols = Array.from({ length: count }, (_, i) => hub + coreDist + i * d);
    return { hub, cols, width };
  }
  // 圆心隐藏（coreDisplay='none'）：不再占位，可见列作为一整块水平居中。
  // 列距与其他布局共用同一套「列间距」基准（1× = 基准留白 ≈120 逻辑 px），
  // 不随列数把列硬塞满整幅宽度 —— 否则 5 列时列与列会贴在一起。
  // fit 视图按整块宽度等比缩放，缝隙与卡片的**相对**比例随倍率变化。
  const foot = columnFoot();
  const step = colSpacingStep();
  // 列内容都在弧心右侧（卡片 = 弧心 + 节点间距，列头还偏右），所以不能按弧心居中：
  // 先算「首列可见左缘 ~ 末列可见右缘」的整块跨度，再反推首列弧心，让视觉块对称居中。
  const span = (count - 1) * step + (foot.right - foot.left);
  const first = 0.5 - span / 2 - foot.left;
  const cols = count <= 0
    ? []
    : Array.from({ length: count }, (_, i) => first + i * step);
  // 单列时保持原宽度（避免 1/width 把单列放大到 ZMAX）
  const width = count <= 1 ? 1 : span + COL_EDGE_PAD * 2;
  return { hub: (cols.length ? cols[0] : first) - coreDist, cols, width };
}

/** 弧心 x 比例（含「左右间距」「圆心间距」，整块水平居中）。 */
export function makeArcCx(n) {
  return centeredLayout(n).cols;
}

/** 兼容旧接口：布局本身就是整块居中，与 makeArcCx 一致。 */
export function makeArcCxFull(n) {
  return centeredLayout(n).cols;
}

/**
 * 圆心当前的横向比例：由**当前（可能正在缓动的）首列弧心**推出，保证布局过渡时圆心一起平滑移动。
 * 首列被图例隐藏时以第一个可见列为准。
 */
export function hubXFrac() {
  // 不再夹到 0.02：多列时整块中心会超出画板（靠适配缩放 / 拖动画布查看），
  // 夹取会把圆心单独拉到左边界、直接压在第一列卡片上（多列时校徽/校名与节点重叠的根因）。
  for (let i = 0; i < S.ARC_CX.length; i++) {
    if (!S.hiddenCols.has(i)) return S.ARC_CX[i] - coreColDist();
  }
  return 0.5;
}

/**
 * 单列轨道几何。
 * 保持原椭圆弧的包围盒（横向凸出量 + 纵向半高）完全不变，反解出经过同样三点的
 * 真正圆弧：Rx===Ry，弧线上处处曲率相同 —— 视觉上就是「正常圆」的一段，
 * 同时动车沿弧线运动的弧长导数恒定，逐节切图不会再被拉伸/挤压而变形。
 */
function geomForBend(ci, bend, baseOnly) {
  const BR = S.BR;
  const cx = BR.left + S.ARC_CX[ci] * BR.width;
  let cy = BR.top + HUB.y * BR.height;
  const arcScale = S.CTRL.colTrackScale || 1;
  const rx0 = ARC.rx * arcScale * bend * BR.width;
  let ry0 = ARC.ry * arcScale * BR.height;
  // 「全量展开」：弧的纵向半高由内容总高决定（不再按画板高），弧心随内容中线移动；
  // 横向凸出量 rx0 不变 → 顶点 x 不动，可见段接近竖直列，靠平移画布查看全部。
  // baseOnly=true 时忽略该模式（动车速度基准要按固定高度模式的曲率半径算）。
  if (!baseOnly && S.CTRL.layoutMode === 'list' && S.CONTENT_H > 0) {
    ry0 = Math.max(ry0, (S.CONTENT_H / 2 + 30 * S.K) / Math.abs(Math.sin(ARC.a0)));
    cy = S.CONTENT_Y0 + S.CONTENT_H / 2;
  }
  /*
   * 固定高度：内容带 = 列头下沿 → 可视底边（自适应）。弧要覆盖整条带，但**不能超出画面**：
   * 把弧心移到内容带的垂直中点、纵向半高取到带半高（不小于设计值），
   * 这样在任意缩放下轨道 / 卡片都恰好落在带内 —— 既不会伸到画面上 / 下之外，
   * 也不会像参考实现那样在 fit 缩放下只占中间一段、列底空一截。
   * baseOnly=true（动车速度基准）不参与，保持设计基准半径。
   */
  if (!baseOnly && S.CTRL.layoutMode !== 'list') {
    const bandTop = contentTopY();
    const bandBot = columnBandBottom();
    if (bandBot > bandTop) {
      cy = (bandTop + bandBot) / 2;
      const halfNeed = (bandBot - bandTop) / 2;
      const sinA = Math.max(1e-3, Math.abs(Math.sin(ARC.a0)));
      ry0 = Math.max(ry0, halfNeed / sinA);
    }
  }
  const bulge = rx0 * (1 - Math.cos(ARC.a0));
  const halfH = ry0 * Math.abs(Math.sin(ARC.a0));
  // bend=0 时 bulge=0：用极小值兜底 → R 极大，弧退化成一条竖直线（坐标仍是有限数）
  const R = (bulge * bulge + halfH * halfH) / (2 * Math.max(1e-3, bulge));
  const A = Math.asin(Math.min(1, halfH / R));
  return { cx: cx + rx0 - R, cy, Rx: R, Ry: R, a0: -A, a1: A, hitX: cx + rx0 * 0.62 };
}

/**
 * 单列几何缓存。
 *
 * `circlePos` / `nodeXOf` 每个节点每帧都会问一次 `layerGeom`，500 节点就是 1000+ 次
 * （每次 sin/cos/asin + 对象分配）。几何只随画板尺寸 / 内容高度 / 列位置 / 弧度设置变化，
 * 按「输入签名」缓存，签名一致直接复用上一份。
 * 返回对象里的 `refR` 由 rails.drawRails 回填，同一份几何上重复写同值，无副作用。
 */
const GEOM_CACHE = [];
export function layerGeom(ci) {
  // 圆弧度：放大横向凸出量 → 弧更弯；0 = 直线（不能用 `|| 1`，会把 0 当成默认值）
  const bend = S.CTRL.colArcBend != null ? S.CTRL.colArcBend : 1;
  const scale = S.CTRL.colTrackScale || 1;
  const list = S.CTRL.layoutMode === 'list' && S.CONTENT_H > 0;
  // 固定高度的弧心 / 半高跟着内容带（列头下沿 → 可视底边）走，带变化时必须重算
  const bandTop = list ? 0 : contentTopY();
  const bandBot = list ? 0 : columnBandBottom();
  const hit = GEOM_CACHE[ci];
  if (hit && hit.bend === bend && hit.scale === scale && hit.list === list &&
    hit.ch === S.CONTENT_H && hit.cy0 === S.CONTENT_Y0 &&
    hit.w === S.BR.width && hit.h === S.BR.height && hit.left === S.BR.left &&
    hit.cxf === S.ARC_CX[ci] && hit.bandTop === bandTop && hit.bandBot === bandBot) {
    return hit.g;
  }
  const g = geomForBend(ci, bend);
  GEOM_CACHE[ci] = {
    bend, scale, list, g, bandTop, bandBot,
    ch: S.CONTENT_H, cy0: S.CONTENT_Y0,
    w: S.BR.width, h: S.BR.height, left: S.BR.left, cxf: S.ARC_CX[ci]
  };
  return g;
}

/**
 * 圆弧度=1（设计基准）时的曲率半径。
 * 动车按「角度/秒」推进；bend 很小时 R 会急剧变大，必须用 refR/R 缩放角速度，
 * 否则一帧就跨过整条接近直线的轨道。
 */
export function layerRadiusRef(ci) {
  // 始终按「固定高度」模式的曲率半径：全量展开时 R 极大，动车角速度会被压得过慢
  return geomForBend(ci, 1, true).Rx;
}

/** 给定列与画板 y，求轨道上的 x 与该点可见度（端点淡出）。 */
export function circlePos(ci, y) {
  const BR = S.BR;
  if (ci < 0) return { x: BR.left + hubXFrac() * BR.width, fade: 1 };
  const g = layerGeom(ci);
  const dy = y - g.cy;
  const q = Math.min(0.9995, Math.abs(dy) / g.Ry);
  const k = Math.sqrt(Math.max(0, 1 - q * q));
  const x = g.cx + g.Rx * k;
  const ang = Math.asin(Math.max(-0.9995, Math.min(0.9995, dy / g.Ry)));
  // 淡出区按弧段比例（与钢轨/动车同为端部 15%），不再写死绝对弧度 0.30：
  // 圆弧做真圆反解后 a1 会随画板宽高变化（约 0.39rad），写死值会把大半个弧段都吃掉。
  const FADE = (g.a1 - g.a0) * 0.15;
  // 全量展开：全部节点都可见（不按端点淡出隐藏）
  if (S.CTRL.layoutMode === 'list') return { x, fade: 1 };
  const fade = Math.min(1, Math.max(0, (g.a1 - Math.abs(ang)) / FADE));
  return { x, fade };
}

/** 页头 / 页尾总览条的设计高度（K 缩放；custom 取 ctrl.pageBarHeight）。 */
export function pageBarHeightK() {
  const C = S.CTRL || {};
  const custom = C.pageBarHeightMode === 'custom';
  const h = custom ? Math.max(20, Math.min(120, +C.pageBarHeight || 40)) : 40;
  return h * S.K;
}

/**
 * 页头 / 页尾纵向偏移（世界单位）：设置项逻辑 px × K，夹在 0–400。
 * head = 页头整体下移量；foot = 页尾整体上移量（固定高度下离可视底边的距离）。
 */
export function pageBarOffsets() {
  const C = S.CTRL || {};
  const clamp = v => Math.max(0, Math.min(400, v));
  return {
    head: clamp(+C.pageHeaderOffset || 0) * S.K,
    foot: clamp(+C.pageFooterOffset || 0) * S.K
  };
}

/**
 * 底部浮动控件（底部搜索条 / 左下缩放 / 右下工具按钮）占用的安全高度（CSS px）。
 * 页尾总览条默认贴视口底边，会被这些浮层整个盖住；有页尾时把条带整体抬到控件上方。
 */
export function pageBarControlInset() {
  const h = (S.BR && (S.BR.fullHeight || S.BR.height)) || 800;
  return Math.max(48, Math.min(76, Math.round(h * 0.07)));
}

/**
 * 页头 / 页尾总览条占用的上下高度（设计 px）：
 * 条带画在画布内（canvas 内容），内容区（BR）据此内缩，列头/空间都从条带下方开始。
 * 纵向偏移（页头下移 / 页尾上移）并入内缩，列头与内容带随条带一起让位。
 * 页尾还要额外让出底部浮动控件的高度，条带才不会压在搜索 / 工具条下面。
 */
export function pageBarInsets() {
  const C = S.CTRL || {};
  const P = S.PAGEBARS || {};
  const h = pageBarHeightK();
  const pad = 6 * S.K;
  const off = pageBarOffsets();
  const top = C.pageHeaderVisible === true && P.header && P.header.length ? h + pad + off.head : 0;
  const footerOn = C.pageFooterVisible === true && P.footer && P.footer.length;
  // 全量展开时页尾排在全部内容之后（不是贴视口底边），不需要为底部控件让位
  const controls = footerOn && C.layoutMode !== 'list' ? pageBarControlInset() : 0;
  const bot = footerOn ? h + pad + off.foot + controls : 0;
  return { top, bot };
}

/**
 * 固定高度模式下「列内容带下沿」（世界坐标，按当前视图实时计算）。
 *
 * 自适应 = 画布可视底边（底部工具条是浮层，不占空间，内容铺到它们下面）；
 * 页尾总览条可见时为其预留底部条带（页尾条高 + 上下各 6K + 页尾上移量）；
 * 自定义列高再与「列头下沿 + 输入高度（屏幕 px 按当前缩放换算）」取小。
 * frameNodes 的裁剪/渐隐、来回滚动上限、页尾定位、页条布局回调共用这一个口径。
 */
export function columnBandBottom() {
  const C = S.CTRL || {};
  const P = S.PAGEBARS || {};
  const fitScale = (S.searchFit || 1) * viewS() || 1;
  let bottom = toWorldY(S.BR.fullHeight || S.BR.height);
  if (C.pageFooterVisible === true && P.footer && P.footer.length) {
    // 页尾条带 + 底部浮动控件（屏幕 px 按当前缩放换算回世界单位）
    bottom -= (pageBarHeightK() + 12 * S.K + pageBarOffsets().foot + pageBarControlInset() / fitScale);
  }
  if (C.colHeightMode === 'custom' && +C.colHeight > 0) {
    bottom = Math.min(bottom, contentTopY() + (+C.colHeight) / fitScale);
  }
  return bottom;
}

/** 读取画板尺寸并缓存（只在 resize / 页头条带变化时调用）。K=响应式比例因子：画板宽/1400。 */
export function readBR() {
  const w = S.boardEl.clientWidth || 1600;
  const h = S.boardEl.clientHeight || 832;
  S.K = Math.max(0.28, w / 1400);
  // 页头 / 页尾画在画布内：内容区从上/下各让出条带高度，条带因此不会压住列头 / 内容
  const ins = pageBarInsets();
  S.BR = {
    left: 0,
    top: ins.top,
    width: w,
    height: Math.max(160, h - ins.top - ins.bot),
    bottom: h - ins.bot,
    /* 画布元素本身的完整高（CSS px）：视口可见范围换算（toWorldY）用这个，不能用内缩后的 height */
    fullHeight: h
  };
}

/** 动车在弧线角度 a 处的车位与朝向。 */
export function endPose(g, a) {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return { x: g.cx + g.Rx * ca, y: g.cy + g.Ry * sa, ang: Math.atan2(g.Ry * ca, -g.Rx * sa) };
}
