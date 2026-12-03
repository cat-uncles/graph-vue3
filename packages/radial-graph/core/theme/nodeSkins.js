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
 * 每个节点可用 `item.skin` 覆盖（见 resolveNodeStyle）。
 */
export const NODE_SHAPES = ['pill', 'square', 'irregular'];

/** 某节点要用的形状名（只读 item.skin，不依赖皮肤）：供 sprite / 命中 / 端口共用。 */
export function nodeSkinShape(item) {
  const raw = item && item.skin;
  const o = typeof raw === 'string' ? { shape: raw } : raw || {};
  return NODE_SHAPES.indexOf(o.shape) >= 0 ? o.shape : 'pill';
}

/**
 * 形状的「安全内缩」（逻辑 px）：形状把轮廓削掉多少，内容 / 控件就要往里让多少。
 *   irregular：左上 / 右下各削一个 cut（与 nodeShapePath 完全同一公式）
 *   其它形状：不内缩
 * 纹理绘制、拖动手柄 / 选择框定位、端口、命中检测都读这一份，保证四者对齐。
 */
export function nodeShapeInsets(shape, w, h) {
  if (shape === 'irregular') {
    const cut = Math.min(h * 0.42, w * 0.08);
    return { left: cut, right: cut, top: 0, bottom: 0, cut };
  }
  return { left: 0, right: 0, top: 0, bottom: 0, cut: 0 };
}

/**
 * 形状在给定高度 y 处的左 / 右边缘 x（相对卡片左上角，逻辑 px）。
 * pill / square 就是矩形边；irregular 的右边缘是一条斜线（顶边 x=w，底边 x=w-cut），
 * 端口要贴在这条斜线上，不能还用矩形右边。
 */
export function nodeEdgeX(shape, w, h, y, side) {
  if (shape !== 'irregular') return side === 'right' ? w : 0;
  const cut = Math.min(h * 0.42, w * 0.08);
  const t = Math.max(0, Math.min(1, y / Math.max(1, h)));
  // 右边缘：从 (w, 0) 斜到 (w-cut, h)；左边缘：从 (cut, 0) 斜到 (0, h)
  return side === 'right' ? w - cut * t : cut * (1 - t);
}

/** 点是否落在形状内部（irregular 两个削角不算）：命中检测用。 */
export function nodeShapeContains(shape, w, h, x, y) {
  if (x < 0 || y < 0 || x > w || y > h) return false;
  if (shape !== 'irregular') return true;
  const cut = Math.min(h * 0.42, w * 0.08);
  // 左上削角：x/cut + y/cut < 1 → 在三角形外
  if (x + y < cut) return false;
  // 右下削角：(w - x) + (h - y) < cut
  if (w - x + (h - y) < cut) return false;
  return true;
}

/** 在卡片轮廓里绘制背景（供 textures.js 的 bake 使用）。 */
export function nodeShapePath(c, shape, x, y, w, h, r) {
  c.beginPath();
  if (shape === 'square') {
    c.rect(x, y, w, h);
    return;
  }
  if (shape === 'irregular') {
    const cut = Math.min(h * 0.42, w * 0.08);
    c.moveTo(x + cut, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w - cut, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    return;
  }
  // pill / 圆角矩形（r 为半径，自带 120° 近似避免依赖 ctx.roundRect）
  const rr = Math.max(0, Math.min(r, h / 2, w / 2));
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
 * 解析单个节点的样式：皮肤默认值 ← `item.skin` 覆盖。
 * `item.skin` 可以是形状名（'square'），也可以是对象：
 *   { shape, bg, bgAlpha, bgImage, border, borderWidth, radius, title, sub, meta, opacity }
 * 例如「有些节点带背景图」「有些不圆角」「有些不规则」都可以同列并存。
 * 背景图是 URL：图片加载完成后 textures.js 会自动重烘该列。
 */
export function resolveNodeStyle(item, skin, type) {
  const it = item || {};
  const raw = it.skin || {};
  const o = typeof raw === 'string' ? { shape: raw } : raw;
  const shape = NODE_SHAPES.indexOf(o.shape) >= 0 ? o.shape : 'pill';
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
    opacity: o.opacity != null ? o.opacity : 1
  };
}

/** glass 皮肤的默认卡片背景图（`public/bigscreen/`，部署在子路径时也能正确解析） */
const GLASS_BG_IMAGE = publicAsset('bigscreen/node-bg.png');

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
  }
};
