/**
 * 图片导出弹窗的两套档位：
 *
 *   PNG —— **清晰度倍率**：world 坐标 × N 栅格化，倍率越高越清晰、文件越大。
 *   SVG —— **导出尺寸**：矢量本身无分辨率概念，档位 = 输出文件的声明宽度（px），
 *         高度按比例；用途是控制插入文档 / 打印 / 看图软件栅格化时的尺寸。
 *
 * 两套都以 `0` = 「最高」收尾：
 *   - PNG：沿用旧行为（请求最大倍率，实际按输出像素上限自动夹取）；
 *   - SVG：按 PNG 同一套像素上限算出最大声明尺寸。
 *
 * 默认选第一档（最小），弹窗初始化与重置都读 DEFAULT_* 常量。
 */
export const EXPORT_SCALE_MAX = 0;

export const PNG_SCALE_OPTIONS = [
  { value: 0.6, label: '0.6x', hint: '快速导出 · 体积小' },
  { value: 0.8, label: '0.8x', hint: '轻量导出' },
  { value: 1, label: '1x', hint: '标准清晰度' },
  { value: 1.2, label: '1.2x', hint: '标准+' },
  { value: 1.4, label: '1.4x', hint: '较清晰' },
  { value: 1.6, label: '1.6x', hint: '较清晰+' },
  { value: 1.8, label: '1.8x', hint: '接近高清' },
  { value: 2, label: '2x', hint: '高清' },
  { value: 3, label: '3x', hint: '超清' },
  { value: 4, label: '4x', hint: '超清 · 文件较大' },
  { value: EXPORT_SCALE_MAX, label: '最高', hint: '按输出上限出图' }
];

export const SVG_SIZE_OPTIONS = [
  { value: 2000, label: '2000', hint: '宽 2000px · 网页 / 屏幕' },
  { value: 2200, label: '2200', hint: '宽 2200px' },
  { value: 2400, label: '2400', hint: '宽 2400px' },
  { value: 2600, label: '2600', hint: '宽 2600px' },
  { value: 2800, label: '2800', hint: '宽 2800px' },
  { value: 3000, label: '3000', hint: '宽 3000px · 文档常用' },
  { value: 4000, label: '4000', hint: '宽 4000px · 演示' },
  { value: 5000, label: '5000', hint: '宽 5000px · 打印' },
  { value: EXPORT_SCALE_MAX, label: '最高', hint: '按输出上限' }
];

/** 弹窗初始档位 = 第一档（最小） */
export const DEFAULT_EXPORT_SCALE = 0.6;
export const DEFAULT_SVG_SIZE = 2000;

/** 只有图片格式需要选档位（数据格式 xlsx / word / xmind / json 不受影响） */
export function supportsExportScale(format) {
  return format === 'png' || format === 'svg';
}

/** 当前格式对应的档位列表（PNG 倍数 / SVG 尺寸） */
export function scaleOptionsFor(format) {
  if (format === 'svg') return SVG_SIZE_OPTIONS;
  if (format === 'png') return PNG_SCALE_OPTIONS;
  return [];
}

/**
 * 宿主自定义档位 → 统一 `{ value, label, hint }`：
 *   - 每项可以是数字，也可以是 `{ value, label?, hint? }`；
 *   - 不传 / 空数组 / 全非法 = 退回内置档位；
 *   - 数字项自动补 label：PNG 补 `x`（1.4 → 1.4x），SVG 就是宽度本身（2400）。
 */
export function resolveScaleOptions(format, pngScales, svgSizes) {
  if (!supportsExportScale(format)) return [];
  const custom = format === 'svg' ? svgSizes : pngScales;
  const builtin = scaleOptionsFor(format);
  if (!Array.isArray(custom) || custom.length === 0) return builtin;
  const suffix = format === 'png' ? 'x' : '';
  const options = [];
  for (const item of custom) {
    const isObj = !!item && typeof item === 'object';
    const value = Number(isObj ? item.value : item);
    if (!Number.isFinite(value)) continue;
    options.push({
      value,
      label: isObj && item.label != null ? String(item.label) : `${value}${suffix}`,
      hint: isObj && item.hint != null ? String(item.hint) : ''
    });
  }
  return options.length ? options : builtin;
}

/** 当前档位的说明文案（options 缺省 = 内置档位） */
export function exportScaleHint(format, value, options) {
  const list = Array.isArray(options) && options.length ? options : scaleOptionsFor(format);
  const option = list.find(item => item.value === Number(value));
  const hint = (option && option.hint) || '';
  if (format === 'svg') {
    return 'SVG 为矢量：尺寸只决定文件的声明宽度（插入文档 / 打印时的栅格化大小），文字图形任何时候都清晰。' +
      (hint ? ' ' + hint : '');
  }
  return 'PNG 按所选倍率栅格化：倍率越高越清晰，文件也越大。' + (hint ? ' ' + hint : '');
}
