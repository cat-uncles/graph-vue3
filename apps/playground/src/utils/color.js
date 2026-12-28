/** 颜色工具：把主题色阶整体施加透明度（支持 #rgb / #rrggbb / rgb() / rgba()），输出 rgba() 字符串 */
const parseColor = (color) => {
  const s = String(color == null ? '' : color).trim()
  if (!s) return null
  if (s.toLowerCase() === 'transparent') return [0, 0, 0, 0]
  const m = s.match(/^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i)
  if (m) {
    let a = 1
    if (m[4] != null) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])
    return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3]), Math.max(0, Math.min(1, a))]
  }
  if (s[0] === '#') {
    let h = s.slice(1)
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('')
    if ((h.length !== 6 && h.length !== 8) || !/^[0-9a-f]+$/i.test(h)) return null
    return [
      parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
      h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
    ]
  }
  return null
}

/** 给整套色阶施加透明度倍率；alpha >= 1 时原样返回 */
export const applyPaletteAlpha = (palette, alpha) => {
  if (!palette || typeof palette !== 'object') return palette
  const k = Math.max(0.05, Math.min(1, Number(alpha) || 1))
  if (k >= 1) return palette
  const out = {}
  Object.keys(palette).forEach((key) => {
    const c = parseColor(palette[key])
    if (!c) { out[key] = palette[key]; return }
    const a = Math.max(0, Math.min(1, c[3] * k))
    out[key] = `rgba(${c[0]},${c[1]},${c[2]},${+a.toFixed(3)})`
  })
  return out
}

/** 转成 #rrggbb（用于原生 <input type="color"> 回显） */
export const toHex6 = (color, fallback = '#84ccff') => {
  const c = parseColor(color)
  if (!c) return fallback
  return '#' + [c[0], c[1], c[2]].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')
}

/** 给颜色数组整体施加透明度倍率（如板块色阶 regionColorScale） */
export const applyColorsAlpha = (colors, alpha) => {
  if (!Array.isArray(colors)) return colors
  const k = Math.max(0.05, Math.min(1, Number(alpha) || 1))
  if (k >= 1) return colors
  return colors.map((c) => {
    const p = parseColor(c)
    if (!p) return c
    const a = Math.max(0, Math.min(1, p[3] * k))
    return `rgba(${p[0]},${p[1]},${p[2]},${+a.toFixed(3)})`
  })
}
