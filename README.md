# graph-vue2

radialGraph（Canvas 关系图谱）独立仓库 · **Vue 2**。本仓库本身是 **pnpm workspace（单仓库多项目）**：

**一个文件夹 = 一种图谱**：

```
packages/
  radial-graph/    @graph/radial-graph      一种图谱一个包，可单独构建 / 发布
    core/          框架无关：引擎 / 主题 / 导出 / 文案 / 资源 / demo（纯 JS，零 .vue）
    view/          视图封装（index.vue + components + export/*.vue）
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
pnpm preview
```

页面：

- `/#/`：引导页（一个图谱一张卡片，点卡片上的按钮进入对应演示）
- `/#/fixed`：通用 5 列示例 · **固定高度**（列内容放不下时列内滚动 / 循环）
- `/#/fixed-core`：**圆心区域**展示（固定高度 + 圆心 / 轨道 / 圆弧度）
- `/#/list`：同一份数据 · **全量展开**（节点不滚动，拖动 / 滚轮查看全部）
- 右上角「功能 / API」按钮：打开面板查看 **功能清单 / Props 参数表 / 事件表**（Props 表直接读组件真实定义）
- `/#/stress/fixed`、`/#/stress/list`：压测（同样分固定高度 / 全量展开；参数走查询串 `?n=100000&cols=10&connect=0|1&fanout=1|5&view=actual|fit`，鸟瞰图 / 图例 / 搜索 / 设置 / 全屏 / 列头数量等界面功能已开启）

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
| `wire-create` / `wire-delete` | 连线创建 / 删除 | `wire-create` 含 `direction`（ltr 写 relNext / rtl 写 relPrev）；`wire-delete` 也带 direction |
| `import-request` | 右下角「导入」 | 监听后不再弹默认文件选择器，页面开自定义导入窗口 |
| `export-request` | 右下角「导出」 | 监听后不再打开内置导出弹窗 |
| `graph-import` | 默认导入解析完成 | `{ cols }` |
| `export-success` / `export-error` / `export-cancelled` | 内置导出结果 | |
| `loading-start` / `loading-progress` / `loading-end` | 加载层显示 / 进度 / 收起 | `loading-progress` 按整数百分比去重，含 phase / detail |
| `view-change` / `graph-ready` | 视图变化 / 引擎就绪 | |

## graphData 契约

```js
{
  cols: [Column, Column, ...],   // 数组顺序 = 列从左到右的顺序
  counts?: Object                // 可选，页面自用统计（总览数量等），引擎不依赖
}
```

**Column（列）**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | string | 建议 | 列标识（导入导出、`wire-delete-exclude`、`column-add` 按它匹配） |
| `name` | string | 是 | 列头名称 |
| `type` | `'point' \| 'task' \| 'path'` | 是 | 节点卡片样式类型 |
| `speed` | number | 否 | 该列滚动速度倍率（默认 1，与全局 `contentSpeed` 相乘） |
| `items` | Item[] | 是 | 该列节点数组（数组顺序 = 列内顺序） |
| `cardWidth` | number | 否 | 该列卡片宽度（逻辑 px；设置弹窗里的按列宽度优先） |
| `relNext` | number[][] | 否 | `relNext[i]` = 本列第 i 个节点连到**下一列**的节点下标数组；缺省/空 = 无连线 |
| `coreLinks` | number[] | 否 | **仅首列**：圆心连到首列哪些节点的下标；缺省 = 不连圆心 |
| `actions` / `columnActions` | string[] | 否 | 覆盖该列可用的新增/导入/导出等动作（不传用全局配置） |
| `actionLabels` | Object | 否 | 覆盖节点操作段文案，如 `{ jump: '查看图谱' }` |

**Item（节点）** —— 除 `name` 外都可选

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 节点标识（导出 / 详情接口用） |
| `name` | string | 卡片标题 |
| `fullName` | string | 全名（详情 / 搜索展示） |
| `sub` | string | 副行文字（如「3 个主题 · 6 个事项」） |
| `badge` | string | 次要标签 |
| `cardTag` | string | 分类 / 眉标：普通皮肤是右上角胶囊；异型海报皮肤是左上小字（`tab` 位于凸起下方） |
| `meta` | string | 附加说明行；异型海报皮肤下渲染成按钮文案 |
| `footnote` | string | 异型海报皮肤按钮下方的小字（如票券日期；不传不显示） |
| `count` | number | 数量（卡内数字） |
| `skin` | string \| Object | 单节点皮肤覆盖：形状名（`pill / square / irregular / ticket / stack / tab / fold / organic / train`），或 `{ shape, bg, bgTop, bgBottom, title, sub, meta, border, radius, decor, poster, tagText, thumb }` |
| `raw` | Object | 原始业务对象，原样透传（详情 / 自定义操作可读） |

节点卡片皮肤（`node-skin`）除 `glass / light / dark` 外还有 6 种异型：`ticket` 票券齿孔、`stack` 柔和层叠、`tab` 标签凸起、`fold` 切角折页、`organic` 有机软边、`train` 列车车头。它们使用**海报式排版**：`cardTag` 眉标、`name` 大标题、`sub` 说明、`meta` 按钮、`footnote` 脚注、插画（皮肤自带 `stamp / stopwatch / notebook / document / coffee / train` 资源）。异型皮肤默认使用对应形状，单个节点仍可用 `skin` 覆盖（同一列可混用）。

列数据还可写 `cardWidth`（逻辑 px）直接指定该列卡片宽度，设置弹窗里的按列宽度优先于它。

**为什么根是 `{ cols }` 而不是裸数组**

可放 `counts` 等附加字段；与导入 / 导出 JSON 同构（导出的就是 `{ cols: [...] }`，可再导入）；
组件签名以后加字段不用改。导入的 JSON 文件两种都接受（裸数组或 `{ cols }`），组件 `graph-data` prop 需 `{ cols }`。

**连线规则**

连线数据都按数组下标定义：`relNext` 表示左→右，`relPrev` 表示右→左；`ctrlOptions.wireDirection` 控制允许哪些方向：

| 规则 | 说明 |
| --- | --- |
| 圆心 → 首列 | `cols[0].coreLinks`：圆心连到首列哪些节点 |
| 列 → 下一列（左→右） | `cols[ci].relNext`：`relNext[i]` = 本列第 i 个节点连到下一列的下标数组 |
| 列 → 上一列（右→左） | `cols[ci].relPrev`：`relPrev[i]` = 本列第 i 个节点连到上一列的下标数组；仅在 `wireDirection='both'` 时渲染/建连 |
| 相邻列 | relNext 连 `ci+1`、relPrev 连 `ci-1`，不跨列；一对多 / 多对一都支持 |
| 去重 | 重复关系自动去重 |
| 缺省 | 字段缺省或空数组 = 无连线 |
| 隐藏列穿透 | 图例隐藏中间列后，两端自动直连，不会断线 |
| 方向配置 | `ctrlOptions.wireDirection`：`ltr` 仅左→右（默认）/ `both` 同时允许左→右 + 右→左；圆心→首列始终左→右 |
| 节点 key | `c{列号}i{行号}`，圆心固定 `core:0`（事件 / 导出同格式） |
| 换序同步 | 列内拖拽换序后，组件自动重排 `relNext` 行/值与 `coreLinks`，并重建连线 |

**运行时增删**

- 端口拖拽新建：`ltr` 模式下从右缘拖向下一列（写 `relNext`）；`both` 模式下还可从左缘拖向上一列（写 `relPrev`）。同列 / 跨列 / 自连会提示；
  成功后进入内存 `extraRels` 并抛 `wire-create({ fromKey, toKey, fromCi, toCi, direction })`；
- 连线中点红 ✕ 删除：记录到内存 `removedRels`（本会话不再画），抛
  `wire-delete({ aKey, bKey, fromCi, toCi, kind })`（`kind: 'core' | 'normal'`）；
- 这两个修改只在当前会话生效；页面在事件里调后端保存，成功后重新下发 `graph-data`
  （推荐由关系表生成 `relNext`，避免下标漂移）。

```js
// 最小示例：两列、首列两个节点连圆心、每个连到下一列一个
{
  cols: [
    { id: 'a', name: '分组', type: 'point',
      items: [{ id: 'a1', name: '分组 A' }, { id: 'a2', name: '分组 B' }],
      relNext: [[0], [1]], coreLinks: [0, 1] },
    { id: 'b', name: '事项', type: 'task',
      items: [{ id: 'b1', name: '事项 1' }, { id: 'b2', name: '事项 2' }] }
  ]
}
```

示例：`packages/radial-graph/core/demo/makeSampleCols.js`；压测生成器：`packages/radial-graph/core/demo/makeStressCols.js`。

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
