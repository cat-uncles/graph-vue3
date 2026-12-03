/**
 * 列布局过渡。
 *
 * 圆心显示/隐藏、图例隐藏某列时，三列弧心位置需要在两套布局之间平滑切换：
 *   ARC_CX    = 当前值（每帧绘制使用）
 *   ARC_CX_TO = 目标值
 * frame() 内用 620ms easeInOutCubic 缓动，避免列位置瞬间跳变。
 */
import { S, COLS } from './state';
import { fitColsZoom, centeredLayout, centerPanForZoom, updateZoomUI } from './geometry';
import { buildLabels } from './rails';

/**
 * 可见列的目标弧心 x 比例：剩余列在整幅可用区间内均分。
 * 隐藏列保留原位置（不参与绘制），重新显示时会一并参与均分动画。
 */
function computeArcTargets() {
  const target = S.ARC_CX.slice();
  const vis = [];
  for (let ci = 0; ci < COLS.length; ci++) if (!S.hiddenCols.has(ci)) vis.push(ci);
  if (!vis.length) return target;
  // 圆心区域：圆+文案 / 仅圆 / 仅文案都保留圆心占位，列布局不变；
  // 「隐藏」（coreDisplay='none'）时 centeredLayout 不再预留圆心，可见列吃掉那块空白
  // 可见列按「圆心（若显示）+ 可见列」这一整块重新居中排布（间距沿用左右/圆心间距设置）
  const cols = centeredLayout(vis.length).cols;
  vis.forEach((ci, k) => { target[ci] = cols[k]; });
  return target;
}

/** 计算目标布局；instant=true 时立即到位（初始化 / 改列数时使用）。 */
function startLayout(instant) {
  const targets = computeArcTargets();
  S.ARC_CX_TO = targets;
  if (instant) {
    S.ARC_CX = targets.slice();
    S.layoutAnim = null;
    buildLabels();
    fitColsZoom();
    return;
  }
  S.layoutAnim = {
    from: S.ARC_CX.slice(),
    to: targets.slice(),
    start: performance.now(),
    dur: 620
  };
  fitColsZoom();
}

/** 圆心显示/隐藏切换（会重新按可见列均分）。 */
export function applyCoreLayout(instant) {
  startLayout(instant);
}

/**
 * 圆心显隐这类「整块占位」变化：fitColsZoom 已经把 Z 设成终值，
 * 这里把 Z 拨回起始值，由 stepLayoutAnim 与列位置同步缓动 620ms，
 * 避免画面先瞬间跳一下大小、再滑列。
 */
export function easeZoomToCurrent(fromZ) {
  if (!isFinite(fromZ) || Math.abs(fromZ - S.Z) < 0.002) return;
  S.zoomAnim = { from: fromZ, to: S.Z, start: performance.now(), dur: 620 };
  S.Z = fromZ;
  centerPanForZoom();
  updateZoomUI();
}

/** 图例隐藏/显示某列后：剩余列重新均分并平滑过渡。 */
export function applyLegendLayout(instant) {
  startLayout(instant);
}

/** 每帧推进布局过渡（列位置 + 缩放）。 */
export function stepLayoutAnim(now) {
  // 缩放缓动：与列位置同一套 easeInOutCubic / 620ms
  if (S.zoomAnim) {
    const a = S.zoomAnim;
    const zp = Math.min(1, (now - a.start) / a.dur);
    const ze = zp < 0.5 ? 4 * zp * zp * zp : 1 - Math.pow(-2 * zp + 2, 3) / 2;
    S.Z = a.from + (a.to - a.from) * ze;
    if (zp >= 1) {
      S.Z = a.to;
      S.zoomAnim = null;
    }
    centerPanForZoom();
    updateZoomUI();
  }
  if (!S.layoutAnim) return;
  const p = Math.min(1, (now - S.layoutAnim.start) / S.layoutAnim.dur);
  const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  S.ARC_CX = S.layoutAnim.from.map((v, i) => v + (S.layoutAnim.to[i] - v) * e);
  buildLabels();
  if (p >= 1) {
    S.ARC_CX = S.layoutAnim.to.slice();
    S.layoutAnim = null;
  }
}
