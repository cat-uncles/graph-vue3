/**
 * @graph/map-3d 公共出口（纯 JS，框架无关）。
 * Vue 封装（@graph/map-3d）只从这里取引擎能力；本文件不 import 任何 .vue。
 */
export { createRegionMap3D } from './engine.js';
export { PALETTE_KEYS, DEFAULT_PALETTE, BRAND_PALETTES } from './palette.js';
