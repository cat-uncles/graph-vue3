/**
 * 列间距的纯数学（不依赖引擎状态）：默认卡片宽、基准列距、倍率 ↔ 逻辑 px 换算。
 *
 * 单独成文件，避免 `components/ControlModal.vue` 为了一个换算函数去 import `geometry`
 * （geometry → state → ControlModal 会形成循环依赖）。
 */
/** 默认卡片逻辑宽（对应 textures 的 250 × 1.12），换算列间距时扣掉这部分 */
export const COL_CARD_PX = 280;
/** 一列内容的横向占位（占画板宽比例）：280/1400 = 0.2 */
export const COL_FOOT = 0.2;
/** 「列间距」= 1 时的相邻列距（相邻两列弧心的 x 差） */
export const BASE_COL_SPACING = 0.2859;

export function colSpacingStepOf(g) {
  return COL_FOOT + (BASE_COL_SPACING - COL_FOOT) * g;
}

/** 列间距倍率 → 相邻两列之间的逻辑 px 空白（扣掉一列默认卡片宽）。 */
export function colGapPxOf(spacing) {
  const g = spacing != null ? spacing : 1;
  return Math.round(colSpacingStepOf(g) * 1400 - COL_CARD_PX);
}

/** 逻辑 px 空白 → 列间距倍率（0–600px ↔ 0.2–3×）。 */
export function colSpacingForGapPx(px) {
  const gap = Math.max(0, Math.min(600, Number(px) || 0));
  const g = ((gap + COL_CARD_PX) / 1400 - COL_FOOT) / (BASE_COL_SPACING - COL_FOOT);
  return Math.min(3, Math.max(0.2, g));
}
