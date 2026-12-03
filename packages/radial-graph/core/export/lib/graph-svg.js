import { UI_FONT_FAMILY, M, ellipsize, route } from './logic-core-shims.js';
/**
 * 导出成 **SVG** —— 用引擎的布局结果重新画一张独立的矢量图。
 *
 * ───────────────────────────────────────────────────────────────
 * 为什么不是「把画布上的 SVG 序列化」
 * ───────────────────────────────────────────────────────────────
 *
 * 画布是 PixiJS 的 **canvas**，DOM 里没有可序列化的矢量节点。所以这里按
 * **同一份布局**（`DiagramEngine` 的 `layout`）重新拼一份 SVG：
 *
 *     列头    —— 圆角矩形 + 「列名（N个节点）」
 *     连线    —— 与画布同一条 `route()` 贝塞尔 + 5/4 虚线
 *     卡片    —— 圆角矩形 + 标题 /「链路起点」胶囊 / 标签行 / 展开态三组能力
 *
 * 好处是导出的是**真矢量**（放大不糊、能在 Figma / Inkscape 里改），代价是
 * 它和画布是两套画法 —— 改卡片样式时**两边都要动**（画布在 `NodeView.ts`，
 * 本文件是导出）。这里只画「静态的图」，不带悬停 / 聚焦 / 勾选 / 工具条。
 *
 * PNG 不在这里 —— 那个直接从 Pixi 场景提取（`DiagramEngine.exportPng`），
 * 像素与画布一致。
 */


/** 数字色值 → `#rrggbb`（引擎的 token 都是数字） */
function hex(value) {
    return `#${value.toString(16).padStart(6, '0')}`;
}
function escapeXml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
/** 一行居中（与 Pixi 的 `anchor.set(0, 0.5)` 同口径） */
function text({ x, y, text, size, fill, weight, anchor }) {
    const attrs = [
        `x="${x}"`,
        `y="${y}"`,
        `font-size="${size}"`,
        `fill="${fill}"`,
        'dominant-baseline="central"',
    ];
    if (weight !== undefined)
        attrs.push(`font-weight="${weight}"`);
    if (anchor && anchor !== 'start')
        attrs.push(`text-anchor="${anchor}"`);
    return `<text ${attrs.join(' ')}>${escapeXml(text)}</text>`;
}
function rect(x, y, w, h, radius, fill, stroke) {
    const attrs = [
        `x="${x}"`,
        `y="${y}"`,
        `width="${w}"`,
        `height="${h}"`,
        `rx="${radius}"`,
        `fill="${fill}"`,
    ];
    if (stroke)
        attrs.push(`stroke="${stroke}"`, 'stroke-width="1"');
    return `<rect ${attrs.join(' ')}/>`;
}
/** 一条 64 位 id 的 SVG 路径 —— 与画布的 `route()` 同一份控制点 */
function edgePath(from, to) {
    const curve = route(from.box, to.box);
    const { p0, p1, p2, p3 } = curve;
    return `M${p0.x},${p0.y} C${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`;
}
function tagChip(x, y, width, height, label, tokens) {
    return [
        rect(x + 0.5, y + 0.5, width - 1, height - 1, M.tagRadius, hex(tokens.tagBg), hex(tokens.tagBorder)),
        text({ x: x + M.tagPadX, y: y + height / 2, text: label, size: M.tagFont, fill: hex(tokens.tagText) }),
    ].join('');
}
/** 灰标签行 —— 与 `NodeView.buildTagRow` 同一套「放不下折成 +N」 */
function tagRow(measurer, tokens, boxX, boxY, width, y, tags) {
    const avail = width - M.cardPadX * 2;
    const widths = tags.map((tag) => Math.ceil(measurer.width(tag, M.tagFont)) + M.tagPadX * 2);
    let shown = 0;
    let used = 0;
    for (let i = 0; i < widths.length; i += 1) {
        const next = used + (shown ? M.tagGap : 0) + widths[i];
        if (next > avail)
            break;
        used = next;
        shown += 1;
    }
    while (shown > 0) {
        const rest = tags.length - shown;
        const overflow = Math.ceil(measurer.width(`+${rest}`, M.tagFont)) + 4 * 2;
        if (used + M.tagGap + overflow <= avail)
            break;
        shown -= 1;
        used -= widths[shown] + (shown ? M.tagGap : 0);
    }
    const rest = tags.length - shown;
    const parts = [];
    let cursor = boxX + M.cardPadX;
    for (let i = 0; i < shown; i += 1) {
        parts.push(tagChip(cursor, boxY + y, widths[i], M.tagHeight, tags[i], tokens));
        cursor += widths[i] + M.tagGap;
    }
    if (rest > 0) {
        const label = `+${rest}`;
        const moreWidth = Math.ceil(measurer.width(label, M.tagFont)) + 4 * 2;
        /* 溢出的那枚是「按钮」：虚线边、透明底 —— 与画布同口径 */
        parts.push(`<rect x="${cursor + 0.5}" y="${boxY + y + 0.5}" width="${moreWidth - 1}" height="${M.tagHeight - 1}" rx="${M.tagRadius}" fill="none" stroke="${hex(tokens.tagBorder)}" stroke-width="1" stroke-dasharray="3 3"/>`, text({
            x: cursor + 4,
            y: boxY + y + M.tagHeight / 2,
            text: label,
            size: M.tagFont,
            fill: hex(tokens.pillText),
        }));
    }
    return parts.join('');
}
/** 展开态第二行：三组「标签: 值」 */
function abilityRow(measurer, tokens, node, boxX, boxY, width) {
    const values = [node.abilityType, node.generality, node.requirement];
    const labels = ['能力类型:', '通用程度:', '要求程度:'];
    const parts = [];
    let x = 0;
    for (let index = 0; index < labels.length; index += 1) {
        const value = values[index];
        if (!value)
            continue;
        const label = labels[index];
        parts.push(text({
            x: boxX + M.cardPadX + x,
            y: boxY + M.abilityRowY + M.abilityRowHeight / 2,
            text: label,
            size: M.tagFont,
            fill: hex(tokens.pillText),
        }));
        x += Math.ceil(measurer.width(label, M.tagFont)) + M.pillGap;
        const chipWidth = Math.ceil(measurer.width(value, M.tagFont)) + M.tagPadX * 2;
        /* 超出右内边距就不画了 —— 与画布 `buildAbilityRow` 同样的早退 */
        if (x + chipWidth > width - M.cardPadX)
            break;
        /* 值底色三组各一档（`tokens.abilityBg[index]`） */
        parts.push(rect(boxX + M.cardPadX + x, boxY + M.abilityRowY, chipWidth, M.badgeHeight, M.tagRadius, hex(tokens.abilityBg[index])));
        parts.push(text({
            x: boxX + M.cardPadX + x + M.tagPadX,
            y: boxY + M.abilityRowY + M.badgeHeight / 2,
            text: value,
            size: M.tagFont,
            fill: hex(tokens.abilityFg[index]),
        }));
        x += chipWidth + M.tagGap * 6;
    }
    return parts.join('');
}
/** 一张卡片（折叠态 / 展开态） */
function card(measurer, tokens, placed) {
    var _a, _b;
    const { node, box } = placed;
    const parts = [];
    const fill = (_a = node.fillColor) !== null && _a !== void 0 ? _a : hex(tokens.cardBg);
    const stroke = (_b = node.strokeColor) !== null && _b !== void 0 ? _b : hex(tokens.cardBorder);
    /* 卡片底 + 描边（0.5 缩进让 1px 落在整像素上，与画布同一条） */
    parts.push(`<rect x="${box.x + 0.5}" y="${box.y + 0.5}" width="${box.w - 1}" height="${box.h - 1}" rx="${M.cardRadius}" fill="${fill}" stroke="${stroke}" stroke-width="1"${node.dashedStroke ? ' stroke-dasharray="4 3"' : ''}/>`);
    let x = M.cardPadX;
    // 来源徽标 —— 折叠态 / 展开态都画（与画布 `NodeView.buildBadge` 同一套几何与颜色）
    if (node.badge) {
        const badgeWidth = Math.ceil(measurer.width(node.badge, M.tagFont)) + M.tagPadX * 2;
        parts.push(rect(box.x + x + 0.5, box.y + M.cardPadY + 1.5, badgeWidth - 1, M.badgeHeight - 1, M.tagRadius, hex(tokens.sourceTagBg), hex(tokens.sourceTagBorder)), text({
            x: box.x + x + M.tagPadX,
            y: box.y + M.cardPadY + 1 + M.badgeHeight / 2,
            text: node.badge,
            size: M.tagFont,
            fill: hex(tokens.sourceTagText),
        }));
        x += badgeWidth + M.pillGap;
    }
    if (!node.expanded && node.chainStart) {
        const pillWidth = Math.ceil(measurer.width('链路起点', M.pillFont)) + M.pillPadX * 2;
        parts.push(rect(box.x + x, box.y + M.cardPadY, pillWidth, M.pillHeight, M.pillHeight / 2, hex(tokens.pillBg)), text({
            x: box.x + x + M.pillPadX,
            y: box.y + M.cardPadY + M.pillHeight / 2,
            text: '链路起点',
            size: M.pillFont,
            fill: hex(tokens.pillText),
        }));
        x += pillWidth + M.pillGap;
    }
    const dotSpace = node.updated ? M.updateDot + M.pillGap : 0;
    const title = ellipsize(measurer, node.label, box.w - x - M.cardPadX - dotSpace, M.titleFont, '500');
    parts.push(text({
        x: box.x + x,
        y: box.y + M.cardPadY + M.titleH / 2,
        text: title,
        size: M.titleFont,
        fill: hex(tokens.title),
        weight: 500,
    }));
    if (node.updated) {
        /* 右上角 8px 红点 */
        parts.push(`<circle cx="${box.x + box.w - M.cardPadX - M.updateDot / 2}" cy="${box.y + M.cardPadY + M.titleH / 2}" r="${M.updateDot / 2}" fill="${hex(tokens.danger)}"/>`);
    }
    const hasTags = Boolean(node.tags && node.tags.length > 0);
    if (node.expanded) {
        const hasAbility = Boolean(node.abilityType || node.generality || node.requirement);
        if (hasAbility)
            parts.push(abilityRow(measurer, tokens, node, box.x, box.y, box.w));
        if (hasTags) {
            const tagY = hasAbility
                ? M.expandedTagY
                : M.cardPadY + M.titleH + M.cardPadY;
            parts.push(tagRow(measurer, tokens, box.x, box.y, box.w, tagY, node.tags));
        }
    }
    else if (hasTags) {
        parts.push(tagRow(measurer, tokens, box.x, box.y, box.w, M.cardPadY + M.titleH + M.tagRowGap, node.tags));
    }
    return parts.join('');
}
/**
 * 整图 → SVG 字符串。
 *
 * 顺序与画布一致：底 → 连线 → 列头 → 卡片（卡片在最上层）。
 */
export function buildExportSvg({ layout, edges, tokens, measurer, viewBox, width, height, emphasisIds, hideNonEmphasis, }) {
    const box = viewBox !== null && viewBox !== void 0 ? viewBox : { x: 0, y: 0, w: layout.bounds.w, h: layout.bounds.h };
    const w = width !== null && width !== void 0 ? width : box.w;
    const h = height !== null && height !== void 0 ? height : box.h;
    /* 关联集合为空 = 没有聚焦，全部常态（与画布 `focusIds.size > 0` 同一条） */
    const emphasis = emphasisIds && emphasisIds.size > 0 ? emphasisIds : null;
    const parts = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" font-family="${escapeXml(UI_FONT_FAMILY)}">`,
        /* 底色铺满**取景框** —— 整图模式下 box 就是 bounds，与改前一致 */
        `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#ffffff"/>`,
    ];
    /* 连线 —— 与画布同一条几何；虚线 5/4、0.5 透明度 */
    for (const edge of edges) {
        const from = layout.byId.get(edge.source);
        const to = layout.byId.get(edge.target);
        if (!from || !to)
            continue;
        /* 聚焦时只画两端都在关联集合里的边 —— 与 `EdgeLayer` 同一口径 */
        if (emphasis && !(emphasis.has(edge.source) && emphasis.has(edge.target)))
            continue;
        parts.push(`<path d="${edgePath(from, to)}" fill="none" stroke="${hex(tokens.edge)}" stroke-width="1" stroke-dasharray="5 4" stroke-linecap="round" opacity="0.5"/>`);
    }
    /* 列头。⚠️ 空列与画布一致压到 0.5 —— 有节点没节点一眼能分开 */
    for (const column of layout.columns) {
        const { header } = column;
        const opacity = column.empty ? 0.5 : 1;
        parts.push(`<g opacity="${opacity}">`);
        parts.push(rect(header.x + 0.5, header.y + 0.5, header.w - 1, header.h - 1, M.headerRadius, column.column.bg, column.column.color));
        parts.push(text({
            x: header.x + M.headerPadX,
            y: header.y + header.h / 2,
            text: `${column.column.label}（${column.nodes.length}个节点）`,
            size: M.headerFont,
            fill: hex(tokens.headerText),
            weight: 500,
        }));
        parts.push('</g>');
    }
    /* 卡片 */
    for (const placed of layout.byId.values()) {
        /* 专注模式：不在关联集合里的卡片**整个不画**（画布上是 `hidden` 不是压灰） */
        if (emphasis && hideNonEmphasis && !emphasis.has(placed.node.id))
            continue;
        const body = card(measurer, tokens, placed);
        /* 高亮模式：关联之外的压到 0.35（与画布 `IX.mutedAlpha` 同一档） */
        if (emphasis && !emphasis.has(placed.node.id)) {
            parts.push(`<g opacity="0.35">${body}</g>`);
        }
        else {
            parts.push(body);
        }
    }
    parts.push('</svg>');
    return parts.join('');
}
