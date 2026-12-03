/**
 * 图谱 → **Word（.docx）**。
 *
 * ───────────────────────────────────────────────────────────────
 * 为什么手写 OOXML 而不是引一个 docx 库
 * ───────────────────────────────────────────────────────────────
 *
 * 这里只需要「一张表」，而 `.docx` 本质就是一个 zip 里放几份 XML。
 * 用 `jszip`（XMind 导出已经依赖）拼出最小结构即可：
 *
 *     [Content_Types].xml
 *     _rels/.rels
 *     word/document.xml
 *
 * 省掉一个几百 KB 的第三方包，也不会把首屏做大 —— `jszip` 本身是懒加载的。
 *
 * ───────────────────────────────────────────────────────────────
 * 合并单元格
 * ───────────────────────────────────────────────────────────────
 *
 * 与 Excel 同一口径：**同一列、连续的同一个节点（按 id）纵向合并**。
 * Word 里用 `w:vMerge`：合并组第一格写 `w:val="restart"`，其余格写空 `<w:vMerge/>`。
 *
 * ⚠️ 不写标题 / 行列统计那类多余文字 —— 用户要的是「表」，不是一份带封面的文档。
 */
import { buildGraphRows } from './graph-excel.js';
function escapeXml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
const BORDER_XML = ['top', 'left', 'bottom', 'right']
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`)
    .join('');
/** 一个单元格（`header` = 蓝底白字，与 Excel 表头同一套观感） */
function cell(text, header, vMerge) {
    const shading = header
        ? '<w:shd w:val="clear" w:color="auto" w:fill="4472C4"/>'
        : '';
    const color = header ? '<w:color w:val="FFFFFF"/>' : '';
    const merge = vMerge === 'restart'
        ? '<w:vMerge w:val="restart"/>'
        : vMerge === 'continue'
            ? '<w:vMerge/>'
            : '';
    return ('<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>' +
        `<w:tcBorders>${BORDER_XML}</w:tcBorders>${shading}${merge}</w:tcPr>` +
        `<w:p><w:pPr><w:jc w:val="left"/>${color}${header ? '<w:b/>' : ''}</w:pPr>` +
        `<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p></w:tc>`);
}
/** 整张表（含纵向合并） */
function table(columns, rows, merges) {
    const grid = columns.map(() => '<w:gridCol w:w="2400"/>').join('');
    const headerRow = `<w:tr>${columns.map((label) => cell(label, true)).join('')}</w:tr>`;
    const bodyRows = rows
        .map((row, rowIndex) => `<w:tr>${row
        .map((value, columnIndex) => { var _a; return cell(value, false, (_a = merges[rowIndex]) === null || _a === void 0 ? void 0 : _a[columnIndex]); })
        .join('')}</w:tr>`)
        .join('');
    return ('<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>' +
        '<w:tblBorders>' +
        ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
            .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`)
            .join('') +
        '</w:tblBorders></w:tblPr>' +
        `<w:tblGrid>${grid}</w:tblGrid>` +
        headerRow +
        bodyRows +
        '</w:tbl>');
}
/**
 * 纵向合并标记 —— 与 Excel 的合并规则一致：
 * 同一列、连续的**同一个节点 id**（空值不参与合并）算一组。
 */
function computeMerges(rows, width) {
    var _a, _b, _c, _d;
    const merges = rows.map(() => new Array(width).fill(undefined));
    for (let column = 0; column < width; column += 1) {
        let start = 0;
        while (start < rows.length) {
            const id = (_b = (_a = rows[start][column]) === null || _a === void 0 ? void 0 : _a.id) !== null && _b !== void 0 ? _b : '';
            let end = start + 1;
            while (end < rows.length && ((_d = (_c = rows[end][column]) === null || _c === void 0 ? void 0 : _c.id) !== null && _d !== void 0 ? _d : '') === id)
                end += 1;
            if (id !== '' && end - start > 1) {
                merges[start][column] = 'restart';
                for (let row = start + 1; row < end; row += 1)
                    merges[row][column] = 'continue';
            }
            start = end;
        }
    }
    return merges;
}
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
const DOCUMENT_OPEN = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>`;
const DOCUMENT_CLOSE = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>';
/** 生成 .docx 的 Blob —— 宿主拿到后自己下载 */
export async function buildGraphWord(input) {
    const { columns, fieldColumns, rows, fieldValues } = buildGraphRows(input);
    /* 合并只算层级列 —— 属性列每行一格，不合并（与 Excel / 表格视图一致） */
    const merges = computeMerges(rows, columns.length);
    const documentXml = DOCUMENT_OPEN +
        table([
            ...columns.map((column) => column.label),
            ...fieldColumns.map((column) => column.label),
        ], rows.map((row, rowIndex) => [
            ...row.map((node) => { var _a; return (_a = node === null || node === void 0 ? void 0 : node.label) !== null && _a !== void 0 ? _a : ''; }),
            ...fieldValues[rowIndex],
        ]), merges) +
        DOCUMENT_CLOSE;
    /* 懒加载 —— 只有真点「导出 Word」才拉 jszip */
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('[Content_Types].xml', CONTENT_TYPES);
    zip.file('_rels/.rels', ROOT_RELS);
    zip.file('word/document.xml', documentXml);
    return zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
}
