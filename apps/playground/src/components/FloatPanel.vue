<template>
  <section
    ref="panel"
    class="float-panel"
    :class="[side, { collapsed, dragging, moved: !!pos }]"
    :style="panelStyle"
  >
    <header class="fp-head" @pointerdown="startDrag">
      <span class="fp-grip" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
      <slot name="title"><span class="fp-title">{{ title }}</span></slot>
      <button type="button" class="fp-toggle" :title="collapsed ? '展开' : '收起'" @click.stop="toggle">
        {{ collapsed ? '▸' : '▾' }}
      </button>
    </header>
    <div v-show="!collapsed" class="fp-body">
      <slot />
    </div>
  </section>
</template>

<script>
/*
 * 可拖拽悬浮窗容器：标题栏（含抓手）按住拖动，位置 / 折叠状态记到 localStorage。
 * side 决定初始贴边（left / right），第一次拖动后改为显式 left/top 并夹在视口内。
 */
const MARGIN = 10;

export default {
  name: 'FloatPanel',
  props: {
    title: { type: String, default: '' },
    side: { type: String, default: 'left' }, // left | right
    width: { type: String, default: 'auto' },
    storageKey: { type: String, default: '' },
    defaultCollapsed: { type: Boolean, default: false }
  },
  data() {
    return {
      collapsed: this.defaultCollapsed,
      pos: null, // { x, y } 显式位置；null = 按 side 贴边
      dragging: false,
      drag: null
    };
  },
  computed: {
    panelStyle() {
      const s = {};
      if (this.width && this.width !== 'auto') s.width = this.width;
      if (this.pos) {
        s.left = this.pos.x + 'px';
        s.top = this.pos.y + 'px';
        s.right = 'auto';
      }
      return s;
    }
  },
  mounted() {
    this.restore();
  },
  methods: {
    restore() {
      if (!this.storageKey) return;
      try {
        const raw = window.localStorage.getItem(this.storageKey);
        if (!raw) return;
        const st = JSON.parse(raw);
        if (typeof st.collapsed === 'boolean') this.collapsed = st.collapsed;
        if (st.pos && Number.isFinite(st.pos.x) && Number.isFinite(st.pos.y)) {
          this.pos = { x: st.pos.x, y: st.pos.y };
          this.$nextTick(this.clampIntoView);
        }
      } catch (e) { /* ignore */ }
    },
    save() {
      if (!this.storageKey) return;
      try {
        window.localStorage.setItem(this.storageKey, JSON.stringify({ collapsed: this.collapsed, pos: this.pos }));
      } catch (e) { /* ignore */ }
    },
    toggle() {
      this.collapsed = !this.collapsed;
      this.save();
    },
    startDrag(e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('.fp-toggle')) return;
      const el = this.$refs.panel;
      if (!el) return;
      const r = el.getBoundingClientRect();
      this.pos = { x: r.left, y: r.top };
      this.drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      this.dragging = true;
      window.addEventListener('pointermove', this.onMove);
      window.addEventListener('pointerup', this.endDrag);
      window.addEventListener('pointercancel', this.endDrag);
      if (e.cancelable) e.preventDefault();
    },
    onMove(e) {
      if (!this.dragging || !this.drag) return;
      const el = this.$refs.panel;
      const w = el ? el.offsetWidth : 0;
      const h = el ? el.offsetHeight : 0;
      const maxX = Math.max(MARGIN, window.innerWidth - w - MARGIN);
      const maxY = Math.max(MARGIN, window.innerHeight - h - MARGIN);
      this.pos = {
        x: Math.min(maxX, Math.max(MARGIN, e.clientX - this.drag.dx)),
        y: Math.min(maxY, Math.max(MARGIN, e.clientY - this.drag.dy))
      };
    },
    endDrag() {
      if (!this.dragging) return;
      this.dragging = false;
      this.drag = null;
      window.removeEventListener('pointermove', this.onMove);
      window.removeEventListener('pointerup', this.endDrag);
      window.removeEventListener('pointercancel', this.endDrag);
      this.clampIntoView();
      this.save();
    },
    clampIntoView() {
      if (!this.pos) return;
      const el = this.$refs.panel;
      if (!el) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      this.pos = {
        x: Math.min(Math.max(MARGIN, window.innerWidth - w - MARGIN), Math.max(MARGIN, this.pos.x)),
        y: Math.min(Math.max(MARGIN, window.innerHeight - h - MARGIN), Math.max(MARGIN, this.pos.y))
      };
    }
  }
};
</script>

<style scoped>
.float-panel {
  position: fixed;
  z-index: 3000;
  display: flex;
  flex-direction: column;
  /* 宽度由内容撑开（不折行、不出滚动条）；两个使用方都不传固定 width */
  width: max-content;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  background: rgba(255, 255, 255, 0.93);
  box-shadow: 0 14px 38px rgba(30, 70, 140, 0.18), 0 2px 6px rgba(30, 70, 140, 0.08);
  backdrop-filter: blur(12px);
  overflow: hidden;
  font: 12px/1.5 'Microsoft YaHei', 'PingFang SC', sans-serif;
  color: #33425c;
  white-space: nowrap;
  transition: box-shadow 0.16s ease;
}

.float-panel.left { left: 14px; top: 14px; }
.float-panel.right { right: 14px; top: 14px; }
.float-panel.moved { right: auto; }

.float-panel.dragging {
  box-shadow: 0 22px 56px rgba(30, 70, 140, 0.3);
  user-select: none;
}

.fp-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px 8px 12px;
  background: linear-gradient(180deg, #f7faff, #eef4fd);
  border-bottom: 1px solid #e5edf9;
  cursor: grab;
  touch-action: none;
}

.float-panel.dragging .fp-head {
  cursor: grabbing;
}

/* 拖动抓手（六点） */
.fp-grip {
  flex: none;
  display: grid;
  grid-template-columns: repeat(2, 3px);
  grid-template-rows: repeat(3, 3px);
  gap: 2px;
  padding: 2px;
  opacity: 0.55;
}

.fp-grip i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #8fa6c8;
}

.fp-title {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.6px;
  color: #2f6fe4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fp-toggle {
  flex: none;
  width: 22px;
  height: 22px;
  border: 1px solid rgba(75, 129, 255, 0.22);
  border-radius: 7px;
  background: #fff;
  color: #2f6fe4;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  transition: 0.15s;
}

.fp-toggle:hover {
  background: #e8f0ff;
  border-color: rgba(75, 129, 255, 0.45);
}

.fp-body {
  flex: none;
  /* 不滚动、不折行：文字全部展示，面板宽度由内容撑开 */
  overflow: visible;
  padding: 10px 12px 12px;
  white-space: nowrap;
}
</style>
