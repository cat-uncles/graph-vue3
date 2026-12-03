/**
 * 图谱 → **PDF**。
 *
 * ───────────────────────────────────────────────────────────────
 * 做法：把引擎出的 **JPEG 分页**一页一张嵌进 PDF
 * ───────────────────────────────────────────────────────────────
 *
 * PDF 里嵌图片最省事的是 **JPEG（DCTDecode）**：不用解 PNG、也不用重新压缩，
 * 把 JPEG 字节原样塞进 Image XObject 就行。所以：
 *
 *     1. 宿主用 `exportPngBlobPages(..., 'image/jpeg')` 让引擎**直接出 JPEG**
 *        （保留所选倍率、按 GPU 上限切页）
 *     2. 这里只读一下 JPEG 的宽高（SOF 段），拼出最小 PDF
 *
 * ⚠️ 早一版是「先出 PNG 再解码 + canvas 重压成 JPEG」：一张 3892×8192 在软件
 * 渲染下光压缩就要 5~6 秒，等于整份图多编码一遍 —— 已经去掉了。
 * ⚠️ 不加新依赖：PDF 结构固定，写出器不到 100 行。
 */
/** 从 JPEG 字节里读宽高（SOF0/1/2/3/5/6/7/9/10/11/13/14/15 段） */
function jpegSize(bytes) {
    let offset = 2; /* 跳过 SOI(FFD8) */
    while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) {
            offset += 1;
            continue;
        }
        const marker = bytes[offset + 1];
        /* 无长度字段的标记 */
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
            offset += 2;
            continue;
        }
        const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
        const isSof = marker >= 0xc0 &&
            marker <= 0xcf &&
            marker !== 0xc4 &&
            marker !== 0xc8 &&
            marker !== 0xcc;
        if (isSof) {
            const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
            const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
            return { width, height };
        }
        offset += 2 + length;
    }
    throw new Error('无法识别的 JPEG');
}
const encoder = new TextEncoder();
function ascii(text) {
    return encoder.encode(text);
}
function concat(chunks) {
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.length;
    }
    return out;
}
/**
 * 生成 PDF 的 Blob —— 宿主拿到后自己下载。
 *
 * @param pages 引擎出的 **JPEG** 分页（顺序即页序）
 */
export async function buildGraphPdf(pages) {
    if (pages.length === 0)
        throw new Error('没有可导出的内容');
    const images = [];
    for (const page of pages) {
        const bytes = new Uint8Array(await page.arrayBuffer());
        const { width, height } = jpegSize(bytes);
        images.push({ bytes, width, height });
    }
    /*
     * 对象编号：
     *     1     Catalog
     *     2     Pages
     *     3+    每页 3 个：Page / Contents / Image
     */
    const pageObjectIds = images.map((_, index) => 3 + index * 3);
    const chunks = [ascii('%PDF-1.4\n%âãÏÓ\n')];
    let length = chunks[0].length;
    const offsets = [];
    const pushObject = (id, body) => {
        while (offsets.length < id)
            offsets.push(0);
        offsets[id - 1] = length;
        const head = ascii(`${id} 0 obj\n`);
        const raw = typeof body === 'string' ? ascii(body) : body;
        const tail = ascii('\nendobj\n');
        chunks.push(head, raw, tail);
        length += head.length + raw.length + tail.length;
    };
    pushObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
    pushObject(2, `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${images.length} >>`);
    images.forEach((image, index) => {
        const pageId = pageObjectIds[index];
        const contentId = pageId + 1;
        const imageId = pageId + 2;
        const w = image.width;
        const h = image.height;
        pushObject(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] ` +
            `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
        const content = `q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`;
        pushObject(contentId, `<< /Length ${content.length} >>\nstream\n${content}endstream`);
        const imageHead = ascii(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} ` +
            `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`);
        const imageTail = ascii('\nendstream\nendobj\n');
        while (offsets.length < imageId)
            offsets.push(0);
        offsets[imageId - 1] = length;
        chunks.push(imageHead, image.bytes, imageTail);
        length += imageHead.length + image.bytes.length + imageTail.length;
    });
    const xrefOffset = length;
    const count = offsets.length + 1;
    let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
    for (const offset of offsets) {
        xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(ascii(xref));
    const bytes = concat(chunks);
    /* ⚠️ 复制到独立 ArrayBuffer —— BlobPart 不收 SharedArrayBuffer 视图 */
    const buffer = new ArrayBuffer(bytes.length);
    new Uint8Array(buffer).set(bytes);
    return new Blob([buffer], { type: 'application/pdf' });
}
