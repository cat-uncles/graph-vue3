/**
 * radialGraph 导出方法集合 —— **一个方法一个文件、一个函数**，按需引入：
 *
 *   import { exportExcel, exportPng } from '@/components/graph/radialGraph/export'
 *   import { setExportProgress } from '@/components/graph/radialGraph/export'
 *
 * 分两类：
 *   一站式 exportXxx   入参统一 `{ graphData, canvas?, filename?, selection?, fields?, title?, ... }`，
 *                    内部转换 + 构建 + 下载，普通页面直接用这一层
 *   细粒度方法         与 @edustd/logic-export 同名同参，只算 / 只落盘，供自定义流程拼装
 *
 * 实现来自 @edustd/logic-export 的纯数据层（lib/ 为去类型后的 JS 移植）。
 *
 * 图片两条路：`buildExportSvg`（需 logic-diagram 的 `Layout` / `EngineTokens` /
 * `Measurer`，重画真矢量）与 `exportSvg`（无布局时用画布快照）。
 */

// ── 一站式：Excel / Word / XMind / PDF / PNG / SVG / JSON ──
export { exportExcel } from './exportExcel';
export { exportWord } from './exportWord';
export { exportXmind } from './exportXmind';
export { exportPdf } from './exportPdf';
export { exportPng } from './exportPng';
export { exportSvg } from './exportSvg';
export { exportJson } from './exportJson';

// ── 细粒度：表格数据 ──
export { buildGraphRows } from './buildGraphRows';
export { buildParentMap } from './buildParentMap';
export { fieldTextOf } from './fieldTextOf';

// ── 细粒度：落盘 ──
export { downloadBlob } from './downloadBlob';
export { downloadText } from './downloadText';
export { downloadPngPages } from './downloadPngPages';

// ── 细粒度：导出进度 / 取消 ──
export { beginExportProgress } from './beginExportProgress';
export { setExportProgress } from './setExportProgress';
export { requestExportCancel } from './requestExportCancel';
export { isExportCancelled } from './isExportCancelled';
export { endExportProgress } from './endExportProgress';

// ── 细粒度：勾选 / 裁剪 / 连线重接 ──
export { buildExportSelection } from './buildExportSelection';
export { nodeValue } from './nodeValue';
export { columnValue } from './columnValue';
export { prepareExportSources } from './prepareExportSources';
export { reconnectToVisible } from './reconnectToVisible';

// ── 细粒度：矢量 SVG ──
export { buildExportSvg } from './buildExportSvg';

// ── 导出档位（PNG 清晰度倍率 / SVG 输出尺寸，弹窗选）──
export {
  PNG_SCALE_OPTIONS,
  SVG_SIZE_OPTIONS,
  EXPORT_SCALE_MAX,
  DEFAULT_EXPORT_SCALE,
  DEFAULT_SVG_SIZE,
  supportsExportScale,
  scaleOptionsFor,
  resolveScaleOptions,
  exportScaleHint
} from './exportScales';

// 导出面板（弹窗 .vue）已移到各 Vue 封装包，core 只保留纯 JS 导出实现。

// ── radialGraph 数据适配 ──
export { graphToSources, selectionToGraph, nodeIdOf, canvasToBlob, canvasPages } from './adapters';
