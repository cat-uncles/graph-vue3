/**
 * 轻量图标集（Vue 3 函数式组件，内联 SVG，不依赖 @element-plus/icons-vue）。
 * 覆盖原图谱用到的全部图标名：Sort / Fold / User / OfficeBuilding / InfoFilled /
 * ZoomIn / ZoomOut / Aim / Close / Document / Download / RefreshLeft / View /
 * Search / TopRight / Monitor / Refresh / Setting / Filter / Collection / ArrowDown / MapLocation / Fullscreen / FullscreenExit。
 */
import { h } from 'vue'

const svg = (ctx, children) => {
  const attrs = ctx.attrs || {}
  const cls = attrs.class
  const style = attrs.style
  return h(
    'svg',
    {
      class: cls ? ['og-ico', cls] : 'og-ico',
      style,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    },
    children
  )
}
const path = (d) => h('path', { d })
const circle = (cx, cy, r) => h('circle', { cx, cy, r })
const rect = (x, y, w, hh, rx) => h('rect', { x, y, width: w, height: hh, rx: rx || 0 })
const line = (x1, y1, x2, y2) => h('line', { x1, y1, x2, y2 })

const mk = (build) => (props, ctx) => svg(ctx, build())

export const Sort = mk(() => [
  path('M8 4v16M8 4L4 8M8 4l4 4'),
  path('M16 20V4M16 20l-4-4M16 20l4-4')
])
export const Fold = mk(() => [
  path('M4 5h16M4 12h9M4 19h16'),
  path('M17 9l3 3-3 3')
])
export const User = mk(() => [
  circle(12, 8, 4),
  path('M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6')
])
export const OfficeBuilding = mk(() => [
  rect(4, 3, 16, 18, 1),
  path('M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2M10 21v-3h4v3')
])
export const InfoFilled = mk(() => [
  circle(12, 12, 9),
  path('M12 11v5'),
  line(12, 7.8, 12.01, 7.8)
])
export const ZoomIn = mk(() => [
  circle(11, 11, 7),
  line(16.5, 16.5, 21, 21),
  path('M8 11h6M11 8v6')
])
export const ZoomOut = mk(() => [
  circle(11, 11, 7),
  line(16.5, 16.5, 21, 21),
  path('M8 11h6')
])
export const Aim = mk(() => [
  circle(12, 12, 7),
  line(12, 2, 12, 6),
  line(12, 18, 12, 22),
  line(2, 12, 6, 12),
  line(18, 12, 22, 12),
  circle(12, 12, 1.6)
])
export const Close = mk(() => [path('M6 6l12 12M18 6L6 18')])
export const Document = mk(() => [
  path('M6 3h8l4 4v14H6z'),
  path('M14 3v4h4'),
  path('M9 12h6M9 16h6')
])
export const Download = mk(() => [
  path('M12 3v12M12 15l-4-4M12 15l4-4'),
  path('M4 17v3h16v-3')
])
export const RefreshLeft = mk(() => [
  path('M4 12a8 8 0 1 0 2.6-5.9'),
  path('M4 4v4h4')
])
export const Refresh = mk(() => [
  path('M20 12a8 8 0 1 1-2.6-5.9'),
  path('M20 4v4h-4')
])
export const View = mk(() => [
  path('M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z'),
  circle(12, 12, 2.8)
])
export const Search = mk(() => [
  circle(11, 11, 7),
  line(16.5, 16.5, 21, 21)
])
export const TopRight = mk(() => [
  path('M7 17L17 7M9 7h8v8')
])
export const Monitor = mk(() => [
  rect(3, 4, 18, 12, 2),
  path('M8 20h8M12 16v4')
])
export const Upload = mk(() => [
  path('M12 15V3M12 3L8 7M12 3l4 4'),
  path('M4 17v3h16v-3')
])
export const Setting = mk(() => [
  circle(12, 12, 3),
  path('M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1.03z')
])

export const Filter = mk(() => [
  path('M3 5h18l-7 8v5l-4 2v-7z')
])
export const Collection = mk(() => [
  rect(4, 4, 7, 7, 1.5),
  rect(13, 4, 7, 7, 1.5),
  rect(4, 13, 7, 7, 1.5),
  rect(13, 13, 7, 7, 1.5)
])
export const ArrowDown = mk(() => [
  path('M6 9l6 6 6-6')
])
export const MapLocation = mk(() => [
  path('M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z'),
  circle(12, 10, 2.5)
])

export const Fullscreen = mk(() => [
  path('M9 9L4 4M9 4H4v5'),
  path('M15 9l5-5M15 4h5v5'),
  path('M15 15l5 5M15 20h5v-5'),
  path('M9 15l-5 5M9 20H4v-5')
])
export const FullscreenExit = mk(() => [
  path('M4 4l5 5M5 9h4V5'),
  path('M20 4l-5 5M19 9h-4V5'),
  path('M20 20l-5-5M19 15h-4v4'),
  path('M4 20l5-5M5 15h4v4')
])

export const ICONS = {
  Sort, Fold, User, OfficeBuilding, InfoFilled, ZoomIn, ZoomOut, Aim, Close,
  Document, Download, RefreshLeft, Refresh, View, Search, TopRight, Monitor, Setting, Upload,
  Filter, Collection, ArrowDown, MapLocation, Fullscreen, FullscreenExit
}
