/**
 * 调色板：每列颜色 + 连线颜色 —— 皮肤系统的**默认值来源**。
 *
 * 列颜色（圆点 / 描边）会被 props.columnColors 覆盖；连线颜色会被 props.wireColors 覆盖。
 * 颜色一律是 0xRRGGBB 数字（Canvas 用），props 里也可以传 '#ff0000' 字符串。
 */

/** 每列默认配色（按列下标循环）：{ dot: 圆点/主色, edge: 卡片描边 } */
export const COLUMN_PALETTES = {
  light: [
    { dot: 0xef4550, edge: 0xf3b9be }, // 红
    { dot: 0xe8a012, edge: 0xf2d79b }, // 金
    { dot: 0x2f8fd0, edge: 0xbcd4f5 } // 蓝
  ],
  dark: [
    { dot: 0xff7a84, edge: 0x5c2f36 },
    { dot: 0xf5b64a, edge: 0x5a4722 },
    { dot: 0x63b6ef, edge: 0x24465f }
  ]
};

/**
 * 连线颜色：`direct` = 高亮直达线，`base` = 普通线，`core` = 圆心连线。
 * 动态配色（设置「连线 → 动态」）时按**所在列**的 dot 着色。
 */
export const WIRE_COLORS = {
  light: { direct: 0x1d56c8, base: 0x2f6fe4, core: 0x2f6fe4 },
  dark: { direct: 0x9dbcff, base: 0x4b81ff, core: 0x4b81ff }
};

/** '#ff0000' / 'f00' / 0xRRGGBB → 数字；非法值退回 fallback。 */
export function normalizeColor(v, fallback) {
  if (typeof v === 'number' && isFinite(v)) return v >>> 0;
  if (typeof v === 'string') {
    const s = v.trim().replace(/^#/, '');
    if (/^[0-9a-f]{6}$/i.test(s)) return parseInt(s, 16);
    if (/^[0-9a-f]{3}$/i.test(s)) return parseInt(s.split('').map((c) => c + c).join(''), 16);
  }
  return fallback;
}
