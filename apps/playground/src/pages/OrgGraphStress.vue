<template>
  <div class="stress-page">
    <div class="sp-panel">
      <div class="sp-hd">组织架构图谱 · 压力测试</div>
      <div class="sp-sec">
        <div class="sp-cap">节点规模</div>
        <div class="sp-presets">
          <button v-for="p in presets" :key="p.n" type="button" :class="{ on: n === p.n }" @click="setCount(p.n)">{{ p.label }}</button>
        </div>
      </div>
      <div class="sp-metrics">
        <div class="sp-tile"><span>目标节点</span><b>{{ n.toLocaleString() }}</b></div>
        <div class="sp-tile"><span>画布节点</span><b>{{ stats.items != null ? stats.items.toLocaleString() : '—' }}</b></div>
        <div class="sp-tile"><span>生成耗时</span><b>{{ genMs ? genMs + ' ms' : '—' }}</b></div>
        <div class="sp-tile"><span>构图 + 首帧</span><b>{{ buildMs ? buildMs + ' ms' : '—' }}</b></div>
        <div class="sp-tile"><span>重绘耗时</span><b>{{ stats.drawMs != null ? stats.drawMs + ' ms' : '—' }}</b></div>
        <div class="sp-tile"><span>FPS</span><b>{{ fps || '—' }}</b></div>
        <div class="sp-tile"><span>堆内存</span><b>{{ heapMB ? heapMB + ' MB' : '—' }}</b></div>
      </div>
      <div class="sp-actions">
        <button type="button" class="sp-btn" :disabled="!graphData" @click="measureRedraw">测试重绘</button>
        <button type="button" class="sp-btn primary" @click="reload">重新生成</button>
      </div>
      <div class="sp-tip">大图自动开启层级二分索引 / LOD（保留异形卡片轮廓、完整连线与数量圆点） / 拖拽快照 CSS 合成层平移（不重绘 Canvas） / 流光点动画（精灵贴图 + 30fps 节流 + 最多 800 条边）</div>
    </div>

    <div class="sp-graph">
      <task-graph v-if="graphData" :graph="graphData" :features="graphFeatures" />
      <div v-if="loading" class="sp-loading">
        <span class="sp-spin" aria-hidden="true" />
        <span>正在生成 {{ n.toLocaleString() }} 节点压测数据… {{ Math.round(genPct * 100) }}%</span>
      </div>
    </div>
  </div>
</template>

<script>
import { TaskGraph } from '@graph/org-graph';
import { makeStressGraph } from '@graph/org-graph/core';

const waitFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const waitFrames = async (k) => { for (let i = 0; i < k; i++) await waitFrame(); for (let i = 0; i < k; i++) await waitFrame(); };

export default {
  name: 'OrgGraphStress',
  components: { TaskGraph },
  data() {
    return {
      presets: [
        { n: 10000, label: '1 万' },
        { n: 100000, label: '10 万' },
        { n: 1000000, label: '100 万' }
      ],
      n: 100000,
      graphData: null,
      loading: false,
      genPct: 0,
      genMs: 0,
      buildMs: 0,
      fps: 0,
      heapMB: 0,
      stats: { items: null, drawMs: null },
      graphFeatures: { export: false, import: false }
    };
  },
  mounted() {
    this.token = 0
    this._fpsRaf = 0
    this._fpsFrames = 0
    this._fpsLast = performance.now()
    const fpsTick = (now) => {
      this._fpsFrames += 1
      if (now - this._fpsLast >= 500) {
        this.fps = Math.round((this._fpsFrames * 1000) / (now - this._fpsLast))
        this._fpsFrames = 0
        this._fpsLast = now
      }
      this._fpsRaf = requestAnimationFrame(fpsTick)
    }
    this._fpsRaf = requestAnimationFrame(fpsTick)
    this._statsTimer = setInterval(() => {
      const dbg = typeof window !== 'undefined' ? window.__graphDebug : null
      if (dbg && typeof dbg.stats === 'function') {
        const st = dbg.stats()
        this.stats = { items: st.items, drawMs: st.drawMs }
      }
      if (typeof performance !== 'undefined' && performance.memory) {
        this.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576)
      }
    }, 500)
    const q = Number(this.$route && this.$route.query && this.$route.query.n)
    if (q && Number.isFinite(q) && q > 0) this.n = q
    this.reload()
  },
  beforeUnmount() {
    this.token += 1
    if (this._fpsRaf) cancelAnimationFrame(this._fpsRaf)
    if (this._statsTimer) clearInterval(this._statsTimer)
  },
  methods: {
    setCount(n) {
      if (this.n === n && this.graphData) return
      this.n = n
      this.reload()
    },
    async reload() {
      const token = ++this.token
      this.loading = true
      this.graphData = null
      this.genPct = 0
      this.genMs = 0
      this.buildMs = 0
      this.stats = { items: null, drawMs: null }
      await this.$nextTick()
      const t0 = performance.now()
      let graph = null
      try {
        graph = await makeStressGraph(this.n, (p) => { if (token === this.token) this.genPct = p })
      } catch (e) {
        if (token === this.token) this.loading = false
        return
      }
      if (token !== this.token) return
      this.genMs = Math.round(performance.now() - t0)
      // 冻结压测数据：避免 Vue 2 对 50 万任务对象做深响应式遍历（Vue 3 也跳过代理）
      const freezeStressGraph = (g) => {
        try {
          const tasks = g.tasks
          for (let i = 0; i < tasks.length; i++) Object.freeze(tasks[i])
          Object.freeze(tasks)
          Object.freeze(g.school)
          Object.freeze(g)
        } catch (e) { /* ignore */ }
        return g
      }
      freezeStressGraph(graph)
      const t1 = performance.now()
      this.graphData = graph
      this.loading = false
      await this.$nextTick()
      await waitFrames(2)
      if (token !== this.token) return
      this.buildMs = Math.round(performance.now() - t1)
      const dbg = window.__graphDebug
      if (dbg && typeof dbg.stats === 'function') {
        const st = dbg.stats()
        this.stats = { items: st.items, drawMs: st.drawMs }
      }
    },
    measureRedraw() {
      const dbg = window.__graphDebug
      if (!dbg || typeof dbg.redraw !== 'function') return
      const ms = dbg.redraw()
      this.stats = { items: dbg.stats().items, drawMs: ms }
    }
  }
};
</script>

<style scoped>
.stress-page {
  height: 100%;
  box-sizing: border-box;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #f4f7f9;
}
.sp-graph {
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.sp-panel {
  position: fixed;
  right: 16px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 80;
  width: 264px;
  padding: 14px 14px 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid #e3ebf2;
  box-shadow: 0 18px 44px -18px rgba(16, 24, 40, 0.38);
  font: 13px/1.5 'Microsoft YaHei', 'PingFang SC', sans-serif;
  color: #16202b;
}
.sp-hd {
  font-size: 15px;
  font-weight: 700;
  margin-bottom: 10px;
}
.sp-cap {
  font-size: 12px;
  font-weight: 600;
  color: #6b7a90;
  margin-bottom: 6px;
}
.sp-presets {
  display: flex;
  gap: 6px;
}
.sp-presets button {
  flex: 1;
  height: 30px;
  border: 1px solid #e0e4ea;
  border-radius: 8px;
  background: #fff;
  color: #4e5969;
  font: inherit;
  cursor: pointer;
}
.sp-presets button.on {
  border-color: #16c2a3;
  background: #e9faf5;
  color: #0e8b74;
  font-weight: 700;
}
.sp-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 10px;
}
.sp-tile {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 7px 9px;
  border-radius: 9px;
  background: #f6f9fb;
}
.sp-tile span {
  font-size: 11px;
  color: #6b7a90;
}
.sp-tile b {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.sp-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.sp-btn {
  flex: 1;
  height: 32px;
  border: 1px solid #e0e4ea;
  border-radius: 8px;
  background: #fff;
  color: #4e5969;
  font: inherit;
  cursor: pointer;
}
.sp-btn.primary {
  border-color: #16c2a3;
  background: #16c2a3;
  color: #fff;
  font-weight: 600;
}
.sp-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.sp-tip {
  margin-top: 8px;
  font-size: 11px;
  line-height: 1.5;
  color: #93a3b1;
}
.sp-loading {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.86);
  font-size: 16px;
  font-weight: 600;
  color: #0e8b74;
}
.sp-spin {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 3px solid #c9f3e8;
  border-top-color: #16c2a3;
  animation: sp-rot 0.8s linear infinite;
}
@keyframes sp-rot {
  to {
    transform: rotate(360deg);
  }
}
</style>
