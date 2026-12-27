/**
 * 触发浏览器下载 —— 导出产出的文件统一走这两个入口。
 *
 * ⚠️ 用 `<a download>` 而不是 `window.open`：后者会被拦截、也带不了文件名。
 * ⚠️ `URL.revokeObjectURL` 延后 1 秒：同步 revoke 在部分浏览器里会让下载直接失败。
 */
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** 纯文本下载（SVG 等）—— 内部包一层 Blob 再走 {@link downloadBlob} */
export function downloadText(text, filename, mime = 'image/svg+xml') {
    downloadBlob(new Blob([text], { type: mime }), filename);
}
