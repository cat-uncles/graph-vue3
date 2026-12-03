/**
 * SVG 字符串 → 位图（PNG / JPEG）的**自适应倍率**栅格化。
 *
 * 参考工程（湖南铁道课程图谱）的做法：整张图先做成一个 SVG，再 `SVG → <img> → canvas`
 * 按倍率栅格化；装不下时逐档降倍率（允许 < 1），**永远输出一张图、不分页**。
 * 长图因此不会再出现 -01/-02 多页 zip，也不会拼缝。
 *
 * ⚠️ SVG 当图片渲染时浏览器会拦外链资源；`sanitizeSvg` 会剔掉非 `data:` 的 `<image>`
 * （引擎侧已尽量把背景图 / 校徽内联成 data URL）。
 */

/**
 * 单张画布上限。
 *
 * 放到浏览器物理上限附近（单边 32767 / 2 亿像素），给 4x 留足空间；
 * 面积太大可能让 `toBlob` 失败，`svgToBlobAdaptive` 会自动往下试小倍率。
 */
const MAX_SIDE = 32767;
const MAX_PIXELS = 200e6;
/** 降档候选：请求倍率之后依次尝试 */
const SCALE_CANDIDATES = [12, 10, 8, 6, 5, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.35, 0.25, 0.18];

/**
 * 清掉 SVG 里不能 / 不该渲染的内容：
 *   - `<script>`、`<foreignObject>`（安全）
 *   - `on*` 事件属性（安全）
 *   - 非 `data:` / `#` 的 `<image>`（外链：SVG 当图片渲染时加载不到，还会污染 canvas）
 */
export function sanitizeSvg(svgText) {
  return String(svgText || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/<image\b[^>]*>/gi, tag => {
      const href = /(?:xlink:)?href\s*=\s*"([^"]*)"/i.exec(tag);
      const value = href ? href[1] : '';
      return /^(data:|#)/i.test(value) ? tag : '';
    });
}

/** SVG 文本 → 已加载（且解码完成）的 Image；Blob URL 加载完立即 revoke。 */
export function loadSvgImage(svgText) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    /* 同步解码：async 解码时部分浏览器会先画一版低分辨率预览，drawImage 拿到的就是糊的 */
    img.decoding = 'sync';
    img.onload = () => {
      const done = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      if (typeof img.decode === 'function') {
        img.decode().then(done, done);
      } else {
        done();
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG 渲染失败'));
    };
    img.src = url;
  });
}

/**
 * 分块渲染的瓦片边长（目标像素）。
 *
 * 超大 SVG 交给浏览器一次性栅格化时，部分浏览器会按内部上限降分辨率再拉伸（字糊），
 * 而且整张图只加载一次时大图解码也可能失败。改成「按 viewBox 切块，每块按 1:1 像素渲染」，
 * 每块都是小图、天然清晰，最后拼到同一张画布上。
 */
const TILE_PX = 4096;

/** 根 `<svg>` 换成指定 viewBox / 像素尺寸（用于分块）。 */
export function withViewBox(svgText, vx, vy, vw, vh, pxWidth, pxHeight) {
  return String(svgText).replace(/<svg\b([^>]*)>/i, (whole, attrs) => {
    const rest = attrs
      .replace(/\swidth\s*=\s*"[^"]*"/i, '')
      .replace(/\sheight\s*=\s*"[^"]*"/i, '')
      .replace(/\sviewBox\s*=\s*"[^"]*"/i, '');
    return `<svg${rest} width="${pxWidth}" height="${pxHeight}" viewBox="${vx} ${vy} ${vw} ${vh}">`;
  });
}

/**
 * 把根 `<svg>` 的 width/height 直接改写成**目标像素尺寸**（viewBox 保持逻辑坐标）。
 *
 * ⚠️ 这一步不能省：部分浏览器把 SVG 当图片时先按「固有尺寸」栅格化，再拉伸到
 * `drawImage` 的目标尺寸 —— 固有尺寸还是 1x 的话，2x/4x 导出只是把 1x 位图放大，
 * 字就是糊的。把固有尺寸直接写成目标像素，文字/线条按目标分辨率重新栅格化。
 */
function withPixelSize(svgText, pxWidth, pxHeight) {
  return String(svgText).replace(/<svg\b([^>]*)>/i, (whole, attrs) => {
    const rest = attrs
      .replace(/\swidth\s*=\s*"[^"]*"/i, '')
      .replace(/\sheight\s*=\s*"[^"]*"/i, '');
    return `<svg${rest} width="${pxWidth}" height="${pxHeight}">`;
  });
}

/** SVG → canvas（白底，指定倍率）。 */
export async function svgToCanvas(svgText, width, height, scale, onProgress) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const s = Math.max(0.01, Number(scale) || 1);
  const pxW = Math.max(1, Math.floor(w * s));
  const pxH = Math.max(1, Math.floor(h * s));
  const sanitized = sanitizeSvg(svgText);
  const canvas = document.createElement('canvas');
  canvas.width = pxW;
  canvas.height = pxH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('画布初始化失败');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  /*
   * 大图分块：每块按自己的 viewBox 以 1:1 像素渲染，避免「浏览器把整张大 SVG
   * 降采样后再拉伸」导致文字发糊。小图仍走一次性渲染（更快）。
   */
  const useTiles = Math.max(pxW, pxH) > TILE_PX;
  if (!useTiles) {
    const img = await loadSvgImage(withPixelSize(sanitized, pxW, pxH));
    ctx.drawImage(img, 0, 0, pxW, pxH);
  } else {
    const cols = Math.ceil(pxW / TILE_PX);
    const rows = Math.ceil(pxH / TILE_PX);
    const total = cols * rows;
    let done = 0;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const ox = col * TILE_PX;
        const oy = row * TILE_PX;
        const tw = Math.min(TILE_PX, pxW - ox);
        const th = Math.min(TILE_PX, pxH - oy);
        if (tw <= 0 || th <= 0) continue;
        /* viewBox 用逻辑坐标（世界 px），宽高用目标像素 */
        const img = await loadSvgImage(withViewBox(
          sanitized,
          ox / s, oy / s, tw / s, th / s,
          tw, th
        ));
        ctx.drawImage(img, ox, oy, tw, th);
        done += 1;
        if (typeof onProgress === 'function') onProgress(done, total);
      }
    }
  }
  try {
    ctx.getImageData(0, 0, 1, 1);
  } catch (e) {
    throw new Error('SVG 含跨域图片，无法导出');
  }
  return canvas;
}

/**
 * 倍率清单：请求倍率 + 参考档位，全部先夹到「单画布上限」内，从大到小去重。
 * 参考档位也不能超过请求倍率 —— 用户选了低清晰度（如 0.25x）时不能被降档候选「就高」。
 */
function scaleList(width, height, maxScale) {
  const capSide = MAX_SIDE / Math.max(width, height);
  const capPixels = Math.sqrt(MAX_PIXELS / Math.max(1, width * height));
  const cap = Math.min(capSide, capPixels);
  const requested = Number(maxScale);
  const limit = requested > 0 ? Math.min(cap, requested) : cap;
  const list = [];
  const push = value => {
    const v = Number(value);
    if (!Number.isFinite(v) || v <= 0) return;
    const rounded = Math.round(Math.min(v, limit) * 1000) / 1000;
    if (rounded > 0 && list.indexOf(rounded) < 0) list.push(rounded);
  };
  push(maxScale);
  SCALE_CANDIDATES.forEach(push);
  return list.sort((a, b) => b - a);
}

/**
 * SVG → 位图 Blob（自适应倍率）。
 *
 * @param {string} svgText
 * @param {number} width  SVG 逻辑宽（px）
 * @param {number} height SVG 逻辑高（px）
 * @param {{maxScale?:number, mime?:string, quality?:number, minBytes?:number}} [options]
 * @returns {Promise<{blob:Blob, scale:number, width:number, height:number}>}
 */
export async function svgToBlobAdaptive(svgText, width, height, options) {
  const opts = options || {};
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const mime = opts.mime || 'image/png';
  const maxScale = Math.min(16, Math.max(0.18, Number(opts.maxScale) || 4));
  const minBytes = opts.minBytes != null ? opts.minBytes : 1200;
  const scales = scaleList(w, h, maxScale);
  let lastError = null;
  /** 最小字节数只是「疑似空白图」的启发式；全部档位都偏小时，仍然返回最后一张有效图 */
  let lastBlob = null;
  for (let i = 0; i < scales.length; i += 1) {
    const scale = scales[i];
    try {
      const canvas = await svgToCanvas(svgText, w, h, scale, opts.onProgress);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, opts.quality));
      if (blob && blob.size >= minBytes) {
        return { blob, scale, width: canvas.width, height: canvas.height };
      }
      if (blob) lastBlob = { blob, scale, width: canvas.width, height: canvas.height };
    } catch (e) {
      lastError = e;
    }
  }
  if (lastBlob) return lastBlob;
  throw lastError || new Error('图片导出失败（画布尺寸过大）');
}

/** SVG → JPEG Blob（PDF 复用现有 buildGraphPdf，它只吃 JPEG）。 */
export function svgToJpegBlobAdaptive(svgText, width, height, options) {
  return svgToBlobAdaptive(svgText, width, height, Object.assign({
    mime: 'image/jpeg',
    quality: 0.92,
    minBytes: 800
  }, options || {}));
}
