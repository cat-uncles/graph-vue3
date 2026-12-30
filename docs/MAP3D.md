# 3D 地图（@graph/map-3d）

Canvas 2D 实现的软件 3D 行政区划地图：立体顶面 + 挤出侧墙、光柱标记、多级下钻、360° 旋转 / 缩放 / 平移。
不依赖 WebGL / Three.js，零额外运行时依赖（仅 peer `vue`）。

## 包结构

```
packages/map-3d/
  core/                 框架无关引擎（纯 JS）
    engine.js           createRegionMap3D({ props, handlers }) → 引擎实例
    palette.js          默认 / 品牌色阶（青绿、丹霞红）
    index.js            导出 createRegionMap3D / DEFAULT_PALETTE / BRAND_PALETTES / PALETTE_KEYS
  view/                 Vue 2.7 封装（Vue 3 仓库为同结构 Vue 3 封装）
    index.vue           <region-map-3d>
    index.js            包入口
```

引入方式：

```js
import RegionMap3D from '@graph/map-3d';             // Vue 组件（默认导出，也导出 RegionMap3D）
import { createRegionMap3D, BRAND_PALETTES } from '@graph/map-3d/core'; // 纯 JS 引擎
```

## 基础用法（Vue 2）

```vue
<template>
  <region-map-3d
    ref="mapRef"
    :path.sync="drillPath"
    :map-loader="loadMapData"
    :points="points"
    :rotate-mode="false"
    :hover-focus="true"
    :palette="palette"
    marker-unit-name="双高院校"
    @select="onSelect"
    @stats="onStats"
    @zoom-change="zoomPct = $event"
  />
</template>

<script>
import RegionMap3D from '@graph/map-3d';
import { BRAND_PALETTES } from '@graph/map-3d/core';

export default {
  components: { RegionMap3D, 'region-map-3d': RegionMap3D }, // 显式注册 kebab-case 别名，模板可写 <region-map-3d>
  data() {
    return { drillPath: [{ adcode: '620000', name: '甘肃省' }], points: [], zoomPct: 100, palette: BRAND_PALETTES.jade };
  }
};
</script>
```

- Vue 2：`:path.sync="drillPath"`（监听 `update:path`）；Vue 3：`v-model:path="drillPath"`。
- 组件名 `RegionMap3D` 含数字，Vue 默认名称解析（`region-map-3d` → `RegionMap3d`）不会命中；请像上面一样显式注册 `'region-map-3d': RegionMap3D`，或在模板中直接使用 `<RegionMap3D>`。
- 组件容器需要有明确高度（默认 `width/height:100%`，在 flex 父容器中 `flex:1` 也可）。

## Props

| 参数 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| path | Array | `[]` | 下钻路径栈，最后一项为当前地图：`{ adcode, name }` |
| mapLoader | Function | 必填 | `(adcode) => Promise<{ geo: FeatureCollection, outline?: FeatureCollection } \| null>`；返回 `null` 表示该区域不可下钻 |
| points | Array | `[]` | 光柱数据：`{ lng, lat, progress, label, name, group, color, colorLight, isNat, tipLines, tipHint, payload }`；也兼容 `longitude`/`latitude` 与 `value: [lng, lat, progress]`；完整字段与坐标定位规则见「点位数据格式与坐标定位规则」 |
| showRegionLabels | Boolean | `true` | 是否显示板块名称（省 / 市 / 区县） |
| nameFormatter | Function | `null` | 板块名称格式化（默认自动精简自治州 / 自治县名称） |
| markerUnitName | String | `双高院校` | 统计单位名（用于悬停提示） |
| rotateMode | Boolean | `false` | `true` 时左键拖动 = 旋转视角；默认左键平移（右键 / Shift 始终可旋转） |
| hiddenGroups | Array | `[]` | 隐藏的分组 key：同时作用于光柱 `point.group`、标记点/扩散点 `marker.group`、轨迹飞线 `flyLine.group`（图例任意组数），兼容 `'national'` / `'provincial'` 双高分组 |
| showLoading | Boolean | `false` | 是否显示地图加载 loading 遮罩 |
| hoverFocus | Boolean | `false` | 聚焦模式：鼠标移入板块时只显示当前板块的光柱 / 标记 / 扩散点 / 飞线 / 标签，其它板块淡出并隐藏这些内容（独立于 `liftOnHover`） |
| showPillars | Boolean | `true` | 是否显示柱状图（光柱及其标签；不影响标记 / 飞线；切换不会重建地图） |
| showText | Boolean | `true` | 地图文字总开关（关闭后所有文字隐藏） |
| showRegionLabels | Boolean | `true` | 是否显示板块名称文字 |
| showPillarLabels | Boolean | `true` | 是否显示柱状图（光柱）文字标签 |
| showMarkerLabels | Boolean | `true` | 是否显示标记点 / 图片标记文字 |
| showRippleLabels | Boolean | `true` | 是否显示扩散点文字 |
| showTooltip | Boolean | `true` | 是否显示悬停提示 tooltip（关闭后悬停不弹提示，仍可点击） |
| liftOnHover | Boolean | `true` | 悬停板块时是否抬升浮起（关闭后板块保持贴地） |
| showBackground | Boolean | `true` | 是否显示背景粒子（3D 网格背景由 `staticBackgroundStyle` 控制） |
| showHex | Boolean | `true` | 是否显示蜂窝背景 |
| showCompass | Boolean | `true` | 是否显示指南针与轨道 |
| showEdgeGlow | Boolean | `true` | 是否显示地图周边流光 / 边界动效 |
| sceneRain | Boolean | `false` | 场景特效 · 下雨：世界空间 3D 斜向雨丝，与地图一起旋转 / 倾斜 / 缩放 |
| sceneSnow | Boolean | `false` | 场景特效 · 下雪：世界空间 3D 飘落雪花 |
| sceneWind | Boolean | `false` | 场景特效 · 刮风：地图上方流动的风带 |
| sceneSun | Boolean | `false` | 场景特效 · 太阳：世界空间固定方位的高空太阳 |
| sceneCloud | Boolean | `false` | 场景特效 · 多云：高空云团缓慢飘移 |
| sceneTech | Boolean | `false` | 场景特效 · 科技数字：环绕地图的 3D 全息数字流 |
| sceneParticles | Boolean | `false` | 场景特效 · 上升粒子：从地图顶面升起的发光粒子 |
| pillarStyle | String | `'beam'` | 光柱样式：`'beam'` 光束 / `'stardust'` 星尘光柱（细亮白芯 + 底部承接圆环与小涟漪 + 动态上升星尘粒子，无外层阴影/光幕） / `'cone'` 光锥（原尖锥：修长立体发光圆锥 + 薄光晕呼吸灯 + 底部承接圆点与小涟漪） |
| pillarLabelStyle | String | `'pill'` | 柱状图文字标签样式：`'pill'` 胶囊（圆点 + 进度色）/ `'tech'` 科技框（切角面板 + 霓虹描边 + 分组色发光）/ `'pointer'` 气泡（底部指向小三角 + 分组渐变底）；标签颜色默认按数据分组 `color` 区分，未指定时回退主题色 |
| pillarLabelColor | String | `''` | 柱状图文字标签主色（留空跟随数据分组颜色 / 主题色） |
| pillarLabelLight | String | `''` | 柱状图文字标签浅色（留空由主色自动推导） |
| regionLabelStyle | String | `'plain'` | 板块名称文字样式：`'plain'` 纯文字 / `'pill'` 胶囊 / `'tech'` 科技框（默认跟随主题色） |
| markerLabelStyle | String | `'plain'` | 标记点 / 图片标记文字样式：`'plain'` 纯文字 / `'pill'` 胶囊 / `'tech'` 科技框（按标记颜色区分） |
| rippleLabelStyle | String | `'plain'` | 扩散点文字样式：`'plain'` 纯文字 / `'pill'` 胶囊 / `'tech'` 科技框（按扩散点颜色区分） |
| edgeGlowStyle | String | `'flow'` | 边界流光样式：`'flow'` 巡游流光 / `'breath'` 呼吸 / `'dash'` 虚线流动 / `'none'` 无 |
| staticBackgroundStyle | String | `'none'` | 静态背景样式（独立于动态背景，可同时显示）：`'grid'` 网格（纯正方形网格线）\| `'dotGrid'` 点阵网格（网格线 + 交点十字 + 规则点阵，参考 ThreeMaps Grid.js）\| `'none'` 无 |
| backgroundStyle | String | `'hex'` | 动态背景样式：`'hex'` 蜂窝 / `'dots'` 星点阵（高密度）/ `'pulse'` 脉冲（50 宽幅径向渐变平滑光带由中心向外加速扩散，无描边线条，景深远淡近亮，扩散范围与其他背景样式一致（统一 128 世界单位 × decorSize，已整体扩大），参考 ThreeMaps DiffuseShader）/ `'rings'` 同心波纹（慢速）/ `'none'` 无 |
| defaultPitch | Number | `0.92` | 默认地图俯仰角（0.22 ~ 1.42 rad；下钻 / 重置时使用） |
| defaultYaw | Number | `0` | 默认地图水平旋转角（rad；下钻 / 重置时使用） |
| decorSize | Number | `1` | 环形样式大小倍率（0.4 ~ 10；控制科技罗盘 / 旋转光环半径；也作为未传 `staticBgSize` / `dynamicBgSize` 时的背景回退值） |
| staticBgSize | Number | `null` | 静态背景（网格 / 点阵网格）独立大小倍率（默认 null 回退 `decorSize`；0.2 ~ 10，与动态背景分开控制） |
| dynamicBgSize | Number | `null` | 动态背景（蜂窝 / 星点 / 脉冲 / 波纹）独立大小倍率（默认 null 回退 `decorSize`；0.2 ~ 10，与静态背景分开控制） |
| compassStyle | String | `'hud'` | 环形样式（原 compassStyle）：`'hud'` HUD 环形分段科技罗盘（参考 HUD 环形图：主环分段粗弧 + 反向副弧 + 点阵弧 + 刻度弧 + 虚线环 + 轨道亮弧 + 四向发光渐变箭头（N/E/S/W 各一，与环形留出间距）+ 无底纯文字 N/E/S/W 方位标识（字号加大），外置于地图圈避免遮挡）/ `'rotate'` 旋转光环（参考 ThreeMaps createRotateBorder：刻度环 + 弧段环双环叠加反向旋转） / `'none'` 无 |
| ringTextures | Object | `null` | 旋转环形贴图：`{ border1, border2 }`（对应 ThreeMaps `rotationBorder1` / `rotationBorder2`，白色贴图会按当前主题色自动着色） |
| flyLineStyle | String | `'comet'` | 轨迹飞线样式：`'comet'` 流星 / `'dash'` 虚线箭头 / `'pulse'` 光点 / `'plane'` 飞机（图标沿弧线飞行 + 尾迹）/ `'double'` 双向流星 |
| markerStyle | String | `''` | 标记点样式（非扩散点统一生效）：`'dot'` 光点 / `'pin'` 图钉 / `'image'` 图片标记；空字符串时按数据项自身 `style` |
| rippleStyle | String | `''` | 扩散点样式：`'wave'` 波纹 / `'radar'` 雷达（已移除与波纹重复的脉冲）；空字符串时按数据项自身 `style` |
| markerSize | Number | `1` | 标记点大小倍率（0.2 ~ 5，作用于光点 / 图钉 / 图片标记） |

> 设置 `markerStyle`（dot / pin / image）时所有标记点忽略数据项各自的 `size`，统一使用同一基准尺寸（光点 / 图钉基准半径 5.5，图片标记统一高度 34），仅由 `markerSize` 统一倍率缩放；`markerStyle` 为空时兼容逐项 `size` 的旧行为。
| rippleSize | Number | `1` | 扩散点大小倍率（0.2 ~ 5，作用于波纹 / 雷达的扩散半径与中心点；基础扩散范围已整体缩小约一半） |
| pillarSize | Number | `1` | 柱状图（光柱）大小倍率（0.2 ~ 5，作用于光柱高度、落点光斑与光柱宽度 / 光锥底面尺寸） |
| flyLineSize | Number | `1` | 轨迹飞线大小倍率（0.2 ~ 5，作用于飞线弧高、线宽、箭头 / 飞机 / 光珠尺寸与头部光晕） |
| edgeGlowSize | Number | `1` | 边界流光大小倍率（0.2 ~ 5，作用于流光宽度、呼吸光晕与头部光晕） |
| textSize | Number | `1` | 地图文字大小倍率（0.3 ~ 4，作用于板块名称、柱状图文字、标记文字、扩散点文字） |
| textColor | String | `'#ffffff'` | 地图文字颜色（板块名称 + 标记文字） |
| textStrokeColor | String | `''` | 地图文字描边颜色（留空时跟随主题色 `c9`） |
| palette | Object | `null` | 主题色阶覆盖 `{ c1..c9 }`；不传时读取 CSS 变量 `--td-brand-color-1..9`（组件 CSS 提供青绿兜底）；颜色值支持带透明度（`rgba()`、`#rrggbbaa`、`#rgba`、`transparent`），地图顶面 / 侧墙 / 悬停 / 阴影及 DOM 样式都会按该透明度渲染 |
| mapGradient | Boolean | `true` | 地图顶面渐变色：`true` 使用渐变色；`false` 为单色底色；功能面板「主题色 → 地图渐变」可切换 |
| mapRevealInstant | Boolean | `false` | 快速入场：`true` 时跳过地图 / 背景 / 罗盘前奏，地图立即呈现并快速依次弹出光柱 / 标签 / 飞线；默认 `false` 严格串行出场；功能面板「快速入场」可切换 |
| mapOnlyInstant | Boolean | `false` | 纯地图快入场：`true` 时仅地图本体立即出现（不淡入），静态背景 / 罗盘 / 光柱 / 标记 / 标签 / 飞线 / 动态背景仍按顺序依次入场；默认 `false` 地图淡入后依次入场；功能面板「纯地图快入场」可切换 |
| mapGradientColors | Array | `null` | 自定义地图顶面渐变色组（如 `['#f7d94c', '#2f6fe4']` 黄→蓝，2 个及以上颜色均匀分布）；不传时使用主题渐变色（`c4 → 底色 → c7`）；渐变仅作为地图顶面底色（不影响板块着色等其它图层，开启板块着色时仍按数据颜色叠加）；功能面板可快捷选择 黄→蓝 / 青→紫 或自定义起止色 |
| innerWall | Boolean | `false` | 内部板块分界线围墙效果：`true` 沿内部共享边界向下挤出立体侧壁（与外围侧墙同一套受光分档，形成立体分块）；`false`（默认）为原先的纯顶面白色分界线；功能面板「围墙效果」可切换 |
| baseColor | String | `''` | 地图底部深色底座颜色（支持 `rgba()` / `#rrggbbaa` 透明度）；留空按主题深色自动推导；功能面板「主题色 → 底座」可自定义或恢复跟随主题 |
| showBase | Boolean | `false` | 是否显示地图底部底座；默认 `false` 为无底座（功能面板「主题色 → 底座 → 显示底座」切换） |
| regionBorderColor | String | `''` | 地图内部板块分块线颜色（支持 `rgba()` / `#rrggbbaa` 透明度）；留空为默认白色 `rgba(255,255,255,.5)`；功能面板「分块线」可自定义或恢复默认白 |
| liftBorderColor | String | `''` | 悬停浮起板块的描边颜色（与分块线分开控制；支持 `rgba()` / `#rrggbbaa` 透明度）；留空为默认白色 `#ffffff`；功能面板「浮起线」可自定义或恢复默认白 |
| outerBorderWidth | Number | `2.2` | 最外层地图轮廓线 / 边流光粗细（`0.5 ~ 6`）；功能面板「外框线」滑块可调 |
| outerBorderColor | String | `''` | 最外层地图轮廓线 / 边流光颜色（支持 `rgba()` / `#rrggbbaa` 透明度）；留空为默认主题外框线；功能面板「外框线」取色器可自定义或恢复默认 |
| baseOpacity | Number | `1` | 底座整体透明度倍率（`0.1 ~ 1`，与 `baseColor` 自身 alpha 相乘）；功能面板「底座 → 透明」滑块可调 |
| drillableAdcodes | Array \| null | `null` | 可下钻板块 adcode 白名单；`null` 表示不限 |
| drillableLevels | Array \| null | `null` | 可下钻板块 level 白名单（中国地图示例传 `['province', 'city']`：省级 / 地市级可下钻，到区县层停止） |
| regionData | Array | `[]` | 板块数据（用于板块着色）：`[{ adcode?, name?, value?, color?, label?, unit? }]`；按 `adcode` 优先、其次 `name` 匹配板块 |
| regionColorScale | Array \| null | `null` | 板块数值色阶（颜色数组，低→高）；不传时用主题色阶 `c3 → c5 → c7 → c9` |
| mapTexture | String \| Object | `null` | 地图材质贴图：图片 URL，或 `{ url \| image, bounds, opacity, tileSize, repeat, blend }`；`bounds: [minLng, minLat, maxLng, maxLat]` 按真实地理范围对齐 |
| markers | Array | `[]` | 标记点：`{ type: 'dot' \| 'image' \| 'ripple', lng, lat, name, label, color, size, image, duration, group, tipLines, tipHint, payload }` |
| flyLines | Array | `[]` | 轨迹飞线：`{ from, to, color, width, height, speed, tail, phase, payload }`，`from/to` 支持 `[lng,lat]` 或 `{ lng, lat }` |

### 分组 / 图例

- 每个光柱可带 `group`（任意字符串 key）与 `color` / `colorLight`（光柱渐变主色 / 顶部高光色，不传则按 `isNat` 使用主题色阶）。
- `hiddenGroups` 传需要隐藏的 `group` key 数组；未传 `group` 的旧数据继续用 `'national'` / `'provincial'` 控制。
- `stats` 事件返回 `groups: { [key]: count }`，可直接渲染自定义图例（演示页示例为 6 组图例：本科院校 / 高职院校 / 技师学院 / 中职学校 / 产教融合 / 实训基地，点击图例切换显隐）。

> 内部板块分界线默认不启用围墙效果（`innerWall: false`，纯顶面白色分界线）；将 `innerWall` 设为 `true`（或功能面板开启「围墙效果」）后，内部共享边界会向下挤出立体侧壁（裁剪在各自板块内，与外围侧墙同一套受光分档着色）。

### 点位数据格式与坐标定位规则

**光柱 `points` 字段**

| 字段 | 说明 |
| --- | --- |
| `lng` / `lat` | 经度 / 纬度（WGS84 十进制度，经度在前纬度在后）；也支持 `longitude` / `latitude`，缺省按 `0` 处理 |
| `value` | `[lng, lat, progress?]` 坐标与进度数组写法（与 `lng`/`lat` 二选一） |
| `progress` | 进度 0 ~ 100（超出截断），决定柱高与标签百分比；未传按 0 |
| `label` / `short` / `shortName` / `name` | 标签文本依次取 `label → short → shortName → name`；`name` 同时作为悬停标题 |
| `group` | 图例分组 key（与 `hiddenGroups`、`stats.groups` 联动） |
| `color` / `colorLight` | 光柱渐变主色 / 顶部高光色；不传时按 `isNat` 取主题色（`isNat` 也可由 `national: true` 或 `type: '国家级'` 推导） |
| `tipLines` / `tipLine` / `tipHint` | 悬停提示附加行（字符串数组 / 单条）与底部提示语 |
| `payload` | 点击 `select` 事件原样回传（未传回传整个原始对象） |

**坐标投影与定位（光柱在地图上的位置如何计算）**

1. **经纬度 → 世界平面**：取当前地图 GeoJSON 全部板块经纬度包围盒，中心为 `(中心经度, 中心纬度)`；经度按 `cos(中心纬度)` 修正（等距圆柱投影，避免横向拉伸）；统一比例 `k = 116 / max(经度跨度×cos, 纬度跨度)`，映射到世界坐标平面：`x = (lng - 中心经度) × cos × k`，`z = -(lat - 中心纬度) × k`（正北朝屏幕上方）。
2. **世界平面 → 屏幕**：每帧按 `yaw`（绕 Y 轴）/ `pitch`（绕 X 轴）旋转 + 正交投影，再经 `fitView` 自动适配（0.9 宽 / 0.78 高）与缩放 / 平移；光柱落点固定在当前地图顶面高度 `DEPTH = 5.4`（悬停抬升板块时随板块顶面抬高 `lift × 4.2`）。
3. **当前区域过滤**：点投影后必须落在当前地图某个板块多边形内才绘制；下钻到市 / 区县后，区域外的光柱 / 标记 / 扩散点自动过滤；飞线要求两个端点都在区域内。下钻 / 切换地图会按新地图包围盒重新投影。
4. **光柱防重叠散开**：原始距离 `< 4.6` 世界单位（约 27px）的光柱会自动成簇，围绕簇心在各自原所属板块多边形内散开（半径 `2.2 ~ 5.2` 世界单位），绝不跨板块；悬停统计与板块归属仍按原始经纬度计算。因此密集处光柱会偏离经纬度原点，孤立光柱严格位于投影点。
5. **柱高与标签**：世界高度 `= (23 + clamp(progress, 0, 100) × 0.22) × pillarSize`，标签位于柱顶上方 `1.2` 世界单位处并做避让。
6. **标记点 / 扩散点**：同一投影与当前区域过滤，但不做防重叠散开，直接锚定在经纬度投影点。
7. **未传经纬度兜底**：`points` / `markers`（含扩散点 / 图片标记）/ `flyLines` 的坐标缺失、非数字或为 `[0,0]` 时不会丢弃——优先按数据项的 `adcode` / `region` / `name` 匹配当前地图板块，取板块视觉中心并做小范围环形错位（多个无坐标项互不重叠、仍限制在板块内）；匹配不到时按数组序号轮流分配到各板块视觉中心，保证都能正常显示。飞线两端缺失时按序号兜底到不同板块中心。
8. **坐标约定**：所有经纬度均为经度在前、纬度在后（如 `[113.28, 23.13]`）；经度越大越靠右，纬度越大越靠上。

**传参示例**

```js
// 1. 光柱 points
const points = [
  { lng: 113.2806, lat: 23.1252, progress: 88, label: '广州', name: '广州 · 天河',
    group: 'undergrad', color: '#0a6f5d', colorLight: '#37cbae', isNat: true,
    tipLines: ['本科院校 · 任务完成率 88%'], tipHint: '点击查看详情', payload: { id: 1 } },
  { value: [114.0859, 22.547, 72], name: '深圳 · 南山', label: '深圳', group: 'vocational' },
];

// 2. 标记点 / 图片标记 / 扩散点 markers
const markers = [
  { type: 'dot', style: 'pin', lng: 113.28, lat: 23.13, label: '广州', color: '#2f6fe4', size: 14, group: 'undergrad' },
  { type: 'image', style: 'circle', value: [113.554, 22.225], image: '/map3d/markers/campus-badge.svg', size: 36, label: '横琴', group: 'base' },
  { type: 'ripple', style: 'wave', lng: 114.4376, lat: 23.0974, label: '惠州', color: '#2f6fe4', size: 11, duration: 2200, group: 'vocational' },
];

// 3. 轨迹飞线 flyLines（两端都必须在当前地图板块内）
const flyLines = [
  { from: [113.2806, 23.1252], to: [114.0859, 22.547], color: '#0a6f5d', width: 2.2, height: 14, speed: 0.3, tail: 0.24, style: 'comet', group: 'fly-gz' },
  { from: { lng: 113.2806, lat: 23.1252 }, to: { lng: 110.365, lat: 21.2749 }, color: '#7a5af8', style: 'plane' },
];

// 4. 板块数据 regionData + 色阶 regionColorScale
const regionData = [
  { adcode: '440100', name: '广州市', value: 92, label: '任务完成率', unit: '%' },
  { name: '深圳市', value: 86, label: '任务完成率', unit: '%' },
  { name: '佛山市', color: '#2f6fe4' },
];
const regionColorScale = ['#e0f3ff', '#1677ff', '#003a8c'];

// 5. 下钻 path + mapLoader
const drillPath = [{ adcode: '440000', name: '广东省' }];
const loadMapData = async (adcode) => {
  const [geo, outline] = await Promise.all([
    fetch('/map3d/cities/' + adcode + '.json').then((r) => (r.ok ? r.json() : null)),
    fetch('/map3d/outline/' + adcode + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  return geo ? { geo, outline } : null; // null 表示该板块不可下钻
};

// 6. 主题色 palette / 地图渐变 mapGradientColors
const palette = {
  c1: '#f5fbff', c2: '#eaf6ff', c3: '#d7efff', c4: '#bfe4ff', c5: '#a3d8ff',
  c6: '#84ccff', c7: '#6fbdf5', c8: '#5faeee', c9: '#4f9de0',
};
const mapGradientColors = ['#f7d94c', '#2f6fe4']; // 黄 → 蓝；不传则用主题渐变 c4 → 底色 → c7
```

### 材质贴图 / 标记 / 轨迹飞线

**材质贴图 `mapTexture`**

- 传图片 URL 或 `{ url, opacity = 0.5, bounds, tileSize = 60, repeat, blend }`，也可用 `{ image: HTMLImageElement | HTMLCanvasElement }` 直接传已加载图像。
- **按真实地理范围对齐（推荐做「地图专属材质」）**：传 `bounds: [minLng, minLat, maxLng, maxLat]`，贴图四角会按当前地图投影映射到对应经纬度位置；贴图随地图旋转 / 缩放 / 平移同步变换，多级下钻（省 → 市 → 区县）时自动裁取对应地理范围，不会错位。
- **平铺模式**：不传 `bounds` 时按 `tileSize`（地图世界坐标单位）重复平铺，适合通用纹理。
- 可选 `blend`（如 `'screen'` 让夜间灯光在黑底处透明叠加、`'overlay'` 等 canvas blend mode）；`opacity` 控制叠加强度；`repeat:false` 不平铺。

**标记 `markers`**

| 字段 | 说明 |
| --- | --- |
| type | `'dot'` 普通标记点 \| `'image'` 图片标记 \| `'ripple'` 扩散点 |
| style | 每类 3 种样式：`dot`: `'halo'` 光环圆点（默认）/ `'pin'` 图钉 / `'ring'` 准星圆环；`image`: `'plain'` 原图（默认）/ `'circle'` 圆形徽章 / `'square'` 圆角方框徽章；`ripple`: `'wave'` 三层波纹（默认）/ `'radar'` 雷达扫描扇形 / `'pulse'` 脉冲光晕 |
| lng / lat | 经纬度（也可用 `value: [lng, lat]`） |
| label | 标记旁文字（带描边） |
| color | 点 / 扩散点颜色；图片标记可忽略 |
| size | 普通点：直径 px；图片标记：高度 px（或 `[w, h]`）；扩散点：扩散最大半径（世界坐标单位，默认 9） |
| image | 图片标记的图片 URL |
| duration | 扩散点单次扩散周期 ms（默认 2200） |
| group | 可选分组 key，与 `hiddenGroups` 图例联动 |
| name / tipLines / tipHint / payload | 悬停提示与点击 `select` 回传数据 |

标记与光柱一样只保留落在当前地图板块内的项（下钻自动过滤）；悬停有 tooltip，点击触发 `select`。

**轨迹飞线 `flyLines`**

- `from` / `to` 支持 `[lng, lat]` 或 `{ lng, lat }`；两端都在当前地图板块内才绘制（下钻后只保留区域内的航线）。
- 绘制为 3D 抛物线弧（高度 `height`，不传按距离自动取 8 ~ 32 世界单位），弧上有一颗流光沿 `speed` 循环飞行，带渐变拖尾与头部光晕；`phase` 错开多条线的动画相位，`tail` 为拖尾长度占比（默认 0.24），`width` 调线宽，`color` 调颜色。
- `style` 可单独覆盖全局 `flyLineStyle`：`'comet'` 流星（渐变拖尾 + 头部光晕）/ `'dash'` 虚线（沿弧线流动的虚线段 + 箭头）/ `'pulse'` 光点（加亮弧线 + 多颗流动光珠）/ `'plane'` 飞机（虚线航线 + 白色飞机图标沿弧线飞行，机头朝向切线方向 + 尾迹）/ `'double'` 双向流星（两颗流光沿弧线反向循环飞行）。

### 图层显隐 / 样式 / 出场时间轴

**景深与尺寸**

- 背景样式与环形样式均按地面相机深度做景深衰减（远侧透明度降低、尺寸随透视缩小），近亮远暗但远侧仍保持清晰可见（透明度不低于 0.32；脉冲远侧不低于 0.48）；
- 所有背景样式（静态网格 / 蜂窝 / 星点 / 脉冲 / 波纹）在外围 34% 范围做平滑边缘羽化（脉冲为径向渐变羽化遮罩），缩小 / 拖远时不会出现生硬边界；
- `decorSize` 统一缩放全部背景样式与环形样式（0.4 ~ 10，默认 1）；`markerSize` / `rippleSize` / `pillarSize` / `flyLineSize` / `edgeGlowSize` / `textSize` 分别控制标记点、扩散点、柱状图、轨迹飞线、边界流光与地图文字大小（默认 1），运行期调节下一帧生效。
- 旋转环形样式（`rotate`）与科技罗盘共用同一基准半径 `CR`（刻度环对齐外环，弧段环约 0.86 倍），并按贴图有效像素包围盒自动居中，旋转时不偏心、不失真。

**图层控制（均可在运行期切换，无需重建地图）**

- `showBackground`：背景粒子；`showHex`：动态背景（蜂窝 / 星点 / 脉冲 / 波纹）显隐；`staticBackgroundStyle`：静态背景（网格）；`showCompass`：环形样式；`showEdgeGlow` + `edgeGlowStyle`：地图边流光。
- `showPillars`：柱状图（光柱与标签）；`showText`：地图文字（板块名称 / 标记文字 / 光柱标签）；`showTooltip`：悬停提示框；`liftOnHover`：悬停时板块抬升浮起；`markers` / `flyLines` 通过传入空数组或过滤数组控制（演示页提供标记点 / 图片标记 / 扩散点 / 飞线开关）；`mapTexture: null` 关闭材质贴图。

**样式一览**

| 元素 | 样式 |
| --- | --- |
| 光柱 `pillarStyle` | `beam` 光束（默认，参照 shuanggao-platform 原版：先画落点光斑、光束后画覆盖中心圆点）\| `stardust` 星尘光柱（细亮白芯 + 底部承接圆环与小涟漪 + 动态上升星尘粒子，无外层阴影/光幕，光柱覆盖圆点）\| `cone` 光锥（原尖锥：更修长立体圆锥：椭圆底面 + 锥面明暗渐变 + 高光 + 底部圆点与小涟漪，无霓虹描边/中轴光/流光动画，不随悬停缩放） |
| 边流光 `edgeGlowStyle` | `flow` 巡游流光 \| `breath` 呼吸光晕 \| `dash` 流动虚线 \| `none` 无 |
| 静态背景 `staticBackgroundStyle` | `grid` 网格（纯网格线）\| `dotGrid` 点阵网格（网格线 + 交点十字 + 规则点阵）\| `none` 无 |
| 动态背景 `backgroundStyle` | `hex` 蜂窝 \| `dots` 星点阵（高密度）\| `pulse` 脉冲（径向渐变平滑光带）\| `rings` 同心波纹（慢速）\| `none` 无 |
| 环形 `compassStyle` | `hud` HUD 环形分段科技罗盘（参考 HUD 环形图：主环分段粗弧 + 反向副弧 + 点阵弧 + 刻度弧 + 虚线环 + 轨道亮弧 + 四向发光渐变箭头（N/E/S/W 各一，与环形留出间距）+ 无底纯文字 N/E/S/W 方位标识（字号加大），外置于地图圈避免遮挡）\| `rotate` 旋转光环（ThreeMaps rotationBorder1+2 双环）\| `none` 无 |
| 标记点 `markerStyle` | `dot` 光点 \| `pin` 图钉 \| `image` 图片标记（图片标记属于标记点样式之一）；逐项 `style`（dot halo/pin/ring、image plain/circle/square）仍可在 `markerStyle` 为空时生效 |
| 扩散点 `rippleStyle` | `wave` 波纹 \| `radar` 雷达（逐项 `style` 在 `rippleStyle` 为空时生效） |
| 飞线 `flyLineStyle` | `comet` 流星 \| `dash` 虚线箭头 \| `pulse` 光点 \| `plane` 飞机 \| `double` 双向流星；单条 `flyLines[].style` 可覆盖 |
| 材质 `mapTexture` | 按 `bounds` 对齐的地图专属图片（如广东卫星 / 高程 / 夜景），或 `tileSize` 平铺纹理 |

**分层出场时间轴（先地图，后其它图层；默认 `mapRevealInstant: false` 严格串行）**

1. **地图淡入（560ms）→ 静态背景展开淡入 → 环形样式（罗盘）缩放 / 旋转收束**；
2. **板块文字与光柱依次生长**；
3. **标记点 / 扩散点弹出 → 光柱标签弹出 → 轨迹飞线绘制**；
4. **最后动态背景淡入**。

> 功能面板「快速入场」（`mapRevealInstant: true`）会跳过前奏：地图 / 背景 / 罗盘立即呈现，光柱 / 标签 / 飞线快速依次出场；「纯地图快入场」（`mapOnlyInstant: true`）仅地图本体立即出现（不淡入），其余图层仍按以上顺序依次入场。


1. `0 → 560ms`：地图（顶面 / 侧墙 / 材质 / 边流光）淡入并完成缩放过渡，背景粒子 / 蜂窝 / 指南针同步渐显；
2. `620ms` 起：光柱逐个生长（间隔 20ms，单个 460ms），同时板块名称渐显；
3. `700ms` 起：标记（普通点 / 图片标记 / 扩散点）逐个弹出（间隔 70ms，单个 420ms）；
4. `1080ms` 起：光柱 DOM 标签逐个弹出（间隔 34ms，单个 300ms）；
5. `1180ms` 起：轨迹飞线逐条绘制并开始流动（间隔 90ms，单条 540ms）。
- 下钻 / 切换地图 / 重置数据会重新播放整套时间轴；运行期切换标记或飞线（`refreshPois` / `refreshFlyLines`）只重播对应图层的出场动画，不影响地图与光柱。

### 板块数据着色（`regionData`）

- 传入 `regionData: [{ adcode?, name?, value?, color?, label?, unit? }]` 即可让不同板块按数据显示不同颜色：
  - 有 `value` 时按全部数值的 min ~ max 归一化映射色阶（默认使用当前主题色阶 `c3 → c5 → c7 → c9`，也可用 `regionColorScale: ['#e0f3ff', '#1677ff', '#003a8c']` 自定义多段渐变）；
  - 直接传 `color` 可指定固定颜色；`color` 优先于 `value`；
  - 匹配优先级：`adcode` → `name`（原始板块名）→ 板块显示名；未匹配的板块保持原底色。
- 悬停板块时，若该板块有数据，tooltip 会追加一行 `${label || '数值'}：${value}${unit || ''}`。
- 板块着色开启时，材质贴图会自动降到较低透明度，保证色块清晰可见；抬升板块顶面同步使用对应板块色。
- 运行期修改 `regionData` / `regionColorScale` 只调用 `refreshRegions()` 立即重绘，不会重建地图或重播动画。

### 配色 / 主题

- 未传 `palette`：从组件根节点计算样式读取 `--td-brand-color-1..9`（宿主可定义在 `:root` 或任意祖先上），缺失的键回退到默认青绿。
- 传 `palette`：直接覆盖色阶，内置 `BRAND_PALETTES.techBlue`（科技浅蓝）/ `BRAND_PALETTES.partyRed`（党中央红），另保留 `jade`（青绿）/ `danxia`（丹霞红）兼容旧配置。
- 组件内提示框 / 标签 / 背景等 DOM 样式同样使用 `var(--td-brand-color-*, 兜底)`，宿主切换主题后调用 `refreshPalette()`（或切换 `palette` prop）即可立即重绘。

## 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| update:path | `path: Array` | 点击可下钻板块时追加层级（配合 `.sync` / `v-model:path`） |
| drill | `{ adcode, name }` | 下钻到下一级地图 |
| select | `payload` | 点击光柱 / 标记点 / 图片标记 / 扩散点 / 标签，回传对应 `payload` |
| stats | `{ total, national, provincial, groups }` | 当前地图内光柱分组统计（`groups` 为各 `group` 数量，可驱动图例计数） |
| zoom-change | `percent: Number` | 缩放百分比变化（0 ~ 600） |
| export | `{ format, filename, scale?, size, sheets? }` | 导出成功后触发（png / xlsx / json） |

## 实例方法

| 方法 | 说明 |
| --- | --- |
| `resetView()` | 回到默认视角与位置（`yaw=0, pitch=0.92, zoom=100%`） |
| `setZoomPercent(pct)` | 设置缩放百分比（0 ~ 600，100% 为默认适配大小） |
| `setViewAngle(options)` | 设置地图视角角度：`{ pitch?: 0.22 ~ 1.42 (俯仰), yaw?: rad (水平旋转) }` |
| `getViewAngle()` | 获取当前地图视角角度 `{ pitch, yaw }` |
| `refreshPalette()` | 主题 Token 变化后手动刷新配色 |
| `refresh()` | 刷新：重置视角与缩放，并按当前所有开关 / 样式重播整套分层出场动画（地图 → 背景 → 光柱 → 标记 → 飞线），不会重置任何外部状态 / 按钮 |
| `exportPng(options)` | 导出当前地图视图为 PNG 图片：`{ filename, scale (0.5 ~ 4 清晰度倍率), background }`；返回 `Blob` 并自动触发下载 |
| `exportExcel(options)` | 导出 Excel (`.xlsx`) 工作簿（纯 JS 生成，无第三方依赖）：`{ filename, sheets, data }`；`sheets` 可选 `pillars` 光柱 / `markers` 标记点 / `ripples` 扩散点 / `flyLines` 轨迹飞线 / `regions` 板块数据 / `styles` 样式配置，每项一个工作表 |
| `parseExcel(buffer)` | 解析 Excel (`.xlsx`) 为地图数据快照（支持 STORE / DEFLATE 压缩，纯 JS + 浏览器原生解压），返回结构与 JSON 导出一致，供导入使用 |
| `exportTemplate(options)` | 下载导入模板：`{ format: 'xlsx' | 'json', filename }`；Excel 模板包含 6 个数据工作表表头 / 示例行及「填写说明」工作表（逐字段必填与格式说明），JSON 模板含 `_说明` 字段与数据快照示例；导入弹窗内也有「查看模板填写说明」折叠说明 |

| `exportJson(options)` | 导出当前地图数据快照（下钻路径、光柱、标记点、扩散点、飞线、板块数据与样式配置）为 JSON：`{ filename }` |
| `openExport()` | 向外抛出 `export-request` 事件，由页面接管自定义导出弹窗 |

## 交互

| 操作 | 行为 |
| --- | --- |
| 左键拖动 | 平移地图（`rotateMode=true` 时旋转视角） |
| 右键 / Shift + 左键拖动 | 旋转视角（yaw / pitch，俯仰限制 0.22 ~ 1.42 rad） |
| 滚轮 | 缩放 ±10% |
| Shift + 方向键 | 旋转视角（← / → 水平旋转，↑ / ↓ 俯仰；画布聚焦时生效） |
| 点击光柱 / 标签 | 触发 `select` |
| 点击可下钻板块 | 先经 `mapLoader` 校验下一级数据存在，再触发 `update:path` + `drill` |
| 悬停板块 / 光柱 | 板块抬升 + 详情 tooltip（板块内光柱多时自动分列、超多截断） |

## 纯 JS 引擎（非 Vue 宿主）

```js
import { createRegionMap3D } from '@graph/map-3d/core';

const engine = createRegionMap3D({
  props: { path: [{ adcode: '620000', name: '甘肃省' }], mapLoader, points, palette: null },
  handlers: {
    'update:path': (p) => {},
    select: (payload) => {},
    drill: (target) => {},
    stats: (s) => {},
    'zoom-change': (pct) => {},
    loading: (bool) => {},       // 可选：loading 遮罩状态
    tip: (tip) => {},            // 可选：tooltip 状态 { show, x, y, title, lines, hint, items }
    resize: ({ w, h }) => {}     // 可选：面板尺寸变化
  }
});

await engine.mount(rootEl, canvasEl, labelLayerEl);
engine.setOptions({ points: nextPoints, hiddenGroups: ['national'] });
await engine.rebuild();          // 重建地图 / 光柱 / 标签
engine.setOptions({ points: nextPoints }); // 仅刷新光柱数据时同样 rebuild（同 adcode 复用几何，建议宿主缓存 mapLoader 结果）
engine.refreshMarkers();         // hiddenGroups / showPillars 变化，仅更新光柱与标签层
engine.refreshPois();            // markers 变化，仅重建标记层（不重建地图）
engine.refreshFlyLines();        // flyLines 变化，仅重建轨迹飞线（不重建地图）
engine.readPalette();            // 主题变化后重读配色
engine.setOptions({ markers, flyLines, mapTexture: { url, opacity: 0.55, tileSize: 56 } });
await engine.rebuild();          // markers / flyLines 变更后重建；仅 mapTexture 变化时 setOptions 即刻生效（下一帧重绘）
engine.resetView();
engine.replay();                // 刷新：按当前开关 / 样式重播整套出场动画（保留状态）
engine.setZoomPercent(120);
engine.unmount();
```

## 演示

- `/#/map-3d`：广东省示例（`MapDemo.vue` 默认数据集 `guangdong`）；`/#/map-3d/china`：中国地图示例（路由 props `{ dataset: 'china' }`，全国 34 省级行政区，6 大区域图例，支持 **省 → 市** 两级下钻：点击省级板块进入该省地市地图，点击地市进入该市区县地图，区县层不再下钻）；`/#/map-3d/bigdata`：大数据压测示例（`dataset: 'bigdata'`，广东省地图上加载 1000 个测试数据点，6 个颜色分组均匀分布，用于验证大数据量光柱 / 图例筛选性能）。`/#/map-3d/screen`：数据大屏示例（`MapScreen.vue`，1:1 复刻「广东省数据可视化平台」：深色科技风大屏、左右 8 个 SVG 图表面板、顶部 KPI、中心 3D 广东省地图与城市数据标签 / 扩散点 / 板块着色、底部标签）。`/#/map-3d/board`：双高院校地图案例（`MapBoard.vue`，参考双高平台管理端 `/#/admin/board`：整页铺满 3D 甘肃省地图、左下当前区域、右下工具栏与图例、右侧双高院校清单、点击光柱 / 清单查看上报详情，支持 甘肃省 → 市州 → 区县 三级下钻与青绿 / 丹霞红主题切换，数据来自 `public/map3d/{provinces,cities,counties,outline}`）。
- 演示地图数据位于 `apps/playground/public/map3d/`（`china.json`、`provinces/*.json` 各省地市地图、`cities/*.json` 各市区县地图、`counties/*.json` 广东区县单边界、`outline/*.json` 轮廓；全国省 / 市数据已简化为 4 位小数、约 10.6MB），真实材质贴图在 `textures/`、图片标记在 `markers/`，
  `mapLoader` 按 adcode 读取对应 JSON；换省份只需替换数据源与 `mapLoader`。
  - 中国地图示例数据：`china.json`（DataV 全国省级行政区 GeoJSON）+ `outline/100000.json`；中国材质贴图为 NASA GIBS 按中国经纬度范围 `[73.502355, 3.39716187, 135.09567, 53.563269]` 对齐的 `china-satellite.jpg` / `china-relief.jpg` / `china-night.jpg`。
  - 广东真实材质贴图来自 NASA GIBS（公开影像数据，1024×782，按广东经纬度范围 `[109.654937, 20.211718, 117.192935, 25.516771]` 1:1 对齐，放在 `public/map3d/textures/`）：`BlueMarble_ShadedRelief_Bathymetry`（卫星地貌）、`ASTER_GDEM_Color_Shaded_Relief`（高程晕渲）、`VIIRS_CityLights_2012`（夜间灯光，`blend: 'screen'`）。
- 演示页默认所有功能开关关闭、材质为「无贴图」（仅展示基础 3D 地图）；打开需要的按钮后点右上角「刷新」即可重播整套效果。
- 演示页底部居中悬浮「功能开关」按钮打开弹窗功能面板（已移除页面顶部标题栏），以分类卡片收纳全部按钮：图层（柱状图 / 标记点 / 扩散点 / 轨迹飞线 / 板块着色 / 板块色阶自定义：4 档颜色可调或跟随主题）、交互（提示框 / 地图浮起 / 图例）、静态背景（网格 / 点阵网格 / 无）、动态背景（蜂窝 / 星点 / 脉冲 / 波纹 / 无）、环形样式（科技罗盘 / 旋转光环 / 无）、标记点样式（光点 / 图钉 / 图片标记）、扩散点样式（波纹 / 雷达）、光柱样式（光束 / 星尘光柱 / 光锥 / 柱状图文字标签：胶囊 / 科技 / 气泡，按分组颜色区分）、飞线样式（流星 / 虚线 / 光点 / 飞机 / 双向流星）、边流光样式（流光 / 呼吸 / 虚线 / 无）、尺寸（统一大小 / 标记点大小 / 扩散点大小）、文字（板块文字 / 柱状图文字 / 标记文字 / 扩散点文字 / 文字颜色 / 描边颜色 / 描边跟随主题）、材质贴图（卫星地貌 / 高程晕渲 / 夜间灯光 / 无贴图）、主题色（科技浅蓝 / 党中央红 / 青绿 / 自定义主色：选主色自动生成整组明暗色阶；透明度滑块 10%~100% 使主题色带透明度并作用于地图面色 / 侧墙 / 悬停 / 阴影 / 背景（工具栏、当前区域文案等界面样式保持不透明）；底座颜色可自定义（留空跟随主题深色）；右上角工具栏可切换是否跟随主题色），每个可视图层卡片均带「大小」滑块：背景与环形统一大小、标记点大小、扩散点大小（标签直接叫「大小」）、柱状图大小、轨迹飞线大小、边流光大小、地图文字大小；文字显隐与样式分别跟随对应卡片（板块文字 / 标记文字 / 扩散点文字均支持「纯文字 / 胶囊 / 科技」三种样式，柱状图文字支持「胶囊 / 科技 / 气泡」），板块文字与文字颜色放在「图层与板块文字」卡片；左下角「当前区域」文字支持显隐、大小（0.5 ~ 3×）与颜色控制，颜色留空时默认跟随主题色，可选色后动态生效；底部提供关闭与刷新重播；右上角为缩放、平移 / 旋转分段切换、聚焦、复位、刷新、导出、导入、全屏（导出与导入为独立按钮）；导出弹窗参考径向关系图谱：左侧勾选导出内容（光柱 / 标记点 / 扩散点 / 轨迹飞线 / 板块数据 / 样式配置），右侧选择格式（PNG 图片 / Excel 表格 / JSON 数据）与清晰度；导入弹窗支持 JSON 数据快照与 Excel (.xlsx) 工作簿（可还原数据与样式），并提供「下载 Excel 模板 / 下载 JSON 模板」按钮，地图卡片支持浏览器全屏（按当前开关与样式重播整套出场动画，不重置按钮状态）。右下角图例除 6 组柱状图分组外，标记点 / 扩散点 / 轨迹飞线也各自按 6 个颜色分组（广东：本科院校 / 高职院校 / 技师学院 / 中职学校 / 产教融合 / 实训基地；中国：华北 / 东北 / 华东 / 华中 / 华南 / 西部），数据项通过 `group` + `color` 分组着色，图例图标随分组颜色与当前样式变化，点击任意图例项即可单独切换该分组显隐；演示数据为每类各写了 6 组测试（光柱 / 标记点 / 扩散点 / 轨迹飞线均覆盖 6 组）。演示标记同时展示了 halo / pin / ring、wave / radar / pulse、plain / circle / square 多种样式。
- 左下角当前区域为「胶囊副标题 + 大号渐变区域名」（参照项目样式）；右下角图例图标与地图光柱一致（渐变光柱 + 底部着落光斑），右上角「功能 / API」可查看 Props / 事件 / 方法。
