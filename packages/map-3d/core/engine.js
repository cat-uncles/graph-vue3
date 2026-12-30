/**
 * 通用动态 3D 地图引擎（软件 3D 渲染器，Canvas 2D，无需 WebGL）— 框架无关
 * - 数据驱动：支持任意省份 / 市州 / 区县地图与多级下钻，不绑定任何具体地区
 * - 真实立体几何（顶面 + 挤出侧墙），鼠标 360° 旋转 / 滚轮缩放 / 右键平移
 * - 配色读取 --td-brand-color-1..9（或 cfg.palette 覆盖），默认回退青绿色阶
 *
 * 用法（视图层封装见 @graph/map-3d 的 Vue 组件）：
 *   const engine = createRegionMap3D({ props: { mapLoader, points, ... }, handlers: { select, stats, ... } })
 *   await engine.mount(rootEl, canvasEl, labelLayerEl)
 *   engine.setOptions({ points: nextPoints }); await engine.rebuild()
 *   engine.unmount()
 */
import { PALETTE_KEYS, DEFAULT_PALETTE } from './palette.js';

export function createRegionMap3D(options = {}) {
  const handlers = options.handlers || {};
  const emit = (name, payload) => { const fn = handlers[name]; if (fn) fn(payload); };
  const cfg = {
    path: [],
    mapLoader: null,
    points: [],
    showRegionLabels: true,
    nameFormatter: null,
    markerUnitName: '双高院校',
    rotateMode: false,
    hiddenGroups: [],
    hoverFocus: false,
    palette: null,
    showPillars: true,
    showText: true,
    showPillarLabels: true,
    showMarkerLabels: true,
    showRippleLabels: true,
    showTooltip: true,
    liftOnHover: true,
    showBackground: true,
    showHex: true,
    showCompass: true,
    showEdgeGlow: true,
    sceneRain: false,
    sceneSnow: false,
    sceneWind: false,
    sceneSun: false,
    sceneCloud: false,
    sceneTech: false,
    sceneParticles: false,
    pillarStyle: 'beam',
    pillarLabelStyle: 'pill',
    pillarLabelColor: '',
    pillarLabelLight: '',
    regionLabelStyle: 'plain',
    markerLabelStyle: 'plain',
    rippleLabelStyle: 'plain',
    flyLineStyle: 'comet',
    markerStyle: '',
    rippleStyle: '',
    markerSize: 1,
    rippleSize: 1,
    pillarSize: 1,
    flyLineSize: 1,
    edgeGlowSize: 1,
    textSize: 1,
    textColor: '#ffffff',
    textStrokeColor: '',
    edgeGlowStyle: 'flow',
    backgroundStyle: 'hex',
    staticBackgroundStyle: 'none',
    compassStyle: 'hud',
    ringTextures: null,
    decorSize: 1,
    staticBgSize: null,
    dynamicBgSize: null,
    defaultPitch: 0.92,
    defaultYaw: 0,
    drillableAdcodes: null,
    drillableLevels: null,
    regionData: [],
    regionColorScale: null,
    mapGradient: true,
    mapGradientColors: null,
    innerWall: false,
    baseColor: '',
    showBase: false,
    baseOpacity: 1,
    mapRevealInstant: false,
    mapOnlyInstant: false,
    regionBorderColor: '',
    liftBorderColor: '',
    outerBorderWidth: 2.2,
    outerBorderColor: '',
    markers: [],
    flyLines: [],
    mapTexture: null,
    ...(options.props || {})
  };
  const setOptions = (patch) => { if (patch) Object.assign(cfg, patch); };
  // 轻量 ref：引擎内部沿用 .value 读写；视图层通过 handlers 同步自身响应式状态
  const makeRef = (v) => ({ value: v });
  const rootRef = makeRef(null);
  const canvasRef = makeRef(null);
  const labelLayerRef = makeRef(null);
  const tipElRef = makeRef(null);
  const tipBox = { w: 0, h: 0 };
  const panelSize = { w: 0, h: 0 };
  const loading = makeRef(false);
  const tip = makeRef({ show: false, x: 0, y: 0, title: '', lines: [], hint: '', items: [] });
  const hoverName = makeRef('');
  const setLoading = (v) => {
    if (loading.value === v) return;
    loading.value = v;
    if (handlers.loading) handlers.loading(v);
  };
  const setTip = (v) => {
    tip.value = v;
    if (handlers.tip) handlers.tip(v);
  };
/**
 * 数据契约：
 *   path: [{ adcode: '620000', name: '甘肃省' }] // 下钻栈，最后一项为当前地图；点击可下钻板块时通过 update:path 追加层级
 *   mapLoader(adcode) => Promise<{ geo: FeatureCollection, outline?: FeatureCollection } | null>
 *   points: [{ lng, lat, progress, label, name, isNat, tipLines, tipHint, payload }]
 * 视觉：真实立体几何（顶面 + 挤出侧墙），鼠标 360° 旋转 / 滚轮缩放 / 右键平移，配色读取 --td-brand-color-1..9
 */

const EXTENT = 116
const DEPTH = 5.4
// 板块名称精简：临夏回族自治州→临夏州、肃北蒙古族自治县→肃北县 等
const shortRegionName = (n) => String(n || '')
  .replace(/(回族自治州|藏族自治州|蒙古族自治州|哈萨克族自治州|自治州)$/, '州')
  .replace(/(?:蒙古族|哈萨克族|藏族|回族|东乡族|裕固族|保安族|撒拉族|土族|满族|彝族|苗族|侗族|布依族|土家族|壮族|瑶族|白族|傣族|黎族|畲族|水族|仡佬族|羌族|哈尼族|傈僳族|拉祜族|佤族|纳西族|景颇族|布朗族|普米族|阿昌族|怒族|基诺族|德昂族|独龙族)+自治县$/, '县')

const cssVar = (name, fallback) => {
  try {
    const el = rootRef.value || (typeof document !== 'undefined' ? document.documentElement : null)
    if (!el) return fallback
    return getComputedStyle(el).getPropertyValue(name).trim() || fallback
  } catch (e) { return fallback }
}
// 颜色解析：支持 #rgb / #rgba / #rrggbb / #rrggbbaa / rgb() / rgba()（逗号或空格 / alpha），返回 [r,g,b,a]
const parseCssColor = (color) => {
  const s = String(color == null ? '' : color).trim()
  if (!s) return null
  if (s.toLowerCase() === 'transparent') return [0, 0, 0, 0]
  const fn = s.match(/^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i)
  if (fn) {
    const ch = (v, max) => v.endsWith('%') ? (Math.max(0, Math.min(100, parseFloat(v))) / 100) * max : Math.max(0, Math.min(max, parseFloat(v)))
    const r = ch(fn[1], 255), g = ch(fn[2], 255), b = ch(fn[3], 255)
    let a = 1
    if (fn[4] != null) a = fn[4].endsWith('%') ? Math.max(0, Math.min(100, parseFloat(fn[4]))) / 100 : Math.max(0, Math.min(1, parseFloat(fn[4])))
    if (![r, g, b, a].every((v) => Number.isFinite(v))) return null
    return [Math.round(r), Math.round(g), Math.round(b), a]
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
const formatRgba = (r, g, b, a = 1) => {
  const R = Math.max(0, Math.min(255, Math.round(r)))
  const G = Math.max(0, Math.min(255, Math.round(g)))
  const B = Math.max(0, Math.min(255, Math.round(b)))
  const A = Math.max(0, Math.min(1, a))
  return A >= 0.999 ? `rgb(${R},${G},${B})` : `rgba(${R},${G},${B},${+A.toFixed(4)})`
}
// 将任意颜色统一为 rgb()/rgba() 字符串（保留透明度，Canvas 与 CSS 均可直接使用）
const normalizeCssColor = (color) => {
  const p = parseCssColor(color)
  return p ? formatRgba(p[0], p[1], p[2], p[3]) : String(color == null ? '' : color).trim()
}
const hexToRgb = (color) => parseCssColor(color) || [10, 122, 102, 1]
const mixRgb = (a, b, t) => {
  const A = hexToRgb(a), B = hexToRgb(b)
  const u = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0))
  return formatRgba(
    A[0] + (B[0] - A[0]) * u,
    A[1] + (B[1] - A[1]) * u,
    A[2] + (B[2] - A[2]) * u,
    A[3] + (B[3] - A[3]) * u
  )
}
const formatRegionName = (name) => (cfg.nameFormatter ? cfg.nameFormatter(name) : shortRegionName(name))
const curAdcode = () => String((cfg.path[cfg.path.length - 1] || {}).adcode || '')
const collectRings = (geometry) => {
  const polys = []
  if (!geometry) return polys
  if (geometry.type === 'Polygon') polys.push(geometry.coordinates)
  else if (geometry.type === 'MultiPolygon') geometry.coordinates.forEach((p) => polys.push(p))
  return polys
}
/* ---------- 板块视觉中心（面积质心；凹形板块质心落在外部时取内部离边界最远点） ---------- */
const ringSignedArea = (ring) => {
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return a / 2
}
const ringCentroid = (ring) => {
  let a = 0, cx = 0, cz = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[i + 1]
    const cr = x1 * z2 - x2 * z1
    a += cr; cx += (x1 + x2) * cr; cz += (z1 + z2) * cr
  }
  if (Math.abs(a) < 1e-6) return null
  return [cx / (3 * a), cz / (3 * a)]
}
const distToRing = (px, pz, ring) => {
  let best = Infinity
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[i + 1]
    const dx = x2 - x1, dz = z2 - z1
    const l2 = dx * dx + dz * dz || 1
    let t = ((px - x1) * dx + (pz - z1) * dz) / l2
    t = Math.max(0, Math.min(1, t))
    const d = Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t))
    if (d < best) best = d
  }
  return best
}
const shapeVisualCenter = (rings, ringBbox) => {
  let bi = 0, ba = -1
  rings.forEach((r, i) => { const a = Math.abs(ringSignedArea(r)); if (a > ba) { ba = a; bi = i } })
  const ring = rings[bi]
  const c = ringCentroid(ring)
  if (c && pointInPolyXZ(c[0], c[1], ring)) return c
  // 网格采样：取板块内部离边界最远的点，保证文字落在板块内且视觉居中
  const [minX, minZ, maxX, maxZ] = ringBbox[bi] || [0, 0, 0, 0]
  let best = null, bestD = -1
  const N = 12
  for (let ix = 1; ix < N; ix++) {
    for (let iz = 1; iz < N; iz++) {
      const px = minX + ((maxX - minX) * ix) / N
      const pz = minZ + ((maxZ - minZ) * iz) / N
      if (!pointInPolyXZ(px, pz, ring)) continue
      const d = distToRing(px, pz, ring)
      if (d > bestD) { bestD = d; best = [px, pz] }
    }
  }
  return best || [(minX + maxX) / 2, (minZ + maxZ) / 2]
}

const computeProject = (geo) => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  const walk = (c) => {
    if (typeof c[0] === 'number') { minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]); minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]); return }
    c.forEach(walk)
  }
  ;(geo.features || []).forEach((f) => walk(f.geometry?.coordinates || []))
  const midLng = (minX + maxX) / 2, midLat = (minY + maxY) / 2
  const cos = Math.cos((midLat * Math.PI) / 180)
  const spanX = Math.max(1e-6, (maxX - minX) * cos), spanY = Math.max(1e-6, maxY - minY)
  const k = EXTENT / Math.max(spanX, spanY)
  return (lng, lat) => [(lng - midLng) * cos * k, -(lat - midLat) * k]
}

/* ---------- 状态 ---------- */
let ctx = null, canvasEl = null, dpr = 1, W = 0, H = 0, animId = 0, ro = null
// 地面软阴影离屏画布：只保留轮廓外的阴影，避免板块淡化时露出深色填充
let shadowCanvas = null, shadowCtx = null, shadowCacheKey = ''
let wallShadeCache = null
let shapes = [], markersData = [], labelEls = [], particles = []
/* ---------- 场景特效种子（与地图同一 3D 空间：世界坐标经 proj() 投影，随视角旋转 / 倾斜 / 缩放） ---------- */
let sceneSeeds = null
const buildSceneSeeds = () => {
  const rnd = Math.random
  return {
    rain: Array.from({ length: 110 }, () => ({
      x: rnd() * 2.3 - 1.15, z: rnd() * 2.3 - 1.15, y0: rnd(),
      speed: 0.62 + rnd() * 0.42, len: 3.2 + rnd() * 2.8, w: 0.8 + rnd() * 0.8
    })),
    snow: Array.from({ length: 96 }, () => ({
      x: rnd() * 2.2 - 1.1, z: rnd() * 2.2 - 1.1, y0: rnd(),
      speed: 0.055 + rnd() * 0.085, size: 0.28 + rnd() * 0.5, ph: rnd() * 6.28,
      sw: 0.7 + rnd() * 0.8, sad: 0.022 + rnd() * 0.035, a: 0.55 + rnd() * 0.45
    })),
    wind: Array.from({ length: 16 }, () => ({
      x0: rnd(), y: 0.14 + rnd() * 0.5, z: rnd() * 1.8 - 0.9,
      len: 0.3 + rnd() * 0.42, speed: 0.42 + rnd() * 0.5, phase: rnd() * 6.28,
      curve: (rnd() * 2 - 1) * 0.12, rise: 0.03 + rnd() * 0.07
    })),
    tech: Array.from({ length: 12 }, (_, i) => ({
      a: (i / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.14,
      r: 1.12 + rnd() * 0.22, len: 5 + Math.floor(rnd() * 3),
      speed: 0.16 + rnd() * 0.18, offset: rnd(), size: 0.85 + rnd() * 0.5,
      glyphs: Array.from({ length: 12 }, () => String(Math.floor(rnd() * 2)))
    })),
    // 云团放在地图北侧上方（屏幕上方可见区域），高度适中：默认视角即可看到，旋转 / 倾斜时随世界一起变化
    cloud: Array.from({ length: 4 }, () => ({
      x0: rnd(), y: 0.12 + rnd() * 0.18, z: -(0.74 + rnd() * 0.2),
      speed: 0.014 + rnd() * 0.014, scale: 0.8 + rnd() * 0.5,
      puffs: Array.from({ length: 4 }, (_, k) => ({
        dx: (k - 1.5) * 0.1 + (rnd() - 0.5) * 0.04,
        dy: rnd() * 0.05,
        dz: (rnd() - 0.5) * 0.1,
        r: 0.11 + rnd() * 0.07
      }))
    })),
    rise: Array.from({ length: 48 }, () => ({
      x: 0, z: 0, phase: rnd(), speed: 0.28 + rnd() * 0.32, size: 0.22 + rnd() * 0.34,
      ph: rnd() * 6.28, sway: 0.5 + rnd() * 1.1, ready: false, lastPhase: 0
    }))
  }
}
/* 场景特效预渲染精灵：径向渐变等开销较大的绘制只做一次，每帧 drawImage 复用（避免逐帧创建渐变 / 多次填充造成卡顿） */
const SCENE_SPRITES = new Map()
const sceneSprite = (key, size, paint) => {
  let c = SCENE_SPRITES.get(key)
  if (c) return c
  if (typeof document === 'undefined') return null
  c = document.createElement('canvas')
  c.width = size; c.height = size
  const g = c.getContext('2d')
  if (!g) return null
  paint(g, size)
  SCENE_SPRITES.set(key, c)
  return c
}
const dotSprite = (key, stops) => sceneSprite(key, 64, (g, s) => {
  const h = s / 2
  const gr = g.createRadialGradient(h, h, 0, h, h, h)
  stops.forEach((st) => gr.addColorStop(st[0], st[1]))
  g.fillStyle = gr
  g.fillRect(0, 0, s, s)
})
const snowSprite = () => dotSprite('snow', [[0, 'rgba(255,255,255,1)'], [0.28, 'rgba(255,255,255,0.92)'], [0.55, 'rgba(255,255,255,0.34)'], [1, 'rgba(255,255,255,0)']])
const sunGlowSprite = () => dotSprite('sunGlow', [[0, 'rgba(255,224,140,0.6)'], [0.35, 'rgba(255,190,90,0.24)'], [1, 'rgba(255,170,60,0)']])
const sunDiscSprite = () => sceneSprite('sunDisc', 128, (g, s) => {
  const h = s / 2, r = h * 0.84
  const gr = g.createRadialGradient(h - r * 0.28, h - r * 0.3, r * 0.1, h, h, r)
  gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.55, '#ffe07a'); gr.addColorStop(1, '#ff9f3a')
  g.fillStyle = gr
  g.beginPath(); g.arc(h, h, r, 0, Math.PI * 2); g.fill()
  g.strokeStyle = 'rgba(255,236,170,0.85)'; g.lineWidth = Math.max(1, r * 0.05); g.stroke()
})
const cloudPuffSprite = (hi, lo) => sceneSprite('cloud|' + hi.join(',') + '|' + lo.join(','), 96, (g, s) => {
  const h = s / 2
  const gr = g.createRadialGradient(h, h * 0.72, h * 0.14, h, h, h)
  gr.addColorStop(0, formatRgba(hi[0], hi[1], hi[2], 0.68))
  gr.addColorStop(0.5, formatRgba(hi[0], hi[1], hi[2], 0.36))
  gr.addColorStop(0.8, formatRgba(lo[0], lo[1], lo[2], 0.16))
  gr.addColorStop(1, formatRgba(lo[0], lo[1], lo[2], 0))
  g.fillStyle = gr
  g.fillRect(0, 0, s, s)
})
const techGlowSprite = (bright) => dotSprite('techGlow|' + bright.join(','), [[0, formatRgba(bright[0], bright[1], bright[2], 0.45)], [1, formatRgba(bright[0], bright[1], bright[2], 0)]])
const riseSprite = (glow) => dotSprite('rise|' + glow.join(','), [[0, 'rgba(255,255,255,0.95)'], [0.22, formatRgba(glow[0], glow[1], glow[2], 0.8)], [0.5, formatRgba(glow[0], glow[1], glow[2], 0.24)], [1, formatRgba(glow[0], glow[1], glow[2], 0)]])
let outlineRings = [], outlineSign = [], outlineRadius = 62
let timelineBase = 0
// 切换地图 / 仅数据刷新时地图本体立即呈现（不从 0 淡入），避免旧地图 → 空白 → 新地图淡入的闪动
let mapRevealInstant = false
let mapOnlyInstant = false
let buildSeq = 0
let builtGeoKey = ''
let curMapAdcode = ''
let curMapName = ''
let yaw = 0, pitch = 0.92, zoom = 1, zoomPercent = 100, dragging = false, panning = false, downInfo = null
const LIFT_H = 4.2
// 交互动画时间轴：地图先出现 → 光柱依次生长 → 文字标签弹出
const MAP_T = 560
// 分层出场时间轴（严格串行）：地图完整出现 → 静态背景完成 → 环形样式完成 → 光柱 / 标记 / 标签 / 飞线等先出场 → 最后才是动态背景
const STATIC_START = MAP_T + 40, STATIC_T = 600
const COMPASS_START = STATIC_START + STATIC_T + 30, COMPASS_T = 560
const AFTER_RING = COMPASS_START + COMPASS_T
const BG_T = 360
const REGION_LABEL_START = MAP_T + 40
const PILLAR_START = AFTER_RING + 80, PILLAR_STAGGER = 20, PILLAR_DUR = 460
const LABEL_START = PILLAR_START + PILLAR_DUR, LABEL_STAGGER = 34, LABEL_DUR = 300
const POI_START = AFTER_RING + 140, POI_STAGGER = 70, POI_DUR = 420
const FLY_START = LABEL_START + 140, FLY_STAGGER = 90, FLY_DUR = 540
// 背景蜂窝（世界坐标，地面投影；细小蜂窝向外扩散 + 鼠标交互）
const HEX_R = 2.4
const HEX_GRID_R = 128
const HEX_BUCKETS = 10
const HEX_OX = [], HEX_OZ = []
for (let k = 0; k < 6; k++) {
  const a = Math.PI / 6 + (k * Math.PI) / 3
  HEX_OX.push(Math.cos(a)); HEX_OZ.push(Math.sin(a))
}
let hexCells = []
let hexPX = null, hexPY = null, hexLvl = null
const buildHexGrid = () => {
  hexCells = []
  const range = 36
  for (let q = -range; q <= range; q++) {
    for (let r = -range; r <= range; r++) {
      const x = HEX_R * Math.sqrt(3) * (q + r / 2)
      const z = HEX_R * 1.5 * r
      const d = Math.hypot(x, z)
      if (d > HEX_GRID_R) continue
      hexCells.push({ x, z, d })
    }
  }
  hexPX = new Float32Array(hexCells.length * 6)
  hexPY = new Float32Array(hexCells.length * 6)
  hexLvl = new Int8Array(hexCells.length)
}
buildHexGrid()
let hoverMarker = null, hoverRaf = 0, lastT = 0, frameCount = 0
let transStart = 0, projK = 1, enTrans = false
let pal = {}
const view = { cx: 0, cy: 0, scale: 4 }


// 光柱标签配色（按分组 / 自定义颜色 / 主题色动态计算，供创建与主题切换时复用）
const labelColorsOf = (m) => {
  const labelColor = cfg.pillarLabelColor || m.color || (m.isNat ? pal.c9 : pal.c8)
  const labelLight = cfg.pillarLabelLight || (cfg.pillarLabelColor ? mixRgb(cfg.pillarLabelColor, '#ffffff', 0.55) : (m.color ? (m.colorLight || mixRgb(labelColor, '#ffffff', 0.55)) : (m.isNat ? pal.c7 : pal.c3)))
  return { labelColor, labelLight }
}
const readPalette = () => {
  wallShadeCache = null
  RING_TINT_CACHE.clear()
  const overrides = cfg.palette && typeof cfg.palette === 'object' ? cfg.palette : {}
  const rootEl = rootRef.value
  // 先移除上次写入根节点的内联主题变量，确保未传 palette 时能读取到宿主最新的 --td-brand-color-*
  if (rootEl && rootEl.style) {
    for (let i = 0; i < PALETTE_KEYS.length; i++) rootEl.style.removeProperty('--td-brand-color-' + PALETTE_KEYS[i].slice(1))
  }
  pal = {}
  for (let i = 0; i < PALETTE_KEYS.length; i++) {
    const key = PALETTE_KEYS[i]
    const n = key.slice(1)
    const raw = (overrides[key] && String(overrides[key])) || cssVar('--td-brand-color-' + n, DEFAULT_PALETTE[key])
    // 支持带透明度的主题色（rgba() / #rrggbbaa / #rgba / transparent），统一归一化为 rgb()/rgba()
    pal[key] = normalizeCssColor(raw)
  }
  // 主题色同步到根节点 CSS 变量：组件内 DOM（背景网格 / 提示框 / 加载态 / 标签等）随 palette 与主题切换动态更新
  if (rootEl && rootEl.style) {
    for (let i = 0; i < PALETTE_KEYS.length; i++) {
      const key = PALETTE_KEYS[i]
      rootEl.style.setProperty('--td-brand-color-' + key.slice(1), pal[key])
    }
  }
  // 已有柱状图标签按新主题重算分组颜色（未自定义颜色时跟随主题）
  for (let i = 0; i < labelEls.length; i++) {
    const lb = labelEls[i]
    if (!lb || !lb.el) continue
    const { labelColor, labelLight } = labelColorsOf(lb.m)
    lb.el.style.setProperty('--label-color', labelColor)
    lb.el.style.setProperty('--label-light', labelLight)
  }
}


const pointInsideShapes = (x, z) => {
  for (let si = 0; si < shapes.length; si++) {
    const rings = shapes[si].rings
    for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(x, z, rings[ri])) return true
  }
  return false
}
// 光柱去重叠：同一地点 / 相距很近的光柱围绕簇心散开成圈；每个光柱只允许落在其原本所属的板块内，绝不越界到相邻板块
const shapeRingsOf = (x, z) => {
  for (let si = 0; si < shapes.length; si++) {
    const rings = shapes[si].rings
    for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(x, z, rings[ri])) return rings
  }
  return null
}
const inRings = (x, z, rings) => {
  if (!rings) return true
  for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(x, z, rings[ri])) return true
  return false
}
const spreadMarkers = (list) => {
  const n = list.length
  if (n < 2) return
  const CLUSTER_D = 4.6 // 世界坐标距离阈值（约 27 屏幕像素）
  const used = new Array(n).fill(false)
  for (let i = 0; i < n; i++) {
    if (used[i]) continue
    const group = [i]
    used[i] = true
    for (let q = 0; q < group.length; q++) {
      const a = list[group[q]]
      for (let j = 0; j < n; j++) {
        if (used[j]) continue
        if (Math.hypot(list[j].ox - a.ox, list[j].oz - a.oz) < CLUSTER_D) { used[j] = true; group.push(j) }
      }
    }
    if (group.length < 2) continue
    let ax = 0, az = 0
    group.forEach((idx) => { ax += list[idx].ox; az += list[idx].oz })
    ax /= group.length; az /= group.length
    const R = Math.min(5.2, Math.max(2.2, 0.75 * group.length))
    const placed = []
    // 按离簇心距离稳定排序后依次择优放置
    group.forEach((idx, k) => {
      const m = list[idx]
      const own = shapeRingsOf(m.ox, m.oz)
      const baseAng = -Math.PI / 2 + (k * Math.PI * 2) / group.length
      let best = null, bestScore = -Infinity
      const radii = [R, R * 0.84, R * 0.68, R * 0.52, R * 0.38, R * 0.25]
      const offsets = [0, 0.32, -0.32, 0.64, -0.64, 0.96, -0.96, 1.28, -1.28]
      for (let ri = 0; ri < radii.length; ri++) {
        const rr = radii[ri]
        for (let oi = 0; oi < offsets.length; oi++) {
          const ang = baseAng + offsets[oi]
          const tx = ax + Math.cos(ang) * rr, tz = az + Math.sin(ang) * rr
          // 必须在原所属板块内
          if (!inRings(tx, tz, own)) continue
          let minD = 4.2
          for (let pi = 0; pi < placed.length; pi++) {
            const dd = Math.hypot(placed[pi][0] - tx, placed[pi][1] - tz)
            if (dd < minD) minD = dd
          }
          const score = minD + (rr / R) * 1.2 - oi * 0.03
          if (score > bestScore) { bestScore = score; best = [tx, tz] }
        }
      }
      if (best) { m.x = best[0]; m.z = best[1] }
      // 找不到板块内候选点时保持原坐标（原坐标一定在所属板块内）
      placed.push([m.x, m.z])
    })
  }
}
let allMarkers = []
let allPois = []
let poiData = []
let allFlyLines = []
let hoverPoi = null
let projectFn = null
let pulseMaskCanvas = null
let pulseMaskCtx = null
let ringCanvas = null
let ringCtx = null
let staticBgCanvas = null, staticBgCtx = null, staticBgKey = ''
const RING_TINT_CACHE = new Map()
let poiTimelineBase = 0
let flyTimelineBase = 0
// 图片资源缓存（图片标记 / 材质贴图）：加载完成后由持续重绘的帧循环自动生效
const IMAGE_CACHE = new Map()
const loadImageEntry = (src) => {
  if (!src || typeof Image === 'undefined') return null
  let rec = IMAGE_CACHE.get(src)
  if (rec) return rec
  rec = { img: new Image(), ready: false, failed: false }
  if (/^https?:/i.test(src)) rec.img.crossOrigin = 'anonymous'
  rec.img.onload = () => { rec.ready = true }
  rec.img.onerror = () => { rec.failed = true }
  rec.img.src = src
  IMAGE_CACHE.set(src, rec)
  return rec
}
// 环形贴图着色缓存（ThreeMaps rotationBorder 贴图为白色，按当前主题色着色）
const getTintedRing = (src, colorCss) => {
  if (!src || typeof document === 'undefined') return null
  const rec = loadImageEntry(src)
  if (!rec || !rec.ready || !rec.img.naturalWidth) return null
  const key = src + '|' + colorCss
  let hit = RING_TINT_CACHE.get(key)
  if (hit) return hit
  const size = 1024
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const c = cv.getContext('2d')
  if (!c) return null
  c.drawImage(rec.img, 0, 0, size, size)
  // 量测有效像素包围盒：用于统一环半径比例与旋转中心，避免旋转时偏心 / 比例不一致
  let span = 0.9, cx = 0.5, cy = 0.5
  try {
    const data = c.getImageData(0, 0, size, size).data
    let minX = size, minY = size, maxX = -1, maxY = -1
    const step = 2
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        if (data[(y * size + x) * 4 + 3] > 12) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX > minX && maxY > minY) {
      span = Math.max(0.1, Math.max((maxX - minX + step) / size, (maxY - minY + step) / size))
      cx = (minX + maxX + step) / (2 * size)
      cy = (minY + maxY + step) / (2 * size)
    }
  } catch (e) { /* 旧环境忽略量测，使用默认比例 */ }
  c.globalCompositeOperation = 'source-in'
  c.fillStyle = colorCss
  c.fillRect(0, 0, size, size)
  hit = { canvas: cv, span, cx, cy }
  RING_TINT_CACHE.set(key, hit)
  return hit
}
// 图片标记默认图钉（用于 markerStyle='image' 且数据未提供 image 时，颜色跟随当前标记色）
const markerFallbackSrc = (colorCss) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="80" viewBox="0 0 64 80">' +
  '<path d="M32 3C16.5 3 4 15.2 4 30.4 4 50.5 32 77 32 77s28-26.5 28-46.6C60 15.2 47.5 3 32 3z" fill="' + colorCss + '" stroke="#ffffff" stroke-width="3"/>' +
  '<circle cx="32" cy="29" r="13" fill="#ffffff"/><circle cx="32" cy="29" r="6" fill="' + colorCss + '"/></svg>'
)
const isHiddenByGroup = (m, hidden) => {
  if (!hidden.length) return false
  // 自定义分组（group）优先；兼容旧的双高分组 national / provincial
  if (m.group) return hidden.includes(m.group)
  if (m.isNat != null) return (m.isNat && hidden.includes('national')) || (!m.isNat && hidden.includes('provincial'))
  return false
}
// 按图例隐藏分组重建光柱、标记与标签层（不重建地图本体）
const buildMarkerLayer = (resetAnim) => {
  const hidden = cfg.hiddenGroups || []
  markersData = allMarkers.filter((m) => !isHiddenByGroup(m, hidden))
  poiData = allPois.filter((m) => !isHiddenByGroup(m, hidden))
  if (resetAnim) markersData.forEach((m) => { m._grow = 0 })
  else markersData.forEach((m) => { m._grow = 1 })
  // 仅在需要显示柱状图文字时才创建 DOM 标签（大数据量下隐藏标签时零 DOM 开销）
  const needPillarLabels = !!(cfg.showPillars && cfg.showText && cfg.showPillarLabels)
  if (labelLayerRef.value && needPillarLabels) {
    labelLayerRef.value.innerHTML = ''
    labelEls = markersData.map((m) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'c3-label c3-label--' + (cfg.pillarLabelStyle || 'pill') + (m.isNat ? ' is-nat' : '')
      // 标签按分组颜色区分（无自定义颜色时回退主题色）
      const { labelColor, labelLight } = labelColorsOf(m)
      el.style.setProperty('--label-color', labelColor)
      el.style.setProperty('--label-light', labelLight)
      el.innerHTML = `<span class="c3-nm">${m.label}</span><em>${m.progress}%</em>`
      el.addEventListener('click', (ev) => { ev.stopPropagation(); emit('select', m.payload) })
      labelLayerRef.value.appendChild(el)
      el.style.opacity = '0'
      el.style.transformOrigin = '0 0'
      el.style.display = 'none'
      return { el, m, w: 0, h: 0, lastX: NaN, lastY: NaN, lastDisp: 'none', lastOp: 0, lastSc: 0.84 }
    })
  } else {
    if (labelLayerRef.value) labelLayerRef.value.innerHTML = ''
    labelEls = []
  }
  if (!resetAnim && ctx) {
    updateLabels(true, performance.now() - timelineBase)
    drawFrame(performance.now(), true)
  }
}

const insideCurrentShapes = (x, z) => {
  if (!shapes.length) return true
  for (let si = 0; si < shapes.length; si++) {
    const rings = shapes[si].rings
    for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(x, z, rings[ri])) return true
  }
  return false
}
// 点位所属板块名称（聚焦模式：只保留当前板块的光柱 / 标记 / 扩散点 / 飞线）
const regionOwnerName = (x, z) => {
  for (let si = 0; si < shapes.length; si++) {
    const rings = shapes[si].rings
    for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(x, z, rings[ri])) return shapes[si].name
  }
  return ''
}
const parseLngLat = (p) => {
  if (Array.isArray(p)) return [Number(p[0]), Number(p[1])]
  const o = p || {}
  return [Number(o.lng ?? o.longitude ?? 0), Number(o.lat ?? o.latitude ?? 0)]
}
/* ---------- 坐标缺失兜底：未传经纬度时仍需在地图上正常显示 ---------- */
// 读取数据项坐标：支持 lng/lat、longitude/latitude、value:[lng,lat,...]；未传 / 非数字 / [0,0] 视为缺失返回 null
const readCoord = (p) => {
  const s = p || {}
  if (Array.isArray(s.value) && s.value.length >= 2) {
    const lng = Number(s.value[0]), lat = Number(s.value[1])
    if (Number.isFinite(lng) && Number.isFinite(lat) && !(lng === 0 && lat === 0)) return [lng, lat]
  }
  const rawLng = s.lng ?? s.longitude
  const rawLat = s.lat ?? s.latitude
  if (rawLng != null && rawLng !== '' && rawLat != null && rawLat !== '') {
    const lng = Number(rawLng), lat = Number(rawLat)
    if (Number.isFinite(lng) && Number.isFinite(lat) && !(lng === 0 && lat === 0)) return [lng, lat]
  }
  return null
}
const readPointCoord = (v) => {
  if (Array.isArray(v)) {
    if (v.length < 2) return null
    const lng = Number(v[0]), lat = Number(v[1])
    return Number.isFinite(lng) && Number.isFinite(lat) && !(lng === 0 && lat === 0) ? [lng, lat] : null
  }
  if (v && typeof v === 'object') return readCoord(v)
  return null
}
const shapeCoreName = (n) => String(n || '').replace(/(特别行政区|自治州|自治县|地区|省|市|区|县|盟)$/g, '')
// 按数据项里的 adcode / 区域名 / 名称匹配所属板块；匹配不到时按序号轮流分配
const pickFallbackShape = (src, index) => {
  if (!shapes.length) return null
  const o = src || {}
  const keys = [o.adcode, o.regionAdcode, o.region, o.regionName, o.shapeName, o.city, o.area]
    .filter((v) => v != null && v !== '').map(String)
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], kc = shapeCoreName(k)
    for (let si = 0; si < shapes.length; si++) {
      const sh = shapes[si]
      if (String(sh.adcode) === k || sh.rawName === k || sh.name === k || (kc && shapeCoreName(sh.rawName) === kc)) return sh
    }
  }
  const texts = [o.name, o.label, o.tipTitle, o.city, o.area].filter(Boolean).map(String)
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i], tc = shapeCoreName(t)
    for (let si = 0; si < shapes.length; si++) {
      const sh = shapes[si]
      const rc = shapeCoreName(sh.rawName), sc = shapeCoreName(sh.name)
      if ((rc && (t.includes(rc) || tc.includes(rc) || rc.includes(tc))) || (sc && (t.includes(sc) || tc.includes(sc) || sc.includes(tc)))) return sh
    }
  }
  return shapes[Math.abs(index) % shapes.length]
}
// 在板块内取兜底位置：以板块视觉中心为基准，按序号做小范围环形错位（仍保证落在板块多边形内）
const fallbackPosInShape = (sh, index) => {
  if (!sh) return [0, 0]
  const cx = isFinite(sh.lx) ? sh.lx : sh.cx
  const cz = isFinite(sh.lz) ? sh.lz : sh.cz
  const ang = Math.abs(index) * 2.399963
  const rad = 3.4 + (Math.abs(index) % 4) * 1.25
  const tx = cx + Math.cos(ang) * rad, tz = cz + Math.sin(ang) * rad
  const inside = (x, z) => sh.rings.some((ring) => pointInPolyXZ(x, z, ring))
  return inside(tx, tz) ? [tx, tz] : [cx, cz]
}
const fallbackWorldPos = (src, index, forceShapeIndex = false) => {
  const sh = forceShapeIndex
    ? (shapes.length ? shapes[Math.abs(index) % shapes.length] : null)
    : pickFallbackShape(src, index)
  return fallbackPosInShape(sh, index)
}
// 标记点 / 图片标记 / 扩散点（独立重建，不触发地图与柱状图重新出场）
const rebuildPois = (redraw = false) => {
  if (!projectFn) { allPois = []; poiData = []; return }
  const rawPois = Array.isArray(cfg.markers) ? cfg.markers : []
  const mappedPois = rawPois.map((p, i) => {
    const src = p || {}
    const coord = readCoord(src)
    let x, z
    if (coord) { [x, z] = projectFn(coord[0], coord[1]) }
    else { [x, z] = fallbackWorldPos(src, i) }
    const type = src.type === 'image' || src.type === 'ripple' ? src.type : 'dot'
    const label = src.label || src.name || ''
    return {
      id: `poi-${i}`, x, z, type,
      image: src.image || src.icon || src.url || '',
      color: src.color ? String(src.color) : '',
      size: src.size != null ? src.size : 0,
      duration: src.duration != null ? Number(src.duration) : 0,
      label,
      group: src.group != null ? String(src.group) : '',
      tipTitle: src.name || src.tipTitle || label,
      tipLines: Array.isArray(src.tipLines) ? src.tipLines : (src.tipLine ? [src.tipLine] : []),
      tipHint: src.tipHint || '点击查看详情',
      payload: src.payload !== undefined ? src.payload : src,
      style: src.style ? String(src.style) : '',
      order: i,
      phase: i * 0.37,
      _w: 0, _h: 0, _r: 0, _appear: 0
    }
  })
  allPois = shapes.length ? mappedPois.filter((m) => insideCurrentShapes(m.x, m.z)) : mappedPois
  // 记录每个标记 / 扩散点所属的板块名称（聚焦模式下用于只保留当前板块的标记）
  allPois.forEach((m) => { m.ownerName = regionOwnerName(m.x, m.z) })
  const hidden = cfg.hiddenGroups || []
  poiData = allPois.filter((m) => !isHiddenByGroup(m, hidden))
  if (redraw && ctx) { poiTimelineBase = performance.now(); drawFrame(performance.now(), true) }
}
// 轨迹飞线（两端都落在当前地图内才绘制；坐标换算到当前地图投影）
const rebuildFlyLines = (redraw = false, resetAnim = true) => {
  if (!projectFn) { allFlyLines = []; return }
  const rawLines = Array.isArray(cfg.flyLines) ? cfg.flyLines : []
  const mappedLines = rawLines.map((p, i) => {
    const src = p || {}
    const pt = (v, offset) => {
      const c = readPointCoord(v)
      if (c) return projectFn(c[0], c[1])
      // 缺少端点坐标时：按序号轮流分配到当前地图板块视觉中心，保证飞线仍可绘制
      return fallbackWorldPos(src, i + offset, true)
    }
    const [x1, z1] = pt(src.from, 0)
    const [x2, z2] = pt(src.to, 1)
    const dist = Math.hypot(x2 - x1, z2 - z1)
    return {
      id: `line-${i}`, x1, z1, x2, z2,
      height: src.height != null ? Number(src.height) : Math.max(8, Math.min(32, dist * 0.3)),
      color: src.color ? String(src.color) : '',
      width: src.width != null ? Number(src.width) : 0,
      speed: src.speed != null ? Number(src.speed) : 0.28,
      tail: src.tail != null ? Number(src.tail) : 0.24,
      phase: src.phase != null ? Number(src.phase) : i * 0.17,
      payload: src.payload !== undefined ? src.payload : src,
      style: src.style ? String(src.style) : '',
      group: src.group != null ? String(src.group) : '',
      order: i
    }
  })
  allFlyLines = shapes.length ? mappedLines.filter((l) => insideCurrentShapes(l.x1, l.z1) && insideCurrentShapes(l.x2, l.z2)) : mappedLines
  // 记录飞线两端所属板块名称（聚焦模式下保留与当前板块相关的飞线）
  allFlyLines.forEach((l) => { l.ownerA = regionOwnerName(l.x1, l.z1); l.ownerB = regionOwnerName(l.x2, l.z2) })
  const hidden = cfg.hiddenGroups || []
  allFlyLines = allFlyLines.filter((l) => !isHiddenByGroup(l, hidden))
  if (redraw && ctx) { if (resetAnim) flyTimelineBase = performance.now(); drawFrame(performance.now(), true) }
}

// 板块数据着色：按 adcode / 名称匹配数据，数值自动映射色阶；也可直接指定 color
const applyRegionData = () => {
  const list = Array.isArray(cfg.regionData) ? cfg.regionData : []
  const byAdcode = new Map(), byName = new Map()
  list.forEach((d) => {
    if (!d) return
    if (d.adcode != null && d.adcode !== '') byAdcode.set(String(d.adcode), d)
    if (d.name) byName.set(String(d.name), d)
  })
  let minV = Infinity, maxV = -Infinity
  shapes.forEach((sh) => {
    const d = byAdcode.get(String(sh.adcode)) || byName.get(sh.rawName) || byName.get(sh.name) || null
    sh._dataItem = d
    sh._colorOverride = d && d.color ? String(d.color) : ''
    const v = d && d.value != null ? Number(d.value) : NaN
    sh._value = isFinite(v) ? v : NaN
    if (isFinite(v)) {
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
  })
  shapes.forEach((sh) => {
    if (isFinite(sh._value)) sh._t = maxV > minV ? (sh._value - minV) / (maxV - minV) : 0.5
    else sh._t = sh._colorOverride ? 0.5 : -1
  })
}

const buildAll = async () => {
  // 切换 / 下钻地图前先收起悬停提示与悬停态，避免 tooltip 残留在旧地图上
  clearHover()
  const cur = cfg.path[cfg.path.length - 1] || {}
  const geoKey = String(cur.adcode || '')
  const regeo = !builtGeoKey || geoKey !== builtGeoKey
  const hadPrevGeo = !!builtGeoKey
  const seq = ++buildSeq
  // loading 状态仅在 showLoading=true 时由遮罩展示（默认不显示，旧地图保留到新地图加载完成）
  setLoading(true)
  readPalette()
  const mapData = await cfg.mapLoader(geoKey)
  if (seq !== buildSeq || !alive) return
  setLoading(false)
  if (!mapData || !mapData.geo) return
  curMapAdcode = geoKey
  curMapName = cur.name || ''
  const geo = mapData.geo
  const outlineGeo = mapData.outline || null
  const project = computeProject(geo)
  // 统一外轮廓：作为一整块底座绘制，补齐各板块简化边界的接缝（可传入单要素轮廓或与 geo 相同的多要素数据）
  outlineRings = []; outlineSign = []
  let maxR = 0
  if (outlineGeo) {
    ;(outlineGeo.features || []).forEach((of) => {
      collectRings(of?.geometry).forEach((poly) => poly.forEach((ring) => {
        if (ring.length < 4) return
        const pts = ring.map(([lng, lat]) => project(lng, lat))
        let area = 0
        for (let i = 0; i < pts.length - 1; i++) {
          area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]
          const rr = Math.hypot(pts[i][0], pts[i][1])
          if (rr > maxR) maxR = rr
        }
        outlineRings.push(pts); outlineSign.push(area >= 0 ? 1 : -1)
      }))
    })
  }
  outlineRadius = maxR > 10 ? maxR : 62
  shapes = []
  const features = geo.features || []
  // 统计相邻板块共享边（同一条边界被两个板块各引用一次），共享边不生成侧墙 → 整体像一整块
  const edgeKey = (a, b) => {
    const ka = a[0].toFixed(4) + ',' + a[1].toFixed(4)
    const kb = b[0].toFixed(4) + ',' + b[1].toFixed(4)
    return ka < kb ? ka + '|' + kb : kb + '|' + ka
  }
  const edgeCount = new Map()
  features.forEach((f) => {
    collectRings(f.geometry).forEach((poly) => poly.forEach((ring) => {
      for (let i = 0; i < ring.length - 1; i++) {
        const k = edgeKey(ring[i], ring[i + 1])
        edgeCount.set(k, (edgeCount.get(k) || 0) + 1)
      }
    }))
  })
  features.forEach((f, idx) => {
    const name = f.properties?.name || ''
    const polys = collectRings(f.geometry)
    const rings = [], extFlags = [], areaSign = [], ringBbox = []
    polys.forEach((poly) => poly.forEach((ring) => {
      if (ring.length < 4) return
      const pts = ring.map(([lng, lat]) => project(lng, lat))
      const flags = new Array(ring.length - 1)
      for (let i = 0; i < ring.length - 1; i++) flags[i] = (edgeCount.get(edgeKey(ring[i], ring[i + 1])) || 0) <= 1
      let area = 0, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]
        const [x, z] = pts[i]
        if (x < minX) minX = x; if (x > maxX) maxX = x
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
      }
      rings.push(pts); extFlags.push(flags); areaSign.push(area >= 0 ? 1 : -1)
      ringBbox.push([minX, minZ, maxX, maxZ])
    }))
    if (!rings.length) return
    let cx = 0, cz = 0, n = 0
    rings.forEach((r) => r.forEach(([x, z], i) => { if (i < r.length - 1) { cx += x; cz += z; n++ } }))
    cx /= n || 1; cz /= n || 1
    // 板块名称标注位置：优先使用要素自带的 center / centroid（保证落在板块内），否则用质心
    const rawName = f.properties?.name || ''
    const adcode = f.properties?.adcode != null ? String(f.properties.adcode) : ''
    const bb = ringBbox.reduce((acc, b) => [Math.min(acc[0], b[0]), Math.min(acc[1], b[1]), Math.max(acc[2], b[2]), Math.max(acc[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity])
    // 地图名称居中于板块视觉中心（不用行政中心点）
    const [lx, lz] = shapeVisualCenter(rings, ringBbox)
    shapes.push({ name: formatRegionName(rawName), rawName, adcode, level: f.properties?.level || '', rings, extFlags, areaSign, ringBbox, bbox: bb, cx, cz, lx, lz, idx, lift: 0, focus: 0 })
  })
  // 相邻板块边界即使折点不完全一致（简化程度不同），也通过「外法线偏移采样点落入邻块」判定为内部接缝
  const hitOtherShape = (mx, mz, self) => {
    for (const other of shapes) {
      if (other === self) continue
      const ob = other.bbox
      if (mx < ob[0] || mx > ob[2] || mz < ob[1] || mz > ob[3]) continue
      for (let k = 0; k < other.rings.length; k++) {
        const rb = other.ringBbox[k]
        if (mx < rb[0] || mx > rb[2] || mz < rb[1] || mz > rb[3]) continue
        if (pointInPolyXZ(mx, mz, other.rings[k])) return true
      }
    }
    return false
  }
  shapes.forEach((sh) => {
    sh.rings.forEach((ring, ri) => {
      const flags = sh.extFlags[ri]
      const sgn = sh.areaSign[ri]
      for (let i = 0; i < ring.length - 1; i++) {
        if (!flags[i]) continue
        const a = ring[i], b = ring[i + 1]
        const dx = b[0] - a[0], dz = b[1] - a[1]
        const len = Math.hypot(dx, dz) || 1
        const nx = (sgn * dz) / len, nz = (-sgn * dx) / len
        const mx = (a[0] + b[0]) / 2 + nx * 0.9, mz = (a[1] + b[1]) / 2 + nz * 0.9
        if (hitOtherShape(mx, mz, sh)) flags[i] = false
      }
    })
  })
  applyRegionData()
  const mapped = cfg.points.map((p, i) => {
    let prog = 0
    if (Array.isArray(p.value)) prog = Number(p.value[2] ?? p.progress ?? 0)
    else prog = Number(p.progress ?? 0)
    const coord = readCoord(p)
    let x, z
    if (coord) { [x, z] = project(coord[0], coord[1]) }
    else { [x, z] = fallbackWorldPos(p, i) } // 未传 / 无效经纬度：按板块匹配或序号兜底到板块内，仍正常显示
    const isNat = p.isNat != null ? !!p.isNat : (p.national != null ? !!p.national : p.type === '国家级')
    const pg = Math.max(0, Math.min(100, prog))
    const label = p.label || p.short || p.shortName || p.name || ''
    const group = p.group != null ? String(p.group) : ''
    const color = p.color ? String(p.color) : ''
    const colorLight = p.colorLight ? String(p.colorLight) : (color ? mixRgb(color, '#ffffff', 0.55) : '')
    return {
      id: i, x, z, ox: x, oz: z, isNat, group, color, colorLight, progress: Math.round(pg), phase: i * 0.55, label,
      payload: p.payload !== undefined ? p.payload : p,
      tipTitle: p.name || label,
      tipLines: Array.isArray(p.tipLines) ? p.tipLines : (p.tipLine ? [p.tipLine] : []),
      tipHint: p.tipHint || '点击查看详情'
    }
  })
  projectFn = project
  // 仅保留落在当前地图板块内的光柱（多级下钻时自动过滤掉不在当前区县内的院校）
  allMarkers = shapes.length ? mapped.filter((m) => insideCurrentShapes(m.x, m.z)) : mapped
  rebuildPois()
  rebuildFlyLines()
  // 预计算：完全落在地图板块内部的蜂窝无需绘制（会被地图遮挡），进一步降低每帧绘制量
  for (let ci = 0; ci < hexCells.length; ci++) {
    const c = hexCells[ci]
    let inside = false
    if (shapes.length) {
      outerHex: for (let si = 0; si < shapes.length; si++) {
        const bb = shapes[si].bbox
        if (c.x < bb[0] || c.x > bb[2] || c.z < bb[1] || c.z > bb[3]) continue
        const rings = shapes[si].rings
        let allIn = true
        for (let k = 0; k < 6; k++) {
          const px = c.x + HEX_OX[k] * HEX_R * 0.9, pz = c.z + HEX_OZ[k] * HEX_R * 0.9
          let ptIn = false
          for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(px, pz, rings[ri])) { ptIn = true; break }
          if (!ptIn) { allIn = false; break }
        }
        if (allIn) { inside = true; break outerHex }
      }
    }
    c.inMap = inside
  }
  fitVersion++
  spreadMarkers(allMarkers)
  // 记录每个光柱原本所属的板块名称（聚焦模式下用于只保留当前板块的光柱）
  allMarkers.forEach((m) => {
    let owner = ''
    outerOwner: for (let si = 0; si < shapes.length; si++) {
      const rings = shapes[si].rings
      for (let ri = 0; ri < rings.length; ri++) if (pointInPolyXZ(m.ox, m.oz, rings[ri])) { owner = shapes[si].name; break outerOwner }
    }
    m.ownerName = owner
  })
  const natCnt = allMarkers.filter((m) => m.isNat).length
  const groupCounts = {}
  allMarkers.forEach((m) => {
    const gk = m.group || (m.isNat ? 'national' : 'provincial')
    groupCounts[gk] = (groupCounts[gk] || 0) + 1
  })
  emit('stats', { total: allMarkers.length, national: natCnt, provincial: allMarkers.length - natCnt, groups: groupCounts })
  buildMarkerLayer(true)
  const now = performance.now()
  if (regeo) {
    // 首次进入 / 下钻切换地图：重置视角；仅「切换地图」（下钻 / 返回 / 切换区域）时带一点平滑缩放过渡，首次打开直接呈现不闪
    yaw = Number(cfg.defaultYaw) || 0
    pitch = Math.max(0.22, Math.min(1.42, Number(cfg.defaultPitch) || 0.92))
    zoom = 1; zoomPercent = 100
    particles = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.4, ph: Math.random() * 6.28 }))
    fitView()
    transStart = now
    enTrans = hadPrevGeo
    projK = hadPrevGeo ? 0.86 : 1
    if (labelLayerRef.value) { labelLayerRef.value.style.opacity = '1'; labelLayerRef.value.style.transformOrigin = '50% 55%' }
    builtGeoKey = geoKey
    emit('zoom-change', zoomPercent)
  }
  // 出场时间轴：默认严格串行（地图淡入 → 静态背景 → 环形样式 → 板块文字 / 光柱 → 标记点 / 扩散点 → 标签 → 轨迹飞线 → 动态背景）
  // cfg.mapRevealInstant=true：快速入场（跳过前奏，地图/背景立即呈现，光柱/标签/飞线快速依次出场）
  // cfg.mapOnlyInstant=true：纯地图快入场（仅地图本体无淡入立即出现，其余图层仍按顺序依次入场）
  mapRevealInstant = !!cfg.mapRevealInstant
  mapOnlyInstant = !!cfg.mapOnlyInstant
  if (mapRevealInstant) {
    timelineBase = now - AFTER_RING
    poiTimelineBase = now - AFTER_RING
    flyTimelineBase = now - AFTER_RING
  } else {
    timelineBase = now
    poiTimelineBase = 0
    flyTimelineBase = 0
  }
  markersData.forEach((m) => { m._grow = 0 })
  if (rootRef.value) rootRef.value.dataset.schools = String(cfg.points.length)
}

/* ---------- 3D 变换（正交投影 + 绕 Y 轴 yaw + 绕 X 轴 pitch） ---------- */
// 预计算三角值（每帧 / 每次视角变化同步一次，避免逐点重复计算）
let rCy = 1, rSy = 0, rCp = 1, rSp = 0
const syncRot = () => {
  rCy = Math.cos(yaw); rSy = Math.sin(yaw)
  rCp = Math.cos(pitch); rSp = Math.sin(pitch)
}
const transform = (x, y, z) => {
  const x1 = x * rCy - z * rSy
  const z1 = x * rSy + z * rCy
  return [x1, y * rCp - z1 * rSp, y * rSp + z1 * rCp]
}
const proj = (x, y, z) => {
  const x1 = x * rCy - z * rSy
  const z1 = x * rSy + z * rCy
  const y2 = y * rCp - z1 * rSp
  const z2 = y * rSp + z1 * rCp
  const s = view.scale * projK
  return {
    x: W / 2 + (view.cx - W / 2) * projK + x1 * s,
    y: H / 2 + (view.cy - H / 2) * projK - y2 * s,
    z: z2
  }
}
let fitVersion = 0
let fitCache = { key: '', minX: 0, maxX: 0, minY: 0, maxY: 0 }
const fitView = () => {
  if (!W || !H) return
  syncRot()
  const key = fitVersion + '|' + yaw.toFixed(4) + '|' + pitch.toFixed(4)
  if (fitCache.key !== key) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (let si = 0; si < shapes.length; si++) {
      const rings = shapes[si].rings
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri]
        for (let i = 0; i < ring.length; i++) {
          const x = ring[i][0], z = ring[i][1]
          const x1 = x * rCy - z * rSy
          const z1 = x * rSy + z * rCy
          if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1
          let y2 = -z1 * rSp
          if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2
          y2 = DEPTH * rCp - z1 * rSp
          if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2
        }
      }
    }
    if (!isFinite(minX)) { minX = -60; maxX = 60; minY = -40; maxY = 40 }
    fitCache = { key, minX, maxX, minY, maxY }
  }
  const { minX, maxX, minY, maxY } = fitCache
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY)
  const s = Math.min((W * 0.9) / bw, (H * 0.78) / bh) * zoom
  view.scale = s
  view.cx = W / 2 - ((minX + maxX) / 2) * s
  // 整体略微上移，为底部水面倒影预留展示空间
  view.cy = H / 2 + ((minY + maxY) / 2) * s - H * 0.03
}
const readUiScale = () => {
  try {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'))
    return isFinite(v) && v > 0 ? v : 1
  } catch { return 1 }
}
const resize = () => {
  const el = rootRef.value
  if (!el || !canvasEl) return
  const nw = el.clientWidth, nh = el.clientHeight
  // 尺寸暂为 0（隐藏 / 布局切换瞬间）时保留原画布，避免地图闪没
  if (!nw || !nh || nw < 4 || nh < 4) return
  W = nw; H = nh
  panelSize.w = W; panelSize.h = H
  if (handlers.resize) handlers.resize({ w: W, h: H })
  // 根元素 zoom 缩放后画布会被等比放大，按 ui-scale 提高绘制分辨率保持清晰（交互 / 缩放全程保持高清不降分辨率）
  dpr = Math.min(3, (window.devicePixelRatio || 1) * readUiScale())
  const bw = Math.max(1, Math.round(W * dpr)), bh = Math.max(1, Math.round(H * dpr))
  if (canvasEl.width !== bw || canvasEl.height !== bh) {
    canvasEl.width = bw
    canvasEl.height = bh
    canvasEl.style.width = W + 'px'
    canvasEl.style.height = H + 'px'
  }
  fitView()
  // 尺寸变化后立即同步重绘，不等下一个节流帧（避免调分辨率 / 缩放窗口时地图短暂空白再出现）
  if (ctx) drawFrame(performance.now(), true)
}

const screenRings = new Map() // shape -> projected top rings (for picking)
const pointInPolyXZ = (px, pz, pts) => {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1]
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi)) inside = !inside
  }
  return inside
}
// 光柱底座高度：所在板块被悬停抬起时同步抬起
const markerBaseY = (x, z) => {
  for (const sh of shapes) {
    if (sh.lift <= 0.01) continue
    for (const ring of sh.rings) if (pointInPolyXZ(x, z, ring)) return DEPTH + sh.lift * LIFT_H
  }
  return DEPTH
}
// 光柱高度按「屏幕像素」自适应：不同层级地图（省 / 市 / 区县）比例尺不同，但光柱视觉高度一致不再变小
// 光柱高度使用固定世界高度（各层级地图归一化后比例一致），随地图缩放 / 拖动一起变化
const markerWorldH = (m) => 23 + Math.max(0, Math.min(100, m.progress)) * 0.22

const drawFrame = (t, immediate = false) => {
  if (!immediate) animId = requestAnimationFrame(drawFrame)
  if (!ctx || !canvasEl) return
  if (!immediate && t - lastT < 15) return
  lastT = t
  frameCount++
  const sec = t / 1000
  const pillarScale = Math.max(0.2, Math.min(5, Number(cfg.pillarSize) || 1))
  const flyScale = Math.max(0.2, Math.min(5, Number(cfg.flyLineSize) || 1))
  const edgeScale = Math.max(0.2, Math.min(5, Number(cfg.edgeGlowSize) || 1))
  const textScale = Math.max(0.3, Math.min(4, Number(cfg.textSize) || 1))
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)

  syncRot()
  // 交互动画时间轴：地图先出现（放大淡入）→ 光柱依次生长 → 标签弹出
  const tl = t - timelineBase
  const mapReveal = (mapRevealInstant || mapOnlyInstant) ? 1 : Math.max(0, Math.min(1, tl / MAP_T))
  // 动态背景最后出场：等光柱 / 标记 / 标签 / 飞线等全部出场完成后才开始淡入（大数据量下上限约 40 个错峰）
  const layerEnd = (start, stagger, dur, n) => start + Math.min(Math.max(0, n - 1), 40) * stagger + dur
  const dynBgStart = Math.max(
    layerEnd(PILLAR_START, PILLAR_STAGGER, PILLAR_DUR, markersData.length),
    layerEnd(POI_START, POI_STAGGER, POI_DUR, poiData.length),
    layerEnd(LABEL_START, LABEL_STAGGER, LABEL_DUR, labelEls.length),
    layerEnd(FLY_START, FLY_STAGGER, FLY_DUR, allFlyLines.length)
  ) + 60
  const bgReveal = mapRevealInstant ? 1 : Math.max(0, Math.min(1, (tl - dynBgStart) / BG_T))
  // 场景特效出场：按时间轴最后出现——等动态背景完全淡入后再整体淡入
  const sceneRevealRaw = mapRevealInstant ? 1 : Math.max(0, Math.min(1, (tl - (dynBgStart + BG_T)) / 560))
  const sceneK = sceneRevealRaw * sceneRevealRaw * (3 - 2 * sceneRevealRaw)
  // 场景世界基准半径与屏幕缩放系数（各特效均基于世界坐标 proj()，随旋转 / 倾斜 / 缩放同步变化）
  const sceneR = Math.max(40, outlineRadius || 60)
  const s3 = view.scale * projK
  if (!sceneSeeds) sceneSeeds = buildSceneSeeds()
  const pickRisePos = (pt) => {
    for (let k = 0; k < 14; k++) {
      const x = (Math.random() * 2 - 1) * 0.9, z = (Math.random() * 2 - 1) * 0.9
      if (!shapes.length || pointInsideShapes(x * sceneR, z * sceneR)) { pt.x = x; pt.z = z; return }
    }
    pt.x = (Math.random() * 2 - 1) * 0.5; pt.z = (Math.random() * 2 - 1) * 0.5
  }
  const edgeReveal = (mapRevealInstant || mapOnlyInstant) ? 1 : Math.max(0, Math.min(1, (tl - MAP_T - 40) / 320))
  const regionColored = shapes.some((sh) => sh && (sh._colorOverride || (sh._t != null && sh._t >= 0)))
  // 下钻 / 返回切换地图时：新地图从 0.86 倍平滑放大到 1，形成切换过渡（首次打开不播放）
  if (enTrans) {
    const tr = Math.min(1, (t - transStart) / 460)
    projK = 0.86 + 0.14 * (1 - Math.pow(1 - tr, 3))
    if (tr >= 1) { projK = 1; enTrans = false }
  } else {
    projK = 1
  }
  const rgbC4 = hexToRgb(pal.c4), rgbC5 = hexToRgb(pal.c5), rgbC6 = hexToRgb(pal.c6)
  const rgbC7 = hexToRgb(pal.c7), rgbC8 = hexToRgb(pal.c8), rgbC9 = hexToRgb(pal.c9)
  const rgba = (rgb, a) => {
    const baseA = rgb && rgb.length > 3 ? rgb[3] : 1
    const al = Math.max(0, Math.min(1, Number(a) * baseA))
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${al})`
  }
  const mapTextFill = cfg.textColor ? String(cfg.textColor) : '#ffffff'
  const mapTextStrokeRgb = cfg.textStrokeColor ? hexToRgb(cfg.textStrokeColor) : null

  // 材质贴图：顶面所在平面在正交投影下是仿射变换，把图片 pattern 用同矩阵铺到顶面（随旋转 / 缩放 / 平移同步）
  const drawMapTexture = (yTop, tracePath, alphaMul = 1) => {
    const tex = cfg.mapTexture
    if (!tex || typeof ctx.createPattern !== 'function') return
    const opt = typeof tex === 'string' ? { url: tex } : tex
    let img = null
    if (opt.image && (opt.image.naturalWidth || opt.image.width)) img = opt.image
    else {
      const rec = loadImageEntry(opt.url || opt.src || '')
      if (rec && rec.ready && rec.img.naturalWidth) img = rec.img
    }
    if (!img) return
    const opacity = opt.opacity != null ? Number(opt.opacity) : 0.5
    if (!(opacity > 0) || !(alphaMul > 0)) return
    const s = view.scale * projK
    const ox = W / 2 + (view.cx - W / 2) * projK
    const oy = H / 2 + (view.cy - H / 2) * projK
    const tw = img.naturalWidth || img.width || 128
    const th = img.naturalHeight || img.height || 128
    // bounds: [minLng, minLat, maxLng, maxLat] → 贴图按真实经纬度范围对齐当前地图投影
    // （地图专属材质：如广东卫星影像，下钻到市 / 区县时自动裁取对应地理范围，不错位）
    const bounds = Array.isArray(opt.bounds) && opt.bounds.length === 4 && projectFn
    let kx, kz, tx = 0, ty = 0
    if (bounds) {
      const [xTL, zTL] = projectFn(Number(opt.bounds[0]), Number(opt.bounds[3]))
      const [xBR, zBR] = projectFn(Number(opt.bounds[2]), Number(opt.bounds[1]))
      kx = (xBR - xTL) / tw
      kz = (zBR - zTL) / th
      tx = xTL; ty = zTL
    } else {
      const tile = Math.max(8, Number(opt.tileSize) || 60)
      kx = tile / tw, kz = tile / th
    }
    const m = [
      rCy * s * kx, rSy * rSp * s * kx,
      -rSy * s * kz, rCy * rSp * s * kz,
      ox + rCy * s * tx - rSy * s * ty,
      oy - yTop * rCp * s + rSy * rSp * s * tx + rCy * rSp * s * ty
    ]
    ctx.save()
    ctx.beginPath(); tracePath(); ctx.clip('evenodd')
    ctx.globalAlpha = Math.max(0, Math.min(1, alphaMul * opacity * (regionColored ? 0.42 : 1)))
    if (opt.blend) ctx.globalCompositeOperation = opt.blend
    const pat = ctx.createPattern(img, bounds || opt.repeat === false ? 'no-repeat' : 'repeat')
    if (!pat) { ctx.restore(); return }
    if (pat.setTransform && typeof DOMMatrix !== 'undefined') {
      try { pat.setTransform(new DOMMatrix(m)) } catch (err) { /* 旧环境忽略 */ }
    }
    ctx.fillStyle = pat
    ctx.beginPath(); tracePath(); ctx.fill('evenodd')
    ctx.restore()
  }

  // 背景层（粒子 / 蜂窝 / 指南针）：先等地图出场渐显；三部分可分别控制显隐
  ctx.save()
  ctx.globalAlpha = bgReveal
  const bgStyle = cfg.backgroundStyle || 'hex'
  // 静态背景 / 动态背景各自独立大小倍率（未单独传时回退 decorSize 兼容旧配置）
  const staticBgScale = Math.max(0.2, Math.min(10, Number(cfg.staticBgSize != null ? cfg.staticBgSize : cfg.decorSize) || 1))
  const bgScale = Math.max(0.2, Math.min(10, Number(cfg.dynamicBgSize != null ? cfg.dynamicBgSize : cfg.decorSize) || 1))
  // 地面圆 / 弧绘制
  // 地面景深：按相机空间深度（远小近大 / 远暗近亮）返回 0.14 ~ 1 的透明度系数
  const depthOf = (x, z) => {
    const zCam = (x * rSy + z * rCy) * rCp
    const norm = zCam / Math.max(40, outlineRadius || 60)
    const t = Math.max(0, Math.min(1, (norm + 1.25) / 2.5))
    return 0.32 + 0.68 * (t * t * (3 - 2 * t))
  }
  const drawGroundCircle = (r, rgb, lineWidth, alpha, start = 0, span = Math.PI * 2, seg = 64, fill = false, depthFade = true) => {
    const steps = Math.max(2, Math.round((seg * span) / (Math.PI * 2)))
    if (fill) {
      ctx.beginPath()
      for (let i = 0; i <= steps; i++) {
        const a = start + (span * i) / steps
        const p = proj(Math.cos(a) * r, 0.02, Math.sin(a) * r)
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
      }
      ctx.closePath(); ctx.fillStyle = rgba(rgb, alpha); ctx.fill(); return
    }
    if (!depthFade) {
      ctx.beginPath()
      for (let i = 0; i <= steps; i++) {
        const a = start + (span * i) / steps
        const p = proj(Math.cos(a) * r, 0.02, Math.sin(a) * r)
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
      }
      ctx.strokeStyle = rgba(rgb, alpha); ctx.lineWidth = lineWidth; ctx.stroke(); return
    }
    // 分段描边：每段按所在位置的景深衰减透明度（远侧变淡）
    const chunks = Math.min(18, Math.max(4, Math.round(steps / 4)))
    ctx.lineWidth = lineWidth
    for (let ci = 0; ci < chunks; ci++) {
      const a0 = start + (span * ci) / chunks
      const a1 = start + (span * (ci + 1)) / chunks
      const am = (a0 + a1) / 2
      const df = depthOf(Math.cos(am) * r, Math.sin(am) * r)
      ctx.beginPath()
      for (let i = 0; i <= 2; i++) {
        const a = a0 + ((a1 - a0) * i) / 2
        const p = proj(Math.cos(a) * r, 0.02, Math.sin(a) * r)
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
      }
      ctx.strokeStyle = rgba(rgb, alpha * df)
      ctx.stroke()
    }
  }

  // 背景边缘羽化：外围 34% 范围平滑淡出到 0，避免缩放后出现生硬边界
  const bgEdgeFade = (x, z, extent) => {
    const r = Math.hypot(x, z)
    const t = Math.max(0, Math.min(1, (1 - r / extent) / 0.34))
    return t * t * (3 - 2 * t)
  }

  /* ===== 静态背景（独立于动态背景）：grid 纯网格 / dotGrid 网格 + 交点十字 + 规则点阵（参考 ThreeMaps Grid.js） ===== */
  const staticBgStyle = cfg.staticBackgroundStyle || 'none'
  // 静态背景出场过渡：等地图 / 环形样式之后，由中心向外展开（缩放）+ 淡入
  const staticRaw = mapRevealInstant ? 1 : Math.max(0, Math.min(1, (tl - STATIC_START) / STATIC_T))
  if ((staticBgStyle === 'grid' || staticBgStyle === 'dotGrid') && staticRaw > 0) {
    const staticEase = 1 - Math.pow(1 - staticRaw, 3)
    const staticSc = 0.56 + 0.44 * staticEase
    const staticC0 = proj(0, 0.012, 0)
    // 静态背景内容只与视图 / 尺寸 / 主题 / 样式有关，缓存到离屏画布，每帧仅做缩放 + 淡入合成
    const drawStaticBgContent = () => {
    const gridExt = HEX_GRID_R * staticBgScale
    const divisions = 48
    const spacing = (gridExt * 2) / divisions
    const L = 8
    const levelFactor = (lv) => (lv + 0.5) / L
    const bucketIndex = (f) => Math.max(0, Math.min(L - 1, Math.floor(f * L)))
    const yG = 0.012
    // 网格线（按景深分档批量描边）
    const gridBuckets = Array.from({ length: L }, () => [])
    for (let i = -divisions / 2; i <= divisions / 2; i++) {
      const c = i * spacing
      for (let j = -divisions / 2; j < divisions / 2; j++) {
        const a0 = j * spacing, a1 = (j + 1) * spacing
        const am = (a0 + a1) / 2
        let p1 = proj(c, yG, a0), p2 = proj(c, yG, a1)
        let lv = bucketIndex(depthOf(c, am) * bgEdgeFade(c, am, gridExt))
        gridBuckets[lv].push(p1.x, p1.y, p2.x, p2.y)
        p1 = proj(a0, yG, c); p2 = proj(a1, yG, c)
        lv = bucketIndex(depthOf(am, c) * bgEdgeFade(am, c, gridExt))
        gridBuckets[lv].push(p1.x, p1.y, p2.x, p2.y)
      }
    }
    for (let lv = 0; lv < L; lv++) {
      const arr = gridBuckets[lv]
      if (!arr.length) continue
      ctx.beginPath()
      for (let k = 0; k < arr.length; k += 4) { ctx.moveTo(arr[k], arr[k + 1]); ctx.lineTo(arr[k + 2], arr[k + 3]) }
      ctx.strokeStyle = rgba(rgbC6, 0.06 * levelFactor(lv))
      ctx.lineWidth = 1
      ctx.stroke()
    }
    if (staticBgStyle === 'dotGrid') {
    // 交点十字标记（+）
    const plusBuckets = Array.from({ length: L }, () => [])
    const plusR = Math.max(1.2, spacing * 0.1)
    for (let i = -divisions / 2; i <= divisions / 2; i++) {
      for (let j = -divisions / 2; j <= divisions / 2; j++) {
        const cx = i * spacing, cz = j * spacing
        const df = depthOf(cx, cz)
        const ef = bgEdgeFade(cx, cz, gridExt)
        const lv = bucketIndex(df * ef)
        const rWorld = plusR * (0.65 + 0.35 * df) * (0.45 + 0.55 * ef)
        const pL = proj(cx - rWorld, yG, cz), pR = proj(cx + rWorld, yG, cz)
        const pT = proj(cx, yG, cz - rWorld), pB = proj(cx, yG, cz + rWorld)
        plusBuckets[lv].push(pL.x, pL.y, pR.x, pR.y, pT.x, pT.y, pB.x, pB.y)
      }
    }
    for (let lv = 0; lv < L; lv++) {
      const arr = plusBuckets[lv]
      if (!arr.length) continue
      ctx.beginPath()
      for (let k = 0; k < arr.length; k += 4) { ctx.moveTo(arr[k], arr[k + 1]); ctx.lineTo(arr[k + 2], arr[k + 3]) }
      ctx.strokeStyle = rgba(rgbC6, 0.14 * levelFactor(lv))
      ctx.lineWidth = 1.25
      ctx.lineCap = 'round'
      ctx.stroke()
    }
    // 规则点阵（每个方格内 8×8 细分，正方形排布；按景深分档批量填充）
    const dotBuckets = Array.from({ length: L }, () => [])
    // 细网格下保持整体点阵密度稳定（48 × 4 = 192 格，接近原 20 × 8 = 160）
    const dotSub = 4
    const dotSteps = divisions * dotSub
    const dotSpacing = (gridExt * 2) / dotSteps
    for (let i = 0; i <= dotSteps; i++) {
      const dx = -gridExt + i * dotSpacing
      for (let j = 0; j <= dotSteps; j++) {
        const dz = -gridExt + j * dotSpacing
        const df = depthOf(dx, dz)
        const ef = bgEdgeFade(dx, dz, gridExt)
        const lv = bucketIndex(df * ef)
        const p = proj(dx, yG + 0.004, dz)
        dotBuckets[lv].push(p.x, p.y, (0.42 + 0.42 * df) * (0.45 + 0.55 * ef))
      }
    }
    for (let lv = 0; lv < L; lv++) {
      const arr = dotBuckets[lv]
      if (!arr.length) continue
      ctx.beginPath()
      for (let k = 0; k < arr.length; k += 3) {
        const px = arr[k], py = arr[k + 1], half = arr[k + 2]
        ctx.rect(px - half, py - half, half * 2, half * 2)
      }
      ctx.fillStyle = rgba(rgbC6, Math.min(0.44, 0.3 * levelFactor(lv) * 1.5))
      ctx.fill()
    }
    }
    }
    const staticCacheKey = [W, H, dpr, yaw, pitch, view.scale, view.cx, view.cy, projK, outlineRadius, staticBgStyle, staticBgScale, pal.c6].join('|')
    let staticDrawn = false
    if (typeof document !== 'undefined') {
      if (!staticBgCanvas) {
        staticBgCanvas = document.createElement('canvas')
        staticBgCtx = staticBgCanvas.getContext('2d')
      }
      if (staticBgCtx) {
        const cw = Math.max(1, Math.round(W * dpr)), ch = Math.max(1, Math.round(H * dpr))
        if (staticBgKey !== staticCacheKey || staticBgCanvas.width !== cw || staticBgCanvas.height !== ch) {
          staticBgCanvas.width = cw
          staticBgCanvas.height = ch
          const realCtx = ctx
          ctx = staticBgCtx
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, W, H)
          drawStaticBgContent()
          ctx = realCtx
          staticBgKey = staticCacheKey
        }
        ctx.save()
        ctx.globalAlpha = staticEase
        ctx.translate(staticC0.x, staticC0.y)
        ctx.scale(staticSc, staticSc)
        ctx.translate(-staticC0.x, -staticC0.y)
        ctx.drawImage(staticBgCanvas, 0, 0, W, H)
        ctx.restore()
        staticDrawn = true
      }
    }
    if (!staticDrawn) {
      ctx.save()
      ctx.globalAlpha = staticEase
      ctx.translate(staticC0.x, staticC0.y)
      ctx.scale(staticSc, staticSc)
      ctx.translate(-staticC0.x, -staticC0.y)
      drawStaticBgContent()
      ctx.restore()
    }
  }

  // 粒子（跟随当前主题色；背景样式为 none 时整体不绘制）
  if (cfg.showBackground && bgStyle !== 'none') {
    particles.forEach((p) => {
      const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(sec * 0.6 + p.ph))
      const py = Math.max(0, Math.min(1, p.y))
      const pdf = 0.32 + 0.68 * (py * py * (3 - 2 * py))
      ctx.fillStyle = rgba(rgbC6, a * 0.45 * pdf)
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r, 0, Math.PI * 2); ctx.fill()
    })
  }

  /* ===== 背景样式：蜂窝 / 网格 / 星点 / 波纹 ===== */
  if (cfg.showHex && bgStyle !== 'none') {
    if (bgStyle === 'dots') {
      // 星点阵：按亮度分档批量绘制（中心向外扩散亮环带）
      const kS = view.scale * projK
      const ox0 = W / 2 + (view.cx - W / 2) * projK
      const oy0 = H / 2 + (view.cy - H / 2) * projK
      const step = 4
      const yC = 0.01 * rCp
      const buckets = [[], [], [], [], [], []]
      for (let gx = -HEX_GRID_R; gx <= HEX_GRID_R; gx += step) {
        for (let gz = -HEX_GRID_R; gz <= HEX_GRID_R; gz += step) {
          const d = Math.hypot(gx, gz)
          if (d > HEX_GRID_R) continue
          const ph = (((sec * 0.32 - d * 0.010) % 1) + 1) % 1
          const delta = Math.min(ph, 1 - ph)
          const wave = Math.max(0, 1 - delta / 0.22)
          const edgeT = Math.max(0, Math.min(1, (1 - d / HEX_GRID_R) / 0.34))
          const edgeFade = edgeT * edgeT * (3 - 2 * edgeT)
          const wx = gx * bgScale, wz = gz * bgScale
          const alpha = (0.11 + 0.36 * wave) * edgeFade * depthOf(wx, wz)
          const lv = Math.min(buckets.length - 1, Math.floor(alpha * 12))
          const x1 = wx * rCy - wz * rSy
          const z1 = wx * rSy + wz * rCy
          buckets[lv].push(ox0 + x1 * kS, oy0 - (yC - z1 * rSp) * kS, (0.85 + 1.05 * wave) * (0.7 + 0.3 * bgScale))
        }
      }
      for (let lv = 0; lv < buckets.length; lv++) {
        const arr = buckets[lv]
        if (!arr.length) continue
        ctx.beginPath()
        for (let i = 0; i < arr.length; i += 3) {
          ctx.moveTo(arr[i] + arr[i + 2], arr[i + 1])
          ctx.arc(arr[i], arr[i + 1], arr[i + 2], 0, Math.PI * 2)
        }
        ctx.fillStyle = rgba(rgbC6, Math.min(0.52, (lv + 1) / 6 * 0.5))
        ctx.fill()
      }
    } else if (bgStyle === 'pulse') {
      // 脉冲：宽幅平滑光带由中心向外加速扩散（参考 ThreeMaps DiffuseShader；径向渐变渲染无色带/线条，扩散范围与其他背景样式一致）
      const bgExtent = HEX_GRID_R * bgScale
      const dur = 6.0
      const ph = ((sec % dur) + dur) % dur / dur
      const ease = ph * ph // 对应 power1.easeIn 二次加速
      const bandW = 50 * bgScale
      const outerEdge = bgExtent * ease
      const innerEdge = Math.max(0, outerEdge - bandW)
      const wCur = outerEdge - innerEdge
      const fadeEnd = Math.min(1, (1 - ph) / 0.16)
      const pulseRgb = hexToRgb(mixRgb(pal.c5, pal.c6, 0.35))
      if (typeof document !== 'undefined' && fadeEnd > 0.01 && outerEdge > 0.5) {
        const cw = Math.max(1, Math.round(W * dpr)), ch = Math.max(1, Math.round(H * dpr))
        if (!pulseMaskCanvas) { pulseMaskCanvas = document.createElement('canvas'); pulseMaskCtx = pulseMaskCanvas.getContext('2d') }
        if (pulseMaskCanvas.width !== cw || pulseMaskCanvas.height !== ch) { pulseMaskCanvas.width = cw; pulseMaskCanvas.height = ch }
        const octx = pulseMaskCtx
        if (octx) {
          octx.setTransform(dpr, 0, 0, dpr, 0, 0)
          octx.clearRect(0, 0, W, H)
          const p0 = proj(0, 0.02, 0), pX = proj(1, 0.02, 0), pZ = proj(0, 0.02, 1)
          octx.save()
          octx.transform(pX.x - p0.x, pX.y - p0.y, pZ.x - p0.x, pZ.y - p0.y, p0.x, p0.y)
          // 扩散范围与其他背景样式保持一致，限制在 bgExtent 内
          octx.beginPath(); octx.arc(0, 0, bgExtent, 0, Math.PI * 2); octx.clip()
          const drawSoftBand = (startR, width, peakAlpha, rgbBand) => {
            if (width <= 0.01 || peakAlpha <= 0.003) return
            const grad = octx.createRadialGradient(0, 0, startR, 0, 0, startR + width)
            // 内缘 smoothstep² 渐入，外缘 smoothstep 渐出（无线条边缘）
            const stops = [
              [0, 0], [0.1, 0.025], [0.2, 0.12], [0.3, 0.33], [0.4, 0.65], [0.5, 1],
              [0.6, 0.65], [0.7, 0.33], [0.8, 0.12], [0.9, 0.025], [1, 0]
            ]
            stops.forEach(([t, a]) => grad.addColorStop(t, rgba(rgbBand, a * peakAlpha)))
            octx.beginPath()
            octx.arc(0, 0, startR + width, 0, Math.PI * 2)
            octx.fillStyle = grad
            octx.fill()
          }
          // 外层柔光晕 + 宽幅主体光带
          drawSoftBand(innerEdge, Math.min(bgExtent - innerEdge, wCur * 1.45), 0.18 * fadeEnd, rgbC4)
          drawSoftBand(innerEdge, wCur, 0.72 * fadeEnd, pulseRgb)
          octx.restore()
          // 边缘羽化：光带扩散到外围时平滑淡出（避免生硬边界）
          octx.save()
          octx.transform(pX.x - p0.x, pX.y - p0.y, pZ.x - p0.x, pZ.y - p0.y, p0.x, p0.y)
          octx.globalCompositeOperation = 'destination-in'
          const edgeMask = octx.createRadialGradient(0, 0, bgExtent * 0.66, 0, 0, bgExtent)
          edgeMask.addColorStop(0, 'rgba(0,0,0,1)')
          edgeMask.addColorStop(0.35, 'rgba(0,0,0,0.78)')
          edgeMask.addColorStop(0.7, 'rgba(0,0,0,0.28)')
          edgeMask.addColorStop(1, 'rgba(0,0,0,0)')
          octx.fillStyle = edgeMask
          octx.fillRect(-bgExtent * 4, -bgExtent * 4, bgExtent * 8, bgExtent * 8)
          octx.restore()
          // 景深遮罩：远淡近亮
          const Rref = Math.max(40, outlineRadius || 60)
          const pTop = proj(0, 0.02, -Rref * 1.25), pBot = proj(0, 0.02, Rref * 1.25)
          const clamp01 = (v) => Math.max(0, Math.min(1, v))
          const t0 = clamp01(Math.min(pTop.y, pBot.y) / H), t1 = clamp01(Math.max(pTop.y, pBot.y) / H)
          const mask = octx.createLinearGradient(0, 0, 0, H)
          mask.addColorStop(0, 'rgba(0,0,0,0.48)')
          let prevT = 0
          const addStop = (t, a) => {
            const tt = Math.max(prevT, Math.min(1, t))
            if (tt > 1 || (tt === prevT && tt === 0 && a > 0.48)) return
            mask.addColorStop(tt, `rgba(0,0,0,${a.toFixed(3)})`)
            prevT = tt
          }
          if (t1 > t0 + 0.02) {
            const N = 6
            for (let i = 1; i <= N; i++) {
              const u = i / N
              const tt = t0 + (t1 - t0) * u
              const sm = u * u * (3 - 2 * u)
              addStop(tt, 0.48 + 0.52 * sm)
            }
          }
          if (prevT < 1) mask.addColorStop(1, 'rgba(0,0,0,1)')
          octx.globalCompositeOperation = 'destination-in'
          octx.fillStyle = mask
          octx.fillRect(0, 0, W, H)
          octx.globalCompositeOperation = 'source-over'
          ctx.drawImage(pulseMaskCanvas, 0, 0, W, H)
        }
      }
    } else if (bgStyle === 'rings') {
      // 波纹：同心扩散地面圆环 + 十字基线
      const rings = 5
      const ringExt = HEX_GRID_R * bgScale
      for (let k = 0; k < rings; k++) {
        const ph = (((sec * 0.14 + k / rings) % 1) + 1) % 1
        const r = ringExt * (0.1 + 0.9 * ph)
        const rf = Math.max(0, Math.min(1, (1 - r / ringExt) / 0.34))
        const edgeFade = rf * rf * (3 - 2 * rf)
        drawGroundCircle(r, rgbC6, 1.4 * (0.75 + 0.25 * bgScale), (1 - ph) * 0.3 * edgeFade, 0, Math.PI * 2, 96)
      }
      const pA = proj(-ringExt, 0.012, 0), pB = proj(ringExt, 0.012, 0)
      const pC = proj(0, 0.012, -ringExt), pD = proj(0, 0.012, ringExt)
      ctx.strokeStyle = rgba(rgbC6, 0.14); ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(pC.x, pC.y); ctx.lineTo(pD.x, pD.y); ctx.stroke()
    } else {
      // 蜂窝（默认）
      const kS = view.scale * projK
      const ox0 = W / 2 + (view.cx - W / 2) * projK
      const oy0 = H / 2 + (view.cy - H / 2) * projK
      const yC = 0.01 * rCp
      for (let ci = 0; ci < hexCells.length; ci++) {
        const c = hexCells[ci]
        if (c.inMap) { hexLvl[ci] = 0; continue }
        // 由中心向外扩散的亮环带
        const ph = (((sec * 0.42 - c.d * 0.013) % 1) + 1) % 1
        const delta = Math.min(ph, 1 - ph)
        const wave = Math.max(0, 1 - delta / 0.22)
        const edgeT = Math.max(0, Math.min(1, (1 - c.d / HEX_GRID_R) / 0.34))
        const edgeFade = edgeT * edgeT * (3 - 2 * edgeT)
        const wx = c.x * bgScale, wz = c.z * bgScale
        const alpha = (0.05 + 0.2 * wave) * edgeFade * depthOf(wx, wz)
        const lvl = Math.min(HEX_BUCKETS - 1, Math.round(alpha * 40))
        const sc = HEX_R * bgScale * (0.85 + 0.1 * wave)
        const x1c = wx * rCy - wz * rSy
        const z1c = wx * rSy + wz * rCy
        const base = ci * 6
        for (let k = 0; k < 6; k++) {
          const dx = HEX_OX[k] * sc, dz = HEX_OZ[k] * sc
          const x1 = x1c + dx * rCy - dz * rSy
          const z1 = z1c + dx * rSy + dz * rCy
          hexPX[base + k] = ox0 + x1 * kS
          hexPY[base + k] = oy0 - (yC - z1 * rSp) * kS
        }
        hexLvl[ci] = lvl
      }
      // 按亮度档批量描边（每个档位一次 stroke，避免上千次状态切换）
      for (let lvl = 1; lvl < HEX_BUCKETS; lvl++) {
        const a = lvl / 40
        ctx.beginPath()
        let any = false
        for (let ci = 0; ci < hexCells.length; ci++) {
          if (hexLvl[ci] !== lvl) continue
          const base = ci * 6
          ctx.moveTo(hexPX[base], hexPY[base])
          for (let k = 1; k < 6; k++) ctx.lineTo(hexPX[base + k], hexPY[base + k])
          ctx.lineTo(hexPX[base], hexPY[base])
          any = true
        }
        if (any) { ctx.strokeStyle = rgba(rgbC6, a); ctx.lineWidth = 0.85; ctx.stroke() }
      }
    }
  }

  /* ===== 环形样式：hud 科技罗盘 / rotate 旋转光环（ThreeMaps rotationBorder 双环叠加）/ none 无 ===== */
  if (cfg.showCompass && (cfg.compassStyle || 'hud') !== 'none') {
    const cStyle = cfg.compassStyle || 'hud'
    const cScale = Math.max(0.4, Math.min(10, Number(cfg.decorSize) || 1))
    const CR = Math.min(98, Math.max(36, outlineRadius + 3.5)) * cScale
    const tk = Math.max(0.78, Math.min(1.05, CR / 78))
    // 环形样式出场过渡：地图出现后从外圈向归位放大 + 淡入 + 缓慢旋转收束
    const compassRaw = mapRevealInstant ? 1 : Math.max(0, Math.min(1, (tl - COMPASS_START) / COMPASS_T))
    const compassEase = 1 - Math.pow(1 - compassRaw, 3)
    const compSc = 0.66 + 0.34 * compassEase
    const spinIn = (1 - compassEase) * 1.2
    const compAlpha = compassEase
    const orbitTrace = (r, start, sp, lw, alpha, rgb, glow = 0) => {
      const steps = Math.max(16, Math.ceil((r * sp) / 0.8))
      const trace = () => {
        ctx.beginPath()
        for (let i = 0; i <= steps; i++) {
          const a = start + (sp * i) / steps
          const p = proj(Math.cos(a) * r, 0.02, Math.sin(a) * r)
          if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
        }
      }
      ctx.lineCap = 'round'
      const midA = start + sp * 0.5
      const dfArc = depthOf(Math.cos(midA) * r, Math.sin(midA) * r)
      if (glow > 0) { trace(); ctx.strokeStyle = rgba(rgb, alpha * 0.24 * dfArc); ctx.lineWidth = lw * glow; ctx.stroke() }
      trace(); ctx.strokeStyle = rgba(rgb, alpha * dfArc); ctx.lineWidth = lw; ctx.stroke()
    }
    if (compassRaw > 0) {
    const compassCenter = proj(0, 0.02, 0)
    ctx.save()
    ctx.globalAlpha = compAlpha
    ctx.translate(compassCenter.x, compassCenter.y)
    ctx.scale(compSc, compSc)
    ctx.translate(-compassCenter.x, -compassCenter.y)
    if (cStyle === 'rotate') {
      // 参考 ThreeMaps createRotateBorder：旋转圆环贴图（rotationBorder1 慢速 + rotationBorder2 反向快速）叠加，并按景深远淡近亮
      const rt = cfg.ringTextures || {}
      const tint = mixRgb(pal.c6, pal.c8, 0.45)
      // 与科技罗盘使用同一基准半径 CR，保证同一尺寸比例
      const R1 = CR
      const R2 = CR * 0.86
      const cw = Math.max(1, Math.round(W * dpr)), ch = Math.max(1, Math.round(H * dpr))
      if (typeof document !== 'undefined') {
        if (!ringCanvas) { ringCanvas = document.createElement('canvas'); ringCtx = ringCanvas.getContext('2d') }
        if (ringCanvas.width !== cw || ringCanvas.height !== ch) { ringCanvas.width = cw; ringCanvas.height = ch }
      }
      const rctx = ringCtx
      if (rctx) {
        rctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        rctx.clearRect(0, 0, W, H)
        const p0 = proj(0, 0.02, 0), pX = proj(1, 0.02, 0), pZ = proj(0, 0.02, 1)
        rctx.imageSmoothingEnabled = true
        if ('imageSmoothingQuality' in rctx) rctx.imageSmoothingQuality = 'high'
        const drawRing = (src, radius, angle, opacity) => {
          if (!src) return
          const meta = getTintedRing(src, tint)
          if (!meta || !meta.canvas) return
          const size = (radius * 2) / meta.span
          rctx.save()
          rctx.transform(pX.x - p0.x, pX.y - p0.y, pZ.x - p0.x, pZ.y - p0.y, p0.x, p0.y)
          rctx.rotate(angle)
          rctx.globalAlpha = opacity
          rctx.drawImage(meta.canvas, -meta.cx * size, -meta.cy * size, size, size)
          rctx.restore()
        }
        drawRing(rt.border1, R1, sec * 0.12 + spinIn, 0.42)
        drawRing(rt.border2, R2, -sec * 0.42 - spinIn * 1.25, 0.6)
        // 景深遮罩：地面相机深度远淡近亮
        const Rref = Math.max(40, outlineRadius || 60)
        const pTop = proj(0, 0.02, -Rref * 1.25), pBot = proj(0, 0.02, Rref * 1.25)
        const clamp01 = (v) => Math.max(0, Math.min(1, v))
        const t0 = clamp01(Math.min(pTop.y, pBot.y) / H), t1 = clamp01(Math.max(pTop.y, pBot.y) / H)
        const mask = rctx.createLinearGradient(0, 0, 0, H)
        mask.addColorStop(0, 'rgba(0,0,0,0.32)')
        let prevT = 0
        const addStop = (t, a) => {
          const tt = Math.max(prevT, Math.min(1, t))
          if (tt > 1 || (tt === prevT && tt === 0 && a > 0.32)) return
          mask.addColorStop(tt, `rgba(0,0,0,${a.toFixed(3)})`)
          prevT = tt
        }
        if (t1 > t0 + 0.02) {
          const N = 6
          for (let i = 1; i <= N; i++) {
            const u = i / N
            const tt = t0 + (t1 - t0) * u
            const sm = u * u * (3 - 2 * u)
            addStop(tt, 0.32 + 0.68 * sm)
          }
        }
        if (prevT < 1) mask.addColorStop(1, 'rgba(0,0,0,1)')
        rctx.globalCompositeOperation = 'destination-in'
        rctx.fillStyle = mask
        rctx.fillRect(0, 0, W, H)
        rctx.globalCompositeOperation = 'source-over'
        ctx.drawImage(ringCanvas, 0, 0, W, H)
      }
    } else {
      // 科技罗盘（参考 HUD 环形图重做）：分段粗弧环 + 亮色副弧 + 点阵弧 + 刻度弧 + 外向指北箭头 + N/E/S/W 圆形徽章（全部位于地图外圈，避免被地图遮挡）
      // 主环底细线
      drawGroundCircle(CR, rgbC8, 1.6, 0.55, 0, Math.PI * 2, 128)
      const widthK = Math.max(0.75, Math.min(1.3, tk))
      const rotA = sec * 0.08 + spinIn
      // 主环：分段粗弧（缓慢旋转）
      const mainSegs = [
        { s: 0.05, span: 0.82, w: 9, a: 0.95, c: rgbC6 },
        { s: 1.02, span: 0.48, w: 8, a: 0.82, c: rgbC8 },
        { s: 1.66, span: 0.96, w: 10, a: 0.96, c: rgbC6 },
        { s: 2.78, span: 0.58, w: 8, a: 0.8, c: rgbC8 },
        { s: 3.52, span: 1.02, w: 9.5, a: 0.94, c: rgbC6 },
        { s: 4.7, span: 0.72, w: 9, a: 0.88, c: rgbC8 },
        { s: 5.58, span: 0.4, w: 7.5, a: 0.74, c: rgbC6 }
      ]
      ctx.save()
      ctx.lineCap = 'butt'
      for (let si = 0; si < mainSegs.length; si++) {
        const sg = mainSegs[si]
        drawGroundCircle(CR, sg.c, sg.w * widthK, sg.a, sg.s + rotA, sg.span, 72)
      }
      // 副环：外圈细亮分段弧（反向旋转）
      const R2 = CR + 4.2 * tk
      const subSegs = [
        { s: 0.35, span: 1.15, w: 3.4, a: 0.85, c: rgbC4 },
        { s: 1.9, span: 0.8, w: 3.2, a: 0.75, c: rgbC5 },
        { s: 3.05, span: 1.35, w: 3.6, a: 0.88, c: rgbC4 },
        { s: 4.75, span: 0.95, w: 3.2, a: 0.78, c: rgbC5 }
      ]
      for (let si = 0; si < subSegs.length; si++) {
        const sg = subSegs[si]
        drawGroundCircle(R2, sg.c, sg.w * widthK, sg.a, sg.s - sec * 0.12 - spinIn * 0.8, sg.span, 72)
      }
      // 点阵弧（外圈一段，缓慢旋转）
      const R3 = CR + 7 * tk
      const dotStart = sec * 0.06 + 0.55 + spinIn * 0.65
      for (let di = 0; di < 22; di++) {
        const a = dotStart + di * 0.075
        const ca = Math.cos(a), sa = Math.sin(a)
        const p = proj(ca * R3, 0.02, sa * R3)
        const df = depthOf(ca * R3, sa * R3)
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.1, 1.9 * widthK), 0, Math.PI * 2)
        ctx.fillStyle = rgba(di % 2 ? rgbC4 : rgbC6, 0.85 * df); ctx.fill()
      }
      // 刻度弧（主环外缘局部，反向缓慢旋转）
      const R4 = CR + 1.4 * tk
      const tickBase = -sec * 0.18 + 0.2 - spinIn * 1.35
      for (let ti = 0; ti < 46; ti++) {
        const a = tickBase + ti * 0.032
        const ca = Math.cos(a), sa = Math.sin(a)
        const len = (ti % 5 === 0 ? 3.0 : 1.7) * tk
        const p1 = proj(ca * R4, 0.02, sa * R4)
        const p2 = proj(ca * (R4 + len), 0.02, sa * (R4 + len))
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y)
        ctx.strokeStyle = rgba(rgbC8, (ti % 5 === 0 ? 0.72 : 0.38) * depthOf(ca * R4, sa * R4))
        ctx.lineWidth = ti % 5 === 0 ? 1.4 : 0.9
        ctx.stroke()
      }
      ctx.restore()
      // 内圈细虚线环
      ctx.save()
      ctx.setLineDash([3, 6])
      drawGroundCircle(CR - 6 * tk, rgbC7, 1, 0.32, 0, Math.PI * 2, 96)
      ctx.restore()
      // 两条轨道亮弧
      const orbits = [
        { r: CR - 9 * tk, len: 0.9, sp: 0.16, lw: 2.0, a: 0.72, rgb: rgbC4, glow: 3.0, ph: 0.4 },
        { r: CR - 13 * tk, len: 0.62, sp: -0.11, lw: 1.7, a: 0.5, rgb: rgbC8, glow: 2.4, ph: 2.3 }
      ]
      orbits.forEach((o) => {
        if (o.r < 6) return
        orbitTrace(o.r, o.ph + sec * o.sp + spinIn * (o.sp >= 0 ? 0.9 : -0.9), o.len, o.lw, o.a, o.rgb, o.glow)
      })
      // 四向箭头（N / E / S / W 均绘制参考 huaban-7027986203 的发光渐变三角箭头，与环形留出明显间距）
      const arrowStartR = CR + 9.2 * tk
      const arrowTipR = CR + 16.6 * tk
      const dirs = [
        { t: 'N', x: 0, z: -1 },
        { t: 'E', x: 1, z: 0 },
        { t: 'S', x: 0, z: 1 },
        { t: 'W', x: -1, z: 0 }
      ]
      const dirR = CR + 24 * tk
      const badgeK = Math.max(0.82, Math.min(1.4, cScale))
      // 方位字随地图缩放（zoom）等比放大 / 缩小，不再固定下限或上限
      const zoomK = Math.max(0.2, Math.min(5, Number(zoom) || 1))
      const baseFs = 40 * zoomK * badgeK
      const c0 = proj(0, 0.02, 0)
      ctx.save()
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      dirs.forEach((d) => {
        // 箭头（外向）：底端与环形外缘保持间距，不贴合
        const pBase = proj(d.x * arrowStartR, 0.02, d.z * arrowStartR)
        const pTip = proj(d.x * arrowTipR, 0.02, d.z * arrowTipR)
        const df = depthOf(d.x * arrowTipR, d.z * arrowTipR)
        const al = 0.62 + 0.38 * df
        // 屏幕空间方向（N/S 受俯仰压缩仍沿外法线方向）
        let vx = pTip.x - pBase.x, vy = pTip.y - pBase.y
        const vlen = Math.hypot(vx, vy)
        if (vlen < 1) {
          vx = pTip.x - c0.x; vy = pTip.y - c0.y
        }
        const slen = Math.hypot(vx, vy) || 1
        const ux = vx / slen, uy = vy / slen
        const npx = -uy, npy = ux
        // 箭头长度取地面投影后的实际屏幕距离（N/S 随俯仰自然压缩），并整体放大
        const aLen = Math.max(10, Math.hypot(pTip.x - pBase.x, pTip.y - pBase.y))
        const halfW = aLen * 0.67
        const tipP = { x: pBase.x + ux * aLen, y: pBase.y + uy * aLen }
        const blP = { x: pBase.x + npx * halfW, y: pBase.y + npy * halfW }
        const brP = { x: pBase.x - npx * halfW, y: pBase.y - npy * halfW }
        ctx.save()
        ctx.globalAlpha = compAlpha * al
        // 外发光 + 渐变填充（底端透明 → 尖端主题亮蓝）
        ctx.save()
        ctx.shadowColor = rgba(rgbC6, 0.95)
        ctx.shadowBlur = 14 * widthK
        const fillGrad = ctx.createLinearGradient(pBase.x, pBase.y, tipP.x, tipP.y)
        fillGrad.addColorStop(0, rgba(rgbC4, 0))
        fillGrad.addColorStop(0.3, rgba(rgbC4, 0.38))
        fillGrad.addColorStop(0.68, rgba(rgbC6, 0.82))
        fillGrad.addColorStop(1, rgba(rgbC9, 0.98))
        ctx.beginPath()
        ctx.moveTo(tipP.x, tipP.y)
        ctx.lineTo(blP.x, blP.y)
        ctx.lineTo(brP.x, brP.y)
        ctx.closePath()
        ctx.fillStyle = fillGrad
        ctx.fill()
        ctx.restore()
        // 两条斜边发光描边（由底端渐亮至尖端）
        const edgeGrad = ctx.createLinearGradient(pBase.x, pBase.y, tipP.x, tipP.y)
        edgeGrad.addColorStop(0, rgba(rgbC4, 0))
        edgeGrad.addColorStop(0.42, rgba(rgbC5, 0.55))
        edgeGrad.addColorStop(0.82, rgba(rgbC6, 0.95))
        edgeGrad.addColorStop(1, 'rgba(255,255,255,0.98)')
        ctx.save()
        ctx.shadowColor = rgba(rgbC6, 0.9)
        ctx.shadowBlur = 8 * widthK
        ctx.strokeStyle = edgeGrad
        ctx.lineWidth = Math.max(1.6, 2.0 * widthK)
        ctx.beginPath()
        ctx.moveTo(blP.x, blP.y)
        ctx.lineTo(tipP.x, tipP.y)
        ctx.lineTo(brP.x, brP.y)
        ctx.stroke()
        ctx.restore()
        // 尖端高光光晕
        const tipGlowR = Math.max(8.5, aLen * 0.45)
        const tipGlow = ctx.createRadialGradient(tipP.x, tipP.y, 0, tipP.x, tipP.y, tipGlowR)
        tipGlow.addColorStop(0, 'rgba(255,255,255,0.98)')
        tipGlow.addColorStop(0.28, rgba(rgbC4, 0.9))
        tipGlow.addColorStop(0.62, rgba(rgbC6, 0.42))
        tipGlow.addColorStop(1, rgba(rgbC6, 0))
        ctx.fillStyle = tipGlow
        ctx.beginPath(); ctx.arc(tipP.x, tipP.y, tipGlowR, 0, Math.PI * 2); ctx.fill()
        // 靠近尖端的白色高光细边
        ctx.save()
        ctx.globalAlpha *= 0.85
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'
        ctx.lineWidth = Math.max(0.9, 1.05 * widthK)
        ctx.beginPath()
        ctx.moveTo(tipP.x, tipP.y)
        ctx.lineTo(blP.x + (tipP.x - blP.x) * 0.36, blP.y + (tipP.y - blP.y) * 0.36)
        ctx.moveTo(tipP.x, tipP.y)
        ctx.lineTo(brP.x + (tipP.x - brP.x) * 0.36, brP.y + (tipP.y - brP.y) * 0.36)
        ctx.stroke()
        ctx.restore()
        ctx.restore()
        // 方位文字 N / E / S / W（英文大写、无底色无描边无圆、字号加大；按屏幕空间紧跟箭头尖端外侧，避免与箭头重叠且不额外拉远）
        const ldf = depthOf(d.x * dirR, d.z * dirR)
        const lal = 0.62 + 0.38 * ldf
        const textOffset = tipGlowR + baseFs * 0.52 + 4
        const lp = { x: tipP.x + ux * textOffset, y: tipP.y + uy * textOffset }
        ctx.font = `700 ${baseFs}px "Bahnschrift", "DIN Alternate", "Arial Black", Arial, "Helvetica Neue", sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = rgba(rgbC8, lal)
        ctx.shadowColor = 'rgba(255,255,255,0.78)'
        ctx.shadowBlur = 2.8
        ctx.fillText(d.t, lp.x, lp.y + baseFs * 0.03)
        ctx.shadowBlur = 0
      })
      ctx.restore()
    }
    ctx.restore()
    }
  }
  ctx.restore()
  // 下钻 / 返回 过渡闪圈）

  /* ---------- 场景天空层（太阳 / 多云）：绘制在地图之前，与地图共用同一 3D 世界坐标，随旋转 / 倾斜 / 缩放同步 ---------- */
  if (sceneK > 0 && (cfg.sceneSun || cfg.sceneCloud)) {
    const sr = sceneR
    if (cfg.sceneSun) {
      // 太阳：世界空间「地图左上方」的高空天体（高度贴近默认视角可见范围，缩小 / 旋转时仍与地图同处一个 3D 空间）
      const c = proj(-sr * 0.78, sr * 0.34, -sr * 0.56)
      const rad = Math.max(8, sr * 0.12 * s3)
      if (c.x > -rad * 4 && c.x < W + rad * 4 && c.y > -rad * 4 && c.y < H + rad * 4) {
        ctx.save()
        ctx.globalAlpha = sceneK
        // 外层暖色光晕（预渲染精灵，每帧 drawImage）
        const glowSp = sunGlowSprite()
        if (glowSp) ctx.drawImage(glowSp, c.x - rad * 3.6, c.y - rad * 3.6, rad * 7.2, rad * 7.2)
        // 旋转光芒（长短交替 + 呼吸脉冲）
        ctx.save()
        ctx.translate(c.x, c.y)
        ctx.rotate(sec * 0.16)
        ctx.fillStyle = 'rgba(255,205,96,0.42)'
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2
          const long = i % 2 === 0
          const pulse = 0.72 + 0.28 * Math.sin(sec * 1.8 + i * 1.7)
          const r1 = rad * 1.35, r2 = rad * (long ? 2.85 : 2.15) * pulse
          const w = rad * (long ? 0.17 : 0.11)
          const ca = Math.cos(a), sa = Math.sin(a)
          ctx.beginPath()
          ctx.moveTo(ca * r1 - sa * w, sa * r1 + ca * w)
          ctx.lineTo(ca * r2, sa * r2)
          ctx.lineTo(ca * r1 + sa * w, sa * r1 - ca * w)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
        // 日面（预渲染精灵；精灵内日面半径占画布 0.84）
        const discSp = sunDiscSprite()
        if (discSp) {
          const half = rad / 0.84
          ctx.drawImage(discSp, c.x - half, c.y - half, half * 2, half * 2)
        } else {
          ctx.fillStyle = '#ffe07a'
          ctx.beginPath(); ctx.arc(c.x, c.y, rad, 0, Math.PI * 2); ctx.fill()
        }
        ctx.restore()
      }
    }
    if (cfg.sceneCloud) {
      // 多云：地图上方偏北的云团（多个柔边云朵组成），沿世界 X 轴缓慢飘移并循环，按景深排序绘制（精灵复用）
      const cloudHi = hexToRgb(mixRgb(pal.c6, '#ffffff', 0.86))
      const cloudLo = hexToRgb(mixRgb(pal.c8, '#ffffff', 0.55))
      const puffSp = cloudPuffSprite(cloudHi, cloudLo)
      const puffs = []
      for (const cl of sceneSeeds.cloud) {
        const nx = (((cl.x0 + sec * cl.speed) % 1) + 1) % 1
        const edge = Math.min(1, Math.min(nx, 1 - nx) / 0.12)
        if (edge <= 0.02) continue
        const x = (nx * 2.4 - 1.2) * sr
        const bob = Math.sin(sec * 0.45 + cl.x0 * 9) * 0.02 * sr
        const cy = cl.y * sr + bob
        for (const pf of cl.puffs) {
          const p = proj(x + pf.dx * sr * cl.scale, cy + pf.dy * sr * cl.scale, (cl.z + pf.dz) * sr)
          puffs.push({ x: p.x, y: p.y, z: p.z, rad: Math.max(2, pf.r * sr * cl.scale * s3), edge })
        }
      }
      puffs.sort((a, b) => a.z - b.z)
      ctx.save()
      if (puffSp) {
        for (const pf of puffs) {
          const df = 0.55 + 0.45 * Math.max(0, Math.min(1, (pf.z / (sr * 1.2) + 1) / 2))
          ctx.globalAlpha = sceneK * pf.edge * df
          const R = pf.rad * 1.6
          ctx.drawImage(puffSp, pf.x - R, pf.y - R, R * 2, R * 2)
        }
      }
      ctx.restore()
    }
  }

  /* ---------- 立体地图：整体一块 + 悬停板块抬升 ---------- */
  // 所有板块统一颜色（不再区分色块），相邻共享边不生成侧墙，视觉上是一整块立体底座
  const baseTop = mixRgb(pal.c5, pal.c6, 0.35)
  // 板块着色色阶（默认取主题色阶 c3 → c5 → c7 → c9；可用 regionColorScale 覆盖）
  const regionRampColors = (Array.isArray(cfg.regionColorScale) && cfg.regionColorScale.length ? cfg.regionColorScale : [pal.c3, pal.c5, pal.c7, pal.c9]).map((c) => hexToRgb(c))
  const rampColor = (tt) => {
    const t = Math.max(0, Math.min(1, tt))
    if (regionRampColors.length === 1) {
      const c = regionRampColors[0]
      return formatRgba(c[0], c[1], c[2], c[3])
    }
    const f = t * (regionRampColors.length - 1)
    const i = Math.min(regionRampColors.length - 2, Math.floor(f))
    const u = f - i
    const A = regionRampColors[i], B = regionRampColors[i + 1]
    return formatRgba(
      A[0] + (B[0] - A[0]) * u,
      A[1] + (B[1] - A[1]) * u,
      A[2] + (B[2] - A[2]) * u,
      (A[3] ?? 1) + ((B[3] ?? 1) - (A[3] ?? 1)) * u
    )
  }
  const shapeFill = (sh) => {
    if (!sh) return baseTop
    if (sh._colorOverride) return sh._colorOverride
    if (sh._t != null && sh._t >= 0) return rampColor(sh._t)
    return baseTop
  }
  // 悬停高亮：在底色基础上略微提亮，配合抬升与白色描边（保持整块质感，不过度发白）
  const hoverTop = mixRgb(baseTop, '#ffffff', 0.20)
  const wallShades = wallShadeCache || (wallShadeCache = Array.from({ length: 8 }, (_, lv) => mixRgb(pal.c9, pal.c8, Math.min(1, ((lv + 0.5) / 8) * 0.78))))
  shapes.forEach((sh) => {
    const hovered = hoverName.value === sh.name
    const target = cfg.liftOnHover && hovered ? 1 : 0
    // 浮起按原速度平滑上升；鼠标移开后更快复位
    const liftSpeed = target > sh.lift ? 0.24 : 0.82
    sh.lift += (target - sh.lift) * liftSpeed
    if (Math.abs(sh.lift - target) < 0.004) sh.lift = target
    // 聚焦进度独立于「地图浮起」开关：关闭抬升时聚焦模式也能正常淡出其它板块
    const fTarget = cfg.hoverFocus && hovered ? 1 : 0
    const fSpeed = fTarget > sh.focus ? 0.24 : 0.82
    sh.focus += (fTarget - sh.focus) * fSpeed
    if (Math.abs(sh.focus - fTarget) < 0.004) sh.focus = fTarget
  })
  // 聚焦模式：只保留鼠标所在板块的内容，其它板块淡出、其它板块光柱 / 标记 / 扩散点 / 飞线 / 标签隐藏
  const focusName = cfg.hoverFocus ? hoverName.value : ''
  let focusK = 0
  if (focusName) { const fs = shapes.find((x) => x.name === focusName); if (fs) focusK = fs.focus }
  const mapAlpha = (1 - 0.62 * focusK) * mapReveal
  const outerBorderW = Math.max(0.2, Math.min(12, Number(cfg.outerBorderWidth) || 2.2))
  const outerK = outerBorderW / 2.2
  const syw = Math.sin(yaw), cyw = Math.cos(yaw)
  const liftWalls = [], liftTops = []
  const hasOutline = outlineRings.length > 0
  // 预投影外轮廓（顶面 / 底面各一次，供侧墙、底座、流光复用，避免重复投影）
  let olTop = null, olBot = null
  if (hasOutline) {
    olTop = []; olBot = []
    for (let ri = 0; ri < outlineRings.length; ri++) {
      const ring = outlineRings[ri]
      const n = ring.length
      const tp = new Array(n), bp = new Array(n)
      for (let i = 0; i < n; i++) {
        const x = ring[i][0], z = ring[i][1]
        tp[i] = proj(x, DEPTH, z)
        bp[i] = proj(x, 0, z)
      }
      olTop.push(tp); olBot.push(bp)
    }
  }
  // 侧墙：按受光明暗分 8 档批量绘制（每档一次 fill + stroke，替代逐面绘制上千次）
  const wallBuckets = [[], [], [], [], [], [], [], []]
  const wallUnderlay = [] // 全量墙面（含被剔除的侧向/背面墙），作为衬底防止细缝漏底
  if (hasOutline) {
    for (let ri = 0; ri < outlineRings.length; ri++) {
      const ring = outlineRings[ri], sgn = outlineSign[ri]
      const tp = olTop[ri], bp = olBot[ri]
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i], b = ring[i + 1]
        const dx = b[0] - a[0], dz = b[1] - a[1]
        const len = Math.sqrt(dx * dx + dz * dz) || 1
        const nx = (sgn * dz) / len, nz = (-sgn * dx) / len
        wallUnderlay.push(tp[i], tp[i + 1], bp[i + 1], bp[i])
        const lit = 0.55 + 0.45 * Math.abs(nx * -0.45 + nz * -0.55 + 0.7 * Math.sin(pitch))
        const lv = Math.min(7, Math.floor(Math.min(1, lit * 0.78) * 8))
        wallBuckets[lv].push(tp[i], tp[i + 1], bp[i + 1], bp[i])
      }
    }
  }
  // 各板块顶面投影（拾取 + 边界描边；未抬升板块直接复用底座填色）
  const topFaces = []
  shapes.forEach((sh) => {
    const lifted = sh.lift > 0.01
    const yTop = DEPTH + sh.lift * LIFT_H
    const topRingsProj = []
    for (let ri = 0; ri < sh.rings.length; ri++) {
      const ring = sh.rings[ri]
      const n = ring.length
      const pts = new Array(n)
      for (let i = 0; i < n; i++) pts[i] = proj(ring[i][0], yTop, ring[i][1])
      topRingsProj.push(pts)
    }
    screenRings.set(sh, topRingsProj)
    if (lifted) {
      // 抬升板块：顶面 + 全部边缘侧墙（仅悬停时绘制，数量少）
      const shBase = shapeFill(sh)
      liftTops.push({ rings: topRingsProj, fill: mixRgb(shBase, mixRgb(shBase, '#ffffff', 0.20), sh.lift), stroke: cfg.liftBorderColor ? normalizeCssColor(cfg.liftBorderColor) : '#ffffff', lw: 2.2, shape: sh })
      for (let ri = 0; ri < sh.rings.length; ri++) {
        const ring = sh.rings[ri], flags = sh.extFlags[ri], sgn = sh.areaSign[ri]
        const pts = topRingsProj[ri]
        for (let i = 0; i < ring.length - 1; i++) {
          const isExt = flags[i]
          const a = ring[i], b = ring[i + 1]
          const dx = b[0] - a[0], dz = b[1] - a[1]
          const len = Math.sqrt(dx * dx + dz * dz) || 1
          const nx = (sgn * dz) / len, nz = (-sgn * dx) / len
          const yBot = isExt ? 0 : DEPTH - 0.02
          const ba = proj(a[0], yBot, a[1]), bb = proj(b[0], yBot, b[1])
          const ta = pts[i], tb = pts[i + 1]
          const d = (ta.z + tb.z + ba.z + bb.z) / 4
          const lit = 0.65 + 0.35 * Math.abs(nx * -0.45 + nz * -0.55 + 0.7 * Math.sin(pitch))
          liftWalls.push({ depth: d, pts: [ta, tb, bb, ba], fill: mixRgb(pal.c9, pal.c8, Math.min(1, lit * 0.78)), shape: sh })
        }
      }
    } else {
      // 无统一外轮廓时回退：逐板块外墙写入分档桶
      if (!hasOutline) {
        for (let ri = 0; ri < sh.rings.length; ri++) {
          const ring = sh.rings[ri], flags = sh.extFlags[ri], sgn = sh.areaSign[ri]
          const pts = topRingsProj[ri]
          for (let i = 0; i < ring.length - 1; i++) {
            if (!flags[i]) {
              // 内部相邻板块边界也写入衬底，防止深凹槽细缝漏出投影底色
              const ba = proj(ring[i][0], 0, ring[i][1]), bb = proj(ring[i + 1][0], 0, ring[i + 1][1])
              wallUnderlay.push(pts[i], pts[i + 1], bb, ba)
              continue
            }
            const a = ring[i], b = ring[i + 1]
            const dx = b[0] - a[0], dz = b[1] - a[1]
            const len = Math.sqrt(dx * dx + dz * dz) || 1
            const nx = (sgn * dz) / len, nz = (-sgn * dx) / len
            const ba = proj(a[0], 0, a[1]), bb = proj(b[0], 0, b[1])
            const ta = pts[i], tb = pts[i + 1]
            wallUnderlay.push(ta, tb, bb, ba)
            const lit = 0.55 + 0.45 * Math.abs(nx * -0.45 + nz * -0.55 + 0.7 * Math.sin(pitch))
            const lv = Math.min(7, Math.floor(Math.min(1, lit * 0.78) * 8))
            wallBuckets[lv].push(ta, tb, bb, ba)
          }
        }
      }
      topFaces.push({ rings: topRingsProj, shape: sh })
    }
  })
  const drawWall = (f) => {
    const pts = f.pts
    const ta = pts[0], tb = pts[1], bb = pts[2], ba = pts[3]
    const topY = (ta.y + tb.y) / 2
    const botY = (ba.y + bb.y) / 2
    const g = ctx.createLinearGradient(0, topY, 0, Math.max(topY + 1, botY))
    g.addColorStop(0, mixRgb(f.fill, '#ffffff', 0.44))
    g.addColorStop(0.28, mixRgb(f.fill, '#ffffff', 0.10))
    g.addColorStop(0.62, f.fill)
    g.addColorStop(0.86, mixRgb(f.fill, '#000000', 0.06))
    g.addColorStop(1, mixRgb(f.fill, '#000000', 0.26))
    ctx.beginPath()
    ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.lineTo(bb.x, bb.y); ctx.lineTo(ba.x, ba.y); ctx.closePath()
    ctx.fillStyle = g
    ctx.fill()
  }
  const drawTop = (f) => {
    ctx.beginPath()
    f.rings.forEach((pts) => {
      pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y) })
      ctx.lineTo(pts[0].x, pts[0].y)
    })
    ctx.fillStyle = f.fill
    ctx.fill('evenodd')
    if (f.lw > 0) {
      ctx.strokeStyle = f.stroke
      ctx.lineWidth = f.lw
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
  }
  // 按板块数据着色：覆盖在底座顶面之上（纹理透明度同步降低以突出色块）
  const drawRegionFills = () => {
    if (!regionColored) return
    for (let fi = 0; fi < topFaces.length; fi++) {
      const f = topFaces[fi]
      const sh = f.shape
      if (!sh || sh.lift > 0.01) continue
      const fill = shapeFill(sh)
      if (fill === baseTop) continue
      ctx.beginPath()
      f.rings.forEach((pts) => {
        pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y) })
        ctx.lineTo(pts[0].x, pts[0].y)
      })
      ctx.fillStyle = fill
      ctx.fill('evenodd')
      ctx.strokeStyle = fill
      ctx.lineWidth = 0.8
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
  }
  ctx.save()
  ctx.globalAlpha = mapAlpha
  // 0) 地图底部深色底座（平台）：颜色可通过 baseColor 自定义；不传时根据主题深色自动推导；showBase=false 或 baseColor='none' 时不显示
  if (cfg.showBase !== false && cfg.baseColor !== 'none') {
    const BASE_H = 0.1
    // 底座颜色支持透明度（baseColor 可带 alpha，baseOpacity 再整体乘一层透明度），派生明暗色阶时保留该透明度
    let baseRgb
    if (cfg.baseColor) {
      baseRgb = hexToRgb(cfg.baseColor).slice()
    } else {
      const c9 = hexToRgb(pal.c9), dk = hexToRgb('#041018')
      baseRgb = [
        c9[0] + (dk[0] - c9[0]) * 0.55,
        c9[1] + (dk[1] - c9[1]) * 0.55,
        c9[2] + (dk[2] - c9[2]) * 0.55,
        c9[3]
      ]
    }
    const baseOpacity = Math.max(0, Math.min(1, Number(cfg.baseOpacity == null ? 1 : cfg.baseOpacity)))
    baseRgb[3] = (baseRgb[3] == null ? 1 : baseRgb[3]) * baseOpacity
    const mixBaseTo = (col, t) => {
      const C = hexToRgb(col)
      return formatRgba(
        baseRgb[0] + (C[0] - baseRgb[0]) * t,
        baseRgb[1] + (C[1] - baseRgb[1]) * t,
        baseRgb[2] + (C[2] - baseRgb[2]) * t,
        baseRgb[3]
      )
    }
    const baseTopCol = mixBaseTo('#ffffff', 0.08)
    const baseDarkRgb = hexToRgb(mixBaseTo('#000000', 0.32))
    const baseLightRgb = hexToRgb(mixBaseTo('#ffffff', 0.10))
    const baseTone = (lv) => {
      const u = lv / 7
      return formatRgba(
        baseDarkRgb[0] + (baseLightRgb[0] - baseDarkRgb[0]) * u,
        baseDarkRgb[1] + (baseLightRgb[1] - baseDarkRgb[1]) * u,
        baseDarkRgb[2] + (baseLightRgb[2] - baseDarkRgb[2]) * u,
        baseRgb[3]
      )
    }
    let baseRings = []
    // 底座轮廓与地图完全重合，紧贴地图下方，不做任何缩放 / 偏移
    if (hasOutline) {
      baseRings = outlineRings
    } else if (shapes.length) {
      shapes.forEach((sh) => sh.rings.forEach((ring) => baseRings.push(ring)))
    }
    if (baseRings.length) {
      const buckets = [[], [], [], [], [], [], [], []]
      const topRings = []
      baseRings.forEach((ring) => {
        const sgn = ringSignedArea(ring) >= 0 ? 1 : -1
        const tp = new Array(ring.length), bp = new Array(ring.length)
        for (let i = 0; i < ring.length; i++) {
          tp[i] = proj(ring[i][0], 0, ring[i][1])
          bp[i] = proj(ring[i][0], -BASE_H, ring[i][1])
        }
        topRings.push(tp)
        for (let i = 0; i < ring.length - 1; i++) {
          const a = ring[i], b = ring[i + 1]
          const dx = b[0] - a[0], dz = b[1] - a[1]
          const len = Math.sqrt(dx * dx + dz * dz) || 1
          const nx = (sgn * dz) / len, nz = (-sgn * dx) / len
          const lit = 0.55 + 0.45 * Math.abs(nx * -0.45 + nz * -0.55 + 0.7 * Math.sin(pitch))
          const lv = Math.min(7, Math.floor(Math.min(1, lit * 0.78) * 8))
          buckets[lv].push(tp[i], tp[i + 1], bp[i + 1], bp[i])
        }
      })
      ctx.lineJoin = 'round'
      for (let lv = 0; lv < 8; lv++) {
        const arr = buckets[lv]
        if (!arr.length) continue
        const col = baseTone(lv)
        ctx.beginPath()
        for (let q = 0; q < arr.length; q += 4) {
          const ta = arr[q], tb = arr[q + 1], bb = arr[q + 2], ba = arr[q + 3]
          ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.lineTo(bb.x, bb.y); ctx.lineTo(ba.x, ba.y); ctx.closePath()
        }
        ctx.fillStyle = col
        ctx.fill()
        ctx.strokeStyle = col
        ctx.lineWidth = 0.6
        ctx.stroke()
      }
      ctx.beginPath()
      topRings.forEach((pts) => {
        for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y) }
        ctx.lineTo(pts[0].x, pts[0].y)
      })
      ctx.fillStyle = baseTopCol
      ctx.fill('evenodd')
      ctx.strokeStyle = baseTopCol
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  // 0-0) 地图底部软阴影：水彩晕染般的薄雾落影，边缘柔和、靠近地图处向内渐深
  {
    ctx.save()
    ctx.globalAlpha = mapReveal
    const cw = canvasEl.width, chh = canvasEl.height
    if (!shadowCanvas) { shadowCanvas = document.createElement('canvas'); shadowCtx = shadowCanvas.getContext('2d') }
    // 阴影颜色固定使用主题色的不透明 RGB（不受主题透明度 / 自定义透明度影响），保持阴影深浅稳定
    const shadowRgb = [rgbC9[0], rgbC9[1], rgbC9[2]]
    // 阴影只与投影 / 几何 / 主题色有关：视角静止或仅动画播放时直接复用离屏缓存，避免每帧重复高斯模糊
    const shadowKey = [
      cw, chh, dpr, yaw.toFixed(4), pitch.toFixed(4), view.scale.toFixed(3),
      view.cx.toFixed(1), view.cy.toFixed(1), projK.toFixed(3), fitVersion, shadowRgb.join(','), hasOutline ? 1 : 0
    ].join('|')
    if (shadowKey !== shadowCacheKey || shadowCanvas.width !== cw || shadowCanvas.height !== chh) {
      if (shadowCanvas.width !== cw || shadowCanvas.height !== chh) { shadowCanvas.width = cw; shadowCanvas.height = chh }
      const sc = shadowCtx
      sc.setTransform(1, 0, 0, 1, 0, 0)
      sc.clearRect(0, 0, cw, chh)
      sc.setTransform(dpr, 0, 0, dpr, 0, 0)
      const traceFootprint = (t) => {
        t.beginPath()
        if (hasOutline) {
          for (let ri = 0; ri < olBot.length; ri++) {
            const pts = olBot[ri]
            for (let i = 0; i < pts.length; i++) { if (i === 0) t.moveTo(pts[i].x, pts[i].y); else t.lineTo(pts[i].x, pts[i].y) }
            t.closePath()
          }
        } else {
          shapes.forEach((sh) => sh.rings.forEach((ring) => {
            for (let i = 0; i < ring.length; i++) {
              const p = proj(ring[i][0], 0, ring[i][1])
              if (i === 0) t.moveTo(p.x, p.y); else t.lineTo(p.x, p.y)
            }
            t.closePath()
          }))
        }
      }
      const stamp = (aShadow, blur, ox, oy) => {
        sc.save()
        sc.lineJoin = 'round'
        traceFootprint(sc)
        sc.fillStyle = rgba(shadowRgb, 1)
        sc.shadowColor = rgba(shadowRgb, aShadow)
        sc.shadowBlur = blur
        sc.shadowOffsetX = ox
        sc.shadowOffsetY = oy
        sc.fill('evenodd')
        sc.restore()
      }
      // 用透明填充 + 独立投影颜色生成多层「只有阴影」的图层
      stamp(0.34, 54, 8, 34)
      stamp(0.36, 30, 4, 20)
      stamp(0.30, 14, 2, 8)
      // 移除轮廓内部的阴影，只保留轮廓外溢出的柔和阴影
      sc.save()
      sc.globalCompositeOperation = 'destination-out'
      traceFootprint(sc)
      sc.fillStyle = '#000'
      sc.fill('evenodd')
      sc.restore()
      shadowCacheKey = shadowKey
    }
    ctx.drawImage(shadowCanvas, 0, 0, W, H)
    ctx.restore()
  }
  // 0) 地图周边流光：底座根部的地面外溢柔光（复用外轮廓底面投影）
  if (hasOutline && cfg.showEdgeGlow && (cfg.edgeGlowStyle || 'flow') !== 'none' && edgeReveal > 0) {
    ctx.save()
    ctx.globalAlpha = mapAlpha * edgeReveal
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let ri = 0; ri < olBot.length; ri++) {
      const pts = olBot[ri]
      for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y) }
      ctx.lineTo(pts[0].x, pts[0].y)
    }
    ctx.strokeStyle = rgba(rgbC6, 0.15); ctx.lineWidth = 10 * edgeScale; ctx.stroke()
    ctx.restore()
  }
  // 1) 外侧墙：按受光分档 + 每面沿墙高平滑渐变（顶部受光亮、底部压暗），无分层条纹
  {
    const shades = wallShades
    ctx.lineJoin = 'round'
    // 墙体底层衬底：覆盖相邻面之间的抗锯齿细缝，避免露出底色形成黑色细线
    {
      ctx.save()
      ctx.beginPath()
      for (let i = 0; i < wallUnderlay.length; i += 4) {
        const ta = wallUnderlay[i], tb = wallUnderlay[i + 1], bb = wallUnderlay[i + 2], ba = wallUnderlay[i + 3]
        ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.lineTo(bb.x, bb.y); ctx.lineTo(ba.x, ba.y); ctx.closePath()
      }
      ctx.fillStyle = shades[4]
      ctx.fill()
      ctx.restore()
    }
    for (let lv = 0; lv < 8; lv++) {
      const arr = wallBuckets[lv]
      if (!arr.length) continue
      const base = shades[lv]
      const topCol = mixRgb(base, '#ffffff', 0.44)
      const highCol = mixRgb(base, '#ffffff', 0.10)
      const lowCol = mixRgb(base, '#000000', 0.06)
      const botCol = mixRgb(base, '#000000', 0.26)
      for (let i = 0; i < arr.length; i += 4) {
        const ta = arr[i], tb = arr[i + 1], bb = arr[i + 2], ba = arr[i + 3]
        const topY = (ta.y + tb.y) / 2
        const botY = (ba.y + bb.y) / 2
        const g = ctx.createLinearGradient(0, topY, 0, Math.max(topY + 1, botY))
        g.addColorStop(0, topCol)
        g.addColorStop(0.28, highCol)
        g.addColorStop(0.62, base)
        g.addColorStop(0.86, lowCol)
        g.addColorStop(1, botCol)
        ctx.beginPath()
        ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.lineTo(bb.x, bb.y); ctx.lineTo(ba.x, ba.y); ctx.closePath()
        ctx.fillStyle = g
        ctx.fill()
      }
    }
  }
  // 2) 整块底座顶面（复用外轮廓顶面投影）
  // 地图渐变色：顶面按投影包围盒做斜向线性渐变（主题色 c4 → 底色 → c6，随主题 / 自定义色组动态变化）；关闭时使用单色底色
  const mapGradColors = (cfg.mapGradient !== false && Array.isArray(cfg.mapGradientColors))
    ? cfg.mapGradientColors.filter((c) => typeof c === 'string' && c.trim())
    : []
  const mapCustomGrad = mapGradColors.length >= 2
  const mapSurfaceFill = (() => {
    if (cfg.mapGradient === false) return baseTop
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    const acc = (pts) => {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y
      }
    }
    if (hasOutline) olTop.forEach(acc)
    else topFaces.forEach((f) => f.rings.forEach(acc))
    if (!isFinite(minX) || !isFinite(minY)) return baseTop
    const g = ctx.createLinearGradient(minX, minY, maxX, maxY)
    if (mapCustomGrad) {
      // 自定义渐变色组（如 黄 → 蓝）：按传入顺序均匀分布色标
      mapGradColors.forEach((c, i) => g.addColorStop(i / (mapGradColors.length - 1), c.trim()))
    } else {
      g.addColorStop(0, mixRgb(pal.c4, '#ffffff', 0.28))
      g.addColorStop(0.45, baseTop)
      g.addColorStop(1, pal.c7)
    }
    return g
  })()
  // 内部板块分界线向下挤出立体侧壁（与外围侧墙同一套受光分档着色，裁剪在各自板块内，形成与红框外围墙一致的分块视觉效果）
  const drawInnerBevels = () => {
    if (!cfg.innerWall) return
    const BEVEL_H = 1.35
    const bevelY = DEPTH - BEVEL_H
    const shades = wallShades
    shapes.forEach((sh) => {
      if (sh.lift > 0.01) return
      const ringsP = screenRings.get(sh)
      if (!ringsP) return
      ctx.save()
      ctx.beginPath()
      ringsP.forEach((pts) => {
        for (let k = 0; k < pts.length; k++) { if (k === 0) ctx.moveTo(pts[k].x, pts[k].y); else ctx.lineTo(pts[k].x, pts[k].y) }
        ctx.lineTo(pts[0].x, pts[0].y)
      })
      ctx.clip('evenodd')
      const buckets = [[], [], [], [], [], [], [], []]
      for (let ri = 0; ri < sh.rings.length; ri++) {
        const ring = sh.rings[ri], flags = sh.extFlags[ri], sgn = sh.areaSign[ri], topPts = ringsP[ri]
        if (!ring || !topPts) continue
        for (let i = 0; i < ring.length - 1; i++) {
          if (flags && flags[i]) continue // 仅内部共享边绘制内壁；外轮廓边已有外围侧墙
          const a = ring[i], b = ring[i + 1]
          const dx = b[0] - a[0], dz = b[1] - a[1]
          const len = Math.sqrt(dx * dx + dz * dz) || 1
          const nx = (sgn * dz) / len, nz = (-sgn * dx) / len
          const lit = 0.55 + 0.45 * Math.abs(nx * -0.45 + nz * -0.55 + 0.7 * Math.sin(pitch))
          const lv = Math.min(7, Math.floor(Math.min(1, lit * 0.78) * 8))
          const ba = proj(a[0], bevelY, a[1]), bb = proj(b[0], bevelY, b[1])
          buckets[lv].push(topPts[i], topPts[i + 1], bb, ba)
        }
      }
      ctx.lineJoin = 'round'
      for (let lv = 0; lv < 8; lv++) {
        const arr = buckets[lv]
        if (!arr.length) continue
        ctx.beginPath()
        for (let q = 0; q < arr.length; q += 4) {
          const ta = arr[q], tb = arr[q + 1], bb = arr[q + 2], ba = arr[q + 3]
          ctx.moveTo(ta.x, ta.y); ctx.lineTo(tb.x, tb.y); ctx.lineTo(bb.x, bb.y); ctx.lineTo(ba.x, ba.y); ctx.closePath()
        }
        ctx.fillStyle = shades[lv]
        ctx.fill()
        ctx.strokeStyle = shades[lv]
        ctx.lineWidth = 0.5
        ctx.stroke()
      }
      ctx.restore()
    })
  }
  if (hasOutline) {
    ctx.beginPath()
    for (let ri = 0; ri < olTop.length; ri++) {
      const pts = olTop[ri]
      for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y) }
      ctx.lineTo(pts[0].x, pts[0].y)
    }
    ctx.fillStyle = mapSurfaceFill
    ctx.fill('evenodd')
    ctx.strokeStyle = cfg.outerBorderColor ? normalizeCssColor(cfg.outerBorderColor) : baseTop
    ctx.lineWidth = outerBorderW
    ctx.lineJoin = 'round'
    ctx.stroke()
    if (!mapCustomGrad) drawRegionFills()
    drawMapTexture(DEPTH, () => {
      for (let ri = 0; ri < olTop.length; ri++) {
        const pts = olTop[ri]
        for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y) }
        ctx.lineTo(pts[0].x, pts[0].y)
      }
    }, mapAlpha)
    drawInnerBevels()
  } else if (topFaces.length) {
    ctx.beginPath()
    topFaces.forEach((f) => f.rings.forEach((pts) => { pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y) }); ctx.lineTo(pts[0].x, pts[0].y) }))
    ctx.fillStyle = mapSurfaceFill
    ctx.fill('evenodd')
    ctx.strokeStyle = cfg.outerBorderColor ? normalizeCssColor(cfg.outerBorderColor) : baseTop
    ctx.lineWidth = outerBorderW
    ctx.lineJoin = 'round'
    ctx.stroke()
    if (!mapCustomGrad) drawRegionFills()
    drawMapTexture(DEPTH, () => {
      topFaces.forEach((f) => f.rings.forEach((pts) => { pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y) }); ctx.lineTo(pts[0].x, pts[0].y) }))
    }, mapAlpha)
    drawInnerBevels()
  }
  // 板块边界线：所有未抬升板块合并为一次描边
  if (topFaces.length) {
    ctx.beginPath()
    for (let si = 0; si < topFaces.length; si++) {
      const rings = topFaces[si].rings
      for (let ri = 0; ri < rings.length; ri++) {
        const pts = rings[ri]
        for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y) }
        ctx.lineTo(pts[0].x, pts[0].y)
      }
    }
    ctx.strokeStyle = cfg.regionBorderColor ? normalizeCssColor(cfg.regionBorderColor) : 'rgba(255,255,255,.5)'
    ctx.lineWidth = 1
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
  // 2.5) 地图周边流光：顶边轮廓柔光 + 样式化边界动效（flow 巡游流光 / breath 呼吸 / dash 虚线流动）
  if (hasOutline && cfg.showEdgeGlow && (cfg.edgeGlowStyle || 'flow') !== 'none' && edgeReveal > 0) {
    ctx.save()
    const outerGlowRgb = cfg.outerBorderColor ? hexToRgb(cfg.outerBorderColor) : rgbC4
    const whiteLineCss = (alpha) => cfg.outerBorderColor ? rgba(outerGlowRgb, alpha) : `rgba(255,255,255,${alpha})`
    ctx.globalAlpha = mapAlpha * edgeReveal
    ctx.lineJoin = 'round'
    let total = 0
    ctx.beginPath()
    for (let ri = 0; ri < olTop.length; ri++) {
      const pts = olTop[ri]
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length]
        if (i === 0) ctx.moveTo(a.x, a.y); else ctx.lineTo(a.x, a.y)
        total += Math.hypot(b.x - a.x, b.y - a.y)
      }
      ctx.lineTo(pts[0].x, pts[0].y)
    }
    ctx.strokeStyle = rgba(outerGlowRgb, 0.3); ctx.lineWidth = 5 * edgeScale * outerK; ctx.stroke()
    ctx.strokeStyle = whiteLineCss(0.92); ctx.lineWidth = Math.max(0.6, 1.5 * edgeScale * outerK); ctx.stroke()
    const egStyle = cfg.edgeGlowStyle || 'flow'
    if (total > 20) {
      if (egStyle === 'breath') {
        // 呼吸：边界光晕宽度 / 亮度周期变化
        const br = 0.5 + 0.5 * Math.sin(sec * 2.2)
        ctx.strokeStyle = rgba(outerGlowRgb, 0.2 + 0.32 * br)
        ctx.lineWidth = (8 + 6 * br) * edgeScale * outerK
        ctx.stroke()
        ctx.strokeStyle = whiteLineCss((0.7 + 0.28 * br).toFixed(3))
        ctx.lineWidth = Math.max(1, 2.4 * edgeScale * outerK)
        ctx.stroke()
      } else if (egStyle === 'dash') {
        // 虚线：沿边界匀速流动的发光虚线
        ctx.save()
        ctx.lineCap = 'round'
        const dash = Math.max(8, total * 0.012), gap = dash * 1.15
        ctx.setLineDash([dash, gap])
        ctx.lineDashOffset = -((sec * total * 0.08) % (dash + gap))
        ctx.strokeStyle = rgba(outerGlowRgb, 0.25); ctx.lineWidth = 7 * edgeScale * outerK; ctx.stroke()
        ctx.strokeStyle = rgba(outerGlowRgb, 0.85); ctx.lineWidth = 3.2 * edgeScale * outerK; ctx.stroke()
        ctx.strokeStyle = whiteLineCss(0.95); ctx.lineWidth = Math.max(0.6, 1.5 * edgeScale * outerK); ctx.stroke()
        ctx.restore()
      } else {
        // flow（默认）：单个大流光沿边界巡游一圈 + 头部光晕
        const dashLen = total * 0.18
        const speed = total * 0.03
        const D = ((sec * speed) % total + total) % total
        ctx.lineCap = 'round'
        ctx.setLineDash([dashLen, Math.max(1, total - dashLen)])
        ctx.lineDashOffset = -D
        ctx.strokeStyle = rgba(outerGlowRgb, 0.45); ctx.lineWidth = 7 * edgeScale * outerK; ctx.stroke()
        ctx.strokeStyle = whiteLineCss(0.98); ctx.lineWidth = 3 * edgeScale * outerK; ctx.stroke()
        let target = (D + dashLen) % total
        let hx = 0, hy = 0
        outer: for (let ri = 0; ri < olTop.length; ri++) {
          const pts = olTop[ri]
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length]
            const d = Math.hypot(b.x - a.x, b.y - a.y)
            if (target <= d) {
              const u = d ? target / d : 0
              hx = a.x + (b.x - a.x) * u; hy = a.y + (b.y - a.y) * u
              break outer
            }
            target -= d
          }
        }
        const hgR = 10 * edgeScale
        const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hgR)
        hg.addColorStop(0, rgba(outerGlowRgb, 0.62)); hg.addColorStop(0.4, rgba(outerGlowRgb, 0.3)); hg.addColorStop(1, rgba(outerGlowRgb, 0))
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, hgR, 0, Math.PI * 2); ctx.fill()
        ctx.setLineDash([])
      }
    }
    ctx.restore()
  }
  ctx.restore()
  ctx.globalAlpha = 1
  // 3) 悬停抬升的板块：原位凹槽 + 投影 + 抬起的侧墙与顶面
  const liftedShapes = shapes.filter((sh) => sh.lift > 0.01)
  liftedShapes.sort((a, b) => proj(a.cx, DEPTH, a.cz).z - proj(b.cx, DEPTH, b.cz).z)
  liftedShapes.forEach((sh) => {
    const k = Math.min(1, sh.lift)
    // 抬升板块投射在周围板块上的柔和阴影（右下方向）
    ctx.beginPath()
    sh.rings.forEach((ring) => {
      ring.forEach(([x, z], i) => { const p = proj(x + 1.9 * k, DEPTH + 0.02, z + 2.2 * k); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y) })
      ctx.closePath()
    })
    ctx.fillStyle = `rgba(6, 32, 27, ${0.16 * k})`
    ctx.fill('evenodd')
    // 抬升后的完整立体块：所有可见侧墙 + 顶面（有厚度，不再只是一层薄片）
    liftWalls.filter((f) => f.shape === sh).sort((a, b) => a.depth - b.depth).forEach(drawWall)
    const tops = liftTops.filter((f) => f.shape === sh)
    tops.forEach(drawTop)
    if (tops.length) {
      drawMapTexture(DEPTH + sh.lift * LIFT_H, () => {
        tops.forEach((f) => f.rings.forEach((pts) => { pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y) }); ctx.lineTo(pts[0].x, pts[0].y) }))
      }, mapReveal)
    }
  })

  // ---------- 标记：扩散点 / 普通点 / 图片标记（时间轴：地图出现后依次弹出） ----------
  const poiZk = Math.max(0.45, Math.min(3, zoom))
  const poiElapsed = t - (poiTimelineBase || timelineBase)
  const poiIntroOf = (m) => {
    const idx = m.order != null ? m.order : 0
    const k = Math.max(0, Math.min(1, (poiElapsed - (POI_START + idx * POI_STAGGER)) / POI_DUR))
    const e = 1 - Math.pow(1 - k, 3)
    return { k, e, scale: 0.45 + 0.55 * e, alpha: Math.min(1, k * 1.6) }
  }
  const traceGroundRing = (cx, cz, radius, yGround) => {
    ctx.beginPath()
    for (let si = 0; si <= 24; si++) {
      const a = (Math.PI * 2 * si) / 24
      const p = proj(cx + Math.cos(a) * radius, yGround, cz + Math.sin(a) * radius)
      if (si === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
  }
  const traceRoundRect = (x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }
  // 文字标签样式：plain 纯文字 / pill 胶囊 / tech 科技框（按分组颜色区分）
  const drawLabelPlate = (text, sx, sy, style, colorHex, fs) => {
    const accent = hexToRgb(colorHex || pal.c8 || '#5faeee')
    ctx.save()
    ctx.font = `700 ${fs}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    const tw = ctx.measureText(text).width || fs * text.length * 0.9
    ctx.shadowColor = 'rgba(6, 20, 32, .34)'
    ctx.shadowBlur = fs * 0.55
    ctx.shadowOffsetY = fs * 0.14
    if (style === 'tech') {
      const padX = fs * 0.72, padY = fs * 0.36
      const w = tw + padX * 2, h = fs + padY * 2
      const x = sx - w / 2, y = sy - h / 2
      const cut = Math.min(h * 0.34, fs * 0.46)
      ctx.beginPath()
      ctx.moveTo(x + cut, y)
      ctx.lineTo(x + w, y)
      ctx.lineTo(x + w, y + h - cut)
      ctx.lineTo(x + w - cut, y + h)
      ctx.lineTo(x, y + h)
      ctx.lineTo(x, y + cut)
      ctx.closePath()
      const deep = hexToRgb(mixRgb(colorHex || pal.c8 || '#5faeee', '#0b1f2e', 0.72))
      ctx.fillStyle = rgba(deep, 0.93)
      ctx.fill()
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
      ctx.strokeStyle = rgba(accent, 0.9)
      ctx.lineWidth = Math.max(1, fs * 0.1)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(text, sx, sy + fs * 0.02)
    } else {
      // pill 胶囊
      const dot = fs * 0.44
      const padX = fs * 0.78, padY = fs * 0.34
      const w = tw + padX * 2 + dot, h = fs + padY * 2
      const x = sx - w / 2, y = sy - h / 2
      traceRoundRect(x, y, w, h, h / 2)
      ctx.fillStyle = 'rgba(255,255,255,.94)'
      ctx.fill()
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
      ctx.strokeStyle = rgba(accent, 0.62)
      ctx.lineWidth = Math.max(1, fs * 0.1)
      ctx.stroke()
      ctx.beginPath(); ctx.arc(x + padX * 0.72, sy, fs * 0.17, 0, Math.PI * 2)
      ctx.fillStyle = rgba(accent, 1); ctx.fill()
      ctx.fillStyle = 'rgba(22, 42, 58, .92)'
      ctx.fillText(text, sx + dot * 0.5, sy + fs * 0.02)
    }
    ctx.restore()
  }
  const drawPoiLabel = (text, sx, sy, alpha = 1, style = 'plain', colorHex = '') => {
    if (!text || alpha <= 0.01 || !cfg.showText) return
    const fs = 12.5 * poiZk * textScale
    if (style === 'pill' || style === 'tech') {
      ctx.save()
      ctx.globalAlpha = alpha
      drawLabelPlate(text, sx, sy, style, colorHex, fs)
      ctx.restore()
      return
    }
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.font = `700 ${fs}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`
    ctx.strokeStyle = mapTextStrokeRgb ? rgba(mapTextStrokeRgb, 0.86) : 'rgba(6, 32, 27, .72)'
    ctx.lineWidth = Math.max(2, 3.6 * poiZk * textScale)
    ctx.strokeText(text, sx, sy)
    ctx.fillStyle = mapTextFill
    ctx.fillText(text, sx, sy)
    ctx.restore()
  }
  const drawDotMarker = (m, sx, sy, colorRgb, radius, alpha = 1) => {
    const rr = radius * (hoverPoi === m ? 1.25 : 1)
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.beginPath(); ctx.arc(sx, sy, rr * 2.1, 0, Math.PI * 2); ctx.fillStyle = rgba(colorRgb, 0.16); ctx.fill()
    ctx.beginPath(); ctx.arc(sx, sy, rr + Math.max(1.6, rr * 0.22), 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill()
    ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fillStyle = rgba(colorRgb, 1); ctx.fill()
    ctx.beginPath(); ctx.arc(sx - rr * 0.28, sy - rr * 0.28, rr * 0.3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill()
    ctx.restore()
    return rr
  }
  const drawPinMarker = (m, sx, sy, colorRgb, radius, alpha = 1) => {
    const r = radius * (hoverPoi === m ? 1.16 : 1)
    const R = r * 1.16
    const cy = sy - R * 1.78
    ctx.save()
    ctx.globalAlpha = alpha
    // 地面投影 + 柔和外发光
    ctx.beginPath(); ctx.ellipse(sx, sy, R * 0.82, R * 0.3, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(6, 32, 27, .22)'; ctx.fill()
    const glow = ctx.createRadialGradient(sx, cy, R * 0.5, sx, cy, R * 2.5)
    glow.addColorStop(0, rgba(colorRgb, 0.2)); glow.addColorStop(1, rgba(colorRgb, 0))
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, cy, R * 2.5, 0, Math.PI * 2); ctx.fill()
    // 水滴形图钉（平滑贝塞尔，无拼接感）
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.bezierCurveTo(sx - R * 0.15, sy - R * 0.38, sx - R * 0.74, cy + R * 0.72, sx - R * 0.93, cy + R * 0.28)
    ctx.bezierCurveTo(sx - R * 1.18, cy - R * 0.12, sx - R * 0.86, cy - R * 1.05, sx, cy - R * 1.05)
    ctx.bezierCurveTo(sx + R * 0.86, cy - R * 1.05, sx + R * 1.18, cy - R * 0.12, sx + R * 0.93, cy + R * 0.28)
    ctx.bezierCurveTo(sx + R * 0.74, cy + R * 0.72, sx + R * 0.15, sy - R * 0.38, sx, sy)
    ctx.closePath()
    ctx.fillStyle = rgba(colorRgb, 1)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,.96)'
    ctx.lineWidth = Math.max(1.6, R * 0.2)
    ctx.lineJoin = 'round'
    ctx.stroke()
    // 中心白色圆孔 + 小色点 + 高光
    ctx.beginPath(); ctx.arc(sx, cy, R * 0.43, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.97)'; ctx.fill()
    ctx.beginPath(); ctx.arc(sx, cy, R * 0.23, 0, Math.PI * 2); ctx.fillStyle = rgba(colorRgb, 1); ctx.fill()
    ctx.beginPath(); ctx.arc(sx - R * 0.2, cy - R * 0.24, R * 0.12, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fill()
    ctx.restore()
    return R * 2.9
  }
  const drawRingMarker = (m, sx, sy, colorRgb, radius, alpha = 1) => {
    const r = radius * (hoverPoi === m ? 1.18 : 1)
    const R = r * 1.85
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.beginPath(); ctx.arc(sx, sy, R * 1.35, 0, Math.PI * 2); ctx.fillStyle = rgba(colorRgb, 0.12); ctx.fill()
    ctx.beginPath(); ctx.arc(sx, sy, R, 0, Math.PI * 2); ctx.strokeStyle = rgba(colorRgb, 0.95); ctx.lineWidth = Math.max(2, r * 0.34); ctx.stroke()
    ctx.strokeStyle = rgba(colorRgb, 0.75); ctx.lineWidth = Math.max(1.2, r * 0.2)
    for (let q = 0; q < 4; q++) {
      const a = q * Math.PI / 2 + Math.PI / 4
      ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * R * 1.2, sy + Math.sin(a) * R * 1.2); ctx.lineTo(sx + Math.cos(a) * R * 1.55, sy + Math.sin(a) * R * 1.55); ctx.stroke()
    }
    ctx.beginPath(); ctx.arc(sx, sy, R * 0.46, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill()
    ctx.beginPath(); ctx.arc(sx, sy, R * 0.28, 0, Math.PI * 2); ctx.fillStyle = rgba(colorRgb, 1); ctx.fill()
    ctx.restore()
    return R * 1.35
  }
  poiData.forEach((m) => {
    if (m.type !== 'ripple') return
    const it = poiIntroOf(m)
    m._appear = it.k
    if (it.k <= 0) { m._r = 0; return }
    // 聚焦模式：只保留当前板块的扩散点，其它板块随聚焦淡出隐藏
    if (focusName && m.ownerName !== focusName) {
      const focusOpP = Math.max(0, 1 - focusK)
      if (focusOpP <= 0.02) { m._r = 0; return }
      it.alpha *= focusOpP
    }
    const rgbP = hexToRgb(m.color || pal.c6)
    const yGround = markerBaseY(m.x, m.z) + 0.05
    const base = proj(m.x, yGround, m.z)
    const rippleScale = Math.max(0.2, Math.min(5, Number(cfg.rippleSize) || 1))
    const maxR = (m.size ? Math.max(1.5, Number(m.size)) : 9) * 0.52 * rippleScale * it.scale
    const dur = m.duration ? Math.max(500, Number(m.duration)) : 2200
    const style = cfg.rippleStyle || m.style || 'wave'
    ctx.save()
    ctx.globalAlpha = it.alpha
    if (style === 'radar') {
      // 样式 2 · 雷达：外环 + 内环 + 刻度 + 十字线 + 慢速渐变拖尾扫描扇形 + 前沿亮线（范围已缩小）
      const sweepA = (sec * 1.15 + m.phase) % (Math.PI * 2)
      const c0 = proj(m.x, yGround, m.z)
      traceGroundRing(m.x, m.z, maxR, yGround)
      ctx.strokeStyle = rgba(rgbP, 0.55); ctx.lineWidth = 1.3; ctx.stroke()
      traceGroundRing(m.x, m.z, maxR * 0.56, yGround)
      ctx.strokeStyle = rgba(rgbP, 0.28); ctx.lineWidth = 1; ctx.stroke()
      // 十字准线
      for (let q = 0; q < 2; q++) {
        const aa = q * Math.PI / 2
        const p1 = proj(m.x + Math.cos(aa) * maxR, yGround, m.z + Math.sin(aa) * maxR)
        const p2 = proj(m.x - Math.cos(aa) * maxR, yGround, m.z - Math.sin(aa) * maxR)
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y)
        ctx.strokeStyle = rgba(rgbP, 0.11); ctx.lineWidth = 0.9; ctx.stroke()
      }
      // 刻度（每 30°，90° 加长）
      for (let deg = 0; deg < 360; deg += 30) {
        const a = (deg * Math.PI) / 180
        const r1 = maxR * (deg % 90 === 0 ? 0.82 : 0.88)
        const p1 = proj(m.x + Math.cos(a) * r1, yGround, m.z + Math.sin(a) * r1)
        const p2 = proj(m.x + Math.cos(a) * maxR, yGround, m.z + Math.sin(a) * maxR)
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y)
        ctx.strokeStyle = rgba(rgbP, deg % 90 === 0 ? 0.55 : 0.3)
        ctx.lineWidth = deg % 90 === 0 ? 1.3 : 0.9
        ctx.stroke()
      }
      // 扫描拖尾扇形（多段渐隐）
      const trailSpan = 1.05
      const slices = 8
      for (let j = 0; j < slices; j++) {
        const a1 = sweepA - trailSpan * (1 - j / slices)
        const a2 = sweepA - trailSpan * (1 - (j + 1) / slices)
        const al = 0.015 + 0.17 * Math.pow((j + 1) / slices, 2)
        ctx.beginPath(); ctx.moveTo(c0.x, c0.y)
        for (let si = 0; si <= 4; si++) {
          const a = a1 + (a2 - a1) * (si / 4)
          const p = proj(m.x + Math.cos(a) * maxR * 0.97, yGround, m.z + Math.sin(a) * maxR * 0.97)
          ctx.lineTo(p.x, p.y)
        }
        ctx.closePath(); ctx.fillStyle = rgba(rgbP, al); ctx.fill()
      }
      // 前沿亮线 + 光晕 + 扫掠端点
      const lead = proj(m.x + Math.cos(sweepA) * maxR, yGround, m.z + Math.sin(sweepA) * maxR)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(lead.x, lead.y)
      ctx.strokeStyle = rgba(rgbP, 0.2); ctx.lineWidth = 4.2; ctx.stroke()
      ctx.strokeStyle = rgba(rgbP, 0.92); ctx.lineWidth = 1.5; ctx.stroke()
      ctx.beginPath(); ctx.arc(lead.x, lead.y, 1.9, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill()
      ctx.restore()
    } else {
      // 样式 1 · 波纹（默认）：三层扩散圆环
      const N = 3
      for (let k = 0; k < N; k++) {
        const ph = ((((sec * 1000) / dur) + k / N + m.phase) % 1 + 1) % 1
        const r = maxR * (0.12 + 0.88 * ph)
        const a = (1 - ph) * 0.55
        traceGroundRing(m.x, m.z, r, yGround)
        ctx.fillStyle = rgba(rgbP, a * 0.18); ctx.fill()
        ctx.strokeStyle = rgba(rgbP, Math.min(1, a * 1.35)); ctx.lineWidth = 1.6 * (1 - ph * 0.45); ctx.stroke()
      }
    }
    const cr = drawDotMarker(m, base.x, base.y, rgbP, 4.6 * poiZk * it.scale)
    ctx.restore()
    m._r = Math.max(14, cr + 10)
    if (m.label && cfg.showRippleLabels) drawPoiLabel(m.label, base.x, base.y + cr + 13 * poiZk * textScale, it.alpha, cfg.rippleLabelStyle || 'plain', m.color || pal.c6)
  })

  // ---------- 标记：普通点 / 图片标记（时间轴：地图出现后依次弹出） ----------
  poiData.forEach((m) => {
    if (m.type === 'ripple') return
    const it = poiIntroOf(m)
    m._appear = it.k
    if (it.k <= 0) { m._w = 0; m._h = 0; m._r = 0; return }
    // 聚焦模式：只保留当前板块的标记与标签，其它板块随聚焦淡出隐藏
    if (focusName && m.ownerName !== focusName) {
      const focusOpP = Math.max(0, 1 - focusK)
      if (focusOpP <= 0.02) { m._appear = 0; m._w = 0; m._h = 0; m._r = 0; return }
      it.alpha *= focusOpP
      m._appear = it.k * focusOpP
    }
    const yb = markerBaseY(m.x, m.z) + 0.06
    const p = proj(m.x, yb, m.z)
    const hov = hoverPoi === m
    const markerScale = Math.max(0.2, Math.min(5, Number(cfg.markerSize) || 1))
    const gMarkerStyle = cfg.markerStyle || ''
    // 统一标记点样式时忽略数据项各自的 size，保证同一种样式大小一致
    const baseR = (gMarkerStyle ? 5.5 : (m.size ? Number(m.size) / 2 : 5.5)) * markerScale
    const rgbP = hexToRgb(m.color || pal.c8)
    const wantImage = gMarkerStyle ? gMarkerStyle === 'image' : m.type === 'image'
    if (wantImage) {
      const imgSrc = gMarkerStyle === 'image' ? (m.image || markerFallbackSrc(m.color || pal.c8)) : m.image
      const rec = loadImageEntry(imgSrc)
      const img = rec && rec.ready ? rec.img : null
      if (img) {
        const style = gMarkerStyle ? 'plain' : (m.style || 'plain')
        const imgAspect = (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height)
        if (style === 'circle' || style === 'square') {
          const rawSize = (gMarkerStyle ? 34 : (Array.isArray(m.size) && m.size.length >= 2 ? Math.max(Number(m.size[0]), Number(m.size[1])) : (Number(m.size) || 40))) * markerScale
          const S2 = rawSize * poiZk * (0.72 + 0.28 * it.e) * (hov ? 1.12 : 1)
          traceGroundRing(m.x, m.z, Math.max(0.7, 1.2 + S2 / (15 * Math.max(1, view.scale))), markerBaseY(m.x, m.z) + 0.03)
          ctx.fillStyle = 'rgba(6, 32, 27, .22)'; ctx.fill()
          ctx.save()
          ctx.globalAlpha = it.alpha
          if (style === 'circle') {
            const R = S2 / 2, cy = p.y - R
            ctx.beginPath(); ctx.arc(p.x, cy, R + 3.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill()
            ctx.beginPath(); ctx.arc(p.x, cy, R + 3.5, 0, Math.PI * 2); ctx.strokeStyle = rgba(rgbP, 0.9); ctx.lineWidth = 2.2; ctx.stroke()
            ctx.save(); ctx.beginPath(); ctx.arc(p.x, cy, R, 0, Math.PI * 2); ctx.clip()
            let dw = S2, dh = S2
            if (imgAspect > 1) dw = S2 * imgAspect; else dh = S2 / imgAspect
            ctx.drawImage(img, p.x - dw / 2, cy - dh / 2, dw, dh)
            ctx.restore()
            m._w = 2 * R + 7; m._h = 2 * R + 7; m._r = 0
            ctx.restore()
            if (m.label && cfg.showMarkerLabels) drawPoiLabel(m.label, p.x, p.y + 14 * poiZk * textScale, it.alpha, cfg.markerLabelStyle || 'plain', m.color || pal.c8)
            return
          }
          const W2 = S2 * 1.08
          const left = p.x - W2 / 2, topY = p.y - W2
          traceRoundRect(left - 3, topY - 3, W2 + 6, W2 + 6, 10 * poiZk); ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill()
          ctx.strokeStyle = rgba(rgbP, 0.9); ctx.lineWidth = 2; ctx.stroke()
          traceRoundRect(left, topY, W2, W2, 8 * poiZk)
          ctx.save(); ctx.clip()
          let dw = W2, dh = W2
          if (imgAspect > 1) dw = W2 * imgAspect; else dh = W2 / imgAspect
          ctx.drawImage(img, p.x - dw / 2, topY + W2 / 2 - dh / 2, dw, dh)
          ctx.restore()
          ctx.restore()
          m._w = W2 + 6; m._h = W2 + 6; m._r = 0
          if (m.label && cfg.showMarkerLabels) drawPoiLabel(m.label, p.x, p.y + 14 * poiZk * textScale, it.alpha, cfg.markerLabelStyle || 'plain', m.color || pal.c8)
          return
        }
        // plain（默认）：原图钉 / 图标按高度等比（统一样式时所有标记统一高度）
        let w = 0, h = 0
        if (gMarkerStyle) {
          h = 34 * poiZk * markerScale
          w = h * imgAspect
        } else {
          const sz = m.size
          if (Array.isArray(sz) && sz.length >= 2) { w = Number(sz[0]) * poiZk * markerScale; h = Number(sz[1]) * poiZk * markerScale }
          else { h = (Number(sz) || 34) * poiZk * markerScale; w = h * imgAspect }
        }
        const sc = (0.72 + 0.28 * it.e) * (hov ? 1.12 : 1)
        w *= sc; h *= sc
        traceGroundRing(m.x, m.z, Math.max(0.6, 1.4 + h / (18 * Math.max(1, view.scale))), markerBaseY(m.x, m.z) + 0.03)
        ctx.fillStyle = 'rgba(6, 32, 27, .2)'; ctx.fill()
        ctx.save(); ctx.globalAlpha = it.alpha
        ctx.drawImage(img, p.x - w / 2, p.y - h, w, h)
        ctx.restore()
        m._w = w; m._h = h; m._r = 0
        if (m.label && cfg.showMarkerLabels) drawPoiLabel(m.label, p.x, p.y + 4 + 11 * poiZk * textScale, it.alpha, cfg.markerLabelStyle || 'plain', m.color || pal.c8)
        return
      }
    }
    // 普通标记点（dot）：halo（默认光环圆点）/ pin（图钉）/ ring（准星圆环）
    const style = gMarkerStyle
      ? (gMarkerStyle === 'pin' ? 'pin' : 'halo')
      : (m.type === 'image' ? 'halo' : (m.style || 'halo'))
    const radius = baseR * poiZk * it.scale
    let rr
    if (style === 'pin') rr = drawPinMarker(m, p.x, p.y, rgbP, radius, it.alpha)
    else if (style === 'ring') rr = drawRingMarker(m, p.x, p.y, rgbP, radius, it.alpha)
    else rr = drawDotMarker(m, p.x, p.y, rgbP, radius, it.alpha)
    m._w = 0; m._h = 0; m._r = rr + 10
    if (m.label && cfg.showMarkerLabels) drawPoiLabel(m.label, p.x, p.y + rr + 13 * poiZk * textScale, it.alpha, cfg.markerLabelStyle || 'plain', m.color || pal.c8)
  })

  // 板块名称标注（省 / 市 / 区县，随板块一起抬升）
  if (cfg.showRegionLabels && cfg.showText && shapes.length) {
    const labelReveal = mapRevealInstant ? 1 : Math.max(0, Math.min(1, (tl - REGION_LABEL_START) / 420))
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (let si = 0; si < shapes.length; si++) {
      const sh = shapes[si]
      if (!sh.name) continue
      const p = proj(sh.lx, DEPTH + sh.lift * LIFT_H + 1.4, sh.lz)
      if (p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > H + 20) continue
      const isHv = hoverName.value === sh.name
      // 聚焦模式：非当前板块的名称降低透明度
      ctx.globalAlpha = labelReveal * (focusK > 0.01 ? (isHv ? 1 : Math.max(0.1, 1 - 0.82 * focusK)) : 1)
      const zk = Math.max(0.45, Math.min(3.5, zoom))
      const fsz = (sh.lift > 0.4 ? 15 : 13) * zk * textScale
      const regStyle = cfg.regionLabelStyle || 'plain'
      if (regStyle === 'pill' || regStyle === 'tech') {
        drawLabelPlate(sh.name, p.x, p.y, regStyle, isHv ? pal.c6 : pal.c8, fsz)
      } else {
        ctx.font = `700 ${fsz}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`
        ctx.strokeStyle = mapTextStrokeRgb ? rgba(mapTextStrokeRgb, isHv ? 0.92 : 0.76) : rgba(rgbC9, isHv ? 0.8 : 0.58)
        ctx.lineWidth = Math.max(1.4, 3 * zk * textScale)
        ctx.strokeText(sh.name, p.x, p.y)
        ctx.fillStyle = mapTextFill
        ctx.fillText(sh.name, p.x, p.y)
      }
    }
    ctx.restore()
  }

  // 光柱标记（时间轴：地图先出现 → 光柱依次生长 → 标签弹出）
  if (cfg.showPillars) {
  const pillarStyle = cfg.pillarStyle || 'beam'
  markersData.forEach((m) => { m._by = markerBaseY(m.ox, m.oz); m._h = markerWorldH(m) * pillarScale })
  const marks = markersData.map((m, i) => ({ m, i, depth: proj(m.x, m._by, m.z).z })).sort((a, b) => a.depth - b.depth)
  marks.forEach(({ m, i }) => {
    const st = PILLAR_START + i * PILLAR_STAGGER
    const gk = Math.max(0, Math.min(1, (tl - st) / PILLAR_DUR))
    const g = gk <= 0 ? 0 : gk >= 1 ? 1 : 1 - Math.pow(1 - gk, 3)
    m._grow = g
    if (g <= 0.004) return
    // 聚焦模式：只保留当前板块的光柱，其它板块光柱随板块抬起淡出并隐藏
    const inFocusM = !focusName || m.ownerName === focusName
    if (!inFocusM && focusK >= 0.995) return
    ctx.globalAlpha = inFocusM ? 1 : Math.max(0, 1 - focusK)
    const yb = m._by
    const hCur = (m._h ?? markerWorldH(m)) * g
    const base = proj(m.x, yb, m.z)
    const top = proj(m.x, yb + hCur, m.z)
    const isHoverM = hoverMarker === m
    // 光柱配色与主题统一（随青绿 / 丹霞红联动）且彼此区分：国双高=主题深色，省双高=主题浅色→白
    const rgb = hexToRgb(m.color || (m.isNat ? pal.c9 : pal.c3))
    const rgbL = hexToRgb(m.color ? m.colorLight : (m.isNat ? pal.c7 : '#ffffff'))
    const k = 0.5 + 0.5 * Math.sin(sec * 2.4 + m.phase)
    const scaleR = view.scale
    const hs = isHoverM ? 1.25 : 1
    const bw = Math.max(2.4, 1.0 * scaleR) * (m.isNat ? 1.16 : 1) * hs * pillarScale
    const beamLine = () => { ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke() }
    // 着落点：光柱在地图上的落点光斑（随地图缩放一起变化，非涟漪）
    const drawLand = (radius, rgbC, alpha) => {
      ctx.beginPath()
      for (let si = 0; si <= 16; si++) {
        const a = (Math.PI * 2 * si) / 16
        const p = proj(m.x + Math.cos(a) * radius, yb + 0.06, m.z + Math.sin(a) * radius)
        if (si === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
      }
      ctx.closePath()
      ctx.fillStyle = rgba(rgbC, alpha)
      ctx.fill()
    }
    const breathe = 0.92 + 0.16 * k
    if (pillarStyle !== 'stardust' && pillarStyle !== 'spire') {
      drawLand(1.65 * breathe * pillarScale, rgb, 0.26 * hs)
      drawLand(0.95 * breathe * pillarScale, rgb, 0.9)
      drawLand(0.46 * breathe * pillarScale, rgbL, 0.96)
    }
    ctx.lineCap = 'round'
    if (pillarStyle === 'stardust') {
      // 样式 2 · 星尘光柱：承接圆与小涟漪 + 底部核心光点 → 光柱亮芯（覆盖圆点）→ 动态上升星尘粒子
      const hPx = Math.max(1, base.y - top.y)
      const halfW = Math.max(6, Math.min(46, hPx * 0.235)) * pillarScale
      // 承接圆：地面小圆环 + 小涟漪（不做大范围阴影扩散）
      const ringY = yb + 0.04
      const traceBaseRing = (rad) => {
        ctx.beginPath()
        for (let si = 0; si <= 24; si++) {
          const a = (Math.PI * 2 * si) / 24
          const p = proj(m.x + Math.cos(a) * rad, ringY, m.z + Math.sin(a) * rad)
          if (si === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y)
        }
        ctx.closePath()
      }
      const baseR = 1.15 * pillarScale
      traceBaseRing(baseR)
      ctx.fillStyle = rgba(rgbL, 0.14); ctx.fill()
      ctx.strokeStyle = rgba(rgbL, 0.82); ctx.lineWidth = Math.max(1.1, bw * 0.34); ctx.stroke()
      for (let ri = 0; ri < 2; ri++) {
        const ph = (((sec * 0.75 + ri * 0.5 + (m.phase || 0) * 0.3) % 1) + 1) % 1
        const rr = baseR * (1 + ph * 1.1)
        traceBaseRing(rr)
        ctx.strokeStyle = rgba(rgbL, (1 - ph) * 0.55)
        ctx.lineWidth = 1.2 * (1 - ph * 0.4)
        ctx.stroke()
      }
      // 底部核心小光点
      const coreR = Math.max(2.4, Math.min(7, bw * 1.05))
      const cg = ctx.createRadialGradient(base.x, base.y, 0, base.x, base.y, coreR)
      cg.addColorStop(0, 'rgba(255,255,255,1)')
      cg.addColorStop(0.55, rgba(rgbL, 0.9))
      cg.addColorStop(1, rgba(rgbL, 0))
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(base.x, base.y, coreR, 0, Math.PI * 2); ctx.fill()
      // 中心白亮芯（细线，下亮上淡）
      const coreGrad = ctx.createLinearGradient(base.x, base.y, top.x, top.y)
      coreGrad.addColorStop(0, 'rgba(255,255,255,.98)')
      coreGrad.addColorStop(0.3, 'rgba(255,255,255,.85)')
      coreGrad.addColorStop(0.7, rgba(rgbL, 0.45))
      coreGrad.addColorStop(1, rgba(rgbL, 0))
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = coreGrad
      ctx.lineWidth = Math.max(1.2, bw * 0.36)
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x + (top.x - base.x) * 0.96, base.y + (top.y - base.y) * 0.96); ctx.stroke()
      ctx.restore()
      // 动态星尘：沿光柱周围自下而上循环上升，底部淡入、顶部淡出
      const pSeed = (m.phase || 0) * 97.13
      const pCount = 18
      ctx.save()
      for (let pi = 0; pi < pCount; pi++) {
        const r1 = Math.abs(Math.sin(pSeed + pi * 12.9898) * 43758.5453) % 1
        const r2 = Math.abs(Math.sin(pSeed + pi * 78.233 + 1.7) * 24634.6345) % 1
        const r3 = Math.abs(Math.sin(pSeed + pi * 39.425 + 3.1) * 56445.234) % 1
        const r4 = Math.abs(Math.sin(pSeed + pi * 15.873 + 5.3) * 13245.765) % 1
        const speedP = 0.16 + r1 * 0.22
        const t = (((sec * speedP + r2 + pi * 0.137) % 1) + 1) % 1
        const env = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.75)
        if (env < 0.03) continue
        const vy = 0.03 + t * 0.9
        const py = base.y - hPx * vy
        const spread = halfW * (0.22 + 0.62 * (1 - vy))
        const sway = Math.sin(sec * (0.5 + r4 * 0.8) + pi * 1.7) * halfW * 0.18
        const px = base.x + (r3 * 2 - 1) * spread + sway
        const rad = Math.max(0.42, (0.42 + 1.05 * r4) * Math.max(0.75, Math.min(1.4, bw / 2.8)))
        const pa = env * (0.35 + 0.55 * r4)
        ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2)
        ctx.fillStyle = rgba(pi % 3 === 0 ? '#ffffff' : rgbL, pa)
        ctx.fill()
        if (rad > 1.15) { ctx.strokeStyle = rgba(rgbL, pa * 0.45); ctx.lineWidth = 0.6; ctx.stroke() }
      }
      ctx.restore()
    } else if (pillarStyle === 'cone' || pillarStyle === 'spire') {
      // 样式 3 · 光锥（原尖锥）：顶部尖、底部窄的修长立体圆锥（静态绘制，无流光/呼吸动画，不随悬停缩放）
      const bwS = Math.max(2.4, 1.0 * view.scale) * (m.isNat ? 1.16 : 1) * pillarScale
      const baseRx = Math.max(1.8, bwS * 0.55)
      const baseRy = baseRx * 0.24
      // 静态实心圆锥（无呼吸灯 / 无扩散光晕）
      const coneRgb = rgb
      const coneRgbL = rgbL
      // 承接圆：与锥体底面完全对齐的小圆环 + 小涟漪 + 底部圆点（先画，锥体覆盖其中心）
      const traceConeRing = (f) => {
        ctx.beginPath()
        ctx.ellipse(base.x, base.y, baseRx * f, baseRy * f, 0, 0, Math.PI * 2)
      }
      traceConeRing(1.04)
      ctx.strokeStyle = rgba(rgbL, 0.82)
      ctx.lineWidth = Math.max(1, bwS * 0.3)
      ctx.stroke()
      for (let ri = 0; ri < 2; ri++) {
        const ph = (((sec * 0.75 + ri * 0.5 + (m.phase || 0) * 0.3) % 1) + 1) % 1
        traceConeRing(1.04 + ph * 0.85)
        ctx.strokeStyle = rgba(rgbL, (1 - ph) * 0.55)
        ctx.lineWidth = Math.max(0.8, 1.1 * (1 - ph * 0.4))
        ctx.stroke()
      }
      const dotR = Math.max(2.6, baseRx * 0.85)
      const cg = ctx.createRadialGradient(base.x, base.y, 0, base.x, base.y, dotR)
      cg.addColorStop(0, 'rgba(255,255,255,1)')
      cg.addColorStop(0.5, rgba(rgbL, 0.9))
      cg.addColorStop(1, rgba(rgbL, 0))
      ctx.fillStyle = cg
      ctx.beginPath(); ctx.arc(base.x, base.y, dotR, 0, Math.PI * 2); ctx.fill()
      // 发光体薄薄一层光晕（紧贴轮廓，不圆润不扩散；光晕呼吸灯式明暗 / 厚薄变化，锥体本体保持静态）
      const haloBreath = 0.5 + 0.5 * Math.sin(sec * 2.4 + (m.phase || 0) * 0.8)
      ctx.save()
      ctx.lineJoin = 'miter'
      const traceConeHalo = () => {
        ctx.beginPath()
        ctx.moveTo(top.x, top.y)
        ctx.lineTo(base.x - baseRx, base.y)
        ctx.ellipse(base.x, base.y, baseRx, baseRy, 0, Math.PI, 0, true)
        ctx.closePath()
      }
      const haloDeep = hexToRgb(mixRgb(pal.c8, pal.c9, 0.4))
      ctx.shadowColor = rgba(haloDeep, 0.44 + 0.34 * haloBreath)
      ctx.shadowBlur = (5 + 7 * haloBreath) * pillarScale
      ctx.fillStyle = rgba(rgbL, 0.46 + 0.28 * haloBreath)
      traceConeHalo(); ctx.fill()
      ctx.restore()
      traceConeHalo()
      ctx.strokeStyle = rgba(haloDeep, 0.16 + 0.2 * haloBreath)
      ctx.lineWidth = (3 + 2.5 * haloBreath) * pillarScale
      ctx.lineJoin = 'miter'
      ctx.stroke()
      traceConeHalo()
      ctx.strokeStyle = rgba(rgbL, 0.36 + 0.34 * haloBreath)
      ctx.lineWidth = (1.6 + 1.2 * haloBreath) * pillarScale
      ctx.lineJoin = 'miter'
      ctx.stroke()
      // 椭圆底面
      ctx.beginPath(); ctx.ellipse(base.x, base.y, baseRx, baseRy, 0, 0, Math.PI * 2)
      const baseGrad = ctx.createLinearGradient(base.x - baseRx, base.y, base.x + baseRx, base.y)
      baseGrad.addColorStop(0, rgba(coneRgb, 0.86))
      baseGrad.addColorStop(0.5, rgba(coneRgbL, 0.84))
      baseGrad.addColorStop(1, rgba(coneRgb, 0.9))
      ctx.fillStyle = baseGrad; ctx.fill()
      // 圆锥锥面
      ctx.beginPath()
      ctx.moveTo(top.x, top.y)
      ctx.lineTo(base.x - baseRx, base.y)
      ctx.ellipse(base.x, base.y, baseRx, baseRy, 0, Math.PI, 0, true)
      ctx.closePath()
      const bodyGrad = ctx.createLinearGradient(base.x - baseRx, base.y, base.x + baseRx, base.y)
      bodyGrad.addColorStop(0, rgba(coneRgb, 0.84))
      bodyGrad.addColorStop(0.3, rgba(coneRgbL, 0.98))
      bodyGrad.addColorStop(0.55, rgba(coneRgbL, 0.92))
      bodyGrad.addColorStop(0.8, rgba(coneRgb, 0.96))
      bodyGrad.addColorStop(1, rgba(coneRgb, 0.78))
      ctx.fillStyle = bodyGrad
      ctx.fill()
      // 竖向柔和高光
      ctx.save()
      ctx.clip()
      const sheen = ctx.createLinearGradient(base.x - baseRx * 0.4, base.y, base.x + baseRx * 0.1, top.y)
      sheen.addColorStop(0, 'rgba(255,255,255,.34)')
      sheen.addColorStop(0.55, 'rgba(255,255,255,.09)')
      sheen.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.strokeStyle = sheen
      ctx.lineWidth = Math.max(1.4, baseRx * 0.55)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(base.x - baseRx * 0.26, base.y - baseRy * 0.12)
      ctx.lineTo(top.x + baseRx * 0.02, top.y + (base.y - top.y) * 0.12)
      ctx.stroke()
      ctx.restore()
      // 从底部向上升起的一个发光淡色点（裁剪在锥体内，循环上升）
      const riseT = (((sec * 0.42 + (m.phase || 0) * 0.4) % 1) + 1) % 1
      const riseEnv = Math.pow(Math.max(0, Math.sin(Math.PI * riseT)), 0.6)
      if (riseEnv > 0.03) {
        const ry = base.y + (top.y - base.y) * (0.06 + riseT * 0.86)
        const rx = base.x
        const rad = Math.max(1.8, baseRx * 0.5) * (0.75 + 0.3 * riseEnv)
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(top.x, top.y)
        ctx.lineTo(base.x - baseRx, base.y)
        ctx.ellipse(base.x, base.y, baseRx, baseRy, 0, Math.PI, 0, true)
        ctx.closePath()
        ctx.clip()
        const rg = ctx.createRadialGradient(rx, ry, 0, rx, ry, rad * 3)
        rg.addColorStop(0, `rgba(255,255,255,${(0.82 * riseEnv).toFixed(3)})`)
        rg.addColorStop(0.35, rgba(rgbL, (0.5 * riseEnv).toFixed(3)))
        rg.addColorStop(1, rgba(rgbL, 0))
        ctx.fillStyle = rg
        ctx.beginPath(); ctx.arc(rx, ry, rad * 3, 0, Math.PI * 2); ctx.fill()
        ctx.beginPath(); ctx.arc(rx, ry, rad * 0.55, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${(0.85 * riseEnv).toFixed(3)})`
        ctx.fill()
        ctx.restore()
      }
    } else if (pillarStyle === 'soft' || pillarStyle === 'pulse') {
      // 旧样式兼容：按光束处理
      const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y)
      grad.addColorStop(0, rgba(rgb, 0.85))
      grad.addColorStop(0.55, rgba(rgb, 1))
      grad.addColorStop(1, rgba(rgbL, 1))
      ctx.strokeStyle = grad
      ctx.lineWidth = bw * 1.05 * (0.96 + 0.08 * k)
      beamLine()
    } else {
      // 样式 1 · 光束（默认）：与参考项目 shuanggao-platform 一致（先画落点光斑，再用光束覆盖其中心圆点）
      const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y)
      grad.addColorStop(0, rgba(rgb, 0.85))
      grad.addColorStop(0.55, rgba(rgb, 1))
      grad.addColorStop(1, rgba(rgbL, 1))
      ctx.strokeStyle = grad
      ctx.lineWidth = bw * 1.05 * (0.96 + 0.08 * k)
      beamLine()
      if (g > 0.3) {
        const f = (sec * 0.42 + m.phase * 0.37) % 1
        const env = Math.min(1, f / 0.2) * Math.min(1, (1 - f) / 0.24)
        if (env > 0.02) {
          const f0 = 0.06 + f * 0.78
          const segLen = 0.05 + 0.16 * env
          const f1 = Math.min(0.99, f0 + segLen)
          const pA = proj(m.x, yb + hCur * f0, m.z)
          const pB = proj(m.x, yb + hCur * f1, m.z)
          ctx.strokeStyle = rgba(rgbL, env * (0.42 + 0.3 * k))
          ctx.lineWidth = bw * (0.35 + 0.35 * env)
          ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke()
        }
      }
    }
    ctx.globalAlpha = 1
  })
  }
  ctx.globalAlpha = 1

  // ---------- 轨迹飞线：时间轴（地图 / 光柱 / 标记之后依次绘制）+ 多种样式（流星 / 虚线 / 光点 / 飞机 / 双向流星） ----------
  const flyElapsed = t - (flyTimelineBase || timelineBase)
  allFlyLines.forEach((ln, lineIdx) => {
    const fk = Math.max(0, Math.min(1, (flyElapsed - (FLY_START + lineIdx * FLY_STAGGER)) / FLY_DUR))
    if (fk <= 0) return
    // 聚焦模式：只保留与当前板块相关的飞线，其它板块间的飞线淡出隐藏
    const flyFocusOp = (focusName && ln.ownerA !== focusName && ln.ownerB !== focusName) ? Math.max(0, 1 - focusK) : 1
    if (flyFocusOp <= 0.02) return
    const fe = 1 - Math.pow(1 - fk, 3)
    const rgbLine = hexToRgb(ln.color || pal.c5)
    const N = 44
    const y1 = markerBaseY(ln.x1, ln.z1), y2 = markerBaseY(ln.x2, ln.z2)
    const pts = new Array(N + 1)
    let total = 0
    for (let i = 0; i <= N; i++) {
      const t2 = i / N
      const x = ln.x1 + (ln.x2 - ln.x1) * t2
      const z = ln.z1 + (ln.z2 - ln.z1) * t2
      const y = y1 + (y2 - y1) * t2 + ln.height * flyScale * Math.sin(Math.PI * t2)
      const pr = proj(x, y, z)
      pts[i] = pr
      if (i > 0) total += Math.hypot(pr.x - pts[i - 1].x, pr.y - pts[i - 1].y)
    }
    if (total < 1) return
    const visibleSeg = Math.max(1, Math.ceil(N * fe))
    const style = ln.style || cfg.flyLineStyle || 'comet'
    const pointAt = (tt) => {
      const f = Math.max(0, Math.min(N, tt * N))
      const i0 = Math.floor(f), i1 = Math.min(N, i0 + 1), u = f - i0
      return { x: pts[i0].x + (pts[i1].x - pts[i0].x) * u, y: pts[i0].y + (pts[i1].y - pts[i0].y) * u }
    }
    ctx.save()
    ctx.globalAlpha = flyFocusOp
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    // 底弧（按出场进度逐段画出）
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i <= visibleSeg; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.strokeStyle = rgba(rgbLine, 0.22)
    ctx.lineWidth = Math.max(0.6, 1.3 * flyScale)
    ctx.stroke()
    // 端点光点
    const endR = 2.2 * Math.max(0.7, Math.min(1.6, poiZk)) * flyScale
    ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, endR, 0, Math.PI * 2); ctx.fillStyle = rgba(rgbLine, 0.55 * Math.min(1, fk * 2)); ctx.fill()
    if (fe > 0.92) {
      const ea = Math.max(0, Math.min(1, (fe - 0.92) / 0.08))
      ctx.beginPath(); ctx.arc(pts[N].x, pts[N].y, endR, 0, Math.PI * 2); ctx.fillStyle = rgba(rgbLine, 0.55 * ea); ctx.fill()
    }
    const speed = Math.max(0.03, ln.speed || 0.28)
    const lwBase = (ln.width || 2.2) * Math.max(0.8, Math.min(1.6, poiZk)) * flyScale
    const styleAlpha = Math.min(1, fk * 1.6) * flyFocusOp
    if (style === 'dash') {
      // 样式 2 · 虚线：沿弧线流动的虚线段 + 箭头
      const dashCount = 10
      const dashLen = 0.055
      const offset = (((sec * speed + ln.phase) % 1) + 1) % 1
      ctx.save()
      ctx.globalAlpha = styleAlpha
      ctx.lineCap = 'butt'
      ctx.strokeStyle = rgba(rgbLine, 0.92)
      ctx.lineWidth = lwBase
      for (let k = 0; k < dashCount; k++) {
        const t0 = (k / dashCount + offset) % 1
        const t1 = t0 + dashLen
        if (t1 > 1) continue
        const a = pointAt(t0), b = pointAt(t1)
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
      ctx.lineCap = 'round'
      const headT = (((sec * speed * 0.6 + ln.phase) % 1) + 1) % 1
      const hp = pointAt(headT), hp2 = pointAt(Math.min(1, headT + 0.035))
      const ang = Math.atan2(hp2.y - hp.y, hp2.x - hp.x)
      const arrow = 7.5 * Math.max(0.75, Math.min(1.5, poiZk)) * flyScale
      ctx.save()
      ctx.translate(hp.x, hp.y); ctx.rotate(ang)
      ctx.beginPath(); ctx.moveTo(arrow, 0); ctx.lineTo(-arrow * 0.7, arrow * 0.58); ctx.lineTo(-arrow * 0.32, 0); ctx.lineTo(-arrow * 0.7, -arrow * 0.58); ctx.closePath()
      ctx.fillStyle = rgba(rgbLine, 1); ctx.fill()
      ctx.restore()
      ctx.restore()
    } else if (style === 'pulse') {
      // 样式 3 · 光点：加亮弧线 + 沿弧线流动的多个光珠
      ctx.save()
      ctx.globalAlpha = styleAlpha
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i <= visibleSeg; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.strokeStyle = rgba(rgbLine, 0.18); ctx.lineWidth = lwBase * 3.2; ctx.stroke()
      ctx.strokeStyle = rgba(rgbLine, 0.55); ctx.lineWidth = lwBase * 1.05; ctx.stroke()
      const beads = 3
      for (let k = 0; k < beads; k++) {
        const tt = (((sec * speed * 0.85 + ln.phase + k / beads) % 1) + 1) % 1
        if (tt > fe) continue
        const b = pointAt(tt)
        const gr = 7.5 * Math.max(0.75, Math.min(1.5, poiZk)) * flyScale
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, gr)
        g.addColorStop(0, rgba(rgbLine, 0.9)); g.addColorStop(1, rgba(rgbLine, 0))
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, gr, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(1.4, 2 * Math.max(0.75, Math.min(1.5, poiZk)) * flyScale), 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
    } else if (style === 'plane') {
      // 样式 4 · 飞机：虚线航线 + 飞机图标沿弧线飞行（机头朝向切线方向）+ 尾迹
      ctx.save()
      ctx.globalAlpha = styleAlpha
      ctx.save()
      ctx.setLineDash([Math.max(4, 5 * poiZk), Math.max(4, 5 * poiZk)])
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i <= visibleSeg; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.strokeStyle = rgba(rgbLine, 0.42)
      ctx.lineWidth = Math.max(1, lwBase * 0.65)
      ctx.stroke()
      ctx.restore()
      const headT = (((sec * speed * 0.55 + ln.phase) % 1) + 1) % 1
      const tail = Math.max(0.05, Math.min(0.7, ln.tail || 0.28))
      const segs = 10
      for (let k = 1; k <= segs; k++) {
        const tPrev = headT - tail * (1 - (k - 1) / segs)
        const tCur = headT - tail * (1 - k / segs)
        if (tPrev < 0 || tCur < 0 || tCur > fe) continue
        const a = pointAt(tPrev), b = pointAt(tCur)
        const fseg = k / segs
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
        ctx.strokeStyle = rgba(rgbLine, 0.08 + 0.55 * fseg * fseg)
        ctx.lineWidth = lwBase * (0.3 + 0.7 * fseg)
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      if (headT <= fe) {
        const hp = pointAt(headT)
        const hp2 = pointAt(Math.min(1, headT + 0.035))
        const ang = Math.atan2(hp2.y - hp.y, hp2.x - hp.x)
        const size = 10.5 * Math.max(0.85, Math.min(1.8, poiZk)) * flyScale
        const gr = size * 2.4
        const hg = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, gr)
        hg.addColorStop(0, rgba(rgbLine, 0.45)); hg.addColorStop(1, rgba(rgbLine, 0))
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hp.x, hp.y, gr, 0, Math.PI * 2); ctx.fill()
        ctx.save()
        ctx.translate(hp.x, hp.y)
        ctx.rotate(ang)
        ctx.beginPath()
        ctx.moveTo(size, 0)
        ctx.lineTo(size * 0.18, size * 0.2)
        ctx.lineTo(-size * 0.04, size * 0.22)
        ctx.lineTo(-size * 0.5, size * 0.76)
        ctx.lineTo(-size * 0.78, size * 0.76)
        ctx.lineTo(-size * 0.42, size * 0.18)
        ctx.lineTo(-size * 0.78, size * 0.15)
        ctx.lineTo(-size * 0.96, size * 0.42)
        ctx.lineTo(-size * 1.06, size * 0.42)
        ctx.lineTo(-size * 0.92, 0)
        ctx.lineTo(-size * 1.06, -size * 0.42)
        ctx.lineTo(-size * 0.96, -size * 0.42)
        ctx.lineTo(-size * 0.78, -size * 0.15)
        ctx.lineTo(-size * 0.42, -size * 0.18)
        ctx.lineTo(-size * 0.78, -size * 0.76)
        ctx.lineTo(-size * 0.5, -size * 0.76)
        ctx.lineTo(-size * 0.04, -size * 0.22)
        ctx.lineTo(size * 0.18, -size * 0.2)
        ctx.closePath()
        ctx.fillStyle = 'rgba(255,255,255,.97)'
        ctx.fill()
        ctx.strokeStyle = rgba(rgbLine, 0.95)
        ctx.lineWidth = Math.max(1, size * 0.12)
        ctx.lineJoin = 'round'
        ctx.stroke()
        ctx.restore()
      }
      ctx.restore()
    } else if (style === 'double') {
      // 样式 5 · 双向流星：两颗流光沿弧线反向循环飞行
      ctx.save()
      ctx.globalAlpha = styleAlpha
      const baseHead = (((sec * speed + ln.phase) % 1) + 1) % 1
      const tail = Math.max(0.05, Math.min(0.9, ln.tail || 0.24))
      const segs = 10
      for (let dir = 0; dir < 2; dir++) {
        const headT = dir === 0 ? baseHead : 1 - baseHead
        const sgn = dir === 0 ? -1 : 1
        for (let k = 1; k <= segs; k++) {
          const tPrev = headT + sgn * tail * (1 - (k - 1) / segs)
          const tCur = headT + sgn * tail * (1 - k / segs)
          if (tPrev < 0 || tPrev > 1 || tCur < 0 || tCur > 1) continue
          if ((dir === 0 ? tCur : tPrev) > fe) continue
          const a = pointAt(tPrev), b = pointAt(tCur)
          const fseg = k / segs
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
          ctx.strokeStyle = rgba(rgbLine, 0.1 + 0.85 * fseg * fseg)
          ctx.lineWidth = lwBase * (0.3 + 0.7 * fseg)
          ctx.lineCap = 'round'
          ctx.stroke()
        }
        if (headT <= fe) {
          const head = pointAt(headT)
          const glowR = 8.5 * Math.max(0.75, Math.min(1.6, poiZk)) * flyScale
          const hg = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, glowR)
          hg.addColorStop(0, rgba(rgbLine, 0.85))
          hg.addColorStop(0.35, rgba(rgbLine, 0.4))
          hg.addColorStop(1, rgba(rgbLine, 0))
          ctx.fillStyle = hg
          ctx.beginPath(); ctx.arc(head.x, head.y, glowR, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,.96)'
          ctx.beginPath(); ctx.arc(head.x, head.y, Math.max(1.4, 2.1 * Math.max(0.75, Math.min(1.5, poiZk)) * flyScale), 0, Math.PI * 2); ctx.fill()
        }
      }
      ctx.restore()
    } else {
      // 样式 1 · 流星（默认）：渐变拖尾 + 头部光晕
      ctx.save()
      ctx.globalAlpha = styleAlpha
      const headT = (((sec * speed + ln.phase) % 1) + 1) % 1
      const tail = Math.max(0.05, Math.min(0.9, ln.tail || 0.24))
      const segs = 12
      for (let k = 1; k <= segs; k++) {
        const tPrev = headT - tail * (1 - (k - 1) / segs)
        const tCur = headT - tail * (1 - k / segs)
        if (tPrev < 0 || tCur < 0 || tCur > fe) continue
        const a = pointAt(tPrev), b = pointAt(tCur)
        const fseg = k / segs
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
        ctx.strokeStyle = rgba(rgbLine, 0.12 + 0.88 * fseg * fseg)
        ctx.lineWidth = lwBase * (0.35 + 0.65 * fseg)
        ctx.stroke()
      }
      if (headT <= fe) {
        const head = pointAt(headT)
        const glowR = 9 * Math.max(0.75, Math.min(1.6, poiZk)) * flyScale
        const hg = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, glowR)
        hg.addColorStop(0, rgba(rgbLine, 0.85))
        hg.addColorStop(0.35, rgba(rgbLine, 0.4))
        hg.addColorStop(1, rgba(rgbLine, 0))
        ctx.fillStyle = hg
        ctx.beginPath(); ctx.arc(head.x, head.y, glowR, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,.96)'
        ctx.beginPath(); ctx.arc(head.x, head.y, Math.max(1.4, 2.2 * Math.max(0.75, Math.min(1.5, poiZk)) * flyScale), 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
  })

  /* ---------- 场景特效（下雨 / 下雪 / 刮风 / 科技数字 / 上升粒子）：全部在世界坐标中经 proj() 投影，与地图一起旋转 / 倾斜 / 缩放 ---------- */
  if (sceneK > 0 && (cfg.sceneRain || cfg.sceneSnow || cfg.sceneWind || cfg.sceneTech || cfg.sceneParticles)) {
    const sr = sceneR
    // 下雨：3D 空间体积内的斜向雨丝，按景深分档批量描边（近亮远淡）
    if (cfg.sceneRain) {
      const rainRgb = hexToRgb(mixRgb(pal.c9, '#ffffff', 0.3))
      const topY = sr * 1.45
      const buckets = [[], [], [], [], [], []]
      for (const d of sceneSeeds.rain) {
        const yNorm = (((d.y0 - sec * d.speed) % 1) + 1) % 1
        const y = yNorm * topY + 1
        const wx = d.x * sr, wz = d.z * sr
        const p1 = proj(wx, y, wz)
        if (p1.x < -40 || p1.x > W + 40 || p1.y < -60 || p1.y > H + 60) continue
        const p2 = proj(wx + d.len * 0.24, y - d.len, wz + d.len * 0.06)
        const dep = Math.max(0, Math.min(1, (p1.z / (sr * 1.3) + 1) / 2))
        const bk = Math.min(5, Math.max(0, Math.floor(dep * 6)))
        buckets[bk].push(p1.x, p1.y, p2.x, p2.y)
      }
      ctx.save()
      ctx.globalAlpha = sceneK
      ctx.lineCap = 'round'
      for (let b = 0; b < 6; b++) {
        const arr = buckets[b]
        if (!arr.length) continue
        const dep = (b + 0.5) / 6
        ctx.strokeStyle = rgba(rainRgb, 0.2 + 0.5 * dep)
        ctx.lineWidth = 0.9 + dep * 0.9
        ctx.beginPath()
        for (let k = 0; k < arr.length; k += 4) { ctx.moveTo(arr[k], arr[k + 1]); ctx.lineTo(arr[k + 2], arr[k + 3]) }
        ctx.stroke()
      }
      ctx.restore()
    }
    // 下雪：3D 空间体积内的雪花（缓慢下落 + 左右摆动 + 闪烁），使用预渲染柔光雪花精灵（每片一次 drawImage）
    if (cfg.sceneSnow) {
      const snowSp = snowSprite()
      const topY = sr * 1.35
      ctx.save()
      if (snowSp) {
        for (const f of sceneSeeds.snow) {
          const yNorm = (((f.y0 - sec * f.speed) % 1) + 1) % 1
          const y = yNorm * topY + 1
          const sw = Math.sin(sec * f.sw + f.ph) * f.sad
          const sw2 = Math.cos(sec * f.sw * 0.7 + f.ph) * f.sad * 0.6
          const p = proj((f.x + sw) * sr, y, (f.z + sw2) * sr)
          if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) continue
          const dep = Math.max(0, Math.min(1, (p.z / (sr * 1.25) + 1) / 2))
          const rad = Math.max(0.8, f.size * s3 * (0.55 + 0.6 * dep))
          const tw = 0.75 + 0.25 * Math.sin(sec * 1.6 + f.ph * 2)
          ctx.globalAlpha = sceneK * f.a * tw * (0.35 + 0.65 * dep)
          const R = rad * 2.6
          ctx.drawImage(snowSp, p.x - R, p.y - R, R * 2, R * 2)
        }
      }
      ctx.restore()
    }
    // 刮风：地图上方不同高度流动的风带（迎头渐亮、尾部渐淡的弯曲拖尾）
    if (cfg.sceneWind) {
      const windRgb = hexToRgb(mixRgb(pal.c8, '#ffffff', 0.35))
      const segs = 6
      ctx.save()
      ctx.globalAlpha = sceneK
      ctx.lineCap = 'round'
      for (const w of sceneSeeds.wind) {
        const hx = (((w.x0 + sec * w.speed * 0.24) % 1) + 1) % 1
        const edge = Math.min(1, Math.min(hx, 1 - hx) / 0.1)
        if (edge <= 0.02) continue
        const headX = -1.3 + hx * 2.6
        let prev = null
        for (let k = 0; k <= segs; k++) {
          const u = k / segs
          const nx = headX - (1 - u) * w.len
          const nz = w.z + Math.sin(u * 3.1 + w.phase + sec * 0.9) * w.curve
          const ny = w.y + Math.sin(u * Math.PI) * w.rise
          const p = proj(nx * sr, ny * sr, nz * sr)
          if (prev) {
            const dep = Math.max(0, Math.min(1, (p.z / (sr * 1.3) + 1) / 2))
            ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y)
            ctx.strokeStyle = rgba(windRgb, (0.06 + 0.5 * u * u) * edge * (0.45 + 0.55 * dep))
            ctx.lineWidth = (0.7 + 1.7 * u) * (0.7 + 0.5 * dep)
            ctx.stroke()
          }
          prev = p
        }
      }
      ctx.restore()
    }
    // 科技数字：环绕地图的 3D 全息数字流（0/1 沿垂直方向下落，列头高亮光点 + 引导细线；字体每列只设置一次）
    if (cfg.sceneTech) {
      const techRgb = hexToRgb(mixRgb(pal.c8, '#ffffff', 0.25))
      const techBright = hexToRgb(mixRgb(pal.c6, '#ffffff', 0.85))
      const headSp = techGlowSprite(techBright)
      const baseY = 6
      const topH = sr * 1.05
      const stepY = sr * 0.085
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 1
      for (const col of sceneSeeds.tech) {
        const wx = Math.cos(col.a) * col.r * sr
        const wz = Math.sin(col.a) * col.r * sr
        const pBottom = proj(wx, baseY, wz)
        const pTop = proj(wx, baseY + topH, wz)
        // 列引导细线（静态透明度描边，避免逐帧创建渐变）
        ctx.strokeStyle = rgba(techRgb, 0.13)
        ctx.beginPath(); ctx.moveTo(pBottom.x, pBottom.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke()
        const head = (((sec * col.speed + col.offset) % 1) + 1) % 1
        const yHead = baseY + head * topH
        const tick = Math.floor(sec * 2.5 + col.offset * 5)
        const fs = Math.max(7, 2.1 * s3 * col.size)
        ctx.font = `700 ${fs.toFixed(0)}px "Consolas","SFMono-Regular",monospace`
        for (let k = 0; k < col.len; k++) {
          const y = yHead - k * stepY
          if (y < baseY) continue
          const p = proj(wx, y, wz)
          if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) continue
          const dep = Math.max(0, Math.min(1, (p.z / (sr * 1.25) + 1) / 2))
          const fade = 1 - k / col.len
          const glyph = col.glyphs[(tick + k) % 12]
          if (k === 0) {
            if (headSp) {
              ctx.globalAlpha = sceneK * 0.8
              ctx.drawImage(headSp, p.x - fs * 1.7, p.y - fs * 1.7, fs * 3.4, fs * 3.4)
              ctx.globalAlpha = sceneK
            }
            ctx.fillStyle = rgba(techBright, 0.9 * (0.5 + 0.5 * dep))
          } else {
            ctx.fillStyle = rgba(techRgb, 0.5 * fade * (0.35 + 0.65 * dep))
          }
          ctx.fillText(glyph, p.x, p.y)
        }
      }
      ctx.restore()
    }
    // 上升粒子：从地图顶面升起的发光粒子（在地图板块范围内生成，上升过程中淡入淡出 + 轻微摆动 + 短拖尾）
    if (cfg.sceneParticles) {
      const glowRgb = hexToRgb(mixRgb(pal.c8, '#ffffff', 0.2))
      const riseSp = riseSprite(glowRgb)
      ctx.save()
      ctx.lineCap = 'round'
      for (const pt of sceneSeeds.rise) {
        if (!pt.ready) { pickRisePos(pt); pt.ready = true; pt.lastPhase = 0 }
        let ph = pt.phase + sec * pt.speed * 0.42
        ph = ph - Math.floor(ph)
        if (ph < pt.lastPhase) pickRisePos(pt)
        pt.lastPhase = ph
        const wx = pt.x * sr + Math.sin(sec * 1.3 + pt.ph) * pt.sway
        const wz = pt.z * sr + Math.cos(sec * 1.1 + pt.ph) * pt.sway * 0.6
        const y = DEPTH + 0.6 + ph * sr * 0.62
        const p = proj(wx, y, wz)
        if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) continue
        const dep = Math.max(0, Math.min(1, (p.z / (sr * 1.25) + 1) / 2))
        const fade = Math.sin(Math.min(1, ph * 1.15) * Math.PI)
        if (fade <= 0.02) continue
        const rad = Math.max(1, pt.size * s3 * (0.55 + 0.5 * dep))
        const ga = fade * (0.35 + 0.65 * dep)
        // 上拖短尾
        const pTail = proj(wx, y - 1.9, wz)
        ctx.globalAlpha = sceneK
        ctx.strokeStyle = rgba(glowRgb, 0.4 * ga)
        ctx.lineWidth = Math.max(0.8, rad * 0.5)
        ctx.beginPath(); ctx.moveTo(pTail.x, pTail.y); ctx.lineTo(p.x, p.y); ctx.stroke()
        // 柔光 + 亮芯（预渲染精灵，一次 drawImage）
        if (riseSp) {
          ctx.globalAlpha = sceneK * ga
          const R = rad * 3.2
          ctx.drawImage(riseSp, p.x - R, p.y - R, R * 2, R * 2)
        } else {
          ctx.fillStyle = rgba(glowRgb, 0.3 * ga)
          ctx.beginPath(); ctx.arc(p.x, p.y, rad * 2.2, 0, Math.PI * 2); ctx.fill()
        }
      }
      ctx.restore()
    }
  }

  // 标签动画期间逐帧更新，稳定后降频
  const labelAnim = tl < LABEL_START + labelEls.length * LABEL_STAGGER + LABEL_DUR + 80
  updateLabels(labelAnim || frameCount % 3 === 0, tl)
}

const updateLabels = (force, elapsed = 0) => {
  if (!labelEls.length) return
  if (!cfg.showPillars || !cfg.showText || !cfg.showPillarLabels) {
    labelEls.forEach((lb) => {
      if (lb.lastDisp !== 'none') { lb.el.style.display = 'none'; lb.lastDisp = 'none' }
    })
    return
  }
  const occupied = []
  // 标签随地图缩放一起缩放（内元素跟随地图）
  const textScale = Math.max(0.3, Math.min(4, Number(cfg.textSize) || 1))
  const zk = Math.max(0.4, Math.min(3.2, zoom)) * textScale
  // 聚焦模式：只保留当前板块的光柱标签，其它板块标签淡出隐藏
  const fName = cfg.hoverFocus ? hoverName.value : ''
  let fK = 0
  if (fName) { const fs = shapes.find((x) => x.name === fName); if (fs) fK = fs.focus != null ? fs.focus : fs.lift }
  labelEls.forEach((lb, i) => {
    const m = lb.m
    // 标签时间轴：光柱生长完毕后依次弹出（缩放 + 淡入）
    const lk = Math.max(0, Math.min(1, (elapsed - (LABEL_START + i * LABEL_STAGGER)) / LABEL_DUR))
    if (lk <= 0) {
      if (lb.lastDisp !== 'none') { lb.el.style.display = 'none'; lb.lastDisp = 'none' }
      return
    }
    const inFocusL = !fName || m.ownerName === fName
    if (!inFocusL && fK >= 0.995) {
      if (lb.lastDisp !== 'none') { lb.el.style.display = 'none'; lb.lastDisp = 'none' }
      return
    }
    const focusOp = inFocusL ? 1 : Math.max(0, 1 - fK)
    const lEase = 1 - Math.pow(1 - lk, 3)
    const op = Math.min(1, lk * 1.7) * focusOp
    const sc = (0.82 + 0.18 * lEase) * zk
    const p = proj(m.x, (m._by ?? DEPTH) + (m._h ?? 22) + 1.2, m.z)
    const sx = p.x, sy = p.y
    if (!lb.w || !lb.h) {
      const ow = lb.el.offsetWidth || 0, oh = lb.el.offsetHeight || 0
      if (ow > 0) lb.w = ow
      if (oh > 0) lb.h = oh
    }
    const estW = lb.w || 96
    const estH = lb.h || 26
    const sw = estW * sc, sh = estH * sc
    let show = p.z > -60 && sx > -sw && sx < W + sw && sy > -sh && sy < H + 30
    const left = Math.max(4, Math.min(sx - sw / 2, Math.max(4, W - sw - 4)))
    const top = Math.max(4, sy - sh - 5 * zk)
    // 聚焦模式下仅当前板块的标签参与避让，优先显示；其它板块标签只做淡出
    if (show && (!fName || inFocusL)) {
      const rect = { l: left, t: top, r: left + sw, b: top + sh }
      const overlap = occupied.some((o) => !(rect.r < o.l || rect.l > o.r || rect.b < o.t || rect.t > o.b))
      const vis = !overlap || cfg.path.length > 1 || hoverMarker === m
      if (!overlap) occupied.push(rect)
      show = vis
    }
    const disp = (show && focusOp > 0.02) ? '' : 'none'
    if (force || disp !== lb.lastDisp) { lb.el.style.display = disp; lb.lastDisp = disp }
    if (Math.abs(op - lb.lastOp) > 0.01 || (op >= 0.999 && lb.lastOp < 0.999)) {
      lb.el.style.opacity = op >= 0.999 ? '1' : op.toFixed(2)
      lb.lastOp = op
    }
    const moved = Math.abs(left - lb.lastX) > 0.6 || Math.abs(top - lb.lastY) > 0.6
    if (disp === '' && (force || moved || Math.abs(sc - lb.lastSc) > 0.004)) {
      lb.el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px) scale(${sc.toFixed(3)})`
      lb.lastX = left; lb.lastY = top; lb.lastSc = sc
    }
  })
}

/* ---------- 交互 ---------- */
// 统计落在指定板块内的光柱数量与平均完成率（通用：按经纬度落点是否在板块多边形内判断）
const geoStats = (sh) => {
  let count = 0, sum = 0
  const members = []
  markersData.forEach((m) => {
    for (const ring of sh.rings) {
      if (pointInPolyXZ(m.ox, m.oz, ring)) { count++; sum += m.progress; members.push(m); break }
    }
  })
  members.sort((a, b) => b.progress - a.progress)
  return { count, avg: count ? Math.round(sum / count) : 0, members }
}
let failedDrillAdcodes = new Set()
const isDrillable = (sh) => !!(sh && sh.adcode) && String(sh.adcode) !== String(curMapAdcode) && !failedDrillAdcodes.has(String(sh.adcode)) && (!cfg.drillableAdcodes || cfg.drillableAdcodes.includes(String(sh.adcode))) && (!cfg.drillableLevels || cfg.drillableLevels.includes(sh.level))
// 多级下钻：先通过 mapLoader 确认下一级地图存在，再更新下钻路径栈
const drillToShape = async (sh) => {
  if (!isDrillable(sh)) return
  // 点击下钻时立即隐藏 tooltip，再异步加载下一级地图
  clearHover()
  setCursor('grab')
  const target = { adcode: String(sh.adcode), name: sh.rawName || sh.name }
  let data = null
  try { data = await cfg.mapLoader(target.adcode) } catch { data = null }
  if (!data || !data.geo) {
    // 下一级地图不存在：记为不可下钻，后续不再显示「点击下钻」的提示
    failedDrillAdcodes.add(String(target.adcode))
    hideTip()
    if (hoverName.value === sh.name) hoverName.value = ''
    return
  }
  failedDrillAdcodes.delete(String(target.adcode))
  emit('update:path', [...cfg.path, target])
  emit('drill', target)
}
const setCursor = (c) => { if (canvasEl) canvasEl.style.cursor = c }
const evPos = (e) => {
  const r = rootRef.value?.getBoundingClientRect()
  if (!r) return { x: 0, y: 0 }
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
const showTip = (title, lines, hint, x, y, items = []) => {
  if (!cfg.showTooltip) return
  const changed = !tip.value.show || tip.value.title !== title || (tip.value.items?.length || 0) !== items.length || tip.value.items.some((it, i) => items[i] && it.title !== items[i].title)
  setTip({ show: true, x, y, title, lines, hint, items })
  if (changed) { tipBox.w = 0; tipBox.h = 0 }
}
const hideTip = () => { if (tip.value.show) setTip({ ...tip.value, show: false }) }

const pointInPoly = (px, py, pts) => {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside
  }
  return inside
}
const pickAt = (px, py) => {
  syncRot()
  const pillarScale = Math.max(0.2, Math.min(5, Number(cfg.pillarSize) || 1))
  // 光柱优先（仅靠近光柱本体的小范围才命中，避免遮挡大块地图板块的悬停 / 下钻）
  let best = null, bestD = Math.max(13, 1.1 * view.scale)
  if (cfg.showPillars) markersData.forEach((m) => {
    if ((m._grow ?? 0) < 0.15) return
    const yb = markerBaseY(m.ox, m.oz)
    const top = proj(m.x, yb + markerWorldH(m) * pillarScale, m.z)
    const base = proj(m.x, yb, m.z)
    const dx = top.x - base.x, dy = top.y - base.y
    const len2 = dx * dx + dy * dy || 1
    let t = ((px - base.x) * dx + (py - base.y) * dy) / len2
    t = Math.max(0, Math.min(1, t))
    const d = Math.min(Math.hypot(top.x - px, top.y - py), Math.hypot(px - (base.x + dx * t), py - (base.y + dy * t)))
    if (d < bestD) { bestD = d; best = m }
  })
  if (best) return { type: 'marker', m: best }
  // 标记点 / 图片标记 / 扩散点（倒序：后绘制的在上层）
  for (let i = poiData.length - 1; i >= 0; i--) {
    const m = poiData[i]
    if ((m._appear ?? 1) < 0.5) continue
    const p = proj(m.x, markerBaseY(m.x, m.z) + 0.06, m.z)
    if (m.type === 'image' && m._w > 0) {
      if (px >= p.x - m._w / 2 - 4 && px <= p.x + m._w / 2 + 4 && py >= p.y - m._h - 4 && py <= p.y + 6) return { type: 'poi', m }
    } else if (Math.hypot(px - p.x, py - p.y) <= Math.max(12, (m._r || 0) + 4)) {
      return { type: 'poi', m }
    }
  }
  // 市州（近处优先：z 大者优先）
  const sorted = shapes.slice().sort((a, b) => proj(b.cx, DEPTH, b.cz).z - proj(a.cx, DEPTH, a.cz).z)
  for (const sh of sorted) {
    const rings = screenRings.get(sh)
    if (rings) for (const pts of rings) if (pointInPoly(px, py, pts)) return { type: 'region', sh }
    // 抬升中的板块同时按原位轮廓判定，避免顶面抬升后鼠标在边缘处闪烁
    if (sh.lift > 0.01) {
      for (const ring of sh.rings) {
        const pts = ring.map(([x, z]) => proj(x, DEPTH, z))
        if (pointInPoly(px, py, pts)) return { type: 'region', sh }
      }
    }
  }
  return null
}
const applyHover = (px, py) => {
  const hit = pickAt(px, py)
  hoverMarker = hit?.type === 'marker' ? hit.m : null
  hoverPoi = hit?.type === 'poi' ? hit.m : null
  const nextName = hit?.type === 'region' ? hit.sh.name : ''
  if (hoverName.value !== nextName) hoverName.value = nextName
  if (!hit) { hideTip(); setCursor('grab'); return }
  if (hit.type === 'marker') {
    const m = hit.m
    showTip(m.tipTitle, m.tipLines, m.tipHint, px, py)
    setCursor('pointer')
    return
  }
  if (hit.type === 'poi') {
    const m = hit.m
    showTip(m.tipTitle, m.tipLines, m.tipHint, px, py)
    setCursor('pointer')
    return
  }
  const sh = hit.sh
  const { count, avg, members } = geoStats(sh)
  const drill = isDrillable(sh)
  const line = count ? `${cfg.markerUnitName} ${count} 所 · 平均完成率 ${avg}%` : `暂无${cfg.markerUnitName}`
  // 板块 tooltip 列出该板块内全部光柱信息（名称、完成率、类型 / 排名 / 上报状态等）
  const items = members.map((mm) => ({
    title: mm.tipTitle,
    progress: mm.progress,
    isNat: mm.isNat,
    color: mm.color || '',
    sub: mm.tipLines.join(' · ')
  }))
  const tipLines = [line]
  if (sh._dataItem && sh._dataItem.value != null) tipLines.push(`${sh._dataItem.label || '数值'}：${sh._dataItem.value}${sh._dataItem.unit || ''}`)
  showTip(sh.name, tipLines, drill ? '点击下钻查看下一级地图' : '', px, py, items)
  setCursor(drill ? 'pointer' : 'grab')
}
const clearHover = () => {
  hideTip()
  if (hoverRaf) { cancelAnimationFrame(hoverRaf); hoverRaf = 0 }
  hoverMarker = null
  hoverPoi = null
  if (hoverName.value) hoverName.value = ''
}
// 平移不设范围限制：可把地图拖到任意位置，保留拖动后的位置
const clampPan = () => {}
// 设置缩放百分比（0% ~ 300%，100% 为默认适配大小）；以当前地图原点为基准缩放，保留拖动后的位置
const setZoomPercent = (pct) => {
  const p = Math.max(0, Math.min(600, Math.round(Number(pct) || 0)))
  if (p === zoomPercent) return
  const originX = W / 2 + (view.cx - W / 2) * projK
  const originY = H / 2 + (view.cy - H / 2) * projK
  zoomPercent = p
  zoom = p / 100
  fitView()
  const k = Math.max(0.01, projK || 1)
  view.cx = W / 2 + (originX - W / 2) / k
  view.cy = H / 2 + (originY - H / 2) / k
  clampPan()
  emit('zoom-change', zoomPercent)
}
const onPointerDown = (e) => {
  clearHover()
  // 点击 / 拖动地图任意位置立即清除「已选择」状态，避免选择条长时间滞留
  emit('select', null)
  setCursor('grabbing')
  downInfo = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }
  // 旋转模式 / 右键 / Shift+左键 = 旋转视角；否则左键拖动 = 平移地图位置
  if (e.button === 2 || e.shiftKey || cfg.rotateMode) { dragging = true; panning = false }
  else { panning = true; dragging = false }
}
const onPointerMove = (e) => {
  if (panning && downInfo) {
    const dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y
    downInfo.x = e.clientX; downInfo.y = e.clientY
    view.cx += dx; view.cy += dy
    clampPan()
    return
  }
  if (dragging && downInfo) {
    const dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y
    downInfo.x = e.clientX; downInfo.y = e.clientY
    yaw += dx * 0.008
    // 俯仰限制在地面以上（过低 / 从下方看会导致墙体与顶面错位、整块颜色被割裂）
    pitch = Math.max(0.22, Math.min(1.42, pitch + dy * 0.006))
    return
  }
  const p = evPos(e)
  if (hoverRaf) return
  hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; applyHover(p.x, p.y) })
}
const onPointerUp = (e) => {
  if (!downInfo) return
  const moved = Math.hypot(e.clientX - downInfo.sx, e.clientY - downInfo.sy)
  const wasDrag = dragging || panning
  dragging = false; panning = false; downInfo = null
  setCursor('grab')
  if (wasDrag && moved > 5) return
  if (e.button !== 0) return
  const p = evPos(e)
  const hit = pickAt(p.x, p.y)
  if (!hit) return
  if (hit.type === 'marker') { emit('select', hit.m.payload); return }
  if (hit.type === 'poi') { emit('select', hit.m.payload); return }
  if (hit.type === 'region') drillToShape(hit.sh)
}
const onPointerLeave = () => { dragging = false; panning = false; downInfo = null; clearHover() }
const onWheel = (e) => {
  e.preventDefault()
  setZoomPercent(zoomPercent + (e.deltaY > 0 ? -10 : 10))
}
const onContext = (e) => e.preventDefault()
const onKeyDown = (e) => {
  if (!e.shiftKey) return
  const step = 0.06
  const map = { ArrowLeft: ['yaw', step], ArrowRight: ['yaw', -step], ArrowUp: ['pitch', -step], ArrowDown: ['pitch', step] }
  const act = map[e.key]
  if (!act) return
  e.preventDefault()
  if (act[0] === 'yaw') yaw += act[1]
  else pitch = Math.max(0.22, Math.min(1.42, pitch + act[1]))
  hideTip()
}
// 设置地图视角角度：pitch 俯仰（0.22 ~ 1.42 rad）、yaw 水平旋转；保留当前缩放，重新适配居中
const setViewAngle = (options = {}) => {
  let changed = false
  if (options.pitch != null) {
    const p = Number(options.pitch)
    if (Number.isFinite(p)) {
      pitch = Math.max(0.22, Math.min(1.42, p))
      changed = true
    }
  }
  if (options.yaw != null) {
    const y = Number(options.yaw)
    if (Number.isFinite(y)) {
      yaw = y
      changed = true
    }
  }
  if (!changed) return
  syncRot()
  fitView()
  hideTip()
  if (ctx) drawFrame(performance.now(), true)
}
const getViewAngle = () => ({ pitch, yaw })

// 回到默认视角与位置（右上角按钮调用）
const resetView = () => {
  yaw = Number(cfg.defaultYaw) || 0
  pitch = Math.max(0.22, Math.min(1.42, Number(cfg.defaultPitch) || 0.92))
  zoom = 1; zoomPercent = 100
  clearHover()
  syncRot()
  fitView()
  clampPan()
  emit('zoom-change', zoomPercent)
  if (ctx) drawFrame(performance.now(), true)
}
// 刷新：重置视角并按当前开关 / 样式重播整套分层出场动画（不清空任何外部状态）
const replay = () => {
  resetView()
  const now = performance.now()
  mapRevealInstant = !!cfg.mapRevealInstant
  mapOnlyInstant = !!cfg.mapOnlyInstant
  if (mapRevealInstant) {
    timelineBase = now - AFTER_RING
    poiTimelineBase = now - AFTER_RING
    flyTimelineBase = now - AFTER_RING
  } else {
    timelineBase = now
    poiTimelineBase = 0
    flyTimelineBase = 0
  }
  markersData.forEach((m) => { m._grow = 0 })
  allPois.forEach((m) => { m._appear = 0; m._w = 0; m._h = 0; m._r = 0 })
  labelEls.forEach((lb) => {
    lb.lastOp = 0
    lb.lastSc = 0.84
    lb.lastDisp = 'none'
    lb.lastX = NaN
    lb.lastY = NaN
    if (lb.el) { lb.el.style.display = 'none'; lb.el.style.opacity = '0' }
  })
  transStart = now
  enTrans = true
  projK = 0.86
  if (ctx) drawFrame(now, true)
}

/* ---------- 生命周期 / 外部控制（视图层调用） ---------- */
const onResize = () => resize();
let alive = false;

const mount = async (rootEl, canvas, labelEl) => {
  alive = true;
  rootRef.value = rootEl;
  canvasRef.value = canvas;
  labelLayerRef.value = labelEl;
  canvasEl = canvas;
  ctx = canvasEl.getContext('2d');
  resize();
  canvasEl.addEventListener('pointerdown', onPointerDown);
  canvasEl.addEventListener('pointermove', onPointerMove);
  canvasEl.addEventListener('pointerup', onPointerUp);
  canvasEl.addEventListener('pointerleave', onPointerLeave);
  canvasEl.addEventListener('wheel', onWheel, { passive: false });
  canvasEl.addEventListener('contextmenu', onContext);
  canvasEl.addEventListener('keydown', onKeyDown);
  canvasEl.tabIndex = 0;
  canvasEl.setAttribute('role', 'application');
  canvasEl.setAttribute('aria-label', '3D 地图画布，左键拖动平移地图，右键或按住 Shift 拖动旋转视角，滚轮缩放');
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onResize); ro.observe(rootEl); }
  window.addEventListener('resize', onResize);
  await buildAll();
  if (alive) animId = requestAnimationFrame(drawFrame);
};

// ---------- 导出：PNG 图片 / Excel (.xlsx) / JSON 数据（当前视图 / 当前配置快照） ----------
const downloadBlobFile = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'download'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1200)
}
const collectExportData = (options = {}) => {
  const src = options.data || {}
  return {
    points: Array.isArray(src.points) ? src.points : cfg.points,
    markers: Array.isArray(src.markers) ? src.markers : cfg.markers,
    flyLines: Array.isArray(src.flyLines) ? src.flyLines : cfg.flyLines,
    regionData: Array.isArray(src.regionData) ? src.regionData : cfg.regionData
  }
}
const exportPng = async (options = {}) => {
  if (!canvasEl) throw new Error('地图尚未就绪')
  const scale = Math.max(0.5, Math.min(4, Number(options.scale) || 1))
  const filename = options.filename || '3d-map.png'
  const off = document.createElement('canvas')
  off.width = Math.max(1, Math.round(canvasEl.width * scale))
  off.height = Math.max(1, Math.round(canvasEl.height * scale))
  const octx = off.getContext('2d')
  if (!octx) throw new Error('当前环境不支持 Canvas 导出')
  octx.imageSmoothingEnabled = true
  if ('imageSmoothingQuality' in octx) octx.imageSmoothingQuality = 'high'
  octx.fillStyle = options.background || pal.c1 || '#ffffff'
  octx.fillRect(0, 0, off.width, off.height)
  octx.drawImage(canvasEl, 0, 0, off.width, off.height)
  const blob = await new Promise((resolve) => off.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('PNG 生成失败')
  downloadBlobFile(blob, filename)
  emit('export', { format: 'png', filename, scale, size: blob.size })
  return blob
}
const parseLngLatPair = (p) => {
  if (Array.isArray(p)) return [Number(p[0]), Number(p[1])]
  const o = p || {}
  return [Number(o.lng ?? o.longitude ?? 0), Number(o.lat ?? o.latitude ?? 0)]
}
const pointLngLatProg = (p) => {
  const o = p || {}
  if (Array.isArray(o.value)) return [Number(o.value[0]), Number(o.value[1]), Number(o.value[2] ?? o.progress ?? 0)]
  return [Number(o.lng ?? o.longitude ?? 0), Number(o.lat ?? o.latitude ?? 0), Number(o.progress ?? 0)]
}
const buildExportSnapshot = (options = {}) => {
  const data = collectExportData(options)
  const want = (key) => !Array.isArray(options.sheets) || !options.sheets.length || options.sheets.includes(key)
  const pillarStyle = options.pillarStyle || cfg.pillarStyle
  const markerStyle = options.markerStyle || cfg.markerStyle
  const rippleStyle = options.rippleStyle || cfg.rippleStyle
  const flyStyle = options.flyLineStyle || cfg.flyLineStyle
  const snapshot = {
    exportedAt: new Date().toISOString(),
    map: {
      path: cfg.path,
      currentName: curMapName || '',
      markerUnitName: cfg.markerUnitName
    },
    layers: {},
    appearance: {
      palette: { ...pal },
      backgroundStyle: cfg.backgroundStyle,
      staticBackgroundStyle: cfg.staticBackgroundStyle,
      compassStyle: cfg.compassStyle,
      decorSize: cfg.decorSize,
      staticBgSize: cfg.staticBgSize,
      dynamicBgSize: cfg.dynamicBgSize,
      sceneRain: cfg.sceneRain,
      sceneSnow: cfg.sceneSnow,
      sceneWind: cfg.sceneWind,
      sceneSun: cfg.sceneSun,
      sceneCloud: cfg.sceneCloud,
      sceneTech: cfg.sceneTech,
      sceneParticles: cfg.sceneParticles,
      edgeGlowStyle: cfg.edgeGlowStyle,
      edgeGlowSize: cfg.edgeGlowSize,
      textColor: cfg.textColor,
      textStrokeColor: cfg.textStrokeColor,
      textSize: cfg.textSize,
      hiddenGroups: cfg.hiddenGroups,
      mapTexture: cfg.mapTexture
    }
  }
  if (want('pillars')) {
    snapshot.layers.pillars = {
      visible: cfg.showPillars, style: pillarStyle, labelStyle: cfg.pillarLabelStyle,
      labelColor: cfg.pillarLabelColor, labelLight: cfg.pillarLabelLight,
      labelVisible: cfg.showPillarLabels, size: cfg.pillarSize, points: data.points
    }
  }
  if (want('markers')) {
    snapshot.layers.markers = {
      style: markerStyle, labelVisible: cfg.showMarkerLabels, labelStyle: cfg.markerLabelStyle,
      markerSize: cfg.markerSize, items: data.markers.filter((m) => m && m.type !== 'ripple')
    }
  }
  if (want('ripples')) {
    snapshot.layers.ripples = {
      style: rippleStyle, labelVisible: cfg.showRippleLabels, labelStyle: cfg.rippleLabelStyle,
      rippleSize: cfg.rippleSize, items: data.markers.filter((m) => m && m.type === 'ripple')
    }
  }
  if (want('flyLines')) {
    snapshot.layers.flyLines = {
      visible: true, style: flyStyle, size: cfg.flyLineSize, lines: data.flyLines
    }
  }
  if (want('regions')) {
    snapshot.layers.regions = {
      data: data.regionData, colorScale: cfg.regionColorScale,
      labelVisible: cfg.showRegionLabels, labelStyle: cfg.regionLabelStyle
    }
  }
  return snapshot
}
const exportJson = async (options = {}) => {
  const filename = options.filename || '3d-map.json'
  const snapshot = buildExportSnapshot(options)
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' })
  downloadBlobFile(blob, filename)
  emit('export', { format: 'json', filename, size: blob.size })
  return blob
}
// 纯 JS 生成 .xlsx（ZIP STORE，无第三方依赖）
const xlsxEscape = (v) => String(v == null ? '' : v)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const xlsxColName = (idx) => {
  let n = idx + 1, out = ''
  while (n > 0) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26) }
  return out
}
const xlsxSheetXml = (headers, rows) => {
  const all = [headers].concat(rows)
  let body = ''
  for (let ri = 0; ri < all.length; ri++) {
    const row = all[ri]
    let cells = ''
    for (let ci = 0; ci < row.length; ci++) {
      const v = row[ci]
      if (v == null || v === '') continue
      const ref = xlsxColName(ci) + (ri + 1)
      const style = ri === 0 ? ' s="1"' : ''
      if (typeof v === 'number' && isFinite(v)) {
        cells += `<c r="${ref}"${style}><v>${v}</v></c>`
      } else {
        let txt = String(v)
        if (txt.length > 32000) txt = txt.slice(0, 32000) + '…'
        cells += `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xlsxEscape(txt)}</t></is></c>`
      }
    }
    body += `<row r="${ri + 1}">${cells}</row>`
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + body + '</sheetData></worksheet>'
}
const xlsxBuildZip = (files) => {
  const enc = new TextEncoder()
  const crcTable = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
    crcTable[n] = c >>> 0
  }
  const crc32 = (u8) => {
    let c = 0xFFFFFFFF
    for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xFF] ^ (c >>> 8)
    return (c ^ 0xFFFFFFFF) >>> 0
  }
  const chunks = [], central = []
  let offset = 0
  files.forEach((f) => {
    const name = enc.encode(f.name)
    const data = enc.encode(f.content)
    const crc = crc32(data)
    const local = new Uint8Array(30 + name.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true)
    lv.setUint16(8, 0, true)
    lv.setUint16(10, 0, true); lv.setUint16(12, 0, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, data.length, true)
    lv.setUint32(22, data.length, true)
    lv.setUint16(26, name.length, true)
    lv.setUint16(28, 0, true)
    local.set(name, 30)
    chunks.push(local, data)
    const cd = new Uint8Array(46 + name.length)
    const cv = new DataView(cd.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, 0, true); cv.setUint16(14, 0, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, data.length, true)
    cv.setUint32(24, data.length, true)
    cv.setUint16(28, name.length, true)
    cv.setUint16(30, 0, true); cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    cd.set(name, 46)
    central.push(cd)
    offset += local.length + data.length
  })
  const cdSize = central.reduce((a, b) => a + b.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true); ev.setUint16(6, 0, true)
  ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true)
  ev.setUint32(12, cdSize, true)
  ev.setUint32(16, offset, true)
  ev.setUint16(20, 0, true)
  return new Blob(chunks.concat(central, [eocd]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
const buildXlsxBlob = (sheets) => {
  const usedNames = new Set()
  const names = sheets.map((sh) => {
    let base = String(sh.name || 'Sheet').replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet'
    let nm = base, i = 2
    while (usedNames.has(nm)) { nm = base.slice(0, 28) + '_' + i; i++ }
    usedNames.add(nm)
    return nm
  })
  const files = []
  files.push({
    name: '[Content_Types].xml',
    content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
      '</Types>'
  })
  files.push({
    name: '_rels/.rels',
    content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  })
  files.push({
    name: 'xl/workbook.xml',
    content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      names.map((nm, i) => `<sheet name="${xlsxEscape(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets></workbook>'
  })
  files.push({
    name: 'xl/_rels/workbook.xml.rels',
    content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      '</Relationships>'
  })
  files.push({
    name: 'xl/styles.xml',
    content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2F6FE4"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
      '</styleSheet>'
  })
  sheets.forEach((sh, i) => {
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, content: xlsxSheetXml(sh.headers, sh.rows) })
  })
  return xlsxBuildZip(files)
}
const buildExcelSheets = (options = {}) => {
  const data = collectExportData(options)
  const want = (key) => !Array.isArray(options.sheets) || !options.sheets.length || options.sheets.includes(key)
  const sheets = []
  if (want('pillars')) {
    const rows = data.points.map((p) => {
      const [lng, lat, pg] = pointLngLatProg(p)
      const tips = Array.isArray(p.tipLines) ? p.tipLines.join(' / ') : (p.tipLine || '')
      return [p.name || p.label || '', p.label || p.short || '', p.group || '', lng, lat, pg, p.color || '', tips]
    })
    sheets.push({ name: '光柱数据', headers: ['名称', '标签', '分组', '经度', '纬度', '完成率(%)', '颜色', '备注'], rows })
  }
  if (want('markers')) {
    const rows = data.markers.filter((m) => m && m.type !== 'ripple').map((m) => {
      const [lng, lat] = parseLngLatPair(m)
      const tips = Array.isArray(m.tipLines) ? m.tipLines.join(' / ') : (m.tipLine || '')
      return [m.name || m.label || '', m.label || '', m.type || 'dot', m.style || '', lng, lat, m.group || '', m.color || '', m.image || '', tips]
    })
    sheets.push({ name: '标记点', headers: ['名称', '标签', '类型', '样式', '经度', '纬度', '分组', '颜色', '图片', '备注'], rows })
  }
  if (want('ripples')) {
    const rows = data.markers.filter((m) => m && m.type === 'ripple').map((m) => {
      const [lng, lat] = parseLngLatPair(m)
      const tips = Array.isArray(m.tipLines) ? m.tipLines.join(' / ') : (m.tipLine || '')
      return [m.name || m.label || '', m.label || '', m.style || '', lng, lat, m.group || '', m.color || '', m.size ?? '', tips]
    })
    sheets.push({ name: '扩散点', headers: ['名称', '标签', '样式', '经度', '纬度', '分组', '颜色', '大小', '备注'], rows })
  }
  if (want('flyLines')) {
    const rows = data.flyLines.map((l, i) => {
      const [x1, z1] = parseLngLatPair(l.from)
      const [x2, z2] = parseLngLatPair(l.to)
      return [i + 1, x1, z1, x2, z2, l.color || '', l.height ?? '', l.width ?? '', l.speed ?? '', l.tail ?? '', l.group || '', l.style || '']
    })
    sheets.push({ name: '轨迹飞线', headers: ['序号', '起点经度', '起点纬度', '终点经度', '终点纬度', '颜色', '弧高', '线宽', '速度', '尾迹', '分组', '样式'], rows })
  }
  if (want('regions')) {
    const rows = data.regionData.map((r) => [r.adcode ?? '', r.name ?? '', r.value ?? '', r.label || '', r.unit || '', r.color || ''])
    sheets.push({ name: '板块数据', headers: ['adcode', '名称', '数值', '指标', '单位', '颜色'], rows })
  }
  if (want('styles') || !sheets.length) {
    const snap = buildExportSnapshot({ ...options, sheets: [] })
    const flat = (obj, prefix = '') => Object.keys(obj || {}).reduce((acc, k) => {
      const v = obj[k]
      if (v && typeof v === 'object' && !Array.isArray(v)) return acc.concat(flat(v, prefix ? prefix + '.' + k : k))
      acc.push([prefix ? prefix + '.' + k : k, typeof v === 'object' ? JSON.stringify(v) : v])
      return acc
    }, [])
    const layerMeta = {}
    Object.keys(snap.layers).forEach((k) => {
      const obj = snap.layers[k] || {}
      const meta = {}
      Object.keys(obj).forEach((mk) => {
        if (mk === 'points' || mk === 'items' || mk === 'lines' || mk === 'data') return
        meta[mk] = obj[mk]
      })
      layerMeta[k] = meta
    })
    const rows = flat({ map: snap.map, appearance: snap.appearance, layers: layerMeta })
    sheets.push({ name: '样式配置', headers: ['配置项', '值'], rows })
  }
  return sheets
}
// 读取 .xlsx（ZIP：STORE 或 DEFLATE）并转换为地图数据快照（可交给 import 使用）
const xlsxXmlDoc = (text) => {
  if (typeof DOMParser === 'undefined') throw new Error('当前环境不支持 Excel 解析')
  return new DOMParser().parseFromString(text, 'application/xml')
}
const xlsxParseRows = (xml, sst) => {
  if (!xml) return []
  const doc = xlsxXmlDoc(xml)
  const rows = []
  const rowEls = Array.from(doc.getElementsByTagNameNS('*', 'row'))
  rowEls.forEach((rowEl) => {
    const cells = []
    const cEls = Array.from(rowEl.getElementsByTagNameNS('*', 'c'))
    cEls.forEach((c) => {
      const ref = c.getAttribute('r') || ''
      const colLetters = ref.replace(/[^A-Z]/gi, '').toUpperCase()
      let ci = 0
      for (let i = 0; i < colLetters.length; i++) ci = ci * 26 + (colLetters.charCodeAt(i) - 64)
      ci -= 1
      if (!(ci >= 0)) ci = cells.length
      const t = c.getAttribute('t') || ''
      let val = ''
      if (t === 'inlineStr') {
        const ts = Array.from(c.getElementsByTagNameNS('*', 't'))
        val = ts.map((x) => x.textContent || '').join('')
      } else {
        const vEl = c.getElementsByTagNameNS('*', 'v')[0]
        const raw = vEl ? (vEl.textContent || '') : ''
        if (t === 's') val = sst[Number(raw)] ?? ''
        else if (t === 'b') val = raw === '1'
        else val = raw
      }
      cells[ci] = val
    })
    rows.push(cells)
  })
  return rows
}
const xlsxCellStr = (row, idx) => (row && row[idx] != null ? String(row[idx]).trim() : '')
const xlsxCellNum = (row, idx) => {
  const v = xlsxCellStr(row, idx)
  if (v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const xlsxFlatToNested = (entries) => {
  const out = {}
  entries.forEach(([key, val]) => {
    if (!key) return
    const parts = String(key).split('.')
    let cur = out
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i]
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {}
      cur = cur[k]
    }
    let v = val
    if (typeof v === 'string') {
      const raw = v.trim()
      if ((raw.startsWith('[') && raw.endsWith(']')) || (raw.startsWith('{') && raw.endsWith('}'))) {
        try { v = JSON.parse(raw) } catch { /* keep raw */ }
      } else if (raw === 'true') v = true
      else if (raw === 'false') v = false
      else if (raw !== '' && /^-?\d+(\.\d+)?$/.test(raw)) v = Number(raw)
    }
    cur[parts[parts.length - 1]] = v
  })
  return out
}
const parseExcel = async (buffer) => {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (!u8 || u8.length < 22) throw new Error('Excel 文件为空或格式错误')
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let eo = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eo = i; break }
  }
  if (eo < 0) throw new Error('不是有效的 Excel (.xlsx) 文件')
  const total = dv.getUint16(eo + 10, true)
  let cdOff = dv.getUint32(eo + 16, true)
  const entries = {}
  const dec = new TextDecoder('utf-8')
  for (let n = 0; n < total; n++) {
    if (dv.getUint32(cdOff, true) !== 0x02014b50) break
    const method = dv.getUint16(cdOff + 10, true)
    const compSize = dv.getUint32(cdOff + 20, true)
    const nameLen = dv.getUint16(cdOff + 28, true)
    const extraLen = dv.getUint16(cdOff + 30, true)
    const commentLen = dv.getUint16(cdOff + 32, true)
    const localOff = dv.getUint32(cdOff + 42, true)
    const name = dec.decode(u8.subarray(cdOff + 46, cdOff + 46 + nameLen))
    cdOff += 46 + nameLen + extraLen + commentLen
    if (!(name === 'xl/sharedStrings.xml' || name === 'xl/workbook.xml' || /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))) continue
    const lNameLen = dv.getUint16(localOff + 26, true)
    const lExtraLen = dv.getUint16(localOff + 28, true)
    const dataOff = localOff + 30 + lNameLen + lExtraLen
    const raw = u8.subarray(dataOff, dataOff + compSize)
    let bytes
    if (method === 0) bytes = raw
    else if (method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持解压 Excel，请改用 JSON 导入')
      try {
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        bytes = new Uint8Array(await new Response(stream).arrayBuffer())
      } catch (e) {
        throw new Error('Excel 解压失败：当前浏览器不支持该压缩格式，请改用 JSON 导入')
      }
    } else throw new Error('不支持的 Excel 压缩方式')
    entries[name] = dec.decode(bytes)
  }
  const sst = []
  if (entries['xl/sharedStrings.xml']) {
    const doc = xlsxXmlDoc(entries['xl/sharedStrings.xml'])
    Array.from(doc.getElementsByTagNameNS('*', 'si')).forEach((si) => {
      sst.push(Array.from(si.getElementsByTagNameNS('*', 't')).map((t) => t.textContent || '').join(''))
    })
  }
  const sheetNames = []
  if (entries['xl/workbook.xml']) {
    const wb = xlsxXmlDoc(entries['xl/workbook.xml'])
    Array.from(wb.getElementsByTagNameNS('*', 'sheet')).forEach((sh) => sheetNames.push(sh.getAttribute('name') || ''))
  }
  const sheetFiles = Object.keys(entries).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]))
  const bucket = { pillars: null, markers: null, ripples: null, flyLines: null, regions: null, styles: null }
  sheetFiles.forEach((f, i) => {
    const nm = sheetNames[i] || ''
    const rows = xlsxParseRows(entries[f], sst)
    if (!rows.length) return
    if (nm.includes('光柱')) bucket.pillars = rows
    else if (nm.includes('标记点')) bucket.markers = rows
    else if (nm.includes('扩散点')) bucket.ripples = rows
    else if (nm.includes('飞线')) bucket.flyLines = rows
    else if (nm.includes('板块')) bucket.regions = rows
    else if (nm.includes('样式') || nm.includes('配置')) bucket.styles = rows
  })
  const snapshot = { layers: {}, appearance: {} }
  const splitTips = (s) => (s ? s.split(/\s*\/\s*/).filter(Boolean) : [])
  if (bucket.pillars) {
    const rows = bucket.pillars.slice(1)
    snapshot.layers.pillars = {
      points: rows.filter((r) => xlsxCellStr(r, 0)).map((r) => ({
        name: xlsxCellStr(r, 0), label: xlsxCellStr(r, 1) || xlsxCellStr(r, 0), group: xlsxCellStr(r, 2),
        value: [xlsxCellNum(r, 3) || 0, xlsxCellNum(r, 4) || 0, xlsxCellNum(r, 5) || 0],
        color: xlsxCellStr(r, 6), short: xlsxCellStr(r, 1) || xlsxCellStr(r, 0),
        tipLines: splitTips(xlsxCellStr(r, 7))
      }))
    }
  }
  if (bucket.markers) {
    const rows = bucket.markers.slice(1)
    snapshot.layers.markers = {
      items: rows.filter((r) => xlsxCellStr(r, 0)).map((r) => ({
        type: xlsxCellStr(r, 2) || 'dot', name: xlsxCellStr(r, 0), label: xlsxCellStr(r, 1) || xlsxCellStr(r, 0),
        style: xlsxCellStr(r, 3), lng: xlsxCellNum(r, 4) || 0, lat: xlsxCellNum(r, 5) || 0,
        group: xlsxCellStr(r, 6), color: xlsxCellStr(r, 7), image: xlsxCellStr(r, 8),
        tipLines: splitTips(xlsxCellStr(r, 9))
      }))
    }
  }
  if (bucket.ripples) {
    const rows = bucket.ripples.slice(1)
    snapshot.layers.ripples = {
      items: rows.filter((r) => xlsxCellStr(r, 0)).map((r) => ({
        type: 'ripple', name: xlsxCellStr(r, 0), label: xlsxCellStr(r, 1) || xlsxCellStr(r, 0),
        style: xlsxCellStr(r, 2) || 'wave', lng: xlsxCellNum(r, 3) || 0, lat: xlsxCellNum(r, 4) || 0,
        group: xlsxCellStr(r, 5), color: xlsxCellStr(r, 6),
        size: xlsxCellNum(r, 7) || 11, tipLines: splitTips(xlsxCellStr(r, 8))
      }))
    }
  }
  if (bucket.flyLines) {
    const rows = bucket.flyLines.slice(1)
    snapshot.layers.flyLines = {
      lines: rows.filter((r) => xlsxCellNum(r, 1) != null && xlsxCellNum(r, 2) != null && xlsxCellNum(r, 3) != null && xlsxCellNum(r, 4) != null).map((r) => {
        const line = {
          from: [xlsxCellNum(r, 1), xlsxCellNum(r, 2)], to: [xlsxCellNum(r, 3), xlsxCellNum(r, 4)],
          color: xlsxCellStr(r, 5), group: xlsxCellStr(r, 10), style: xlsxCellStr(r, 11)
        }
        const h = xlsxCellNum(r, 6), w = xlsxCellNum(r, 7), sp = xlsxCellNum(r, 8), tl = xlsxCellNum(r, 9)
        if (h != null) line.height = h
        if (w != null) line.width = w
        if (sp != null) line.speed = sp
        if (tl != null) line.tail = tl
        return line
      })
    }
  }
  if (bucket.regions) {
    const rows = bucket.regions.slice(1)
    snapshot.layers.regions = {
      data: rows.filter((r) => xlsxCellStr(r, 1) || xlsxCellStr(r, 0)).map((r) => {
        const item = { adcode: xlsxCellStr(r, 0), name: xlsxCellStr(r, 1), label: xlsxCellStr(r, 3), unit: xlsxCellStr(r, 4), color: xlsxCellStr(r, 5) }
        const v = xlsxCellNum(r, 2)
        if (v != null) item.value = v
        if (!item.adcode) delete item.adcode
        if (!item.color) delete item.color
        return item
      })
    }
  }
  if (bucket.styles) {
    const entriesList = bucket.styles.slice(1).map((r) => [xlsxCellStr(r, 0), r && r[1] != null ? String(r[1]) : ''])
    const nested = xlsxFlatToNested(entriesList)
    if (nested.appearance) snapshot.appearance = nested.appearance
    if (nested.layers) {
      Object.keys(nested.layers).forEach((k) => {
        if (!snapshot.layers[k]) snapshot.layers[k] = {}
        Object.assign(snapshot.layers[k], nested.layers[k])
      })
    }
  }
  if (!bucket.pillars && !bucket.markers && !bucket.ripples && !bucket.flyLines && !bucket.regions && !bucket.styles) {
    throw new Error('Excel 中没有识别到地图工作表（光柱数据 / 标记点 / 扩散点 / 轨迹飞线 / 板块数据 / 样式配置）')
  }
  return snapshot
}
// 下载导入模板：Excel（各工作表表头 + 示例行） / JSON（数据快照示例）
const exportTemplate = async (options = {}) => {
  const format = String(options.format || 'xlsx').toLowerCase() === 'json' ? 'json' : 'xlsx'
  if (format === 'xlsx') {
    const filename = options.filename || '3D地图导入模板.xlsx'
    const guideRows = [
      ['通用规则', '表头', '不可删除', '每个工作表第 1 行为表头，请勿删除、改名或调换顺序；示例行可直接删除。'],
      ['通用规则', '工作表名称', '不可修改', '工作表名称用于识别数据类型（光柱数据 / 标记点 / 扩散点 / 轨迹飞线 / 板块数据 / 样式配置），不需要的工作表可直接删除。'],
      ['通用规则', '必填行', '—', '「名称」或对应必填字段为空的行会被自动忽略；经纬度请填数字，经度在前、纬度在后（如 113.28, 23.13）。'],
      ['通用规则', '坐标范围', '—', '经纬度需落在当前地图范围内，否则该点 / 该飞线不会显示在地图上；分隔多条备注请用 " / "。'],
      ['光柱数据', '名称', '必填', '光柱提示与标签使用的名称，例如「中山大学」。'],
      ['光柱数据', '标签', '选填', '地图上显示的短标签；留空时使用名称。'],
      ['光柱数据', '分组', '选填', '图例分组 key（广东：undergrad / vocational / technician / secondary / integration / base；中国：north / northeast / east / central / south / west），用于分组统计与图例隐藏。'],
      ['光柱数据', '经度 / 纬度', '必填', '光柱落点经纬度（WGS84 十进制度数）。'],
      ['光柱数据', '完成率(%)', '选填', '0 ~ 100 的数字，决定光柱高度与标签百分比；留空按 0 处理。'],
      ['光柱数据', '颜色', '选填', '十六进制颜色（如 #0a6f5d）；留空跟随分组 / 主题色。'],
      ['光柱数据', '备注', '选填', '悬停提示的附加说明，多条用 " / " 分隔。'],
      ['标记点', '名称 / 标签', '名称必填', '标记点名称与地图短标签；标签留空时使用名称。'],
      ['标记点', '类型', '选填', 'dot（普通标记，默认）或 image（图片标记）。'],
      ['标记点', '样式', '选填', 'dot 可用 halo / pin / ring；image 可用 plain / circle / square。'],
      ['标记点', '经度 / 纬度', '必填', '标记点经纬度。'],
      ['标记点', '分组 / 颜色 / 图片', '选填', '分组 key 用于图例；颜色为 #RRGGBB；图片填 URL 或相对路径（仅图片标记使用，可留空使用默认图钉）。'],
      ['标记点', '备注', '选填', '悬停提示附加说明，多条用 " / " 分隔。'],
      ['扩散点', '名称 / 标签', '名称必填', '扩散点名称与地图短标签。'],
      ['扩散点', '样式', '选填', 'wave（波纹，默认）/ radar（雷达）/ pulse（脉冲），实际以全局扩散点样式为准。'],
      ['扩散点', '经度 / 纬度', '必填', '扩散点中心经纬度。'],
      ['扩散点', '分组 / 颜色 / 大小', '选填', '分组 key 用于图例；颜色为 #RRGGBB；大小为扩散半径系数（默认 11，建议 3 ~ 30）。'],
      ['扩散点', '备注', '选填', '悬停提示附加说明。'],
      ['轨迹飞线', '起点经度 / 起点纬度 / 终点经度 / 终点纬度', '必填', '飞线两端经纬度；两端都必须落在当前地图内。'],
      ['轨迹飞线', '颜色', '选填', '十六进制颜色；留空跟随主题色。'],
      ['轨迹飞线', '弧高 / 线宽 / 速度 / 尾迹', '选填', '均为数字：弧高默认按距离自适应；线宽默认 2.2；速度默认 0.28；尾迹默认 0.24；留空即使用默认值。'],
      ['轨迹飞线', '分组 / 样式', '选填', '分组 key 用于图例；样式可选 comet / dash / pulse / plane / double，留空跟随全局飞线样式。'],
      ['板块数据', 'adcode', '选填', '板块行政区划代码（如 440100），与名称二选一即可匹配板块。'],
      ['板块数据', '名称', '必填', '与地图板块名称一致（如「广州市」），用于数据着色与悬停提示。'],
      ['板块数据', '数值 / 指标 / 单位 / 颜色', '选填', '数值用于映射色阶；指标 / 单位显示在悬停提示中；颜色可直接覆盖板块颜色（#RRGGBB）。'],
      ['样式配置', '配置项 / 值', '选填', '配置项用点号路径，例如 appearance.backgroundStyle、appearance.compassStyle、appearance.textSize、pillars.style（如 beam / stardust / cone）；数组 / 对象值用 JSON 填写（如 ["undergrad"]）；导入时需勾选「同时应用样式配置」才会生效。']
    ]
    const sheets = [
      { name: '光柱数据', headers: ['名称', '标签', '分组', '经度', '纬度', '完成率(%)', '颜色', '备注'], rows: [['示例院校', '示例', 'undergrad', 113.28, 23.13, 88, '#0a6f5d', '广东省广州市']] },
      { name: '标记点', headers: ['名称', '标签', '类型', '样式', '经度', '纬度', '分组', '颜色', '图片', '备注'], rows: [['示例标记', '示例', 'dot', 'halo', 113.3, 23.15, 'undergrad', '#0a6f5d', '', '备注']] },
      { name: '扩散点', headers: ['名称', '标签', '样式', '经度', '纬度', '分组', '颜色', '大小', '备注'], rows: [['示例扩散点', '示例', 'wave', 113.4, 23.2, 'integration', '#d99a1e', 11, '备注']] },
      { name: '轨迹飞线', headers: ['序号', '起点经度', '起点纬度', '终点经度', '终点纬度', '颜色', '弧高', '线宽', '速度', '尾迹', '分组', '样式'], rows: [[1, 113.28, 23.13, 114.08, 22.55, '#2f6fe4', '', '', 0.3, 0.24, 'fly-gz', 'comet']] },
      { name: '板块数据', headers: ['adcode', '名称', '数值', '指标', '单位', '颜色'], rows: [['440100', '广州市', 92, '任务完成率', '%', '#2f6fe4']] },
      { name: '样式配置', headers: ['配置项', '值'], rows: [['pillars.style', 'beam'], ['pillars.labelStyle', 'pill'], ['appearance.backgroundStyle', 'none'], ['appearance.compassStyle', 'hud'], ['appearance.textSize', 1]] },
      { name: '填写说明', headers: ['工作表', '字段 / 项目', '是否必填', '填写说明'], rows: guideRows }
    ]
    const blob = buildXlsxBlob(sheets)
    downloadBlobFile(blob, filename)
    return blob
  }
  const filename = options.filename || '3D地图导入模板.json'
  const template = {
    exportedAt: '',
    _说明: {
      使用方式: '按下方结构填写后可导入；不需要的图层可保留空数组或删除对应字段；导入数据会替换当前地图数据。',
      通用规则: '经度在前、纬度在后（十进制度数）；坐标为数组 [经度, 纬度] 或 { lng, lat }；颜色使用 #RRGGBB；分组 key 用于图例分组与单独隐藏；多条 tipLines 用字符串数组。',
      layers: {
        pillars: '光柱：points[{ name 名称(必填), label 短标签, group 分组, value:[经度,纬度,完成率0-100] 或 lng/lat/progress, color, colorLight, tipLines[] }]；样式字段 style(beam/stardust/cone)、labelStyle(pill/tech/pointer)、size 0.2~5。',
        markers: '标记点：items[{ type:"dot"|"image", name, label, lng, lat, group, color, image 图片URL(可选), style(halo/pin/ring/plain/circle/square), tipLines[] }]；样式字段 style(dot/pin/image)、labelStyle(plain/pill/tech)、markerSize 0.2~5。',
        ripples: '扩散点：items[{ type:"ripple", name, label, lng, lat, group, color, size 大小(默认11), style(wave/radar/pulse), tipLines[] }]；样式字段 rippleStyle、rippleLabelStyle、rippleSize。',
        flyLines: '轨迹飞线：lines[{ from:[经度,纬度], to:[经度,纬度], color, height 弧高, width 线宽, speed 速度, tail 尾迹, group, style(comet/dash/pulse/plane/double) }]。',
        regions: '板块数据：data[{ adcode 行政区划代码(可选), name 板块名称, value 数值, label 指标名, unit 单位, color 颜色覆盖(可选) }]；labelStyle(plain/pill/tech)。'
      },
      appearance: '外观配置：palette、backgroundStyle(hex/dots/pulse/rings/none)、staticBackgroundStyle(grid/dotGrid/none)、compassStyle(hud/rotate/none)、decorSize、edgeGlowStyle(flow/breath/dash/none)、edgeGlowSize、sceneRain/sceneSnow/sceneWind/sceneSun/sceneCloud/sceneTech/sceneParticles 场景特效开关（3D 场景，随地图旋转 / 倾斜 / 缩放）、textColor、textStrokeColor、textSize、hiddenGroups 数组。'
    },
    map: { path: [], currentName: '', markerUnitName: '双高院校' },
    layers: {
      pillars: {
        visible: true, style: 'beam', labelStyle: 'pill', labelVisible: true, size: 1,
        points: [{ name: '示例院校', label: '示例', short: '示例', group: 'undergrad', value: [113.28, 23.13, 88], color: '#0a6f5d', colorLight: '#37cbae', tipLines: ['广东省广州市', '任务完成率 88%'] }]
      },
      markers: {
        style: 'dot', labelVisible: true, labelStyle: 'plain', markerSize: 1,
        items: [{ type: 'dot', style: 'halo', name: '示例标记', label: '示例', lng: 113.3, lat: 23.15, group: 'undergrad', color: '#0a6f5d', tipLines: ['标记点', '备注'] }]
      },
      ripples: {
        style: 'wave', labelVisible: true, labelStyle: 'plain', rippleSize: 1,
        items: [{ type: 'ripple', style: 'wave', name: '示例扩散点', label: '示例', lng: 113.4, lat: 23.2, group: 'integration', color: '#d99a1e', size: 11, tipLines: ['扩散点', '备注'] }]
      },
      flyLines: {
        visible: true, style: 'comet', size: 1,
        lines: [{ from: [113.28, 23.13], to: [114.08, 22.55], color: '#2f6fe4', height: 10, width: 2.2, speed: 0.3, tail: 0.24, group: 'fly-gz', style: 'comet' }]
      },
      regions: {
        data: [{ adcode: '440100', name: '广州市', value: 92, label: '任务完成率', unit: '%', color: '#2f6fe4' }],
        colorScale: null, labelVisible: true, labelStyle: 'plain'
      }
    },
    appearance: {
      palette: { ...pal },
      backgroundStyle: cfg.backgroundStyle,
      staticBackgroundStyle: cfg.staticBackgroundStyle,
      compassStyle: cfg.compassStyle,
      decorSize: cfg.decorSize,
      staticBgSize: cfg.staticBgSize,
      dynamicBgSize: cfg.dynamicBgSize,
      sceneRain: cfg.sceneRain,
      sceneSnow: cfg.sceneSnow,
      sceneWind: cfg.sceneWind,
      sceneSun: cfg.sceneSun,
      sceneCloud: cfg.sceneCloud,
      sceneTech: cfg.sceneTech,
      sceneParticles: cfg.sceneParticles,
      edgeGlowStyle: cfg.edgeGlowStyle,
      edgeGlowSize: cfg.edgeGlowSize,
      textColor: cfg.textColor,
      textStrokeColor: cfg.textStrokeColor,
      textSize: cfg.textSize,
      hiddenGroups: cfg.hiddenGroups
    }
  }
  const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json;charset=utf-8' })
  downloadBlobFile(blob, filename)
  return blob
}

const exportExcel = async (options = {}) => {
  const filename = options.filename || '3d-map.xlsx'
  const sheets = buildExcelSheets(options)
  const blob = buildXlsxBlob(sheets)
  downloadBlobFile(blob, filename)
  emit('export', { format: 'xlsx', filename, size: blob.size, sheets: sheets.map((s) => s.name) })
  return blob
}

const unmount = () => {
  alive = false;
  buildSeq++;
  cancelAnimationFrame(animId);
  animId = 0;
  if (hoverRaf) cancelAnimationFrame(hoverRaf);
  hoverRaf = 0;
  if (ro) { ro.disconnect(); ro = null; }
  window.removeEventListener('resize', onResize);
  if (canvasEl) {
    canvasEl.removeEventListener('pointerdown', onPointerDown);
    canvasEl.removeEventListener('pointermove', onPointerMove);
    canvasEl.removeEventListener('pointerup', onPointerUp);
    canvasEl.removeEventListener('pointerleave', onPointerLeave);
    canvasEl.removeEventListener('wheel', onWheel);
    canvasEl.removeEventListener('contextmenu', onContext);
    canvasEl.removeEventListener('keydown', onKeyDown);
  }
  if (labelLayerRef.value) labelLayerRef.value.innerHTML = '';
  ctx = null;
  canvasEl = null;
};

return {
  mount,
  unmount,
  setOptions,
  rebuild: () => buildAll(),
  refreshMarkers: () => buildMarkerLayer(false),
  rebuildMarkers: (resetAnim = true) => buildMarkerLayer(resetAnim),
  refreshPois: () => rebuildPois(true),
  refreshFlyLines: () => rebuildFlyLines(true),
  refreshFlyLinesGroups: () => rebuildFlyLines(true, false),
  refreshRegions: () => { applyRegionData(); if (ctx) drawFrame(performance.now(), true) },
  refreshTooltip: () => { if (!cfg.showTooltip) hideTip() },
  exportPng,
  exportExcel,
  exportJson,
  exportTemplate,
  parseExcel,
  buildExcelData: (options = {}) => buildExcelSheets(options),
  readPalette,
  resize,
  resetView,
  setViewAngle,
  getViewAngle,
  replay,
  setZoomPercent,
  getZoomPercent: () => zoomPercent
};
}
