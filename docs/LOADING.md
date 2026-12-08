# 加载进度条（数据阶段 + 渲染阶段）

图谱组件内置一条加载进度层，同时覆盖两段时间：

1. **数据阶段**：宿主对接后端接口、拉取 `graphData` 的时间（0–40%）；
2. **渲染阶段**：引擎构建关系 / 节点 / 首屏纹理的时间（40–100%，由 `onBuildProgress` 自动上报）。

进度层由 Vue 渲染（`view/components/GraphLoadingOverlay.vue`），绝对定位在图谱根节点内，z-index 25：高于画布 / 抽屉，低于设置弹窗（30）与 toast（40）。视觉与导出进度浮层（`core/export/lib/progress.js`）一致：4px 实色条 + 不确定进度来回动画；`loadingStyle='ring'` 时改为环形。

---

## 推荐接入时序

```js
export default {
  data() {
    return {
      graphData: null,
      loading: true,
      loadingText: '正在请求图谱数据…',
      loadingProgress: 0
    };
  },
  async created() {
    // 接口进度：0–100，组件会按 0–40% 映射
    const data = await api.loadGraph((pct) => { this.loadingProgress = pct; });
    this.graphData = data;
    this.loading = false; // 数据到手 → 渲染阶段交给内置加载层
  }
};
```

```html
<radial-graph
  :graph-data="graphData"
  :loading="loading"
  :loading-text="loadingText"
  :loading-progress="loadingProgress"
  @loading-start="onLoadingStart"
  @loading-progress="onLoadingProgress"
  @loading-end="onLoadingEnd"
  @graph-ready="onGraphReady"
/>
```

**不要在数据到手后继续把 `loading` 保持为 true**：那样组件无法判断数据阶段何时结束，进度会停在 100% 的数据文案上。正确做法是「赋值 `graphData` 的同时 `loading=false`」。

---

## Props

| prop | 类型 | 默认 | 说明 |
|---|---|---|---|
| `loading` | Boolean | `null` | `null` = 组件按 `loadingMode` 自动决定；`true` = 数据阶段（接口请求中）；`false` = 挂载时强制关闭内置加载层（并锁定设置「加载」页签）。若由 `true` 变为 `false`，视为「数据已到手」，渲染阶段仍会继续展示。 |
| `loadingText` | String | `''` | 数据阶段文案；空 = `loadingDataText` / 内置「正在获取图谱数据…」 |
| `loadingTitle` | String | `''` | 加载层标题覆盖；空 = `loadingTitle` / 内置「正在加载图谱」 |
| `loadingProgress` | Number | `null` | 数据阶段进度 0–100；`null` = 不确定进度（进度条来回走） |

## 事件

| 事件 | payload | 说明 |
|---|---|---|
| `loading-start` | `{ title, text, percent }` | 加载层实际显示（宿主 / 引擎 / 手动） |
| `loading-progress` | `{ percent, phase, text, detail }` | 整数百分比变化时触发；`phase`: `data / prepare / relations / layout / nodes / textures / done`；节点阶段 `detail={done,total,column,columns}` |
| `loading-end` | `{ cancelled? }` | 加载层完全隐藏（完成态停留后） |

`graph-ready` 保持不变，在引擎构建完成时立即触发（不等完成态停留）。

## 实例方法（手动接管）

```js
this.$refs.graph.showLoading({ title: '导入中', text: '正在解析文件…', percent: 20 });
this.$refs.graph.setLoadingProgress(35, '正在校验数据…');
this.$refs.graph.hideLoading();
```

- `showLoading({ title?, text?, percent?, phase? })`：`phase: 'data'`（默认，percent 0–40）或 `'absolute'`（按传入值）。
- `setLoadingProgress(percent, text?)`：更新手动进度 / 文案。
- `hideLoading()`：收起手动加载层。

---

## 设置项（`ctrlOptions` / 设置弹窗「加载」页签）

| 键 | 默认 | 说明 |
|---|---|---|
| `loadingMode` | `'auto'` | `auto`：渐进式构建或节点数达到阈值才显示；`always`：总是；`off`：关闭自动进度（宿主 `loading=true` / `showLoading()` 仍可显示） |
| `loadingStyle` | `'bar'` | `bar` 进度条 / `ring` 环形 |
| `loadingThreshold` | `3000` | auto 模式的节点总数阈值（`ctrlOptions.progressiveBuild` 开启时始终显示） |
| `loadingMinMs` | `400` | 最短展示时长（ms），避免小图一闪而过 |
| `loadingTitle` | `''` | 标题覆盖（空 = 内置） |
| `loadingDataText` | `''` | 数据阶段文案覆盖 |
| `loadingRenderText` | `''` | 渲染阶段文案覆盖（空 = 按 phase 使用内置「构建关联 / 排布节点 / 渲染节点（x/y）」） |
| `loadingDoneText` | `''` | 完成文案覆盖（空 = 「加载完成」） |

设置弹窗「加载」页签改的是 **会话级覆盖**，不写回 `DEFAULT_CTRL` 或页面 props；「恢复默认」清空该组覆盖。

页签内「预览 → 播放加载过程」会按当前样式 / 文案播放一次 0→100→完成态的加载过程（约 1 秒，时长受 `loadingMinMs` 影响），不重新拉数据、不重建引擎。预览层临时置于设置弹窗之上（z-index 35），因此不用关闭面板就能对比进度条 / 环形、阈值之外的外观与文案。

props 仍是硬上限：挂载时传 `:loading="false"` 会强制关闭内置加载层，并在设置面板里锁定「加载」页签。

---

## 引擎回调（框架无关）

`startEngine({ onBuildProgress })`：

```js
const engine = startEngine({
  graphData, // { columns?, nodes, links }
  onBuildProgress: ({ percent, phase, detail }) => {
    // percent: 0–100（纯渲染构建）
    // phase: prepare | relations | layout | nodes | textures | done
    // detail: { done?, total?, column?, columns? }
  }
});
```

- 同步构建路径：0 → 35（关系）→ 85（布局）→ 96（首屏纹理）→ 100（done）。同步任务期间浏览器无法重绘，Vue 侧用不确定动画撑住，结束后直接到 100。
- 渐进式构建：关系阶段 15→30（按 2000 条边一块），节点阶段按列 / 2000 个一块推进到 95，收尾 98，完成 100。
- 回调按整数百分比节流（最多约 100 次），内部 try/catch，异常不会打断构建。

## 演示

- `/#/fixed`、`/#/list`、`/#/fixed-core`：`GraphDemo.vue` 用定时器模拟接口（0→40%），数据到手后 `loading=false`，渲染阶段 40→100%。
- `/#/stress/fixed`、`/#/stress/list`：压测页数据生成阶段由宿主 `loading` 显示；渐进式构建（`progressiveBuild:true`）让渲染阶段百分比递增。
