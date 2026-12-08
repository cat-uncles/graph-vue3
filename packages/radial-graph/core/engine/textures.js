/**
 * 卡片 / 动车纹理烘焙（关键性能优化）。
 *
 * 节点卡片不是每帧重绘文字，而是启动时预烘焙到离屏 canvas，
 * 逐帧只做一次 drawImage。普通卡片 2× 分辨率，动车纹理 6× 以保证放大后清晰。
 */
import { S, COLS, NW, CAR_N, baseCardWidth, baseCardHeight, CARD_PAD_Y } from './state';
import { columnAt, resolveNodeStyle, nodeShapeInsets, nodeSkinShape, nodeShapeMetrics, nodeShapeDecor } from '../theme';
import { nodeShapePath, traceOps } from '../theme/nodeSkins';
import { rr, rect, circ, txt, col, isLight, getRaw, setRaw, roundRectPath } from './theme';
import { headCardWidth } from './rails';
import { nodeThumbUrl } from '../assets/nodeThumbs';

/* 节点宽度 / 高度输入范围（逻辑 px，见「节点宽度」「节点高度」设置项） */
export const NODE_W_MIN = 120;
export const NODE_W_MAX = 1600;
export const NODE_H_MIN = 24;
export const NODE_H_MAX = 400;
/** 文字折行后内容撑开的绝对上限（防止极端长文本把卡片撑到不可用；正常远达不到） */
export const NODE_H_FIT_MAX = 1200;

export function hasText(v) {
  return v != null && String(v).trim() !== '';
}
import { DISPLAY_TEXTS } from '../config/displayTexts';

/**
 * 烘焙一张纹理。
 * @param {string} key   纹理名（train 开头的用 6× 分辨率并跳过浅色映射）
 * @param {number} w     逻辑宽
 * @param {number} h     逻辑高
 * @param {Function} draw 接收离屏 2D 上下文
 */
export function bake(key, w, h, draw) {
  const isTrain = key.indexOf('train') === 0;
  const prevRaw = getRaw();
  if (isTrain) setRaw(true);
  // 节点卡片用 3× 烘焙：缩放上限 300% 时仍清晰（2× 在放大后发糊）。
  // 导出时 renderFullGraphPages 会把 S.EXPORT_TEX_SCALE 设成导出倍率（3x / 4x），
  // 这里取两者较大值 —— 否则高倍率导出只是把低分辨率纹理放大，文字仍然发糊。
  const base = isTrain ? 6 : (/^n\d+_/.test(key) ? nodeTexScale() : 2);
  const boost = Math.ceil(S.EXPORT_TEX_SCALE || 0);
  const scale = Math.max(base, boost);
  const cv = document.createElement('canvas');
  cv.width = w * scale;
  cv.height = h * scale;
  const c = cv.getContext('2d');
  c.scale(scale, scale);
  draw(c);
  setRaw(prevRaw);
  S.TEX[key] = { canvas: cv, w, h, key };
  // 预烘焙 hover 纹理（放大 1.05 + 柔和外阴影），避免悬停时逐帧缩放/ shadowBlur 导致卡顿。
  // 阴影用“把卡片画到画布外、靠 shadowOffset 投回来”的写法烘焙一次：运行时只 drawImage。
  if (!isTrain && key !== 'core0' && !/^n\d+_/.test(key)) {
    const P = 14; // 阴影外扩（逻辑 px）
    const hs = 2; // 烘焙分辨率
    const hw = w * 1.05;
    const hh = h * 1.05;
    const hc = document.createElement('canvas');
    hc.width = Math.round((hw + P * 2) * hs);
    hc.height = Math.round((hh + P * 2) * hs);
    const hctx = hc.getContext('2d');
    const OFF = 10000; // 把源图挪出画布，只留投影
    hctx.shadowColor = 'rgba(14,36,72,0.5)';
    hctx.shadowBlur = 9 * hs;
    hctx.shadowOffsetY = OFF + 2 * hs; // 阴影略下沉，浮起感
    hctx.drawImage(cv, P * hs, P * hs - OFF, hw * hs, hh * hs);
    hctx.shadowColor = 'transparent';
    hctx.shadowBlur = 0;
    hctx.shadowOffsetY = 0;
    hctx.drawImage(cv, P * hs, P * hs, hw * hs, hh * hs);
    S.TEX[key + 'Hover'] = { canvas: hc, w: hw + P * 2, h: hh + P * 2, pad: P, key: key + 'Hover' };
  }
  return S.TEX[key];
}

/**
 * 节点卡片烘焙倍率：
 *   普通卡 3×（300% 缩放仍清晰）；
 *   异形（海报式）卡面积约为普通卡的 4~6 倍，逐帧 drawImage 的填充量是大头。
 *   1.5× 在适配视图下约 1:1 像素、清晰度足够，长帧抖动明显下降（p95 约 43ms → 27ms，
 *   与 10 万普通节点同量级）；深度放大时略软，可接受。
 *   导出仍由 S.EXPORT_TEX_SCALE 抬升，不受影响。
 */
function nodeTexScale() {
  const SK = S.THEME && S.THEME.node;
  return SK && SK.layout === 'poster' ? 1.5 : 3;
}

/* ---------- 标题折行（超宽不再缩小字号，改为按宽度换行） ---------- */

/** 折行后每行高度（标题字号 12.5，行距略松一点点） */
export const TITLE_LINE_H = 14;
/** 标题可用宽度兜底（避免极端窄卡片算出负数） */
const TITLE_MIN_W = 40;

let TITLE_MC = null;
function titleMeasureCtx() {
  if (!TITLE_MC) TITLE_MC = document.createElement('canvas').getContext('2d');
  return TITLE_MC;
}

/* 折行结果缓存：节点高度计算与烘焙会反复问同一段文字，逐字测量不做缓存会拖慢 10w 节点 */
const WRAP_CACHE = new Map();
const WRAP_CACHE_MAX = 2000;

/**
 * 按宽度把文本折成多行（逐字测量，中文可直接断；不缩字号、不省略）。
 * 单行放得下时原样返回一行。
 */
export function wrapTextLines(str, maxW, size, weight) {
  const text = String(str == null ? '' : str);
  if (!text) return [];
  if (!(maxW > 0)) return [text];
  const key = Math.round(maxW) + '|' + size + '|' + (weight || 'normal') + '|' + text;
  const hit = WRAP_CACHE.get(key);
  if (hit) return hit;
  const mc = titleMeasureCtx();
  mc.font = `${weight || 'normal'} ${size}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
  let out;
  if (mc.measureText(text).width <= maxW) {
    out = [text];
  } else {
    const lines = [];
    let cur = '';
    for (const ch of Array.from(text)) {
      const next = cur + ch;
      if (cur && mc.measureText(next).width > maxW) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur) lines.push(cur);
    out = lines.length ? lines : [text];
  }
  if (WRAP_CACHE.size >= WRAP_CACHE_MAX) WRAP_CACHE.clear();
  WRAP_CACHE.set(key, out);
  return out;
}

/** 标题文字左缘 x（与 paintX 里的排布同口径：类型前导 + 内边距 + 形状内缩 + 拖动/选择占位） */
export function titleTextX(type, INS, pad, lead) {
  const dx = (type === 'path' ? 15 : type === 'task' ? 14 : 12) + pad + INS.left + lead;
  return dx + (type === 'path' ? 14 : 11);
}

/**
 * 节点右侧缩略插图 URL：皮肤有 thumb 配置才启用；
 * `item.skin.thumb` 可传 URL 单独换图，传 false 关掉。
 */
export function nodeThumbOf(ci, ii, SK, item) {
  const T = SK && SK.thumb;
  if (!T || !(T.size > 0)) return '';
  const raw = item && item.skin;
  const o = typeof raw === 'string' ? {} : (raw || {});
  if (o.thumb === false) return '';
  if (typeof o.thumb === 'string') return o.thumb;
  // 皮肤自带的插画（异型皮肤）；没配才退回按列轮换的默认图标
  if (T.url) return T.url;
  return nodeThumbUrl(ci, ii);
}

/**
 * 缩略图占用的横向宽度（图宽 + 与文字的间距）；没启用为 0。
 * ticket 形状的缩略图放在右侧票根里，正文已经由 INS.right 让出票根，
 * 这里不再重复压缩正文（否则票券正文会被双重缩窄）。
 */
function thumbReserve(SK, url, shape) {
  if (shape === 'ticket') return 0;
  return url && SK && SK.thumb ? SK.thumb.size + (SK.thumb.pad || 0) : 0;
}

/** 标题可用宽度：卡片宽 - 文字左缘 - 右侧内边距（- 缩略图 / 右上角标签占位） */
export function titleMaxW(type, W, INS, pad, lead, item, reserve0) {
  const right = 12 + pad + INS.right;
  const SK = S.THEME && S.THEME.node;
  const reserve = cardTagReserve(item, SK) + (reserve0 || 0);
  return Math.max(TITLE_MIN_W, W - titleTextX(type, INS, pad, lead) - right - reserve);
}

/** 副行 / 描述行折行后的行高（字号 10–11） */
export const ROW_LINE_H = 12;

/**
 * 卡片右上角层级标签（item.cardTag）占用的宽度：胶囊宽 + 间距。
 * 无标签返回 0，行为与旧卡片一致。
 */
/**
 * 右上角层级标签的尺寸：胶囊宽（已含左右内边距）/ 高 / 圆角 / 配色。
 * 占位（cardTagReserve）、canvas 绘制、SVG 导出共用这一份测量。
 */
function cardTagMetrics(item, SK) {
  if (!item || !hasText(item.cardTag)) return null;
  const rawSkin = item.skin;
  const oSkin = typeof rawSkin === 'string' ? {} : (rawSkin || {});
  // 单节点可覆盖角标配色（异型皮肤同列混用、各带自己的 badge 色）
  const B = Object.assign({}, (SK && SK.badge) || {}, oSkin.badge || {});
  const size = B.size || 10.5;
  const mc = titleMeasureCtx();
  mc.font = `${size}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
  // tab 形状把分类文字放进左上凸起：只画纯文字（凸起本身就是标签底），
  // 不画胶囊、也不占右上角标题宽度。
  const plain = nodeSkinShape(item, SK) === 'tab';
  return {
    text: String(item.cardTag),
    size,
    w: Math.ceil(mc.measureText(String(item.cardTag)).width) + (plain ? 6 : 12),
    h: B.h || 16,
    r: B.r || 7,
    bg: B.bg,
    color: B.text,
    // 浅底白字：给文字描一圈同色系深色边，保证可读（canvas 与 SVG 导出共用）
    line: B.line,
    lineWidth: B.lineWidth || 1.5,
    plain
  };
}

export function cardTagReserve(item, SK) {
  // 海报式皮肤把 cardTag 画成左上眉标，不占右上角宽度
  if (SK && SK.layout === 'poster') return 0;
  const tag = cardTagMetrics(item, SK);
  return tag && !tag.plain ? tag.w + 8 : 0;
}

/** 自定义正文（item.cardLines）：按行折行，统一走副行字号 */
export function cardLinesOf(item, rowW) {
  if (!item || !Array.isArray(item.cardLines)) return [];
  const SK = S.THEME && S.THEME.node;
  const size = (SK && SK.subSize && SK.subSize.point) || 10.5;
  return item.cardLines
    .filter(hasText)
    .reduce((acc, str) => acc.concat(rowLinesOf(str, rowW, size)), []);
}

/** 某张卡片标题折成几行（高度计算与绘制共用，保证卡片高度刚好装下） */
export function titleLinesOf(type, item, W, INS, pad, lead, reserve) {
  const SK = S.THEME && S.THEME.node;
  const size = (SK && SK.titleSize && SK.titleSize[type]) || 12.5;
  return wrapTextLines(item && item.name, titleMaxW(type, W, INS, pad, lead, item, reserve), size, 'bold');
}

/** 副行（学院 / 企业的 sub、产业的「核心：xxx」）折行 */
export function rowLinesOf(str, maxW, size) {
  if (!hasText(str)) return [];
  return wrapTextLines(str, Math.max(24, maxW), size, 'normal');
}

/** 各行可用宽度（与 paintX 里的排布同口径） */
export function rowMaxW(type, W, INS, pad, lead, reserve) {
  const r = reserve || 0;
  if (type === 'task') return W - INS.right - 24 - pad * 2 - lead - r;
  return W - INS.right - titleTextX(type, INS, pad, lead) - 12 - pad - r;
}

/**
 * 海报式排版的折行：英文按单词断行（参考图不会把单词拆开），
 * 单个单词本身超宽时才退回按字符折行。
 */
function wrapPosterLines(str, maxW, size, weight) {
  const text = String(str == null ? '' : str).trim();
  if (!text) return [];
  if (!(maxW > 0)) return [text];
  const mc = titleMeasureCtx();
  mc.font = `${weight || 'normal'} ${size}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && mc.measureText(next).width > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  // 单词本身超宽（长英文词组 / 中文整段）→ 交给字符折行兜底
  const out = [];
  for (const line of lines) {
    if (mc.measureText(line).width > maxW) out.push(...wrapTextLines(line, maxW, size, weight));
    else out.push(line);
  }
  return out.length ? out : wrapTextLines(text, maxW, size, weight);
}

/**
 * 「海报式」卡片的内容块：眉标 / 大标题 / 说明 / 按钮 / 脚注 + 右侧插画。
 * 高度计算（cardContentH）与排布（nodeCardLayout）共用这一份，保证折行一致。
 */
function posterBlock(item, W, INS, SK, ST) {
  const P = (ST && ST.poster) || (SK && SK.poster) || {};
  const padX = P.padX != null ? P.padX : 18;
  const padTop = P.padTop != null ? P.padTop : 14;
  const padBottom = P.padBottom != null ? P.padBottom : 14;
  const thumbSize = SK && SK.thumb && SK.thumb.size > 0 ? SK.thumb.size : 0;
  const thumbPad = SK && SK.thumb && SK.thumb.pad != null ? SK.thumb.pad : 10;
  // ticket 的插画在票根里、train 的列车图在右侧图片区：正文都已由 INS.right 让开
  const thumbRes = (ST.shape === 'ticket' || ST.shape === 'train') ? 0 : (thumbSize ? thumbSize + thumbPad : 0);
  const left = INS.left + padX;
  // 左右内边距都要扣掉，否则标题会比实际可用宽度更早折行
  const avail = Math.max(60, W - INS.left - INS.right - padX * 2 - thumbRes);
  const eyebrowText = hasText(item.cardTag) ? String(item.cardTag) : '';
  const titleSize = P.titleSize || 17.5;
  const titleLineH = P.titleLineH || 22;
  const descSize = P.descSize || 10.5;
  const descLineH = P.descLineH || 14;
  const titleLines = wrapPosterLines(item.name, avail, titleSize, 'bold');
  const descLines = wrapPosterLines(item.sub, avail, descSize, 'normal');
  const btnText = hasText(item.meta) ? String(item.meta) : '';
  const btnSize = P.btnSize || 10;
  const btnPadX = P.btnPadX || 12;
  let btnW = 0;
  if (btnText) {
    const mc = titleMeasureCtx();
    mc.font = `bold ${btnSize}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
    btnW = Math.min(avail, Math.ceil(mc.measureText(btnText).width) + btnPadX * 2);
  }
  const footText = hasText(item.footnote) ? String(item.footnote) : '';
  const eyebrowH = eyebrowText ? 11 : 0;
  const titleH = titleLines.length * titleLineH;
  const descH = descLines.length ? descLines.length * descLineH : 0;
  const btnH = btnText ? (P.btnH || 22) : 0;
  const footH = footText ? 10 : 0;
  const eyebrowGap = P.eyebrowGap != null ? P.eyebrowGap : 7;
  const descGap = P.descGap != null ? P.descGap : 5;
  const btnGap = P.btnGap != null ? P.btnGap : 10;
  const footGap = P.footGap != null ? P.footGap : 6;
  const blockH =
    (eyebrowH ? eyebrowH + eyebrowGap : 0) +
    titleH +
    (descH ? descGap + descH : 0) +
    (btnH ? btnGap + btnH : 0) +
    (footH ? footGap + footH : 0);
  return {
    P, padX, padTop, padBottom, thumbSize, thumbPad, thumbRes, left, avail,
    eyebrowText, eyebrowH, eyebrowGap,
    titleSize, titleLineH, titleLines,
    descSize, descLineH, descLines, descGap,
    btnText, btnSize, btnPadX, btnW, btnH, btnGap,
    footText, footH, footGap, blockH
  };
}

/** 海报式卡片的完整排布（返回 nodeCardLayout 需要的结构）。 */
function posterLayout(ctx) {
  const { ci, ii, type, W, H, ST, INS, SK, TH, item, lead } = ctx;
  const B = posterBlock(item, W, INS, SK, ST);
  const P = B.P;
  const areaTop = INS.top || 0;
  const areaBottom = INS.bottom || 0;
  const areaH = H - areaTop - areaBottom;
  const totalH = B.blockH + B.padTop + B.padBottom;
  let top = areaTop + B.padTop + Math.max(0, Math.round((areaH - totalH) / 2));
  const left = INS.left + B.padX;
  const eyebrow = B.eyebrowText ? {
    text: B.eyebrowText,
    x: left,
    y: top + B.eyebrowH / 2,
    size: P.eyebrowSize || 8.5,
    color: P.eyebrow != null ? P.eyebrow : ST.sub,
    maxW: B.avail,
    letterSpacing: 0.6
  } : null;
  if (eyebrow) top += B.eyebrowH + B.eyebrowGap;
  const title = {
    x: left,
    firstY: top + B.titleLineH / 2,
    lineH: B.titleLineH,
    size: B.titleSize,
    color: ST.title,
    lines: B.titleLines
  };
  top += B.titleLines.length * B.titleLineH;
  let desc = null;
  if (B.descLines.length) {
    top += B.descGap;
    desc = {
      x: left,
      firstY: top,
      lineH: B.descLineH,
      size: B.descSize,
      color: ST.sub,
      lines: B.descLines
    };
    top += B.descLines.length * B.descLineH;
  }
  let btn = null;
  if (B.btnText) {
    top += B.btnGap;
    btn = {
      text: B.btnText,
      x: left,
      y: top,
      w: B.btnW,
      h: B.btnH,
      r: B.btnH / 2,
      size: B.btnSize,
      bg: P.btnBg != null ? P.btnBg : ST.sub,
      color: P.btnText != null ? P.btnText : 0xffffff
    };
    top += B.btnH;
  }
  let foot = null;
  if (B.footText) {
    top += B.footGap;
    foot = {
      text: B.footText,
      x: left,
      y: top + B.footH / 2,
      size: P.footSize || 9,
      color: P.foot != null ? P.foot : ST.meta,
      maxW: B.avail
    };
  }

  /* 右侧插画：底部对齐；ticket 放进票根，其余避开展开后的右内缩 */
  let tw = B.thumbSize;
  let th = B.thumbSize;
  // 插画统一贴近右缘（参考图的图标更靠外），ticket/tab 下面会单独定位
  let thumbX = W - 1 - 6 - tw;
  if (ST.shape === 'ticket') {
    const stubW = (INS.stubW || 0);
    tw = Math.min(tw, Math.max(20, stubW - 12));
    th = Math.min(th, H - 24);
    thumbX = W - stubW + Math.max(3, (stubW - tw) / 2);
  } else if (ST.shape === 'train') {
    // 列车图：在卡片「上面」（y=0 起），底部与卡片顶边重叠
    tw = INS.imgW;
    th = INS.imgH;
    thumbX = 10;
  } else if (ST.shape === 'organic') {
    // 右侧边缘内收，咖啡杯可以一点点伸出卡片（完整可见）
    thumbX = W - tw;
  }
  // 默认在卡片内容区垂直居中（参考图的插画位置）
  let thumbY = areaTop + Math.max(0, Math.round((areaH - th) / 2));
  // 列车：贴在卡片顶部，留 4px
  if (ST.shape === 'train') thumbY = 0;
  // tab：插画从主体顶边向上越出（凸起右侧是空的，正好放插画顶部）
  if (ST.shape === 'tab') thumbY = 0;
  // 折页的插画如果被右上切角挡住，就下移到切角以下
  if (ST.shape === 'fold') thumbY = Math.max(thumbY, INS.cut || 0);
  const thumb = B.thumbSize > 0 && ctx.thumbUrl ? {
    url: ctx.thumbUrl,
    ci,
    x: thumbX,
    y: thumbY,
    w: tw,
    h: th
  } : null;

  return {
    ci,
    ii,
    type,
    W,
    H,
    style: ST,
    edge: TH.edge,
    insets: INS,
    pad: B.padX,
    lead,
    dot: null,
    grip: lead.grip ? { x: 4 + INS.left, cy: areaTop + areaH / 2 } : null,
    texts: [],
    poster: { eyebrow, title, desc, btn, foot },
    thumb,
    tag: null,
    decor: nodeShapeDecor(ST.shape, 1, 1, W - 2, H - 2, ST.radius, ST.decor, ST.bg)
  };
}

/**
 * 卡片内容块高度（按**实际有内容的行**累加；行高口径与下面 paintX 的排布一致）。
 * 标题 / 副行 / 描述超宽都折成多行，每多一行各加对应行高。
 */
function cardContentH(ci, ii, type, item, cardH) {
  item = item || {};
  const SK = S.THEME && S.THEME.node;
  const lead = nodeLead().lead;
  // 海报式皮肤：眉标 + 标题 + 说明 + 按钮 + 脚注，高度按实际折行累加
  if (SK && SK.layout === 'poster') {
    // 与 nodeCardLayout 同口径用「逻辑宽度」（col.cardW 已乘 NODE_SCALE，
    // 用它估宽会把折行数算少 → 卡片偏矮、按钮被裁）
    const W0 = Math.round(nodeCardWidth(ci));
    const ST0 = resolveNodeStyle(item, SK, type);
    const INS0 = nodeShapeInsets(ST0.shape, W0, cardH || baseCardHeight(type));
    const B = posterBlock(item, W0, INS0, SK, ST0);
    // 内容再少也要容得下右侧插画，避免插画被卡片底边裁掉
    const artH = SK.thumb && SK.thumb.size > 0 ? SK.thumb.size + 6 : 0;
    return Math.max(B.blockH, artH) + B.padTop + B.padBottom;
  }
  const pad = (SK && SK.padX) || 0;
  // 列宽已由 buildTextures / rebuildColumnTextures 同步到 column.cardW；避免逐节点重测列头
  const col = COLS[ci];
  const W = Math.round(col && col.cardW != null ? col.cardW : nodeCardWidth(ci));
  const ST = resolveNodeStyle(item, SK, type);
  const INS = nodeShapeInsets(ST.shape, W, cardH || baseCardHeight(type));
  const reserve = thumbReserve(SK, nodeThumbOf(ci, ii, SK, item), ST.shape);
  const nameLines = titleLinesOf(type, item, W, INS, pad, lead, reserve).length;
  const titleExtra = Math.max(0, nameLines - 1) * TITLE_LINE_H;
  // 正文行同样避开右上角标签：否则副行会伸到标签下方，被标签盖住
  const rowW = rowMaxW(type, W, INS, pad, lead, reserve + cardTagReserve(item, SK));
  const subSize = (SK && SK.subSize && SK.subSize[type]) || 10.5;
  const metaSize = (SK && SK.metaSize && SK.metaSize[type]) || 10;
  const subLines = rowLinesOf(item.sub, rowW, subSize);
  const metaLines = rowLinesOf(item.meta, rowW, metaSize);
  const subExtra = subLines.length ? (subLines.length - 1) * ROW_LINE_H : 0;
  const metaExtra = metaLines.length ? (metaLines.length - 1) * ROW_LINE_H : 0;
  // 自定义正文优先：item.cardLines 取代默认的 sub / meta 两行。
  // 三类卡片统一口径（与 nodeCardLayout 的 hasCustom 分支一致）：标题行高 + 2px 间距 + 正文行高
  const customLines = cardLinesOf(item, rowW);
  if (customLines.length) {
    return nameLines * TITLE_LINE_H + 2 + customLines.length * ROW_LINE_H;
  }
  if (type === 'task') return 22 + titleExtra + (hasText(item.sub) ? 17 + subExtra : 0) + (hasText(item.meta) ? 19 + metaExtra : 0);
  if (type === 'path') return 21 + titleExtra + (hasText(item.sub) ? 18 + subExtra : 0) + (hasText(item.meta) ? 19 + metaExtra : 0);
  return 18 + titleExtra + (hasText(item.sub) ? 10 + subExtra : 0);
}

/**
 * 某列某卡片的逻辑高度。
 * - `fixed`：输入值是**最小高度**（文字折行后装不下时仍然撑开，不裁字）；
 * - `auto`：max(最小高度, 内容块 + 上下内边距) —— 内容多就撑开，少了不低于最小高度。
 * 用户输入值夹在 NODE_H_MIN..NODE_H_MAX；内容撑开后的绝对上限是 NODE_H_FIT_MAX。
 * 内容块在卡片内**垂直居中**（见 paintX 的 top）。
 */
/*
 * 卡片高度缓存：height = f(item, 列宽, 高度设置)。
 * 10 万 / 100 万节点构建时，同一份 item（压测数据复用一个对象）会被反复问高度；
 * 真实数据每个 item 只问一次，但 hover / 重排 / 命中也会再问，WeakMap 让这些重复计算变 O(1)。
 * 主题 / 数据变更（buildTextures）或列宽变化时清空 / 换 key。
 */
let CARD_H_CACHE = new WeakMap();
let CARD_SIZE_CACHE = new WeakMap();
/* 纹理/尺寸缓存键：压测/皮肤数据多节点共享同一模板对象（每个只占一个 id），
 * 用 __tpl 指回模板，使同模板的多节点只测量一次（否则 10 万个唯一对象各测一遍会卡死）。 */
function cacheKeyOf(item) {
  return (item && item.__tpl) || item;
}
export function resetCardHeightCache() {
  CARD_H_CACHE = new WeakMap();
  CARD_SIZE_CACHE = new WeakMap();
}

export function nodeCardHeight(ci, ii, item) {
  const c = COLS[ci];
  if (!c) return 32;
  const base = baseCardHeight(c.type);
  const cfg = S.CTRL.nodeHeights && S.CTRL.nodeHeights[c.id != null ? String(c.id) : 'ci' + ci];
  const value = cfg && +cfg.value > 0 ? +cfg.value : base;
  const clampH = v => Math.min(NODE_H_MAX, Math.max(NODE_H_MIN, v));
  // 用户设置的高度只是下限：fixed / auto 都先夹在输入范围里，再按内容撑开
  const minH = clampH(value);
  const W = Math.round(c.cardW != null ? c.cardW : nodeCardWidth(ci));
  const useCache = item && typeof item === 'object';
  const ck = useCache ? cacheKeyOf(item) : null;
  if (useCache) {
    const hit = CARD_H_CACHE.get(ck);
    // 数字比较，避免 10 万 / 100 万次调用各拼一个字符串 key
    if (hit && hit.ci === ci && hit.W === W && hit.minH === minH) return hit.h;
  }
  const pad = CARD_PAD_Y[c.type] || [2, 2];
  // 异型形状的上下内缩（tab 凸起 / stack 背板 / organic 软边）也要占高度，
  // 否则固定高度下正文会被凸起或软边压住。
  const type = c.type === 'point' || c.type === 'task' ? c.type : 'path';
  const SKN = S.THEME && S.THEME.node;
  const ST = SKN ? resolveNodeStyle(item, SKN, type) : { shape: nodeSkinShape(item) };
  const INS = nodeShapeInsets(ST.shape, W, base);
  const extraY = (INS.top || 0) + (INS.bottom || 0);
  // 标题折行数依赖卡片高度（形状削角的内缩量），先按基础高度估一次再回代一次即可收敛
  const h0 = Math.max(minH, cardContentH(ci, ii, c.type, item, base) + pad[0] + pad[1] + extraY);
  const need = Math.max(minH, cardContentH(ci, ii, c.type, item, h0) + pad[0] + pad[1] + extraY);
  // 文字实在太多时继续撑开（只受 NODE_H_FIT_MAX 防爆上限约束），绝不裁字
  const h = Math.min(NODE_H_FIT_MAX, need);
  if (useCache) CARD_H_CACHE.set(ck, { ci, W, minH, h });
  return h;
}

/**
 * 卡片左侧的「拖动 / 选择」控件占位（逻辑 px）：顺序 = 拖动(13) → 多选/单选(17) → 小圆点。
 * 只有对应 props 开启时才占位；`lead` 是内容（圆点 / 文字）整体右移的量，
 * 选择框的选中态由 nodes.js 逐帧叠加绘制（不在纹理里烘焙）。
 */
export function nodeLead() {
  const grip = S.OPTIONS.showNodeDrag ? 13 : 0;
  const check = S.OPTIONS.showNodeCheckbox || S.OPTIONS.showNodeRadio ? 17 : 0;
  return { grip, check, lead: grip + check };
}

/** ⠿ 拖动图标（6 个点）：烘焙进卡片纹理（静态）。 */
function paintGrip(c, x, cy) {
  for (let r = -1; r <= 1; r++) {
    circ(c, x, cy + r * 3.4, 1.1, 0x9fb3cc, 1);
    circ(c, x + 3.2, cy + r * 3.4, 1.1, 0x9fb3cc, 1);
  }
}

/* 节点背景图缓存：加载完成后自动重烘该列（同一 URL 只加载一次） */
const NODE_BG_IMAGES = new Map();
function nodeBgImage(url, ci) {
  if (!url) return null;
  let im = NODE_BG_IMAGES.get(url);
  if (!im) {
    im = new Image();
    im.__ready = false;
    im.onload = () => {
      im.__ready = true;
      if (S.alive) rebuildColumnTextures(ci); // 图片到了：重烘这一列
    };
    im.src = url;
    NODE_BG_IMAGES.set(url, im);
  }
  return im.__ready ? im : null;
}

/** 0xRRGGBB → '#rrggbb'（raw 颜色，不走深浅映射，与底色同口径）。 */
function cssRaw(n) {
  return typeof n === 'string' ? n : '#' + (n >>> 0).toString(16).padStart(6, '0');
}

/**
 * 画异型装饰图层（票根底 / 层叠背板 / 凸起底 / 折角 / 虚线）。
 * mode: 'under' 主体之前、'clip' 主体裁剪内、'plain' 主体裁剪外。
 */
function paintDecorList(c, list, st, x, y, w, h, mode) {
  if (!list || !list.length) return;
  for (let i = 0; i < list.length; i += 1) {
    const e = list[i];
    if (!e || !e.ops || !e.ops.length) continue;
    if (mode === 'clip' && !e.clip) continue;
    if (mode === 'plain' && e.clip) continue;
    c.save();
    if (mode === 'clip') {
      nodeShapePath(c, st.shape, x, y, w, h, st.radius);
      c.clip();
    }
    c.globalAlpha = e.alpha == null ? 1 : e.alpha;
    traceOps(c, e.ops);
    if (e.fill) {
      c.fillStyle = e.fill;
      c.fill();
    }
    if (e.stroke) {
      c.strokeStyle = e.stroke;
      c.lineWidth = e.width || 1;
      c.setLineDash(e.dash && e.dash.length ? e.dash : []);
      c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }
}

/**
 * 卡片底：按节点样式（形状 / 背景图 / 渐变或纯色底）填充轮廓。
 * 默认走皮肤底色 + 列颜色描边；item.skin 可单独覆盖其中任意一项。
 * 异型形状按 under → 主体裁剪填充 → over(裁剪内) → over(裁剪外) → 描边 分层绘制。
 */
function paintCardBg(c, st, W, H, TH, decor) {
  const x = 1;
  const y = 1;
  const w = W - 2;
  const h = H - 2;
  const D = decor || { under: [], over: [] };
  // 1) 主体之前：层叠背板
  paintDecorList(c, D.under, st, x, y, w, h, 'under');
  nodeShapePath(c, st.shape, x, y, w, h, st.radius);
  c.save();
  c.clip();
  const img = nodeBgImage(st.bgImage, st.__ci);
  if (img) {
    // 背景图：cover 铺满卡片
    const ir = img.width / img.height;
    const br = w / h;
    let dw = w;
    let dh = h;
    if (ir > br) {
      dh = h;
      dw = h * ir;
    } else {
      dw = w;
      dh = w / ir;
    }
    c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else if (st.bgTop != null && st.bgBottom != null) {
    // 渐变底（glass 皮肤）：从上到下的白→淡蓝
    const g = c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, cssRaw(st.bgTop));
    g.addColorStop(1, cssRaw(st.bgBottom));
    c.fillStyle = g;
    c.globalAlpha = st.bgAlpha;
    c.fillRect(x, y, w, h);
    c.globalAlpha = 1;
  } else {
    c.fillStyle = cssRaw(st.bg);
    c.globalAlpha = st.bgAlpha;
    c.fillRect(x, y, w, h);
    c.globalAlpha = 1;
  }
  c.restore();
  // 2) 主体裁剪内的装饰：票根底 / 凸起底 / 齿孔虚线
  paintDecorList(c, D.over, st, x, y, w, h, 'clip');
  // 3) 主体裁剪外的装饰：折角三角 / 折线（落在轮廓内部，不裁也安全）
  paintDecorList(c, D.over, st, x, y, w, h, 'plain');
  // 描边：默认列颜色，item.skin.border 可覆盖
  nodeShapePath(c, st.shape, x, y, w, h, st.radius);
  c.strokeStyle = typeof st.border === 'string'
    ? st.border
    : '#' + ((st.border != null ? st.border : TH.edge) >>> 0).toString(16).padStart(6, '0');
  c.lineWidth = st.borderWidth;
  c.stroke();
}

/**
 * 逐行画标题（超宽已在 titleLinesOf 里折好）；每行都可再传 maxW 兜底，不会缩字号。
 * 返回行数，方便调用方按行数下移后续行。
 */
function paintTitleLines(c, lines, x, firstCy, lineH, size, color) {
  // 折行时已保证每行放得下，这里不再传 maxW（传了会缩小字号，需求是只换行不缩小）
  for (let i = 0; i < lines.length; i += 1) {
    txt(c, lines[i], x, firstCy + i * lineH, size, color, 'bold', 0, 0, 0.5);
  }
  return lines.length;
}

/** 逐行画副行 / 描述行（同样只换行、不缩字号）；返回最后一行的 Top y */
function paintRowLines(c, lines, x, firstTop, lineH, size, color) {
  for (let i = 0; i < lines.length; i += 1) {
    txt(c, lines[i], x, firstTop + i * lineH, size, color, 'normal', 0);
  }
  return firstTop + Math.max(0, lines.length - 1) * lineH;
}

/**
 * 一张卡片的完整排布（逻辑坐标，未乘 NODE_SCALE）。
 *
 * ⚠️ canvas 烘焙（`paintCardModel`）和整图 SVG 导出（`engine/svg.js`）**必须**都读这一份：
 * 两边各写一套 top/dx/行距公式，改一次字号就会漂移。
 *
 * 返回：
 *   style   解析后的卡片皮肤（形状 / 底色 / 背景图 / 描边）
 *   dot     左上角列色圆点 { x, y, r, color }
 *   grip    拖动点占位（未开启 showNodeDrag 时为 null）
 *   texts   文本行 [{ x, firstY, lineH, size, weight, color, lines }]
 *           weight='bold' → 按标题口径（行内垂直居中）；'normal' → 按行口径（firstY 是行顶）
 *   tag     右上角层级标签胶囊 { text, x, y, w, h, r, size, bg, color } 或 null
 */
export function nodeCardLayout(ci, ii, options) {
  const opts = options || {};
  const column = COLS[ci];
  const item = column && column.items[ii];
  if (!column || !item) return null;
  const SK = S.THEME.node;
  const type = column.type === 'point' || column.type === 'task' ? column.type : 'path';
  const W = opts.W != null ? opts.W : Math.round(nodeCardWidth(ci));
  const H = opts.H != null ? opts.H : Math.round(nodeCardHeight(ci, ii, item));
  const TH = Object.assign({}, columnAt(S.THEME, ci), { ci });
  const ST = resolveNodeStyle(item, SK, type);
  ST.__ci = TH.ci;
  const INS = nodeShapeInsets(ST.shape, W, H);
  const M = nodeShapeMetrics(ST.shape, W, H);
  // 内容区：扣掉形状的上下内缩（tab 凸起 / stack 背板 / organic 软边），
  // 文本在这个区域里垂直居中（不再按整卡高度居中）。
  const padTop = INS.top || 0;
  const padBottom = INS.bottom || 0;
  const areaH = H - padTop - padBottom;
  const bodyCy = padTop + areaH / 2;
  const pad = SK.padX || 0;
  const lead = nodeLead();
  const thumbUrl = nodeThumbOf(ci, ii, SK, item);
  if (SK.layout === 'poster') {
    return posterLayout({ ci, ii, type, W, H, ST, INS, SK, TH, item, lead, thumbUrl });
  }
  const reserve = thumbReserve(SK, thumbUrl, ST.shape);
  // 正文行同样避开右上角标签：否则副行会伸到标签下方，被标签盖住
  const rowW = rowMaxW(type, W, INS, pad, lead.lead, reserve + cardTagReserve(item, SK));
  const lines = titleLinesOf(type, item, W, INS, pad, lead.lead, reserve);
  const customLines = cardLinesOf(item, rowW);
  const hasCustom = customLines.length > 0;
  const extra = Math.max(0, lines.length - 1) * TITLE_LINE_H;
  const texts = [];
  let top = 0;
  let dx = 0;
  let dotY = 0;

  if (hasCustom) {
    /*
     * 统一排布：正文用 item.cardLines 时（全校关系板），point / task / path 三类卡片
     * 都用同一套 —— 圆点与标题同左缘、正文与标题左对齐、同一字号与行距，
     * 不再按卡片类型各算一套偏移（用户要求「每个节点都以同一个方式展示」）。
     */
    const titleH = lines.length * TITLE_LINE_H;
    const blockH = titleH + 2 + customLines.length * ROW_LINE_H;
    top = padTop + Math.max(0, Math.round((areaH - blockH) / 2));
    dx = 12 + pad + INS.left + lead.lead;
    dotY = top + Math.round(TITLE_LINE_H / 2);
    const titleX = dx + 12;
    texts.push({ x: titleX, firstY: dotY, lineH: TITLE_LINE_H, size: SK.titleSize[type] || 12.5, weight: 'bold', color: ST.title, lines });
    texts.push({ x: titleX, firstY: top + titleH + 2, lineH: ROW_LINE_H, size: SK.subSize.point, weight: 'normal', color: ST.sub, lines: customLines });
  } else if (type === 'point') {
    const hasSub = !hasCustom && hasText(item.sub);
    const subLines = hasSub ? rowLinesOf(item.sub, rowW, SK.subSize.point) : [];
    const subExtra = subLines.length ? (subLines.length - 1) * ROW_LINE_H : 0;
    const bodyH = hasCustom
      ? 4 + customLines.length * ROW_LINE_H
      : hasSub ? 10 + subExtra : 0;
    top = padTop + Math.max(0, Math.round((areaH - (18 + extra + bodyH)) / 2));
    dx = 12 + pad + INS.left + lead.lead;
    dotY = top + 9;
    texts.push({ x: dx + 11, firstY: dotY, lineH: TITLE_LINE_H, size: SK.titleSize.point, weight: 'bold', color: ST.title, lines });
    if (hasCustom) {
      texts.push({ x: dx + 11, firstY: top + 17 + extra, lineH: ROW_LINE_H, size: SK.subSize.point, weight: 'normal', color: ST.sub, lines: customLines });
    } else if (hasSub) {
      texts.push({ x: dx + 11, firstY: top + 17 + extra, lineH: ROW_LINE_H, size: SK.subSize.point, weight: 'normal', color: ST.sub, lines: subLines });
    }
  } else if (type === 'task') {
    const hasCore = !hasCustom && hasText(item.sub);
    const hasChain = !hasCustom && hasText(item.meta);
    const coreLines = hasCore ? rowLinesOf(DISPLAY_TEXTS.card.corePrefix + (item.sub || ''), rowW, SK.subSize.task) : [];
    const chainLines = hasChain ? rowLinesOf(DISPLAY_TEXTS.card.chainPrefix + (item.meta || ''), rowW, SK.metaSize.task) : [];
    const coreExtra = coreLines.length ? (coreLines.length - 1) * ROW_LINE_H : 0;
    const chainExtra = chainLines.length ? (chainLines.length - 1) * ROW_LINE_H : 0;
    const bodyH = hasCustom
      ? 4 + customLines.length * ROW_LINE_H
      : (hasCore ? 17 + coreExtra : 0) + (hasChain ? 19 + chainExtra : 0);
    top = padTop + Math.max(0, Math.round((areaH - (22 + extra + bodyH)) / 2));
    dx = 14 + pad + INS.left + lead.lead;
    dotY = top + 9;
    const rowX = 12 + pad + INS.left + lead.lead;
    texts.push({ x: dx + 11, firstY: dotY, lineH: TITLE_LINE_H, size: SK.titleSize.task, weight: 'bold', color: ST.title, lines });
    if (hasCustom) {
      texts.push({ x: rowX, firstY: top + 24 + extra, lineH: ROW_LINE_H, size: SK.subSize.task, weight: 'normal', color: ST.sub, lines: customLines });
    }
    if (hasCore) {
      texts.push({ x: rowX, firstY: top + 24 + extra, lineH: ROW_LINE_H, size: SK.subSize.task, weight: 'normal', color: ST.title, lines: coreLines });
    }
    if (hasChain) {
      texts.push({ x: rowX, firstY: top + 41 + extra + coreExtra, lineH: ROW_LINE_H, size: SK.metaSize.task, weight: 'normal', color: ST.meta, lines: chainLines });
    }
  } else {
    const hasSub = !hasCustom && hasText(item.sub);
    const hasMeta = !hasCustom && hasText(item.meta);
    const subLines = hasSub ? rowLinesOf(item.sub, rowW, SK.subSize.path) : [];
    const metaLines = hasMeta ? rowLinesOf(item.meta, rowW, SK.metaSize.path) : [];
    const subExtra = subLines.length ? (subLines.length - 1) * ROW_LINE_H : 0;
    const metaExtra = metaLines.length ? (metaLines.length - 1) * ROW_LINE_H : 0;
    const bodyH = hasCustom
      ? 4 + customLines.length * ROW_LINE_H
      : (hasSub ? 18 + subExtra : 0) + (hasMeta ? 19 + metaExtra : 0);
    top = padTop + Math.max(0, Math.round((areaH - (21 + extra + bodyH)) / 2));
    dx = 15 + pad + INS.left + lead.lead;
    dotY = top + 11;
    texts.push({ x: dx + 14, firstY: dotY, lineH: TITLE_LINE_H, size: SK.titleSize.path, weight: 'bold', color: ST.title, lines });
    if (hasCustom) {
      texts.push({ x: dx + 14, firstY: top + 23 + extra, lineH: ROW_LINE_H, size: SK.subSize.path, weight: 'normal', color: ST.sub, lines: customLines });
    } else if (hasSub) {
      texts.push({ x: dx + 14, firstY: top + 23 + extra, lineH: ROW_LINE_H, size: SK.subSize.path, weight: 'normal', color: ST.sub, lines: subLines });
    }
    if (hasMeta) {
      texts.push({ x: dx + 14, firstY: top + 42 + extra + subExtra, lineH: ROW_LINE_H, size: SK.metaSize.path, weight: 'normal', color: ST.meta, lines: metaLines });
    }
  }

  const tag = cardTagMetrics(item, SK);
  // 右侧缩略插图：正方形区域放不下就按卡片高度缩（上下各留 5px）
  const T = SK.thumb || { size: 0, pad: 0 };
  const thumbRes = thumbReserve(SK, thumbUrl, ST.shape);
  const hasThumb = !!thumbUrl && T.size > 0;
  let tw = hasThumb ? T.size : 0;
  let th = hasThumb ? Math.max(18, Math.min(T.size, H - 10)) : 0;
  let thumbX = W - 10 - INS.right - tw;
  let thumbY = Math.round(bodyCy - th / 2);
  if (ST.shape === 'ticket' && hasThumb) {
    // 票券：缩略图装进右侧票根（正文已在 INS.right 处让开票根）
    tw = Math.max(12, Math.min(tw, M.stubW - 10, H - 12));
    th = Math.max(12, Math.min(th, H - 8));
    thumbX = W - M.stubW + Math.max(4, (M.stubW - tw) / 2);
    thumbY = Math.round(bodyCy - th / 2);
  }
  let tagOut = null;
  if (tag) {
    if (tag.plain) {
      // tab：分类文字长在左上凸起里（纯文字，不画胶囊）
      tagOut = Object.assign({}, tag, {
        x: 10,
        y: Math.max(0, Math.round((M.tabH - tag.h) / 2)),
        color: ST.tagText != null ? ST.tagText : ST.title,
        maxW: Math.max(24, M.tabW - 20)
      });
    } else {
      // 标签垂直中心对齐标题第一行（dotY 就是标题行中线），不再用内容块 top 估位置
      tagOut = Object.assign({}, tag, {
        x: W - 12 - pad - INS.right - tag.w - thumbRes,
        y: Math.max(0, dotY - tag.h / 2)
      });
    }
  }
  return {
    ci,
    ii,
    type,
    W,
    H,
    style: ST,
    edge: TH.edge,
    insets: INS,
    pad,
    lead,
    dot: { x: dx, y: dotY, r: SK.dotR, color: TH.dot },
    grip: lead.grip ? { x: 5.5 + INS.left, cy: bodyCy } : null,
    texts,
    thumb: hasThumb ? {
      url: thumbUrl,
      ci,
      x: thumbX,
      y: thumbY,
      w: tw,
      h: th
    } : null,
    tag: tagOut,
    // 异型装饰图层（与 svg.js 的整图导出口径一致）
    decor: nodeShapeDecor(ST.shape, 1, 1, W - 2, H - 2, ST.radius, ST.decor, ST.bg)
  };
}

/**
 * 右侧缩略插图：contain 到排布给的区域（PNG 自带透明底，不额外裁切）。
 * cover=true 时铺满区域（列车图片这类照片按 cover 裁切更自然）。
 */
function paintNodeThumb(c, th, cover) {
  const img = nodeBgImage(th.url, th.ci);
  if (!img) return;
  const ir = img.width / img.height;
  let dw = th.w;
  let dh = th.h;
  if (ir > th.w / th.h) {
    // 图片更宽
    if (cover) { dh = th.h; dw = th.h * ir; } else { dw = th.w; dh = th.w / ir; }
  } else {
    // 图片更高
    if (cover) { dw = th.w; dh = th.w / ir; } else { dh = th.h; dw = th.h * ir; }
  }
  c.drawImage(img, th.x + (th.w - dw) / 2, th.y + (th.h - dh) / 2, dw, dh);
}

/**
 * 列车皮肤：顶部是列车 + 轨道插画（透明底 SVG），按原始比例 contain，不裁剪不拉伸。
 */
function paintTrainImage(c, th) {
  paintNodeThumb(c, th);
}
/** 按排布模型把一张卡画到 2D 上下文（canvas 烘焙用）。 */
function paintCardModel(c, L) {
  paintCardBg(c, L.style, L.W, L.H, { edge: L.edge, ci: L.style.__ci }, L.decor);
  // 插画默认裁在异形轮廓内，避免伸出折角 / 缺口；tab 参考图要求插画越出卡片
  if (L.thumb) {
    if (L.style.shape === 'train') {
      // 列车叠在卡片顶上：不裁剪（透明底），完整显示
      paintTrainImage(c, L.thumb);
    } else if (L.style.shape === 'tab' || L.style.shape === 'organic') {
      // tab 向上、organic 向右轻微越出：都不裁剪，保证图标完整
      paintNodeThumb(c, L.thumb);
    } else {
      c.save();
      nodeShapePath(c, L.style.shape, 1, 1, L.W - 2, L.H - 2, L.style.radius);
      c.clip();
      paintNodeThumb(c, L.thumb);
      c.restore();
    }
  }
  if (L.grip) paintGrip(c, L.grip.x, L.grip.cy);
  if (L.dot) circ(c, L.dot.x, L.dot.y, L.dot.r, L.dot.color, 1);
  if (L.poster) {
    const P = L.poster;
    if (P.eyebrow) {
      c.save();
      if ('letterSpacing' in c) c.letterSpacing = (P.eyebrow.letterSpacing || 0) + 'px';
      txt(c, P.eyebrow.text, P.eyebrow.x, P.eyebrow.y, P.eyebrow.size, P.eyebrow.color, 'bold', P.eyebrow.maxW, 0, 0.5);
      c.restore();
    }
    if (P.title) paintTitleLines(c, P.title.lines, P.title.x, P.title.firstY, P.title.lineH, P.title.size, P.title.color);
    if (P.desc) paintRowLines(c, P.desc.lines, P.desc.x, P.desc.firstY, P.desc.lineH, P.desc.size, P.desc.color);
    if (P.btn) {
      rr(c, P.btn.x, P.btn.y, P.btn.w, P.btn.h, P.btn.r, P.btn.bg, 1);
      txt(c, P.btn.text, P.btn.x + P.btn.w / 2, P.btn.y + P.btn.h / 2, P.btn.size, P.btn.color,
        'bold', P.btn.w - 12, 0.5, 0.5);
    }
    if (P.foot) {
      txt(c, P.foot.text, P.foot.x, P.foot.y, P.foot.size, P.foot.color, 'normal', P.foot.maxW, 0, 0.5);
    }
    return;
  }
  for (const t of L.texts) {
    if (t.weight === 'bold') paintTitleLines(c, t.lines, t.x, t.firstY, t.lineH, t.size, t.color);
    else paintRowLines(c, t.lines, t.x, t.firstY, t.lineH, t.size, t.color);
  }
  if (L.tag) {
    const tx = L.tag.x + L.tag.w / 2;
    const ty = L.tag.y + L.tag.h / 2;
    if (L.tag.plain) {
      // tab 凸起：只画分类文字（最大宽度超出时等比压缩，不画出凸起）
      txt(c, L.tag.text, L.tag.x, ty, L.tag.size, L.tag.color, 'bold', L.tag.maxW, 0, 0.5);
    } else {
      rr(c, L.tag.x, L.tag.y, L.tag.w, L.tag.h, L.tag.r, L.tag.bg, 0.92);
      // 白字 + 浅底时先描边，否则对比度不够
      if (L.tag.line != null) {
        c.save();
        c.font = `${L.tag.size}px "Microsoft YaHei","PingFang SC","Microsoft JhengHei",sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = L.tag.lineWidth;
        c.lineJoin = 'round';
        c.strokeStyle = col(L.tag.line, 1);
        c.strokeText(L.tag.text, tx, ty);
        c.restore();
      }
      txt(c, L.tag.text, tx, ty, L.tag.size, L.tag.color, 'normal', null, 0.5, 0.5);
    }
  }
}

/**
 * 某列卡片的逻辑宽度：「节点宽度」设置里按列存 { mode: 'head' | 'custom', value }，
 * head = 跟随该列列头胶囊实际宽度，custom = 输入值（两种模式都夹在 NODE_W_MIN..MAX）。
 * 没设置过时退回默认宽（所有卡片类型统一 250）。
 */
export function nodeCardWidth(ci) {
  const c = COLS[ci];
  if (!c) return NW;
  const base = baseCardWidth(c.type);
  const cfg = S.CTRL.nodeWidths && S.CTRL.nodeWidths[c.id != null ? String(c.id) : 'ci' + ci];
  if (cfg && cfg.mode === 'head') {
    const w = headCardWidth(ci);
    return w > 0 ? Math.min(NODE_W_MAX, Math.max(NODE_W_MIN, w)) : base;
  }
  const v = cfg && cfg.mode === 'custom' ? +cfg.value : NaN;
  if (v > 0) return Math.min(NODE_W_MAX, Math.max(NODE_W_MIN, v));
  // 列数据可直接给卡宽（设置面板的按列配置优先；两者都没有才用默认宽）
  const dataW = c.cardWidth != null ? +c.cardWidth : NaN;
  if (dataW > 0) return Math.min(NODE_W_MAX, Math.max(NODE_W_MIN, dataW));
  return base;
}

/** 节点卡片整体放大系数：宽高与内容（字号 / 图标 / 角标）一起等比放大 */
export const NODE_SCALE = 1.12;
/**
 * 节点纹理懒加载缓存上限（张）。
 *
 * 支持 10w 节点：启动时**不**再给每张卡片各烘一张离屏 canvas（10w 张会吃掉十几 GB），
 * 只对当前画到的可见节点按需烘焙，并用 LRU 淘汰旧图（每张约 300–700KB）。
 *
 * ⚠️ 缓存容量必须 ≥「任意一屏能画出的完整卡片数」，否则每帧都在淘汰 / 重烘
 * （500 节点全量展开时一屏可同时出现 60+ 张卡）。nodes.drawNodes 会按本值反推
 * LOD 阈值，保证同屏纹理数不超过容量的 80% —— 两处必须一起看。
 */
export const NODE_TEX_MAX = 256;
const NODE_TEX_ORDER = [];

/**
 * 同内容卡片纹理共享缓存：item 对象 → Map<变体 key, tex>。
 *
 * 卡片纹理只由「item 内容 + 列（主题色）+ 列宽高 + 右侧缩略图」决定。压测数据整列复用
 * 同一个 item 对象（缩略图按 ii 在 2 张间轮换），不共享时每张卡片各烘一张：
 * 拖动时每帧新进入视口的几十张卡都要同步重烘（3× 离屏画布 + 文字排版），
 * 100 万节点直接掉到个位数帧率。按变体 key 共享后整列只剩 1~2 张纹理，拖动只做 drawImage。
 *
 * 生命周期挂在底座纹理上（tex.__share，LRU 淘汰 / 重烘时一并移除），
 * 不会让「每个节点各一张、永不释放」的最坏情况出现。
 */
let NODE_TEX_SHARE = new WeakMap();

/** 某列某行的卡片逻辑尺寸（已含 NODE_SCALE，未乘 K）。 */
export function cardSize(ci, ii) {
  const c = COLS[ci];
  const item = c && c.items[ii];
  const w = c && c.cardW != null ? c.cardW : Math.round(nodeCardWidth(ci) * NODE_SCALE);
  // 同一 item 反复问尺寸（构建 / 重排 / 绘制）直接复用结果对象；压测整列共用一个 item 时，
  // 100 万次调用只剩个位数分配。调用方只读 w/h，共享对象安全。
  const useCache = item && typeof item === 'object';
  const ck = useCache ? cacheKeyOf(item) : null;
  if (useCache) {
    const hit = CARD_SIZE_CACHE.get(ck);
    if (hit && hit.ci === ci && hit.w === w) return hit.size;
  }
  const size = { w, h: Math.round(nodeCardHeight(ci, ii, item) * NODE_SCALE) };
  if (useCache) CARD_SIZE_CACHE.set(ck, { ci, w, size });
  return size;
}

/** 把一张卡片画到给定 2D 上下文（未放大；调用方负责 c.scale(NODE_SCALE)）。 */
function paintCard(ci, ii, c, W, H) {
  const L = nodeCardLayout(ci, ii, { W, H });
  if (!L) return;
  paintCardModel(c, L);
}

function dropNodeTex(key) {
  /*
   * ⚠️ 精灵上还缓存着 ns.tex（drawNodes 的「按需烘焙」快捷引用）。只删 S.TEX 的话，
   * 被 LRU 淘汰的画布仍被精灵强引用 → 内存不会释放，500+ 节点滚一遍就是几百 MB，
   * GC / 内存压力会让拖动越来越卡。淘汰时一并清掉，下次画到再按需重烘。
   * 纹理绘制时反向挂了 `tx.ns`（见 nodes.js drawOne / drawNodes），因此不需要
   * 全局 key→精灵 Map —— 10 万 / 100 万节点时那会多出上百万条索引，拖慢构建。
   */
  const tex = S.TEX[key];
  if (tex && tex.ns) tex.ns.tex = null;
  // 共享缓存同步移除：换肤 / 改宽高 / LRU 淘汰后 texFor 不能再返回旧图
  if (tex && tex.__share) {
    const sh = tex.__share;
    if (sh.map.get(sh.key) === tex) sh.map.delete(sh.key);
  }
  delete S.TEX[key];
  delete S.TEX[key + 'Hover'];
}

function rememberNodeTex(key) {
  NODE_TEX_ORDER.push(key);
  while (NODE_TEX_ORDER.length > NODE_TEX_MAX) dropNodeTex(NODE_TEX_ORDER.shift());
}

/** 只在内存里声明列宽（不烘纹理），列头对齐 / 布局用。 */
function syncColumnCardWidth(ci, column) {
  column.cardW = Math.round(nodeCardWidth(ci) * NODE_SCALE);
  return column.cardW;
}

/** 只烘当前这一张卡片（含 hover 预烘焙）。 */
function bakeNodeTexture(ci, ii) {
  const column = COLS[ci];
  const item = column && column.items[ii];
  if (!item) return null;
  const key = 'n' + ci + '_' + ii;
  const W = Math.round(nodeCardWidth(ci));
  const H = Math.round(nodeCardHeight(ci, ii, item));
  const tex = bake(key, Math.round(W * NODE_SCALE), Math.round(H * NODE_SCALE), (c) => {
    c.scale(NODE_SCALE, NODE_SCALE); // 按原尺寸绘制后整体放大，字号 / 圆角 / 角标一起变大
    paintCard(ci, ii, c, W, H);
  });
  rememberNodeTex(key);
  return tex;
}

/**
 * 运行期改某一列节点宽度后：只更新列宽并让该列纹理缓存失效，
 * 下次画到再按需重烘（不再一次重烘整列，10w 行也不卡）。
 */
export function rebuildColumnTextures(ci) {
  const column = COLS[ci];
  if (!column) return;
  const prefix = 'n' + ci + '_';
  syncColumnCardWidth(ci, column);
  Object.keys(S.TEX).forEach((key) => {
    if (key.indexOf(prefix) === 0) dropNodeTex(key);
  });
  for (let i = NODE_TEX_ORDER.length - 1; i >= 0; i--) {
    if (NODE_TEX_ORDER[i].indexOf(prefix) === 0) NODE_TEX_ORDER.splice(i, 1);
  }
  // 只扫该列（colSprites 按列保存，10 万 / 100 万节点时不必扫全表）
  const colList = (S.colSprites && S.colSprites[ci]) || S.nodeSprites;
  colList.forEach((ns) => {
    if (ns.ci !== ci) return;
    ns.tex = null;
    ns.cardW = column.cardW;
    ns.cardH = cardSize(ci, ns.ii).h;
  });
}

/**
 * 丢掉所有节点卡片纹理缓存（下次画到再按当前烘焙倍率重烘）。
 * 导出前调用：把 S.EXPORT_TEX_SCALE 抬到导出倍率后，已缓存的 3× 纹理要作废，
 * 否则小图里前几张会沿用旧分辨率、和后面的卡片清晰度不一致。
 */
export function invalidateNodeTextures() {
  Object.keys(S.TEX).forEach((key) => {
    if (/^n\d+_/.test(key)) dropNodeTex(key);
  });
  NODE_TEX_ORDER.length = 0;
}

export function buildTextures() {
  // 换肤 / 换数据：旧的节点卡片缓存全部失效（颜色、宽高都可能变），高度缓存一并清空
  resetCardHeightCache();
  Object.keys(S.TEX).forEach((key) => {
    if (/^n\d+_/.test(key)) dropNodeTex(key);
  });
  NODE_TEX_ORDER.length = 0;
  // 节点卡片不再全量烘焙：只同步每列卡片宽，纹理在 draw 时按需生成（见 texFor）
  COLS.forEach((column, ci) => syncColumnCardWidth(ci, column));
  /* 单圆心 */
  bake('core0', 118, 118, c => {
    // 圆心改为红色发光环形轨道：核心文字已移除，透明纹理仅作连线锚点
  });
  /* 整列车连贯纹理：车尾—4节中间车—车头 画在同一条长画布上；红带/窗带一笔画通，两端圆钝子弹头 */
  const LT = isLight();
  const TWN = CAR_N * 64;
  const THH = 36;
  /* 四套车型配色来自 theme/trainSkins.js（每套含 key：trainFull / trainGold / trainBlue / trainWhite） */
  const CV = v => (Array.isArray(v) ? (LT ? v[0] : v[1]) : v);

  function paintTrain(c, P) {
    const SILVER = CV(P.SILVER);
    const ROOF = CV(P.ROOF);
    const DARK = CV(P.DARK);
    const GLASS = CV(P.GLASS);
    const GLASS2 = CV(P.GLASS2);
    const BAND = P.BAND;
    const BELLY = P.BELLY;
    const BOGIE = CV(P.BOGIE);
    const STEEL = CV(P.STEEL);
    const W = TWN;
    // 1) 车身主体：锐利圆头子弹头——上缘提前平缓下折成修长楔形，鼻尖下压贴近轮轨，末端只留小圆角
    c.lineWidth = 1;
    c.strokeStyle = col(LT ? 0x6b7d8e : 0x5a6a7c, 0.9);
    c.fillStyle = col(SILVER);
    c.beginPath();
    c.moveTo(47, 10.8);
    c.lineTo(W - 47, 10.8);
    c.bezierCurveTo(W - 26, 11.6, W - 8.5, 20.0, W - 1.6, 27.4);
    c.bezierCurveTo(W - 0.7, 30.2, W - 4.2, 33.6, W - 15, 33.6);
    c.lineTo(W - 25, 31.5);
    c.lineTo(25, 31.5);
    c.lineTo(15, 33.6);
    c.bezierCurveTo(4.2, 33.6, 0.7, 30.2, 1.6, 27.4);
    c.bezierCurveTo(8.5, 20.0, 26, 11.6, 47, 10.8);
    c.closePath();
    c.fill();
    c.stroke();
    // 2) 深色车顶带（平直段；楔形鼻锥段交给驾驶窗深色风挡）
    c.fillStyle = col(ROOF, 1);
    c.fillRect(47, 10.8, W - 94, 2.6);
    // 3) 连贯黑窗带（贯通平直段）+ 窗格（避开两端驾驶窗）
    c.fillStyle = col(DARK, 0.97);
    c.fillRect(48, 13.4, W - 96, 5.4);
    for (let x = 52; x < W - 52; x += 6.4) {
      rr(c, x, 14, 3.9, 4.2, 0.5, GLASS, 1);
      rect(c, x + 0.5, 14.4, 2.9, 0.7, LT ? 0xa8c6da : 0x8899aa, 0.45);
    }
    // 4) 楔形鼻锥内大斜驾驶窗（沿上缘下探的深色风挡，与黑窗带衔接）
    c.fillStyle = col(GLASS2, 0.99);
    c.beginPath();
    c.moveTo(W - 50, 13.4);
    c.lineTo(W - 44, 13.4);
    c.bezierCurveTo(W - 28, 16.8, W - 12, 21.0, W - 8, 23.5);
    c.bezierCurveTo(W - 6.5, 24.0, W - 7.5, 25.0, W - 10.5, 24.9);
    c.bezierCurveTo(W - 17, 21.6, W - 32, 18.9, W - 48, 18.8);
    c.closePath();
    c.moveTo(50, 13.4);
    c.lineTo(44, 13.4);
    c.bezierCurveTo(28, 16.8, 12, 21.0, 8, 23.5);
    c.bezierCurveTo(6.5, 24.0, 7.5, 25.0, 10.5, 24.9);
    c.bezierCurveTo(17, 21.6, 32, 18.9, 48, 18.8);
    c.closePath();
    c.fill();
    // 5) 贯通红腰线（平直段，与红飘带无缝衔接）
    c.fillStyle = col(BAND, 0.92);
    c.fillRect(48, 22.7, W - 96, 1.8);
    // 6) 两端大红楔形飘带：从鼻端向后上方扬起收尖
    c.fillStyle = col(BAND, 1);
    c.beginPath();
    c.moveTo(W - 2.8, 26.0);
    c.quadraticCurveTo(W - 48, 20.0, W - 108, 22.6);
    c.quadraticCurveTo(W - 54, 24.5, W - 2.8, 26.0);
    c.closePath();
    c.moveTo(2.8, 26.0);
    c.quadraticCurveTo(48, 20.0, 108, 22.6);
    c.quadraticCurveTo(54, 24.5, 2.8, 26.0);
    c.closePath();
    c.fill();
    // 7) 底部深色导流罩（鼻端下探到 33.6 贴住轮轨，末端不越出鼻尖）
    c.fillStyle = col(BELLY, 1);
    c.beginPath();
    c.moveTo(8, 26);
    c.lineTo(W - 8, 26);
    c.lineTo(W - 0.8, 29.4);
    c.bezierCurveTo(W - 2, 32.3, W - 6, 33.6, W - 15, 33.6);
    c.lineTo(W - 25, 31.5);
    c.lineTo(25, 31.5);
    c.lineTo(15, 33.6);
    c.bezierCurveTo(6, 33.6, 2, 32.3, 0.8, 29.4);
    c.closePath();
    c.fill();
    // 8) 逐节转向架 + 三层轮对（整列均匀）
    for (let k = 0; k < CAR_N; k++) {
      rr(c, k * 64 + 9, 28.2, 16, 4.4, 1, BOGIE, 1);
      rr(c, k * 64 + 39, 28.2, 16, 4.4, 1, BOGIE, 1);
      [k * 64 + 14, k * 64 + 20, k * 64 + 44, k * 64 + 50].forEach(wx => {
        circ(c, wx, 31.9, 2.7, LT ? 0x3b4d68 : 0x121821, 1);
        circ(c, wx, 31.9, 1.75, LT ? 0x9fb2cb : 0x8b99a6, 1);
        circ(c, wx, 31.9, 0.78, LT ? 0x6f83a0 : 0x39434e, 1);
        circ(c, wx - 0.45, 31.5, 0.48, LT ? 0xe8f1fa : 0xd4dee7, 0.75);
      });
    }
    // 9) 受电弓（每节中间车厢，镜像对称）
    c.strokeStyle = col(STEEL, 0.9);
    c.lineWidth = 1;
    c.beginPath();
    const pant = (cx, m) => {
      const X = dx => (m ? W - (cx + dx) : cx + dx);
      c.moveTo(X(0), 11);
      c.lineTo(X(-4), 7.2);
      c.lineTo(X(8), 7.2);
      c.lineTo(X(4), 11);
      c.moveTo(X(-1), 8.8);
      c.lineTo(X(5), 8.8);
    };
    [96, 160].forEach(cx => {
      pant(cx, false);
      pant(cx, true);
    });
    c.stroke();
    // 10) 头灯/尾灯（锐利圆头鼻尖）
    circ(c, W - 3.2, 28.0, 1.0, 0xfff0c8, 0.95);
    circ(c, 3.2, 28.0, 1.0, 0xfff0c8, 0.95);
    // 11) 车厢关节折棚：相邻车厢之间留缝，非紧贴（金属车端 + 深色波纹风挡）
    for (let j = 1; j < CAR_N; j++) {
      const jx = j * 64;
      rect(c, jx - 2.6, 10.9, 5.2, 20.6, LT ? 0x243040 : 0x0b1018, 1);
      c.strokeStyle = col(LT ? 0x5b6d86 : 0x324154, 0.9);
      c.lineWidth = 0.7;
      c.beginPath();
      for (let yy = 12.2; yy < 30.8; yy += 2.4) {
        c.moveTo(jx - 2.2, yy);
        c.lineTo(jx + 2.2, yy);
      }
      c.stroke();
      rect(c, jx - 3.1, 10.9, 0.9, 20.6, LT ? 0xd9e4ef : 0x5c6a7c, 0.95);
      rect(c, jx + 2.2, 10.9, 0.9, 20.6, LT ? 0x93a5ba : 0x2a3543, 0.95);
    }
  }

  // 皮肤里的车型配色（浅/深两档；默认 light 即原四套）
  S.THEME.train.forEach((P) => {
    if (P && P.key) bake(P.key, TWN, THH, c => paintTrain(c, P));
  });
}

/**
 * 按列 / 行取节点纹理：命中缓存直接返回，否则只烘这一张（懒加载 + LRU）。
 * 10w 节点时启动不再预烘，画到哪几张就烘哪几张。
 */
/**
 * 节点卡片的 hover 纹理：首次悬停才烘焙。
 * 关键：**用矢量重绘**（paintCard 在 3×·1.05 的变换下绘制），而不是把基础位图放大 1.05 ——
 * 位图放大 5% 会让文字 / 描边 / 小圆点边缘发虚。带 40 张 LRU。
 */
const HOVER_ORDER = [];
const HOVER_MAX = 40;
export function hoverTexFor(key) {
  if (!key) return null;
  const hk = key + 'Hover';
  if (S.TEX[hk]) return S.TEX[hk];
  const m = /^n(\d+)_(\d+)$/.exec(key);
  if (!m) return null;
  const ci = +m[1];
  const ii = +m[2];
  const column = COLS[ci];
  const item = column && column.items[ii];
  if (!item) return null;
  const W = Math.round(nodeCardWidth(ci));
  const H = Math.round(nodeCardHeight(ci, ii, item));
  const w = Math.round(W * NODE_SCALE);
  const h = Math.round(H * NODE_SCALE);
  const P = 14;
  const hs = nodeTexScale(); // 与基础纹理同倍率
  const hw = w * 1.05;
  const hh = h * 1.05;
  // 先按 3×·1.05 矢量重绘一张卡（无 pad），再带阴影复制到 hover 画布
  const hi = document.createElement('canvas');
  hi.width = Math.round(hw * hs);
  hi.height = Math.round(hh * hs);
  const hic = hi.getContext('2d');
  hic.scale(hs * 1.05, hs * 1.05);
  hic.scale(NODE_SCALE, NODE_SCALE);
  paintCard(ci, ii, hic, W, H);
  const hc = document.createElement('canvas');
  hc.width = Math.round((hw + P * 2) * hs);
  hc.height = Math.round((hh + P * 2) * hs);
  const hctx = hc.getContext('2d');
  const OFF = 10000;
  hctx.shadowColor = 'rgba(14,36,72,0.5)';
  hctx.shadowBlur = 9 * hs;
  hctx.shadowOffsetY = OFF + 2 * hs;
  hctx.drawImage(hi, P * hs, P * hs - OFF);
  hctx.shadowColor = 'transparent';
  hctx.shadowBlur = 0;
  hctx.shadowOffsetY = 0;
  hctx.drawImage(hi, P * hs, P * hs);
  S.TEX[hk] = { canvas: hc, w: hw + P * 2, h: hh + P * 2, pad: P, key: hk };
  HOVER_ORDER.push(hk);
  while (HOVER_ORDER.length > HOVER_MAX) {
    const old = HOVER_ORDER.shift();
    delete S.TEX[old];
  }
  return S.TEX[hk];
}

/**
 * 该列是否存在「多个节点共用同一个 item 对象」。
 * 只在重复时启用纹理共享：真实数据每项都是不同对象，逐项建共享表会白白多出
 * 「每个 item 一个 Map」的开销（100 万项约上百 MB）。扫描前 64 项即可判定，
 * 整列复用一个对象 / 少量模板循环这两种情况都能覆盖。
 */
function itemsRepeated(c) {
  if (c.__itemsRepeated != null) return c.__itemsRepeated;
  const items = c.items;
  let flag = false;
  if (Array.isArray(items) && items.length > 1 && items[0] && typeof items[0] === 'object') {
    // 用缓存键判定：压测/皮肤节点各自唯一但共享同一模板（__tpl）→ 视为重复、可共享纹理
    const k0 = cacheKeyOf(items[0]);
    const lim = Math.min(items.length, 64);
    for (let k = 1; k < lim; k++) {
      if (cacheKeyOf(items[k]) === k0) { flag = true; break; }
    }
  }
  c.__itemsRepeated = flag;
  return flag;
}

export function texFor(ci, ii) {
  const key = 'n' + ci + '_' + ii;
  const hit = S.TEX[key];
  if (hit) return hit;
  const column = COLS[ci];
  const item = column && column.items[ii];
  if (!item) return null;
  /*
   * 同内容共享：item 对象 + 列宽高 + 缩略图 URL 相同 ⇒ 纹理逐像素一致。
   * 压测 / 大屏这类「整列复用一个 item」的数据，拖动时不再逐张同步重烘；
   * 没有重复 item 的列退化为原来的「画到才烘」。
   */
  let shareMap = null;
  let variant = '';
  if (typeof item === 'object' && itemsRepeated(column)) {
    const W = Math.round(nodeCardWidth(ci));
    const H = Math.round(nodeCardHeight(ci, ii, item));
    const thumb = nodeThumbOf(ci, ii, S.THEME && S.THEME.node, item) || '';
    variant = ci + '|' + W + '|' + H + '|' + thumb;
    const shareKey = cacheKeyOf(item); // __tpl → 同模板节点共享一张纹理
    shareMap = NODE_TEX_SHARE.get(shareKey);
    if (shareMap) {
      const shared = shareMap.get(variant);
      if (shared) return shared;
    } else {
      shareMap = new Map();
      NODE_TEX_SHARE.set(shareKey, shareMap);
    }
  }
  const tex = bakeNodeTexture(ci, ii);
  if (tex && shareMap) {
    shareMap.set(variant, tex);
    tex.__share = { map: shareMap, key: variant };
  }
  return tex;
}
