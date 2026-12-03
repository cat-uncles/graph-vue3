/**
 * **流式 PNG 编码**：不建「整张图」的大画布，按条带渲染 SVG → 转 RGB 扫描线 →
 * zlib 压缩 → 逐块写成 PNG 的 IDAT。
 *
 * 解决的问题：浏览器 canvas 单边上限 32767、面积也有实际内存限制，高倍率时单张
 * canvas 撑不住。流式编码只占「一个条带」的内存，输出尺寸只受 PNG 规范限制，
 * 因此可以做到几十倍分辨率 —— 代价是渲染/压缩要跑几分钟。
 *
 * 压缩后端：
 *   1) `CompressionStream('deflate')`（Chrome/Edge 80+，原生、流式，最快）；
 *   2) 没有它（老内核浏览器 / 360 兼容模式等）退回 **pako**（jszip 的依赖，两个应用
 *      的 node_modules 里都有），同步压缩，仍然可以出大图。
 *
 *   const out = await svgToPngStream(svg, w, h, { maxScale: 72, onProgress });
 *   // → { blob, scale, width, height } / null（取消）
 *
 * 只处理 PNG；PDF 仍走 svg-raster 的 canvas 路径（PDF 要 JPEG）。
 */
import { sanitizeSvg, withViewBox, loadSvgImage } from './svg-raster.js';

/** 输出边长上限（PNG 规范 2^31） */
const MAX_SIDE = 100000;
/** 总像素预算：32 亿像素（raw = 像素×3 字节，压缩后通常几百 MB，分钟级） */
const MAX_PIXELS = 3.2e9;

/**
 * 给定逻辑尺寸，返回 PNG 输出允许的最大倍率（受单边 / 总像素上限约束）。
 * 导出弹窗的「最高」档与 SVG 的声明尺寸都复用它，保证两种格式的上限口径一致。
 */
export function pngScaleCap(width, height) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  return Math.min(MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / Math.max(1, w * h)));
}
/** 单个渲染块：宽 16384 × 高 256（一块约 16MB RGBA），条带内横向拼接后写扫描线 */
const TILE_W = 16384;
const BAND_H = 256;

/* ---------- PNG 基础编码 ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function u32(n) {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
}

function chunk(type, data) {
  const typeBytes = new Uint8Array(type.length);
  for (let i = 0; i < type.length; i += 1) typeBytes[i] = type.charCodeAt(i);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const out = new Uint8Array(4 + body.length + 4);
  out.set(u32(data.length), 0);
  out.set(body, 4);
  out.set(u32(crc32(body)), 4 + body.length);
  return out;
}

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function ihdr(width, height) {
  const data = new Uint8Array(13);
  data.set(u32(width), 0);
  data.set(u32(height), 4);
  data[8] = 8;  // bit depth
  data[9] = 2;  // color type: truecolor RGB（背景已铺白，省 25% 体积）
  data[10] = 0; // compression
  data[11] = 0; // filter
  data[12] = 0; // interlace
  return chunk('IHDR', data);
}

function nextTick() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

/**
 * 压缩后端：统一的 write/finish/abort。
 *
 * ⚠️ PNG 的 IDAT 要的是 **zlib 格式**（RFC1950，带 2 字节头和 adler32）：
 *    `CompressionStream('deflate')` 恰好是 zlib；pako 默认（raw=false）也是 zlib。
 */
async function createCompressor() {
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    const readPromise = (async () => {
      const reader = cs.readable.getReader();
      const parts = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.length) parts.push(value);
      }
      return parts;
    })().catch(() => []);
    return {
      kind: 'native',
      write(bytes) {
        return writer.write(bytes);
      },
      async finish() {
        await writer.close();
        return readPromise;
      },
      async abort() {
        try { await writer.abort(); } catch (e) { /* ignore */ }
      }
    };
  }

  /* pako 兜底：同步压缩，最后一次性给出压缩结果 */
  const mod = await import('pako');
  const pako = mod.default || mod;
  const deflator = new pako.Deflate({ level: 6 });
  const parts = [];
  deflator.onData = piece => {
    if (piece && piece.length) parts.push(piece);
  };
  return {
    kind: 'pako',
    async write(bytes) {
      deflator.push(bytes, false);
      await nextTick();
    },
    async finish() {
      deflator.push(new Uint8Array(0), true);
      if (deflator.err) throw new Error('PNG 压缩失败（' + deflator.msg + '）');
      if (!parts.length && deflator.result && deflator.result.length) parts.push(deflator.result);
      return parts;
    },
    async abort() {
      /* pako 没有流式中断：直接丢弃 */
    }
  };
}

/** 把一块 SVG 条带渲染成 canvas（1:1 像素）。 */
async function renderTile(sanitized, scale, x0, y0, tw, th) {
  const img = await loadSvgImage(withViewBox(
    sanitized,
    x0 / scale, y0 / scale, tw / scale, th / scale,
    tw, th
  ));
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('画布初始化失败');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(img, 0, 0, tw, th);
  try {
    ctx.getImageData(0, 0, 1, 1);
  } catch (e) {
    throw new Error('SVG 含跨域图片，无法导出');
  }
  return ctx.getImageData(0, 0, tw, th).data;
}

/**
 * SVG → PNG（流式，突破单张 canvas 上限）。
 *
 * @param {string} svgText
 * @param {number} width  逻辑宽
 * @param {number} height 逻辑高
 * @param {{maxScale?:number, shouldCancel?:Function, onProgress?:Function}} [options]
 * @returns {Promise<{blob:Blob, scale:number, width:number, height:number}|null>} null = 取消
 */
export async function svgToPngStream(svgText, width, height, options) {
  const opts = options || {};
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const requested = Math.min(100, Math.max(0.18, Number(opts.maxScale) || 12));
  const shouldCancel = typeof opts.shouldCancel === 'function' ? opts.shouldCancel : null;
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  /* 允许调用方覆盖上限：逐节点批量里每张图内容小，按单张 3.2 亿像素会白烧几分钟 */
  const maxSide = Number(opts.maxSide) > 0 ? Number(opts.maxSide) : MAX_SIDE;
  const maxPixels = Number(opts.maxPixels) > 0 ? Number(opts.maxPixels) : MAX_PIXELS;
  const cap = Math.min(
    maxSide / Math.max(w, h),
    Math.sqrt(maxPixels / Math.max(1, w * h))
  );
  const scale = Math.max(0.01, Math.min(requested, cap));
  const pxW = Math.max(1, Math.round(w * scale));
  const pxH = Math.max(1, Math.round(h * scale));
  const sanitized = sanitizeSvg(svgText);

  const compressor = await createCompressor();
  const rowBytes = pxW * 3 + 1; // 每行：1 字节 filter(0) + RGB
  try {
    for (let y0 = 0; y0 < pxH; y0 += BAND_H) {
      if (shouldCancel && shouldCancel()) {
        await compressor.abort();
        return null;
      }
      const bandH = Math.min(BAND_H, pxH - y0);
      const tiles = [];
      for (let x0 = 0; x0 < pxW; x0 += TILE_W) {
        const tw = Math.min(TILE_W, pxW - x0);
        // eslint-disable-next-line no-await-in-loop
        const data = await renderTile(sanitized, scale, x0, y0, tw, bandH);
        tiles.push({ tw, data });
      }
      const band = new Uint8Array(rowBytes * bandH);
      let offset = 0;
      for (let row = 0; row < bandH; row += 1) {
        band[offset] = 0; // filter: None
        offset += 1;
        for (let t = 0; t < tiles.length; t += 1) {
          const tile = tiles[t];
          const d = tile.data;
          let index = row * tile.tw * 4;
          for (let x = 0; x < tile.tw; x += 1) {
            band[offset] = d[index];
            band[offset + 1] = d[index + 1];
            band[offset + 2] = d[index + 2];
            offset += 3;
            index += 4;
          }
        }
      }
      // eslint-disable-next-line no-await-in-loop
      await compressor.write(band);
      if (onProgress) onProgress(Math.min(pxH, y0 + bandH), pxH);
      // eslint-disable-next-line no-await-in-loop
      await nextTick();
    }
  } catch (e) {
    await compressor.abort();
    throw e;
  }

  const compressed = await compressor.finish();
  if (!compressed.length) throw new Error('PNG 压缩失败（压缩流未返回数据）');
  const parts = [PNG_SIGNATURE, ihdr(pxW, pxH)];
  /*
   * 压缩流最后可能一次吐出很大的 chunk；`chunk()` 会复制数据，直接整块包会瞬间
   * 占 2–3 倍内存。按 1MB 切片写多个 IDAT，峰值可控。
   */
  const SLICE = 1024 * 1024;
  for (let i = 0; i < compressed.length; i += 1) {
    const data = compressed[i];
    if (data.length <= SLICE) {
      parts.push(chunk('IDAT', data));
      continue;
    }
    for (let off = 0; off < data.length; off += SLICE) {
      parts.push(chunk('IDAT', data.subarray(off, Math.min(data.length, off + SLICE))));
    }
  }
  parts.push(chunk('IEND', new Uint8Array(0)));
  const blob = new Blob(parts, { type: 'image/png' });
  return { blob, scale, width: pxW, height: pxH, backend: compressor.kind };
}
