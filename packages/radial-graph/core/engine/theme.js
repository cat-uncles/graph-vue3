/**
 * 双主题色板 + Canvas 2D 绘图 helper。
 *
 * 所有绘制颜色统一走 T()/col()：浅色主题把「深色原色」映射为浅色方案，
 * RAW=true 时跳过映射（用于动车 / 轨道纹理，保持写实原样）。
 */

/* ===== 双主题引擎色板：浅色映射（深色=原色不映射） ===== */
const LIGHT_MAP = {
  /* 模块卡 */ 0x0d4a94: 0xeaf2ff, 0x60c8ff: 0xa9c6f2, 0x49c8ff: 0x4b81ff, 0xeaf7ff: 0x384161, 0x9fd8ff: 0x5d7295,
  /* 徽章 */ 0x14965a: 0xe2f6e9, 0xaa6e0a: 0xfdf1dd, 0x50e6a0: 0x9fdcb6, 0xffc85a: 0xf0c37a, 0x8ff5c4: 0x1a9c52, 0xffe1a0: 0xb87414,
  /* 专业点 */ 0x147ad0: 0xf1f6ff, 0x9a6a12: 0xfdf6e8, 0x82d7ff: 0x9dbfee, 0x2fe0d0: 0x4b81ff, 0xffd548: 0xf5a623,
  0xffffff: 0x384161, 0xf2f8ff: 0xffffff, 0xcfe8ff: 0x7c8fb3,
  /* 任务卡 */ 0x0c3980: 0xf7faff, 0x6ecdff: 0xa8c4ef, 0xffc247: 0xf0c37a, 0xff4f61: 0xf0536a, 0xff9a24: 0xffa940,
  0x8ccdf5: 0x8496b8, 0x2aa6ff: 0xa8c4ef,
  /* 企业路径 */ 0x25c4f5: 0x4b81ff, 0x25dc78: 0x3cc86c, 0xdff3ff: 0x384161, 0xa6cdeb: 0x6c80a4, 0x96cdf0: 0x8496b8,
  /* 资源卡 */ 0x0f5aa8: 0xf1f6ff, 0x4a5578: 0xfdf6e8, 0x78cdff: 0x9dbfee, 0xa0b4e0: 0xedc98b, 0xbfe2ff: 0x5d7295, 0x96c8eb: 0x8496b8,
  /* 徽章数字 */ 0x094634: 0xe6f7ee, 0x84f0b4: 0x9fdcb6, 0xd9ffe9: 0x1a9c52, 0xf98814: 0xffa940, 0x16a55e: 0x3cc86c, 0x1166c9: 0x4b81ff,
  /* 圆心 */ 0x0a4fa8: 0x2f6fe4, 0x5ec8ff: 0xd6e5ff,
  /* 舞台装饰 */ 0x50beff: 0x7fa8e8, 0x4fc8ff: 0x8fb4ee, 0x6fd8ff: 0x4b81ff, 0x8ce0ff: 0x9dbfee,
  0x2b8ff0: 0x4b81ff, 0x041c3a: 0xffffff, 0xbfe6ff: 0x4a5d80, 0x8fd8ff: 0x6c80a4, 0x9ffff0: 0x4b81ff,
  /* 可信度条/杂项 */ 0x1a9d5c: 0x3cc86c, 0x7a5cff: 0x8a7cf0, 0x50dcdc: 0x4b81ff, 0x38d8ff: 0x4b81ff, 0x2a86c8: 0x6f9bff,
  /* 轨道/道砟：浅色下加深蓝灰，提升辨识度 */ 0x0a1522: 0x5d78a3, 0x27405a: 0x7f9bc0, 0x35516c: 0x9db4d2,
  0x5e7a90: 0x6d8bb0, 0x12263a: 0x4e6b92, 0x140f0c: 0x8c7560, 0x756352: 0xa8927a,
  0x060e18: 0x5a7396, 0x8fa1b0: 0x8aa2c0, 0xe6f0f8: 0xffffff
};

let CUR_THEME = 'light';
let RAW = false;

/** 当前是否浅色主题（纹理烘焙需要按主题选色）。 */
export function isLight() {
  return CUR_THEME === 'light';
}

/** 切换主题（原页面只支持 light，保留接口以保证行为一致）。 */
export function setTheme(theme) {
  CUR_THEME = theme === 'dark' ? 'dark' : 'light';
}

/** 临时跳过颜色映射（用于写实纹理）。 */
export function setRaw(value) {
  RAW = !!value;
}

/** 读取 RAW 标记。 */
export function getRaw() {
  return RAW;
}

/** 颜色映射：浅色主题下把原色映射为浅色方案。 */
export function T(h) {
  return CUR_THEME === 'light' && !RAW && LIGHT_MAP[h] != null ? LIGHT_MAP[h] : h;
}

/** 0xRRGGBB + alpha → css 颜色。 */
export function col(n, a) {
  n = T(n);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return a == null ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
}

export function roundRectPath(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 圆角矩形（可填充 + 描边）。 */
export function rr(c, x, y, w, h, r, fill, alpha, line, lineA) {
  roundRectPath(c, x, y, w, h, r);
  if (fill != null) {
    c.fillStyle = col(fill, alpha == null ? 1 : alpha);
    c.fill();
  }
  if (line != null) {
    c.lineWidth = 1;
    c.strokeStyle = col(line, lineA == null ? 1 : lineA);
    c.stroke();
  }
}

/** 圆形（可填充 + 描边）。 */
export function circ(c, x, y, r, fill, fillA, line, lineW, lineA) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill != null) {
    c.fillStyle = col(fill, fillA == null ? 1 : fillA);
    c.fill();
  }
  if (line != null) {
    c.lineWidth = lineW == null ? 1 : lineW;
    c.strokeStyle = col(line, lineA == null ? 1 : lineA);
    c.stroke();
  }
}

/** 填充矩形。 */
export function rect(c, x, y, w, h, fill, alpha) {
  c.fillStyle = col(fill, alpha == null ? 1 : alpha);
  c.fillRect(x, y, w, h);
}

/**
 * 文本绘制。对齐语义与 Pixi Text 保持一致：
 * ax/ay：0=左/上，0.5=中，1=右/下；ay 默认 top（Pixi Text.y 是文本框顶边）。
 * ay 传 'base' 时按字母基线（alphabetic）绘制，便于用 measureText 的墨迹框精确垂直居中。
 * maxW 存在时按宽度等比缩放，保证不溢出卡片。
 */
export function txt(c, str, x, y, size, color, weight, maxW, ax, ay) {
  c.font = `${weight || 'normal'} ${size}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
  c.textAlign = ax === 0.5 ? 'center' : ax === 1 ? 'right' : 'left';
  c.textBaseline = ay === 0.5 ? 'middle' : ay === 1 ? 'bottom' : ay === 'base' ? 'alphabetic' : 'top';
  let sc = 1;
  if (maxW) {
    const tw = c.measureText(str).width;
    if (tw > maxW) sc = maxW / tw;
  }
  c.save();
  c.translate(x, y);
  if (sc !== 1) c.scale(sc, sc);
  c.fillStyle = col(color, 1);
  c.fillText(str, 0, 0);
  c.restore();
}
