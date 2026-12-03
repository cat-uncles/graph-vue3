/**
 * PNG 导出的**落盘** —— 一张直接下 PNG；多张（长图 / 宽图放不下，引擎切了页）打成 zip。
 *
 * ⚠️ 现在收的是 **Blob**（引擎用异步 `toBlob` 出的），不再走 base64：
 * 几百 MB 的图「Blob → base64 → 再解码回 Blob」是白白多两次全量拷贝，
 * 也更容易把内存打爆。
 *
 * ⚠️ 打 zip 用 `JSZip`（与 XMind 导出同一个依赖），**懒加载**：只有真的多页时
 * 才去拉这个包。`compression: 'STORE'` —— PNG 已经压过了，再 deflate 一遍只是白烧 CPU。
 *
 * 文件名：
 *     单张   `logic-graph.png`
 *     多张   `logic-graph-01.png`、`logic-graph-02.png` … 收进 `logic-graph.zip`
 */
import { downloadBlob } from './download.js';
/**
 * 下载 PNG 页。
 *
 * @param pages    引擎给的 Blob 列表（1 张或多张）
 * @param filename 单张时用它（`.png`）；多张时同名换 `.zip`，里面按 `-01` 编号
 */
export async function downloadPngPages(pages, filename) {
    if (pages.length === 0)
        return { ok: false, pages: 0 };
    const pngName = /\.png$/i.test(filename) ? filename : `${filename}.png`;
    if (pages.length === 1) {
        downloadBlob(pages[0], pngName);
        return { ok: true, pages: 1 };
    }
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const base = pngName.replace(/\.png$/i, '');
    const width = String(pages.length).length;
    pages.forEach((blob, index) => {
        const no = String(index + 1).padStart(Math.max(2, width), '0');
        /* JSZip 的浏览器版直接收 Blob，内部读成 ArrayBuffer */
        zip.file(`${base}-${no}.png`, blob);
    });
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    downloadBlob(zipBlob, `${base}.zip`);
    return { ok: true, pages: pages.length };
}
