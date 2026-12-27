# graph-vue2

radialGraph（Canvas 关系图谱）独立仓库 · **Vue 2**。本仓库本身是 **pnpm workspace（单仓库多项目）**：

**一个文件夹 = 一种图谱**：

```
packages/
  radial-graph/    @graph/radial-graph      一种图谱一个包，可单独构建 / 发布
    core/          框架无关：引擎 / 主题 / 导出 / 文案 / 资源 / demo（纯 JS，零 .vue）
    view/          视图封装（index.vue + components + export/*.vue）
  map-3d/          @graph/map-3d             Canvas 2D 软件 3D 行政区划地图（立体顶面 / 光柱 / 标记 / 飞线 / 材质贴图 / 多级下钻）
    core/          框架无关引擎（createRegionMap3D + 主题色阶）
    view/          Vue 3 封装 <region-map-3d>
  org-graph/       @graph/org-graph          组织架构（任务）图谱：照搬双高平台管理端 /#/admin/graph
    core/          常量 / 格式化工具 / 演示数据（甘肃省 20 所双高院校，结构对齐 /admin/graph 接口）
    view/          Vue 3 封装 <org-graph>（TaskGraph 树形 Canvas 图谱 + 图例 / 流光点 / 卡片插图 / 功能开关弹窗 / 详情抽屉 / 导出）
  （以后新增图谱就新建一个文件夹，如 packages/three-graph/{core,view}）
  shared/          @graph/shared            跨图谱通用小工具：资源路径 / 全屏 / toast / 主线程让出
apps/
  playground/      Vite 5 + Vue 2.7.16 + vue-router 3：demo + 10万/100万压测
```

包内分层：`view → core → @graph/shared`；图谱之间的 `core` 互不依赖，
重量级依赖（如 three）只进对应图谱的 `core`。

## 环境

- Node **20.x**
- pnpm 10

## 命令（在仓库根执行）

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm build:lib    # 只打图谱包 → packages/radial-graph/dist
pnpm build:demo   # 只构建 demo → apps/playground/dist
pnpm build        # 先打图谱包、再构建 demo（pnpm -r，按依赖顺序）
pnpm --filter @graph/map-3d build   # 只打 3D 地图包 → packages/map-3d/dist
pnpm --filter @graph/org-graph build   # 只打组织架构图谱包 → packages/org-graph/dist
pnpm preview
```

页面：

- `/#/`：引导页（一个图谱一张卡片，点卡片上的按钮进入对应演示）
- `/#/fixed`：通用 5 列示例 · **固定高度**（列内容放不下时列内滚动 / 循环）
- `/#/fixed-core`：**圆心区域**展示（固定高度 + 圆心 / 轨道 / 圆弧度）
- `/#/list`：同一份数据 · **全量展开**（节点不滚动，拖动 / 滚轮查看全部）
- 右上角「功能 / API」按钮：打开面板查看 **功能清单 / Props 参数表 / 事件表**（Props 表直接读组件真实定义）
- `/#/stress/fixed`、`/#/stress/list`：压测（同样分固定高度 / 全量展开；参数走查询串 `?n=100000&cols=10&connect=0|1&fanout=1|5&view=actual|fit`，鸟瞰图 / 图例 / 搜索 / 设置 / 全屏 / 列头数量等界面功能已开启）
- `/#/map-3d`：3D 行政区划地图 · 广东（广东省 21 地市，6 组图例，可下钻到区县）；`/#/map-3d/china`：3D 行政区划地图 · 中国（全国 34 省级行政区，6 大区域图例，支持省 / 市两级下钻）；均支持真实材质贴图 / 光柱 / 标记 / 轨迹飞线 / 图层样式控制，见 **[docs/MAP3D.md](docs/MAP3D.md)**
- `/#/org-graph`：组织架构（任务）图谱 · 全省 20 所双高院校汇总，可切换单校；`/#/org-graph/school`：单校图谱。照搬双高平台管理端 `/#/admin/graph`：多视图分组（类型 / 负责人 / 部门 / 年度 / 状态）、筛选搜索、层级显示、上下 / 左右布局、展开收起动画、鸟瞰图、节点详情抽屉、导入任务图谱（模板下载 + Excel 导入）、左下角图例（点击切换显隐）、连线流光点、异形卡片插图、功能开关配置（弹窗整合：legend / flowDots / cardImages / export / import / 方向 switch）、导出图谱（照搬径向关系图谱：勾选内容 / 当前视图 / 逐节点，默认折叠的下级导出自动展开，SVG / PNG / Excel / XMind / PDF / Word / JSON）；组件用法见演示页「功能 / API」
- 组织架构图谱导出 / 导入方法见 **[docs/ORG_GRAPH_EXPORT.md](docs/ORG_GRAPH_EXPORT.md)**（整图全展开 + 保持原始尺寸 + 分片渲染 + 模板导入）
- 组织架构图谱性能（100 万节点压测入口、层级二分索引 / LOD / 拖动缓存）见 **[docs/ORG_GRAPH_PERFORMANCE.md](docs/ORG_GRAPH_PERFORMANCE.md)**

## 新增另一种图谱

1. 在 `packages/` 下新建一个文件夹 `<图谱>-graph/`，内含 `core/`（无框架引擎）与 `view/`（视图封装），
   一个 `package.json`，通过 `workspace:*` 依赖 `@graph/shared`；图谱专属依赖只放进该包；
2. 在 `apps/playground/package.json` 加 `"@graph/<图谱>-graph": "workspace:*"`；
3. 在 `apps/playground/vite.config.js` 加两条别名（包根 → `view/`，`/core` → `core/`）。

## 目录与别名

`apps/playground/vite.config.js`：
`@graph/radial-graph/core` → `packages/radial-graph/core`，
`@graph/radial-graph` → `packages/radial-graph/view`，
`@graph/shared` → `packages/shared/src`。workspace 包直接消费源码，改代码不用先 build。

## 加载进度条

内置加载层同时覆盖「对接后端接口获取数据」（0–40%）与「渲染图谱」（40–100%）；默认 auto（渐进式构建或节点数超过阈值才显示），设置弹窗「加载」页签可切换 always / off、进度条 / 环形、阈值与文案。props `loading / loadingText / loadingTitle / loadingProgress` 与事件 `loading-start / loading-progress / loading-end` 详见 **[docs/LOADING.md](docs/LOADING.md)**。

设置弹窗已改为分类页签：布局 / 节点列头 / 连线 / 轨道动车 / 圆心页头 / 界面 / 主题 / 导出 / 加载。其中「界面 / 主题 / 导出 / 圆心 / 加载」页签可直接运行期预览 props；props=false 视为硬上限，面板内锁定并显示原因。

## 导出方案参考

7 种格式（SVG / PNG / Excel / Word / PDF / XMind / JSON）、3 种导出方式（按选择 / 按如图 / 逐节点）与实现管线见 **[docs/EXPORT.md](docs/EXPORT.md)**；演示页「功能 / API → 导出」页签也可查看。

## 性能优化参考

全部性能优化手段整理在 **[docs/PERFORMANCE.md](docs/PERFORMANCE.md)**（八层模型 + 迁移 Checklist + 文件总览 + 实测数据），可作为其他图谱（含 Three.js）的性能优化参考。
压测验证：`/#/stress/fixed`、`/#/stress/list`（10 万 / 100 万）。也可在演示页「功能 / API → 性能」页签查看。

## 单独打包

`pnpm build:lib` 为图谱包做 **library build**（Vite lib mode，入口见 `packages/radial-graph/vite.lib.config.js`），产物在 `packages/radial-graph/dist`：

```
dist/
  index.js     Vue 组件入口（已包含核心引擎）
  core.js      纯 JS 引擎入口（不含 Vue，可框架无关使用）
  style.css    组件样式（单文件）
  chunks/      两个入口共享的引擎 chunk（入口自动按相对路径引用，无需手动处理）
```

宿主工程用法：

```js
import RadialGraph from '@graph/radial-graph';
import '@graph/radial-graph/style.css';

// 只要引擎（非 Vue 页面 / 工具脚本）
import { startEngine, makeSampleCols } from '@graph/radial-graph/core';
```

打包约定：

- `vue` 是 `peerDependency`（用宿主的版本，不打进产物）；
- `jszip` / `pako` 是普通依赖，导出功能里 `import()` 懒加载，只有用导出时才请求；
- `@graph/shared` 体量小，已内联进产物，不要求宿主另外安装；
- `pnpm pack` 可生成发布用 tarball（`files: ["dist"]` 只带产物）；正式发布前把 `private` 改成 `false`。

## 事件（全部对外抛出，可接管默认窗口）

组件内所有业务动作都会 `$emit`，页面监听后自行弹窗 / 调接口；**带默认窗口的动作，一旦页面监听了对应事件，就优先走页面、不再打开内置窗口**：

| 事件 | 触发 | 备注 |
|---|---|---|
| `node-add` | 节点「新增」段 | 监听后直接抛 `position: 'below'`，不再弹内置「新增位置」；未监听且 `addAskPosition` 时走内置位置选择 |
| `node-edit` / `node-delete` | 节点「编辑 / 删除」段 | 组件只抛事件，确认框 / 表单由页面负责 |
| `node-info` | 节点「详情」段 | `native-drawer=false` 时抛给页面；`true` 用内置卡片 |
| `node-activate` | 「查看总览」/ ↗️ | 页面跳转 |
| `node-click` / `node-hover` / `node-clear` | 卡片点击 / 悬停 / 清空 | |
| `node-reorder` | 卡内拖动换序落位 | 组件已先改画面，页面持久化 |
| `selection-change` | 多选 / 单选 / 列头全选 | `{ ci, keys }` |
| `column-action` | 列头 / 空列「新增 · 导入 · 导出」 | `{ action, ci, column }`，页面打开自定义窗口 |
| `column-visibility` | 列显示 / 隐藏 | |
| `wire-create` / `wire-delete` | 连线创建 / 删除 | 均含 `from` / `to`（node.id）、`direction`（ltr/rtl/both）|
| `import-request` | 右下角「导入」 | 监听后不再弹默认文件选择器，页面开自定义导入窗口 |
| `export-request` | 右下角「导出」 | 监听后不再打开内置导出弹窗 |
| `graph-import` | 默认导入解析完成 | `{ columns?, nodes, links }` |
| `export-success` / `export-error` / `export-cancelled` | 内置导出结果 | |
| `loading-start` / `loading-progress` / `loading-end` | 加载层显示 / 进度 / 收起 | `loading-progress` 按整数百分比去重，含 phase / detail |
| `view-change` / `graph-ready` | 视图变化 / 引擎就绪 | |

## graphData 契约

```js
{
  columns?: [Column, Column, ...], // 可选：列样式 / 顺序（圆心外的每一环）；省略时按 node.column 首现顺序派生
  nodes: [Node, Node, ...],        // 节点；每个 node.column 决定它落在哪一环
  links: [Link, Link, ...],        // 全局边表，按 node.id 连接（可任意拓扑）
  counts?: Object                  // 可选，页面自用统计，引擎不依赖
}
```

**Column（列 / 环样式）** —— 仅样式与顺序，不含节点

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | string | 建议 | 列标识（node.column 按它匹配；导入导出、`wire-delete-exclude` 按它匹配） |
| `name` | string | 是 | 列头名称 |
| `type` | `'point' \| 'task' \| 'path'` | 是 | 节点卡片样式类型 |
| `speed` | number | 否 | 该列滚动速度倍率（默认 1） |
| `cardWidth` | number | 否 | 该列卡片宽度（逻辑 px；设置弹窗里的按列宽度优先） |

**Node（节点）** —— 除 `id` / `column` / `name` 外都可选

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | string | 是 | 节点唯一标识；`links` 用它连接（重排稳定，建议持久化 id） |
| `column` | string \| number | 是 | 落在哪一环：优先匹配 `columns[].id`，列省略时按首次出现顺序派生 |
| `name` / `fullName` / `sub` / `badge` / `cardTag` / `meta` / `footnote` / `count` | - | 否 | 卡片文案（语义同旧版 Item） |
| `skin` | string \| Object | 否 | 单节点皮肤覆盖（形状名或完整皮肤对象） |
| `raw` | Object | 否 | 原始业务对象，原样透传 |

**Link（边）**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `from` | string | 是 | 源节点 `id`；也可用保留端点 `'core:0'` 表示圆心 |
| `to` | string | 是 | 目标节点 `id`（或 `'core:0'`） |
| `dir` | `'ltr' \| 'rtl' \| 'both'` | 否 | 缺省/`both` = 无向；`ltr`/`rtl` = 单向（仅影响视觉端口方向） |
| `kind` | string | 否 | `'core'`（圆心关联，视觉用核心蓝）或 `'normal'`（默认） |

**任意图能力**

连线按 `node.id` 全局存储，不再受限「只连相邻列 / 只按下标」。支持：

| 能力 | 说明 |
| --- | --- |
| 跨层跳边 | 一个节点可连到任意其它列（或同列的）节点 |
| 列内边 | 同一列的节点之间可连（沿卡片上下缘走线） |
| 环 / 无向 | 允许成环；`dir: 'both'` 无向边，高亮双向可达 |
| 圆心关联 | `links` 里用 `from`/`to` = `'core:0'` 表示圆心到节点 |
| 隐藏列穿透 | 图例隐藏某列后，穿过它的边自动收缩到可见端点（隐藏列 `x → 隐藏 → y` 显示为 `x → y`，带防爆上限） |
| 去重 | 重复（含无向反向）边自动去重 |

**运行时增删**

- 端口拖拽新建：可从任意可见节点连到任意可见节点；成功后进入内存 `extraRels`（按 id）并抛
  `wire-create({ from, to, fromKey, toKey, fromCi, toCi, direction, kind })`；
- 连线中点红 ✕ 删除：记录到内存 `removedRels`（按 id 对，本会话不再画），抛
  `wire-delete({ from, to, aKey, bKey, fromCi, toCi, kind, direction })`；
- 这两个修改只在当前会话生效；页面在事件里调后端保存，成功后重新下发 `graph-data`。

```js
// 最小示例：两列，首列两个节点连圆心，各连到下一列
{
  columns: [
    { id: 'a', name: '分组', type: 'point' },
    { id: 'b', name: '事项', type: 'task' }
  ],
  nodes: [
    { id: 'a1', column: 'a', name: '分组 A' },
    { id: 'a2', column: 'a', name: '分组 B' },
    { id: 'b1', column: 'b', name: '事项 1' },
    { id: 'b2', column: 'b', name: '事项 2' }
  ],
  links: [
    { from: 'core:0', to: 'a1', kind: 'core' },
    { from: 'core:0', to: 'a2', kind: 'core' },
    { from: 'a1', to: 'b1', dir: 'ltr' },
    { from: 'a2', to: 'b2', dir: 'ltr' }
  ]
}
```

示例：`packages/radial-graph/core/demo/makeSampleCols.js`（相邻列 + 圆心）；压测生成器：`packages/radial-graph/core/demo/makeStressCols.js`。

## 说明

- 写操作开关：`edit-enabled` prop（默认 true）；宿主有 `$store.state.user.token` 时仍按登录态判断。
- 导出提示用 `packages/shared/src/utils/toast.js`，不依赖 tdesign。
- 引擎与 Vue 封装靠 DOM id（#board / #search / #btn* …）协作，改模板时不要改这些 id。

- demo 页默认**展示全部图谱功能**：搜索/图例/鸟瞰/缩放控件/导出/导入/设置/全屏、
  列头 新增/导入/导出/筛选/数量、节点操作栏 新增/详情/编辑/删除/查看总览、节点拖拽/勾选/单选、
  连线创建/删除、页头与页尾总览条（`apps/playground/src/pages/GraphDemo.vue` 里全部显式打开）。

## 不含业务内容

- 无背景图、校徽、顶部飘带：`.radial-graph` 背景为纯色渐变，宿主可用 CSS 覆盖；
  圆心徽标默认不画（`coreLogo` 传图才显示）。
- `apps/playground/public/bigscreen` 只保留卡片底图 `node-bg.png` 与 `node-thumbs/`。
- 文案集中在 `packages/radial-graph/core/config/displayTexts.js`，已清为通用词。
