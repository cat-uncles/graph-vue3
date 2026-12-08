<template>
  <radial-graph
    ref="graph"
    :graph-data="graphData"
    :loading="loading"
    :loading-text="loadingText"
    :loading-progress="loadingProgress"
    :ctrl-options="ctrl"
    :node-skin="skinDemo ? 'ticket' : 'glass'"
    :core-title="variant === 'core' ? '示例中心' : ''"
    :native-drawer="true"
    :edit-enabled="true"
    :enable-drag="true"
    :enable-wheel="true"
    :enable-zoom="true"
    :show-search="true"
    :show-fullscreen="true"
    :show-settings="true"
    :show-legend="true"
    :show-bird-view="true"
    :show-zoom-control="true"
    :show-export="true"
    :show-import="true"
    :show-column-count="true"
    :show-column-add="true"
    :show-column-import="true"
    :show-column-export="true"
    :show-column-filter="true"
    :show-node-drag="!skinDemo"
    :show-node-checkbox="!skinDemo"
    :show-node-radio="!skinDemo"
    :show-node-add="true"
    :add-ask-position="true"
    :show-node-info="true"
    :show-node-edit="true"
    :show-node-delete="true"
    :show-node-jump="true"
    :show-wires="true"
    :show-wire-create="true"
    :show-wire-delete="true"
    export-variant="simple"
    :page-header-items="pageHeaderItems"
    :page-footer-items="pageFooterItems"
    export-name="演示图谱"
    @graph-ready="onGraphReady"
  />
</template>

<script>
import RadialGraph from '@graph/radial-graph';
import { makeSampleCols, makeSkinCols } from '@graph/radial-graph/core';

export default {
  name: 'GraphDemo',
  components: { RadialGraph },
  props: {
    /* 图谱模式：fixed = 固定高度（列内容放不下时列内滚动）；list = 全量展开（不滚动，拖动查看全部） */
    layoutMode: { type: String, default: 'fixed' },
    /* 展示形态：plain = 只显示列（默认）；core = 圆心区域（圆心 + 轨道 + 圆弧度） */
    variant: { type: String, default: 'plain' },
    /* 异形节点皮肤演示：用 makeSkinCols 的数据 + 海报式皮肤 */
    skinDemo: { type: Boolean, default: false }
  },
  data() {
    const core = this.variant === 'core';
    return {
      /* 演示「数据阶段 → 渲染阶段」的完整加载进度：先模拟接口，再把数据交给组件 */
      graphData: null,
      loading: true,
      loadingText: '正在请求图谱数据…',
      loadingProgress: 0,
      /* 同一套数据 / 配置，只由路由切换图谱模式；引擎只在挂载时读取 layoutMode，故路由切换需重新挂载（见 App.vue 的 key） */
      ctrl: {
        layoutMode: this.layoutMode,
        viewMode: 'fit',
        nodeActionPos: 'bottom',
        /* 固定高度模式自动滚动（异形演示同样开启） */
        contentSpeed: 1,
        colSpacing: this.skinDemo ? 0.6 : 1,
        wheelZoom: true,
        /* 圆心形态：显示圆心 + 轨道，并开启圆弧度，能看出圆心区域与三列的环绕关系 */
        colArcBend: core ? 1 : 0,
        coreDisplay: core ? 'both' : 'none',
        coreTrackMode: core ? 'double' : 'none',
        colTrackMode: core ? 'double' : 'none',
        colHeadWidthMode: 'node',
        bgMode: 'none',
        portDisplay: 'always',
        /* 内容滚动速度用默认值（1.0x）：固定高度模式下自动循环播放 */
        wireColor: 'dynamic',
        wireDragColor: 'dynamic',
        wireFlow: false,
        highlightFocus: true,
        pageHeaderVisible: true,
        pageFooterVisible: true,
        /* 页头 / 页尾纵向位置：edge 固定画布上下边缘 | follow 跟随图谱内容（演示跟随模式） */
        pageBarVerticalMode: 'follow'
      }
    };
  },
  computed: {
    pageHeaderItems() {
      return this._colCounts().slice(0, 3).map((c) => ({ label: c.name, value: c.count, unit: '个' }));
    },
    pageFooterItems() {
      return this._colCounts().slice(-2).map((c) => ({ label: c.name, value: c.count, unit: '个' }));
    }
  },
  created() {
    // 模拟后端接口：进度 0→40，数据到手后 loading=false，渲染阶段由组件内置加载层接管
    let p = 0;
    this._fetchTimer = setInterval(() => {
      p = Math.min(40, p + 8);
      this.loadingProgress = p;
      if (p < 40) return;
      clearInterval(this._fetchTimer);
      this._fetchTimer = null;
      this.graphData = this.skinDemo ? makeSkinCols(10000) : makeSampleCols();
      this.loading = false;
    }, 70);
  },
  beforeUnmount() {
    if (this._fetchTimer) {
      clearInterval(this._fetchTimer);
      this._fetchTimer = null;
    }
  },
  methods: {
    /* 按列统计节点数（graphData = { columns, nodes, links }），供页头/页尾总览条 */
    _colCounts() {
      const g = this.graphData || {};
      const cols = g.columns || [];
      const counts = {};
      (g.nodes || []).forEach((n) => {
        const k = String(n.column);
        counts[k] = (counts[k] || 0) + 1;
      });
      return cols.map((c) => ({ name: c.name, count: counts[String(c.id)] || 0 }));
    },
    onGraphReady() {
      this.loading = false;
    },
    onNodeClick(meta) {
      // eslint-disable-next-line no-console
      console.log('[demo] node-click', meta && meta.item && meta.item.fullName);
    },
    onNodeInfo(meta) {
      // nativeDrawer=true 时组件内部处理，这里仅作演示
      // eslint-disable-next-line no-console
      console.log('[demo] node-info', meta && meta.key);
    },
    onWireCreate(payload) {
      // eslint-disable-next-line no-console
      console.log('[demo] wire-create', payload);
    },
    onWireDelete(payload) {
      // eslint-disable-next-line no-console
      console.log('[demo] wire-delete', payload);
    },
    onColumnAction(payload) {
      // eslint-disable-next-line no-console
      console.log('[demo] column-action', payload);
    }
  }
};
</script>
