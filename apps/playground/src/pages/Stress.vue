<template>
  <div class="stress-page">
    <!-- 压测控制：可拖拽悬浮窗（仅测试路由使用，不属于产品页面） -->
    <float-panel storage-key="rg-stress-panel" side="right" title="radialGraph 压测">
      <div class="sf-body">
        <section class="sf-sec">
          <div class="sf-cap">
            规模
            <span class="sf-badge">{{ mode === 'list' ? '全量展开' : '固定高度' }}</span>
          </div>
          <div class="sf-seg">
            <button
              v-for="preset in presets"
              :key="preset.n"
              type="button"
              :class="{ on: n === preset.n }"
              @click="setCount(preset.n)"
            >{{ preset.label }}</button>
          </div>
        </section>

        <section class="sf-sec">
          <div class="sf-cap">选项</div>
          <div class="sf-switch" :class="{ on: connect }" role="switch" :aria-checked="connect ? 'true' : 'false'" @click="toggleConnect">
            <span class="sf-knob" />
            <span class="sf-switch-text">生成连线 <em>节点之间自动生成关联</em></span>
          </div>
          <div class="sf-switch" :class="{ on: keepSettings }" role="switch" :aria-checked="keepSettings ? 'true' : 'false'" @click="toggleKeepSettings">
            <span class="sf-knob" />
            <span class="sf-switch-text">保留设置 <em>重新生成后沿用设置面板里的配置</em></span>
          </div>
          <label v-if="connect" class="sf-field">
            <span>连出上限</span>
            <input
              v-model.number="fanout"
              class="sf-input"
              type="number"
              min="1"
              max="50"
              placeholder="1-50"
              @change="onFanoutChange"
            >
          </label>
        </section>

        <section class="sf-sec">
          <div class="sf-cap">性能</div>
          <div class="sf-grid">
            <div class="sf-tile"><span>节点</span><b>{{ n.toLocaleString() }}</b></div>
            <div v-if="connect" class="sf-tile"><span>连线</span><b>{{ relCount ? relCount.toLocaleString() : '—' }}</b></div>
            <div class="sf-tile" :class="fpsClass"><span>FPS</span><b>{{ fps || '—' }}</b></div>
            <div class="sf-tile" :class="gapClass"><span>帧间隔</span><b>{{ frameMs ? frameMs.toFixed(2) + ' ms' : '—' }}</b></div>
            <div class="sf-tile"><span>构图</span><b>{{ genMs ? genMs + ' ms' : '—' }}</b></div>
            <div v-if="heapMB" class="sf-tile"><span>堆内存</span><b>{{ heapMB }} MB</b></div>
          </div>
          <p v-if="n >= 1000000 && connect && fanout > 1" class="sf-warn">⚠ 100 万 + 多点连线内存约 2–3GB</p>
        </section>

        <div class="sf-foot">
          <button type="button" class="sf-primary" @click="reload">重新生成</button>
        </div>
      </div>
    </float-panel>

    <div class="stress-body">
      <!-- 压测也要能验证「鸟瞰图 / 图例 / 搜索 / 设置 / 全屏 / 列头数量」这些界面功能 -->
      <radial-graph
        :key="graphKey"
        ref="graph"
        class="stress-graph"
        :graph-data="graphData"
        :loading="loading"
        :loading-text="loadingText"
        :loading-progress="loadPct"
        :ctrl-options="ctrl"
        :runtime-config="keepSettings ? runtimeConfig : null"
        :page-header-items="pageHeaderItems"
        :page-footer-items="pageFooterItems"
        :native-drawer="false"
        :show-search="true"
        :show-fullscreen="true"
        :show-settings="true"
        :show-legend="true"
        :show-bird-view="true"
        :show-zoom-control="true"
        :show-column-add="false"
        :show-column-import="false"
        :show-column-export="false"
        :show-column-filter="false"
        :show-column-count="true"
        :show-export="false"
        :show-import="false"
        :show-node-add="false"
        :show-node-info="false"
        :show-node-edit="false"
        :show-node-delete="false"
        :show-node-jump="false"
        :show-node-drag="false"
        :show-node-checkbox="false"
        :show-node-radio="false"
        :show-wire-delete="false"
        :show-wire-create="false"
        :enable-drag="true"
        :enable-wheel="true"
        :enable-zoom="true"
        @graph-ready="onGraphReady"
      />

    </div>
  </div>
</template>

<script>
import RadialGraph from '@graph/radial-graph';
import FloatPanel from '../components/FloatPanel.vue';
import { makeStressCols } from '@graph/radial-graph/core';

/*
 * 大屏图谱压测页：生成 N 个假节点交给 radialGraph，验证渲染 / 交互性能。
 *
 * ⚠️ 大数据不能进 Vue 的 data：Vue 2 会把对象递归转成响应式（defineProperty），
 *    10 万 / 100 万节点会直接卡死或 OOM。所以数据存在模块级 store 里，
 *    data 只放 version 之类的标量，模板通过 computed 取引用。
 */

/* 模块级数据仓库（非响应式）；页面 data 里只保留 version 触发重渲染 */
const stressStore = { graph: null, relations: 0 };

export default {
  name: 'BigScreenStress',
  components: { RadialGraph, FloatPanel },
  props: {
    /* 由路由预设的图谱模式：fixed / list；未传时回退到 ?mode= 查询参数（兼容旧链接） */
    layoutMode: { type: String, default: '' }
  },
  data() {
    return {
      version: 0,
      n: 100000,
      colsN: 10,
      mode: 'fixed',
      // 默认 1:1 原始尺寸：这个缩放级别会画真实卡片（而不是 LOD 色块），并带连线
      viewMode: 'actual',
      connect: true,
      /* 重新生成时是否沿用设置弹窗里的运行期配置（关闭 = 重挂后回到页面预设） */
      keepSettings: true,
      /* LOD（卡片渲染阈值）在设置弹窗「卡片渲染阈值」里调，压测面板不再重复提供 */
      // 连出数上限：实际每个节点的连出数是**不均匀**的（多数 1–2 条，少量枢纽连到上限）
      fanout: 5,
      relCount: 0,
      loading: false,
      loadingText: '',
      /* 引擎重挂前的运行期配置快照：保留设置弹窗里改过的布局 / 连线 / 主题等 */
      runtimeConfig: null,
      /* 数据生成阶段进度：null = 不确定（内置加载条来回走） */
      loadPct: null,
      loadSeq: 0, // 生成序号：切规模 / 离开页面时作废旧的分帧生成
      pageAlive: true,
      genMs: 0,
      fps: 0,
      frameMs: 0,
      heapMB: 0,
      presets: [
        { n: 100000, label: '10 万' },
        { n: 1000000, label: '100 万' }
      ]
    };
  },
  computed: {
    graphData() {
      void this.version; // 依赖 version：重新生成后返回新引用
      return stressStore.graph;
    },
    /*
     * 页头 / 页尾总览条内容：压测页同样要能验证这两个界面功能。
     * 数据在非响应式 store 里，用 version 触发重算；条目取可见列名 + 数量。
     */
    pageHeaderItems() {
      void this.version;
      const g = stressStore.graph || {};
      const counts = {};
      (g.nodes || []).forEach((n) => { const k = String(n.column); counts[k] = (counts[k] || 0) + 1; });
      return (g.columns || []).map((c) => ({
        label: c.name,
        value: counts[String(c.id)] || 0,
        unit: '个'
      }));
    },
    pageFooterItems() {
      void this.version;
      const g = stressStore.graph || {};
      const nodes = (g.nodes || []).length;
      return [
        { label: '节点合计', value: nodes, unit: '个' },
        this.relCount ? { label: '连线合计', value: this.relCount, unit: '条' } : null
      ].filter(Boolean);
    },
    /*
     * 引擎重挂 key：只跟 version。
     * ⚠️ 不要把 n / connect 等「先改状态、数据稍后生成」的字段拼进来 ——
     * 例如点「100 万」时 n 立即变化但 stressStore.cols 还是旧的 10 万，
     * key 变化会先用旧数据重挂一次（闪一下），等 version++ 再重挂一次（又闪一下）。
     * 模式（固定高度 / 全量展开）由路由 props 决定，页面内不再切换；
     * 视图方式走 URL（?view=fit）；LOD 阈值在设置弹窗里调。
     */
    graphKey() {
      return String(this.version);
    },
    ctrl() {
      return {
        layoutMode: this.mode,
        viewMode: this.viewMode,
        colHeadWidthMode: 'node',
        nodeActionPos: 'bottom',
        colSpacing: 1,
        wheelZoom: true,
        colArcBend: 0,
        coreDisplay: 'none',
        coreTrackMode: 'none',
        colTrackMode: 'none',
        bgMode: 'none',
        portDisplay: 'hover',
        pageHeaderVisible: true,
        pageFooterVisible: true,
        // 与演示页一致：跟随图谱内容上下移动（随平移 / 缩放实时重绘）
        pageBarVerticalMode: 'follow',
        // 固定高度也自动滚动（与演示页一致），顺便压测滚动 / 绘制性能
        contentSpeed: 1,
        wireColor: 'dynamic',
        wireDragColor: 'dynamic',
        wireFlow: false,
        highlightFocus: true,
        // 压测页开启渐进式构建：loading 期间分帧建关系/节点，避免一条长任务冻住动画
        progressiveBuild: true
      };
    },
    fpsClass() {
      return { ok: this.fps >= 45, warn: this.fps < 45 && this.fps >= 25, bad: this.fps > 0 && this.fps < 25 };
    },
    gapClass() {
      return { ok: this.frameMs > 0 && this.frameMs <= 6, warn: this.frameMs > 6 && this.frameMs <= 14, bad: this.frameMs > 14 };
    }
  },
  created() {
    const q = this.$route.query;
    const n = Math.max(1, parseInt(q.n, 10) || 100000);
    const colsN = Math.max(1, Math.min(50, parseInt(q.cols, 10) || 10));
    this.n = n;
    this.colsN = colsN;
    // 路由预设优先（/stress/fixed、/stress/list），否则用 ?mode=（兼容旧链接）
    this.mode = this.layoutMode === 'list' || this.layoutMode === 'fixed'
      ? this.layoutMode
      : (q.mode === 'list' ? 'list' : 'fixed');
    this.viewMode = q.view === 'fit' ? 'fit' : 'actual';
    this.connect = q.connect == null ? true : String(q.connect) !== '0';
    this.fanout = Math.max(1, Math.min(50, parseInt(q.fanout, 10) || (n > 100000 ? 1 : 5)));
    this.reload();
    this.startFpsLoop();
  },
  beforeUnmount() {
    this.pageAlive = false;
    this.loadSeq += 1; // 中止进行中的数据生成
    if (this._raf) cancelAnimationFrame(this._raf);
  },
  methods: {
    setCount(n) {
      if (this.n === n) return;
      this.n = n;
      // 100 万 + 多点连线内存约 2–3GB：切过去时默认回到 1 对 1，需要多点可手动再调连出数
      if (n > 100000 && this.fanout > 1) this.fanout = 1;
      this.reload();
    },
    toggleConnect() {
      this.connect = !this.connect;
      this.reload();
    },
    /** 关闭「保留设置」时立刻丢弃已存快照，下一次重挂回到页面预设 */
    toggleKeepSettings() {
      this.keepSettings = !this.keepSettings;
      if (!this.keepSettings) this.runtimeConfig = null;
    },
    /** 连出上限支持直接输入：夹到 1–50 后重建 */
    onFanoutChange() {
      let v = parseInt(this.fanout, 10);
      if (!Number.isFinite(v)) v = 5;
      this.fanout = Math.max(1, Math.min(50, v));
      this.reload();
    },
    onGraphReady() {
      this.loading = false;
    },
    reload() {
      /*
       * 不在 loading 时直接 return：否则「生成中修改连出上限 / 切换规模」会被丢掉，
       * 表现为自定义数字不生效。这里改为递增 loadSeq 取消上一轮生成，重新开始。
       */
      const n = this.n;
      this.loading = true;
      this.loadPct = null;
      if (n >= 1000000) {
        if (!this.connect) this.loadingText = '正在生成 100 万节点（内存约 0.7GB，约 8 秒）…';
        else if (this.fanout > 1) this.loadingText = '正在生成 100 万节点 + 不均匀多点连线（内存约 2–3GB，约 15–25 秒）…';
        else this.loadingText = '正在生成 100 万节点 + 单点连线（内存约 1.7GB，约 10–15 秒）…';
      } else {
        this.loadingText = '正在生成 10 万节点' + (this.connect ? ' + 不均匀多点连线' : '') + '…';
      }
      // 先让“构建中”遮罩画出来；生成数据本身也分帧（大列表时让出主线程）
      const seq = this.loadSeq + 1;
      this.loadSeq = seq;
      setTimeout(async () => {
        if (seq !== this.loadSeq || !this.pageAlive) return;
        const t0 = performance.now();
        const built = await makeStressCols(
          n, this.colsN, this.connect, this.fanout,
          () => seq !== this.loadSeq || !this.pageAlive
        );
        if (!built || seq !== this.loadSeq) return;
        stressStore.graph = built;
        stressStore.relations = built.counts.relations || 0;
        this.loadPct = null;
        /* 重挂会新建引擎、设置回到页面预设：「保留设置」开启时先存一份当前运行期配置，挂载时回灌 */
        if (this.keepSettings && this.$refs.graph && this.$refs.graph.getRuntimeConfig) {
          const runtime = this.$refs.graph.getRuntimeConfig();
          if (runtime && runtime.ctrl) this.runtimeConfig = runtime;
        }
        this.version += 1;
        this.$nextTick(() => {
          /* ⚠️ 等新 key 的组件挂载完再收数据阶段：
             否则重挂时 loading 已是 false，新实例会把它当成「宿主硬关闭」，
             渐进式构建的渲染进度就不显示了。 */
          this.loading = false;
          this.genMs = Math.round(performance.now() - t0);
          this.relCount = stressStore.relations;
        });
      }, 60);
    },
    /** 页面级 FPS / 引擎 rAF 回调耗时（取全局 rAF 间隔，不依赖组件内部暴露） */
    startFpsLoop() {
      let last = performance.now();
      const gaps = [];
      const step = now => {
        gaps.push(now - last);
        last = now;
        if (gaps.length > 90) gaps.shift();
        if (gaps.length > 20) {
          const ds = gaps.slice(2).sort((a, b) => a - b);
          const avg = ds.reduce((s, v) => s + v, 0) / ds.length;
          this.fps = Math.round(1000 / Math.max(1, avg));
          this.frameMs = +avg.toFixed(2);
          if (performance.memory) {
            this.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
          }
        }
        this._raf = requestAnimationFrame(step);
      };
      this._raf = requestAnimationFrame(step);
    }
  }
};
</script>

<style scoped>
.stress-page {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #eef5ff;
}
/* 悬浮窗内容（容器由 FloatPanel 提供：拖动 / 折叠 / 阴影） */
.sf-body { display: flex; flex-direction: column; gap: 12px; }
.sf-sec { display: flex; flex-direction: column; gap: 7px; }
.sf-sec + .sf-sec { padding-top: 10px; border-top: 1px dashed #e5edf9; }
.sf-cap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.4px;
  color: #95a6bf;
}
.sf-badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: #eef4ff;
  color: #2f6fe4;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0;
}
.sf-seg { display: flex; gap: 6px; }
.sf-seg button {
  flex: none;
  padding: 0 22px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(75, 129, 255, 0.25);
  background: #f5f9ff;
  color: #2f6fe4;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition: 0.15s;
}
.sf-seg button:hover { background: #e9f1ff; }
.sf-seg button.on {
  background: linear-gradient(180deg, #7aa3ff, #3a6fe6);
  border-color: transparent;
  color: #fff;
  box-shadow: 0 6px 14px rgba(58, 111, 230, 0.25);
}
.sf-switch {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid #e8eef7;
  border-radius: 10px;
  background: #fbfdff;
  cursor: pointer;
  user-select: none;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.sf-switch:hover { background: #f5f9ff; border-color: #dbe6f7; }
.sf-knob {
  flex: none;
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: #d6e2f5;
  transition: background 0.18s ease;
}
.sf-knob::after {
  content: '';
  position: absolute;
  left: 2px;
  top: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(30, 60, 120, 0.3);
  transition: transform 0.18s ease;
}
.sf-switch.on .sf-knob { background: #3a6fe6; }
.sf-switch.on .sf-knob::after { transform: translateX(14px); }
.sf-switch-text {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.35;
  color: #3f5170;
}
.sf-switch-text em {
  display: inline;
  margin-left: 6px;
  font-style: normal;
  font-weight: 400;
  font-size: 11px;
  color: #8a9ab3;
}
/* 标签与输入框相邻（不再两端撑开），输入框加宽 */
.sf-field {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 10px 0;
  color: #5a6a85;
}
.sf-input {
  width: 96px;
  height: 26px;
  padding: 0 8px;
  background: #fff;
  color: #2f3d55;
  border: 1px solid rgba(75, 129, 255, 0.28);
  border-radius: 7px;
  font: inherit;
  font-size: 12px;
  outline: none;
}
.sf-input:focus {
  border-color: #3a6fe6;
  box-shadow: 0 0 0 3px rgba(75, 129, 255, 0.14);
}
.sf-grid { display: flex; gap: 6px; }
.sf-grid .sf-tile { flex: none; min-width: 76px; }
.sf-tile {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid #e8eef7;
  background: #f5f9ff;
}
.sf-tile span { font-size: 10px; color: #8a9ab3; }
.sf-tile b {
  font-size: 13px;
  color: #2f3d55;
  font-variant-numeric: tabular-nums;
}
.sf-tile.ok b { color: #21a45c; }
.sf-tile.warn b { color: #d68a1e; }
.sf-tile.bad b { color: #d94452; }
.sf-warn { margin: 2px 0 0; color: #e15a66; font-size: 11px; }
.sf-foot { display: flex; gap: 8px; padding-top: 2px; }
.sf-primary {
  padding: 0 26px;
  height: 32px;
  border: 0;
  border-radius: 9px;
  background: linear-gradient(180deg, #7aa3ff, #3a6fe6);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(58, 111, 230, 0.26);
}
.sf-primary:hover { filter: brightness(1.05); }
.stress-body { position: relative; flex: 1; min-height: 0; }
.stress-graph { position: absolute; inset: 0; }
</style>
