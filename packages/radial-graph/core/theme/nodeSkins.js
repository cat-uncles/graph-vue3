/**
 * 节点卡片皮肤：**内容 UI 布局 + 配色**的唯一定义处（供 engine/textures.js 的 paint* 使用）。
 *
 * 每个皮肤包含：
 *   - 配色：底 / 标题 / 副行 / 描述 / 角标 / 可信度角标；
 *   - 布局：圆角半径、左右内边距、圆点半径、字号（按卡片类型 point/task/path）。
 * 卡片宽度仍由「节点宽度」设置决定；这里的 padX 是在其基础上额外的左右内缩。
 * 每列的圆点 / 描边颜色不在这里 —— 见 palettes.js（可用 props.columnColors 覆盖）。
 */
import { publicAsset } from '@graph/shared/utils/publicAsset';

/**
 * 节点**形状**（可与皮肤混用，同一列可以同时出现多种）：
 *   pill      默认：圆角胶囊（半径 = skin.radius[type]）
 *   square    直角矩形
 *   irregular 不规则：斜切平行四边形（左上 / 右下削角）
 *   ticket    票券：右侧票根 + 上下边缘的齿孔缺口
 *   stack     层叠：后层从右 / 下露出，前层保持水平
 *   tab       标签：左上凸起（分类标签长在轮廓上）
 *   fold      折页：只切右下角，切口内画折角
 *   organic   有机软边：四角不对称的大圆角
 *
 * 形状默认值也可由皮肤给出（skin.shape），每个节点可用 `item.skin` 覆盖
 * （见 resolveNodeStyle / nodeSkinShape）。
 */
export const NODE_SHAPES = ['pill', 'square', 'irregular', 'ticket', 'stack', 'tab', 'fold', 'organic', 'train'];

/** 异型形状（有独立轮廓 / 装饰绘制；供绘制层判断是否走 nodeShapeGeom）。 */
export const IRREGULAR_SHAPES = ['ticket', 'stack', 'tab', 'fold', 'organic', 'train'];

export function isIrregularShape(shape) {
  return IRREGULAR_SHAPES.indexOf(shape) >= 0;
}

/** 某节点要用的形状名：item.skin.shape 优先，其次皮肤默认 shape，最后 pill。 */
export function nodeSkinShape(item, skin) {
  const raw = item && item.skin;
  const o = typeof raw === 'string' ? { shape: raw } : raw || {};
  if (NODE_SHAPES.indexOf(o.shape) >= 0) return o.shape;
  if (skin && NODE_SHAPES.indexOf(skin.shape) >= 0) return skin.shape;
  return 'pill';
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function rawCss(v) {
  return typeof v === 'string' ? v : '#' + (v >>> 0).toString(16).padStart(6, '0');
}

function isDarkColor(v) {
  let n = v;
  if (typeof n === 'string') {
    const s = n.replace('#', '');
    if (s.length === 6) n = parseInt(s, 16);
    else return false;
  }
  if (typeof n !== 'number') return false;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 0.299 + g * 0.587 + b * 0.114) < 138;
}

/**
 * 异型形状的关键尺寸（逻辑 px）。所有值都由 w/h 推出来，
 * 保证纹理烘焙（边界 W×H）、悬停描边、端口、命中拿到同一份几何。
 */
export function nodeShapeMetrics(shape, w, h) {
  const W = Math.max(1, w || 0);
  const H = Math.max(1, h || 0);
  const minDim = Math.min(W, H);
  if (shape === 'ticket') {
    // 票根（虚线右侧放插图）约占 36%；窄卡不超过 44%，仍给正文留空间
    const stubW = Math.min(clamp(W * 0.36, 64, 140), W * 0.44);
    return {
      stubW,
      divider: W - stubW,
      // 参考图：左右边缘各两个缺口（约 28% / 72% 高度）
      notchR: clamp(H * 0.05, 5, 8),
      notchYs: [H * 0.28, H * 0.72]
    };
  }
  if (shape === 'stack') {
    // 只跟宽度走：高度计算与排版两处读同一份内缩，避免「先按基础高度算、再按最终高度画」漂移
    return { off: clamp(W * 0.03, 8, 11) };
  }
  if (shape === 'tab') {
    return {
      // 参考图：凸起高/宽约卡片宽的 9%，凸起宽约 33.5%，右侧是等宽高的 S 形过渡
      tabH: clamp(W * 0.09, 22, 32),
      tabW: Math.min(clamp(W * 0.335, 88, 150), Math.max(48, W - 70)),
      fillet: clamp(W * 0.09, 22, 32),
      rt: clamp(W * 0.04, 8, 12)
    };
  }
  if (shape === 'fold') {
    // 右上切角：约卡片宽 17% / 高 26%
    return { cut: clamp(Math.min(W * 0.17, H * 0.26), 22, 52) };
  }
  if (shape === 'train') {
    // 列车放在卡片「上面」：图片悬在卡片顶部之上，底部与卡片顶边略微重叠
    const imgW = W - 20;
    const imgH = imgW / 4.36;
    const overlap = Math.round(imgH * 0.22);
    return {
      imgW,
      imgH,
      overlap,
      bodyTop: imgH - overlap
    };
  }
  return {};
}

/* ===== 中性路径命令：Canvas 与 SVG 共用的唯一几何源 =====
 * ops 只包含 M / L / Q / Z，两种后端的转换完全同构，避免「画布和导出各写一套」漂移。 */
export function traceOps(c, ops) {
  if (!ops || !ops.length) return;
  c.beginPath();
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    if (op[0] === 'M') c.moveTo(op[1], op[2]);
    else if (op[0] === 'L') c.lineTo(op[1], op[2]);
    else if (op[0] === 'Q') c.quadraticCurveTo(op[1], op[2], op[3], op[4]);
    else if (op[0] === 'C') c.bezierCurveTo(op[1], op[2], op[3], op[4], op[5], op[6]);
    else if (op[0] === 'Z') c.closePath();
  }
}

export function opsToPathD(ops) {
  const f = (n) => Math.round(n * 100) / 100;
  return (ops || []).map((op) => (
    op[0] === 'Z' ? 'Z' : op[0] + op.slice(1).map(f).join(',')
  )).join('');
}

/** 圆角矩形（中性命令）。 */
function roundedRectOps(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
  return [
    ['M', x + rr, y],
    ['L', x + w - rr, y],
    ['Q', x + w, y, x + w, y + rr],
    ['L', x + w, y + h - rr],
    ['Q', x + w, y + h, x + w - rr, y + h],
    ['L', x + rr, y + h],
    ['Q', x, y + h, x, y + h - rr],
    ['L', x, y + rr],
    ['Q', x, y, x + rr, y],
    ['Z']
  ];
}

function rectOps(x, y, w, h) {
  return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
}

/** 圆（4 段 Q 近似），用于票券虚线两端的圆点。 */
function circleOps(cx, cy, r) {
  const k = r * 0.5523;
  return [
    ['M', cx + r, cy],
    ['Q', cx + r, cy - k, cx + k, cy - r],
    ['Q', cx - k, cy - r, cx - r, cy],
    ['Q', cx - r, cy + k, cx - k, cy + r],
    ['Q', cx + k, cy + r, cx + r, cy],
    ['Z']
  ];
}

/** 票券：圆角矩形，左右边缘各两个半圆缺口（参考图的四缺口票券）。 */
function ticketOps(x, y, w, h, r) {
  const M = nodeShapeMetrics('ticket', w, h);
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
  const nr = M.notchR;
  const y1 = y + M.notchYs[0];
  const y2 = y + M.notchYs[1];
  return [
    ['M', x + rr, y],
    ['L', x + w - rr, y],
    ['Q', x + w, y, x + w, y + rr],
    // 右边上方缺口
    ['L', x + w, y1 - nr],
    ['Q', x + w - nr, y1 - nr, x + w - nr, y1],
    ['Q', x + w - nr, y1 + nr, x + w, y1 + nr],
    // 右边下方缺口
    ['L', x + w, y2 - nr],
    ['Q', x + w - nr, y2 - nr, x + w - nr, y2],
    ['Q', x + w - nr, y2 + nr, x + w, y2 + nr],
    ['L', x + w, y + h - rr],
    ['Q', x + w, y + h, x + w - rr, y + h],
    ['L', x + rr, y + h],
    ['Q', x, y + h, x, y + h - rr],
    // 左边下方缺口（从下往上走）
    ['L', x, y2 + nr],
    ['Q', x + nr, y2 + nr, x + nr, y2],
    ['Q', x + nr, y2 - nr, x, y2 - nr],
    // 左边上方缺口
    ['L', x, y1 + nr],
    ['Q', x + nr, y1 + nr, x + nr, y1],
    ['Q', x + nr, y1 - nr, x, y1 - nr],
    ['L', x, y + rr],
    ['Q', x, y, x + rr, y],
    ['Z']
  ];
}

/** 标签凸起：左上凸起，主体顶边低于凸起；右侧插画可以向上越出卡片。 */
function tabOps(x, y, w, h, r) {
  const M = nodeShapeMetrics('tab', w, h);
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
  const tabH = M.tabH;
  const tabW = Math.min(M.tabW, w - rr - 12);
  const fw = Math.max(4, Math.min(M.fillet, w - tabW - rr - 8));
  const rtl = Math.min(M.rt, tabW / 2, tabH / 2);
  const bodyTop = y + tabH;
  return [
    ['M', x, y + h - rr],
    ['Q', x, y + h, x + rr, y + h],
    ['L', x + w - rr, y + h],
    ['Q', x + w, y + h, x + w, y + h - rr],
    ['L', x + w, bodyTop + rr],
    ['Q', x + w, bodyTop, x + w - rr, bodyTop],
    ['L', x + tabW + fw, bodyTop],
    // 凸起右侧：从主体顶边平滑升到凸起顶边的 S 形曲线（参考图是一整段弧）
    ['C', x + tabW + fw * 0.62, bodyTop, x + tabW + fw * 0.38, y, x + tabW, y],
    ['L', x + rtl, y],
    ['Q', x, y, x, y + rtl],
    ['L', x, y + h - rr],
    ['Z']
  ];
}

/** 折页：只切右上角（参考图 FIELD REPORT），右下角保持完整。 */
function foldOps(x, y, w, h, r) {
  const M = nodeShapeMetrics('fold', w, h);
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
  const cut = Math.min(M.cut, h - rr, w - rr);
  return [
    ['M', x + rr, y],
    ['L', x + w - cut, y],
    ['L', x + w, y + cut],
    ['L', x + w, y + h - rr],
    ['Q', x + w, y + h, x + w - rr, y + h],
    ['L', x + rr, y + h],
    ['Q', x, y + h, x, y + h - rr],
    ['L', x, y + rr],
    ['Q', x, y, x + rr, y],
    ['Z']
  ];
}

/**
 * 有机软边：直接按参考图描出的 48 点轮廓（归一化 0..1），
 * 用中点二次曲线平滑连接，曲线不越出轮廓点。
 */
const ORGANIC_CONTOUR = [
  [0.103, 0.0],
  [0.0372, 0.0417],
  [0.0215, 0.0833],
  [0.0086, 0.125],
  [0.0014, 0.1667],
  [0.0, 0.2083],
  [0.0, 0.25],
  [0.0, 0.2917],
  [0.0043, 0.3333],
  [0.0086, 0.375],
  [0.0143, 0.4167],
  [0.0172, 0.4583],
  [0.02, 0.5],
  [0.02, 0.5417],
  [0.0172, 0.5833],
  [0.0157, 0.625],
  [0.0086, 0.6667],
  [0.0057, 0.7083],
  [0.0014, 0.75],
  [0.0, 0.7917],
  [0.0, 0.8333],
  [0.0029, 0.875],
  [0.01, 0.9167],
  [0.0258, 0.9583],
  [0.0644, 1.0],
  [0.9356, 1.0],
  [0.9742, 0.9583],
  [0.99, 0.9167],
  [0.9971, 0.875],
  [1.0, 0.8333],
  [1.0, 0.7917],
  [0.9986, 0.75],
  [0.9943, 0.7083],
  [0.9914, 0.6667],
  [0.9843, 0.625],
  [0.9828, 0.5833],
  [0.98, 0.5417],
  [0.98, 0.5],
  [0.9828, 0.4583],
  [0.9857, 0.4167],
  [0.9914, 0.375],
  [0.9957, 0.3333],
  [1.0, 0.2917],
  [1.0, 0.25],
  [1.0, 0.2083],
  [0.9986, 0.1667],
  [0.9914, 0.125],
  [0.9785, 0.0833],
  [0.9628, 0.0417],
  [0.897, 0.0]
];

function organicOps(x, y, w, h) {
  const pts = ORGANIC_CONTOUR;
  const n = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[0], pts[1]);
  const ops = [['M', x + m0[0] * w, y + m0[1] * h]];
  // 用相邻点中点作为端点、原轮廓点作为控制点：曲线始终在描点内部，不会越界
  for (let i = 1; i <= n; i += 1) {
    const p = pts[i % n];
    const m = mid(pts[i % n], pts[(i + 1) % n]);
    ops.push(['Q', x + p[0] * w, y + p[1] * h, x + m[0] * w, y + m[1] * h]);
  }
  ops.push(['Z']);
  return ops;
}

/**
 * 异型轮廓 + 装饰图层（相对卡片左上角）。
 * 返回：
 *   body  [{op...}]            主轮廓（fill / clip / stroke / hover 都用它）
 *   under [{ ops, kind, clip }] 画在主体之前的层（层叠背板）
 *   over  [{ ops, kind, clip, stroke?, dash? }] 画在主体之后的层
 */
export function nodeShapeGeom(shape, x, y, w, h, r) {
  if (shape === 'ticket') {
    const M = nodeShapeMetrics('ticket', w, h);
    const d = M.divider;
    const dotR = 1.6;
    return {
      body: ticketOps(x, y, w, h, r),
      under: [],
      over: [
        { ops: rectOps(d, y, x + w - d, h), kind: 'stub', clip: true },
        { ops: [['M', d, y + 7], ['L', d, y + h - 7]], kind: 'line', clip: true, stroke: true, dash: [3, 4] },
        { ops: circleOps(d, y + 3.5, dotR), kind: 'line', clip: true },
        { ops: circleOps(d, y + h - 3.5, dotR), kind: 'line', clip: true }
      ]
    };
  }
  if (shape === 'stack') {
    const M = nodeShapeMetrics('stack', w, h);
    const fh = h - M.off;
    // 前层完整宽度；后层在下方露出 off 高，左右各内缩 off（参考图的柔和层叠）
    const back = roundedRectOps(x + M.off, y + M.off, w - M.off * 2, fh, r);
    return {
      body: roundedRectOps(x, y, w, fh, r),
      under: [
        { ops: back, kind: 'back', clip: false },
        { ops: back, kind: 'backBorder', clip: false, stroke: true }
      ],
      over: []
    };
  }
  if (shape === 'tab') {
    // 凸起与主体同色，只靠轮廓区分（参考图）
    return {
      body: tabOps(x, y, w, h, r),
      under: [],
      over: []
    };
  }
  if (shape === 'fold') {
    const M = nodeShapeMetrics('fold', w, h);
    const rr = Math.max(0, Math.min(r, h / 2, w / 2));
    const cut = Math.min(M.cut, h - rr, w - rr);
    // 右上角折角：切线与内折三角
    return {
      body: foldOps(x, y, w, h, r),
      under: [],
      over: [
        {
          ops: [
            ['M', x + w - cut, y],
            ['L', x + w, y + cut],
            ['L', x + w - cut, y + cut],
            ['Z']
          ],
          kind: 'fold',
          clip: false
        },
        {
          ops: [['M', x + w - cut, y], ['L', x + w, y + cut]],
          kind: 'line',
          clip: false,
          stroke: true
        }
      ]
    };
  }
  if (shape === 'organic') {
    return { body: organicOps(x, y, w, h), under: [], over: [] };
  }
  if (shape === 'train') {
    const M = nodeShapeMetrics('train', w, h);
    const top = y + Math.min(M.bodyTop || 0, h * 0.5);
    const rr = Math.max(0, Math.min(r, (y + h - top) / 2, w / 2));
    // 卡片本体从 bodyTop 开始：列车从上方叠在卡片顶上
    return { body: roundedRectOps(x, top, w, y + h - top, rr), under: [], over: [] };
  }
  return { body: null, under: [], over: [] };
}

/**
 * 把几何图层解析成可直接绘制的样式（Canvas / SVG 共用）：
 *   { under: [entry], over: [entry] }
 * entry = { ops, clip, fill?, alpha?, stroke?, width?, dash? }
 * 颜色输出 raw CSS（不走主题浅色映射），缺省装饰色按卡片底色明暗生成。
 */
export function nodeShapeDecor(shape, x, y, w, h, r, decor, bg) {
  const G = nodeShapeGeom(shape, x, y, w, h, r);
  const D = decor || {};
  const dark = isDarkColor(bg);
  const defaultFill = dark ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.07)';
  const defaultLine = dark ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.16)';
  const colorOf = (kind) => (
    D[kind] != null ? rawCss(D[kind])
      : (kind === 'line' || /Border$/.test(kind) ? defaultLine : defaultFill)
  );
  const alphaOf = (kind) => (D[kind + 'Alpha'] != null ? D[kind + 'Alpha'] : 1);
  const mapEntry = (e) => {
    if (e.stroke) {
      return {
        ops: e.ops,
        clip: !!e.clip,
        stroke: colorOf(e.kind),
        width: D.lineWidth != null ? D.lineWidth : 1,
        dash: e.dash || null,
        alpha: alphaOf(e.kind)
      };
    }
    return {
      ops: e.ops,
      clip: !!e.clip,
      fill: colorOf(e.kind),
      alpha: alphaOf(e.kind)
    };
  };
  return {
    under: G.under.map(mapEntry),
    over: G.over.map(mapEntry)
  };
}

/**
 * Canvas 轮廓路径（供 textures.js 的 bake 使用，也用于悬停高亮 / 选中描边）。
 * 老形状（pill / square / irregular）保持原有几何；异型统一走 nodeShapeGeom。
 */
export function nodeShapePath(c, shape, x, y, w, h, r) {
  if (isIrregularShape(shape)) {
    traceOps(c, nodeShapeGeom(shape, x, y, w, h, r).body);
    return;
  }
  if (shape === 'square') {
    c.beginPath();
    c.rect(x, y, w, h);
    return;
  }
  if (shape === 'irregular') {
    const cut = Math.min(h * 0.42, w * 0.08);
    c.beginPath();
    c.moveTo(x + cut, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w - cut, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    return;
  }
  // pill / 圆角矩形（r 为半径，自带 120° 近似避免依赖 ctx.roundRect）
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rr);
  c.lineTo(x + w, y + h - rr);
  c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  c.lineTo(x + rr, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rr);
  c.lineTo(x, y + rr);
  c.quadraticCurveTo(x, y, x + rr, y);
  c.closePath();
}

/**
 * SVG 轮廓 path（与 nodeShapePath 同一套几何；供 engine/svg-render.js 使用）。
 */
export function nodeShapePathD(shape, x, y, w, h, r) {
  if (!(w > 0) || !(h > 0)) return '';
  if (isIrregularShape(shape)) {
    return opsToPathD(nodeShapeGeom(shape, x, y, w, h, r).body);
  }
  if (shape === 'square') {
    return `M${x},${y}H${x + w}V${y + h}H${x}Z`;
  }
  if (shape === 'irregular') {
    const cut = Math.min(h * 0.42, w * 0.08);
    return `M${x + cut},${y}H${x + w}L${x + w - cut},${y + h}H${x}Z`;
  }
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
  return (
    `M${x + rr},${y}` +
    `H${x + w - rr}` +
    `A${rr},${rr} 0 0 1 ${x + w},${y + rr}` +
    `V${y + h - rr}` +
    `A${rr},${rr} 0 0 1 ${x + w - rr},${y + h}` +
    `H${x + rr}` +
    `A${rr},${rr} 0 0 1 ${x},${y + h - rr}` +
    `V${y + rr}` +
    `A${rr},${rr} 0 0 1 ${x + rr},${y}Z`
  );
}

/** 装饰图层 ops → SVG path d。 */
export function nodeDecorPathD(entry) {
  return entry && entry.ops ? opsToPathD(entry.ops) : '';
}

/**
 * 形状的「安全内缩」（逻辑 px）：形状把轮廓削掉多少，内容 / 控件就要往里让多少。
 * 纹理绘制、拖动手柄 / 选择框定位、端口、命中检测都读这一份，保证四者对齐。
 */
export function nodeShapeInsets(shape, w, h) {
  if (shape === 'irregular') {
    const cut = Math.min(h * 0.42, w * 0.08);
    return { left: cut, right: cut, top: 0, bottom: 0, cut };
  }
  if (shape === 'ticket') {
    const M = nodeShapeMetrics(shape, w, h);
    return { left: 0, right: M.stubW + 4, top: 0, bottom: 0, cut: 0, ...M };
  }
  if (shape === 'stack') {
    const M = nodeShapeMetrics(shape, w, h);
    return { left: 0, right: 0, top: 0, bottom: M.off, cut: 0, ...M };
  }
  if (shape === 'tab') {
    const M = nodeShapeMetrics(shape, w, h);
    return { left: 0, right: 0, top: M.tabH, bottom: 0, cut: 0, ...M };
  }
  if (shape === 'fold') {
    const M = nodeShapeMetrics(shape, w, h);
    return { left: 0, right: 0, top: 0, bottom: 0, cut: M.cut, ...M };
  }
  if (shape === 'organic') {
    return { left: 4, right: 4, top: 3, bottom: 3, cut: 0 };
  }
  if (shape === 'train') {
    const M = nodeShapeMetrics(shape, w, h);
    // 正文从卡片本体顶边开始排（列车在卡片之上）
    return { left: 0, right: 0, top: M.bodyTop, bottom: 0, cut: 0, ...M };
  }
  return { left: 0, right: 0, top: 0, bottom: 0, cut: 0 };
}

/**
 * 形状在给定高度 y 处的左 / 右边缘 x（相对卡片左上角，逻辑 px）。
 * 端口要贴在真实轮廓上，不能一律用矩形右边。
 */
export function nodeEdgeX(shape, w, h, y, side) {
  // 层叠的前层右缘就是 w（后层只在底部露出，左右是内缩的），端口不能放到 w-off
  if (shape !== 'irregular') return side === 'right' ? w : 0;
  const cut = Math.min(h * 0.42, w * 0.08);
  const t = Math.max(0, Math.min(1, y / Math.max(1, h)));
  // 右边缘：从 (w, 0) 斜到 (w-cut, h)；左边缘：从 (cut, 0) 斜到 (0, h)
  return side === 'right' ? w - cut * t : cut * (1 - t);
}

/** 点是否落在形状内部：命中检测用。 */
export function nodeShapeContains(shape, w, h, x, y) {
  if (x < 0 || y < 0 || x > w || y > h) return false;
  if (shape === 'fold') {
    const cut = Math.min(nodeShapeMetrics(shape, w, h).cut, h, w);
    // 右上切角：三角形内的空白不算卡片
    if (x > w - cut && y < cut) return y <= x - (w - cut);
    return true;
  }
  if (shape === 'stack') {
    const off = nodeShapeMetrics(shape, w, h).off;
    // 前层 (0,0,w,h-off) ∪ 下方露出的后层 (off,off,w-off,h)
    return y <= h - off || (x >= off && x <= w - off);
  }
  if (shape === 'tab') {
    const M = nodeShapeMetrics(shape, w, h);
    // 凸起右侧、主体顶边以上的空白区域不算卡片
    return y >= M.tabH || x <= M.tabW;
  }
  if (shape === 'ticket') {
    const M = nodeShapeMetrics(shape, w, h);
    const nr = M.notchR;
    // 左右边缘各两个半圆缺口不算卡片
    for (let i = 0; i < M.notchYs.length; i += 1) {
      const dy = y - M.notchYs[i];
      if (x > w - nr && (x - w) * (x - w) + dy * dy < nr * nr) return false;
      if (x < nr && x * x + dy * dy < nr * nr) return false;
    }
    return true;
  }
  if (shape === 'irregular') {
    const cut = Math.min(h * 0.42, w * 0.08);
    if (x + y < cut) return false;
    if (w - x + (h - y) < cut) return false;
    return true;
  }
  return true;
}

/**
 * 解析单个节点的样式：皮肤默认值 ← `item.skin` 覆盖。
 * `item.skin` 可以是形状名（'fold'），也可以是对象：
 *   { shape, bg, bgAlpha, bgTop, bgBottom, bgImage, border, borderWidth, radius,
 *     title, sub, meta, decor, tagText, opacity }
 * 例如「有些节点带背景图」「有些不圆角」「有些异型」都可以同列并存。
 * 背景图是 URL：图片加载完成后 textures.js 会自动重烘该列。
 */
export function resolveNodeStyle(item, skin, type) {
  const it = item || {};
  const raw = it.skin || {};
  const o = typeof raw === 'string' ? { shape: raw } : raw;
  const skinShape = skin && NODE_SHAPES.indexOf(skin.shape) >= 0 ? skin.shape : 'pill';
  const shape = NODE_SHAPES.indexOf(o.shape) >= 0 ? o.shape : skinShape;
  return {
    shape,
    radius: o.radius != null ? o.radius : (skin.radius && skin.radius[type]) || 14,
    bg: o.bg != null ? o.bg : skin.bg,
    bgAlpha: o.bgAlpha != null ? o.bgAlpha : skin.bgAlpha,
    // 渐变底：bgTop → bgBottom（竖向）。两者都有才生效，否则退回纯色 bg
    bgTop: o.bgTop != null ? o.bgTop : (skin.bgTop != null ? skin.bgTop : null),
    bgBottom: o.bgBottom != null ? o.bgBottom : (skin.bgBottom != null ? skin.bgBottom : null),
    // 背景图：item.skin.bgImage 覆盖皮肤默认；传 false 可关掉皮肤自带的背景图
    bgImage: o.bgImage === false ? null : (o.bgImage || skin.bgImage || null),
    // 皮肤可给默认描边（如 glass 的统一淡蓝边）；null = 用列颜色描边
    border: o.border != null ? o.border : (skin.border != null ? skin.border : null),
    borderWidth: o.borderWidth != null ? o.borderWidth : 1,
    title: o.title != null ? o.title : skin.title,
    sub: o.sub != null ? o.sub : skin.sub,
    meta: o.meta != null ? o.meta : skin.meta,
    // 异型装饰色（票根底 / 层叠背板 / 凸起底 / 折角 / 虚线）：皮肤默认 ← 节点覆盖
    decor: Object.assign({}, skin.decor || {}, o.decor || {}),
    // 海报式排版的颜色（眉标 / 按钮 / 脚注）：皮肤默认 ← 节点覆盖
    poster: Object.assign({}, skin.poster || {}, o.poster || {}),
    // tab 形状凸起里的分类文字颜色
    tagText: o.tagText != null ? o.tagText : (skin.tagText != null ? skin.tagText : null),
    opacity: o.opacity != null ? o.opacity : 1
  };
}

/** glass 皮肤的默认卡片背景图（`public/bigscreen/`，部署在子路径时也能正确解析） */
const GLASS_BG_IMAGE = publicAsset('bigscreen/node-bg.png');

/* 5 套异型皮肤的公有字段（配色 / 尺寸口径与 glass 对齐，只改形状与主色）。 */
/** 5 个异型皮肤右侧插画（与 glass 的 node-bg.png 一样放在 demo 的 public 下）。 */
const SKIN_ART = {
  ticket: publicAsset('bigscreen/skins/stamp.svg'),
  stack: publicAsset('bigscreen/skins/stopwatch.svg'),
  tab: publicAsset('bigscreen/skins/notebook.svg'),
  fold: publicAsset('bigscreen/skins/document.svg'),
  organic: publicAsset('bigscreen/skins/coffee.svg'),
  train: publicAsset('bigscreen/skins/train.png')
};

/** 参考图的「海报式」卡片排版：眉标 / 大标题 / 说明 / 按钮 / 脚注 / 右侧插画。 */
function poster(opts) {
  return Object.assign({
    padX: 18,
    padTop: 22,
    padBottom: 22,
    eyebrowSize: 8.5,
    eyebrowGap: 9,
    titleSize: 17.5,
    titleLineH: 22,
    descSize: 10.5,
    descLineH: 14,
    descGap: 6,
    btnGap: 12,
    btnH: 24,
    btnPadX: 14,
    btnSize: 10.5,
    footGap: 7,
    footSize: 9
  }, opts || {});
}

function irregularSkin(shape, colors, decor, extra) {
  return Object.assign({
    shape,
    layout: 'poster',
    bg: colors.bg,
    bgAlpha: 1,
    bgTop: colors.bgTop,
    bgBottom: colors.bgBottom,
    border: colors.border,
    title: colors.title,
    sub: colors.sub,
    meta: colors.meta,
    dotR: 5,
    padX: 18,
    radius: { point: 24, task: 24, path: 24 },
    titleSize: { point: 17.5, task: 17.5, path: 17.5 },
    subSize: { point: 10.5, task: 10.5, path: 10.5 },
    metaSize: { task: 10, path: 10 },
    badge: colors.badge,
    cred: { okBg: 0x2f9e5f, inferBg: 0xe8a012, text: 0xffffff },
    thumb: { size: 96, pad: 10, url: SKIN_ART[shape] },
    decor
  }, extra || {});
}

export const NODE_SKINS = {
  /*
   * 玻璃皮肤（大屏默认）：对齐 `src/assets/bigScreen/bg.svg` 的浅蓝玻璃质感 ——
   * 默认卡片底图 `node-bg.png`（cover 裁在卡片轮廓内）、统一淡蓝描边、深蓝标题，
   * 列色只保留在左侧圆点上。单个节点可用 item.skin.bgImage 换图 / false 关掉。
   */
  glass: {
    bg: 0xf7fbff,
    bgAlpha: 1,
    bgTop: 0xffffff,
    bgBottom: 0xd9eaff,
    bgImage: GLASS_BG_IMAGE,
    border: 0xbfd8f7,
    title: 0x1d56c8,
    sub: 0x5f80ab,
    meta: 0x7894b6,
    dotR: 5.2,
    padX: 10,
    radius: { point: 18, task: 17, path: 17 },
    titleSize: { point: 12.5, task: 12.5, path: 12.5 },
    subSize: { point: 10.5, task: 11, path: 10.5 },
    metaSize: { task: 10.5, path: 10 },
    // 右上角标签（分类体系）：浅色底 + 纯白字（不加描边，避免文字看起来发蓝）
    badge: { bg: 0xc7ddff, text: 0xffffff, w: 62, h: 16, r: 8, size: 10.5 },
    cred: { okBg: 0x2f9e5f, inferBg: 0xe8a012, text: 0xffffff },
    /* 右侧节点图标：size = 可用边长（逻辑 px），pad = 与文字的最小间距 */
    thumb: { size: 52, pad: 8 }
  },

  /* 旧版默认（保留可切回） */
  light: {
    bg: 0xf2f8ff,
    bgAlpha: 1,
    title: 0x2f6fe4,
    sub: 0xcfe8ff,
    meta: 0xcfe8ff,
    dotR: 5.2,
    padX: 8,
    radius: { point: 15, task: 14, path: 14 },
    titleSize: { point: 12.5, task: 12.5, path: 12.5 },
    subSize: { point: 10.5, task: 11, path: 10.5 },
    metaSize: { task: 10.5, path: 10 },
    badge: { bg: 0xff9a24, text: 0xf2f8ff, w: 62, h: 16, r: 7, size: 10.5 },
    cred: { okBg: 0x2f9e5f, inferBg: 0xe8a012, text: 0xffffff }
  },

  /* 深色皮肤：演示「换肤」——配色 + 轻微布局差异（圆角更小、内缩 2px） */
  dark: {
    bg: 0x16233a,
    bgAlpha: 0.97,
    title: 0xeaf2ff,
    sub: 0x9fb3cc,
    meta: 0x9fb3cc,
    dotR: 4.9,
    padX: 10,
    radius: { point: 10, task: 10, path: 10 },
    titleSize: { point: 12.5, task: 12.5, path: 12.5 },
    subSize: { point: 10.5, task: 11, path: 10.5 },
    metaSize: { task: 10.5, path: 10 },
    badge: { bg: 0xffa733, text: 0x1a2740, w: 62, h: 16, r: 7, size: 10.5 },
    cred: { okBg: 0x3aa76d, inferBg: 0xd08a16, text: 0xffffff }
  },

  /* ① 票券齿孔：暖纸金；正文与右侧票根分开，缺口不挤占文字 */
  ticket: irregularSkin('ticket', {
    bg: 0xf6e7c6,
    bgTop: 0xf9eed4,
    bgBottom: 0xf1dcb4,
    border: 0xe2c794,
    title: 0x3a2e20,
    sub: 0x7b6747,
    meta: 0x7b6747,
    badge: { bg: 0xe7c77e, text: 0x6b4e1f, w: 62, h: 16, r: 8, size: 10.5 }
  }, {
    stub: 0xf0d8a4,
    stubAlpha: 0.22,
    line: 0xc9a86a
  }, {
    poster: poster({
      eyebrow: 0x8a6a30,
      btnBg: 0x8a5a2b,
      btnText: 0xfff7e8,
      foot: 0x8a7350
    })
  }),

  /* ② 柔和层叠：后层露边，前层保持水平 */
  stack: irregularSkin('stack', {
    bg: 0xe7f2e8,
    bgTop: 0xf0f7f1,
    bgBottom: 0xdcebe0,
    border: 0xc7ddcf,
    title: 0x20382c,
    sub: 0x5f7d6d,
    meta: 0x5f7d6d,
    badge: { bg: 0xcde6d6, text: 0x2b5b45, w: 62, h: 16, r: 8, size: 10.5 }
  }, {
    back: 0x9fc9b2,
    backAlpha: 1,
    backBorder: 0x86b49a,
    line: 0x86b49a
  }, {
    poster: poster({
      eyebrow: 0x4d7a62,
      btnBg: 0x4d7a62,
      btnText: 0xf4fbf7,
      foot: 0x6b8577
    })
  }),

  /* ③ 标签凸起：分类长在轮廓上，凸起内是纯文字 */
  tab: irregularSkin('tab', {
    bg: 0xe6d9f6,
    bgTop: 0xeee5fa,
    bgBottom: 0xddccf2,
    border: 0xd0bef0,
    title: 0x3a2255,
    sub: 0x74608f,
    meta: 0x74608f,
    badge: { bg: 0xd8c4f2, text: 0x4b2a72, w: 62, h: 16, r: 8, size: 10.5 }
  }, {
    line: 0xc0a9e2
  }, {
    tagText: 0x5b45a0,
    poster: poster({
      eyebrow: 0x6b46a0,
      btnBg: 0x5b3a8e,
      btnText: 0xf7f1ff,
      foot: 0x7a6397
    })
  }),

  /* ④ 切角折页：只切右下角，标题与操作仍有完整空间 */
  fold: irregularSkin('fold', {
    bg: 0x1d2938,
    bgTop: 0x223349,
    bgBottom: 0x182331,
    border: 0x384a60,
    title: 0xeaf1f8,
    sub: 0x9fb0c4,
    meta: 0x9fb0c4,
    badge: { bg: 0x3d5878, text: 0xeaf0f7, w: 62, h: 16, r: 8, size: 10.5 }
  }, {
    fold: 0x2f4f74,
    foldAlpha: 1,
    line: 0xa9c6e8,
    lineWidth: 1.5
  }, {
    poster: poster({
      eyebrow: 0x9fb0c4,
      btnBg: 0xcfe3d1,
      btnText: 0x1e2a3b,
      foot: 0x9fb0c4
    })
  }),

  /* ⑥ 列车：右侧车头弧形轮廓 + 列车图片贴边铺满 + 银色车身 */
  train: irregularSkin('train', {
    bg: 0xf2f5f9,
    bgTop: 0xfbfdff,
    bgBottom: 0xe4ebf2,
    border: 0xc3cfdd,
    title: 0x0f1a26,
    sub: 0x66788d,
    meta: 0x66788d,
    badge: { bg: 0xc7ddff, text: 0xffffff, w: 62, h: 16, r: 8, size: 10.5 }
  }, {
    line: 0x2a6db5,
    lineWidth: 1.5
  }, {
    poster: poster({
      eyebrow: 0x2a6db5,
      btnBg: 0x14212f,
      btnText: 0xf3f7fb,
      foot: 0x66788d,
      padTop: 10,
      padBottom: 10,
      eyebrowGap: 6,
      descGap: 4,
      btnGap: 8
    })
  }),

  /* ⑤ 有机软边：外形柔软，内部文字继续沿网格排列 */
  organic: irregularSkin('organic', {
    bg: 0xf3d3c5,
    bgTop: 0xf6dace,
    bgBottom: 0xf0ccbe,
    border: 0xe5b9aa,
    title: 0x4a241f,
    sub: 0x966054,
    meta: 0x966054,
    badge: { bg: 0xefc0b2, text: 0x74362e, w: 62, h: 16, r: 8, size: 10.5 }
  }, {}, {
    poster: poster({
      eyebrow: 0x9a5c53,
      btnBg: 0xa96650,
      btnText: 0xfff3ee,
      foot: 0x9a6258,
      // 参考图里有机软边卡片更扁：收紧上下留白和行距
      padTop: 14,
      padBottom: 10,
      eyebrowGap: 6,
      descGap: 4,
      btnGap: 8,
      btnH: 22,
      footGap: 5
    })
  })
};
