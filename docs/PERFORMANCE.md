# 图谱性能优化最终方案（参考手册）

> 本文整理 radial 图谱（Canvas 2D）从「能跑」到「10 万流畅 / 100 万可用」的全部优化手段，
> 按**分层模型**组织，目的是可以直接迁移到其他图谱（其他 2D Canvas、Three.js / WebGL 等）。
>
> 代码位置：`packages/radial-graph/core/engine/`、`packages/radial-graph/core/utils/`、`packages/radial-graph/view/`。

---

## 一、目标与验证方式

| 项 | 内容 |
| --- | --- |
| 目标 | 10 万节点：拖动 / 滚动 / 缩放 ≥ 45 FPS；100 万节点：可拖、可缩、可浏览、不 OOM |
| 验证入口 | `/#/stress/fixed`、`/#/stress/list`（10 万 / 100 万两组）；异形皮肤：`/#/skin-graph/fixed`、`/#/skin-graph/list`（1 万组） |
| 测量 | rAF 帧率统计、`performance.now()` 构图计时、`performance.memory`（Chromium） |
| 指标面板 | 压测悬浮窗：FPS / 帧间隔 / 构图耗时 / 堆内存 |

**流程建议**：先建可复现基线（同数据、同视口、同交互），每优化一项都在压测页复测，避免「感觉快了」。

---

## 二、总体模型：八层优化

| 层 | 要解决的问题 | 核心手段 |
| --- | --- | --- |
| 1 数据层 | 巨型数据进响应式系统 / 重复对象 | 非响应式 store、对象复用、稳定引用 |
| 2 构建层 | 长任务冻结主线程 | 渐进式分帧 + MessageChannel 让出、按列构建 |
| 3 纹理层 | 每帧烘焙 / 内存爆 / 首悬停卡 | 按需烘焙 + LRU + 同内容共享 + hover 预烘焙 |
| 4 布局层 | 每帧 O(N) 计算 | 可视带二分 + 缓冲带 + 签名缓存 |
| 5 绘制层 | draw call / 栅格化调用爆炸 | LOD 降级 + Path2D 批量 + 抽样 + 亚像素跳过 |
| 6 帧循环层 | 空转耗电、掉帧抖动 | 脏渲染 + 输入信号比较 + rAF 合并 + dt 时间基准 |
| 7 交互层 | 命中计算重、悬停重绘 | 命中与纹理解耦、预烘焙切换、拖动/滚轮节流 |
| 8 导出层 | 大数据导出卡死 | 分块渲染 + 可取消 + 流式压缩 |

**排查顺序**：数据 → 构建 → 布局/绘制 → 帧循环 → 交互 → 导出。越靠前收益越大，且不应靠微优化掩盖结构问题。

---

## 三、逐条方案（问题 → 做法 → 实现 → 迁移）

### 1. 数据层
- **问题**：Vue 2 把 10 万节点递归转响应式会卡死 / OOM；深 watch 触发全量重算。
- **做法**：大数据放**模块级非响应式 store**，组件 `data` 只放版本号等标量；数据换引用触发重建。
- **实现**：`apps/playground/src/pages/Stress.vue`（`stressStore` + `version`）。
- **迁移**：任何框架同理——大数组不进响应式、不做深拷贝、不做深 watch；需要触发时用版本号或浅引用变更。

### 2. 构建层（渐进式构建）
- **问题**：一次同步创建 10 万/100 万节点 = 一条超长任务，页面冻结、loading 动画停。
- **做法**：按列/按块分帧构建，每块之间让出主线程；用 MessageChannel 而不是 setTimeout（嵌套 setTimeout 有 4ms 下限，几千次让出会白等数秒）。
- **实现**：`engine/index.js`（`startProgressiveBuild`）、`engine/nodes.js`（`beginNodesBuild / appendColumnNodes / finishNodesBuild`）、`core/utils/yieldMain.js`（MessageChannel 队列）。
- **进度**：`startEngine({ onBuildProgress })` 在构建过程中按阶段上报 `{ percent, phase, detail }`（关系 15→30、节点 30→95、收尾 98、完成 100），Vue 加载层据此显示「第 i/n 列、done/total」；回调按整数百分比节流，不影响构建。
- **迁移**：WebGL 场景同样按块创建 geometry/buffer；Three.js 可用 `requestIdleCallback` 或分帧 add 对象；分帧构建务必同时上报进度，否则用户只看到「卡住」。

### 3. 纹理层
- **问题**：每节点一张离屏 canvas 会吃十几 GB；每帧重排文字/阴影会卡；首次悬停才烘焙会卡一下。
- **做法**：
  - 懒烘焙：画到才烘；LRU 上限 `NODE_TEX_MAX = 256`；
  - 同内容共享：item + 列宽高 + 缩略图相同 ⇒ 一张纹理（WeakMap）；
  - 异形（海报式）皮肤与普通皮肤共用同一套纹理管线：同列复用 item 对象时同样命中共享缓存（1 万异形节点实测仅约 20 张纹理）；
  - **海报式异形卡专用烘焙倍率**（`textures.js` 的 `nodeTexScale`）：普通卡 3×，海报卡 1.5×。
    - 原因：海报卡面积约是普通卡的 4–6 倍，逐帧 `drawImage` 的填充量成为瓶颈；平均 FPS 相近，但长帧抖动更重（p95 43ms、p99 57ms）。
    - 效果：适配视图（fit）下纹理与显示像素约 1:1，清晰度足够；填充量降约 75%，长帧 p95 43 → 27ms，与 10 万普通节点同量级。
    - 范围：hover 预烘焙（`hoverTexFor`）同步 1.5×；导出由 `S.EXPORT_TEX_SCALE` 抬升，仍按导出倍率烘焙，不受影响。
    - 权衡：深度放大（>200%）时海报卡文字略软，适配与常规缩放无差别；
  - hover 预烘焙（放大 1.05 + 阴影一张图）独立 LRU 40；
  - 悬停操作栏按「每段高亮」预烘焙整图，切换只换图；
  - 启动预热首屏纹理与 hover 纹理（`globalAlpha=0` 上传 GPU）；
  - LRU 淘汰要同时清精灵上的纹理引用，否则引用泄漏。
- **实现**：`engine/textures.js`（`texFor / bake / nodeTexScale / NODE_TEX_SHARE / hoverTexFor / dropNodeTex`）、`engine/nodes.js`（`getPillTexture / warmHoverTextures / warmVisibleTextures`）。
- **迁移**：2D Canvas 用离屏 canvas 当纹理；Three.js 用 `CanvasTexture`/纹理 atlas，LRU 管理 GPU 纹理，按需 `needsUpdate`，悬停态做独立贴图或 uniform。

### 4. 布局层
- **问题**：每帧遍历全部节点算位置（含三角函数）是最大开销（实测 100 万 `frameNodes` ~190ms/帧）。
- **做法**：
  - 每列精灵按 baseY 升序存储，二分出可视区间（`lowerBoundBaseY`），只遍历可视带 + 缓冲；
  - 缓冲随场景收缩：正常 1.5 屏、LOD 档 0.5 屏、连线亚像素时 0.15 屏；
  - `posMap` 只为本帧可见节点建立，连线/端口/命中都从它出发；
  - 签名缓存：几何（`GEOM_CACHE`）、内容顶边、卡片高度（WeakMap）。
- **实现**：`engine/nodes.js`（`collectFrameSprites / frameNodes`）、`engine/geometry.js`（`layerGeom / contentTopY`）、`engine/textures.js`（`CARD_H_CACHE`）。
- **迁移**：任何「大量同构对象沿固定轨迹排布」的图谱都适用；WebGL 可用空间分区/四叉树做视锥剔除。

### 5. 绘制层
- **问题**：同屏几百上千个对象逐个小绘制调用；缩小后对象只有几像素却仍在画完整内容。
- **做法**：
  - **LOD 降级**：屏幕尺寸低于阈值（默认 36px）画简化色块；
  - **自适应阈值**：按纹理容量反推「一屏最多几张完整卡片」，防止 LRU 抖动；
  - **批量绘制**：同色/同宽/同透明度合并 Path2D 一次 fill/stroke（实测每帧 ~650 次 stroke → 个位数）；
  - **抽样**：可见块 > 4000 时按行号取模抽样（图案稳定，不随平移闪）；
  - **极小尺寸快路径**：< 4px 用直角 `rect`，跳过描边；
  - **亚像素跳过**：连线细到 < 0.1 设备像素时整层不画；
  - **float32 局部坐标**：绘制原点平移到视口附近，超长列表的 1–2px 描边不再被量化掉。
- **实现**：`engine/nodes.js`（`drawNodes / drawWires`）。
- **迁移**：2D 同法；WebGL / Three.js 对应 **LOD + InstancedMesh + frustum culling + 按距离降面/降材质**；文本量大时用带图集的位图字体或 SDF 字体。

### 6. 帧循环层
- **问题**：场景静止仍每帧重绘（耗电、发热）；高刷屏/掉帧导致滚动速度不稳；悬停状态未变也重绘。
- **做法**：
  - **脏渲染**：无动画时跳过绘制，200ms 兜底一次；`sceneAnimating()` 把所有动画源列全（平移/缩放/滚动/动车/流光/端口脉冲/面板过渡…）；
  - **输入信号比较**：`inputVisualSig` 相同（同一张卡内移动）直接跳过；
  - **时间基准**：滚动/动画按 `dt` 推进，掉帧不减速、高刷不加速；
  - **rAF 合并**：鸟瞰拖动、ResizeObserver 合并到一帧。
- **实现**：`engine/index.js`（`drawFrame / sceneAnimating / inputVisualSig`）、`engine/nodes.js`（`stepMs`）、`engine/interaction.js`（`queueBirdNav`）。
- **迁移**：Three.js 用 `renderer.setAnimationLoop` + 脏标记 `needsRender`，静止时停渲染；物理/动画统一用 dt。

### 7. 交互层
- **问题**：命中检测依赖纹理（未烘焙就点不中）；悬停每帧重绘文字；滚轮/拖动事件过密。
- **做法**：
  - 命中用卡片实际宽高 + 中心距离，不依赖纹理；
  - 悬停只画预烘焙图；操作栏段间切换只换图；
  - 列滚动按真实卡带命中（弯的列），列间空白不误命中；
  - 滚轮优先滚列、按住 Cmd 缩放；拖动/鸟瞰 rAF 合并。
- **实现**：`engine/nodes.js`（`pickNode / colAt`）、`engine/interaction.js`（wheel/pointer 处理）。
- **迁移**：WebGL 命中可用 CPU 侧包围盒/射线，不必读像素。

### 8. 导出层
- **问题**：百万节点导出整图会卡死；大 PNG 压缩慢。
- **做法**：分块渲染（`nextEngineFrame`）+ 可取消；PNG 用 `CompressionStream('deflate')`，不可用时退回 pako；导出档位上限。
- **实现**：`engine/index.js`（`renderFullGraphSvg / nextEngineFrame`）、`core/export/lib/png-stream.js`。
- **迁移**：任何大图导出都建议分块 + 取消 + 流式压缩。

### 9. id 邻接改造后的续航（本次升级）
- **纹理共享键（关键回归）**：边改成按 node.id 全局存储后，压测/皮肤数据要为每个节点给唯一 `id`，节点不再是「整列复用一个 item 对象」。而纹理共享依赖 `itemsRepeated()`（扫描同列前 64 项是否同一对象）+ `NODE_TEX_SHARE`（WeakMap 按 item 身份）。若照旧按对象身份判定 → 共享失效 → **每节点各烘一张纹理**（10 万张），拖动直接卡死。做法：两者都改用缓存键 `cacheKeyOf(item)=item.__tpl||item`；demo 节点 `Object.assign`/`Object.create` 出唯一对象时把 `__tpl` 指回共享模板。结果：异形 1 万 `S.TEX≈30`、压测 1 万 `≈26`，内存回到低位。
- **高 DPI 填充率（新的主要瓶颈）**：画布后备缓冲 = CSS 尺寸 × DPR，DPR=2 时像素翻 4 倍。实测（无头 Edge + CDP，deviceScaleFactor=2）连 60 节点「正常」页拖动都掉到 ~16fps（avg 60ms）。做法：**交互期降分辨率**——拖动 / 滚轮 / 缩放 / 鸟瞰拖动（或交互后 220ms 内）按 `DPR=1` 渲染，停止约 220ms 后自动恢复屏幕 DPR；仅 `devicePixelRatio>1.05` 时启用，100% 缩放不受影响，整图导出期间不降。实现：`index.js` 的 `renderFast` + `drawFrame` 判定 + `resizeCanvas`；`interaction.js` 的 pointermove/wheel 记 `S.interactUntil`。
- **连线端口走向**：跨列一律左右缘，仅同列（列内）边走上下端口；同列判定用构建期存好的 `r.ciA/r.ciB`（不在每帧对 key 做正则）。避免相邻列上下错位时被误判成上下端口而绕出长曲线（既丑又增加填充量）。

---

## 四、分代演进（V1–V4）

| 代 | 主题 | 代表方案 | 涉及文件 |
| --- | --- | --- | --- |
| V1 基线 | 先跑通 10 万 | 视口剔除、按需纹理 + LRU、hover 预烘焙、连线只画可见 | `nodes.js`、`textures.js`、`relations.js` |
| V2 批量与降级 | 减少绘制调用 | Path2D 批量、LOD 色块 + 抽样、纹理共享、自适应预算 | `nodes.js`、`textures.js` |
| V3 结构与缓存 | 减少每帧计算 | 可视带二分、几何/高度缓存、float32 局部坐标、脏渲染、输入信号比较、dt | `nodes.js`、`geometry.js`、`textures.js`、`index.js` |
| V4 规模与渐进 | 冲 100 万 | 渐进构建 + MessageChannel、focus 按 key 索引、窗口化鸟瞰、rAF 合并 | `index.js`、`nodes.js`、`utils/yieldMain.js`、`interaction.js` |
| V5 id 邻接适配 | 任意图 + 高 DPI | id 边表、纹理共享键改 `__tpl`、交互期降分辨率、连线端口走向 | `links.js`、`relations.js`、`textures.js`、`index.js`、`nodes.js` |

> 仓库未维护优化版本号；上表按实现形态归纳（代码注释里的「旧实现/实测」可佐证多轮迭代）。

---

## 五、性能相关文件总览

| 文件 | 职责 |
| --- | --- |
| `engine/nodes.js` | 视口剔除、可视带二分、posMap、LOD 批绘/抽样/自适应预算、连线批量/端口走向、float32 局部坐标、渐进构建节点部分、命中 |
| `engine/textures.js` | 懒烘焙 + LRU、同内容共享（键 `item.__tpl||item`）、hover 预烘焙、卡片高度 WeakMap |
| `engine/interaction.js` | 鸟瞰抽样/包围盒缓存/拖动 rAF 合并、窗口化鸟瞰、命中解耦、滚轮/拖动、记 `interactUntil`（高 DPI 交互期降分辨率） |
| `engine/index.js` | 脏渲染、dt 传参、渐进构建调度、导出分块渲染、交互期降分辨率（`renderFast`） |
| `engine/geometry.js` | GEOM_CACHE、contentTopY 签名缓存 |
| `engine/relations.js` | adjacency / relMap / forEachVisibleRelation |
| `engine/rails.js` | 轨道离屏画布 + 蒙版一次性合成、scratch 复用、只清轨道包围盒、列头背景图缓存 |
| `engine/state.js` | 共享缓存位与常量 |
| `engine/core.js` | 圆心徽标 Image 按 src 缓存 |
| `core/utils/yieldMain.js` | MessageChannel 让出主线程 |
| `view/index.vue` | 导出分块触发/恢复、keep-view-on-data-change |
| `core/export/lib/png-stream.js` | PNG 压缩（CompressionStream → pako） |
| `apps/playground/src/pages/Stress.vue` | 模块级非响应式 store、progressiveBuild 开关（应用层约定） |

---

## 六、实测数据（代码注释记录）

| 场景 | 数据 |
| --- | --- |
| 100 万节点全量拖动 | `frameNodes` ~190ms/帧、`drawNodes` 遍历 ~60ms/帧 → 二分后只遍历可视几百个 |
| 10 万节点全量逐节点布局 | ~220ms/帧 → 缓冲带外只做一次 y 比较 |
| 连线逐条绘制 | 每帧 ~650 次 stroke → Path2D 合并后个位数 |
| 10 万节点纹理 | 每卡一张离屏 canvas 约十几 GB → 懒烘焙 + LRU 后保留 256 张 |
| 1 万异形（海报式）节点 | 同列复用 item ⇒ 仅约 20 张共享纹理；海报卡 1.5× 烘焙（普通卡 3×），长帧 p95 43 → 27ms；平均帧率与 10 万普通节点持平 |
| id 邻接改造后纹理 | 节点变唯一对象后若仍按身份共享 → 每节点一张纹理；改用 `item.__tpl||item` 键后：异形 1 万 `S.TEX≈30`、压测 1 万 `≈26`，堆内存 ~59MB / ~22MB |
| 高 DPI（DPR=2）拖动 · 正常 60 节点 | 交互期降分辨率前 avg ~60ms（≈16fps）→ 后 ~16.7ms（60fps）；松手 220ms 后 `S.DPR` 恢复 2 |
| 高 DPI（DPR=2）拖动 · 压测 1 万 list（1.6 万连线） | 降分辨率后 avg 42ms → 24ms（约 40fps，剩余为 1.6 万连线本身的绘制量） |

---

## 七、迁移到其他图谱的 Checklist

1. **先建基线**：同数据、同视口、同交互，压测页记录 FPS / 帧间隔 / 构图耗时。
2. **数据层**：大数组不进响应式；对象复用、稳定引用。
3. **构建层**：超过 ~5000 个对象就考虑分帧；让出用 MessageChannel / 空闲回调。
4. **资源层**：懒加载 + LRU + 同内容共享 + 悬停/选中态预烘焙。
5. **布局层**：按主排布轴排序 + 二分/空间分区，只算可视带；缓存几何。
6. **绘制层**：
   - Canvas 2D：LOD、Path2D 批量、抽样、tiny 快路径、亚像素跳过；
   - WebGL / Three.js：InstancedMesh、纹理 atlas、LOD/降面、视锥剔除、合并 draw call、按需上传纹理。
7. **帧循环**：脏渲染 + 动画源清单 + dt 时间基准 + rAF 合并。
8. **交互**：命中与渲染解耦；悬停只换预烘焙图。
9. **导出**：分块 + 取消 + 流式压缩。
10. **回归**：每项优化后在压测页复测，防止「一处快了、另一处慢了」。

---

## 八、反模式（不要做）

- 把大数组放进 Vue 2 `data`，或对大型图数据做深 watch / 深拷贝。
- 在热路径 `new` 对象、拼字符串 key、逐帧 `getBoundingClientRect`。
- 逐帧 `shadowBlur` / `scale` 卡片、逐帧重排文字。
- 布局 / 命中依赖「纹理是否已烘焙」。
- 一次性同步构建十万级对象。
- 在 resize / recalc 里无条件重建（会闪屏且重复建）。
- 用固定每帧步长做动画（高刷加速、掉帧减速）。
