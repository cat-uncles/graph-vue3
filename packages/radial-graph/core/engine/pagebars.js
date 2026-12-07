/**
 * 页头 / 页尾总览条 —— 直接画在画布里的图谱内容（不是 DOM 浮层）。
 *
 * - 与节点 / 列头共用同一套世界坐标与画布变换：随平移 / 缩放移动，被画布边界裁剪；
 * - 纵向：页头贴在列头胶囊上方，页尾贴在列内容下沿之后（全量展开 = 全部节点末尾）；
 * - 横向：跟随可见列带（铺满 / 跟随列宽 / 自定义 + 对齐 / 偏移）；
 * - 内容区（geometry.readBR 的 BR）已按条带高度上下内缩，所以条带不会压住列头 / 内容。
 *
 * 条目数据由 Vue 通过 setPageBarItems 传入（[{ label, value, unit, icon }] 或字符串）。
 */
import { S, COLS } from './state';
import { layerGeom, pageBarHeightK, toWorldY, viewS, pageBarOffsets, pageBarControlInset, columnBandBottom } from './geometry';
import { txt, isLight } from './theme';

/** 统一成 { label, value, unit, icon }，过滤空条目 */
function normItems(items) {
  return (items || [])
    .map((item) => {
      if (item == null) return null;
      if (typeof item === 'object') {
        return {
          label: item.label == null ? '' : String(item.label),
          value: item.value == null ? '' : String(item.value),
          unit: item.unit == null ? '' : String(item.unit),
          icon: item.icon == null ? '' : String(item.icon)
        };
      }
      return { label: '', value: String(item), unit: '', icon: '' };
    })
    .filter((it) => it && (it.label !== '' || it.value !== '' || it.icon !== ''));
}

/** 可见列的横向范围与列头中心（世界坐标）：没有列头时退回弧线几何 */
function bandInfo() {
  let left = Infinity;
  let right = -Infinity;
  const centers = [];
  for (let ci = 0; ci < COLS.length; ci += 1) {
    if (S.hiddenCols.has(ci)) continue;
    const head = S.headRects[ci];
    const g = layerGeom(ci);
    const lx = head && head.w ? head.x : g.cx;
    const rx = head && head.w ? head.x + head.w : g.cx + g.Rx * 2;
    if (lx < left) left = lx;
    if (rx > right) right = rx;
    centers.push((lx + rx) / 2);
  }
  if (!Number.isFinite(left) || !Number.isFinite(right) || right <= left) return null;
  return { left, width: right - left, centers };
}

/**
 * 列内容纵向下沿（世界坐标）：页尾总览条排在「全部节点之后」。
 * 全量展开 = 内容总末端；固定高度 = **当前视图**的列内容带下沿（columnBandBottom，
 * 与 frameNodes 的裁剪/渐隐同一口径；自定义列高再与输入高度取小）。
 */
function contentBottomWorld() {
  if (S.CTRL && S.CTRL.layoutMode === 'list') {
    return (S.CONTENT_Y0 || 0) + (S.CONTENT_H || 0);
  }
  let bottom = columnBandBottom();
  if (S.CTRL && S.CTRL.colHeightMode === 'custom' && +S.CTRL.colHeight > 0) {
    const fitScale = (S.searchFit || 1) * viewS() || 1;
    for (let ci = 0; ci < COLS.length; ci += 1) {
      if (S.hiddenCols.has(ci)) continue;
      const c = COLS[ci];
      if (!c) continue;
      bottom = Math.min(bottom,
        (S.BR.top || 0) + (c.contentTopPad || 0) + (+S.CTRL.colHeight) / fitScale);
    }
  }
  return bottom;
}

/** 条带横向范围（世界坐标）：宽度模式 + 对齐 + 偏移 */
function barRange(band, K) {
  const C = S.CTRL || {};
  // 宽度只有「跟随列宽（默认）」/「自定义」两种；没有可见列时退回铺满画布（无列带可对齐）
  const mode = C.pageBarWidthMode === 'custom' ? 'custom' : 'cols';
  const offset = Math.max(-400, Math.min(400, Math.round(+C.pageBarOffset || 0))) * K;
  const fullLeft = 16 * K;
  const fullRight = (S.BR.left || 0) + (S.BR.width || 0) - 16 * K;
  if (!band) {
    return { x0: fullLeft, x1: fullRight };
  }
  if (mode === 'cols') {
    return { x0: band.left + offset, x1: band.left + band.width + offset };
  }
  const w = Math.max(200, Math.min(4000, Math.round(+C.pageBarWidth || 1200))) * K;
  const align = C.pageBarAlign === 'left' || C.pageBarAlign === 'right' ? C.pageBarAlign : 'center';
  let left = band.left;
  if (align === 'center') left += (band.width - w) / 2;
  else if (align === 'right') left += band.width - w;
  return { x0: left + offset, x1: left + offset + w };
}

const GAP = 5;

/** 画一条总览条（世界坐标；调用时画布已是世界变换） */
function drawBar(ctx, items, band, y, H, K) {
  const light = isLight();
  const range = barRange(band, K);
  const x0 = Math.min(range.x0, range.x1);
  const x1 = Math.max(range.x0, range.x1);
  const w = x1 - x0;
  if (!(w > 10) || !(H > 6)) return;

  // 胶囊底
  const r = H / 2;
  ctx.beginPath();
  const rr = Math.max(0, Math.min(r, w / 2, H / 2));
  ctx.moveTo(x0 + rr, y);
  ctx.arcTo(x0 + w, y, x0 + w, y + H, rr);
  ctx.arcTo(x0 + w, y + H, x0, y + H, rr);
  ctx.arcTo(x0, y + H, x0, y, rr);
  ctx.arcTo(x0, y, x0 + w, y, rr);
  ctx.closePath();
  ctx.fillStyle = light ? 'rgba(255,255,255,0.46)' : 'rgba(18,30,52,0.5)';
  ctx.fill();
  ctx.lineWidth = Math.max(1, K);
  ctx.strokeStyle = light ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.14)';
  ctx.stroke();

  // 条目：数量与可见列一致时逐列对齐列头中心，否则在条内均分
  const pad = 14 * K;
  const innerL = x0 + pad;
  const innerR = x1 - pad;
  const n = items.length;
  const xs = band && band.centers.length === n
    ? band.centers
    : Array.from({ length: n }, (_, i) => innerL + (innerR - innerL) * ((i + 0.5) / Math.max(1, n)));

  const labelSize = 12 * K;
  const valueSize = 16 * K;
  const unitSize = 11 * K;
  const iconSize = 13 * K;
  const cy = y + H / 2;
  const labelColor = light ? 0x5d6f92 : 0xb9c8e2;
  const valueColor = light ? 0x4b81ff : 0x7aa3ff;
  const unitColor = light ? 0x8496b8 : 0x8fa3c4;
  const iconColor = light ? 0x4b81ff : 0x7aa3ff;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  items.forEach((item, i) => {
    const cx = Math.max(innerL, Math.min(innerR, xs[i]));
    const segs = [];
    if (item.icon) segs.push({ text: item.icon, size: iconSize, color: iconColor, weight: '600' });
    if (item.label) segs.push({ text: item.label, size: labelSize, color: labelColor, weight: '600' });
    if (item.value !== '') segs.push({ text: item.value, size: valueSize, color: valueColor, weight: '800' });
    if (item.unit) segs.push({ text: item.unit, size: unitSize, color: unitColor, weight: 'normal' });
    if (!segs.length) return;
    let total = 0;
    segs.forEach((seg) => {
      ctx.font = `${seg.weight} ${seg.size}px "Microsoft YaHei","PingFang SC",sans-serif`;
      total += ctx.measureText(seg.text).width;
    });
    total += GAP * K * (segs.length - 1);
    let x = cx - total / 2;
    const maxRight = x1 - 4 * K;
    segs.forEach((seg, si) => {
      const clampedX = Math.min(x, maxRight);
      txt(ctx, seg.text, clampedX, cy, seg.size, seg.color, seg.weight, null, 0, 0.5);
      ctx.font = `${seg.weight} ${seg.size}px "Microsoft YaHei","PingFang SC",sans-serif`;
      x += ctx.measureText(seg.text).width + (si < segs.length - 1 ? GAP * K : 0);
    });
  });
}

/** 每帧在 drawLabels 之后调用：把页头 / 页尾总览条画进画布 */
export function drawPageBars() {
  const C = S.CTRL || {};
  const P = S.PAGEBARS || {};
  const header = C.pageHeaderVisible === true ? normItems(P.header) : [];
  const footer = C.pageFooterVisible === true ? normItems(P.footer) : [];
  if (!header.length && !footer.length) return;
  const ctx = S.ctx;
  if (!ctx) return;
  const K = S.K || 1;
  const H = pageBarHeightK();
  const gap = 6 * K;
  const band = bandInfo();
  const headTop = (S.BR.top || 0) + 6 * K;
  if (header.length) drawBar(ctx, header, band, headTop - gap - H, H, K);
  if (footer.length) {
    if (S.CTRL && S.CTRL.layoutMode === 'list') {
      // 全量展开：页尾排在全部节点之后（随内容平移）
      drawBar(ctx, footer, band, contentBottomWorld() + gap, H, K);
    } else if (S.CTRL && S.CTRL.colHeightMode === 'custom' && +S.CTRL.colHeight > 0) {
      // 自定义列高：内容带较短，页尾紧随内容带下方
      drawBar(ctx, footer, band, contentBottomWorld() + gap, H, K);
    } else {
      // 自适应：贴可视窗口底边，但要抬到「底部搜索 / 缩放 / 工具条」上方，
      // 否则条带会被这些浮动控件整个盖住；再按设置里的「页尾上移量」继续上移
      const viewBottom = toWorldY((S.BR.fullHeight || S.BR.height || 0) - pageBarControlInset());
      drawBar(ctx, footer, band, viewBottom - gap - pageBarOffsets().foot - H, H, K);
    }
  }
}
