<template>
  <!-- 图谱加载层：数据阶段（宿主接管）+ 渲染阶段（引擎进度）共用一条进度展示；
       视觉与导出进度浮层（core/export/lib/progress.js）保持一致（4px 实色条 + 来回动画）。 -->
  <transition name="rg-load-fade">
    <div v-if="visible" class="rg-loading" :class="{ 'is-done': done, 'is-preview': preview }" role="status" aria-live="polite">
      <div class="rg-loading-card">
        <div class="rg-loading-title">{{ title }}</div>
        <div v-if="text" class="rg-loading-sub">{{ text }}</div>
        <div v-if="mode === 'ring'" class="rg-loading-ring">
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle class="rg-loading-ring-track" cx="24" cy="24" r="20" />
            <circle
              class="rg-loading-ring-bar"
              :class="{ 'is-indeterminate': pct == null }"
              cx="24"
              cy="24"
              r="20"
              :style="ringStyle"
            />
          </svg>
          <b>{{ pct == null ? '…' : Math.round(pct) + '%' }}</b>
        </div>
        <template v-else>
          <div class="rg-loading-info">
            <b>{{ percentLabel }}</b>
          </div>
          <div class="rg-loading-track">
            <i
              class="rg-loading-bar"
              :class="{ 'is-indeterminate': pct == null }"
              :style="pct == null ? {} : { width: pct + '%' }"
            />
          </div>
        </template>
        <div v-if="done && doneText" class="rg-loading-done">{{ doneText }}</div>
      </div>
    </div>
  </transition>
</template>

<script>
/**
 * 图谱加载进度层（Vue 层组件，不依赖引擎 DOM）。
 *
 * 由 index.vue 根据宿主 loading / 引擎构建进度合成状态后传入：
 *   visible  是否显示
 *   title    标题（空 = 不显示）
 *   text     当前阶段文案
 *   percent  0–100；null = 不确定进度（条/环来回走）
 *   mode     bar（默认）| ring
 *   done     完成态（显示 doneText）
 */
export default {
  name: 'GraphLoadingOverlay',
  props: {
    visible: { type: Boolean, default: false },
    title: { type: String, default: '' },
    text: { type: String, default: '' },
    percent: { type: Number, default: null },
    mode: { type: String, default: 'bar' },
    done: { type: Boolean, default: false },
    doneText: { type: String, default: '' },
    /** 设置面板「加载」页签的预览：临时盖在设置弹窗之上 */
    preview: { type: Boolean, default: false }
  },
  computed: {
    /** 夹到 0–100；null 表示不确定进度 */
    pct() {
      if (this.percent == null) return null;
      const n = Number(this.percent);
      if (!Number.isFinite(n)) return null;
      return Math.max(0, Math.min(100, n));
    },
    percentLabel() {
      return this.pct == null ? '进度: …' : '进度: ' + Math.round(this.pct) + '%';
    },
    /** 环形进度：r=20 → 周长约 125.6，按百分比扣 stroke-dashoffset */
    ringStyle() {
      if (this.pct == null) return {};
      return { strokeDashoffset: String(125.6 * (1 - this.pct / 100)) };
    }
  }
};
</script>
