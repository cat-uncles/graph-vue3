/**
 * 整图导出（真矢量）：从引擎当前状态收集「场景对象」，交给 `svg-render.js` 输出 SVG。
 *
 * 与 `renderFullGraphPages` 的区别：不截图、不分页。节点位置来自 `S.posMap`（世界坐标），
 * 卡片排布来自 `textures.nodeCardLayout`（与 canvas 烘焙同一份），连线来自
 * `nodes.wirePaintModel`，列头来自 `rails.layoutHeads` —— 画布与导出的几何不会漂移。
 *
 * v1 明确不输出：动车（动画）、连线流光点、悬停/勾选控件、列头分段按钮与筛选控件。
 */
import { S, COLS, TRAIN_S } from './state';
import {
  layerGeom,
  contentTopY,
  coreCenterY,
  hubXFrac,
  coreEmblemRadius,
  coreTrackRadius,
  coreRailRadius,
  coreUnit,
  coreTitleBox
} from './geometry';
import { nodeCardLayout, nodeCardWidth } from './textures';
import { wirePaintModel } from './nodes';
import { forEachVisibleRelation } from './relations';
import { layoutHeads, headBand } from './rails';
import { col } from './theme';
import { columnAt, resolveHeadStyle, nodeDecorPathD } from '../theme';
import { renderSvgScene, fmt } from './svg-render';
import { DISPLAY_TEXTS } from '../config/displayTexts';

/** 单次导出允许的最大卡片数（超过建议改走分页导出，避免 SVG 字符串过大卡死标签页）。 */
const MAX_CARDS = 40000;

function nextFrame() {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 16);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

function imageSize(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 把图片 URL 变成可直接嵌进 SVG 的 data URL（SVG 当图片渲染时外链会被浏览器拦掉）。
 * 失败返回 null（调用方保留底色）。
 */
async function inlineImage(url, cache) {
  if (!url) return null;
  if (cache.has(url)) return cache.get(url);
  cache.set(url, null); // 先占位，避免同一个 URL 并发加载多次
  let href = url;
  if (!/^data:/i.test(url)) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      href = await blobToDataUrl(await res.blob());
    } catch (e) {
      console.warn('[radial-graph-svg] 图片内联失败，已跳过：', url, e);
      return null;
    }
  }
  const size = await imageSize(href);
  const out = size && size.w > 0 && size.h > 0 ? { href, w: size.w, h: size.h } : null;
  cache.set(url, out);
  return out;
}

/** 圆弧上某偏移量处的点（与 rails.drawRails 的 pt 同一套法线算法）。 */
function arcPoint(g, a, off, K) {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const nx = ca / g.Rx;
  const ny = sa / g.Ry;
  const nl = Math.hypot(nx, ny) || 1;
  return [g.cx + g.Rx * ca + (nx / nl) * off * K, g.cy + g.Ry * sa + (ny / nl) * off * K];
}

/** 一段轨道带的采样点（世界坐标）。 */
function arcBand(g, off, samples, K) {
  const points = [];
  for (let i = 0; i <= samples; i += 1) {
    const a = g.a0 + ((g.a1 - g.a0) * i) / samples;
    points.push(arcPoint(g, a, off, K));
  }
  return points;
}

/**
 * 一列轨道的绘制模型（道砟 / 枕木 / 钢轨），常量与 `drawRails` 一致。
 * v1 不铺碎石颗粒（数量太多、缩小导出后也是亚像素噪点）。
 */
function railModel(ci) {
  const K = S.K;
  const mode = S.CTRL.colTrackMode || 'single';
  if (mode === 'none') return null;
  const TS = S.THEME.track;
  const W = (S.CTRL.colTrackWidth || 1) * (TS.widthScale || 1);
  const TRACK = -13.5 * TRAIN_S;
  const g = layerGeom(ci);
  if (!g || !Number.isFinite(g.cx) || !Number.isFinite(g.Ry)) return null;
  const samples = Math.max(80, Math.min(360, Math.round(((g.a1 - g.a0) * g.Rx) / (6 * K))));
  const bands = [];
  const sleepers = [];
  const addBand = (off, color, alpha, width) => {
    bands.push({ points: arcBand(g, off, samples, K), stroke: col(color, 1), alpha, width: width * K * TRAIN_S * W });
  };

  if (mode === 'pure') {
    addBand(TRACK, TS.pure[0], 0.85, 3.2);
    addBand(TRACK, TS.pure[1], 1, 1.6);
    addBand(TRACK + 0.3 * TRAIN_S * W, TS.pure[2], 0.9, 0.7);
    return { bands, sleepers };
  }
  if (mode === 'line') {
    addBand(TRACK, TS.line, 0.9, 2.2);
    return { bands, sleepers };
  }

  const doubleTrack = mode === 'double';
  const BED = doubleTrack ? TRACK - 5 * TRAIN_S * W : TRACK - 4 * TRAIN_S * W;
  const bedOuter = doubleTrack ? 13.7 : 10 * TRAIN_S;
  addBand(BED, TS.bed[0], TS.bedAlpha[0], bedOuter);
  addBand(BED, TS.bed[1], TS.bedAlpha[1], bedOuter * 0.7);
  addBand(BED, TS.bed[2], TS.bedAlpha[2], bedOuter * 0.4);

  const gauge = 8 * TRAIN_S * W;
  const railHalf = 2 * TRAIN_S * W;
  const ear = gauge * 0.3;
  const bedHalf = (bedOuter * TRAIN_S * W) / 2;
  const outerRailCenter = doubleTrack ? TRACK - 1 * TRAIN_S * W : TRACK;
  const innerRailCenter = doubleTrack ? TRACK - 9 * TRAIN_S * W : TRACK;
  const sleeperOuter = doubleTrack ? outerRailCenter + railHalf + ear : TRACK;
  const sleeperInner = doubleTrack ? innerRailCenter - railHalf - ear : BED - bedHalf - ear;
  for (let i = 0; i <= samples; i += 3) {
    const a = g.a0 + ((g.a1 - g.a0) * i) / samples;
    const p1 = arcPoint(g, a, sleeperInner, K);
    const p2 = arcPoint(g, a, sleeperOuter, K);
    // 深色描边（略下沉）+ 木色主体，与画布一致
    sleepers.push({
      x1: p1[0], y1: p1[1] + 0.9 * K * TRAIN_S,
      x2: p2[0], y2: p2[1] + 0.9 * K * TRAIN_S,
      stroke: col(TS.sleeper[0], 1), alpha: 0.7, width: 3 * K * TRAIN_S * W
    });
    sleepers.push({
      x1: p1[0], y1: p1[1],
      x2: p2[0], y2: p2[1],
      stroke: col(TS.sleeper[1], 1), alpha: 0.9, width: 2.2 * K * TRAIN_S * W
    });
  }

  const railOffsets = doubleTrack ? [TRACK - 1 * TRAIN_S * W, TRACK - 9 * TRAIN_S * W] : [TRACK];
  railOffsets.forEach(off => {
    addBand(off, TS.rail[0], 0.9, 4);
    addBand(off, TS.rail[1], 1, 2.4);
    addBand(off + 0.3 * TRAIN_S * W, TS.rail[2], 1, 1.3);
    addBand(off + 0.6 * TRAIN_S * W, TS.rail[3], 0.9, 0.5);
  });
  return { bands, sleepers };
}

/** 圆心区域（环 + 校徽 + 文案）；与 drawCoreFx 的组成规则一致。 */
async function coreScene(cache) {
  const mode = S.CTRL.coreDisplay || 'both';
  if (mode === 'none') return null;
  const showCircle = mode !== 'title';
  const showTitle = mode !== 'circle';
  const cx = S.BR.left + hubXFrac() * S.BR.width;
  const cy = coreCenterY();
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const K = S.K;
  const u = K * TRAIN_S;
  const W = S.CTRL.coreTrackWidth || 1;
  const RAIL = coreRailRadius();
  const CS = S.THEME.core;
  const TS = S.THEME.track;
  const rings = [];
  if (showCircle) {
    const modeTrack = S.CTRL.coreTrackMode || 'single';
    if (modeTrack !== 'none') {
      if (modeTrack === 'line') {
        rings.push({ r: RAIL, stroke: col(CS.ring.line, 1), alpha: 0.9, width: Math.max(1, 2.2 * u * W) });
      } else if (modeTrack === 'pure') {
        rings.push({ r: RAIL, stroke: col(CS.ring.dark, 1), alpha: 0.9, width: 4 * u * W });
        rings.push({ r: RAIL, stroke: col(CS.ring.steel, 1), alpha: 1, width: 2.4 * u * W });
        rings.push({ r: RAIL + 0.3 * u * W, stroke: col(CS.ring.hi, 1), alpha: 1, width: 1.3 * u * W });
      } else {
        const doubleTrack = modeTrack === 'double';
        const bedCenter = RAIL - 5 * u * W;
        const bedW = doubleTrack ? 13.7 * u * W : 8 * u * W;
        rings.push({ r: bedCenter, stroke: col(TS.bed[0], 1), alpha: TS.bedAlpha[0], width: bedW });
        rings.push({ r: bedCenter, stroke: col(TS.bed[1], 1), alpha: TS.bedAlpha[1], width: bedW * 0.75 });
        rings.push({ r: bedCenter, stroke: col(TS.bed[2], 1), alpha: TS.bedAlpha[2], width: bedW * 0.44 });
        const rails = doubleTrack ? [RAIL - 1 * u * W, RAIL - 9 * u * W] : [RAIL];
        rails.forEach(r => {
          rings.push({ r, stroke: col(CS.ring.dark, 1), alpha: 0.9, width: 4 * u * W });
          rings.push({ r, stroke: col(CS.ring.steel, 1), alpha: 1, width: 2.4 * u * W });
          rings.push({ r: r + 0.3 * u * W, stroke: col(CS.ring.hi, 1), alpha: 1, width: 1.3 * u * W });
        });
      }
    }
  }
  let emblem = null;
  if (showCircle) {
    const src = S.CORE ? S.CORE.logoSrc : '';
    if (src) {
      const img = await inlineImage(src, cache);
      if (img) {
        const size = coreEmblemRadius() * 2;
        emblem = { href: img.href, x: cx - size / 2, y: cy - size / 2, w: size, h: size };
      }
    }
  }
  let title = null;
  if (showTitle) {
    const box = coreTitleBox();
    const T = S.THEME.core.title;
    const below = showCircle;
    title = {
      x: cx - box.w / 2,
      y: below ? cy + coreTrackRadius() + 13 * box.CS : cy - box.h / 2,
      w: box.w,
      h: box.h,
      r: box.h / 2,
      fill: T.bg,
      stroke: T.border,
      strokeWidth: 1.3 * box.CS,
      text: (S.CORE && S.CORE.title) || DISPLAY_TEXTS.schoolName,
      textColor: T.text,
      fontSize: box.fontPx
    };
  }
  return { cx, cy, rings, emblem, title, box: coreTitleBox(), radius: coreTrackRadius() };
}

/** 列头（胶囊 + 圆点 + 名称 + 数量；v1 不画分段按钮 / 筛选 / 全选控件）。 */
function headScene(items) {
  const HS = S.THEME.head;
  return items.map(({ h, m, x }) => {
    const ST = resolveHeadStyle(h.c, HS);
    const rawSkin = h.c && h.c.headSkin;
    const explicitRadius = rawSkin && typeof rawSkin === 'object' && rawSkin.radius != null;
    const radius = ST.shape === 'pill' && !explicitRadius ? m.bh / 2 : Math.min(ST.radius, m.bh / 2);
    const centerY = h.y + m.bh / 2;
    const headX = x + (m.bw - m.contentW) / 2 + m.padX;
    const nameX = headX + m.dot + m.gap;
    const qx = nameX + m.inkName.w + m.qgap;
    return {
      shape: ST.shape,
      radius,
      x,
      y: h.y,
      w: m.bw,
      h: m.bh,
      fill: col(ST.bg, 1),
      fillAlpha: ST.bgAlpha,
      border: col(ST.border, 1),
      dot: { cx: headX + m.dot / 2, cy: centerY, r: m.dot / 2, fill: col(columnAt(S.THEME, h.ci).dot, 1) },
      name: {
        x: nameX,
        baseY: centerY + (m.inkName.asc - m.inkName.desc) / 2,
        text: m.name,
        size: m.UNIT,
        color: col(HS.title, 1)
      },
      count: m.countOn ? {
        x: qx,
        y: h.y + (m.bh - m.qh) / 2,
        w: m.qw,
        h: m.qh,
        r: m.qh / 2,
        fill: col(HS.countBg, 1),
        fillAlpha: HS.countAlpha,
        text: m.num,
        textSize: HS.countSize * m.s,
        textColor: col(HS.countText, 1)
      } : null
    };
  });
}

/**
 * 收集整张图的矢量场景并输出 SVG。
 *
 * @param {{shouldCancel?:Function, onProgress?:Function, paddingK?:number}} [options]
 * @returns {Promise<{svg:string,width:number,height:number}|null>} null = 取消 / 空图
 */
export async function buildFullGraphSvg(options) {
  const opts = options || {};
  const shouldCancel = typeof opts.shouldCancel === 'function' ? opts.shouldCancel : null;
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const K = S.K;
  const pad = (opts.paddingK != null ? opts.paddingK : 40) * K;
  const cache = new Map();

  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;
  const addBox = (x, y, w, h) => {
    if (![x, y, w, h].every(Number.isFinite)) return;
    if (x < xMin) xMin = x;
    if (y < yMin) yMin = y;
    if (x + w > xMax) xMax = x + w;
    if (y + h > yMax) yMax = y + h;
  };

  /* 1) 卡片 */
  const keys = Array.from(S.posMap.keys());
  const cards = [];
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index];
    const matched = /^c(\d+)i(\d+)$/.exec(key);
    const entries = S.posMap.get(key);
    const pos = entries && entries[0];
    if (!matched || !pos || pos.core) continue;
    const ci = +matched[1];
    const ii = +matched[2];
    if (S.hiddenCols.has(ci)) continue;
    if (!(pos.w > 0) || !(pos.h > 0) || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
    const L = nodeCardLayout(ci, ii);
    if (!L || !(L.W > 0)) continue;
    if (cards.length >= MAX_CARDS) {
      throw new Error('节点过多（超过 ' + MAX_CARDS + ' 张卡片），请改用分页导出');
    }
    const scale = pos.w / nodeCardWidth(ci) || 1;
    let bgImage = null;
    const bgSrc = L.style.bgImage;
    if (bgSrc) {
      const img = await inlineImage(bgSrc, cache);
      if (img) {
        const w = L.W - 2;
        const h = L.H - 2;
        const ir = img.w / img.h;
        const br = w / h;
        let dw = w;
        let dh = h;
        if (ir > br) { dh = h; dw = h * ir; } else { dw = w; dh = w / ir; }
        bgImage = { href: img.href, x: 1 + (w - dw) / 2, y: 1 + (h - dh) / 2, w: dw, h: dh };
      }
    }
    let thumb = null;
    if (L.thumb && L.thumb.url) {
      const img = await inlineImage(L.thumb.url, cache);
      if (img) thumb = { href: img.href, x: L.thumb.x, y: L.thumb.y, w: L.thumb.w, h: L.thumb.h };
    }
    const mapDecor = (list) => (list || []).map(e => ({
      d: nodeDecorPathD(e),
      fill: e.fill || null,
      alpha: e.alpha,
      stroke: e.stroke || null,
      width: e.width,
      dash: e.dash,
      clip: !!e.clip
    })).filter(e => e.d);
    const decor = L.decor || { under: [], over: [] };
    cards.push({
      x: pos.x,
      y: pos.y,
      scale,
      opacity: pos.fade != null && pos.fade < 1 ? Math.max(0, pos.fade) : null,
      shape: L.style.shape,
      radius: L.style.radius,
      W: L.W,
      H: L.H,
      fill: typeof L.style.bg === 'string' ? L.style.bg : '#' + ((L.style.bg >>> 0).toString(16)).padStart(6, '0'),
      fillAlpha: L.style.bgAlpha,
      // 渐变底（Canvas 已支持；导出同步成 <linearGradient>）
      fillTop: L.style.bgTop,
      fillBottom: L.style.bgBottom,
      decor: { under: mapDecor(decor.under), over: mapDecor(decor.over) },
      bgImage,
      thumb,
      border: typeof (L.style.border != null ? L.style.border : L.edge) === 'string'
        ? (L.style.border != null ? L.style.border : L.edge)
        : '#' + (((L.style.border != null ? L.style.border : L.edge) >>> 0).toString(16)).padStart(6, '0'),
      borderWidth: L.style.borderWidth,
      grip: L.grip ? [
        ...[-1, 0, 1].map(r => ({ cx: L.grip.x, cy: L.grip.cy + r * 3.4, r: 1.1, fill: '#9fb3cc' })),
        ...[-1, 0, 1].map(r => ({ cx: L.grip.x + 3.2, cy: L.grip.cy + r * 3.4, r: 1.1, fill: '#9fb3cc' }))
      ] : null,
      dot: { cx: L.dot.x, cy: L.dot.y, r: L.dot.r, fill: col(L.dot.color, 1) },
      texts: L.texts.map(t => ({
        x: t.x,
        firstY: t.firstY,
        lineH: t.lineH,
        size: t.size,
        weight: t.weight,
        color: col(t.color, 1),
        baseline: t.weight === 'bold' ? 'middle' : 'top',
        lines: t.lines
      })),
      tag: L.tag ? {
        x: L.tag.x,
        y: L.tag.y,
        w: L.tag.w,
        h: L.tag.h,
        r: L.tag.r,
        fill: col(L.tag.bg, 1),
        fillAlpha: 0.92,
        text: L.tag.text,
        size: L.tag.size,
        color: col(L.tag.color, 1),
        line: L.tag.line != null ? col(L.tag.line, 1) : null,
        lineWidth: L.tag.lineWidth,
        plain: !!L.tag.plain
      } : null,
      poster: L.poster ? {
        eyebrow: L.poster.eyebrow ? {
          text: L.poster.eyebrow.text,
          x: L.poster.eyebrow.x,
          y: L.poster.eyebrow.y,
          size: L.poster.eyebrow.size,
          color: col(L.poster.eyebrow.color, 1),
          letterSpacing: L.poster.eyebrow.letterSpacing || 0
        } : null,
        title: {
          x: L.poster.title.x,
          firstY: L.poster.title.firstY,
          lineH: L.poster.title.lineH,
          size: L.poster.title.size,
          color: col(L.poster.title.color, 1),
          lines: L.poster.title.lines
        },
        desc: L.poster.desc ? {
          x: L.poster.desc.x,
          firstY: L.poster.desc.firstY,
          lineH: L.poster.desc.lineH,
          size: L.poster.desc.size,
          color: col(L.poster.desc.color, 1),
          lines: L.poster.desc.lines
        } : null,
        btn: L.poster.btn ? {
          x: L.poster.btn.x,
          y: L.poster.btn.y,
          w: L.poster.btn.w,
          h: L.poster.btn.h,
          r: L.poster.btn.r,
          size: L.poster.btn.size,
          text: L.poster.btn.text,
          fill: col(L.poster.btn.bg, 1),
          color: col(L.poster.btn.color, 1)
        } : null,
        foot: L.poster.foot ? {
          text: L.poster.foot.text,
          x: L.poster.foot.x,
          y: L.poster.foot.y,
          size: L.poster.foot.size,
          color: col(L.poster.foot.color, 1)
        } : null
      } : null
    });
    addBox(pos.x, pos.y, pos.w, pos.h);
    if ((index + 1) % 200 === 0) {
      if (onProgress) onProgress('正在生成矢量卡片…', Math.min(70, 20 + Math.round((index / keys.length) * 50)));
      if (shouldCancel && shouldCancel()) return null;
      await nextFrame();
    }
  }
  if (!cards.length) return null;

  /* 2) 轨道 */
  const rails = [];
  COLS.forEach((c, ci) => {
    if (S.hiddenCols.has(ci)) return;
    const model = railModel(ci);
    if (!model) return;
    rails.push(model);
    /*
     * 边界按**实际采样点**算，不能用 `g.Ry`：凹凸度很小时弧退化成半径极大的圆
     * （bend=0 时 R ≈ halfH²/0.002，可达 1e8），拿 Ry 当纵向范围会把整张图撑到
     * 几万像素高，栅格化只能降到极低倍率 —— 导出图糊成一片、字全看不见。
     */
    model.bands.forEach(band => {
      band.points.forEach(p => addBox(p[0] - 8 * K, p[1] - 8 * K, 16 * K, 16 * K));
    });
    model.sleepers.forEach(line => {
      const x = Math.min(line.x1, line.x2);
      const y = Math.min(line.y1, line.y2);
      addBox(x - 4 * K, y - 4 * K, Math.abs(line.x2 - line.x1) + 8 * K, Math.abs(line.y2 - line.y1) + 8 * K);
    });
  });

  /* 3) 连线 */
  const wires = [];
  forEachVisibleRelation(r => {
    const m = wirePaintModel(r);
    if (!m) return;
    const c = m.ctrl;
    const d = c.lead
      ? `M${fmt(m.x1)},${fmt(m.y1)}L${fmt(c.ax)},${fmt(c.ay)}C${fmt(c.c1x)},${fmt(c.c1y)} ${fmt(c.c2x)},${fmt(c.c2y)} ${fmt(c.bx)},${fmt(c.by)}L${fmt(m.x2)},${fmt(m.y2)}`
      : `M${fmt(m.x1)},${fmt(m.y1)}C${fmt(c.c1x)},${fmt(c.c1y)} ${fmt(c.c2x)},${fmt(c.c2y)} ${fmt(m.x2)},${fmt(m.y2)}`;
    if (d.indexOf('null') >= 0) return;
    wires.push({
      d,
      stroke: m.stroke,
      width: m.width,
      alpha: m.alpha,
      arrow: m.arrow ? { points: m.arrow.points, width: m.arrow.width } : null
    });
  });

  /* 4) 列头 */
  const heads = headScene(layoutHeads());
  heads.forEach(h => {
    addBox(h.x, h.y, h.w, h.h);
    // 列名 / 数量在胶囊内，不需要单独扩边界
  });

  /* 5) 空列占位 */
  const emptyCols = [];
  const HS = S.THEME.head;
  COLS.forEach((c, ci) => {
    if (S.hiddenCols.has(ci)) return;
    if (c && Array.isArray(c.items) && c.items.length) return;
    const band = headBand(ci);
    const w = Math.max(160 * K, band.right - band.left);
    const h = 120 * K;
    const item = {
      x: band.center - w / 2,
      y: S.CONTENT_Y0 || contentTopY(),
      w,
      h,
      r: 10 * K,
      stroke: col(HS.segBorder, 1),
      strokeWidth: 1.2 * K,
      text: DISPLAY_TEXTS.columnEmpty.none((c && c.name) || ''),
      textColor: col(HS.title, 1),
      textSize: HS.unitSize * K
    };
    emptyCols.push(item);
    addBox(item.x, item.y, item.w, item.h);
  });

  /* 6) 圆心 */
  const core = await coreScene(cache);
  if (core) {
    const r = core.radius + 16 * coreUnit();
    addBox(core.cx - r, core.cy - r, r * 2, r * 2);
    if (core.title) {
      addBox(core.title.x, core.title.y, core.title.w, core.title.h);
    }
  }

  /* 7) 纵向兜底：轨道 / 动车在内容下方还会伸出约 34K */
  if (S.CONTENT_H > 0) {
    addBox(0, S.CONTENT_Y0, 1, S.CONTENT_H + 34 * K);
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) return null;

  const width = Math.max(1, Math.ceil(xMax - xMin + pad * 2));
  const height = Math.max(1, Math.ceil(yMax - yMin + pad * 2));
  if (onProgress) onProgress('正在拼装 SVG…', 80);
  const svg = renderSvgScene({
    width,
    height,
    dx: pad - xMin,
    dy: pad - yMin,
    rails,
    core,
    wires,
    cards,
    emptyCols,
    heads
  });
  return { svg, width, height };
}
