/**
 * 极简 .xlsx 读取：解析第一个工作表为二维字符串数组（浏览器 DOMParser）。
 * 兼容 inlineStr / sharedStrings / 数字与布尔单元格；空单元格按 r 属性列号补齐。
 */
import JSZip from 'jszip'

const colIndex = (ref) => {
  const m = /^([A-Z]+)/i.exec(String(ref || ''))
  if (!m) return 0
  let n = 0
  for (const ch of m[1].toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const xmlDoc = (text) => {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc && doc.documentElement) return doc
  }
  throw new Error('当前环境不支持解析 Excel 文件')
}

const elementsByLocal = (root, local) => {
  const out = []
  const all = root.getElementsByTagName ? root.getElementsByTagName('*') : []
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === local || all[i].nodeName === local) out.push(all[i])
  }
  return out
}
const textOfT = (node) => {
  const ts = elementsByLocal(node, 't')
  return ts.map((t) => t.textContent || '').join('')
}

const parseSharedStrings = (doc) => {
  if (!doc) return []
  return elementsByLocal(doc, 'si').map((si) => textOfT(si))
}

export async function readXlsxRows(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer)
  let sheetEntry = zip.file('xl/worksheets/sheet1.xml')
  if (!sheetEntry) {
    const names = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/[^/]+\.xml$/i.test(n)).sort()
    if (!names.length) throw new Error('Excel 文件中找不到工作表')
    sheetEntry = zip.file(names[0])
  }
  const sheetXml = await sheetEntry.async('string')
  const sharedEntry = zip.file('xl/sharedStrings.xml')
  const sharedXml = sharedEntry ? await sharedEntry.async('string') : ''
  const shared = sharedXml ? parseSharedStrings(xmlDoc(sharedXml)) : []
  const doc = xmlDoc(sheetXml)
  const rowEls = elementsByLocal(doc, 'row')
  const rows = []
  rowEls.forEach((rowEl) => {
    const rowIdxAttr = parseInt(rowEl.getAttribute('r') || '', 10)
    const cells = []
    let autoCol = 0
    const childNodes = rowEl.childNodes || []
    for (let i = 0; i < childNodes.length; i++) {
      const c = childNodes[i]
      if (!c || (c.localName !== 'c' && c.nodeName !== 'c')) continue
      const ref = c.getAttribute('r') || ''
      const ci = ref ? colIndex(ref) : autoCol
      autoCol = ci + 1
      const t = c.getAttribute('t') || ''
      let value = ''
      if (t === 'inlineStr') {
        const is = elementsByLocal(c, 'is')[0]
        value = is ? textOfT(is) : (c.textContent || '')
      } else if (t === 's') {
        const v = elementsByLocal(c, 'v')[0]
        const idx = v ? parseInt(v.textContent, 10) : -1
        value = idx >= 0 && idx < shared.length ? shared[idx] : ''
      } else if (t === 'str') {
        const v = elementsByLocal(c, 'v')[0]
        value = v ? v.textContent || '' : ''
      } else {
        const v = elementsByLocal(c, 'v')[0]
        value = v ? v.textContent || '' : ''
      }
      cells[ci] = value
    }
    for (let i = 0; i < cells.length; i++) if (cells[i] === undefined || cells[i] === null) cells[i] = ''
    rows[rowIdxAttr > 0 ? rowIdxAttr - 1 : rows.length] = cells
  })
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = []
  return rows
}
