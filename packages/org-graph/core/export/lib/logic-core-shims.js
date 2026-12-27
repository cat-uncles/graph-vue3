/**
 * graph-svg 的最小依赖垫片 —— 从 @edustd/logic-core / @edustd/theme 摘出来，
 * 供 lib/graph-svg.js 单独使用（两个 Vue 应用解析不到 @edustd 包）。
 *
 *   M                 布局尺寸（logic-core/src/tokens.ts）
 *   route             连线贝塞尔控制点（logic-core/src/geometry.ts）
 *   ellipsize         文字截断（logic-core/src/text.ts；量宽由调用方注入）
 *   UI_FONT_FAMILY    SVG 的 font-family（theme/src/fonts.ts）
 *
 * 改这三个包里的对应实现时，这里要一起改（与 _gen_export 的 lib 同步）。
 */
export const UI_FONT_FAMILY = "'HarmonyOS Sans SC', system-ui, sans-serif";

export const M = {
  /**
   * 画布内容距**左 / 右**边的留白。
   *
   * ⚠️⚠️ **2026-09-30 改 0 又改回来 —— 别再改 0。** 那天先按维护者一句
   *「不管多少，就是要满的」把它归零，想让各列贴住画布两边；同一天读本体
   *（`124:70499` 画布 1798 宽、图那一框 `530:15045` 坐在 `x=27` 宽 1740）
   * 才发现**设计里图本来就不铺满画布**，四周那 27 就是故意留的 —— 维护者随即
   * 定了「**边距还是要有的**」，于是改回来。
   *
   * 判据留在这一行上：**图与画布之间要有 27 的边距**（左、右、下同值，
   * 上那一条见 `paddingTop`）。「铺满」那个目标只对**画布元素**成立
   *（`.logic-canvas` 跟着容器 100%），**不对图成立**。
   */
  paddingX: 27,
  /**
   * 画布内容距**下**边的留白（= 2026-09-30 之前的 `padding`）。
   *
   * ⚠️ 它不影响任何视觉位置，只进 `bounds.h` —— 也就是「纵向滚到底时，
   * 内容底边离视口底边还留着 27」这一条。
   */
  paddingBottom: 27,
  /**
   * 画布内容距**上**边的留白 —— 和左右**不是一个值**。
   *
   * ⚠️ 本体 `530:15045`（列头行 + 首行卡片那一框）坐在 `(27, 93)`：左 27、**上 93**。
   * 2026-09-29 之前这里跟着 `padding` 一起取 27，六个列头就贴在画布顶边。
   * （93 从哪来：右上角那个「全屏」控件 `204:18047` 占 y 8→46，而末列宽 484、
   * 左沿 27 —— 列头是有可能伸到它下面去的。这是推断，不是本体写着的。）
   *
   * ⚠️ 本体 `530:15045` 坐的是 `(27, 93)`，所以左边的 27 与这里的 `paddingX` **同源**
   *（2026-09-30 那天把它改 0 又改回来，见 `paddingX`）。
   */
  paddingTop: 93,
  colWidth: 240,
  /**
   * 列间距（**一格**的横向空档 = 卡片右边 → 下一列左边）。
   *
   * ⚠️ 取自本体那张交互图：`530:13892` 那张卡的右边到右边那个虚拟框的左边是
   * **108**，里面正好排着「加号 24 + 空隙 12 + 指引线 60 + 空隙 12」
   *（本体 `530:13919` 那条横向指引线量出来就是 **60** 长）。
   *
   * ⚠️ **代价说清楚**：列合计 `N×240 + (N−1)×108`，加两侧 `paddingX` 各 27。
   * 消费方（graph-center）2026-09-30 删掉企业层后是 **5 列 = 1632**，加边距 **1686**
   *（改前 6 列 = 1980 / 2034，比设计稿整页的 1920 还宽，100% 下最右那列一定在屏幕外）。
   * 正因为列数会变、宽度也不保证同屏，打开时的缩放是**算出来的**
   *（`LogicDiagram.vue` 的 `initialZoom()`），不写死百分比。
   */
  colGap: 108,
  headerHeight: 46,
  headerRadius: 12,
  headerPadX: 24,
  headerFont: 14,
  /** 列头底 → 首卡顶 */
  headerGap: 60,
  cardWidth: 240,
  cardHeight: 40,
  /**
   * 卡片行距（**一格**的纵向空档 = 卡片下边 → 下一行上边）。
   *
   * ⚠️⚠️ **这个值是被上面那三样反推出来的，不是拍的。**
   * 本体那张图上「卡片边 → 虚拟框」是 **78**，里面正好排着
   *「加号 24 + 空隙 12 + 指引线 30 + 空隙 12」——本体 `530:13920` 那条竖向
   * 指引线量出来就是 **30** 长，加号那 24 也是死的（`IX.gap 8 + plusSize 16`）。
   * 于是 `24 + 12 + 30 + 12 = 78`（横向同一条算式，见 `colGap`）。
   *
   * 历程（改回去过、值得留一笔）：2026-09-24 取的是 **40** —— 那时为了行距别太大，
   * 砍掉的正是**两端各 12 的空隙**，于是线只有 16 且两头贴死（加号、虚拟框都贴着）。
   * 2026-09-29 维护者定「完全按本体」，于是这里涨到 78、`IX.guideClearance` 补回 12，
   * 线长也就回到了本体的 30。**要把行距压回去，就得先决定砍掉哪一样** ——
   * 三样是加在一起的，别再按 40 那样只砍空隙、结果让线去贴。
   */
  rowGap: 78,
  /**
   * 卡片圆角。
   *
   * ⚠️ **宿主盖就地编辑框（双击改名 / 改属性）时要跟它对齐** —— 见下面导出的
   * `CARD_RADIUS`。对不齐的症状是「双击之后框的圆角变了」，看着像换了个控件。
   */
  cardRadius: 12,
  cardPadX: 10,
  cardPadY: 8,
  /** 标题行高。卡高 = `cardPadY×2 + titleH +（有标签时 tagRowGap + tagH）` */
  titleH: 24,
  /** 标题行 → 标签行的间距 */
  tagRowGap: 4,
  /** 标签行里每个小标签之间的横向间距 */
  tagGap: 4,
  pillHeight: 24,
  pillPadX: 8,
  /** 胶囊与标题之间的间距 */
  pillGap: 4,
  titleFont: 14,
  pillFont: 12,
  /** 灰标签（设计稿 `Tag 标签`：h20 / radius 3 / 左右内边距 4） */
  tagHeight: 20,
  tagRadius: 3,
  tagPadX: 4,
  tagFont: 12,
  /** 更新红点 */
  updateDot: 8,

  // ── 展开态（设计稿 `600:33784`，500×96）──
  /**
   * 展开后的尺寸。
   *
   * ⚠️ **它比普通列宽（240）宽得多** —— 用它的那一列**必须给够宽**
   *（`EngineColumn.width`），否则会压到右邻那列上；同时建视图时会把它
   * **提到最上层**，双保险。⚠️ 当前没有一列给到这个宽度（2026-09-30 起各列统一
   * 240），详见 `NodeView.ts` 的文件头。
   *
   * 值取自本体 `532:15367`（484×96）。⚠️ 另一处 `600:33784` 量到的是 500 —
   * 两个节点差 16px，可能是内外边距的记账方式不同；以**维护者这次给的那张**为准。
   */
  expandedWidth: 484,
  expandedHeight: 96,
  /** 三组「能力类型 / 通用程度 / 要求程度」那一行的顶端 */
  abilityRowY: 38,
  abilityRowHeight: 22,
  /** 自定义标签行的顶端 */
  expandedTagY: 68,
  /** 类型徽标（Tag 标签）的宽高 —— 宽按文字量出来，高固定 */
  badgeHeight: 20,
};

/** 两个盒子之间怎么连线 —— 与 logic-core 的 route 逐字一致 */
export function route(a, b) {
  const aCx = a.x + a.w / 2;
  const bCx = b.x + b.w / 2;
  if (Math.abs(aCx - bCx) < 1) {
    const p0 = { x: aCx, y: a.y + a.h };
    const p3 = { x: bCx, y: b.y };
    const dir = p3.y >= p0.y ? 1 : -1;
    const k = Math.max(24, Math.abs(p3.y - p0.y) * 0.45) * dir;
    return { p0, p1: { x: p0.x, y: p0.y + k }, p2: { x: p3.x, y: p3.y - k }, p3 };
  }
  const right = bCx > aCx;
  const p0 = { x: right ? a.x + a.w : a.x, y: a.y + a.h / 2 };
  const p3 = { x: right ? b.x : b.x + b.w, y: b.y + b.h / 2 };
  const k = (p3.x - p0.x) * 0.5;
  return { p0, p1: { x: p0.x + k, y: p0.y }, p2: { x: p3.x - k, y: p3.y }, p3 };
}

/** 超宽就截断加省略号（不换行）—— 与 logic-core 的 ellipsize 逐字一致 */
export function ellipsize(measurer, text, maxWidth, size, weight = '400') {
  if (maxWidth <= 0) return '';
  if (measurer.width(text, size, weight) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && measurer.width(cut + '…', size, weight) > maxWidth) cut = cut.slice(0, -1);
  return cut + '…';
}
