<template>
  <div class="radial-graph" :class="{ 'is-embedded': embedded }" :style="pageBarVars">
    <!-- 页面级顶部导航（返回 / 导出导入 / 登录态）由 /bigScreen 传入；
         放在组件根节点内，才能被设置弹窗（z-index 30）正常覆盖 -->
    <slot name="topbar" />
    <main class="layout">
      <graph-stage
        :show-search="showSearch"
        :show-fullscreen="showFullscreen"
        :show-settings="showSettings"
        :show-legend="showLegend"
        :show-column-filter="showColumnFilter"
        :show-bird-view="showBirdView"
        :show-zoom-control="showZoomControl"
        :show-export="showExport && canEdit"
        :export-pos="exportPos"
        :show-import="showImport && canEdit"
        :search-placeholder="searchPlaceholder"
        @open-export="openExport"
      >
        <!-- 页头 / 页尾总览条：由引擎直接画在画布内容里（与图谱同坐标 / 同裁剪），
             条目数据通过 ctrl 选项传入引擎，这里不再渲染 DOM 浮层 -->
      </graph-stage>
    </main>
    <!-- :presets 让设置弹窗的初始选中 / 数值跟页面传入的 ctrlOptions 一致 -->
    <control-modal :show-settings="showSettings" :presets="ctrlOptions" />
    <!-- 导出弹窗：默认 lite（简约左右布局）；export-variant="classic" 切回 1:1 复刻版 -->
    <graph-export-dialog
      v-if="exportVariant === 'classic'"
      ref="exportDialog"
      v-model:visible="exportDialogVisible"
      :columns="exportColumns"
      :nodes="exportNodes"
      :fields="exportDialogFields"
      :title="exportTitle"
      :formats="exportFormats"
      :png-scales="exportPngScales"
      :svg-sizes="exportSvgSizes"
      :default-png-scale="exportDefaultPngScale"
      :default-svg-size="exportDefaultSvgSize"
      :show-scale="exportShowScale"
      :supports-picked="exportSupportsPicked"
      :supports-live="exportSupportsLive"
      :supports-batch="exportSupportsBatch"
      v-bind="exportFormatVisibility"
      :show-search="exportShowSearch"
      :show-columns="exportShowColumns"
      :show-fields="exportShowFields"
      :show-checkboxes="exportShowCheckboxes"
      :filtering="activeExportFiltering"
      :hint="exportHint"
      :error-text="exportError"
      @confirm="onExportConfirm"
    />
    <graph-export-simple-dialog
      v-else
      ref="exportDialogSimple"
      v-model:visible="exportDialogVisible"
      :columns="exportColumns"
      :nodes="exportNodes"
      :fields="exportDialogFields"
      :title="exportTitle"
      :formats="exportFormats"
      :png-scales="exportPngScales"
      :svg-sizes="exportSvgSizes"
      :default-png-scale="exportDefaultPngScale"
      :default-svg-size="exportDefaultSvgSize"
      :show-scale="exportShowScale"
      :supports-picked="exportSupportsPicked"
      :supports-live="exportSupportsLive"
      :supports-batch="exportSupportsBatch"
      v-bind="exportFormatVisibility"
      :show-search="exportShowSearch"
      :show-columns="exportShowColumns"
      :show-fields="exportShowFields"
      :show-checkboxes="exportShowCheckboxes"
      :column-only="exportColumnOnly"
      :error-text="exportError"
      @confirm="onExportConfirm"
    />
    <node-add-modal
      :visible="addModal.visible"
      :node="addModal.node"
      @close="closeAddModal"
      @confirm-add="onAddConfirm"
    />
    <!-- 组件内置右侧详情卡片：页面未监听 node-info 时「详情」打开它 -->
    <div id="rgDrawer" class="drawer" />
    <div id="toast">引擎初始化中…</div>
  </div>
</template>

<script>
/**
 * 产教对接关系板（三列动车样式组件）。
 *
 * 数据不再内置：页面拉取 /collegeRelation/graph 后经适配器转成 columns，
 * 通过 graphData 传入；组件只负责渲染与交互。
 *
 * 对外 props（交互类默认关闭 = 纯展示；图例 / 鸟瞰图默认开启，可用单独 props 关掉）：
 *   graphData       { cols, counts } 三列数据（必需）
 *   showSearch      显示搜索框
 *   showFullscreen  显示「全屏」按钮
 *   showLegend      显示「图例」按钮与左侧图例面板（点击图例隐藏/显示列；默认 false）
 *   showBirdView    显示「鸟瞰图」按钮与小地图（点击/拖动小地图导航；默认 false）
 *   legendOpen      图例面板进来是否展开（仅 showLegend=true 时生效；默认 true）
 *   birdOpen        鸟瞰图面板进来是否展开（仅 showBirdView=true 时生效；默认 true）
 *   showColumnCount 显示列头「数量胶囊」（列名后的 N 个；默认 true）
 *   showZoomControl 显示左下角缩放控件
 *   exportPos       「导出」按钮位置：bottomright（默认）| topright（右上角单独一颗）
 *   enableDrag      允许鼠标拖动/滚轮滚动（空白处平移、列内拖动）
 *   enableWheel     只允许鼠标滚轮滚动列（不启用平移/列拖动）
 *   enableZoom      允许鼠标缩放（Ctrl/Cmd+滚轮、缩放控件）
 *   showSettings    显示「设置」入口与运行控制弹窗
 *   pageHeaderItems / pageFooterItems  页头 / 页尾横向圆角总览条内容（悬浮在画布内，
 *                   显隐与宽高由设置面板「页头页尾」控制；也可用 ctrlOptions 预置，
 *                   宽度支持 full 铺满 / cols 跟随可见列宽+列间距 / custom 自定义 px；
 *                   位置 pageBarVerticalMode：follow 跟随图谱（默认，贴列带 + 内容上下沿）/ edge 固定上下边缘）
 *   nodeSkin / headSkin / coreSkin / trackSkin / trainSkin / pillSkin  换肤（nodeSkin: glass | light | dark，见 theme/）
 *   palette / columnColors / wireColors                     列颜色 / 连线颜色覆盖
 *
 * 对外事件：
 *   node-activate({ core, ci, ii, item, column })
 *   学院/产业的 ↗️ 图标或信息卡片底部「查看…」按钮触发，由页面跳转。
 *   column-action({ action: 'add' | 'import' | 'export', ci, column })
 *   列头胶囊右侧「新增 / 导入 / 导出」按钮触发；未监听时引擎用 toast 演示。
 *   node-edit({ key, core, ci, ii, item, column })
 *   节点「编辑」段触发，页面据此打开写表单。
 *   node-add({ key, ci, ii, item, column, isLast, position })
 *   节点「新增」段。页面**监听了本事件时优先**：直接抛出（position 默认 below），由页面打开自定义
 *   新增窗口，不再弹内置「新增位置」；未监听且 addAskPosition=true 时先弹内置位置选择
 *   （below 向下同级 / above 向上同级 / child 向右下级；末级 isLast 时 child 禁用），确认后触发。
 *   node-delete({ node, hlMode })
 *   节点「删除」段点击后触发（确认弹窗由页面负责），页面据此弹确认并调删除接口。
 *   node-reorder({ ci, from, to, key, column })
 *   卡内拖动 ⠿ 换序落位后触发（本组件已先改列内顺序与画面），页面据此持久化排序。
 *   selection-change({ ci, keys })
 *   卡内多选框 / 单选框（及列头全选框）变化后触发，keys 是该列当前选中的节点 key。
 *   export-request({ source })
 *   右下角「导出」按钮点击。页面监听时**不再打开内置导出弹窗**，由页面打开自定义导出窗口。
 *   import-request({ source })
 *   右下角「导入」按钮点击。页面监听时**不再弹默认文件选择器**，由页面打开自定义导入窗口。
 *   graph-import({ cols }) / export-success / export-error / export-cancelled / graph-ready / view-change …
 *
 * 节点交互（对应需求表）：
 *   Hover          卡片浮起放大，右上角出现 ＋ ℹ️ ✏️ 🗑️ ↗️（企业无 ↗️）
 *   点击节点主体   聚焦关联关系，不打开卡片
 *   点击空白       重置聚焦并关闭抽屉
 *   ℹ️             页面监听 node-info 时抛给页面；否则打开/固定右侧 #rgDrawer 信息卡片
 *   ✏️             交给页面打开编辑表单
 *   🗑️             抛 node-delete，页面弹确认框
 *   ↗️             学院/产业跳转对应详情页
 */
import GraphStage from './components/GraphStage.vue';
import ControlModal from './components/ControlModal.vue';
import NodeAddModal from './components/NodeAddModal.vue';
import GraphExportDialog from './export/GraphExportDialog.vue';
import GraphExportSimpleDialog from './export/GraphExportSimpleDialog.vue';
import GraphExportFilterPanel from './export/GraphExportFilterPanel.vue';
import { toast } from '@graph/shared/utils/toast';
import {
  PNG_SCALE_OPTIONS,
  SVG_SIZE_OPTIONS,
  DEFAULT_EXPORT_SCALE,
  DEFAULT_SVG_SIZE
} from '@graph/radial-graph/core/export/exportScales';
import { graphToSources, selectionToCols, canvasToBlob } from '@graph/radial-graph/core/export/adapters';
import { beginExportProgress } from '@graph/radial-graph/core/export/beginExportProgress';
import { setExportProgress } from '@graph/radial-graph/core/export/setExportProgress';
import { endExportProgress } from '@graph/radial-graph/core/export/endExportProgress';
import { isExportCancelled } from '@graph/radial-graph/core/export/isExportCancelled';
import { requestExportCancel } from '@graph/radial-graph/core/export/requestExportCancel';
import { exportExcel } from '@graph/radial-graph/core/export/exportExcel';
import { exportWord } from '@graph/radial-graph/core/export/exportWord';
import { exportXmind } from '@graph/radial-graph/core/export/exportXmind';
import { exportJson } from '@graph/radial-graph/core/export/exportJson';
import { exportPng } from '@graph/radial-graph/core/export/exportPng';
import { exportSvg } from '@graph/radial-graph/core/export/exportSvg';
import { exportPdf } from '@graph/radial-graph/core/export/exportPdf';
import { buildGraphExcel } from '@graph/radial-graph/core/export/lib/graph-excel.js';
import { buildGraphWord } from '@graph/radial-graph/core/export/lib/graph-word.js';
import { buildGraphXmind } from '@graph/radial-graph/core/export/lib/graph-xmind.js';
import { buildGraphPdf } from '@graph/radial-graph/core/export/lib/graph-pdf.js';
import { svgToBlobAdaptive, svgToJpegBlobAdaptive } from '@graph/radial-graph/core/export/lib/svg-raster.js';
import { svgToPngStream, pngScaleCap } from '@graph/radial-graph/core/export/lib/png-stream.js';
import { downloadBlob, downloadText } from '@graph/radial-graph/core/export/lib/download.js';
import { startEngine } from '@graph/radial-graph/core/engine';
import { DISPLAY_TEXTS } from '@graph/radial-graph/core/config/displayTexts';

/** 内置详情卡片：按节点类型找 /detail/<type>/<id>（优先看 raw 字段，其次看列 id） */
function detailTypeOf(meta) {
  const item = (meta && meta.item) || {};
  const raw = item.raw || {};
  if (raw.academyId) return 'academy';
  if (raw.majorGroupId) return 'group';
  if (raw.majorId) return 'major';
  if (raw.industryId) return 'industry';
  if (raw.companyId) return 'company';
  const colId = (meta && meta.column && meta.column.id) || '';
  return {
    academies: 'academy',
    academy: 'academy',
    groups: 'group',
    group: 'group',
    majors: 'major',
    major: 'major',
    industries: 'industry',
    industry: 'industry',
    companies: 'company',
    company: 'company'
  }[colId] || '';
}

import '@graph/radial-graph/core/styles/base.css';
import '@graph/radial-graph/core/styles/layout.css';
import '@graph/radial-graph/core/styles/stage.css';
import '@graph/radial-graph/core/styles/overlays.css';
import '@graph/radial-graph/core/styles/charts.css';
import '@graph/radial-graph/core/styles/pagebar.css';

const EXPORT_FORMAT_NAMES = {
  svg: 'SVG',
  png: 'PNG',
  xlsx: 'Excel',
  xmind: 'XMind',
  pdf: 'PDF',
  word: 'Word',
  json: 'JSON'
};

/**
 * 图片导出固定倍率（不再让用户选）。
 *
 * 72x（= 12x × 6）：PNG 走**流式编码**（分块渲染 + 逐行压缩），不建整张大画布，
 * 因此不受单张 canvas 的 32767 / 2 亿像素限制；仍按 PNG 输出上限「单边 65535 /
 * 总像素 12 亿」自动降档，降档时控制台打 `[graph-export]` warn。
 * 代价：超大图导出需要几十秒到几分钟，文件可达几十～几百 MB。
 */
const IMAGE_EXPORT_SCALE = 72;

/**
 * PNG 的「清晰度」档位 → 实际倍率。
 * 档位值 `0` / 缺省 = 「最高」：沿用旧行为（请求 IMAGE_EXPORT_SCALE，出图时再按
 * 输出像素上限自动夹取）；1/2/4 = 世界坐标的固定倍率。
 */
function resolveImageScale(scale) {
  const n = Number(scale);
  return n > 0 ? n : IMAGE_EXPORT_SCALE;
}

/**
 * SVG 的「尺寸」档位 → 目标声明宽度（px）。`0` / 缺省 = 「最高」。
 * 「最高」沿用 IMAGE_EXPORT_SCALE 作哨兵，和 exportAs() 的缺省口径一致。
 */
function resolveSvgWidth(scale) {
  const n = Number(scale);
  return n > 0 ? n : IMAGE_EXPORT_SCALE;
}

/**
 * SVG 的「倍率」= 输出文件的固有尺寸倍率：只放大根节点 width/height，
 * viewBox / 坐标原样保留 —— 矢量内容分毫不动，只是声明尺寸变大，
 * 插进文档 / 打印 / 看图软件按声明尺寸栅格化时更清晰（文件体积基本不变）。
 */
function scaleSvgIntrinsic(svgText, factor) {
  const k = Number(factor);
  if (!(k > 0) || Math.abs(k - 1) < 0.001) return svgText;
  return String(svgText).replace(/<svg\b([^>]*)>/i, (whole, attrs) => {
    const wm = /\swidth="([\d.]+)"/i.exec(attrs);
    const hm = /\sheight="([\d.]+)"/i.exec(attrs);
    if (!wm || !hm) return whole;
    const w = Math.round(Number(wm[1]) * k * 100) / 100;
    const h = Math.round(Number(hm[1]) * k * 100) / 100;
    if (!(w > 0) || !(h > 0)) return whole;
    const rest = attrs.replace(/\swidth="[^"]*"/i, '').replace(/\sheight="[^"]*"/i, '');
    return `<svg${rest} width="${w}" height="${h}">`;
  });
}

/**
 * SVG 落盘尺寸倍率：档位是「目标宽度 px」→ 换算成相对世界宽度的倍率；
 * 「最高」（IMAGE_EXPORT_SCALE 哨兵）按 PNG 同一套像素上限取，夹到 72 以内。
 */
function svgSizeFactor(vec, scale) {
  const target = Number(scale);
  if (target === IMAGE_EXPORT_SCALE) {
    return Math.min(IMAGE_EXPORT_SCALE, pngScaleCap(vec.width, vec.height));
  }
  if (!(target > 0) || !(vec.width > 0)) return 1;
  return target / vec.width;
}

/** 等一帧（导出重绘后截图前用；没有 RAF 的环境退化为 setTimeout） */
function nextFrame() {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 16);
  });
}

async function waitFrames(count) {
  for (let i = 0; i < count; i += 1) await nextFrame();
}

/**
 * 兼容引擎 `beginExportRender` 的三种返回形态：
 *   function           旧版：直接把 restore 函数返回来
 *   { restore() {} }   当前版
 *   Promise / undefined  某些热更新 / 旧构建
 * 返回统一的可调用 restore 或 null（由调用方走 setGraphData 兜底还原）。
 */
async function beginExportRenderSafe(engine, cols) {
  if (!engine || typeof engine.beginExportRender !== 'function') return null;
  let result = engine.beginExportRender(cols);
  if (result && typeof result.then === 'function') result = await result;
  if (!result) return null;
  if (typeof result === 'function') return result;
  if (typeof result.restore === 'function') return () => result.restore();
  return null;
}



/** 列内筛选默认属性字段（节点上真有才显示） */
const EXPORT_FILTER_FIELDS = [
  { key: 'abilityType', field: 'abilityType', label: '能力类型' },
  { key: 'generality', field: 'generality', label: '通用程度' },
  { key: 'requirement', field: 'requirement', label: '要求程度' }
];

function uniqueFieldOptions(nodes, field) {
  const seen = {};
  const out = [];
  (nodes || []).forEach(node => {
    const raw = node ? node[field] : null;
    if (raw == null || raw === '') return;
    const text = String(raw);
    if (seen[text]) return;
    seen[text] = true;
    out.push({ value: text, label: text });
  });
  return out;
}

/** 一个节点过不过列内筛选（与弹窗的 filtering.passes 契约一致） */
function passesExportFilter(node, filter) {
  if (!filter || !node) return true;
  const keyword = String(filter.keyword || '').trim().toLowerCase();
  if (keyword) {
    const hay = [node.label, node.badge, node.abilityType, node.generality, node.requirement]
      .concat(Array.isArray(node.tags) ? node.tags : [])
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (hay.indexOf(keyword) < 0) return false;
  }
  const values = filter.values || [];
  if (values.length && values.indexOf(String(node.id)) < 0 && values.indexOf(node.label) < 0) return false;
  const attrs = filter.attrs || {};
  for (const key of Object.keys(attrs)) {
    const picked = attrs[key] || [];
    if (!picked.length) continue;
    if (picked.indexOf(String(node[key] == null ? '' : node[key])) < 0) return false;
  }
  return true;
}

function safeFileLabel(value) {
  return String(value == null ? '' : value).replace(/[\\/:*?"<>|]/g, '_').trim() || '未命名';
}

function batchFileExt(format) {
  return format === 'word' ? 'docx' : format;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function svgTextFromDataUrl(href, width, height) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
    'width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' +
    '<image x="0" y="0" width="' + width + '" height="' + height + '" xlink:href="' + href + '"/></svg>';
}

function blobToArrayBuffer(blob) {
  if (blob && typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
    reader.readAsArrayBuffer(blob);
  });
}

/** 打包 zip —— ⚠️ 先把每个 Blob 读成 ArrayBuffer 再交给 JSZip：
 *  某些环境下 JSZip 对「Blob 作为 file 输入」的探测会失败（非 Excel 全挂就是这个原因）。 */
async function zipBlobFiles(files) {
  const mod = await import('jszip');
  const JSZip = mod.default || mod;
  const zip = new JSZip();
  for (const file of files) {
    const buffer = await blobToArrayBuffer(file.blob);
    zip.file(file.name, buffer);
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}

/** 从子集列里取某个节点的链路（祖先 + 自己 + 后代），列结构保留 */
function extractChainCols(cols, target) {
  const posKey = (ci, i) => ci + ':' + i;
  const keep = cols.map(() => new Set());
  keep[target.ci].add(target.i);

  const forwardSeen = new Set([posKey(target.ci, target.i)]);
  const forwardQueue = [target];
  while (forwardQueue.length) {
    const cur = forwardQueue.shift();
    const next = (cols[cur.ci] && cols[cur.ci].relNext) || [];
    (next[cur.i] || []).forEach(j => {
      const key = posKey(cur.ci + 1, j);
      if (forwardSeen.has(key)) return;
      forwardSeen.add(key);
      keep[cur.ci + 1].add(j);
      forwardQueue.push({ ci: cur.ci + 1, i: j });
    });
  }

  const reverse = cols.map(() => new Map());
  cols.forEach((col, ci) => {
    const next = (col && col.relNext) || [];
    next.forEach((targets, i) => {
      (targets || []).forEach(j => {
        if (!reverse[ci + 1].has(j)) reverse[ci + 1].set(j, []);
        reverse[ci + 1].get(j).push({ ci: ci, i: i });
      });
    });
  });
  const backwardSeen = new Set([posKey(target.ci, target.i)]);
  const backwardQueue = [target];
  while (backwardQueue.length) {
    const cur = backwardQueue.shift();
    const parents = reverse[cur.ci].get(cur.i) || [];
    parents.forEach(parent => {
      const key = posKey(parent.ci, parent.i);
      if (backwardSeen.has(key)) return;
      backwardSeen.add(key);
      keep[parent.ci].add(parent.i);
      backwardQueue.push(parent);
    });
  }

  const posMap = new Map();
  const outCols = cols.map((col, ci) => {
    const idxs = [];
    for (let i = 0; i < ((col && col.items) || []).length; i += 1) {
      if (keep[ci].has(i)) idxs.push(i);
    }
    idxs.forEach((i, pos) => posMap.set(posKey(ci, i), { ci: ci, i: pos }));
    return {
      id: col.id,
      name: col.name,
      type: col.type,
      speed: col.speed,
      loop: col.loop,
      items: idxs.map(i => col.items[i]),
      relNext: idxs.map(() => []),
      coreLinks: []
    };
  });

  cols.forEach((col, ci) => {
    const next = (col && col.relNext) || [];
    for (let i = 0; i < ((col && col.items) || []).length; i += 1) {
      if (!keep[ci].has(i)) continue;
      const fromPos = posMap.get(posKey(ci, i));
      if (!fromPos) continue;
      (next[i] || []).forEach(j => {
        if (!keep[ci + 1].has(j)) return;
        const toPos = posMap.get(posKey(ci + 1, j));
        if (toPos) outCols[ci].relNext[fromPos.i].push(toPos.i);
      });
    }
  });

  if (outCols.length && cols[0]) {
    const idxs = [];
    for (let i = 0; i < (cols[0].items || []).length; i += 1) if (keep[0].has(i)) idxs.push(i);
    outCols[0].coreLinks = (cols[0].coreLinks || [])
      .filter(i => keep[0].has(i))
      .map(i => idxs.indexOf(i))
      .filter(pos => pos >= 0);
  }

  /* 去掉链路末尾的空列（选中范围里排在链路上的节点之后、本身没有链上节点的列） */
  while (outCols.length && (!outCols[outCols.length - 1].items || outCols[outCols.length - 1].items.length === 0)) {
    outCols.pop();
  }

  return outCols;
}

/** 没配 exportFields 时，能力图谱里这几项自动作为属性列候选（节点上真有才显示） */
const DEFAULT_FIELD_CANDIDATES = [
  { key: 'abilityType', label: '能力类型', field: 'abilityType' },
  { key: 'generality', label: '通用程度', field: 'generality' },
  { key: 'requirement', label: '要求程度', field: 'requirement' }
];

/** radialGraph 的 { cols } → 导出选择面板的列 / 节点（节点带上卡片属性，列表更好认） */
function buildExportOptions(graphData) {
  const sources = graphToSources(graphData);
  const cols = (graphData && graphData.cols) || [];
  const nodes = sources.nodes.map(node => {
    const matched = /^c(\d+)i(\d+)$/.exec(node.id);
    if (!matched) return node;
    const col = cols[Number(matched[1])];
    const item = col && Array.isArray(col.items) ? col.items[Number(matched[2])] : null;
    if (!item) return node;
    return Object.assign({}, item, node, {
      badge: item.badge || '',
      tags: Array.isArray(item.tags) ? item.tags : undefined,
      abilityType: item.abilityType || '',
      generality: item.generality || '',
      requirement: item.requirement || ''
    });
  });
  return {
    columns: sources.columns.map(column => ({ key: column.key, label: column.label })),
    nodes
  };
}

/** 引擎画布是透明的：图片导出先铺白底；scale 用于 PNG 倍率 */
function flattenToWhite(source, scale) {
  if (!source) return null;
  const ratio = scale && scale > 0 ? scale : 1;
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * ratio));
  out.height = Math.max(1, Math.round(source.height * ratio));
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return out;
}

export default {
  name: 'RadialGraph',
  components: {
    GraphStage,
    ControlModal,
    NodeAddModal,
    GraphExportDialog,
    GraphExportSimpleDialog
  },
  props: {
    /**
     * 嵌入模式：默认 false（大屏页面级，fixed 铺满视口）。
     * true 时改为相对定位、撑满父容器，供能力图谱等页面内嵌。
     */
    embedded: {
      type: Boolean,
      default: false
    },
    /** 圆心标题（空 = 沿用 DISPLAY_TEXTS.schoolName） */
    coreTitle: {
      type: String,
      default: ''
    },
    /** 圆心类型名（空 = 沿用 DISPLAY_TEXTS.drawer.coreType） */
    coreType: {
      type: String,
      default: ''
    },
    /** 圆心描述（空 = 沿用 DISPLAY_TEXTS.drawer.coreDesc） */
    coreDesc: {
      type: String,
      default: ''
    },
    /**
     * 圆心徽标：默认不画；传字符串（图片地址 / dataURI）时显示自定义徽标。
     */
    coreLogo: {
      type: String,
      default: ''
    },
    /** 三列数据：{ cols, counts } */
    graphData: {
      type: Object,
      default: null
    },
    /** 是否显示搜索框 */
    showSearch: {
      type: Boolean,
      default: true
    },
    /**
     * 页头总览条内容（横向条目；空数组 = 不渲染）。
     * 条目：'学院 12' 或 { label: '学院', value: 12, unit: '个', icon: '◎' }
     * 显隐：设置面板「页头显示 / 隐藏」，也支持 ctrlOptions.pageHeaderVisible。
     * 位置：ctrlOptions.pageBarVerticalMode = 'follow'（跟随图谱，默认）| 'edge'（固定画布上下边缘）。
     */
    pageHeaderItems: {
      type: Array,
      default: () => []
    },
    /** 页尾总览条内容（格式同 pageHeaderItems；显隐：ctrlOptions.pageFooterVisible / 设置面板） */
    pageFooterItems: {
      type: Array,
      default: () => []
    },
    /**
     * 运行控制预设（覆盖 ControlModal 的 DEFAULT_CTRL 默认值，不弹设置面板也能改）：
     * 例如 { colArcBend: 0, coreDisplay: 'none', colTrackMode: 'none', bgMode: 'none' }
     * 启动时合并进引擎 S.CTRL。
     */
    ctrlOptions: {
      type: Object,
      default: () => ({})
    },
    /** 是否显示「全屏」按钮 */
    showFullscreen: {
      type: Boolean,
      default: true
    },
    /** 是否显示「图例」按钮与左侧图例面板（默认 false，当前产品形态不展示） */
    showLegend: {
      type: Boolean,
      default: false
    },
    /** 是否显示「鸟瞰图」按钮与小地图（默认 false，当前产品形态不展示） */
    showBirdView: {
      type: Boolean,
      default: false
    },
    /** 图例面板进来是否展开（仅 showLegend 为 true 时生效；默认 true） */
    legendOpen: {
      type: Boolean,
      default: true
    },
    /** 鸟瞰图面板进来是否展开（仅 showBirdView 为 true 时生效；默认 true） */
    birdOpen: {
      type: Boolean,
      default: true
    },
    /** 是否显示左下角缩放控件 */
    showZoomControl: {
      type: Boolean,
      default: false
    },
    /** 「导出」按钮位置：bottomright（默认，右下工具行）| topright（右上角单独一颗） */
    exportPos: {
      type: String,
      default: 'bottomright'
    },
    /** 是否允许鼠标拖动/滚轮滚动 */
    enableDrag: {
      type: Boolean,
      default: false
    },
    /** 只允许鼠标滚轮滚动列，不启用平移 / 列拖动 */
    enableWheel: {
      type: Boolean,
      default: false
    },
    /** 是否允许鼠标缩放 */
    enableZoom: {
      type: Boolean,
      default: false
    },
    /**
     * 写操作开关：无 Vuex store 的独立宿主用这个控制新增/编辑/删除/导入/导出等写入口。
     * 有 store 时仍按登录 token 判断（兼容原业务仓库），store 缺失时用本 prop。
     */
    editEnabled: {
      type: Boolean,
      default: true
    },
    /** 是否显示「设置」入口与运行控制设置弹窗 */
    showSettings: {
      type: Boolean,
      default: true
    },
    /* ---------- 按钮级显隐（默认全开；分段按钮内所有段都关闭时整组不渲染） ---------- */
    /** 列头「数量胶囊」（列名后的 N 个） */
    showColumnCount: {
      type: Boolean,
      default: true
    },
    /** 列头分段按钮：「新增」 */
    showColumnAdd: {
      type: Boolean,
      default: true
    },
    /** 列头分段按钮：「导入」 */
    showColumnImport: {
      type: Boolean,
      default: true
    },
    /** 列头分段按钮：「导出」 */
    showColumnExport: {
      type: Boolean,
      default: true
    },
    /** 列头「筛选」漏斗（数量胶囊右侧）+ 节点多选面板（默认 false） */
    showColumnFilter: {
      type: Boolean,
      default: false
    },
    /* ---------- 换肤 / 主题（theme/ 目录；全部可运行期切换） ---------- */
    /** 节点卡片皮肤：glass（大屏默认，浅蓝玻璃）| light | dark（配色 + 内容 UI 布局） */
    nodeSkin: { type: String, default: 'glass' },
    /** 列头皮肤：light | dark */
    headSkin: { type: String, default: 'light' },
    /** 圆心区域皮肤：light | dark */
    coreSkin: { type: String, default: 'light' },
    /** 轨道皮肤（三列 + 圆心道砟/枕木/钢轨）：light | dark */
    trackSkin: { type: String, default: 'light' },
    /** 动车皮肤（三列 + 圆心四套车型配色）：light | dark */
    trainSkin: { type: String, default: 'light' },
    /** 节点悬停「胶囊操作栏」皮肤：不传则跟随 nodeSkin */
    pillSkin: { type: String, default: '' },
    /** 基础调色板（列颜色 / 连线颜色的默认档）：light | dark */
    palette: { type: String, default: 'light' },
    /** 每列颜色覆盖：['#ff0000', { dot, edge }, ...]，按列循环；空 = 用调色板默认 */
    columnColors: { type: Array, default: () => [] },
    /** 连线颜色覆盖：{ direct, base, core }（'#rrggbb' 或数字） */
    wireColors: { type: Object, default: () => ({}) },
    /** 节点卡内「拖动」手柄（⠿，换序；带让位过渡动画） */
    showNodeDrag: {
      type: Boolean,
      default: false
    },
    /** 节点卡内「多选框」+ 列头全选框（默认 false） */
    showNodeCheckbox: {
      type: Boolean,
      default: false
    },
    /** 节点卡内「单选框」（列头无对应控件；与多选同时开时以多选为准） */
    showNodeRadio: {
      type: Boolean,
      default: false
    },
    /** 节点分段按钮：「新增」（向下 / 向上新增同级、向右新增下级；末级没有下级项） */
    showNodeAdd: {
      type: Boolean,
      default: true
    },
    /** 节点「新增」时是否先弹「新增位置」选择框；false（默认）直接向下新增同级 */
    addAskPosition: {
      type: Boolean,
      default: false
    },
    /** 节点分段按钮：「详情」 */
    showNodeInfo: {
      type: Boolean,
      default: true
    },
    /** 节点分段按钮：「编辑」 */
    showNodeEdit: {
      type: Boolean,
      default: true
    },
    /** 节点分段按钮：「删除」 */
    showNodeDelete: {
      type: Boolean,
      default: true
    },
    /** 节点分段按钮：「查看总览」（企业节点本身没有该段） */
    showNodeJump: {
      type: Boolean,
      default: true
    },
    /** 节点连线整体显隐（连线 + 端口；false 时优先于设置里的「节点连线」开关） */
    showWires: {
      type: Boolean,
      default: true
    },
    /** 连线中点的「取消关联」红 ✕ */
    showWireDelete: {
      type: Boolean,
      default: true
    },
    /**
     * 连线「取消」按列排除：列 id 数组（如 ['academy', 'groups']）。
     * 两端任一端落在这些列里的连线不显示红 ✕、也不能点取消；其他列不受影响。
     */
    wireDeleteExclude: {
      type: Array,
      default: () => []
    },
    /** 端口拖拽新建关联（悬停源端口 / 拖拽预览） */
    showWireCreate: {
      type: Boolean,
      default: true
    },
    /**
     * 每列「新增」按钮显隐（列 id → true/false）：
     * 例：:column-add="{ groups: true, companies: false }"；未配置的列沿用列数据里的 actions/columnActions。
     */
    columnAdd: {
      type: [Object, Boolean, Function],
      default: () => ({})
    },
    /** 写操作刷新数据时保留当前缩放 / 平移（避免每次像刷新页面一样重新适配） */
    keepViewOnDataChange: {
      type: Boolean,
      default: false
    },
    /**
     * 详情窗口：true = 组件自带右侧详情卡片（#rgDrawer）；
     * false = 抛 node-info 给页面，用页面自己的详情抽屉
     */
    nativeDrawer: {
      type: Boolean,
      default: true
    },
    /**
     * 详情接口取数：nativeDrawer=true 时用它拉 /detail/<type>/<id>；
     * 入参 (type, id) → Promise<data|null>；不传则只用画布内联字段。
     */
    detailFetcher: {
      type: Function,
      default: null
    },
    /** 右下角「导出」按钮与格式菜单 */
    showExport: {
      type: Boolean,
      default: false
    },
    /** 导出文件名前缀（不含扩展名；缺省「能力图谱」） */
    exportName: {
      type: String,
      default: '能力图谱'
    },
    /** 导出面板标题 */
    exportTitle: {
      type: String,
      default: '导出图谱'
    },
    /** 导出弹窗版本：simple = 简约左右布局（默认）；classic = 1:1 复刻版 */
    exportVariant: {
      type: String,
      default: 'simple'
    },
    /** 弹窗里显示哪些格式（白名单）：svg / png / xlsx / xmind / pdf / word / json */
    exportFormats: {
      type: Array,
      default: () => ['svg', 'png', 'xlsx', 'xmind', 'pdf', 'word', 'json']
    },
    /**
     * 导出弹窗的图片档位（两个弹窗共用，不传 = 内置档位）——
     *   exportPngScales        PNG 清晰度：倍率数字，或 { value, label?, hint? }
     *   exportSvgSizes         SVG 尺寸：宽 px 数字，或 { value, label?, hint? }
     *   exportDefaultPngScale / exportDefaultSvgSize  初始档位（需在对应档位里）
     */
    exportPngScales: { type: Array, default: () => PNG_SCALE_OPTIONS.slice() },
    exportSvgSizes: { type: Array, default: () => SVG_SIZE_OPTIONS.slice() },
    exportDefaultPngScale: { type: Number, default: DEFAULT_EXPORT_SCALE },
    exportDefaultSvgSize: { type: Number, default: DEFAULT_SVG_SIZE },
    /** 是否显示导出弹窗的「尺寸 / 清晰度」档位（关掉按第一档导出） */
    exportShowScale: { type: Boolean, default: true },
    /** 导出方式逐项开关（两个弹窗共用）：按选择 / 按如图 / 逐节点 */
    exportSupportsPicked: { type: Boolean, default: true },
    exportSupportsLive: { type: Boolean, default: true },
    exportSupportsBatch: { type: Boolean, default: true },
    /**
     * 简约导出弹窗「只在列上勾选」：节点行不单独勾选（勾一列 = 选中该列全部节点），
     * 也不显示列表「全选 / 清空」；点节点行只切换当前列。
     */
    exportColumnOnly: { type: Boolean, default: false },
    /* ── 格式逐项开关（exportFormats 之外再单独控制某一种） ── */
    exportShowSvg: { type: Boolean, default: true },
    exportShowPng: { type: Boolean, default: true },
    exportShowXlsx: { type: Boolean, default: true },
    exportShowXmind: { type: Boolean, default: true },
    exportShowPdf: { type: Boolean, default: true },
    exportShowWord: { type: Boolean, default: true },
    exportShowJson: { type: Boolean, default: true },
    /* ── 选择区各块的显隐 ── */
    exportShowSearch: { type: Boolean, default: true },
    exportShowColumns: { type: Boolean, default: true },
    exportShowFields: { type: Boolean, default: true },
    exportShowCheckboxes: { type: Boolean, default: true },
    /**
     * 属性列定义（ExportFieldColumn：{ key, label, field, options?, format? }）——
     * 勾选后作为 Excel / Word 的额外列、XMind 的主题备注。
     */
    exportFields: {
      type: Array,
      default: () => []
    },
    /** 列内筛选注入点（可选）：{ panel, fields?, nodeOf, passes } */
    exportFiltering: {
      type: Object,
      default: null
    },
    /** 导出弹窗的补充提示（缺省不显示，保持与原版说明一致） */
    exportHint: {
      type: String,
      default: ''
    },
    /** 右下角「导入」 */
    showImport: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      engine: null,
      /** 引擎未启动前缓存的待恢复视图（setView 调用早于 start 时使用） */
      pendingView: null,
      /** 内置详情卡片当前节点 key：详情接口回来后据此判断用户是否已切换节点 */
      nativeDrawerKey: '',
      /** 页头 / 页尾总览条显隐 + 尺寸（设置面板驱动；启动时按 ctrlOptions 预置，避免闪一下） */
      pageBars: {
        header: !!(this.ctrlOptions && this.ctrlOptions.pageHeaderVisible),
        footer: !!(this.ctrlOptions && this.ctrlOptions.pageFooterVisible),
        /** 位置：follow 跟随图谱（默认，随平移缩放移动）/ edge 固定画布上下边缘 */
        vertical: this.ctrlOptions && this.ctrlOptions.pageBarVerticalMode === 'edge' ? 'edge' : 'follow',
        widthMode: (this.ctrlOptions && this.ctrlOptions.pageBarWidthMode) || 'cols',
        width: +(this.ctrlOptions && this.ctrlOptions.pageBarWidth) || 1200,
        heightMode: (this.ctrlOptions && this.ctrlOptions.pageBarHeightMode) || 'auto',
        height: +(this.ctrlOptions && this.ctrlOptions.pageBarHeight) || 40,
        align: (this.ctrlOptions && this.ctrlOptions.pageBarAlign) || 'center',
        offset: +(this.ctrlOptions && this.ctrlOptions.pageBarOffset) || 0
      },
      /** 「跟随列宽」用的实时列带（引擎每帧关键变化时回调；CSS px，相对画布左缘） */
      pageBarBand: null,
      /** 条目锚点（相对条内容盒左缘）：与可见列列头中心逐一对齐 */
      pageBarAnchors: { header: null, footer: null },
      /** 画布左缘相对舞台左缘的偏移（布局 px；条带按列带定位时要加回来） */
      pageBarBoardLeft: 0,
      /** 节点「新增」弹窗（同级上/下、下一级右） */
      addModal: {
        visible: false,
        node: null
      },
      /** 导出弹窗：显隐 + 打开时构建的列 / 节点（供选择树用） */
      exportDialogVisible: false,
      exportColumns: [],
      exportNodes: [],
      /** 最近一次导出失败的原因（显示在弹窗底栏） */
      exportError: '',
      /** 防重复触发：导出进行中 */
      exporting: false
    };
  },
  computed: {
    /** 页头总览条：设置打开且确有内容才渲染（隐藏时零占位） */
    showPageHeaderBar() {
      return !!(this.pageBars.header && this.pageHeaderItems && this.pageHeaderItems.length);
    },
    /** 页尾总览条：同页头 */
    showPageFooterBar() {
      return !!(this.pageBars.footer && this.pageFooterItems && this.pageFooterItems.length);
    },
    /**
     * 页头 / 页尾条尺寸 + 水平位置（悬浮在舞台内，left / width 相对画布左缘）：
     *   宽度 full 铺满（默认，左右外边距由 CSS 决定）/ cols 跟随「所有可见列宽 + 列间距」/ custom 自定义 px
     *   位置 left / center / right 按列带左缘 / 中心 / 右缘对齐，pageBarOffset px 再微调
     *   高度 auto 跟随默认 / custom 自定义 px（高度经 --rg-page-bar-h 由 pageBarVars 写入）
     *   纵向位置由 pageBarHeaderStyle / pageBarFooterStyle 按「固定上下 / 跟随图谱」再叠加。
     */
    pageBarSizeStyle() {
      const o = this.pageBars;
      const style = {};
      // 「跟随图谱」时条带贴住列带：铺满也按列带宽度走，否则整条横贯画布，看起来像钉在视图上
      const widthMode = this.pageBars.vertical === 'follow' && o.widthMode === 'full' ? 'cols' : o.widthMode;
      if (widthMode === 'full') return style;
      const band = this.pageBarBand;
      const width = widthMode === 'custom'
        ? Math.max(200, Math.min(4000, Math.round(+o.width || 1200)))
        : (band ? Math.max(0, Math.round(band.width)) : 0);
      if (!width) return style; // 跟随列宽但暂无可见列 → 退回铺满
      const align = o.align === 'left' || o.align === 'right' ? o.align : 'center';
      const offset = Math.max(-400, Math.min(400, Math.round(+o.offset || 0)));
      style.width = width + 'px';
      style.right = 'auto';
      if (band) {
        // 锚定列带：条带是舞台的绝对定位子元素，left 直接相对画布左缘（#board 左缘贴舞台左缘）
        let left = band.left;
        if (align === 'center') left += (band.width - width) / 2;
        else if (align === 'right') left += band.width - width;
        left += offset;
        style.left = Math.round(this.pageBarBoardLeft + left) + 'px';
      } else {
        // 没有列带（例如列全被隐藏）：退回舞台左右边缘 / 居中
        if (align === 'left') {
          style.left = 'calc(clamp(16px,1.3vw,26px) + ' + offset + 'px)';
        } else if (align === 'right') {
          style.left = 'auto';
          style.right = 'calc(clamp(16px,1.3vw,26px) + ' + offset + 'px)';
        } else {
          style.left = '50%';
          style.transform = offset ? 'translateX(calc(-50% + ' + offset + 'px))' : 'translateX(-50%)';
        }
      }
      return style;
    },
    /**
     * 页头条样式 = 尺寸 / 水平位置 + 「跟随图谱」时的纵向位置。
     * 条带挂在 #board 内，坐标直接是画布内坐标：
     * follow：列头胶囊上沿（band.top）再往上让出「条高 + 间距」= band.top - 页头让位，
     * 始终在列头上方、不与列头重叠（引擎保证列头不越出画布顶）。
     */
    pageBarHeaderStyle() {
      const style = Object.assign({}, this.pageBarSizeStyle);
      const band = this.pageBarBand;
      if (this.pageBars.vertical === 'follow' && band && Number.isFinite(band.top)) {
        style.top = 'calc(' + Math.round(band.top) + 'px - var(--rg-pb-header-h,0px))';
        style.bottom = 'auto';
      }
      return style;
    },
    /**
     * 页尾条样式 = 尺寸 / 水平位置 + 「跟随图谱」时的纵向位置。
     * 条带挂在 #board 内：follow 贴列内容下沿（band.bottom）+ 6px，排在内容下方、不遮挡。
     */
    pageBarFooterStyle() {
      const style = Object.assign({}, this.pageBarSizeStyle);
      const band = this.pageBarBand;
      if (this.pageBars.vertical === 'follow' && band && Number.isFinite(band.bottom)) {
        style.top = 'calc(' + Math.round(band.bottom) + 'px + 6px)';
        style.bottom = 'auto';
      }
      return style;
    },
    /**
     * 页头 / 页尾悬浮条相关 CSS 变量（写到组件根，舞台内继承）：
     *   --rg-page-bar-h       条高（自动 clamp / 自定义 px）
     *   --rg-pb-header-h      页头显示时画布顶部让位（条高 + 间距），隐藏为 0；
     *                         「跟随图谱」时页尾也用它换算画布顶缘
     *   --rg-pb-footer-h      固定模式：底部控件 / 面板上移量（条高 + 间距），其余为 0
     *   --rg-pb-board-bottom  页尾显示时画布底缘让位（底部控件 + 间距 + 条高），隐藏沿用原值；
     *                         两种纵向模式都保留，让图谱内容不贴边、条带永远有落脚空间
     */
    pageBarVars() {
      const h = this.pageBars.heightMode === 'custom'
        ? Math.max(20, Math.min(120, Math.round(+this.pageBars.height || 40))) + 'px'
        : 'clamp(34px,4.2vh,46px)';
      // 页头 / 页尾已画进画布内容（引擎按条带高度上下内缩内容区），画布本身不再为条带让位
      return {
        '--rg-page-bar-h': h,
        '--rg-pb-header-h': '0px',
        '--rg-pb-footer-h': '0px',
        '--rg-pb-board-bottom': 'clamp(24px,3.8vh,44px)'
      };
    },
    /** 圆心文案参数：传给引擎 S.CORE（空串时引擎回落 DISPLAY_TEXTS） */
    coreOptions() {
      return {
        title: this.coreTitle,
        type: this.coreType,
        desc: this.coreDesc,
        logoSrc: this.coreLogo
      };
    },
    /** 换肤参数：传给引擎 resolveTheme（见 theme/index.js） */
    themeOptions() {
      return {
        nodeSkin: this.nodeSkin,
        headSkin: this.headSkin,
        coreSkin: this.coreSkin,
        trackSkin: this.trackSkin,
        trainSkin: this.trainSkin,
        pillSkin: this.pillSkin || this.nodeSkin,
        palette: this.palette,
        columnColors: this.columnColors,
        wireColors: this.wireColors
      };
    },
    /** 搜索框占位文案：按实际列头拼接（如「搜索二级学院 / 对标产业 / 合作企业」） */
    searchPlaceholder() {
      const cols = (this.graphData && this.graphData.cols) || [];
      const names = cols.map(c => c && c.name).filter(Boolean);
      const prefix = DISPLAY_TEXTS.search.placeholderPrefix;
      return names.length ? prefix + names.join(' / ') : prefix;
    },
    /** 真正参与导出的属性列定义：显式配置优先，否则用节点上真有的能力属性 */
    exportFieldDefs() {
      const configured = Array.isArray(this.exportFields) ? this.exportFields : [];
      if (configured.length) return configured;
      const nodes = this.exportNodes || [];
      return DEFAULT_FIELD_CANDIDATES.filter(field => nodes.some(node => node && node[field.field]));
    },
    /** 导出弹窗的属性列（只给 key/label；真正导出用 exportFieldDefs 全量定义） */
    exportDialogFields() {
      return this.exportFieldDefs.map(field => ({
        key: field.key,
        label: field.label || field.key
      }));
    },
    /** 列内筛选：给导出弹窗注入本地筛选面板（页面可用 export-filtering 覆盖） */
    exportFilteringAdapter() {
      const nodes = this.exportNodes || [];
      const fields = EXPORT_FILTER_FIELDS
        .map(field => ({
          key: field.key,
          field: field.field,
          label: field.label,
          options: uniqueFieldOptions(nodes, field.field)
        }))
        .filter(field => field.options.length > 0);
      return {
        panel: GraphExportFilterPanel,
        fields: fields,
        nodeOf: node => node,
        passes: passesExportFilter
      };
    },
    activeExportFiltering() {
      return this.exportFiltering || this.exportFilteringAdapter;
    },
    /** 传给两个导出弹窗的逐项格式开关 */
    exportFormatVisibility() {
      return {
        showSvg: this.exportShowSvg,
        showPng: this.exportShowPng,
        showXlsx: this.exportShowXlsx,
        showXmind: this.exportShowXmind,
        showPdf: this.exportShowPdf,
        showWord: this.exportShowWord,
        showJson: this.exportShowJson
      };
    },
    /** 登录态：游客只读，写入口一律不渲染（store.user.token 变化时自动重算） */
    canEdit() {
      if (this.$store && this.$store.state && this.$store.state.user) {
        return !!this.$store.state.user.token;
      }
      return this.editEnabled !== false;
    },
    /** 按钮级显隐：启动时注入引擎，运行期变化走 setInteractionOptions。
     *  写操作（新增 / 编辑 / 删除 / 导入 / 导出 / 连线增删 / 拖拽换序）对游客强制关闭。 */
    featureOptions() {
      const edit = this.canEdit;
      return {
        wheelEnabled: this.enableWheel,
        showColumnCount: this.showColumnCount,
        showColumnAdd: edit && this.showColumnAdd,
        showColumnImport: edit && this.showColumnImport,
        showColumnExport: edit && this.showColumnExport,
        showColumnFilter: this.showColumnFilter,
        showNodeDrag: edit && this.showNodeDrag,
        showNodeCheckbox: this.showNodeCheckbox,
        showNodeRadio: this.showNodeRadio,
        showNodeAdd: edit && this.showNodeAdd,
        showNodeInfo: this.showNodeInfo,
        showNodeEdit: edit && this.showNodeEdit,
        showNodeDelete: edit && this.showNodeDelete,
        showNodeJump: this.showNodeJump,
        showWires: this.showWires,
        showWireDelete: edit && this.showWireDelete,
        wireDeleteExclude: this.wireDeleteExclude,
        showWireCreate: edit && this.showWireCreate,
        showExport: edit && this.showExport,
        showImport: edit && this.showImport
      };
    }
  },
  watch: {
    /** 列带 / 条带尺寸变化后，按列头中心重算条目锚点（读 DOM，放在 nextTick） */
    pageBarBand: {
      deep: true,
      handler() {
        this.$nextTick(this.updatePageBarAnchors);
      }
    },
    pageBars: {
      deep: true,
      handler() {
        this.$nextTick(this.updatePageBarAnchors);
      }
    },
    pageHeaderItems: {
      deep: true,
      handler() {
        this.syncPageBarItems();
      }
    },
    pageFooterItems: {
      deep: true,
      handler() {
        this.syncPageBarItems();
      }
    },
    enableDrag(val) {
      if (this.engine) this.engine.setInteractionOptions({ dragEnabled: val });
    },
    enableZoom(val) {
      if (this.engine) this.engine.setInteractionOptions({ zoomEnabled: val });
    },
    enableWheel(val) {
      if (this.engine) this.engine.setInteractionOptions({ wheelEnabled: val });
    },
    featureOptions: {
      deep: true,
      handler(val) {
        if (this.engine) this.engine.setInteractionOptions(val);
      }
    },
    coreOptions: {
      deep: true,
      handler(val) {
        if (this.engine && this.engine.setCoreTexts) this.engine.setCoreTexts(val);
      }
    },
    themeOptions: {
      deep: true,
      handler(val) {
        if (this.engine && this.engine.setTheme) this.engine.setTheme(val);
      }
    },
    graphData(val) {
      if (!val || !Array.isArray(val.cols) || !val.cols.length) return;
      if (this.engine) this.engine.setGraphData(val.cols, { keepView: this.keepViewOnDataChange });
      else this.start();
    }
  },
  mounted() {
    this.start();
  },
  beforeUnmount() {
    if (this.engine) {
      this.engine.stop();
      this.engine = null;
    }
  },
  methods: {
    /** 页头 / 页尾条目变化：交给引擎重绘（条带是画布内容，不再走 DOM） */
    syncPageBarItems() {
      if (this.engine && this.engine.setPageBarItems) {
        this.engine.setPageBarItems(this.pageHeaderItems, this.pageFooterItems);
      }
    },
    /**
     * Vue 3 没有 $listeners：未声明的监听器会挂在 $attrs 上（onWireDelete / onViewChange ...），
     * 用它判断页面是否监听了某个事件，避免无谓地接引擎回调。兼容数组形式的监听器。
     */
    rgHasListener(name) {
      const camel = 'on' + name.split('-').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join('');
      const v = this.$attrs && this.$attrs[camel];
      return typeof v === 'function' || (Array.isArray(v) && v.length > 0);
    },
    /** 右下角「导入」：把解析后的列数据换成新的 graphData，watch 会驱动引擎重建 */
    applyImportedGraph(payload) {
      const cols = (payload && payload.cols) || [];
      if (!cols.length) return;
      const len = (i) => (cols[i] && Array.isArray(cols[i].items) ? cols[i].items.length : 0);
      this.graphData = { cols, counts: { academies: len(0), industries: len(1), companies: len(2) }};
      this.$emit('graph-import', { cols });
    },
    /**
     * 节点「详情」：
     * - nativeDrawer=false → 抛 node-info 给页面自己的详情抽屉（页面负责拉详情）
     * - nativeDrawer=true  → 先用画布数据打开内置卡片，再拉 detail 接口重绘
     */
    handleNodeInfo(meta) {
      if (!meta) return;
      if (!this.nativeDrawer) {
        this.$emit('node-info', meta);
        return;
      }
      this.nativeDrawerKey = meta.key || '';
      if (this.engine && this.engine.openNodeDrawer) this.engine.openNodeDrawer(meta.key);
      this.loadNativeDetail(meta);
    },
    /** 内置详情卡片：拉 /detail/<type>/<id> 回来重绘；失败沿用画布数据 */
    async loadNativeDetail(meta) {
      const item = meta && meta.item;
      if (!item || meta.core) return;
      const type = detailTypeOf(meta);
      if (!type) return;
      const data = this.detailFetcher ? await this.detailFetcher(type, item.id) : null;
      if (!data) return;
      // 请求期间切了节点 / 关了卡片就不再覆盖
      if (this.nativeDrawerKey !== (meta.key || '')) return;
      if (this.engine && this.engine.openNodeDrawer) this.engine.openNodeDrawer(meta.key, data);
    },
    onNodeAction(payload) {
      // 新增：
      //   - 页面监听了 node-add → 事件优先，直接抛给页面（页面自定义新增窗口），不再弹内置「新增位置」；
      //   - 未监听且 addAskPosition=true → 弹内置「新增位置」选择，确认后再抛 node-add；
      //   - 未监听且 addAskPosition=false → 直接以 below 抛出（页面未接则无动作）。
      if (payload.action === 'add') {
        const emitAdd = (position) => this.$emit('node-add', { ...payload, position });
        if (this.rgHasListener('node-add')) {
          emitAdd('below');
          return;
        }
        if (!this.addAskPosition) {
          emitAdd('below');
          return;
        }
        this.addModal = { visible: true, node: payload };
        return;
      }
      // 编辑与删除都由页面弹窗负责（SchemaFormDialog / ConfirmDialog），组件只抛事件
      if (payload.action === 'edit') {
        this.$emit('node-edit', payload);
        return;
      }
      this.$emit('node-delete', { node: payload, hlMode: 'keep' });
    },
    closeAddModal() {
      this.addModal = { visible: false, node: null };
    },
    /** 新增位置已选：交给页面打开对应的新增表单 */
    onAddConfirm({ position }) {
      const node = this.addModal.node;
      this.closeAddModal();
      if (node) this.$emit('node-add', { ...node, position });
    },
    /** 供页面在数据刷新前清掉聚焦（可选） */
    clearSelection() {
      if (this.engine && this.engine.clearSelection) this.engine.clearSelection();
    },
    /** 切换某列显隐（外部图例点击用）；变化后会触发 column-visibility 事件 */
    toggleColumn(ci) {
      if (this.engine && this.engine.toggleColumn) this.engine.toggleColumn(+ci);
    },
    /** 设置某列显隐 */
    setColumnVisible(ci, visible) {
      if (this.engine && this.engine.setColumnVisible) this.engine.setColumnVisible(+ci, !!visible);
    },
    /** 当前被隐藏的列下标 */
    getHiddenCols() {
      return this.engine && this.engine.getHiddenCols ? this.engine.getHiddenCols() : [];
    },
    /** 各列主题色（与图谱列头 / 内建图例一致） */
    getColumnColors() {
      return this.engine && this.engine.getColumnColors ? this.engine.getColumnColors() : [];
    },
    /**
     * 计算页头 / 页尾条目的锚点：条目数量与可见列数相同 → 逐列对齐列头中心；
     * 数量不同 → 在列带内均分。锚点换算成「相对条内容盒左缘」的像素，供绝对定位。
     */
    updatePageBarAnchors() {
      const band = this.pageBarBand;
      const board = this.$el && this.$el.querySelector('#board');
      const next = { header: null, footer: null };
      if (!band || !Array.isArray(band.centers) || !band.centers.length || !board) {
        this.pageBarAnchors = next;
        return;
      }
      const boardRect = board.getBoundingClientRect();
      // 页面若被外层 transform: scale 缩放，rect 是缩放后像素；先换算回布局 px（列带 centers 是布局 px）
      const scale = board.clientWidth ? boardRect.width / board.clientWidth : 1;
      const boardLeft = boardRect.left / (scale || 1);
      // 条带挂在 #board 内：left 直接相对画布左缘，无需再叠加偏移
      this.pageBarBoardLeft = 0;
      const build = (refName, items) => {
        const comp = this.$refs[refName];
        const el = comp && comp.$el;
        if (!el || !items || !items.length) return null;
        const inner = el.querySelector('.rg-page-bar-inner');
        if (!inner) return null;
        const base = inner.getBoundingClientRect().left / (scale || 1) - boardLeft;
        const xs = band.centers.length === items.length
          ? band.centers
          : Array.from({ length: items.length }, (_, i) => band.left + band.width * (i + 0.5) / items.length);
        return xs.map((x) => Math.round(x - base));
      };
      next.header = build('pageBarHeader', this.pageHeaderItems);
      next.footer = build('pageBarFooter', this.pageFooterItems);
      this.pageBarAnchors = next;
    },
    start() {
      const data = this.graphData;
      if (!data || !Array.isArray(data.cols) || !data.cols.length) return;
      // 子组件已渲染，DOM 中存在 #board / #ctrlModal 等节点
      this.engine = startEngine({
        cols: data.cols,
        ctrl: this.ctrlOptions,
        /* 页头 / 页尾总览条条目：引擎直接画在画布内容里（与图谱同坐标 / 同裁剪） */
        pageHeaderItems: this.pageHeaderItems,
        pageFooterItems: this.pageFooterItems,
        /* 构建完成（含渐进式）后通知页面，用于收起 loading 遮罩 */
        onReady: () => this.$emit('graph-ready'),
        theme: this.themeOptions,
        core: this.coreOptions,
        dragEnabled: this.enableDrag,
        zoomEnabled: this.enableZoom,
        searchVisible: this.showSearch,
        /* 图例 / 鸟瞰图：进来默认展开（页面可传 :legend-open="false" / :bird-open="false" 收起来） */
        legendOpen: this.showLegend && this.legendOpen,
        birdOpen: this.showBirdView && this.birdOpen,
        columnAddMap: this.columnAdd,
        ...this.featureOptions,
        onNodeActivate: (meta) => this.$emit('node-activate', meta),
        onNodeAction: (payload) => this.onNodeAction(payload),
        onColumnAction: (payload) => this.$emit('column-action', payload),
        /* 列显隐变化（内建图例 / 外部图例 / 搜索跳转均会触发），供页面自定义图例同步 */
        onColumnVisibility: (payload) => this.$emit('column-visibility', payload),
        onGraphImport: (payload) => this.applyImportedGraph(payload),
        /* 右下角「导入」：页面监听 import-request 时用自定义窗口，不弹默认文件选择器 */
        onImportRequest: this.rgHasListener('import-request')
          ? () => this.$emit('import-request', { source: 'button' })
          : null,
        onWireCreate: (payload) => this.$emit('wire-create', payload),
        onWireDelete: this.rgHasListener('wire-delete') ? (payload) => this.$emit('wire-delete', payload) : null,
        onViewChange: this.rgHasListener('view-change') ? (payload) => this.$emit('view-change', payload) : null,
        onNodeReorder: (payload) => this.$emit('node-reorder', payload),
        onNodeSelection: (payload) => this.$emit('selection-change', payload),
        onNodeClick: (meta) => this.$emit('node-click', meta),
        onNodeHover: this.rgHasListener('node-hover')
          ? (payload) => this.$emit('node-hover', payload)
          : null,
        onNodeClear: () => {
          this.nativeDrawerKey = '';
          this.$emit('node-clear');
        },
        // nativeDrawer=true 用组件自带右侧卡片（内部拉 detail 接口重绘）；false 时抛 node-info 给页面抽屉
        onNodeInfo: (meta) => this.handleNodeInfo(meta),
        // 设置面板里的「页头 / 页尾」总览条开关 / 尺寸 → 同步渲染
        onPageBarsChange: (state) => {
          this.pageBars = {
            header: !!state.header,
            footer: !!state.footer,
            vertical: state.vertical === 'follow' ? 'follow' : 'edge',
            widthMode: state.widthMode === 'custom' ? 'custom' : 'cols',
            width: +state.width || 1200,
            heightMode: state.heightMode === 'custom' ? 'custom' : 'auto',
            height: +state.height || 40,
            align: state.align === 'left' || state.align === 'right' ? state.align : 'center',
            offset: +state.offset || 0
          };
        },
        // 「跟随列宽」：引擎把当前可见列带的 left/width（CSS px）回传
        onPageBarsLayout: (band) => {
          this.pageBarBand = band && +band.width > 0
            ? {
              left: +band.left || 0,
              width: +band.width || 0,
              // 各可见列列头中心（条目逐一对齐用，不能丢）
              centers: Array.isArray(band.centers) ? band.centers.slice() : [],
              // 纵向「跟随图谱」用：列头胶囊上沿 / 列内容下沿（CSS px，相对画布顶部）
              top: Number.isFinite(band.top) ? +band.top : null,
              bottom: Number.isFinite(band.bottom) ? +band.bottom : null
            }
            : null;
        }
      });
      // 页面可能在引擎启动前就 setView（例如 overlay 恢复）：启动后补一次
      if (this.pendingView) {
        this.engine.setView(this.pendingView);
        this.pendingView = null;
      }
      /* 引擎刚启动（换数据会重置显隐）：同步一次当前列显隐给外部图例 */
      if (this.rgHasListener('column-visibility')) {
        this.$emit('column-visibility', {
          hidden: this.getHiddenCols(),
          total: Array.isArray(this.graphData && this.graphData.cols) ? this.graphData.cols.length : 0,
          colors: this.getColumnColors()
        });
      }
    },
    /** 当前视图（页面保存 overlay 等用） */
    getView() {
      if (this.engine && this.engine.getView) return this.engine.getView();
      return this.pendingView;
    },
    /** 恢复视图（引擎未就绪时先缓存，启动后应用） */
    setView(view) {
      this.pendingView = view || null;
      if (this.engine && this.engine.setView) {
        this.engine.setView(view);
        this.pendingView = null;
      }
    },
    /**
     * 按当前「视图方式」重新适配（适配居中 / 原始尺寸）并复位平移。
     * 供页面在「已经是该模式、但用户手动缩放过」时重新生效（如压测页的适配全景按钮）。
     */
    resetView() {
      if (this.engine && this.engine.resetView) this.engine.resetView();
    },
    /** 右下角「导出」：构建选择数据后打开导出弹窗（页面可经 ref 直接调用） */
    openExport() {
      if (!this.canEdit) return; // 游客只读：导出对游客隐藏
      // 页面监听了 export-request → 由页面自定义导出窗口，不再打开内置导出弹窗
      if (this.rgHasListener('export-request')) {
        this.$emit('export-request', { source: 'button' });
        return;
      }
      const built = buildExportOptions(this.graphData);
      this.exportColumns = built.columns;
      this.exportNodes = built.nodes;
      this.exportError = '';
      this.exportDialogVisible = true;
    },
    closeExport() {
      this.exportDialogVisible = false;
    },
    /** 导出弹窗「导出」：selection 为 null = 按如图（不按勾选）；batch = 按层级逐节点 */
    onExportConfirm(selection, format, scale, mode, batch) {
      if (batch && batch.column) return this.runBatchExport(selection, format, scale, batch.column);
      return this.runExport(selection, format, scale, mode);
    },
    /**
     * 不打开弹窗、直接导出某格式（excel / xlsx / word / xmind / json / png / svg / pdf）。
     * 供页面按需调用：this.$refs.graph.exportAs('excel')
     */
    exportAs(format) {
      return this.runExport(null, format, IMAGE_EXPORT_SCALE, 'live');
    },
    /** 取消正在进行的导出（进度浮层的「取消导出」也是同一个入口） */
    cancelExport() {
      requestExportCancel();
    },
    /**
     * 导出执行 —— data / live 两种方式在这里真正分开：
     *   data  xlsx/word/xmind 走勾选集；png/svg/pdf 先按勾选重绘图谱再截图；json 裁成勾选集
     *   live  数据格式取引擎当前可见列 / 筛选后的节点；图片取当前画布
     * 全程走导出进度浮层（支持取消）。
     */
    async runExport(selection, format, scale, mode) {
      if (this.exporting) return;
      const cols = (this.graphData && this.graphData.cols) || [];
      const key = format === 'excel' ? 'xlsx' : format;
      if (!cols.length) {
        this.$emit('export-error', { format: key, error: new Error('当前没有可导出的内容') });
        return;
      }
      this.exporting = true;
      this.exportError = '';
      const name = EXPORT_FORMAT_NAMES[key] || String(key).toUpperCase();
      const base = String(this.exportName || '能力图谱').replace(/[\\/:*?"<>|]/g, '_') || '能力图谱';
      const fields = this.exportFieldDefs;
      const engine = this.engine;
      const graphData = { cols: cols };
      const picked = mode === 'live' ? null : selection;
      let outcome = 'success';

      beginExportProgress('正在准备导出数据…', { title: '正在导出 ' + name });
      try {
        if (isExportCancelled()) {
          outcome = 'cancelled';
          return;
        }

        if (key === 'xlsx' || key === 'word' || key === 'xmind') {
          setExportProgress('正在生成 ' + name + '…', 25);
          let data = graphData;
          if (mode === 'live' && engine && engine.getLiveGraphData) {
            const live = engine.getLiveGraphData();
            if (live && live.cols && live.cols.length) data = { cols: live.cols };
          }
          const opts = {
            graphData: data,
            selection: mode === 'live' ? undefined : (picked || undefined),
            fields: fields,
            filename: base + (key === 'xlsx' ? '.xlsx' : key === 'word' ? '.docx' : '.xmind'),
            sheetName: base,
            title: base
          };
          if (key === 'xlsx') await exportExcel(opts);
          else if (key === 'word') await exportWord(opts);
          else await exportXmind(opts);
        } else if (key === 'json') {
          setExportProgress('正在生成 JSON…', 25);
          let data = graphData;
          if (mode === 'live' && engine && engine.getLiveGraphData) {
            const live = engine.getLiveGraphData();
            if (live && live.cols && live.cols.length) data = { cols: live.cols };
          } else if (mode !== 'live' && selection) {
            const subset = selectionToCols(cols, selection);
            if (subset.cols.length) data = { cols: subset.cols };
          }
          exportJson({ graphData: data, filename: base + '.json' });
        } else {
          /* 弹窗档位：PNG 是倍率、SVG 是目标宽度（0/缺省 = 最高）；其它格式忽略 */
          const imageScale = key === 'png' ? resolveImageScale(scale)
            : key === 'svg' ? resolveSvgWidth(scale)
              : IMAGE_EXPORT_SCALE;
          const result = await this.exportImage(key, imageScale, picked, base);
          if (result && result.cancelled) {
            outcome = 'cancelled';
            return;
          }
        }

        if (isExportCancelled()) {
          outcome = 'cancelled';
          return;
        }
        setExportProgress('正在下载…', 95);
        this.exportDialogVisible = false;
        this.$emit('export-success', { format: key });
        /* 导出完成提示（浮层里也有「导出完成」，这里是过后仍能看到的 toast） */
        toast.success('导出成功');
      } catch (e) {
        outcome = 'error';
        this.exportError = (e && (e.message || e.msg)) || '导出失败';
        toast.error('导出失败');
        if (typeof console !== 'undefined' && console.error) console.error('[graph-export]', key, e);
        this.$emit('export-error', { format: key, error: e });
      } finally {
        this.exporting = false;
        endExportProgress();
        if (outcome === 'cancelled') this.$emit('export-cancelled', { format: key });
      }
    },
    /**
     * 图片导出：
     *   data（勾选）/ live（当前视图）都按「对应的那套列数据」临时重绘 → 整图长图；
     *   只有引擎缺少重绘接口（旧构建）才退回截当前画布。
     * live 取的是当前可见列 + 列筛选后的节点（getLiveGraphData），仍是**整图**，不再按视口裁剪。
     */
    async exportImage(format, scale, selection, base) {
      const engine = this.engine;
      if (!engine || !engine.getCanvas) throw new Error('画布未就绪，无法导出图片');
      let restore = null;
      let rendered = false;
      /* restore 缺失时的兜底数据：页面给了 graphData 用它，否则在重绘**之前**取一份实时数据 */
      let originalCols = [];
      try {
        let canvas = null;
        let cols = null;
        let redrawText = '';
        originalCols = (this.graphData && this.graphData.cols)
          || (engine.getLiveGraphData ? (engine.getLiveGraphData() || {}).cols : null)
          || [];
        if (selection) {
          const subset = selectionToCols((this.graphData && this.graphData.cols) || [], selection);
          if (!subset.cols.length) throw new Error('没有可导出的节点');
          cols = subset.cols;
          redrawText = '正在按勾选重绘图谱…';
        } else if (engine.getLiveGraphData) {
          const live = engine.getLiveGraphData();
          if (live && Array.isArray(live.cols) && live.cols.length) {
            cols = live.cols;
            redrawText = '正在重绘当前图谱…';
          }
        }
        if (cols && engine.beginExportRender) {
          setExportProgress(redrawText, 8);
          rendered = true;
          restore = await beginExportRenderSafe(engine, cols);
          await waitFrames(2);
          if (isExportCancelled()) return { cancelled: true };
          /*
           * 真矢量整图：引擎直接给一个 SVG（世界坐标、不分页），
           * PNG / PDF 再由前端按倍率自适应栅格化 —— 长图不再拆 -01/-02。
           */
          if (typeof engine.renderFullGraphSvg === 'function') {
            setExportProgress('正在收集图谱矢量数据…', 12);
            /*
             * 引擎内部百分比（卡片 20→70、拼装 80）压到 12–25 这一段：
             * 收集很快，真正耗时的是后面的栅格化，进度条大头留给它。
             */
            const vec = await engine.renderFullGraphSvg({
              shouldCancel: isExportCancelled,
              onProgress: (text, percent) => setExportProgress(
                text,
                typeof percent === 'number'
                  ? 12 + Math.round(Math.max(0, Math.min(100, percent)) * 0.13)
                  : undefined
              )
            });
            if (isExportCancelled()) return { cancelled: true };
            if (!vec || !vec.svg) throw new Error('没有可导出的内容');
            if (typeof console !== 'undefined' && console.info) {
              console.info('[graph-export] 矢量画布', vec.width + '×' + vec.height, 'requested scale=' + scale);
            }
            await this.exportFullSvg(vec, format, base, scale);
            return { cancelled: false };
          }
          /* 旧引擎兜底：1:1 × 倍率分块渲染（优先一张长图；超大图才分页）。
             SVG 的「尺寸」档不适用于位图兜底，按最高倍率口径走 */
          const fallbackScale = format === 'png' ? scale : IMAGE_EXPORT_SCALE;
          let full = null;
          if (typeof engine.renderFullGraphPages === 'function') {
            setExportProgress('正在渲染整图…', 25);
            full = await engine.renderFullGraphPages(fallbackScale, isExportCancelled);
          }
          if (isExportCancelled()) return { cancelled: true };
          if (full && full.pages && full.pages.length) {
            await this.exportFullPages(full, format, base);
            return { cancelled: false };
          }
          /* 旧引擎没有整图分页接口：退回当前画布 */
          canvas = flattenToWhite(engine.getCanvas(), format === 'png' ? scale : 1);
        } else {
          canvas = flattenToWhite(engine.getCanvas(), format === 'png' ? scale : 1);
        }
        if (!canvas) throw new Error('画布快照失败');
        setExportProgress('正在生成 ' + (EXPORT_FORMAT_NAMES[format] || format) + '…', 60);
        if (format === 'png') await exportPng({ canvas: canvas, filename: base + '.png' });
        else if (format === 'svg') await exportSvg({ canvas: canvas, filename: base + '.svg' });
        else if (format === 'pdf') await exportPdf({ canvas: canvas, filename: base + '.pdf' });
        else throw new Error('未知导出格式：' + format);
        return { cancelled: false };
      } finally {
        if (restore) {
          await restore();
          await waitFrames(1);
        } else if (rendered && engine.setGraphData) {
          /* 引擎没给出 restore 句柄（旧构建 / 热更新混合）：用原数据兜底还原 */
          engine.setGraphData(originalCols, { keepView: true });
          await waitFrames(1);
        }
      }
    },
    /**
     * 按层级逐节点：目标列里每个勾中节点各导出一份「自己的链路」（祖先 + 自己 + 后代），
     * 以勾选范围裁剪，全部收进一个 zip。全程进度条（可取消）。
     */
    async runBatchExport(selection, format, scale, columnKey) {
      if (this.exporting) return;
      const cols = (this.graphData && this.graphData.cols) || [];
      const key = format === 'excel' ? 'xlsx' : format;
      /* 逐节点批量：PNG 按倍率、SVG 按目标宽度出图，其它格式忽略档位 */
      const imageScale = key === 'png' ? resolveImageScale(scale)
        : key === 'svg' ? resolveSvgWidth(scale)
          : IMAGE_EXPORT_SCALE;
      if (!selection || !cols.length) {
        this.$emit('export-error', { format: key, error: new Error('没有可导出的内容') });
        return;
      }
      this.exporting = true;
      this.exportError = '';
      const name = EXPORT_FORMAT_NAMES[key] || String(key).toUpperCase();
      const base = String(this.exportName || '能力图谱').replace(/[\\/:*?"<>|]/g, '_') || '能力图谱';
      let outcome = 'success';
      beginExportProgress('正在准备逐节点导出…', {
        title: '正在导出 ' + name,
        subtitle: '按层级逐节点导出，可随时取消'
      });
      try {
        const subset = selectionToCols(cols, selection);
        const colIndex = subset.cols.findIndex(col => String(col.id) === String(columnKey));
        if (colIndex < 0) throw new Error('找不到要导出的层级');
        const positions = subset.positions || new Map();
        const targets = [];
        (selection.nodeIds || []).forEach(id => {
          const at = positions.get(id);
          if (!at || at.ci !== colIndex) return;
          const item = subset.cols[colIndex].items[at.i];
          if (!item) return;
          targets.push({ ci: at.ci, i: at.i, label: item.fullName || item.name || id });
        });
        if (!targets.length) throw new Error('当前层级没有勾选节点');

        const files = [];
        for (let k = 0; k < targets.length; k += 1) {
          if (isExportCancelled()) {
            outcome = 'cancelled';
            break;
          }
          const target = targets[k];
          setExportProgress(
            '正在导出 ' + target.label + '（' + (k + 1) + '/' + targets.length + '）',
            Math.round((k / targets.length) * 100),
            { done: k, total: targets.length }
          );
          const chain = extractChainCols(subset.cols, target);
          let result;
          try {
            result = await this.buildBatchFile(chain, key, imageScale, target.label);
          } catch (err) {
            throw new Error(
              '生成「' + target.label + '」的 ' + name + ' 失败：' +
              ((err && (err.message || err.msg)) || err)
            );
          }
          if (isExportCancelled()) {
            outcome = 'cancelled';
            break;
          }
          const list = Array.isArray(result) ? result.filter(Boolean) : (result ? [result] : []);
          const no = String(k + 1).padStart(2, '0');
          const ext = batchFileExt(key);
          list.forEach((blob, index) => {
            const suffix = list.length > 1 ? '-' + String(index + 1).padStart(2, '0') : '';
            files.push({
              name: no + '-' + safeFileLabel(target.label) + suffix + '.' + ext,
              blob: blob
            });
          });
        }
        if (outcome === 'cancelled') return;
        if (!files.length) throw new Error('没有生成任何文件');
        setExportProgress('正在打包…', 99, { done: targets.length, total: targets.length });
        const zipBlob = await zipBlobFiles(files);
        if (isExportCancelled()) {
          outcome = 'cancelled';
          return;
        }
        const columnMeta = subset.cols[colIndex];
        downloadBlob(zipBlob, base + '-' + safeFileLabel(columnMeta.name || columnKey) + '.zip');
        this.exportDialogVisible = false;
        this.$emit('export-success', {
          format: key,
          batch: { column: columnKey, count: files.length }
        });
        toast.success('导出成功');
      } catch (e) {
        outcome = 'error';
        this.exportError = (e && (e.message || e.msg)) || '导出失败';
        toast.error('导出失败');
        if (typeof console !== 'undefined' && console.error) console.error('[graph-export]', key, e);
        this.$emit('export-error', { format: key, error: e });
      } finally {
        this.exporting = false;
        endExportProgress();
        if (outcome === 'cancelled') this.$emit('export-cancelled', { format: key });
      }
    },
    /** 生成单个节点的文件（数据格式返回 Blob；图片先临时重绘再截图） */
    async buildBatchFile(chainCols, format, scale, label) {
      const fields = this.exportFieldDefs;
      if (format === 'xlsx' || format === 'word' || format === 'xmind') {
        const sources = graphToSources({ cols: chainCols });
        if (format === 'xlsx') {
          return buildGraphExcel({
            columns: sources.columns,
            nodes: sources.nodes,
            edges: sources.edges,
            fields: fields,
            sheetName: label
          });
        }
        if (format === 'word') {
          return buildGraphWord({
            columns: sources.columns,
            nodes: sources.nodes,
            edges: sources.edges,
            fields: fields,
            sheetName: label
          });
        }
        return buildGraphXmind({
          columns: sources.columns,
          nodes: sources.nodes,
          edges: sources.edges,
          fields: fields,
          title: label
        });
      }
      if (format === 'json') {
        return new Blob(
          [JSON.stringify({ exportedAt: new Date().toISOString(), cols: chainCols }, null, 2)],
          { type: 'application/json' }
        );
      }

      const engine = this.engine;
      if (!engine || !engine.getCanvas) {
        throw new Error('画布未就绪，无法导出图片');
      }
      if (typeof engine.beginExportRender !== 'function') {
        throw new Error('引擎缺少导出重绘接口（请刷新页面 / 重新编译后重试）');
      }
      const restore = await beginExportRenderSafe(engine, chainCols);
      try {
        await waitFrames(2);
        if (isExportCancelled()) return null;
        /* 真矢量整图（与单份导出同一套）：一个 SVG → 按格式落盘 */
        if (typeof engine.renderFullGraphSvg === 'function') {
          const vec = await engine.renderFullGraphSvg({ shouldCancel: isExportCancelled });
          if (isExportCancelled()) return [];
          if (!vec || !vec.svg) throw new Error('没有可导出的内容');
          return await this.fullSvgToBatchBlobs(vec, format, scale);
        }
        /* 旧引擎兜底：1:1 × 倍率分块渲染（优先一张；超大图才分页）。
           SVG 的「尺寸」档不适用于位图兜底，按最高倍率口径走 */
        const fallbackScale = format === 'png' ? scale : IMAGE_EXPORT_SCALE;
        let full = null;
        if (typeof engine.renderFullGraphPages === 'function') {
          full = await engine.renderFullGraphPages(fallbackScale, isExportCancelled);
        }
        if (isExportCancelled()) return [];
        if (full && full.pages && full.pages.length) {
          return await this.fullPagesToBatchBlobs(full, format);
        }
        /* 旧引擎没有整图分页接口：退回当前画布 */
        if (format === 'pdf') {
          const jpeg = await canvasToBlob(
            flattenToWhite(engine.getCanvas(), scale),
            'image/jpeg'
          );
          if (!jpeg) throw new Error('画布快照失败');
          return buildGraphPdf([jpeg]);
        }
        const canvas = flattenToWhite(
          engine.getCanvas(),
          format === 'png' ? scale : 1
        );
        if (!canvas) throw new Error('画布快照失败');
        const png = await canvasToBlob(canvas, 'image/png');
        if (!png) throw new Error('画布快照失败');
        if (format === 'png') return png;
        const href = await blobToDataUrl(png);
        return new Blob([svgTextFromDataUrl(href, canvas.width, canvas.height)], {
          type: 'image/svg+xml'
        });
      } finally {
        if (restore) {
          await restore();
        } else if (engine.setGraphData) {
          /* 引擎没给出 restore 句柄（旧构建 / 热更新混合）：用原数据兜底还原 */
          engine.setGraphData((this.graphData && this.graphData.cols) || [], { keepView: true });
        }
        await waitFrames(1);
      }
    },
    /** 单份图片：把分页画布按格式落盘（PNG 多页 → zip、PDF 多页、SVG 拼成实际尺寸一张） */
    async exportFullPages(full, format, base) {
      const pages = full.pages || [];
      if (!pages.length) throw new Error('没有可导出的内容');
      if (format === 'png') {
        const blobs = [];
        for (const page of pages) {
          const white = page;
          const blob = white ? await canvasToBlob(white, 'image/png') : null;
          if (!blob) throw new Error('画布快照失败');
          blobs.push(blob);
        }
        await exportPng({ pages: blobs, filename: base + '.png' });
        return;
      }
      if (format === 'pdf') {
        const jpegs = [];
        for (const page of pages) {
          const white = page;
          const jpeg = white ? await canvasToBlob(white, 'image/jpeg') : null;
          if (!jpeg) throw new Error('画布快照失败');
          jpegs.push(jpeg);
        }
        await exportPdf({ pages: jpegs, filename: base + '.pdf' });
        return;
      }
      downloadBlob(await this.buildPagesSvgBlob(full), base + '.svg');
    },
    /**
     * 真矢量整图落盘：SVG 直接下载；PNG / PDF 由 `svg-raster.js` 自适应倍率栅格化
     * （装不下就降倍率，允许 < 1x，永远一张、不分页）。
     */
    async exportFullSvg(vec, format, base, scale) {
      if (format === 'svg') {
        /* 矢量无损；档位只是放大声明尺寸（「最高」按 PNG 同一套像素上限取倍率） */
        downloadText(scaleSvgIntrinsic(vec.svg, svgSizeFactor(vec, scale)), base + '.svg', 'image/svg+xml');
        return;
      }
      if (format === 'png') {
        /* 栅格化是整条导出里最耗时的阶段 —— 进度条 25→90 都给它 */
        setExportProgress('正在栅格化 PNG…', 25);
        const progress = (done, total) => setExportProgress(
          '正在渲染 PNG（' + done + '/' + total + ' 行）…',
          25 + Math.round(65 * done / Math.max(1, total))
        );
        /* 优先流式编码：不建整张大画布，不受单张 canvas 上限约束，可做 60x+
           （CompressionStream 不可用时内部自动退回 pako，仍然走这条） */
        if (typeof svgToPngStream === 'function') {
          try {
            const streamed = await svgToPngStream(vec.svg, vec.width, vec.height, {
              maxScale: scale,
              shouldCancel: isExportCancelled,
              onProgress: progress
            });
            if (isExportCancelled()) return;
            if (streamed) {
              if (typeof console !== 'undefined' && console.info) {
                console.info('[graph-export] PNG(stream/' + streamed.backend + ')',
                  streamed.width + '×' + streamed.height,
                  'scale=' + streamed.scale, 'bytes=' + streamed.blob.size);
                if (streamed.scale < scale) {
                  console.warn('[graph-export] 目标倍率 ' + scale + 'x 超出 PNG 输出上限，已降到 ' +
                    streamed.scale + 'x');
                }
              }
              setExportProgress('正在下载 ' + streamed.width + '×' + streamed.height + '（' + streamed.scale + 'x）…', 92);
              await exportPng({
                pages: [streamed.blob],
                /* 文件名带上尺寸，方便一眼确认实际分辨率 */
                filename: base + '-' + streamed.width + 'x' + streamed.height + '.png'
              });
              return;
            }
          } catch (err) {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[graph-export] 流式 PNG 失败，改用单画布路径：', err);
            }
            if (isExportCancelled()) return;
          }
        }
        /* 兜底：单画布自适应 */
        const out = await svgToBlobAdaptive(vec.svg, vec.width, vec.height, {
          maxScale: scale,
          onProgress: progress
        });
        if (isExportCancelled()) return;
        if (typeof console !== 'undefined' && console.info) {
          console.info('[graph-export] PNG', out.width + '×' + out.height, 'scale=' + out.scale, 'bytes=' + out.blob.size);
          if (out.scale < scale) {
            console.warn('[graph-export] 目标倍率 ' + scale + 'x 超出单画布上限，已降到 ' + out.scale + 'x（内容 ' +
              vec.width + '×' + vec.height + '）');
          }
        }
        setExportProgress('正在下载 ' + out.width + '×' + out.height + '（' + out.scale + 'x）…', 92);
        await exportPng({
          pages: [out.blob],
          filename: base + '-' + out.width + 'x' + out.height + '.png'
        });
        return;
      }
      if (format === 'pdf') {
        setExportProgress('正在栅格化 PDF…', 25);
        const out = await svgToJpegBlobAdaptive(vec.svg, vec.width, vec.height, {
          maxScale: scale,
          onProgress: (done, total) => setExportProgress(
            '正在栅格化 PDF（' + done + '/' + total + '）…',
            25 + Math.round(65 * done / Math.max(1, total))
          )
        });
        if (isExportCancelled()) return;
        if (typeof console !== 'undefined' && console.info) {
          console.info('[graph-export] PDF', out.width + '×' + out.height, 'scale=' + out.scale);
        }
        setExportProgress('正在下载 ' + out.width + '×' + out.height + '（' + out.scale + 'x）…', 92);
        await exportPdf({ pages: [out.blob], filename: base + '.pdf' });
        return;
      }
      throw new Error('未知导出格式：' + format);
    },
    /** 逐节点批量：一份 SVG → 各格式的 Blob（PNG / PDF 栅格化，SVG 原样） */
    async fullSvgToBatchBlobs(vec, format, scale) {
      if (format === 'png') {
        /* 与单份导出同一套：优先流式编码（可到几十倍，不受单画布上限限制） */
        if (typeof svgToPngStream === 'function') {
          try {
            const streamed = await svgToPngStream(vec.svg, vec.width, vec.height, {
              maxScale: scale,
              /* 与单份导出对齐清晰度：每张 10 亿像素（zip 是 STORE 不压缩，体积=各张之和） */
              maxPixels: 1e9,
              shouldCancel: isExportCancelled
            });
            if (isExportCancelled()) return [];
            if (streamed) return [streamed.blob];
          } catch (err) {
            if (typeof console !== 'undefined' && console.warn) {
              console.warn('[graph-export] 逐节点流式 PNG 失败，改用单画布路径：', err);
            }
          }
        }
        const { blob } = await svgToBlobAdaptive(vec.svg, vec.width, vec.height, { maxScale: scale });
        return [blob];
      }
      if (format === 'pdf') {
        const { blob } = await svgToJpegBlobAdaptive(vec.svg, vec.width, vec.height, { maxScale: scale });
        return [buildGraphPdf([blob])];
      }
      /* 逐节点 SVG：与单份导出同一套固有尺寸倍率 */
      return [new Blob([scaleSvgIntrinsic(vec.svg, svgSizeFactor(vec, scale))], { type: 'image/svg+xml' })];
    },
    /** 分页画布 → 一张实际尺寸 SVG（每页一张 <image> 按页坐标拼） */
    async buildPagesSvgBlob(full) {
      const pages = full.pages || [];
      const images = [];
      for (const page of pages) {
        const white = page;
        const png = white ? await canvasToBlob(white, 'image/png') : null;
        if (!png) throw new Error('画布快照失败');
        images.push({ href: await blobToDataUrl(png), w: white.width, h: white.height });
      }
      const W = Math.max(1, full.width || (pages[0] && pages[0].width) || 1);
      const H = Math.max(1, full.height || (pages[0] && pages[0].height) || 1);
      const PW = Math.max(1, full.pageWidth || W);
      const PH = Math.max(1, full.pageHeight || H);
      const pagesX = Math.max(1, full.pagesX || 1);
      let svg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
        'width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
      images.forEach((img, index) => {
        const px = index % pagesX;
        const py = Math.floor(index / pagesX);
        svg += '<image x="' + (px * PW) + '" y="' + (py * PH) + '" width="' + img.w + '" height="' + img.h + '" xlink:href="' + img.href + '"/>';
      });
      svg += '</svg>';
      return new Blob([svg], { type: 'image/svg+xml' });
    },
    /** 逐节点批量：分页画布 → 待入 zip 的文件（PNG 多页 → 多文件；PDF 多页一份；SVG 一份） */
    async fullPagesToBatchBlobs(full, format) {
      if (format === 'png') {
        const blobs = [];
        for (const page of full.pages || []) {
          const white = page;
          const blob = white ? await canvasToBlob(white, 'image/png') : null;
          if (!blob) throw new Error('画布快照失败');
          blobs.push(blob);
        }
        return blobs;
      }
      if (format === 'pdf') {
        const jpegs = [];
        for (const page of full.pages || []) {
          const white = page;
          const jpeg = white ? await canvasToBlob(white, 'image/jpeg') : null;
          if (!jpeg) throw new Error('画布快照失败');
          jpegs.push(jpeg);
        }
        return [await buildGraphPdf(jpegs)];
      }
      return [await this.buildPagesSvgBlob(full)];
    },
    /** 页面顶部「导出」：复用引擎已有的 JSON 导出 */
    exportGraph() {
      if (this.engine && this.engine.exportGraph) this.engine.exportGraph();
    },
    /** 页面顶部「导入」：复用引擎已有的 JSON 导入（导入后重建图谱） */
    importGraph() {
      if (this.engine && this.engine.importGraph) this.engine.importGraph();
    },
    /** 页面顶部「全屏」：复用图谱舞台同一个全屏入口 */
    toggleFullscreen() {
      if (this.engine && this.engine.toggleFullscreen) this.engine.toggleFullscreen();
    }
  }
};
</script>
