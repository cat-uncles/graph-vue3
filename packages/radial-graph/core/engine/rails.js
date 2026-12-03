/**
 * 三列轨道与标签。
 *
 * 侧视单轨：只画车轮压着的一根钢轨，道砟平铺、枕木收在轨下，视角与侧视动车统一。
 * 法线 off：正=椭圆外侧、负=内侧。动车 sprite 中心在弧线上，车轮(纹理 y≈32)
 * 落在内侧约 7.9K，车轮底约 8.7K；单轨中心 TRACK 对齐车轮底，不再有第二根轨穿过车身。
 *
 * 端点渐隐：整条轨道（道砟 / 碎石 / 枕木 / 钢轨）先画到离屏画布，再用一条沿弧长的
 * 统一渐变蒙版（destination-in）一次性淡出。三层共用同一条曲线，不会出现一实一虚的“重影”。
 */
import { S, COLS, TRAIN_S, NODE_GAP, NW } from './state';
import { $ } from './dom';
import { layerGeom, layerRadiusRef, viewS, viewX, viewY, contentOffsetY, toWorldY, contentTopY, hubXFrac, coreTrackRadius, coreTitleBox } from './geometry';
import { col, circ, rr, txt, roundRectPath } from './theme';
import { columnAt, resolveHeadStyle } from '../theme';
import { headShapePath } from '../theme/headSkins';
import { DISPLAY_TEXTS } from '../config/displayTexts';

/** 画一段不规则弧线（保留原实现的通用工具）。 */
export function arcPath(cx, cy, rx, ry, a0, a1, color, alpha, w) {
  const ctx = S.ctx;
  ctx.beginPath();
  ctx.moveTo(cx + rx * Math.cos(a0), cy + ry * Math.sin(a0));
  for (let a = a0 + 0.02; a < a1; a += 0.02) ctx.lineTo(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  ctx.lineTo(cx + rx * Math.cos(a1), cy + ry * Math.sin(a1));
  ctx.lineWidth = w;
  ctx.strokeStyle = col(color, alpha);
  ctx.lineCap = 'round';
  ctx.stroke();
}

/* ---------- 轨道离屏画布与蒙版画布 ---------- */
let trackCv = null;
let trackCtx = null;
let maskCv = null;
let maskCtx = null;

/**
 * 两张离屏画布都与主画布同尺寸（设备像素），仅在尺寸变化时重建。
 * 蒙版必须先在三列都画完后一次性 destination-in，不能逐列做（会互相抹掉）。
 */
function ensureTrackCanvas() {
  const w = S.canvas ? S.canvas.width : 0;
  const h = S.canvas ? S.canvas.height : 0;
  if (!w || !h) return false;
  if (!trackCv) {
    trackCv = document.createElement('canvas');
    trackCtx = trackCv.getContext('2d');
    maskCv = document.createElement('canvas');
    maskCtx = maskCv.getContext('2d');
  }
  if (trackCv.width !== w || trackCv.height !== h) {
    trackCv.width = w;
    trackCv.height = h;
    maskCv.width = w;
    maskCv.height = h;
  }
  return true;
}

/**
 * 统一渐隐蒙版的圆锥渐变：圆心取弧心，alpha 只随角度变化，因此同一横截面一起淡出。
 * 弧中央在角度 0；弧两端各 15% 用 smoothstep 淡出，其余全不透明（跨 0/2π 用首尾 stop 衔接）。
 */
/**
 * 近直线几何的端点渐隐：圆已经从「圆锥渐变」改成沿 y 的线性渐变。
 * 圆锥渐变的圆心在极远处（bend→0 时 R 可达上亿），浏览器浮点精度不足会把整条轨道抹掉；
 * 线性渐变的端点透明度曲线与原 15% smoothstep 一致。
 */
function addLinearFadeStops(grad) {
  [
    [0, 0],
    [0.0375, 0.15625],
    [0.075, 0.5],
    [0.1125, 0.84375],
    [0.15, 1],
    [0.85, 1],
    [0.8875, 0.84375],
    [0.925, 0.5],
    [0.9625, 0.15625],
    [1, 0]
  ].forEach(([pos, alpha]) => grad.addColorStop(pos, `rgba(0,0,0,${alpha})`));
}

function addFadeStops(grad, a0, a1) {
  const TAU = Math.PI * 2;
  const dA = (a1 - a0) * 0.15;
  const pos = ang => Math.min(1, Math.max(0, ang / TAU));
  [
    [0, 1],
    [a1 - dA, 1],
    [a1 - dA * 0.75, 0.84375],
    [a1 - dA * 0.5, 0.5],
    [a1 - dA * 0.25, 0.15625],
    [a1, 0],
    [TAU + a0, 0],
    [TAU + a0 + dA * 0.25, 0.15625],
    [TAU + a0 + dA * 0.5, 0.5],
    [TAU + a0 + dA * 0.75, 0.84375],
    [TAU + a0 + dA, 1],
    [TAU, 1]
  ].forEach(([ang, alpha]) => grad.addColorStop(pos(ang), `rgba(0,0,0,${alpha})`));
}

/* 轨道弧采样 scratch（模块级复用，见 drawRails 内的预计算） */
let RAIL_CA = new Float32Array(1);
let RAIL_SA = new Float32Array(1);
let RAIL_UX = new Float32Array(1);
let RAIL_UY = new Float32Array(1);

export function drawRails() {
  const main = S.ctx;
  const K = S.K;
  const TRACK = -13.5 * TRAIN_S; // 单根钢轨中心（K 倍数）：随 TRAIN_S 等比内移，轨顶(TRACK+0.6*TRAIN_S)始终压住轮底
  const TS = S.THEME.track; // 轨道皮肤（theme/trackSkins.js）
  const W = (S.CTRL.colTrackWidth || 1) * (TS.widthScale || 1);
  const mode = S.CTRL.colTrackMode || 'single';
  const noTrack = mode === 'none'; // 无：不画轨道，动车仍沿原轨迹运行
  const lineTrack = mode === 'line'; // 单线：一条纯色线
  const doubleTrack = mode === 'double';
  const pureTrack = mode === 'pure';
  // 几何先建好：即使选了「无轨道」，动车也要用同一份轨迹/半径继续跑
  S.railGeom = [];
  S.R_FRAC.forEach((rf, ci) => {
    const g = layerGeom(ci);
    g.refR = layerRadiusRef(ci); // 动车角速度缩放基准（见 trains.moveTrains）
    S.railGeom.push(g);
  });
  if (!main || !ensureTrackCanvas() || noTrack) return;

  const ctx = trackCtx;
  const fit = S.searchFit;
  const scale = S.DPR * viewS() * fit;
  const tx = S.DPR * (fit * viewX() + (1 - fit) * (S.BR.left + S.BR.width / 2));
  const ty = S.DPR * (fit * (viewY() + contentOffsetY()));

  // 统一渐隐蒙版参数（屏幕 px）：沿轨道带中线描一条“圆锥渐变宽线”，覆盖整个横截面
  const bandW = (lineTrack ? 4 : pureTrack ? 3 : doubleTrack ? 11 : 8) * W * K;
  const maskOff = lineTrack || pureTrack ? TRACK : doubleTrack ? TRACK - 5 * TRAIN_S * W : TRACK - 3 * TRAIN_S * W;
  const maskW = bandW + 10 * K;
  const padW = 18 * K + bandW; // 轨道带相对弧线向内偏移的最大量 + 余量

  // 轨道只占画板局部：只清空/合成轨道包围盒，避免整屏离屏开销
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  S.R_FRAC.forEach((rf, ci) => {
    if (S.hiddenCols.has(ci)) return; // 图例隐藏的列不画轨道
    const g = S.railGeom[ci];
    bx0 = Math.min(bx0, g.cx);
    bx1 = Math.max(bx1, g.cx + g.Rx);
    by0 = Math.min(by0, g.cy - g.Ry);
    by1 = Math.max(by1, g.cy + g.Ry);
  });
  if (!isFinite(bx0)) return;
  const rx = Math.max(0, Math.floor((bx0 - padW) * scale + tx));
  const ry = Math.max(0, Math.floor((by0 - padW) * scale + ty));
  const rw = Math.min(trackCv.width, Math.ceil((bx1 + padW) * scale + tx)) - rx;
  const rh = Math.min(trackCv.height, Math.ceil((by1 + padW) * scale + ty)) - ry;
  if (rw <= 0 || rh <= 0) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(rx, ry, rw, rh);
  ctx.setTransform(scale, 0, 0, scale, tx, ty);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1) 先把整条轨道画实（不再逐层算 alpha）
  S.R_FRAC.forEach((rf, ci) => {
    const g = S.railGeom[ci];
    if (S.hiddenCols.has(ci)) return; // 保留几何给动车，但不绘制
    const cx = g.cx;
    const cy = g.cy;
    const Rx = g.Rx;
    const Ry = g.Ry;
    const a0 = g.a0;
    const a1 = g.a1;
    const nrm = a => {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = ca / Rx;
      const ny = sa / Ry;
      const nl = Math.hypot(nx, ny) || 1;
      return { ca, sa, ux: nx / nl, uy: ny / nl };
    };
    const pt = (a, off) => {
      const n = nrm(a);
      return [cx + Rx * n.ca + n.ux * off * K, cy + Ry * n.sa + n.uy * off * K];
    };
    /*
     * 绘制量按**屏幕**口径收敛（不是世界弧长）：
     *  - 世界弧长在 list 模式随内容总高增长，按世界给分段会逐帧画几万点；
     *  - 缩得很小时（多列适配），屏幕上一段弧只有几百 px，900 段纯属浪费。
     * seg = min(世界弧长口径, 屏幕弧长/2px)，再夹在 140..900。
     */
    const arcWorld = Math.abs(a1 - a0) * Rx;
    const arcScreen = arcWorld * Math.max(1e-6, scale); // backing px（分段平滑度）
    const cssScale = scale / (S.DPR || 1);
    const arcCss = arcWorld * Math.max(1e-6, cssScale); // CSS px（纹理密度 / 显隐判断）
    // 精细纹理（道砟 / 枕木）只在 35% 以上缩放时画：再小它们在屏幕上是亚像素噪点，
    // 却要逐颗 fill 圆 / 逐根描线，多列时是拖动的最大开销。
    const fine = cssScale >= 0.35;
    const seg = Math.max(140, Math.min(900,
      Math.round(Math.min(arcWorld / (4 * K), arcScreen / 2))));
    /*
     * 预计算每个等分角的 cos/sin 与单位法线：同一条弧要画 ~10 层（道砟 / 轨座 / 轨腰 / 轨头 / 高光），
     * 逐层重新算三角函数 + 分配临时数组，在多列 × 几百段时能占满一帧。
     * scratch 缓冲区模块级复用，避免每列每帧分配 Float32Array。
     */
    const nSeg = seg + 1;
    if (RAIL_CA.length < nSeg) {
      RAIL_CA = new Float32Array(nSeg);
      RAIL_SA = new Float32Array(nSeg);
      RAIL_UX = new Float32Array(nSeg);
      RAIL_UY = new Float32Array(nSeg);
    }
    for (let i = 0; i < nSeg; i++) {
      const a = a0 + ((a1 - a0) * i) / seg;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      RAIL_CA[i] = ca;
      RAIL_SA[i] = sa;
      const nx = ca / Rx;
      const ny = sa / Ry;
      const nl = Math.hypot(nx, ny) || 1;
      RAIL_UX[i] = nx / nl;
      RAIL_UY[i] = ny / nl;
    }
    const arcOff = (off, color, alpha, w) => {
      ctx.lineCap = 'round';
      ctx.lineWidth = w * K * TRAIN_S * W;
      ctx.beginPath();
      const o = off * K;
      for (let i = 0; i <= seg; i++) {
        const X = cx + Rx * RAIL_CA[i] + RAIL_UX[i] * o;
        const Y = cy + Ry * RAIL_SA[i] + RAIL_UY[i] * o;
        if (i === 0) ctx.moveTo(X, Y);
        else ctx.lineTo(X, Y);
      }
      ctx.strokeStyle = col(color, alpha);
      ctx.stroke();
    };
    // 0) 纯线：只画一条贴合动车的轨道线（不铺道砟、不画枕木）
    if (pureTrack) {
      arcOff(TRACK, TS.pure[0], 0.85, 3.2);
      arcOff(TRACK, TS.pure[1], 1, 1.6);
      arcOff(TRACK + 0.3 * TRAIN_S * W, TS.pure[2], 0.9, 0.7);
      return;
    }
    // 0.5) 单线：真·一条纯色线（无描边/高光分层），宽度跟随「宽度」滑杆
    if (lineTrack) {
      arcOff(TRACK, TS.line, 0.9, 2.2);
      return;
    }
    // 1) 道砟：单轨偏轨内侧的窄带；双轨按「两根钢轨 + 两侧枕木」的跨度加宽，
    //    道砟本身的厚度比例不变（单轨 10/7/4，双轨 13.7/9.6/5.5，相当于同一带子的等比）
    const BED = doubleTrack ? TRACK - 5 * TRAIN_S * W : TRACK - 4 * TRAIN_S * W;
    const bedOuter = doubleTrack ? 13.7 : 10 * TRAIN_S;
    const bedMid = bedOuter * 0.7;
    const bedTop = bedOuter * 0.4;
    // 缩得很小时三层道砟 / 钢轨高光在屏幕上看不出差别，合并成一层，省掉一半路径
    arcOff(BED, TS.bed[0], TS.bedAlpha[0], bedOuter);
    if (fine) {
      arcOff(BED, TS.bed[1], TS.bedAlpha[1], bedMid);
      arcOff(BED, TS.bed[2], TS.bedAlpha[2], bedTop);
    }
    // 道砟颗粒（确定性随机）；密度按屏幕弧长给：每 ~6px 一个采样点、每点 2–5 颗
    if (fine) {
      let seed = ci * 97 + 13;
      const rnd = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      const spread = (doubleTrack ? 12 : 9) * TRAIN_S * W;
      const gN = Math.max(50, Math.min(seg, Math.round(arcCss / 6)));
      const per = arcCss > 1200 ? 5 : (arcCss > 600 ? 3 : 2);
      for (let i = 0; i < gN; i++) {
        const a = a0 + ((a1 - a0) * (i + 0.5)) / gN;
        for (let k = 0; k < per; k++) {
          const off = BED + (rnd() - 0.5) * spread;
          const p = pt(a, off);
          const r = (0.4 + rnd() * 1.0) * K * TRAIN_S * W;
          circ(ctx, p[0], p[1], r, rnd() > 0.55 ? TS.gravel[0] : TS.gravel[1], 0.5);
        }
      }
    }
    // 2) 枕木：双轨横跨两根钢轨，内外两端各伸出约 30% 轨距（写实木色「耳朵」）；
    //    单轨也要是**横贯道砟的长条**：从道砟内缘再外伸 30% 轨距起，到钢轨中心止，
    //    粗细与双轨一致；外端被钢轨盖住，外侧不露头。
    //    枕木沿法线绘制 = 垂直轨道切线，按角度等分、间距均匀。
    const gauge = 8 * TRAIN_S * W; // 两根钢轨中心距
    const railHalf = 2 * TRAIN_S * W; // 单根钢轨半宽（轨身 4×TRAIN_S×W）
    const ear = gauge * 0.3; // 两端外伸：轨距的 30%
    const bedHalf = (bedOuter * TRAIN_S * W) / 2; // 道砟半宽（off 单位）
    const outerRailCenter = doubleTrack ? TRACK - 1 * TRAIN_S * W : TRACK;
    const innerRailCenter = doubleTrack ? TRACK - 9 * TRAIN_S * W : TRACK;
    const sleeperOuter = doubleTrack ? outerRailCenter + railHalf + ear : TRACK;
    const sleeperInner = doubleTrack ? innerRailCenter - railHalf - ear : BED - bedHalf - ear;
    // 枕木：和道砟同一道门（缩太小不画），步长按屏幕比例放大，避免多列时逐根描线
    if (fine) {
      const sStep = Math.max(3, Math.round(3 / Math.max(0.2, cssScale)));
      for (let i = 0; i <= seg; i += sStep) {
        const bx = cx + Rx * RAIL_CA[i];
        const by = cy + Ry * RAIL_SA[i];
        const p1x = bx + RAIL_UX[i] * sleeperInner * K;
        const p1y = by + RAIL_UY[i] * sleeperInner * K;
        const p2x = bx + RAIL_UX[i] * sleeperOuter * K;
        const p2y = by + RAIL_UY[i] * sleeperOuter * K;
        ctx.beginPath();
        ctx.moveTo(p1x, p1y + 0.9 * K * TRAIN_S);
        ctx.lineTo(p2x, p2y + 0.9 * K * TRAIN_S);
        ctx.lineWidth = 3 * K * TRAIN_S * W;
        ctx.strokeStyle = col(TS.sleeper[0], 0.7);
        ctx.lineCap = 'butt';
        ctx.stroke();
        // 木色主体略短于深色描边，两端留深色端面
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(p2x, p2y);
        ctx.lineWidth = 2.2 * K * TRAIN_S * W;
        ctx.strokeStyle = col(TS.sleeper[1], 0.9);
        ctx.stroke();
      }
    }
    // 3) 钢轨：工字截面（轨座阴影 → 轨腰 → 轨头 → 顶面高光）
    //    双轨两根居中、间距 8 个单位（轨身宽 4），枕木两端各再伸出 30% 轨距；
    //    外侧轨贴近原单轨位置，动车视觉位置不变
    const railOffsets = doubleTrack ? [TRACK - 1 * TRAIN_S * W, TRACK - 9 * TRAIN_S * W] : [TRACK];
    railOffsets.forEach((off) => {
      arcOff(off, TS.rail[0], 0.9, 4);
      arcOff(off, TS.rail[1], 1, 2.4);
      if (fine) {
        arcOff(off + 0.3 * TRAIN_S * W, TS.rail[2], 1, 1.3);
        arcOff(off + 0.6 * TRAIN_S * W, TS.rail[3], 0.9, 0.5);
      }
    });
  });

  // 2) 统一渐隐：先把三列蒙版画到蒙版画布，再一次性 destination-in 作用到整层，
  //    三层共用同一条淡出曲线（逐列做 destination-in 会把前面列一起抹掉）
  if (typeof maskCtx.createConicGradient === 'function') {
    const mctx = maskCtx;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(rx, ry, rw, rh);
    mctx.setTransform(scale, 0, 0, scale, tx, ty);
    mctx.lineCap = 'butt';
    mctx.lineWidth = maskW;
    S.R_FRAC.forEach((rf, ci) => {
      if (S.hiddenCols.has(ci)) return;
      const g = layerGeom(ci);
      // 近直线（bend 很小）：圆锥渐变的圆心在极远处，精度不足会抹掉整条轨道 →
      // 改为沿 y 的线性渐变。但蒙版仍必须**沿弧线**描，不能画一条固定 x 的竖线：
      // 弧再直也有曲率，竖线会和轨道带错开（窄/高视口下整条轨道被 destination-in 抹掉）。
      if (g.a1 - g.a0 < 0.3) {
        const yTop = g.cy + g.Ry * Math.sin(g.a0);
        const yBot = g.cy + g.Ry * Math.sin(g.a1);
        const grad = mctx.createLinearGradient(0, yTop, 0, yBot);
        addLinearFadeStops(grad);
        mctx.strokeStyle = grad;
        const r0 = g.Rx + maskOff * K;
        const n = 240;
        mctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const a = g.a0 + ((g.a1 - g.a0) * i) / n;
          const x = g.cx + r0 * Math.cos(a);
          const y = g.cy + r0 * Math.sin(a);
          if (i === 0) mctx.moveTo(x, y);
          else mctx.lineTo(x, y);
        }
        mctx.stroke();
        return;
      }
      const grad = mctx.createConicGradient(0, g.cx, g.cy);
      addFadeStops(grad, g.a0, g.a1);
      mctx.strokeStyle = grad;
      const r0 = g.Rx + maskOff * K;
      const n = 240;
      mctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = g.a0 + ((g.a1 - g.a0) * i) / n;
        const x = g.cx + r0 * Math.cos(a);
        const y = g.cy + r0 * Math.sin(a);
        if (i === 0) mctx.moveTo(x, y);
        else mctx.lineTo(x, y);
      }
      mctx.stroke();
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCv, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  // 3) 合成回主画布（只回贴轨道包围盒）
  main.save();
  main.setTransform(1, 0, 0, 1, 0, 0);
  main.globalAlpha = 1;
  main.drawImage(trackCv, rx, ry, rw, rh, rx, ry, rw, rh);
  main.restore();
  const railCount = $('#railCount');
  if (railCount) railCount.textContent = S.R_FRAC.length;
}

/** 重建 G1/G2/G3 轨道标签与列头胶囊的位置。 */
export function buildLabels() {
  S.railLabels = [];
  S.colHeads = [];
  S.R_FRAC.forEach(ci => {
    const g = layerGeom(ci);
    // 按弧段比例取点（约 15.4%）：bend→0 时 a1-a0 极小，固定 +0.12 会飞到画板外
    const a = g.a0 + (g.a1 - g.a0) * 0.154;
    S.railLabels.push({
      t: 'G' + (ci + 1),
      x: g.cx + (g.Rx + 22 * S.K) * Math.cos(a),
      y: g.cy + (g.Ry + 22 * S.K) * Math.sin(a) - 7 * S.K
    });
  });
  // 列头的水平位置不在这里定：drawLabels 每帧按「该列卡带」现算（见 headBand），
  // 否则列数增多 / 布局动画 / 改卡片宽度时列头会与列内容错位。
  COLS.forEach((c, ci) => {
    // 列头胶囊宽度实测：给「圆心隐藏均分」的右缘占位用（drawLabels 每帧还会再测一次）
    if (S.ctx && S.CTRL.colHeadsVisible !== false) {
      c.headW = measureHead(S.ctx, { c }).bw / Math.max(0.01, S.K);
    }
    S.colHeads.push({ c, ci, y: S.BR.top + 6 * S.K });
  });
}

/** 迷你动车头图标：侧视子弹头，朝右；w 为宽，色随主色（原页面备用图形）。 */
export function drawHeadIcon(c, x, y, w, body, accent) {
  const h = w * 0.62;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, h * 0.3);
  c.lineTo(0, h * 0.74);
  c.lineTo(w * 0.7, h * 0.74);
  c.quadraticCurveTo(w * 0.95, h * 0.72, w, h * 0.5);
  c.quadraticCurveTo(w * 0.9, h * 0.14, w * 0.64, h * 0.12);
  c.lineTo(0, h * 0.12);
  c.closePath();
  c.fillStyle = col(body, 1);
  c.fill();
  c.strokeStyle = col(0xf2f8ff, 0.75);
  c.lineWidth = Math.max(0.7, w * 0.035);
  c.stroke();
  // 楔形驾驶窗
  c.beginPath();
  c.moveTo(w * 0.6, h * 0.18);
  c.lineTo(w * 0.7, h * 0.18);
  c.quadraticCurveTo(w * 0.88, h * 0.22, w * 0.92, h * 0.44);
  c.lineTo(w * 0.62, h * 0.4);
  c.closePath();
  c.fillStyle = col(0x0d2450, 0.9);
  c.fill();
  // 窗带
  c.fillStyle = col(0x0d2450, 0.8);
  for (let i = 0; i < 3; i++) c.fillRect(w * (0.1 + i * 0.13), h * 0.24, w * 0.09, h * 0.13);
  // 腰线
  c.fillStyle = col(accent, 0.95);
  c.fillRect(0, h * 0.57, w * 0.68, h * 0.06);
  c.restore();
}

/** 绘制列头胶囊：圆点 + 列名 + 数量（图例风格）；列头显示开关控制整体显隐。 */
/** 列头按钮小图标：新增 = 加号，导入 = 向下箭头 + 托盘，导出 = 向上箭头 + 托盘。 */
function drawColumnBtnIcon(ctx, action, cx, cy, s) {
  ctx.save();
  ctx.strokeStyle = col(0x2f6fe4, 1);
  ctx.lineWidth = Math.max(1, 1.5 * s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = 5 * s;
  ctx.beginPath();
  if (action === 'add') {
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
  } else if (action === 'import') {
    // 向下箭头 + 托盘：数据进
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r * 0.45);
    ctx.moveTo(cx - r * 0.6, cy + r * 0.05);
    ctx.lineTo(cx, cy + r * 0.5);
    ctx.lineTo(cx + r * 0.6, cy + r * 0.05);
    ctx.moveTo(cx - r, cy + r);
    ctx.lineTo(cx + r, cy + r);
  } else {
    // 向上箭头 + 托盘：数据出。箭头与导入的镜像等高（顶到 cy-r、托盘在 cy+r），
    // 只是起笔改在托盘处，避免箭头线看起来比导入短一截
    ctx.moveTo(cx, cy + r);
    ctx.lineTo(cx, cy - r * 0.55);
    ctx.moveTo(cx - r * 0.6, cy - r * 0.55);
    ctx.lineTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.6, cy - r * 0.55);
    ctx.moveTo(cx - r, cy + r);
    ctx.lineTo(cx + r, cy + r);
  }
  ctx.stroke();
  ctx.restore();
}

/** 列名墨迹测量：主题色 12px，按实际墨迹框垂直居中到状态圆点中线。 */
function inkOf(ctx, str, size) {
  ctx.font = `bold ${size}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(str);
  return {
    w: m.width,
    asc: m.actualBoundingBoxAscent || size * 0.8,
    desc: m.actualBoundingBoxDescent || 0
  };
}

/**
 * 列头胶囊尺寸测量（名称 / 数量 / 分段按钮全部按实测宽度累加）。
 * 排版和绘制共用同一份结果，避免两处公式漂移。
 */
export function measureHead(ctx, h) {
  const s = S.K;
  const HS = S.THEME.head; // 列头皮肤：关键尺寸 / 配色（theme/headSkins.js）
  const name = h.c.name;
  // 数量胶囊：有「列筛选」时显示筛选后的节点数
  const flt = S.colFilter && S.colFilter[h.ci];
  /* 空集也是一次筛选：显示 0 个节点，而不是退回总数 */
  const count = flt instanceof Set ? flt.size : h.c.items.length;
  const num = String(count) + DISPLAY_TEXTS.columnHead.countSuffix;
  const dot = HS.dot * s;
  const gap = HS.gap * s;
  const padX = HS.padX * s;
  // 列头高度：设置「自定义」时取 colHeadHeight，否则跟随皮肤 capH；节点内容起点按实际高度下移
  const bh = (S.CTRL.colHeadHeightMode === 'custom' && S.CTRL.colHeadHeight > 0 ? S.CTRL.colHeadHeight : HS.capH) * s;
  const qh = 24 * s; // 数量胶囊高度（随列头放大）
  const qgap = 10 * s; // 列名与数量胶囊之间
  const UNIT = HS.unitSize * s;
  const inkName = inkOf(ctx, name, UNIT);
  // 数量胶囊（原样式：蓝底白字），放在列名之后
  const inkNum = inkOf(ctx, num, HS.countSize * s);
  const qw = inkNum.w + 18 * s;
  // 「新增 / 导入 / 导出」分段按钮：整组一个圆角底，内部分成三段（图标 + 文字）
  ctx.font = `${12 * s}px "Microsoft YaHei","PingFang SC",sans-serif`;
  const iconW = 10 * s;
  const iconGap = 3 * s;
  const segPad = HS.segPad * s;
  const textBtnGap = HS.segGap * s; // 文字与分段按钮之间
  const btnH = HS.btnH * s;
  // 列可传 `columnActions` 数组做列级白名单（如学院画布学院列不提供「新增」）
  const segAllow = Array.isArray(h.c.columnActions) ? h.c.columnActions : null;
  // 空列在列内会画「新增xx」占位按钮（drawEmptyColumns），列头不再重复显示「新增」段
  const emptyCol = !h.c || !Array.isArray(h.c.items) || h.c.items.length === 0;
  const SEGS = [
    ['add', DISPLAY_TEXTS.columnActions.add, 'showColumnAdd'],
    ['import', DISPLAY_TEXTS.columnActions.import, 'showColumnImport'],
    ['export', DISPLAY_TEXTS.columnActions.export, 'showColumnExport']
  ].filter(([action, , flag]) => {
    if (!S.OPTIONS[flag]) return false;
    // props 覆盖：columnAdd 谓词明确指定该列是否提供「新增」
    const addPred = S.OPTIONS.columnAddPred;
    const addAllow = typeof addPred === 'function' ? addPred(h.c, h.ci) : undefined;
    if (action === 'add') {
      if (addAllow === false) return false;
      if (addAllow !== true && segAllow && segAllow.indexOf(action) < 0) return false;
      // 列内占位按钮已提供「新增」时，列头「新增」与之互斥
      return !emptyCol;
    }
    return !(segAllow && segAllow.indexOf(action) < 0);
  }).map(([action, label]) => {
    const contentW = iconW + iconGap + ctx.measureText(label).width;
    return { action, label, contentW, w: contentW + segPad * 2 };
  });
  const hasSegs = SEGS.length > 0;
  let segCursor = 0;
  SEGS.forEach(seg => {
    seg.x = segCursor;
    segCursor += seg.w;
  });
  const groupW = segCursor;
  // 筛选图标（数量胶囊右侧）：开关来自 props（showColumnFilter）
  const filterOn = !!S.OPTIONS.showColumnFilter;
  const filterH = 23 * s;
  const filterGap = 8 * s;
  // 列头「全选框」（列名圆点左侧）：只在多选模式（showNodeCheckbox）出现
  const selOn = !!S.OPTIONS.showNodeCheckbox;
  const selW = 18 * s;
  const selGap = 8 * s;
  // 数量胶囊显隐（props showColumnCount）：关闭时列名与后续元素直接衔接，不留间距
  const countOn = !!S.OPTIONS.showColumnCount;
  // 列头宽度完全由内容实测宽度累加；全部分段关闭时不占分段按钮的宽度
  const contentW = padX + (selOn ? selW + selGap : 0) + dot + gap + inkName.w +
    (countOn ? qgap + qw : 0) +
    (filterOn ? filterGap + filterH : 0) +
    (hasSegs ? textBtnGap + groupW : 0) + padX;
  // 「列头宽度 = 列节点宽度」（S.CTRL.colHeadWidthMode = 'node'）：胶囊拉伸到该列卡片宽度。
  // 节点宽度若设置为「列头同宽」，列头宽度会被节点反过来引用 → 不拉伸，避免循环。
  let bw = contentW;
  if (S.CTRL.colHeadWidthMode === 'node') {
    const id = h.c.id != null && String(h.c.id) !== '' ? String(h.c.id) : (h.ci != null ? 'ci' + h.ci : '');
    const cfg = id && S.CTRL.nodeWidths ? S.CTRL.nodeWidths[id] : null;
    const cardW = h.c.cardW;
    if ((!cfg || cfg.mode !== 'head') && cardW > 0) bw = Math.max(bw, cardW * s);
  }
  // 自定义固定宽度（仅 custom 模式）；内容比设定值宽时仍以内容为准，避免文字溢出胶囊
  if (S.CTRL.colHeadWidthMode === 'custom' && S.CTRL.colHeadWidth > 0) {
    bw = Math.max(contentW, S.CTRL.colHeadWidth * s);
  }
  return {
    name, num, dot, gap, padX, bh, qh, qgap, UNIT, inkName, qw, SEGS, groupW, hasSegs, bw, contentW,
    iconW, iconGap, textBtnGap, btnH, s, countOn, filterOn, filterH, filterGap, selOn, selW, selGap
  };
}

/* 列头背景图缓存：首次用到的 URL 只创建一次 Image，加载完下一帧自然画出来（列头每帧重绘） */
const HEAD_BG_IMAGES = new Map();
function headBgImage(url) {
  if (!url) return null;
  let im = HEAD_BG_IMAGES.get(url);
  if (!im) {
    im = new Image();
    im.__ready = false;
    im.onload = () => {
      im.__ready = true;
    };
    im.src = url;
    HEAD_BG_IMAGES.set(url, im);
  }
  return im.__ready ? im : null;
}

/**
 * 画列头胶囊：形状（pill / square / irregular）与底色 / 背景图 / 描边逐列可配。
 * `h.c.headSkin` 覆盖 `theme/headSkins.js` 的默认皮肤（见 resolveHeadStyle）。
 */
function drawHeadCapsule(ctx, h, HS, x, y, w, hgt) {
  const ST = resolveHeadStyle(h.c, HS);
  // 胶囊形状（pill）圆角默认跟随高度；设置里显式给了 radius 的仍用设置值
  const rawSkin = h.c && h.c.headSkin;
  const explicitRadius = rawSkin && typeof rawSkin === 'object' && rawSkin.radius != null;
  const radius = ST.shape === 'pill' && !explicitRadius ? hgt / 2 : Math.min(ST.radius, hgt / 2);
  headShapePath(ctx, ST.shape, x, y, w, hgt, radius);
  if (ST.bgImage) {
    const img = headBgImage(ST.bgImage);
    if (img) {
      ctx.save();
      headShapePath(ctx, ST.shape, x, y, w, hgt, radius);
      ctx.clip(); // 背景图裁在胶囊轮廓内（cover 居中）
      const ir = img.width / img.height;
      const br = w / hgt;
      let dw = w;
      let dh = hgt;
      if (ir > br) {
        dh = hgt;
        dw = hgt * ir;
      } else {
        dw = w;
        dh = w / ir;
      }
      ctx.drawImage(img, x + (w - dw) / 2, y + (hgt - dh) / 2, dw, dh);
      ctx.restore();
      headShapePath(ctx, ST.shape, x, y, w, hgt, Math.min(ST.radius, hgt / 2));
    } else {
      // 图还没加载完：先画底色，加载完下一帧自动换成图
      ctx.fillStyle = col(ST.bg, ST.bgAlpha);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = col(ST.bg, ST.bgAlpha);
    ctx.fill();
  }
  ctx.strokeStyle = col(ST.border, ST.borderAlpha);
  ctx.lineWidth = 1;
  ctx.stroke();
  return ST;
}

/** 列头「全选框」状态：该列当前可见（筛选后）节点是否全部已选。 */
function colAllSelected(ci) {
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

/** 漏斗图标（列头筛选）：选中有筛选时白底用白色，否则主题蓝。 */
function drawFilterIcon(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = col(color, 1);
  ctx.beginPath();
  ctx.moveTo(-4 * s, -3.4 * s);
  ctx.lineTo(4 * s, -3.4 * s);
  ctx.lineTo(1.2 * s, 0.1 * s);
  ctx.lineTo(1.2 * s, 3.6 * s);
  ctx.lineTo(-1.2 * s, 2.4 * s);
  ctx.lineTo(-1.2 * s, 0.1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 列头胶囊的逻辑宽度（未乘 K），供「节点宽度 = 列头同宽」使用。
 * 列头所有尺寸都是 K 的倍数，因此 bw/K 与画板尺寸无关，只在列名 / 数量 / 分段按钮变化时改变。
 * 列头隐藏时也按同一口径测量（显隐不影响宽度）。
 */
export function headCardWidth(ci) {
  const c = COLS[ci];
  if (!c || !S.ctx) return 0;
  return measureHead(S.ctx, { c }).bw / Math.max(0.01, S.K);
}

/**
 * 某列列头可用的「卡带」边界（世界坐标）：
 *   left  = 弧线中点 x（a=0）+ 节点间距
 *   right = left + 卡片宽
 *   center= 卡带中心（列头默认居中于它）
 *
 * 之前列头按「首列锚点 + 均分空档 + 整组贴边夹取」排版，列数 >3 时整块布局会超出画板
 * （靠 fitColsZoom 缩放显示），夹取把列头组单独拉回画板边缘、列内容没动 → 逐列错位。
 * 现在每帧按该列自己的卡带计算，对齐只依赖本列几何，列数 / 弧度 / 卡片宽度变化都不会累积偏移。
 * 卡片逻辑宽由 textures.bakeColumn 写到 COLS[ci].cardW（含按列的「节点宽度」设置）。
 */
export function headBand(ci) {
  const g = layerGeom(ci);
  const apex = g.cx + g.Rx; // 弧线中点 x（a=0）
  const gapK = (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * S.K;
  const cw = COLS[ci] && COLS[ci].cardW;
  const cardW = (cw != null ? cw : NW) * S.K;
  const left = apex + gapK;
  return { left, right: left + cardW, center: left + cardW / 2 };
}

/**
 * 空列占位：列里没有节点时，在列卡带中心画虚线框（「暂无{列名}」）+「新增{列名}」按钮。
 * 按钮与列头「新增」共用同一条动作链路（handleColumnAction → column-action 事件）。
 * 纵向跟随当前可见画布居中（全量展开平移后仍在视野内）；命中区每帧写进 S.colEmptyAddRects。
 */
export function drawEmptyColumns() {
  S.colEmptyAddRects = [];
  if (!S.ctx) return;
  const ctx = S.ctx;
  const s = S.K;
  const HS = S.THEME.head;
  const cy = (toWorldY(0) + toWorldY(S.BR.fullHeight || S.BR.height)) / 2;
  COLS.forEach((c, ci) => {
    if (S.hiddenCols.has(ci)) return;
    const n = c && Array.isArray(c.items) ? c.items.length : 0;
    if (n) return;
    const band = headBand(ci);
    const bw = Math.max(160 * s, band.right - band.left);
    const bh = 120 * s;
    const x = band.center - bw / 2;
    // 全量展开：占位顶边对齐首行节点（CONTENT_Y0 = contentTopY + LIST_TOP_INSET），
    // 不能用 contentTopY 直接贴列头，否则会比其它列第一张卡片更靠近列头；
    // 固定列模式仍随视口居中
    const y = S.CTRL.layoutMode === 'list' ? (S.CONTENT_Y0 || contentTopY()) : cy - bh / 2;
    const name = (c && c.name) || '';
    // 虚线框：只描边不填充，底下轨道 / 背景照常可见
    roundRectPath(ctx, x, y, bw, bh, 10 * s);
    ctx.setLineDash([7 * s, 5 * s]);
    ctx.lineWidth = 1.2 * s;
    ctx.strokeStyle = col(HS.segBorder, 0.65);
    ctx.stroke();
    ctx.setLineDash([]);
    txt(ctx, DISPLAY_TEXTS.columnEmpty.none(name), band.center, y + bh * 0.38, HS.unitSize * s,
      HS.title, 'normal', bw - 24 * s, 0.5, 0.5);
    // 列内占位「新增」：列头新增（showColumnAdd）或节点新增（showNodeAdd）任一开启即显示，
    // 便于「列头不出现新增、列里保留新增」的页面形态；props 覆盖 + 列级 columnActions 白名单照旧
    const allow = Array.isArray(c.columnActions) ? c.columnActions : null;
    const addPred = S.OPTIONS.columnAddPred;
    const addAllow = typeof addPred === 'function' ? addPred(c, ci) : undefined;
    if (!S.OPTIONS.showColumnAdd && !S.OPTIONS.showNodeAdd) return;
    if (addAllow === false) return;
    if (addAllow !== true && allow && allow.indexOf('add') < 0) return;
    // 「新增」按钮：配色 / 圆角 / 图标照搬列头分段按钮（加号 + 文案，整组居中）
    const label = DISPLAY_TEXTS.columnEmpty.add(name);
    const btnSize = 13 * s;
    const iconW = 10 * s; // drawColumnBtnIcon 的加号直径（r = 5s）
    const iconGap = 6 * s;
    ctx.font = `normal ${btnSize}px "Microsoft YaHei","PingFang SC",sans-serif`;
    const textW = ctx.measureText(label).width;
    const contentW = iconW + iconGap + textW;
    const btnW = Math.max(96 * s, contentW + 28 * s);
    const btnH = 30 * s;
    const btnX = band.center - btnW / 2;
    const btnY = y + bh * 0.62;
    const contentX = btnX + (btnW - contentW) / 2;
    rr(ctx, btnX, btnY, btnW, btnH, btnH / 2,
      S.hoverColEmpty === ci ? HS.segHover : HS.segBg, 1, HS.segBorder, 1);
    drawColumnBtnIcon(ctx, 'add', contentX + iconW / 2, btnY + btnH / 2, s);
    txt(ctx, label, contentX + iconW + iconGap, btnY + btnH / 2, btnSize, HS.segText, 'normal', null, 0, 0.5);
    S.colEmptyAddRects.push({ ci, x: btnX, y: btnY, w: btnW, h: btnH });
  });
}

/**
 * 列头的测量 + 锚点 + 相邻均分（canvas 绘制与整图 SVG 导出共用）。
 * 返回 `[{ h, m, x }]`：`h` = colHeads 条目、`m` = measureHead 结果、`x` = 胶囊左缘。
 */
export function layoutHeads() {
  if (!S.CTRL.colHeadsVisible || !S.ctx) return [];
  const ctx = S.ctx;
  // 先逐列测量 + 按「列头位置」算初始锚点，再把相邻列头之间的水平间距统一：
  // 首尾位置保持（锚点 + 整体偏移）不变，中间按同一个 gap 均匀铺开，
  // 不再因列名长短 / 数量多少出现「忽大忽小」的缝。
  const offset = (S.CTRL.colHeadOffset || 0) * S.K;
  const heads = [];
  S.colHeads.forEach(h => {
    if (S.hiddenCols.has(h.ci)) return; // 图例隐藏的列不画列头
    const m = measureHead(ctx, h);
    h.c.headW = m.bw / Math.max(0.01, S.K); // 实测列头宽（圆心隐藏均分的右缘占位用）
    // 列头位置：left / center（默认） / right —— 列头**中点**对到卡带左缘 / 中心 / 右缘，
    // 再叠加水平偏移（逻辑 px，可负数）。用中点做锚点：左对齐一定向左移、右对齐一定向右移，
    // 不会因为「列头比卡带宽」出现反方向（列头贴边对齐时反而往另一侧跑）。
    const band = headBand(h.ci);
    const align = S.CTRL.colHeadAlign || 'center';
    const anchor = align === 'left' ? band.left : align === 'right' ? band.right : band.center;
    heads.push({ h, m, x: anchor - m.bw / 2 + offset });
  });
  if (heads.length > 1) {
    const first = heads[0];
    const last = heads[heads.length - 1];
    const left = first.x;
    const right = last.x + last.m.bw;
    const totalW = heads.reduce((acc, it) => acc + it.m.bw, 0);
    const rawGap = (right - left - totalW) / (heads.length - 1);
    const gap = Math.max(4 * S.K, rawGap);
    // 跨度够用：保持整组中心不变（首尾几乎不动，只把内部的缝拉平）；
    // 列多 / 列头过宽（rawGap < 4K）：从首列原位置顺排，避免整组继续向外扩。
    let cursor = rawGap >= 4 * S.K
      ? (left + right) / 2 - (totalW + gap * (heads.length - 1)) / 2
      : left;
    heads.forEach(it => {
      it.x = cursor;
      cursor += it.m.bw + gap;
    });
  }
  return heads;
}

/**
 * 适配居中：用**真实列头布局 + 卡片占位**重算 panX，让内容中点落在画板中线。
 *
 * 每帧绘制前调用（布局 / 缩放过渡期间也逐帧跟随），不依赖上一帧 posMap，首帧即正确；
 * 同时把本帧列头位置写进 `S.headRects`，让节点对齐用的是同一帧的列头。
 * 模型（centeredLayout）只能估宽度；「三列轨道=无」时卡片对齐的是实测列头，
 * 各列列头 / 卡片宽度也可能不同，直接按模型定位会偏右。
 */
export function applyFitCenter() {
  if (!S.ctx) return;
  const heads = layoutHeads();
  const headByCi = new Map();
  heads.forEach(it => {
    headByCi.set(it.h.ci, it);
    S.headRects[it.h.ci] = { x: it.x, w: it.m.bw };
  });
  const K = S.K;
  const W = S.BR.width || 1;
  const gapK = (S.CTRL.nodeGap != null ? S.CTRL.nodeGap : NODE_GAP) * K;
  const trackNone = S.CTRL.colTrackMode === 'none';
  let minX = Infinity;
  let maxX = -Infinity;
  for (let ci = 0; ci < COLS.length; ci += 1) {
    if (S.hiddenCols.has(ci)) continue;
    const c = COLS[ci] || {};
    const cardW = (c.cardW != null ? c.cardW : NW) * K;
    const hit = headByCi.get(ci);
    let left;
    let right;
    if (trackNone && hit) {
      // 无轨道：卡片按列头实测位置对齐（nodeXOf 同一套）
      const align = S.CTRL.nodeAlign || 'center';
      if (align === 'left') {
        left = hit.x;
        right = left + cardW;
      } else if (align === 'right') {
        right = hit.x + hit.m.bw;
        left = right - cardW;
      } else {
        const ccx = hit.x + hit.m.bw / 2;
        left = ccx - cardW / 2;
        right = ccx + cardW / 2;
      }
    } else {
      // 有轨道（或列头隐藏）：卡片挂在弧线上，纵向端点比中点再左移一截
      const g = layerGeom(ci);
      const apex = g.cx + g.Rx;
      const end = g.cx + g.Rx * Math.cos(g.a0);
      left = Math.min(apex, end) + gapK;
      if (!trackNone) left -= 0.006 * W; // 轨道在弧端外侧的外溢
      right = apex + gapK + cardW;
    }
    if (left < minX) minX = left;
    if (right > maxX) maxX = right;
    if (hit) {
      if (hit.x < minX) minX = hit.x;
      if (hit.x + hit.m.bw > maxX) maxX = hit.x + hit.m.bw;
    }
  }
  // 圆心（含轨道环 / 校名文案框）的真实水平占位
  if ((S.CTRL.coreDisplay || 'both') !== 'none') {
    const hx = (S.BR.left || 0) + hubXFrac() * W;
    const rr = Math.max(coreTrackRadius(), coreTitleBox().w / 2);
    if (hx - rr < minX) minX = hx - rr;
    if (hx + rr > maxX) maxX = hx + rr;
  }
  if (!isFinite(minX) || !isFinite(maxX) || maxX <= minX) return;
  const cx = (S.BR.left || 0) + W / 2;
  const pv = S.pv || { s: 1, x: 0 };
  const s = pv.s || 1;
  S.panX = (cx - (pv.x || 0) - S.Z * ((minX + maxX) / 2)) / s;
}

export function drawLabels() {
  S.colHeadButtons = [];
  S.colFilterRects = [];
  S.colSelRects = [];
  if (!S.CTRL.colHeadsVisible) return;
  const ctx = S.ctx;
  const HS = S.THEME.head; // 列头皮肤（theme/headSkins.js）
  ctx.globalAlpha = 1;
  const heads = layoutHeads();

  heads.forEach(({ h, m, x }) => {
    const y = h.y;
    const {
      name, num, dot, gap, padX, bh, qh, qgap, UNIT, inkName, qw, SEGS, groupW, hasSegs, bw, contentW,
      iconW, iconGap, textBtnGap, btnH, s, countOn, filterOn, filterH, filterGap, selOn, selW, selGap
    } = m;
    const centerY = y + bh / 2;
    // 中文字形在 middle 基线下视觉偏上：统一补偿 0.08em
    const textY = size => centerY + size * 0.08;
    const baseY = centerY + (inkName.asc - inkName.desc) / 2; // 列名墨迹中线 = 圆点中线
    // 记录本帧列头胶囊的实际位置/宽度：「三列轨道=无」时节点按它做 左/中/右 对齐。
    // 单独存 headRects（不挂在 h 上）：buildLabels 在布局动画期间每帧重建 colHeads，
    // 挂在 h 上会被下一帧 new 出来的对象冲掉。
    S.headRects[h.ci] = { x, w: bw };
    // 胶囊：形状 / 底色 / 背景图 / 描边逐列可配（column.headSkin 覆盖皮肤）
    const HEAD_ST = drawHeadCapsule(ctx, h, HS, x, y, bw, bh);
    // 列头「全选框」（多选模式）：圆点左侧，全选 / 清空该列
    // 胶囊拉伸到节点同宽时（contentW < bw）内容整体水平居中；未拉伸时偏移为 0
    let headX = x + (bw - contentW) / 2 + padX;
    if (selOn) {
      const all = colAllSelected(h.ci);
      const srcY = centerY - selW / 2;
      roundRectPath(ctx, headX, srcY, selW, selW, 3 * s);
      ctx.fillStyle = col(all ? HS.check.on : HS.check.bg, 1);
      ctx.fill();
      ctx.strokeStyle = col(all ? HS.check.on : HS.check.border, 1);
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
      if (all) {
        ctx.beginPath();
        ctx.moveTo(headX + selW * 0.26, srcY + selW * 0.52);
        ctx.lineTo(headX + selW * 0.44, srcY + selW * 0.72);
        ctx.lineTo(headX + selW * 0.76, srcY + selW * 0.3);
        // 勾必须是纯白：col() 会把 0xffffff 映射成深色（那是文字用的映射）
        ctx.strokeStyle = 'rgba(255,255,255,1)';
        ctx.lineWidth = 1.8 * s;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      S.colSelRects.push({ ci: h.ci, x: headX, y: srcY, w: selW, h: selW });
      headX += selW + selGap;
    }
    circ(ctx, headX + dot / 2, centerY, dot / 2, columnAt(S.THEME, h.ci).dot, 1); // 状态圆点（列颜色）
    // 列名在前，数量胶囊在后 → 「二级学院 56个」
    const px = headX + dot + gap;
    txt(ctx, name, px, baseY, UNIT, HEAD_ST.title, 'bold', null, 0, 'base'); // 列名（可逐列覆盖）
    const qx = px + inkName.w + qgap;
    if (countOn) {
      rr(ctx, qx, y + (bh - qh) / 2, qw, qh, qh / 2, HS.countBg, HS.countAlpha);
      txt(ctx, num, qx + qw / 2, textY(HS.countSize * s), HS.countSize * s, HS.countText, 'bold', null, 0.5, 0.5);
    }
    // 数量胶囊右侧的「筛选」漏斗：打开该列的节点多选面板；有筛选时高亮。
    let tailX = countOn ? qx + qw : px + inkName.w;
    if (filterOn) {
      const fx = tailX + filterGap;
      const fy = y + (bh - filterH) / 2;
      // 有筛选（含「一个都不选」的空集）：图标本身颜色不变，只在右上角加小红点提示
      const on = S.colFilter[h.ci] instanceof Set;
      const hov = S.hoverColFilter === h.ci;
      rr(ctx, fx, fy, filterH, filterH, filterH / 2,
        hov ? HS.filter.hover : HS.filter.bg, 1, HS.filter.border, 1);
      drawFilterIcon(ctx, fx + filterH / 2, fy + filterH / 2, s, HS.filter.icon);
      if (on) {
        const dotR = 2.6 * s;
        const dx = fx + filterH - dotR;
        const dy = fy + dotR;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.arc(dx, dy, dotR + 1.1 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = col(0xe15a66, 1);
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      S.colFilterRects.push({ ci: h.ci, x: fx, y: fy, w: filterH, h: filterH });
      tailX = fx + filterH;
    }
    // 分段按钮：整组浅蓝底 + 分隔线；悬停段高亮。命中区按段写入 S.colHeadButtons。
    // 所有段都关闭时整组不画（列头相应变窄）。
    if (hasSegs) {
      const gx = tailX + textBtnGap;
      const by = y + (bh - btnH) / 2;
      rr(ctx, gx, by, groupW, btnH, btnH / 2, HS.segBg, 1, HS.segBorder, 1); // 分段按钮描边加深
      const hoverSeg = SEGS.find(seg => S.hoverColBtn === h.ci + ':' + seg.action);
      if (hoverSeg) {
        ctx.save();
        roundRectPath(ctx, gx, by, groupW, btnH, btnH / 2);
        ctx.clip();
        ctx.fillStyle = col(HS.segHover, 1);
        ctx.fillRect(gx + hoverSeg.x, by, hoverSeg.w, btnH);
        ctx.restore();
        rr(ctx, gx, by, groupW, btnH, btnH / 2, null, null, HS.segBorder, 1); // 高亮后补回边框
      }
      ctx.strokeStyle = col(HS.segBorder, 0.55);
      ctx.lineWidth = 1;
      for (let i = 1; i < SEGS.length; i++) {
        const dx = gx + SEGS[i].x;
        ctx.beginPath();
        ctx.moveTo(dx, by + 6 * s);
        ctx.lineTo(dx, by + btnH - 6 * s);
        ctx.stroke();
      }
      SEGS.forEach(seg => {
        const segX = gx + seg.x;
        const startX = segX + (seg.w - seg.contentW) / 2;
        drawColumnBtnIcon(ctx, seg.action, startX + iconW / 2, by + btnH / 2, s);
        txt(ctx, seg.label, startX + iconW + iconGap, by + btnH / 2 + 12 * s * 0.08, 12 * s, HS.segText, 'normal', null, 0, 0.5);
        S.colHeadButtons.push({ action: seg.action, ci: h.ci, x: segX, y: by, w: seg.w, h: btnH });
      });
    }
  });
  ctx.globalAlpha = 1;
}
