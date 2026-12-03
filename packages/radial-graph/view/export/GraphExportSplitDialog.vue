<template>
  <div v-if="visible" class="rg-split-mask" @click.self="onCancel">
    <div class="rg-split-card" role="dialog" aria-modal="true" aria-label="分图导出确认">
      <div class="rg-split-head">
        <b>{{ title }}</b>
        <button type="button" class="rg-split-x" title="取消导出" @click="onCancel">✕</button>
      </div>
      <div class="rg-split-body">
        <p class="rg-split-lead">当前图谱较长，单张导出的文件会非常大（部分看图软件可能打不开）。可以改为分图导出；不接受则按默认方式（单张）导出。</p>
        <ul class="rg-split-facts">
          <li><span>单张导出</span><b>{{ singleText }}</b></li>
          <li><span>分图导出</span><b>{{ splitText }}</b></li>
        </ul>
        <p class="rg-split-tip">分图按从上到下顺序命名：<code>{{ namePrefix }}-1.png</code>、<code>{{ namePrefix }}-2.png</code>…</p>
      </div>
      <div class="rg-split-foot">
        <button type="button" class="rg-split-btn ghost" @click="onCancel">取消导出</button>
        <button type="button" class="rg-split-btn" @click="onChoose('single')">不，按默认导出</button>
        <button type="button" class="rg-split-btn primary" @click="onChoose('split')">分图导出（{{ pages }} 张）</button>
      </div>
    </div>
  </div>
</template>

<script>
/**
 * 长图导出确认：图很长时询问是否改为「分图导出」。
 *
 *   <graph-export-split-dialog
 *     :visible.sync="v"
 *     :info="{ singleText, splitText, pages, namePrefix }"
 *     @choose="mode => …"   // 'split' | 'single'
 *     @cancel="…"           // 取消整次导出
 *   />
 *
 * 是否弹这个框由 radialGraph 的 `exportAskSplit` prop 控制（测试期默认 true，可传 false 关闭）。
 */
export default {
  name: 'GraphExportSplitDialog',
  props: {
    visible: { type: Boolean, default: false },
    title: { type: String, default: '图谱较长，是否分图导出？' },
    info: {
      type: Object,
      default() {
        return {};
      }
    }
  },
  computed: {
    pages() {
      return Math.max(1, Number(this.info && this.info.pages) || 1);
    },
    singleText() {
      const i = this.info || {};
      return (i.singleText || '—');
    },
    splitText() {
      const i = this.info || {};
      return (i.splitText || '—');
    },
    namePrefix() {
      const i = this.info || {};
      return i.namePrefix || '图谱';
    }
  },
  mounted() {
    window.addEventListener('keydown', this.onKeydown);
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeydown);
  },
  methods: {
    onKeydown(e) {
      if (!this.visible) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.onCancel();
      }
    },
    onChoose(mode) {
      this.$emit('choose', mode);
    },
    onCancel() {
      this.$emit('cancel');
    }
  }
};
</script>

<style scoped>
.rg-split-mask {
  position: fixed;
  inset: 0;
  z-index: 2600;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(2px);
}
.rg-split-card {
  width: min(520px, calc(100vw - 48px));
  background: #fff;
  border-radius: 14px;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.28);
  overflow: hidden;
  font-family: inherit;
  color: #1d2129;
}
.rg-split-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 10px;
  font-size: 15px;
}
.rg-split-x {
  border: 0;
  background: transparent;
  color: #86909c;
  font-size: 14px;
  cursor: pointer;
  line-height: 1;
  padding: 4px;
}
.rg-split-x:hover {
  color: #1d2129;
}
.rg-split-body {
  padding: 0 20px 6px;
  font-size: 13px;
  line-height: 20px;
  color: #4e5969;
}
.rg-split-lead {
  margin: 0 0 10px;
}
.rg-split-facts {
  list-style: none;
  margin: 0 0 10px;
  padding: 10px 12px;
  border: 1px solid #eef1f5;
  border-radius: 10px;
  background: #fafbfc;
}
.rg-split-facts li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 0;
}
.rg-split-facts span {
  color: #86909c;
}
.rg-split-facts b {
  font-weight: 600;
  color: #1d2129;
  font-variant-numeric: tabular-nums;
}
.rg-split-tip {
  margin: 0;
  font-size: 12px;
  color: #86909c;
}
.rg-split-tip code {
  background: #f2f3f5;
  border-radius: 4px;
  padding: 1px 4px;
  font-size: 11px;
}
.rg-split-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 20px 18px;
}
.rg-split-btn {
  height: 32px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid #d9def0;
  background: #fff;
  color: #2f6fe4;
  font-size: 13px;
  cursor: pointer;
}
.rg-split-btn:hover {
  background: #f2f6ff;
}
.rg-split-btn.primary {
  background: #2f6fe4;
  border-color: #2f6fe4;
  color: #fff;
}
.rg-split-btn.primary:hover {
  background: #1d56c8;
}
.rg-split-btn.ghost {
  border-color: transparent;
  color: #86909c;
}
.rg-split-btn.ghost:hover {
  background: #f2f3f5;
  color: #4e5969;
}
</style>
