# 组织架构图谱（@graph/org-graph）· 导出 / 导入方法说明

> 本文件记录已确认可行的导出方案，改导出相关代码时请保持以下口径。
> `graph-vue2` 与 `graph-vue3` 两个仓库的 `core/export`、`core/import` 与 `TaskGraph.vue` 导出/导入逻辑保持一致（仅 Vue 2 / Vue 3 的 `v-model`、`:deep` 等封装语法不同）。

## 1. 数据导出（Excel / Word / XMind / JSON）

- 调用链：`GraphExportSimpleDialog`（照搬径向关系图谱）→ `onExportConfirm` → `runExport` / `runBatchExport`
- 导出数据来源：`buildExportGraph()` 从 `treeSet` **完整图谱树递归遍历**（不是 `layout.items`），因此**画布上默认折叠未展开的下级（任务要点 / 标志性成果 / 绩效目标 / 建设资金 / 佐证材料）在导出时全部包含**
- 节点字段：`id / column / label / fullName / badge / abilityType / generality / requirement / code / typeLabel / status / progress / owner / sub`；列按节点类型 `project / school / group / task1 / task2 / point / outcome / indicator / fund / file`
- 勾选内容：`selectionToGraph(graph, selection)` 裁出勾选节点；字段勾选通过 `fields` 传 `buildGraphRows`
- 格式实现复用径向 `core/export`：`exportExcel` / `exportWord` / `exportXmind` / `exportJson`
- **`jszip` / `pako` 必须静态 import**（`core/export/lib/graph-excel|graph-word|graph-xmind|graph-png|png-stream.js` 及 `TaskGraph.vue` 的 `zipBlobFiles`），禁止 `await import('jszip')`——否则 dev 下会出现 `Failed to fetch dynamically imported module: .../jszip.js?...`（Vite 预构建未扫描到）；playground `vite.config.js` 同时配置 `optimizeDeps.include: ['jszip', 'pako']`

## 2. 图片导出（SVG / PNG / PDF）

核心原则：**整图全展开 + 保持原始尺寸（绝不因展开节点多而压小尺寸）**。

### 2.1 场景构建 `buildExportScene(selection)`

- 整图全展开布局由 `layoutTrees(trees, isLR, expandedFn)` 生成（从原 `computeLayout` 拆出的纯函数；导出时 `expandedFn = () => true`，UI 仍用 `isExpanded` + 动画）
- 是否分栏：仅单个根节点、`root.children.length >= 4` 且平铺布局宽高比异常（`Math.max(aspect, 1/aspect) > 6`）时启用分栏网格 `buildPanelScene`
  - 全省图谱：根 = 全省 → 20 个院校面板
  - 单校图谱：根 = 建设项目 → 10 个一级任务面板
  - 网格列数 1..6 按宽高比接近 1.6 自动选择；顶部保留根节点卡片并画连线到各面板根节点
  - 每个面板内部是独立 `layoutTrees([child])`，保留完整展开的连线 / 卡片 / 数字标签
- 其他情况（勾选子集 / 小图谱 / 批量链路）走 `makeFlatScene(buildExportItems(selection))`

### 2.2 尺寸规则（不压小尺寸）

- **SVG**：`k = max(1, 目标尺寸档位宽 / scene.width)`——**下限 1:1 原始尺寸**，不再强制压到 2000 宽；node 卡片保持画布原始可读大小
- **PNG**：使用弹窗所选倍率（0.6x～4x；`最高` 按 1x）；**PDF**：按 1x
- `fitExportScale` 只做像素总量保护（`EXPORT_MAX_PIXELS = 1.2e9`），不按固定边长缩小

### 2.3 分片渲染（突破单张 Canvas 上限）

- 单张上限：`EXPORT_SINGLE_MAX_SIDE = 16000`，`EXPORT_SINGLE_MAX_PIXELS = 100e6`
- 超出时按 `EXPORT_TILE_SIDE = 6000` 网格切片：`renderExportTiles(scene, k, tileSize, onTile)` 逐片渲染、逐片回调（及时 `canvasToBlob` 释放），**不保留全部画布**，避免内存爆掉
- 场景 `paint(ctx, rect, p)` 按切片世界坐标做命中裁剪 `hitsRect`，只画与当前切片相交的卡片 / 面板（连线全画）
- 各格式落地：
  - **SVG**：每个切片转 dataURL 后拼进同一个 `<svg width=总宽 height=总高 viewBox="0 0 总宽 总高">`，每片一个 `<image x y width height xlink:href>`；单片 PNG，多片且总像素 > 1.5 亿时用 JPEG 以控制体积；`downloadBlob`
  - **PNG**：单张直接 `exportPng({ canvas })`；多片各转 PNG Blob，走 `exportPng({ pages, filename })` 打包 zip（`downloadPngPages`）
  - **PDF**：多片转 JPEG Blob，走 `exportPdf({ pages, filename })` 多页 PDF
- 进度浮层：`beginExportProgress` / `setExportProgress`（渲染与编码阶段）/ `endExportProgress`

### 2.4 逐节点批量导出

- 目标层勾选节点 → `extractChainGraph(subset, id)` 取「祖先 + 自己 + 后代」子图
- 数据格式：`buildGraphExcel / buildGraphWord / buildGraphXmind` + JSON；图片格式：按链路节点过滤 `buildExportItems` 后用平铺 `renderExportCanvas` 渲染出 PNG / SVG（内嵌 PNG）/ PDF
- 全部文件经 `zipBlobFiles`（静态 JSZip）打 zip

## 3. 导入（模板 + Excel）

- 纯 JS 核心在 `core/import/`（与框架无关）：
  - `xlsxRead.js`：`readXlsxRows(arrayBuffer)` 用 JSZip + DOMParser 解析第一个工作表（兼容 inlineStr / sharedStrings / 数字单元格）
  - `parseTasks.js`：`parseTaskRows(rows, baseGraph)` 把行解析为图谱数据
  - `template.js`：`buildImportTemplateBlob()` / `downloadImportTemplate()` 生成 `任务图谱导入模板.xlsx`
- 模板列：
  - 一级任务：`一级任务编码 / 一级任务名称 / 一级任务负责人 / 一级任务权重 / 一级任务进度 / 一级任务状态 / 一级任务说明`
  - 二级任务点：`二级任务点编码 / 二级任务点名称 / 二级任务点负责人 / 二级任务点权重 / 二级任务点进度 / 二级任务点状态 / 二级任务点说明`
- 规则：相同一级编码多行合并；未填二级列只生成一级任务；空状态按进度推导；表头不匹配 / 重复二级 / 空行跳过等校验错误显示在弹窗
- `TaskGraph.vue`：`importedGraph` 本地覆盖 `props.graph`（`graphData = importedGraph || props.graph`），`props.graph` 变化（切院校）自动清除；导入成功触发 `@import` 事件；功能开关 `features.import` 控制右上角导入按钮

## 4. 相关文件（两仓一致）

```
packages/org-graph/
  core/export/                    径向导出的完整拷贝（lib 内 jszip/pako 已改静态 import）
  core/import/                    xlsxRead.js / parseTasks.js / template.js / index.js
  core/config/features.js         功能开关（legend / flowDots / cardImages / export / import / exportFormats / directionSwitch）
  view/TaskGraph.vue              layoutTrees、buildExportGraph、buildExportScene、renderExportTiles、runExport、runBatchExport、导入弹窗
  view/export/GraphExportSimpleDialog.vue
apps/playground/vite.config.js    optimizeDeps.include: ['jszip', 'pako']
```
