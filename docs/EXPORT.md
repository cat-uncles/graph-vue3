# 图谱导出方案（参考手册）

> 本文说明 radial 图谱的导出格式、导出方式、参数、实现管线与自定义方式，
> 并整理成**可迁移到其他图谱（其他 2D Canvas、Three.js / WebGL）的通用方案**。
>
> 代码位置：`packages/radial-graph/core/export/`（纯 JS 实现）、`packages/radial-graph/view/export/`（弹窗）、`packages/radial-graph/view/index.vue`（流程编排）。

---

## 零、通用导出架构（其他图谱照做）

任何图谱导出都可以拆成同样的六步，不依赖具体渲染技术：

```
① 数据快照      取一份稳定的导出数据（不拿正在被动画改写的对象）
② 选择 / 裁剪   勾选子集 / 当前可见 / 按层级拆分；裁剪后重接连线
③ 格式适配      数据类 / 文档类 / 图片类 三条独立管线
④ 资源化        打包（zip）、压缩（deflate）、分页、档位（清晰度/尺寸）
⑤ 下载          触发浏览器下载（Blob / a[download]）
⑥ 进度与取消    长任务分块 + 进度回调 + 可中止
```

| 格式类别 | 常见格式 | 通用做法 |
| --- | --- | --- |
| 数据类 | JSON / Excel / CSV | 统一「行模型」：列定义 + 字段映射 + 行生成；JSON 直接序列化 |
| 文档类 | Word / PDF / XMind | 生成最小合法容器（OOXML / PDF / zip 内的 XML），jszip 打包 |
| 图片类 | PNG / JPG | 栅格化当前画布（或离屏渲染），分页、按档位缩放、压缩 |
| 矢量类 | SVG | 有布局模型就重画真矢量；没有则把位图嵌进 `<svg><image>` |

**迁移到其他图谱时**：①②⑤⑥ 完全通用；③④ 取决于格式，其中图片/矢量类要换成对应渲染器的快照方式（见第六节）。

---

## 一、支持的格式

| 格式 | 扩展名 | 性质 | 说明 |
| --- | --- | --- | --- |
| **SVG** | `.svg` | 矢量 | 有布局时重画真矢量；无布局时把画布快照嵌为 `<image>`（仍是 SVG 文件） |
| **PNG** | `.png` | 位图 | 按清晰度倍率栅格化；大图分页；支持流式压缩 |
| **Excel** | `.xlsx` | 数据表 | 列 / 节点 / 连线一行一条，属性列可勾选 |
| **Word** | `.docx` | 文档 | 图谱说明 + 表格（jszip 拼最小 docx，首次导出懒加载） |
| **PDF** | `.pdf` | 文档 | 画布出 JPEG 分页（整张一页）再拼最小 PDF |
| **XMind** | `.xmind` | 脑图 | 层级结构；属性列可作主题备注 |
| **JSON** | `.json` | 数据 | 列 / 节点 / 关系原样导出，可再导入 |

> 图片格式（SVG / PNG）才有「清晰度 / 尺寸」档位；数据格式（xlsx / docx / xmind / json）不受档位影响。

---

## 二、导出方式（三种）

| 方式 | 含义 | 取数口径 |
| --- | --- | --- |
| **按选择**（picked） | 弹窗里勾选列 / 节点 / 属性列后导出 | 用勾选结果构建子图；相关连线自动重接到可见节点 |
| **按如图**（live） | 导出当前画布所见（含筛选 / 隐藏列后的真实状态） | 数据格式取引擎当前可见列与筛选后节点；图片取当前画布 |
| **逐节点**（batch） | 以某一列为单位，每个节点导出独立文件（打包下载） | 常用于「一家企业一份 Word / Excel」 |

三种方式由 props 控制是否开放：`export-supports-picked` / `export-supports-live` / `export-supports-batch`（默认都开）。

---

## 三、参数（props）

| prop | 默认 | 说明 |
| --- | --- | --- |
| `show-export` | true | 右下角「导出」按钮 |
| `export-pos` | bottomright | 按钮位置（bottomright / topright） |
| `export-variant` | simple | 弹窗版本：simple 简约 / classic 复刻 |
| `export-name` | 内置名 | 文件名前缀 |
| `export-title` | — | 弹窗标题 |
| `export-formats` | 全格式 | 格式白名单：`['svg','png','xlsx','xmind','pdf','word','json']` |
| `export-png-scales` | 内置档位 | PNG 清晰度档位（数字或 `{value,label,hint}`） |
| `export-svg-sizes` | 内置档位 | SVG 输出宽度档位（px） |
| `export-default-png-scale` / `export-default-svg-size` | 0.6 / 2000 | 默认档位（需在档位内） |
| `export-show-scale` | true | 是否显示档位选择 |
| `export-supports-picked` / `-live` / `-batch` | true | 三种导出方式开关 |
| `export-column-only` | false | 简约弹窗只在列上勾选（勾一列 = 整列节点） |
| `export-show-svg` … `export-show-json` | true | 弹窗里逐个格式显隐 |
| `export-show-search` / `-columns` / `-fields` / `-checkboxes` | true | 弹窗里搜索框 / 列选择 / 属性列 / 勾选框显隐 |
| `export-fields` | — | 属性列定义：`{ key, label, field, options?, format? }[]`（Excel/Word 额外列、XMind 备注） |
| `export-filtering` | — | 列内筛选注入点：`{ panel, fields?, nodeOf, passes }` |
| `export-hint` | — | 弹窗补充提示 |

---

## 四、实现管线

```
导出按钮 / 页面调用 ref.openExport()
   ↓（监听 export-request 时改为抛事件，由页面自定义导出）
构建导出数据 buildExportOptions(graphData)
   ↓  数据来源：按选择（勾选子集） / 按如图（引擎实时可见） / 逐节点（按列拆分）
按格式分发：
   svg  → exportSvg      → buildExportSvg（真矢量）或画布快照
   png  → exportPng      → 栅格化 + 分页 + png-stream（CompressionStream → pako）
   xlsx → exportExcel    → buildGraphExcel（jszip 懒加载）
   docx → exportWord     → buildGraphWord（jszip 懒加载）
   pdf  → exportPdf      → 画布 JPEG 分页 + 拼最小 PDF
   xmind→ exportXmind    → buildGraphXmind（jszip 懒加载）
   json → exportJson     → 列 / 节点 / 关系原样
   ↓
下载（downloadBlob / downloadText / downloadPngPages）→ 事件 export-success / -error / -cancelled
```

### 关键模块

| 模块 | 职责 |
| --- | --- |
| `export/index.js` | 统一出口：一站式 `exportXxx` + 细粒度方法 |
| `export/adapters.js` | `graphToSources / selectionToGraph / canvasToBlob / canvasPages`（输入 `{columns?,nodes,links}`） |
| `export/buildExportSelection.js` | 勾选结果 → 子集（列 / 节点） |
| `export/buildGraphRows.js` / `buildParentMap.js` | 表格行与父子层级 |
| `export/reconnectToVisible.js` | 裁剪后把连线重接到仍然可见的节点 |
| `export/exportScales.js` | PNG 倍率 / SVG 尺寸档位（`0` = 最高） |
| `export/lib/graph-*.js` | 各格式构建器（jszip 版 Excel/Word/XMind、最小 PDF、PNG 分页） |
| `export/lib/png-stream.js` | PNG 压缩：`CompressionStream('deflate')`，不可用退回 pako |
| `export/lib/progress.js` + `begin/endExportProgress` | 导出进度与取消 |
| `view/index.vue` | `openExport / onExportConfirm / runExport / runBatchExport` 流程编排 |
| `view/export/*.vue` | 导出弹窗（simple / classic / split / filter panel） |

---

## 五、性能与健壮性

- **懒加载**：`jszip` / `pako` 只在真正导出对应格式时 `import()`，首屏不背包体。
- **进度与取消**：长导出走 `beginExportProgress / setExportProgress / requestExportCancel / isExportCancelled`，宿主可展示进度条并允许中止。
- **分页**：超大图谱 PNG 按页输出（`downloadPngPages`），PDF 整张画布一页 JPEG。
- **档位上限**：`EXPORT_SCALE_MAX = 0` 表示「最高」，实际按输出像素上限自动夹取，防 OOM。
- **矢量优先**：有布局数据时 SVG 走真矢量（文本可选、体积小）；无布局时才退化为位图嵌入。

---

## 六、自定义导出（页面接管）

监听 `export-request` 后不再打开内置弹窗：

```vue
<radial-graph :show-export="true" @export-request="openMyExport" />
```

页面自行选择格式 / 档位后，可直接调用核心一站式方法（不依赖弹窗）：

```js
import { exportExcel, exportPng, exportJson } from '@graph/radial-graph/core';

exportExcel({ graphData, filename: '图谱.xlsx', sheetName: '图谱' });
exportPng({ graphData, canvas, filename: '图谱.png', scale: 2 });
exportJson({ graphData, filename: '图谱.json' });
```

导入同理：监听 `import-request` 打开自己的导入窗口；解析出 `cols` 后更新 `graph-data`（内置导入完成后会抛 `graph-import`）。

---

## 七、迁移到其他图谱

### 2D Canvas（与本仓库同类）
- 图片类：直接 `canvas.toBlob()`；需要更高倍率时按 `scale` 放大离屏画布重绘再导出。
- 矢量类：若渲染层能输出绘制指令/布局模型，走「重画真矢量」；否则嵌位图。
- 分页：超大内容按视口切片导出多张。

### Three.js / WebGL
- **截图导出**：创建 `WebGLRenderer({ preserveDrawingBuffer: true })`（或导出前同步一帧再读），
  用 `renderer.domElement.toDataURL('image/png')` 或 `toBlob`。
  注意：默认 `preserveDrawingBuffer=false` 时，必须在**同一帧内**（渲染后立即）读取，否则画布被清空变黑。
- **高清晰度**：临时 `renderer.setPixelRatio(2/3)` + `setSize(w*scale, h*scale, false)` 重渲染一次再截图，导出后还原。
- **矢量 SVG**：Three.js 无原生矢量导出；可行路径是离屏用同一份布局数据画 SVG（如 2D canvas 兜底），或导出为 GLTF/JSON 交给外部工具转换。
- **数据类**：节点/边模型直接序列化为 JSON；Excel/CSV 沿用「行模型」。
- **文档类**：Word/PDF/XMind 与渲染技术无关，可直接复用本仓库做法（jszip + 最小容器）。
- **分页/大图**：WebGL 也有单纹理尺寸上限，超大图分块渲染、逐块截图再拼接。

### 共性建议
- 档位（清晰度/尺寸）做成配置 + 上限夹取，防止 OOM；
- 导出是长任务：分块渲染、可取消、进度回调；
- 打包类格式（xlsx/docx/xmind）依赖 jszip，按需懒加载；
- 裁剪后的子图要重连边（本仓库 `reconnectToVisible`），避免悬空端点。

### 新增一种格式（扩展步骤）
1. 在 `core/export/` 新增 `exportFoo.js`（一个方法一个文件）；
2. 复用行模型（`buildGraphRows`）或图片快照（`canvasPages` / `canvasToBlob`）；
3. 在弹窗格式白名单（`export-formats`）加入 `foo`；
4. 若需档位：在 `exportScales.js` 增加 `scaleOptionsFor('foo')`；
5. 在 `export/index.js` 导出新方法，并接入 `runExport` 分发。

---

## 八、注意事项

- 图片导出取的是**画布当前状态**（按如图）或渲染出的快照；隐藏列 / 筛选在「按如图」下直接生效。
- 「按选择」导出会裁剪子图，连线通过 `reconnectToVisible` 重接，避免出现悬空端点。
- 图片 / 矢量导出沿用引擎当前的 `wireDirection`：`both` 模式下 relNext（左→右）与 relPrev（右→左）同时出图；数据类格式（Excel / Word / JSON 等）导出包含 `relNext` + `relPrev` 两套关系。
- Word / XMind / Excel 依赖 jszip，首次导出会有一次懒加载延迟（之后命中缓存）。
- 大图 PNG 建议用较低倍率 + 分页，避免单张过大。
- 导出文件名不要含系统非法字符；`export-name` 只是前缀，实际扩展名按格式自动追加。
