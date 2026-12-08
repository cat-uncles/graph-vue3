/**
 * 整图导出：**场景对象 → 一个 SVG 文档**（纯函数，不碰 DOM、不 import 引擎）。
 *
 * 由 `engine/svg.js` 从引擎状态收集场景，再由这里序列化成字符串：
 * 这样渲染器可以单独在 node 里断言「没有 NaN / 没有外链图片 / 元素数量对得上」。
 *
 * 图层顺序（底 → 顶，与 canvas 的 frame() 一致）：
 *   rails → core → wires → cards → emptyCols → heads
 *
 * 坐标全部是**世界坐标**（与画布同一套），通过根 `<g translate(dx,dy)>` 平移到
 * 输出原点；不经过视口 / pan / zoom —— 所以长图不会分页、不会拼缝。
 */
import { nodeShapePathD } from '../theme/nodeSkins';

export { nodeShapePathD };

/** XML 文本转义（属性值 / 文本节点都走它）。 */
export function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** 数字格式化：非有限值返回 null（调用方跳过该元素，绝不输出 NaN/Infinity）。 */
export function fmt(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/** 颜色：字符串原样（引擎的 col() 已经定好 rgb/rgba）；数字按 0xRRGGBB 转 #rrggbb。 */
export function cssColor(value, alpha) {
  if (typeof value === 'string' && value) {
    if (alpha == null || alpha >= 1 || /^rgba|^hsla/i.test(value)) return value;
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const hex = '#' + (value >>> 0).toString(16).padStart(6, '0');
    if (alpha == null || alpha >= 1) return hex;
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return 'none';
}

/**
 * SVG `<text>` 的字母基线 y。不用 dominant-baseline（SVG 当图片渲染时各浏览器不一致），
 * 直接用 canvas 的近似偏移：
 *   middle  与 canvas textBaseline='middle' 对齐（标题行）
 *   top     与 canvas textBaseline='top' 对齐（副行 / 描述行）
 */
export function textBaselineY(mode, y, size) {
  if (mode === 'base') return y;
  if (mode === 'middle') return y + size * 0.35;
  return y + size * 0.82;
}

/** 折线 path（轨道 / 连线兜底）。 */
function polylineD(points) {
  if (!Array.isArray(points) || points.length < 2) return '';
  const parts = [];
  for (let i = 0; i < points.length; i += 1) {
    const x = fmt(points[i] && points[i][0]);
    const y = fmt(points[i] && points[i][1]);
    if (x == null || y == null) return '';
    parts.push((i === 0 ? 'M' : 'L') + x + ',' + y);
  }
  return parts.join('');
}

function attrs(map) {
  const out = [];
  for (const key of Object.keys(map)) {
    const value = map[key];
    if (value == null || value === '') continue;
    out.push(key + '="' + escapeXml(value) + '"');
  }
  return out.join(' ');
}

function textEl(spec) {
  const lines = Array.isArray(spec.lines) ? spec.lines : [spec.text];
  const size = fmt(spec.size);
  const x = fmt(spec.x);
  if (size == null || x == null) return '';
  const base = spec.baseline || 'middle';
  const anchor = spec.anchor || 'start';
  const weight = spec.weight === 'bold' ? 'bold' : 'normal';
  const fill = cssColor(spec.color);
  // 可选描边（浅底白字标签用）：paint-order=stroke 让描边落在填充下方
  const stroke = spec.stroke ? cssColor(spec.stroke) : null;
  const strokeAttrs = stroke
    ? { stroke, 'stroke-width': fmt(spec.strokeWidth || 1), 'stroke-linejoin': 'round', 'paint-order': 'stroke' }
    : {};
  const spacingAttrs = spec.letterSpacing
    ? { 'letter-spacing': fmt(spec.letterSpacing) }
    : {};
  const lineH = Number(spec.lineH) || 0;
  const first = Number(spec.firstY);
  if (!Number.isFinite(first)) return '';
  const rows = [];
  lines.forEach((line, i) => {
    if (line == null || line === '') return;
    const y = fmt(textBaselineY(base, first + i * lineH, Number(size)));
    if (y == null) return;
    rows.push(
      `<text ${attrs({ x, y, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': anchor, ...strokeAttrs, ...spacingAttrs })}>${escapeXml(line)}</text>`
    );
  });
  return rows.join('');
}

function rectSpec(spec, extra) {
  const x = fmt(spec.x);
  const y = fmt(spec.y);
  const w = fmt(spec.w);
  const h = fmt(spec.h);
  if (x == null || y == null || w == null || h == null) return '';
  const r = fmt(spec.r || 0);
  return `<rect ${attrs(Object.assign({ x, y, width: w, height: h, rx: r, ry: r }, extra || {}))}/>`;
}

/**
 * 图片去重：同一个 data URL 只在 `<defs>` 里内嵌一次，其余位置用 `<use>` 引用。
 *
 * 批量图标的 base64 大量重复（例如导出 87 个卡片图标其实只有 7 张不同的图），
 * 不去重时 95% 的文件体积都是重复字节，浏览器也要把同一张图解码几十遍 ——
 * 文件大、打开和滚动都慢。
 *
 * @param {{map: Map<string,string>, list: string[]}} defs 本次渲染的图片注册表
 * @param {{href:string,x:*,y:*,w:*,h:*,par?:string}} spec 一次引用（href + 尺寸 + 填充规则决定复用）
 * @param {object} [extra] 附加到 `<use>` 上的属性（如 clip-path）
 */
function imageUse(defs, spec, extra) {
  if (!defs || !spec || !spec.href) return '';
  const x = fmt(spec.x);
  const y = fmt(spec.y);
  const w = fmt(spec.w);
  const h = fmt(spec.h);
  if (x == null || y == null || w == null || h == null) return '';
  const par = spec.par || 'xMidYMid meet';
  const key = spec.href + '|' + w + '|' + h + '|' + par;
  let id = defs.map.get(key);
  if (!id) {
    id = 'rgimg' + defs.map.size;
    defs.map.set(key, id);
    defs.list.push(`<image ${attrs({ id, href: spec.href, width: w, height: h, preserveAspectRatio: par })}/>`);
  }
  return `<use ${attrs(Object.assign({ href: '#' + id, x, y }, extra || {}))}/>`;
}

function renderCard(card, index, defs) {
  const s = fmt(card.scale);
  const tx = fmt(card.x);
  const ty = fmt(card.y);
  const W = Number(card.W);
  const H = Number(card.H);
  if (s == null || tx == null || ty == null || !(W > 0) || !(H > 0)) return '';
  const opacity = card.opacity != null && card.opacity < 1 ? card.opacity : null;
  const parts = [];
  const shapeD = nodeShapePathD(card.shape, 1, 1, W - 2, H - 2, card.radius);
  if (!shapeD) return '';
  const clipId = 'cardclip' + index;
  const hasImage = card.bgImage && card.bgImage.href;
  const decor = card.decor || {};
  const under = decor.under || [];
  const over = decor.over || [];
  const hasClipDecor = over.some(e => e.clip);
  const hasThumb = !!(card.thumb && card.thumb.href);
  // tab 向上、organic 向右轻微越出卡片，插画不裁剪
  // tab 向上越出、train 叠在卡片顶上：插画都不裁剪
  const thumbClip = hasThumb && card.shape !== 'tab' && card.shape !== 'organic' && card.shape !== 'train';
  // 背景图 / 裁剪内装饰 / 插画：都需要 body clipPath
  if (hasImage || hasClipDecor || thumbClip) {
    parts.push(`<clipPath id="${clipId}"><path d="${shapeD}"/></clipPath>`);
  }
  const decorPath = (e) => {
    if (!e || !e.d) return;
    const a = { d: e.d, fill: e.fill || 'none', 'fill-opacity': fmt(e.alpha == null ? 1 : e.alpha) };
    if (e.stroke) {
      a.stroke = e.stroke;
      a['stroke-width'] = fmt(e.width || 1);
      if (e.dash && e.dash.length) a['stroke-dasharray'] = e.dash.join(' ');
    }
    if (e.clip) a['clip-path'] = `url(#${clipId})`;
    parts.push(`<path ${attrs(a)}/>`);
  };
  // 1) 主体之前：层叠背板
  under.forEach(decorPath);
  let bodyFill = cssColor(card.fill);
  if (card.fillTop != null && card.fillBottom != null && defs && defs.list) {
    const gid = 'cardgrad' + index;
    defs.list.push(
      `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${cssColor(card.fillTop)}"/>` +
      `<stop offset="1" stop-color="${cssColor(card.fillBottom)}"/>` +
      '</linearGradient>'
    );
    bodyFill = `url(#${gid})`;
  }
  parts.push(
    `<path ${attrs({
      d: shapeD,
      fill: bodyFill,
      'fill-opacity': fmt(card.fillAlpha == null ? 1 : card.fillAlpha),
      stroke: 'none'
    })}/>`
  );
  if (hasImage) {
    const img = card.bgImage;
    parts.push(imageUse(defs, {
      href: img.href,
      x: img.x,
      y: img.y,
      w: img.w,
      h: img.h,
      par: 'none'
    }, { 'clip-path': `url(#${clipId})` }));
  }
  // 2) 主体之后：票根底 / 凸起底 / 虚线 / 折角（clip 条目套 body clipPath）
  over.forEach(decorPath);
  if (card.borderWidth > 0) {
    parts.push(
      `<path ${attrs({
        d: shapeD,
        fill: 'none',
        stroke: cssColor(card.border),
        'stroke-width': fmt(card.borderWidth)
      })}/>`
    );
  }
  if (card.thumb && card.thumb.href) {
    const th = card.thumb;
    parts.push(imageUse(defs, {
      href: th.href,
      x: th.x,
      y: th.y,
      w: th.w,
      h: th.h,
      par: card.thumbPar || 'xMidYMid meet'
    }, thumbClip ? { 'clip-path': `url(#${clipId})` } : {}));
  }
  (card.grip || []).forEach(dot => {
    const cx = fmt(dot.cx);
    const cy = fmt(dot.cy);
    const r = fmt(dot.r);
    if (cx == null || cy == null || r == null) return;
    parts.push(`<circle ${attrs({ cx, cy, r, fill: cssColor(dot.fill) })}/>`);
  });
  if (card.dot) {
    const cx = fmt(card.dot.cx);
    const cy = fmt(card.dot.cy);
    const r = fmt(card.dot.r);
    if (cx != null && cy != null && r != null) {
      parts.push(`<circle ${attrs({ cx, cy, r, fill: cssColor(card.dot.fill) })}/>`);
    }
  }
  (card.texts || []).forEach(t => parts.push(textEl(t)));
  if (card.poster) {
    const P = card.poster;
    if (P.eyebrow) {
      parts.push(textEl({
        x: P.eyebrow.x,
        firstY: P.eyebrow.y,
        size: P.eyebrow.size,
        weight: 'bold',
        color: P.eyebrow.color,
        letterSpacing: P.eyebrow.letterSpacing || 0,
        anchor: 'start',
        baseline: 'middle',
        lines: [P.eyebrow.text]
      }));
    }
    if (P.title) {
      parts.push(textEl({
        x: P.title.x,
        firstY: P.title.firstY,
        size: P.title.size,
        weight: 'bold',
        color: P.title.color,
        anchor: 'start',
        baseline: 'middle',
        lineH: P.title.lineH,
        lines: P.title.lines
      }));
    }
    if (P.desc) {
      parts.push(textEl({
        x: P.desc.x,
        firstY: P.desc.firstY,
        size: P.desc.size,
        weight: 'normal',
        color: P.desc.color,
        anchor: 'start',
        baseline: 'top',
        lineH: P.desc.lineH,
        lines: P.desc.lines
      }));
    }
    if (P.btn) {
      parts.push(rectSpec(P.btn, { fill: P.btn.fill, 'fill-opacity': 1 }));
      parts.push(textEl({
        x: P.btn.x + P.btn.w / 2,
        firstY: P.btn.y + P.btn.h / 2,
        size: P.btn.size,
        weight: 'bold',
        color: P.btn.color,
        anchor: 'middle',
        baseline: 'middle',
        lines: [P.btn.text]
      }));
    }
    if (P.foot) {
      parts.push(textEl({
        x: P.foot.x,
        firstY: P.foot.y,
        size: P.foot.size,
        weight: 'normal',
        color: P.foot.color,
        anchor: 'start',
        baseline: 'middle',
        lines: [P.foot.text]
      }));
    }
  }
  if (card.tag) {
    const tag = card.tag;
    if (tag.plain) {
      // tab 凸起：纯文字，左对齐画在凸起里（凸起本身就是标签底）
      parts.push(
        textEl({
          x: tag.x,
          firstY: tag.y + tag.h / 2,
          size: tag.size,
          weight: 'bold',
          color: tag.color,
          anchor: 'start',
          baseline: 'middle',
          lines: [tag.text]
        })
      );
    } else {
      parts.push(
        rectSpec(tag, {
          fill: cssColor(tag.fill),
          'fill-opacity': fmt(tag.fillAlpha == null ? 0.92 : tag.fillAlpha)
        })
      );
      parts.push(
        textEl({
          x: tag.x + tag.w / 2,
          firstY: tag.y + tag.h / 2,
          size: tag.size,
          weight: 'normal',
          color: tag.color,
          stroke: tag.line,
          strokeWidth: tag.lineWidth,
          anchor: 'middle',
          baseline: 'middle',
          lines: [tag.text]
        })
      );
    }
  }
  return `<g ${attrs({ transform: `translate(${tx},${ty}) scale(${s})`, opacity })}>${parts.join('')}</g>`;
}

function renderHead(head) {
  const x = fmt(head.x);
  const y = fmt(head.y);
  const w = fmt(head.w);
  const h = fmt(head.h);
  if (x == null || y == null || w == null || h == null) return '';
  const parts = [];
  const shapeD = nodeShapePathD(head.shape, Number(x), Number(y), Number(w), Number(h), head.radius);
  if (shapeD) {
    parts.push(
      `<path ${attrs({
        d: shapeD,
        fill: cssColor(head.fill),
        'fill-opacity': fmt(head.fillAlpha == null ? 1 : head.fillAlpha),
        stroke: cssColor(head.border),
        'stroke-width': 1
      })}/>`
    );
  }
  if (head.dot) {
    parts.push(
      `<circle ${attrs({ cx: fmt(head.dot.cx), cy: fmt(head.dot.cy), r: fmt(head.dot.r), fill: cssColor(head.dot.fill) })}/>`
    );
  }
  if (head.name) {
    parts.push(
      textEl({
        x: head.name.x,
        firstY: head.name.baseY,
        size: head.name.size,
        weight: 'bold',
        color: head.name.color,
        /* baseY 是墨迹中线反解出的字母基线，直接用它（不能再加 middle 的 0.35em 偏移） */
        baseline: 'base',
        lines: [head.name.text]
      })
    );
  }
  if (head.count) {
    parts.push(
      rectSpec(head.count, {
        fill: cssColor(head.count.fill),
        'fill-opacity': fmt(head.count.fillAlpha == null ? 0.92 : head.count.fillAlpha)
      })
    );
    parts.push(
      textEl({
        x: head.count.x + head.count.w / 2,
        firstY: head.count.y + head.count.h / 2,
        size: head.count.textSize,
        weight: 'bold',
        color: head.count.textColor,
        anchor: 'middle',
        baseline: 'middle',
        lines: [head.count.text]
      })
    );
  }
  return `<g>${parts.join('')}</g>`;
}

/**
 * 场景 → SVG 字符串。
 *
 * @param {object} scene 见 engine/svg.js 的 buildFullGraphSvg
 * @returns {string}
 */
export function renderSvgScene(scene) {
  const s = scene || {};
  const width = Math.max(1, Math.ceil(Number(s.width) || 1));
  const height = Math.max(1, Math.ceil(Number(s.height) || 1));
  const dx = fmt(s.dx || 0) || '0';
  const dy = fmt(s.dy || 0) || '0';
  const font = s.fontFamily || 'Microsoft YaHei, PingFang SC, Microsoft JhengHei, sans-serif';
  const layers = [];
  /* 内嵌图片注册表（同一张图只嵌一次，其余用 <use> 引用） */
  const defs = { map: new Map(), list: [] };

  /* 1) 轨道：道砟 / 枕木 / 钢轨（按模式生成） */
  const railParts = [];
  (s.rails || []).forEach(rail => {
    (rail.bands || []).forEach(band => {
      const d = polylineD(band.points);
      if (!d) return;
      railParts.push(
        `<path ${attrs({
          d,
          fill: 'none',
          stroke: cssColor(band.stroke),
          'stroke-opacity': fmt(band.alpha == null ? 1 : band.alpha),
          'stroke-width': fmt(band.width),
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        })}/>`
      );
    });
    (rail.sleepers || []).forEach(line => {
      const x1 = fmt(line.x1);
      const y1 = fmt(line.y1);
      const x2 = fmt(line.x2);
      const y2 = fmt(line.y2);
      const wd = fmt(line.width);
      if (x1 == null || y1 == null || x2 == null || y2 == null || wd == null) return;
      railParts.push(
        `<line ${attrs({
          x1, y1, x2, y2,
          stroke: cssColor(line.stroke),
          'stroke-opacity': fmt(line.alpha == null ? 1 : line.alpha),
          'stroke-width': wd,
          'stroke-linecap': 'butt'
        })}/>`
      );
    });
  });
  if (railParts.length) layers.push(`<g class="rails">${railParts.join('')}</g>`);

  /* 2) 圆心：轨道环 + 校徽 + 标题胶囊 */
  if (s.core) {
    const core = s.core;
    const parts = [];
    (core.rings || []).forEach(ring => {
      const r = fmt(ring.r);
      if (r == null) return;
      parts.push(
        `<circle ${attrs({
          cx: fmt(core.cx),
          cy: fmt(core.cy),
          r,
          fill: 'none',
          stroke: cssColor(ring.stroke),
          'stroke-opacity': fmt(ring.alpha == null ? 1 : ring.alpha),
          'stroke-width': fmt(ring.width)
        })}/>`
      );
    });
    if (core.hole && core.hole.r > 0) {
      const r = fmt(core.hole.r);
      if (r != null) {
        parts.push(`<circle ${attrs({ cx: fmt(core.cx), cy: fmt(core.cy), r, fill: cssColor(core.hole.fill) })}/>`);
      }
    }
    if (core.emblem && core.emblem.href) {
      parts.push(imageUse(defs, {
        href: core.emblem.href,
        x: core.emblem.x,
        y: core.emblem.y,
        w: core.emblem.w,
        h: core.emblem.h,
        par: 'xMidYMid meet'
      }));
    }
    if (core.title) {
      const t = core.title;
      parts.push(rectSpec(t, { fill: cssColor(t.fill), stroke: cssColor(t.stroke), 'stroke-width': fmt(t.strokeWidth) }));
      parts.push(
        textEl({
          x: t.x + t.w / 2,
          firstY: t.y + t.h / 2,
          size: t.fontSize,
          weight: 'bold',
          color: t.textColor,
          anchor: 'middle',
          baseline: 'middle',
          lines: [t.text]
        })
      );
    }
    if (parts.length) layers.push(`<g class="core">${parts.join('')}</g>`);
  }

  /* 3) 连线 */
  const wireParts = [];
  (s.wires || []).forEach(wire => {
    const d = wire.d || polylineD(wire.points);
    if (!d) return;
    wireParts.push(
      `<path ${attrs({
        d,
        fill: 'none',
        stroke: cssColor(wire.stroke),
        'stroke-width': fmt(wire.width),
        'stroke-opacity': fmt(wire.alpha == null ? 1 : wire.alpha),
        'stroke-linecap': 'round'
      })}/>`
    );
    if (wire.arrow) {
      const pd = polylineD(wire.arrow.points);
      if (pd) {
        wireParts.push(
          `<path ${attrs({
            d: pd,
            fill: 'none',
            stroke: cssColor(wire.stroke),
            'stroke-width': fmt(wire.arrow.width),
            'stroke-opacity': fmt(wire.alpha == null ? 1 : wire.alpha),
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round'
          })}/>`
        );
      }
    }
  });
  if (wireParts.length) layers.push(`<g class="wires">${wireParts.join('')}</g>`);

  /* 4) 卡片 */
  const cardParts = [];
  (s.cards || []).forEach((card, index) => {
    const svg = renderCard(card, index, defs);
    if (svg) cardParts.push(svg);
  });
  if (cardParts.length) layers.push(`<g class="cards">${cardParts.join('')}</g>`);

  /* 5) 空列占位（虚线框 + 「暂无」文字） */
  const emptyParts = [];
  (s.emptyCols || []).forEach(item => {
    emptyParts.push(
      rectSpec(item, {
        fill: 'none',
        stroke: cssColor(item.stroke, 0.65),
        'stroke-width': fmt(item.strokeWidth || 1.2),
        'stroke-dasharray': `${fmt(7)} ${fmt(5)}`
      })
    );
    emptyParts.push(
      textEl({
        x: item.x + item.w / 2,
        firstY: item.y + item.h * 0.38,
        size: item.textSize,
        weight: 'normal',
        color: item.textColor,
        anchor: 'middle',
        baseline: 'middle',
        lines: [item.text]
      })
    );
  });
  if (emptyParts.length) layers.push(`<g class="empty-cols">${emptyParts.join('')}</g>`);

  /* 6) 列头 */
  const headParts = [];
  (s.heads || []).forEach(head => {
    const svg = renderHead(head);
    if (svg) headParts.push(svg);
  });
  if (headParts.length) layers.push(`<g class="heads">${headParts.join('')}</g>`);

  const defsXml = defs.list.length ? `<defs>${defs.list.join('')}</defs>` : '';
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>` +
    defsXml +
    `<g transform="translate(${dx},${dy})" font-family="${escapeXml(font)}">${layers.join('')}</g>` +
    `</svg>`
  );
}
