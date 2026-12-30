<template>
  <div ref="root" class="c3-root">
    <div class="c3-bg" aria-hidden="true" />
    <canvas ref="canvas" class="c3-canvas" />
    <div ref="labelLayer" class="c3-labels" />
    <div v-if="showLoading && loading" class="c3-loading"><span class="c3-loading-spin" aria-hidden="true" /><span>加载 3D 地图…</span></div>
    <div v-if="tip.show" ref="tipEl" class="c3-tip" :class="{ 'c3-tip--wide': tip.items && tip.items.length, 'c3-tip--cols3': tipCols === 3 }" :style="tipStyle">
      <b class="c3-tip-title">{{ tip.title }}</b>
      <div v-for="(l, i) in tip.lines" :key="i">{{ l }}</div>
      <div v-if="tip.items && tip.items.length" class="c3-tip-list" :class="{ 'is-cols': tipCols === 2, 'is-3cols': tipCols === 3 }">
        <template v-for="(it, i) in tipShownItems">
          <div v-if="it.more" :key="'more' + i" class="c3-tip-more">另有 {{ it.rest }} 个光柱（共 {{ tip.items.length }} 个），点击下钻查看全部</div>
          <div v-else :key="'item' + i" class="c3-tip-item">
            <span class="c3-tip-item-h">
              <i class="c3-tip-dot" :class="{ 'is-nat': it.isNat && !it.color }" :style="it.color ? { background: it.color } : null" />
              <b>{{ it.title }}</b>
              <em>{{ it.progress }}%</em>
            </span>
            <span v-if="it.sub" class="c3-tip-item-sub">{{ it.sub }}</span>
          </div>
        </template>
      </div>
      <span v-if="tip.hint" class="c3-tip-hint">{{ tip.hint }}</span>
    </div>
  </div>
</template>

<script>
import { createRegionMap3D } from '@graph/map-3d/core';

/**
 * 通用动态 3D 地图组件（软件 3D 渲染器，Canvas 2D，无需 WebGL）
 * - 数据驱动：支持任意省份 / 市州 / 区县地图与多级下钻，不绑定任何具体地区
 * - 用法（Vue 2）：
 *   <region-map-3d v-model:path="path" :map-loader="loadMapData" :points="markers" @select="onSelect" />
 *   path: [{ adcode: '620000', name: '甘肃省' }]  // 下钻栈，最后一项为当前地图
 *   mapLoader(adcode) => Promise<{ geo: FeatureCollection, outline?: FeatureCollection } | null>
 *   points: [{ lng, lat, progress, label, name, isNat, tipLines, tipHint, payload }]
 * - 视觉：真实立体几何（顶面 + 挤出侧墙），鼠标 360° 旋转 / 滚轮缩放 / 右键平移
 * - 配色：默认读取 --td-brand-color-1..9（组件内 CSS 提供青绿兜底），也可用 palette 传入 { c1..c9 }
 */
export default {
  name: 'RegionMap3D',
  props: {
    /** 下钻路径栈，最后一项为当前地图 */
    path: { type: Array, default: () => [] },
    /** 地图数据加载器：(adcode) => Promise<{ geo, outline? } | null>；返回 null 表示该区域不可下钻 */
    mapLoader: { type: Function, required: true },
    /** 光柱数据 */
    points: { type: Array, default: () => [] },
    /** 是否显示板块名称（省 / 市 / 区县） */
    showRegionLabels: { type: Boolean, default: true },
    /** 板块名称格式化（默认自动精简自治州 / 自治县名称） */
    nameFormatter: { type: Function, default: null },
    /** 院校统计单位名（用于悬停提示） */
    markerUnitName: { type: String, default: '双高院校' },
    /** 旋转模式：开启后左键拖动 = 旋转视角（默认左键拖动 = 平移地图；右键 / Shift 始终可旋转） */
    rotateMode: { type: Boolean, default: false },
    /** 需要隐藏的光柱分组：'national'（国双高）/ 'provincial'（省双高） */
    hiddenGroups: { type: Array, default: () => [] },
    /** 是否显示地图加载 loading 遮罩（默认不显示） */
    showLoading: { type: Boolean, default: false },
    /** 聚焦模式：鼠标移入某个板块时，只显示当前板块的光柱 / 标记 / 扩散点 / 飞线 / 标签，其它板块淡出并隐藏这些内容（独立于 liftOnHover） */
    hoverFocus: { type: Boolean, default: false },
    /** 是否显示柱状图（光柱及其标签；不影响标记 / 飞线） */
    showPillars: { type: Boolean, default: true },
    /** 地图文字总开关（所有文字：板块名称 + 柱状图标签 + 标记文字 + 扩散点文字） */
    showText: { type: Boolean, default: true },
    /** 是否显示柱状图（光柱）的 DOM 标签文字 */
    showPillarLabels: { type: Boolean, default: true },
    /** 是否显示标记点 / 图片标记文字 */
    showMarkerLabels: { type: Boolean, default: true },
    /** 是否显示扩散点文字 */
    showRippleLabels: { type: Boolean, default: true },
    /** 是否显示悬停提示 tooltip（关闭后悬停不弹提示，但仍可点击） */
    showTooltip: { type: Boolean, default: true },
    /** 悬停板块时是否抬升浮起（关闭后板块保持贴地） */
    liftOnHover: { type: Boolean, default: true },
    /** 是否显示背景粒子（3D 网格背景由 staticBackgroundStyle 控制） */
    showBackground: { type: Boolean, default: true },
    /** 是否显示蜂窝背景 */
    showHex: { type: Boolean, default: true },
    /** 是否显示指南针 / 轨道 */
    showCompass: { type: Boolean, default: true },
    /** 是否显示地图周边流光 / 边线动效 */
    showEdgeGlow: { type: Boolean, default: true },
    /** 场景特效开关（与地图同一 3D 空间，随旋转 / 倾斜 / 缩放同步）：下雨 */
    sceneRain: { type: Boolean, default: false },
    /** 场景特效：下雪 */
    sceneSnow: { type: Boolean, default: false },
    /** 场景特效：刮风（地图上方的流动风带） */
    sceneWind: { type: Boolean, default: false },
    /** 场景特效：太阳（世界空间固定方位的 3D 高空太阳） */
    sceneSun: { type: Boolean, default: false },
    /** 场景特效：多云（世界空间高处的 3D 云团，缓慢飘移） */
    sceneCloud: { type: Boolean, default: false },
    /** 场景特效：科技数字（环绕地图的 3D 全息数字流） */
    sceneTech: { type: Boolean, default: false },
    /** 场景特效：上升粒子（从地图顶面升起的发光粒子） */
    sceneParticles: { type: Boolean, default: false },
    /** 光柱样式：'beam' 光束 | 'stardust' 星尘光柱 | 'cone' 光锥 */
    pillarStyle: { type: String, default: 'beam' },
    /** 柱状图文字标签样式：'pill' 胶囊 | 'tech' 科技框 | 'pointer' 气泡（标签颜色按分组颜色区分） */
    pillarLabelStyle: { type: String, default: 'pill' },

    /** 柱状图文字标签主色（留空跟随数据分组颜色） */
    pillarLabelColor: { type: String, default: '' },
    /** 柱状图文字标签浅色（留空由主色自动推导） */
    pillarLabelLight: { type: String, default: '' },    /** 板块名称文字样式：'plain' 纯文字 | 'pill' 胶囊 | 'tech' 科技框 */
    regionLabelStyle: { type: String, default: 'plain' },
    /** 标记点 / 图片标记文字样式：'plain' 纯文字 | 'pill' 胶囊 | 'tech' 科技框 */
    markerLabelStyle: { type: String, default: 'plain' },
    /** 扩散点文字样式：'plain' 纯文字 | 'pill' 胶囊 | 'tech' 科技框 */
    rippleLabelStyle: { type: String, default: 'plain' },
    /** 轨迹飞线默认样式：'comet' 流星 | 'dash' 虚线 | 'pulse' 光点（单条线可用 line.style 覆盖） */
    flyLineStyle: { type: String, default: 'comet' },
    /** 标记点样式（非扩散点统一生效）：'dot' 光点 | 'pin' 图钉 | 'image' 图片标记；空字符串时按数据项自身 style */
    markerStyle: { type: String, default: '' },
    /** 扩散点样式：'wave' 波纹 | 'radar' 雷达；空字符串时按数据项自身 style */
    rippleStyle: { type: String, default: '' },
    /** 标记点大小倍率（默认 1；作用于光点 / 图钉 / 图片标记） */
    markerSize: { type: Number, default: 1 },
    /** 扩散点大小倍率（默认 1；作用于波纹 / 雷达 / 脉冲扩散半径与中心点） */
    rippleSize: { type: Number, default: 1 },
    /** 柱状图大小倍率（默认 1；作用于光柱高度与落点尺寸） */
    pillarSize: { type: Number, default: 1 },
    /** 轨迹飞线大小倍率（默认 1；作用于飞线弧高 / 线宽 / 图标 / 光晕） */
    flyLineSize: { type: Number, default: 1 },
    /** 边界流光大小倍率（默认 1；作用于流光宽度与头部光晕） */
    edgeGlowSize: { type: Number, default: 1 },
    /** 地图文字大小倍率（默认 1；作用于板块 / 柱状图 / 标记 / 扩散点文字） */
    textSize: { type: Number, default: 1 },
    /** 地图文字颜色（板块名称 + 标记文字；默认 #ffffff） */
    textColor: { type: String, default: '#ffffff' },
    /** 地图文字描边颜色（留空时使用主题色 c9） */
    textStrokeColor: { type: String, default: '' },
    /** 地图边流光样式：'flow' 流光 | 'breath' 呼吸 | 'dash' 虚线 | 'none' 无 */
    edgeGlowStyle: { type: String, default: 'flow' },
    /** 动态背景样式：'hex' 蜂窝 | 'dots' 星点 | 'pulse' 脉冲（平滑光带加速扩散，无线条）| 'rings' 波纹 | 'none' 无 */
    backgroundStyle: { type: String, default: 'hex' },
    /** 静态背景样式（独立于动态背景，可与动态背景同时显示）：'grid' 网格（纯网格线）| 'dotGrid' 点阵网格（网格线 + 交点十字 + 规则点阵，参考 ThreeMaps Grid.js）| 'none' 无 */
    staticBackgroundStyle: { type: String, default: 'none' },
    /** 环形样式（原 compassStyle）：'hud' 科技罗盘（HUD 环形分段科技罗盘：四向发光箭头 + 纯文字 N/E/S/W）| 'rotate' 旋转光环（三图 rotationBorder1+2 双环）| 'none' 无 */
    compassStyle: { type: String, default: 'hud' },
    /** 旋转环形贴图（参考 ThreeMaps rotationBorder1/2）：{ border1, border2 } */
    ringTextures: { type: Object, default: null },
    /** 背景样式与环形样式统一大小倍率（默认 1；0.4 ~ 10，同时控制全部背景 / 环形样式） */
    decorSize: { type: Number, default: 1 },

    /** 静态背景独立大小倍率（默认 null = 回退 decorSize；与动态背景分开控制） */
    staticBgSize: { type: Number, default: null },
    /** 动态背景独立大小倍率（默认 null = 回退 decorSize；与静态背景分开控制） */
    dynamicBgSize: { type: Number, default: null },
    /** 默认地图俯仰角（0.22 ~ 1.42 rad，默认 0.92；下钻 / 重置时使用） */
    defaultPitch: { type: Number, default: 0.92 },
    /** 默认地图水平旋转角（rad，默认 0；下钻 / 重置时使用） */
    defaultYaw: { type: Number, default: 0 },    /** 可下钻的板块 adcode 白名单（null = 全部可下钻；如中国地图仅开放广东省下钻） */
    drillableAdcodes: { type: Array, default: null },
    /** 可下钻的板块 level 白名单（如 ['province','city'] 仅省级 / 地市级可下钻；null = 不限） */
    drillableLevels: { type: Array, default: null },
    /** 板块数据（用于板块着色）：[{ adcode?, name?, value?, color?, label?, unit? }] */
    regionData: { type: Array, default: () => [] },
    /** 板块数值色阶（颜色数组，按 value 最小值→最大值渐变；不传时使用主题色阶 c3→c5→c7→c9） */
    regionColorScale: { type: Array, default: null },
    /** 地图顶面渐变色（主题色 c4 → 底色 → c7）；false 为单色底色 */
    mapGradient: { type: Boolean, default: true },
    /** 自定义地图顶面渐变色组（如 ['#f7d94c', '#2f6fe4'] 黄→蓝）；不传时使用主题渐变色 */
    mapGradientColors: { type: Array, default: null },
    /** 内部板块分界线围墙效果（分界线向下挤出立体侧壁）；默认 false 为纯顶面分界线 */
    innerWall: { type: Boolean, default: false },
    /** 地图底部深色底座颜色（支持 rgba / #rrggbbaa 透明度）；留空根据主题深色自动推导 */
    baseColor: { type: String, default: '' },
    /** 是否显示地图底部底座；默认 false 为无底座 */
    showBase: { type: Boolean, default: false },
    /** 底座整体透明度倍率（0 ~ 1，默认 1；与 baseColor 自身 alpha 相乘） */
    baseOpacity: { type: Number, default: 1 },
    /** 快速入场：true 跳过地图 / 背景 / 罗盘前奏立即呈现并快速依次弹出光柱 / 标签 / 飞线；默认 false */
    mapRevealInstant: { type: Boolean, default: false },
    /** 纯地图快入场：true 仅地图本体立即出现（不淡入），其余图层仍按顺序依次入场；默认 false */
    mapOnlyInstant: { type: Boolean, default: false },
    /** 地图内部板块分块线颜色（支持 rgba / #rrggbbaa 透明度）；留空为默认白色 rgba(255,255,255,.5) */
    regionBorderColor: { type: String, default: '' },
    /** 悬停浮起板块的描边颜色（支持 rgba / #rrggbbaa 透明度）；留空为默认白色 #ffffff */
    liftBorderColor: { type: String, default: '' },
    /** 最外层地图轮廓线 / 边流光粗细（默认 2.2，范围 0.5 ~ 6） */
    outerBorderWidth: { type: Number, default: 2.2 },
    /** 最外层地图轮廓线 / 边流光颜色（支持 rgba / #rrggbbaa 透明度）；留空为默认主题外框线 */
    outerBorderColor: { type: String, default: '' },
    /** 主题色阶覆盖 { c1..c9 }；不传时读取 CSS 变量 --td-brand-color-1..9 */
    palette: { type: Object, default: null },
    /** 地图材质贴图：图片 URL，或 { url | image, opacity, tileSize, repeat, blend } */
    mapTexture: { type: [String, Object], default: null },
    /** 标记点：{ type: 'dot' | 'image' | 'ripple', lng, lat, label, color, size, image, group, tipLines, tipHint, payload } */
    markers: { type: Array, default: () => [] },
    /** 轨迹飞线：{ from, to, color, width, height, speed, tail, phase, payload }；from/to 支持 [lng, lat] 或 { lng, lat } */
    flyLines: { type: Array, default: () => [] }
  },
  data() {
    return {
      loading: false,
      tip: { show: false, x: 0, y: 0, title: '', lines: [], hint: '', items: [] },
      tipBox: { w: 0, h: 0 },
      panelSize: { w: 0, h: 0 }
    };
  },
  computed: {
    curAdcode() {
      const cur = this.path[this.path.length - 1] || {};
      return String(cur.adcode || '');
    },
    // tooltip 列数 / 超多内容截断：按面板实际宽高自适应 列数 × 行数，始终不超出面板
    tipCols() {
      const n = this.tip.items ? this.tip.items.length : 0;
      const CW = this.panelSize.w || (this.$refs.root && this.$refs.root.clientWidth) || 600;
      if (n > 10 && CW >= 720) return 3;
      if (n > 4 && CW >= 500) return 2;
      return 1;
    },
    tipMaxRows() {
      const CH = this.panelSize.h || (this.$refs.root && this.$refs.root.clientHeight) || 400;
      return Math.max(2, Math.floor((CH - 128) / 72));
    },
    tipShownItems() {
      const list = this.tip.items || [];
      const cap = this.tipMaxRows * this.tipCols;
      if (list.length <= cap) return list;
      const shown = list.slice(0, Math.max(0, cap - 1));
      return [...shown, { more: true, rest: list.length - shown.length }];
    },
    // tooltip 尺寸测量 key：内容变化才重新测量
    tipMeasureKey() {
      const t = this.tip;
      return [t.show, t.title, (t.items || []).length, t.hint, (t.lines || []).join('\u0001'), this.tipCols, this.tipShownItems.length].join('|');
    },
    // 使用实测尺寸做边界检测：四个方位依次尝试放在光标外侧（不遮挡鼠标），全部越界时再贴边收拢
    tipStyle() {
      const CW = this.panelSize.w || (this.$refs.root && this.$refs.root.clientWidth) || 600;
      const CH = this.panelSize.h || (this.$refs.root && this.$refs.root.clientHeight) || 400;
      const listN = this.tip.items ? this.tip.items.length : 0;
      const cols = this.tipCols;
      const shownRows = Math.ceil(this.tipShownItems.length / cols);
      const estW = listN ? (cols === 3 ? Math.min(820, CW - 12) : cols === 2 ? Math.min(600, CW - 12) : 340) : 264;
      const estH = Math.min(CH - 12, listN ? 92 + shownRows * 68 : 104);
      const w = this.tipBox.w || estW;
      const h = this.tipBox.h || estH;
      const x = this.tip.x, y = this.tip.y;
      const gap = 16, pad = 6;
      const cands = [
        [x + gap, y - gap - h],
        [x - gap - w, y - gap - h],
        [x + gap, y + gap],
        [x - gap - w, y + gap]
      ];
      for (let i = 0; i < cands.length; i++) {
        const lx = cands[i][0], ty = cands[i][1];
        if (lx >= pad && lx + w <= CW - pad && ty >= pad && ty + h <= CH - pad) return { left: lx + 'px', top: ty + 'px' };
      }
      // 无法完整放入任一外侧方位：贴边收拢，同时保持不与光标重叠
      let left = Math.max(pad, Math.min(x + gap, Math.max(pad, CW - pad - w)));
      if (x >= left && x <= left + w) left = x - gap - w >= pad ? x - gap - w : Math.min(CW - pad - w, x + gap);
      let top = y - gap - h;
      if (top < pad) top = y + gap;
      top = Math.max(pad, Math.min(top, Math.max(pad, CH - pad - h)));
      return { left: Math.max(pad, left) + 'px', top: top + 'px' };
    }
  },
  watch: {
    curAdcode() {
      this.syncOptions();
      this.rebuild();
    },
    points() {
      this.syncOptions();
      this.rebuild();
    },
    mapLoader() { this.syncOptions(); },
    nameFormatter() {
      this.syncOptions();
      this.rebuild();
    },
    showRegionLabels() { this.syncOptions(); },
    markerUnitName() { this.syncOptions(); },
    rotateMode() { this.syncOptions(); },
    hoverFocus() { this.syncOptions(); },
    hiddenGroups: {
      deep: true,
      handler() {
        this.syncOptions();
        if (this.engine) {
          this.engine.refreshMarkers();
          if (this.engine.refreshFlyLinesGroups) this.engine.refreshFlyLinesGroups();
        }
      }
    },
    palette: {
      deep: true,
      handler() {
        this.syncOptions();
        if (this.engine) this.engine.readPalette();
      }
    },
    mapTexture: {
      deep: true,
      handler() { this.syncOptions(); }
    },
    markers: {
      deep: true,
      handler() {
        this.syncOptions();
        if (this.engine) this.engine.refreshPois();
      }
    },
    flyLines: {
      deep: true,
      handler() {
        this.syncOptions();
        if (this.engine) this.engine.refreshFlyLines();
      }
    },
    showPillars() {
      this.syncOptions();
      if (this.engine) this.engine.refreshMarkers();
    },
    showBackground() { this.syncOptions(); },
    showHex() { this.syncOptions(); },
    showCompass() { this.syncOptions(); },
    showEdgeGlow() { this.syncOptions(); },
    sceneRain() { this.syncOptions(); },
    sceneSnow() { this.syncOptions(); },
    sceneWind() { this.syncOptions(); },
    sceneSun() { this.syncOptions(); },
    sceneCloud() { this.syncOptions(); },
    sceneTech() { this.syncOptions(); },
    sceneParticles() { this.syncOptions(); },
    pillarStyle() { this.syncOptions(); },
    pillarLabelStyle() { this.syncOptions(); if (this.engine) this.engine.refreshMarkers(); },
    pillarLabelColor() { this.syncOptions(); if (this.engine) this.engine.refreshMarkers(); },
    pillarLabelLight() { this.syncOptions(); if (this.engine) this.engine.refreshMarkers(); },
    regionLabelStyle() { this.syncOptions(); },
    markerLabelStyle() { this.syncOptions(); },
    rippleLabelStyle() { this.syncOptions(); },
    flyLineStyle() { this.syncOptions(); },
    markerStyle() { this.syncOptions(); },
    rippleStyle() { this.syncOptions(); },
    markerSize() { this.syncOptions(); },
    rippleSize() { this.syncOptions(); },
    pillarSize() { this.syncOptions(); },
    flyLineSize() { this.syncOptions(); },
    edgeGlowSize() { this.syncOptions(); },
    textSize() { this.syncOptions(); },
    textColor() { this.syncOptions(); },
    textStrokeColor() { this.syncOptions(); },
    edgeGlowStyle() { this.syncOptions(); },
    backgroundStyle() { this.syncOptions(); },
    staticBackgroundStyle() { this.syncOptions(); },
    compassStyle() { this.syncOptions(); },
    ringTextures: {
      deep: true,
      handler() { this.syncOptions(); }
    },
    decorSize() { this.syncOptions(); },
    staticBgSize() { this.syncOptions(); },
    dynamicBgSize() { this.syncOptions(); },
    defaultPitch() {
      this.syncOptions();
      if (this.engine && this.engine.setViewAngle) this.engine.setViewAngle({ pitch: this.defaultPitch });
    },
    defaultYaw() {
      this.syncOptions();
      if (this.engine && this.engine.setViewAngle) this.engine.setViewAngle({ yaw: this.defaultYaw });
    },
    drillableAdcodes() { this.syncOptions(); },
    showText() { this.syncOptions(); if (this.engine) this.engine.refreshMarkers(); },
    showPillarLabels() { this.syncOptions(); if (this.engine) this.engine.refreshMarkers(); },
    showMarkerLabels() { this.syncOptions(); },
    showRippleLabels() { this.syncOptions(); },
    showTooltip() {
      this.syncOptions();
      if (this.engine) this.engine.refreshTooltip();
    },
    liftOnHover() { this.syncOptions(); },
    drillableLevels() { this.syncOptions(); },
    regionData: {
      deep: true,
      handler() {
        this.syncOptions();
        if (this.engine) this.engine.refreshRegions();
      }
    },
    regionColorScale: {
      deep: true,
      handler() {
        this.syncOptions();
        if (this.engine) this.engine.refreshRegions();
      }
    },
    mapGradient() { this.syncOptions(); },
    innerWall() { this.syncOptions(); },
    baseColor() { this.syncOptions(); },
    showBase() { this.syncOptions(); },
    baseOpacity() { this.syncOptions(); },
    mapRevealInstant() { this.syncOptions(); if (this.engine) this.engine.replay(); },
    mapOnlyInstant() { this.syncOptions(); if (this.engine) this.engine.replay(); },
    regionBorderColor() { this.syncOptions(); },
    liftBorderColor() { this.syncOptions(); },
    outerBorderWidth() { this.syncOptions(); },
    outerBorderColor() { this.syncOptions(); },
    mapGradientColors: {
      deep: true,
      handler() { this.syncOptions(); }
    },
    tipMeasureKey() {
      this.$nextTick(this.measureTip);
    }
  },
  mounted() {
    this.engine = createRegionMap3D({
      props: this.engineProps(),
      handlers: {
        'update:path': (p) => this.$emit('update:path', p),
        select: (p) => this.$emit('select', p),
        export: (p) => this.$emit('export', p),
        drill: (p) => this.$emit('drill', p),
        stats: (p) => this.$emit('stats', p),
        'zoom-change': (p) => this.$emit('zoom-change', p),
        loading: (v) => { this.loading = v; },
        tip: (t) => this.handleTip(t),
        resize: ({ w, h }) => {
          this.panelSize.w = w;
          this.panelSize.h = h;
        }
      }
    });
    this.engine.mount(this.$refs.root, this.$refs.canvas, this.$refs.labelLayer).catch(() => {});
  },
  beforeUnmount() {
    if (this.engine) {
      this.engine.unmount();
      this.engine = null;
    }
  },
  methods: {
    engineProps() {
      return {
        path: this.path,
        mapLoader: this.mapLoader,
        points: this.points,
        showRegionLabels: this.showRegionLabels,
        nameFormatter: this.nameFormatter,
        markerUnitName: this.markerUnitName,
        rotateMode: this.rotateMode,
        hiddenGroups: this.hiddenGroups,
        hoverFocus: this.hoverFocus,
        showPillars: this.showPillars,
        showText: this.showText,
        showPillarLabels: this.showPillarLabels,
        showMarkerLabels: this.showMarkerLabels,
        showRippleLabels: this.showRippleLabels,
        showTooltip: this.showTooltip,
        liftOnHover: this.liftOnHover,
        showBackground: this.showBackground,
        showHex: this.showHex,
        showCompass: this.showCompass,
        showEdgeGlow: this.showEdgeGlow,
        sceneRain: this.sceneRain,
        sceneSnow: this.sceneSnow,
        sceneWind: this.sceneWind,
        sceneSun: this.sceneSun,
        sceneCloud: this.sceneCloud,
        sceneTech: this.sceneTech,
        sceneParticles: this.sceneParticles,
        pillarStyle: this.pillarStyle,
        pillarLabelStyle: this.pillarLabelStyle,
        pillarLabelColor: this.pillarLabelColor,
        pillarLabelLight: this.pillarLabelLight,
        regionLabelStyle: this.regionLabelStyle,
        markerLabelStyle: this.markerLabelStyle,
        rippleLabelStyle: this.rippleLabelStyle,
        flyLineStyle: this.flyLineStyle,
        markerStyle: this.markerStyle,
        rippleStyle: this.rippleStyle,
        markerSize: this.markerSize,
        rippleSize: this.rippleSize,
        pillarSize: this.pillarSize,
        flyLineSize: this.flyLineSize,
        edgeGlowSize: this.edgeGlowSize,
        textSize: this.textSize,
        textColor: this.textColor,
        textStrokeColor: this.textStrokeColor,
        edgeGlowStyle: this.edgeGlowStyle,
        backgroundStyle: this.backgroundStyle,
        staticBackgroundStyle: this.staticBackgroundStyle,
        compassStyle: this.compassStyle,
        ringTextures: this.ringTextures,
        decorSize: this.decorSize,
        staticBgSize: this.staticBgSize,
        dynamicBgSize: this.dynamicBgSize,
        defaultPitch: this.defaultPitch,
        defaultYaw: this.defaultYaw,
        drillableAdcodes: this.drillableAdcodes,
        drillableLevels: this.drillableLevels,
        regionData: this.regionData,
        regionColorScale: this.regionColorScale,
        mapGradient: this.mapGradient,
        mapGradientColors: this.mapGradientColors,
        innerWall: this.innerWall,
        baseColor: this.baseColor,
        showBase: this.showBase,
        baseOpacity: this.baseOpacity,
        mapRevealInstant: this.mapRevealInstant,
        mapOnlyInstant: this.mapOnlyInstant,
        regionBorderColor: this.regionBorderColor,
        liftBorderColor: this.liftBorderColor,
        outerBorderWidth: this.outerBorderWidth,
        outerBorderColor: this.outerBorderColor,
        palette: this.palette,
        mapTexture: this.mapTexture,
        markers: this.markers,
        flyLines: this.flyLines
      };
    },
    syncOptions() {
      if (this.engine) this.engine.setOptions(this.engineProps());
    },
    async rebuild() {
      if (!this.engine) return;
      try { await this.engine.rebuild(); } catch (e) { /* 加载失败保留旧地图 */ }
    },
    handleTip(t) {
      const prev = this.tip;
      const items = t.items || [];
      const prevItems = prev.items || [];
      const changed = !t.show || !prev.show || prev.title !== t.title || prevItems.length !== items.length || prev.hint !== t.hint
        || (prev.lines || []).join('\u0001') !== (t.lines || []).join('\u0001')
        || prevItems.some((it, i) => items[i] && it.title !== items[i].title);
      this.tip = {
        show: !!t.show,
        x: t.x,
        y: t.y,
        title: t.title || '',
        lines: t.lines || [],
        hint: t.hint || '',
        items
      };
      if (changed) {
        this.tipBox.w = 0;
        this.tipBox.h = 0;
        this.$nextTick(this.measureTip);
      }
    },
    measureTip() {
      const el = this.$refs.tipEl;
      if (el && this.tip.show) {
        this.tipBox.w = el.offsetWidth;
        this.tipBox.h = el.offsetHeight;
      }
    },
    /** 回到默认视角与位置 */
    resetView() {
      if (this.engine) this.engine.resetView();
    },
    /** 设置地图视角角度：{ pitch?: 0.22~1.42, yaw?: rad } */
    setViewAngle(options) {
      if (this.engine && this.engine.setViewAngle) this.engine.setViewAngle(options || {});
    },
    /** 获取当前地图视角角度：{ pitch, yaw } */
    getViewAngle() {
      return this.engine && this.engine.getViewAngle ? this.engine.getViewAngle() : { pitch: this.defaultPitch, yaw: this.defaultYaw };
    },
    /** 设置缩放百分比（0% ~ 600%，100% 为默认适配大小） */
    setZoomPercent(pct) {
      if (this.engine) this.engine.setZoomPercent(pct);
    },
    /** 主题 Token 变化后手动刷新配色 */
    refreshPalette() {
      if (this.engine) this.engine.readPalette();
    },
    /** 刷新：重置视角并按当前所有开关 / 样式重播整套出场动画（不重置任何按钮状态） */
    refresh() {
      if (this.engine) this.engine.replay();
    },
    /** 导出当前地图视图为 PNG 图片（options: { filename, scale, background }） */
    exportPng(options) {
      if (!this.engine) return Promise.reject(new Error('地图尚未就绪'));
      return this.engine.exportPng(options);
    },
    /** 导出当前地图数据与样式配置为 JSON（options: { filename }） */
    exportJson(options) {
      if (!this.engine) return Promise.reject(new Error('地图尚未就绪'));
      return this.engine.exportJson(options);
    },
    /** 导出当前地图数据为 Excel (.xlsx)（options: { filename, sheets, data }） */
    exportExcel(options) {
      if (!this.engine) return Promise.reject(new Error('地图尚未就绪'));
      return this.engine.exportExcel(options);
    },
    /** 解析 Excel (.xlsx) 为地图数据快照（供导入使用） */
    parseExcel(buffer) {
      if (!this.engine) return Promise.reject(new Error('地图尚未就绪'));
      return this.engine.parseExcel(buffer);
    },
    /** 下载导入模板（options: { format: 'xlsx' | 'json', filename }） */
    exportTemplate(options) {
      if (!this.engine) return Promise.reject(new Error('地图尚未就绪'));
      return this.engine.exportTemplate(options);
    },
    /** 请求打开导出设置（向外抛 export-request，页面可接管自定义导出弹窗） */
    openExport() {
      this.$emit('export-request', { path: this.path, format: 'png' });
    }
  }
};
</script>

<style>
.c3-root {
  position: relative; flex: 1; min-height: 0; width: 100%; height: 100%; overflow: hidden;
  border-radius: 0 0 18px 18px;
  background: radial-gradient(ellipse at 50% 38%, #ffffff 0%, color-mix(in srgb, var(--td-brand-color-1, #f5fbff) 72%, #fff) 52%, color-mix(in srgb, var(--td-brand-color-2, #eaf6ff) 62%, #fff) 100%);
}
.c3-bg {
  position: absolute; inset: 0; pointer-events: none; opacity: .8;
  background-image:
    linear-gradient(color-mix(in srgb, var(--td-brand-color-7, #6fbdf5) 9%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--td-brand-color-7, #6fbdf5) 9%, transparent) 1px, transparent 1px);
  background-size: 38px 38px;
  mask-image: radial-gradient(ellipse at 50% 46%, #000 22%, transparent 78%);
  -webkit-mask-image: radial-gradient(ellipse at 50% 46%, #000 22%, transparent 78%);
}
.c3-canvas { position: absolute; inset: 0; display: block; cursor: grab; touch-action: none; }
.c3-canvas:active { cursor: grabbing; }
.c3-canvas:focus { outline: none; }
.c3-labels { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.c3-labels .c3-label {
  --label-color: var(--td-brand-color-8, #5faeee);
  --label-light: var(--td-brand-color-3, #d7efff);
  position: absolute; left: 0; top: 0; pointer-events: none; user-select: none; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px;
  color: var(--ink, #1f2d3d); font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1.45;
}
.c3-labels .c3-label em { font-style: normal; font-weight: 800; font-variant-numeric: tabular-nums; }
/* 柱状图文字标签样式 1 · 胶囊 pill（带分组颜色圆点/描边/进度色） */
.c3-labels .c3-label--pill {
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--label-color) 38%, #fff);
  background: color-mix(in srgb, var(--label-color) 9%, #fff);
  box-shadow: 0 5px 14px -8px color-mix(in srgb, var(--label-color) 55%, transparent), inset 0 1px 0 #fff;
}
.c3-labels .c3-label--pill::before {
  content: ''; width: 6px; height: 6px; border-radius: 50%; flex: none;
  background: var(--label-color); box-shadow: 0 0 0 2px var(--label-light);
}
.c3-labels .c3-label--pill em { color: var(--label-color); }
/* 柱状图文字标签样式 2 · 科技框 tech（切角面板 + 霓虹描边 + 分组色发光） */
.c3-labels .c3-label--tech {
  border-radius: 3px; padding: 4px 12px; color: #fff;
  background: linear-gradient(135deg, color-mix(in srgb, var(--label-color) 46%, #0b1f2e), #0b1f2e 74%);
  border: 1px solid color-mix(in srgb, var(--label-color) 72%, #fff);
  box-shadow: 0 8px 18px -10px rgba(6, 20, 32, .55), 0 0 12px -4px var(--label-color), inset 0 1px 0 rgba(255, 255, 255, .16);
  clip-path: polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px);
}
.c3-labels .c3-label--tech::before {
  content: ''; width: 5px; height: 5px; flex: none; transform: rotate(45deg);
  background: var(--label-light);
  box-shadow: 0 0 6px var(--label-color);
}
.c3-labels .c3-label--tech em { color: var(--label-light); }
/* 兼容旧 key card */
.c3-labels .c3-label--card { --compat: 1; }
/* 柱状图文字标签样式 3 · 气泡 pointer（底部指向小三角 + 分组渐变底） */
.c3-labels .c3-label--pointer {
  border-radius: 10px; padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--label-color) 70%, #fff);
  background: linear-gradient(180deg, color-mix(in srgb, var(--label-color) 88%, #1b2b3a), var(--label-color));
  color: #fff;
  box-shadow: 0 8px 18px -10px color-mix(in srgb, var(--label-color) 70%, transparent);
}
.c3-labels .c3-label--pointer::after {
  content: ''; position: absolute; left: 50%; bottom: -4px; width: 8px; height: 8px;
  transform: translateX(-50%) rotate(45deg);
  background: var(--label-color);
  border-right: 1px solid color-mix(in srgb, var(--label-color) 70%, #fff);
  border-bottom: 1px solid color-mix(in srgb, var(--label-color) 70%, #fff);
  border-radius: 0 0 2px 0;
}
.c3-labels .c3-label--pointer em { color: #fff; opacity: .92; }
.c3-labels .c3-label:hover { filter: brightness(1.04); }
.c3-loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 10px; font-size: 15px; font-weight: 600; color: var(--ink-2, #5a6b7d); background: rgba(255, 255, 255, .55); z-index: 4; }
.c3-loading-spin { width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid color-mix(in srgb, var(--td-brand-color-6, #84ccff) 25%, transparent); border-top-color: var(--td-brand-color-7, #6fbdf5); animation: c3-spin .8s linear infinite; }
@keyframes c3-spin { to { transform: rotate(360deg); } }
.c3-tip {
  position: absolute; z-index: 10; pointer-events: none; min-width: 170px; max-width: min(600px, calc(100% - 12px));
  padding: 10px 13px; border-radius: 12px;
  background: linear-gradient(158deg, #132b31 0%, #0a1c21 100%);
  border: 1px solid color-mix(in srgb, var(--td-brand-color-4, #bfe4ff) 42%, transparent);
  box-shadow: 0 18px 36px -14px rgba(0, 14, 18, .68), inset 0 1px 0 rgba(255, 255, 255, .14);
  font-size: 13.5px; line-height: 1.6; color: rgba(255, 255, 255, .84);
}
.c3-tip--wide { max-width: min(600px, calc(100% - 12px)); max-height: calc(100% - 12px); overflow: hidden; }
.c3-tip--cols3 { max-width: min(820px, calc(100% - 12px)); }
.c3-tip-title { display: block; font-size: 15.5px; font-weight: 700; color: #fff; margin-bottom: 3px; }
.c3-tip-list { margin-top: 6px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px 16px; max-height: 100%; }
.c3-tip-list.is-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.c3-tip-list.is-3cols { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.c3-tip-item { padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, .1); }
.c3-tip-item:first-child { padding-top: 0; border-top: none; }
.c3-tip-list.is-cols .c3-tip-item:nth-child(2) { padding-top: 0; border-top: none; }
.c3-tip-list.is-3cols .c3-tip-item:nth-child(2), .c3-tip-list.is-3cols .c3-tip-item:nth-child(3) { padding-top: 0; border-top: none; }
.c3-tip-more { grid-column: 1 / -1; padding-top: 6px; border-top: 1px dashed rgba(255, 255, 255, .18); font-size: 12px; font-weight: 600; color: var(--td-brand-color-4, #bfe4ff); }
.c3-tip-item-h { display: flex; align-items: center; gap: 6px; font-size: 13px; line-height: 1.4; }
.c3-tip-item-h b { flex: 1; min-width: 0; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.c3-tip-item-h em { flex: none; font-style: normal; font-weight: 800; color: var(--td-brand-color-4, #bfe4ff); font-variant-numeric: tabular-nums; }
.c3-tip-dot { width: 6px; height: 14px; border-radius: 999px; flex: none; background: linear-gradient(180deg, var(--td-brand-color-3, #d7efff), var(--td-brand-color-4, #bfe4ff)); }
.c3-tip-dot.is-nat { background: linear-gradient(180deg, var(--td-brand-color-7, #6fbdf5), var(--td-brand-color-9, #4f9de0)); }
.c3-tip-item-sub { display: block; margin-top: 2px; padding-left: 12px; font-size: 12px; line-height: 1.45; color: rgba(255, 255, 255, .68); }
.c3-tip-hint { display: block; margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, .12); font-size: 12.5px; font-weight: 600; color: var(--td-brand-color-4, #bfe4ff); }
</style>
