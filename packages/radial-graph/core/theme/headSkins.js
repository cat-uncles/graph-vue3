/**
 * 列头皮肤：胶囊 / 列名 / 数量胶囊 / 分段按钮 / 筛选漏斗 / 全选框的配色与关键尺寸。
 * 供 engine/rails.js（measureHead / drawLabels）使用。
 * 每列圆点颜色不在这里 —— 见 palettes.js（props.columnColors 可覆盖）。
 *
 * **列头也可以逐列不同**：`column.headSkin = 'square' | { shape, bg, bgImage, border, title… }`，
 * 同一屏里可以图片底 / 不规则 / 直角混用（见 resolveHeadStyle）。
 */
import { nodeShapePath } from './nodeSkins';
import { normalizeColor } from './palettes';

export const HEAD_SHAPES = ['pill', 'square', 'irregular'];

/**
 * 解析某列列头的样式：皮肤默认值 ← `column.headSkin` 覆盖。
 * 字段：shape / radius / bg / bgAlpha / border / title / bgImage
 * （bgImage 是 URL，画在胶囊轮廓内，cover 居中；加载完下一帧就会画出来）。
 */
export function resolveHeadStyle(column, skin) {
  const c = column || {};
  const raw = c.headSkin || {};
  const o = typeof raw === 'string' ? { shape: raw } : raw;
  const shape = HEAD_SHAPES.indexOf(o.shape) >= 0 ? o.shape : 'pill';
  // 颜色统一归一成 0xRRGGBB 数字：Canvas 的 col() 只认数字，'#rrggbb' 直接传会变黑
  return {
    shape,
    radius: o.radius != null ? o.radius : skin.capH / 2,
    bg: normalizeColor(o.bg, skin.bg),
    bgAlpha: o.bgAlpha != null ? o.bgAlpha : skin.bgAlpha,
    border: normalizeColor(o.border, skin.border),
    borderAlpha: o.borderAlpha != null ? o.borderAlpha : skin.borderAlpha,
    title: normalizeColor(o.title, skin.title),
    bgImage: o.bgImage || null
  };
}

/** 列头胶囊轮廓路径（形状由 resolveHeadStyle 给出）。 */
export function headShapePath(ctx, shape, x, y, w, h, radius) {
  nodeShapePath(ctx, shape, x, y, w, h, radius);
}
export const HEAD_SKINS = {
  light: {
    bg: 0xf2f8ff,
    bgAlpha: 0.88,
    border: 0xbcd4f5,
    borderAlpha: 1,
    title: 0x2f6fe4,
    countBg: 0x2f6fe4,
    countText: 0xf2f8ff,
    countAlpha: 0.92,
    segBg: 0xeaf2ff,
    segBorder: 0x7aa3ff,
    segText: 0x2f6fe4,
    segHover: 0xdbe8ff,
    /* 尺寸（逻辑 px，绘制时再乘 K）：只放真正想可调的那几个
       列头整体放大（capH 28→40）：节点内容起点由 geometry.contentTopY 按 capH 自动下移，
       不会盖住下方节点 */
    capH: 40,
    padX: 18,
    dot: 10,
    gap: 12,
    unitSize: 15,
    countSize: 13,
    btnH: 24,
    segPad: 10,
    segGap: 16,
    /* 筛选漏斗（数量胶囊右侧） */
    filter: { bg: 0xeaf2ff, hover: 0xdbe8ff, on: 0x3a6fe6, icon: 0x2f6fe4, iconOn: 0xffffff, border: 0x7aa3ff },
    /* 列头全选框（多选模式） */
    check: { bg: 0xf2f8ff, on: 0x3a6fe6, border: 0x7aa3ff, mark: 0xffffff }
  },

  dark: {
    bg: 0x1b2b46,
    bgAlpha: 0.94,
    border: 0x3d5a82,
    borderAlpha: 1,
    title: 0xdbe9ff,
    countBg: 0x4b81ff,
    countText: 0xf2f8ff,
    countAlpha: 0.95,
    segBg: 0x22395c,
    segBorder: 0x4b81ff,
    segText: 0xdbe9ff,
    segHover: 0x2e4c78,
    capH: 40,
    padX: 18,
    dot: 10,
    gap: 12,
    unitSize: 15,
    countSize: 13,
    btnH: 24,
    segPad: 10,
    segGap: 16,
    filter: { bg: 0x22395c, hover: 0x2e4c78, on: 0x4b81ff, icon: 0xdbe9ff, iconOn: 0xffffff, border: 0x4b81ff },
    check: { bg: 0x22395c, on: 0x4b81ff, border: 0x4b81ff, mark: 0xffffff }
  }
};
