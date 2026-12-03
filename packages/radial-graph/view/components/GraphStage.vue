<template>
  <section class="stage">
    <div v-show="showSearch" class="stage-search">
      <svg class="search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <line x1="16.4" y1="16.4" x2="21" y2="21" />
      </svg>
      <input id="search" class="search" type="text" autocomplete="off" :placeholder="searchPlaceholder" :class="{ 'ph-anim': phAnim }" @focus="onSearchFocus" @blur="onSearchBlur" @input="onSearchBlur">
      <div v-show="phAnim" class="search-ph" aria-hidden="true"><span class="search-ph-inner" :style="{ '--ph-shift': phShift }">{{ searchPlaceholder }}</span></div>
      <button id="searchClear" class="search-clear" type="button" title="清空" aria-label="清空">✕</button>
      <div id="searchPanel" class="search-panel" role="listbox" aria-label="搜索结果">
        <div id="searchLoading" class="search-loading"><i class="search-spinner" aria-hidden="true" /><span>{{ searchTexts.loading }}</span></div>
        <div id="searchResults" class="search-results" />
        <div id="searchEmpty" class="search-empty">{{ searchTexts.empty }}</div>
      </div>
    </div>
    <div class="stage-bottomright">
      <!-- 图例 / 鸟瞰图：与导出/设置等同款（图标 + 文案），按 prop 各自显隐 -->
      <button v-show="showLegend" id="btnLegend" class="btn" type="button" title="图例：点击图例可隐藏 / 显示某一列" aria-label="图例">
        <svg class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2.5 4h2M2.5 8h2M2.5 12h2" />
          <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
        </svg>
        <span>图例</span>
      </button>
      <button v-show="showBirdView" id="btnBird" class="btn" type="button" title="鸟瞰图：点击打开 / 关闭全图缩略" aria-label="鸟瞰图">
        <svg class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2" y="3" width="12" height="10" rx="1.5" />
          <rect x="4.2" y="5.2" width="4.6" height="3.4" rx="0.8" fill="currentColor" stroke="none" opacity="0.55" />
          <path d="M9.6 10.6 12 8.2l1.6 1.6" />
        </svg>
        <span>鸟瞰图</span>
      </button>
      <button v-show="showImport" id="btnImport" class="btn" type="button" title="导入图谱数据（JSON）">
        <!-- 与列头「导入」同款图标：向下箭头 + 托盘（数据进） -->
        <svg class="ic" viewBox="0 0 12 12" width="1em" height="1em" fill="none" stroke="#2f6fe4" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 1.6v5.8M3.6 5.8 6 7.6l2.4-1.8M2 9.6h8" />
        </svg>
        <span>导入</span>
      </button>
      <button v-show="showExport && exportPos !== 'topright'" id="rgBtnExport" class="btn" type="button" title="导出图谱（表格 / 文档 / 脑图 / 图片）" @click="$emit('open-export')">
        <!-- 与列头「导出」同款图标：向上箭头 + 托盘（数据出） -->
        <svg class="ic" viewBox="0 0 12 12" width="1em" height="1em" fill="none" stroke="#2f6fe4" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 9.6V3.4M3.6 3.4 6 1.6l2.4 1.8M2 9.6h8" />
        </svg>
        <span>导出</span>
      </button>
      <button v-show="showSettings" id="btnSetting" class="btn" title="打开运行控制设置"><span class="ic">⚙</span><span>设置</span></button>
      <button
        v-show="showFullscreen"
        id="btnFull"
        class="btn stage-full"
        type="button"
        :title="fullscreen ? '退出全屏' : '全屏查看图谱'"
      >
        <!-- 全屏 / 取消全屏：四角外扩 ↔ 四角内收（互为取反） -->
        <svg v-if="fullscreen" class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 6h4V2M14 6h-4V2M2 10h4v4M14 10h-4v4" />
        </svg>
        <svg v-else class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4" />
        </svg>
        <span>{{ fullscreen ? '取消全屏' : '全屏' }}</span>
      </button>
    </div>
    <!-- 导出按钮改放右上角（页面用 export-pos="topright" 开启；与右下角是同一颗按钮，同时只渲染一个） -->
    <div v-if="exportPos === 'topright'" class="stage-topright">
      <button v-show="showExport" id="rgBtnExport" class="btn" type="button" title="导出图谱（表格 / 文档 / 脑图 / 图片）" @click="$emit('open-export')">
        <svg class="ic" viewBox="0 0 12 12" width="1em" height="1em" fill="none" stroke="#2f6fe4" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 9.6V3.4M3.6 3.4 6 1.6l2.4 1.8M2 9.6h8" />
        </svg>
        <span>导出</span>
      </button>
    </div>
    <div class="stage-bottomleft">
      <!-- 固定高度模式：每列一组「上滑 / 下滑」按钮（行内容由引擎按列生成） -->
      <div id="scrollCtrl" class="scroll-cols" style="display:none"></div>
      <template v-if="showZoomControl">
        <!-- 缩放操作：图标 + 文案，与右侧功能按钮同款 -->
        <button id="zoomIn" class="btn zoom-btn" type="button" title="放大">
          <svg class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.2" />
            <path d="M10.2 10.2 14 14" />
            <path d="M7 4.8v4.4M4.8 7h4.4" />
          </svg>
          <span>放大</span>
        </button>
        <button id="zoomOut" class="btn zoom-btn" type="button" title="缩小">
          <svg class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.2" />
            <path d="M10.2 10.2 14 14" />
            <path d="M4.8 7h4.4" />
          </svg>
          <span>缩小</span>
        </button>
        <button id="zoomReset" class="btn zoom-btn" type="button" title="重置全景">
          <svg class="ic" viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M13.2 8a5.2 5.2 0 1 1-1.7-3.9" />
            <path d="M13.4 2.6v3h-3" />
          </svg>
          <span>重置</span>
        </button>
        <!-- 缩放进度：滑块 + 百分比单独一个胶囊 -->
        <div class="zoom-ctrl" title="缩放进度">
          <input id="zoomBar" type="range" class="zoom-bar" min="2" max="300" value="100" step="1">
          <b id="zoomVal" class="zoom-val">100%</b>
        </div>
      </template>
    </div>
    <div v-show="showLegend" id="legendPanel" class="legend-panel" aria-label="图例">
      <div class="legend-hd"><b>图例</b><button id="legendClose" type="button" title="关闭图例">✕</button></div>
      <div id="legendList" class="legend-list" />
    </div>
    <div v-show="showBirdView" id="birdPanel" class="bird-panel" aria-label="鸟瞰图">
      <div class="legend-hd"><b>鸟瞰图</b><button id="birdClose" type="button" title="关闭鸟瞰图">✕</button></div>
      <canvas id="birdCanvas" class="bird-canvas" />
    </div>
    <!-- 列头「筛选」下拉：勾选节点后只显示所选（内容由引擎构建） -->
    <div v-show="showColumnFilter" id="colFilterPanel" class="col-filter-panel" role="dialog" aria-label="列筛选">
      <div class="legend-hd"><b id="cfTitle">筛选</b><button id="cfClose" type="button" title="关闭筛选">✕</button></div>
      <input id="cfSearch" class="cf-search" type="text" autocomplete="off">
      <label class="cf-all"><input id="cfAll" type="checkbox"><span id="cfAllLabel">全部</span></label>
      <div id="cfList" class="cf-list" />
    </div>
    <!-- 页头 / 页尾总览条挂在画布盒子里（#board）：层级与图谱（canvas）同一个上下文，
         不高于外层父盒；定位直接用画布内坐标（列带 top/bottom）。 -->
    <div id="board">
      <slot name="pagebar-header" />
      <slot name="pagebar-footer" />
    </div>
  </section>
</template>

<script>
import { DISPLAY_TEXTS } from '@graph/radial-graph/core/config/displayTexts';
import { isFullscreenActive, onFullscreenChange } from '@graph/shared/utils/fullscreen';

/**
 * 中央舞台：背景光环、校徽、搜索框、功能按钮（图例/设置/全屏）、缩放控件、
 * 左侧图例面板，以及 canvas 挂载点 #board。
 *
 * 各功能按钮由独立 props 控制显隐，便于不同页面按需组合。
 * 图例列表由引擎根据列数据渲染，点击某列 = 隐藏/显示该列；隐藏后关系跨列重连。
 */
export default {
  name: 'GraphStage',
  props: {
    /** 显示搜索框 */
    showSearch: {
      type: Boolean,
      default: true
    },
    /** 显示左下角「鸟瞰图」按钮与小地图面板（默认 true） */
    showBirdView: {
      type: Boolean,
      default: true
    },
    /** 搜索框占位文案（由页面按实际列头拼接，如「搜索二级学院 / 对标产业 / 合作企业」） */
    searchPlaceholder: {
      type: String,
      default: DISPLAY_TEXTS.search.placeholderPrefix
    },
    /** 显示「全屏」按钮 */
    showFullscreen: {
      type: Boolean,
      default: true
    },
    /** 显示「设置」入口（运行控制设置弹窗） */
    showSettings: {
      type: Boolean,
      default: false
    },
    /** 显示「图例」按钮与左侧图例面板（默认 true） */
    showLegend: {
      type: Boolean,
      default: true
    },
    /** 列头「筛选」漏斗 + 节点多选面板（默认 false） */
    showColumnFilter: {
      type: Boolean,
      default: false
    },
    /** 显示左下角缩放控件 */
    showZoomControl: {
      type: Boolean,
      default: false
    },
    /** 显示「导出」按钮（点击打开导出面板） */
    showExport: {
      type: Boolean,
      default: true
    },
    /** 「导出」按钮位置：bottomright（默认，右下工具行）| topright（右上角单独一颗） */
    exportPos: {
      type: String,
      default: 'bottomright'
    },
    /** 显示右下角「导入」按钮（图谱 JSON） */
    showImport: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      // 搜索面板固定文案（shared/config/displayTexts.js）
      searchTexts: DISPLAY_TEXTS.search,
      // 全屏按钮文案/图标：Fullscreen API 与 F11 浏览器全屏都同步
      fullscreen: false,
      // placeholder 跑马灯：叠加层显隐 + 位移（CSS transform 动画用 --ph-shift）
      phAnim: false,
      phShift: '0px'
    };
  },
  watch: {
    searchPlaceholder() {
      this.$nextTick(this.syncPlaceholderScroll);
    },
    showSearch(val) {
      if (val) this.$nextTick(this.syncPlaceholderScroll);
      else this.phAnim = false;
    }
  },
  mounted() {
    this.unbindFullscreen = onFullscreenChange(this.syncFullscreenState);
    this.syncFullscreenState();
    this.onPhResize = () => this.syncPlaceholderScroll();
    window.addEventListener('resize', this.onPhResize);
    this.$nextTick(this.syncPlaceholderScroll);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this.syncPlaceholderScroll());
    }
  },
  beforeUnmount() {
    if (this.unbindFullscreen) this.unbindFullscreen();
    if (this.onPhResize) window.removeEventListener('resize', this.onPhResize);
  },
  methods: {
    syncFullscreenState() {
      this.fullscreen = isFullscreenActive();
    },
    /** 量 placeholder 滚动距离（px）：溢出很小时按文本框宽度 1/3 兜底，保证幅度可见 */
    syncPlaceholderScroll() {
      const el = this.$el && this.$el.querySelector('#search');
      const text = this.searchPlaceholder || '';
      if (!el || !text) return;
      const cs = window.getComputedStyle(el);
      // input 的 clientWidth 在 Chromium 里不含 padding，按 rect 统一算内容宽
      const rect = el.getBoundingClientRect();
      const avail = rect.width
        - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0)
        - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      if (!(avail > 0)) return;
      const ctx = this._phCtx || (this._phCtx = document.createElement('canvas').getContext('2d'));
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const overflow = ctx.measureText(text).width - avail;
      const travel = overflow > 2 ? Math.ceil(Math.max(overflow, avail * 0.35)) : 0;
      this._phTravel = travel;
      this.phShift = '-' + travel + 'px';
      if (!travel) this.phAnim = false;
    },
    /**
     * 聚焦时用叠加层 + CSS transform 动画做跑马灯：合成层动画，不占主线程，
     * 不会和大屏 canvas 的逐帧重绘抢资源；原生 placeholder 在此时透明。
     */
    onSearchFocus() {
      const el = this.$el && this.$el.querySelector('#search');
      if (!el) return;
      this.syncPlaceholderScroll();
      this.phAnim = !!this._phTravel && !el.value;
    },
    onSearchBlur() {
      this.phAnim = false;
    }
  }
};
</script>
