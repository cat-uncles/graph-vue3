<template>
  <div class="rgf-panel" :style="panelStyle" @click.stop @mousedown.stop>
    <div class="rgf-hd">
      <b>筛选</b>
      <button class="rgf-close" type="button" title="关闭" @click="$emit('close')">✕</button>
    </div>

    <div class="rgf-content">
      <input v-model="keyword" class="rgf-input" type="text" placeholder="搜索节点名 / 标签" @input="emitUpdate" />

      <div class="rgf-sec">
        <div class="rgf-title">节点 <span>{{ values.length }}/{{ columnNodes.length }}</span></div>
        <label v-for="node in columnNodes" :key="node.id" class="rgf-row">
          <input type="checkbox" :value="node.id" v-model="values" @change="emitUpdate" />
          <span class="rgf-label">{{ node.label }}</span>
          <span v-if="node.badge" class="rgf-badge">{{ node.badge }}</span>
        </label>
        <div v-if="!columnNodes.length" class="rgf-empty">没有节点</div>
      </div>

      <div v-for="field in attrFields" :key="field.key" class="rgf-sec">
        <div class="rgf-title">{{ field.label }}</div>
        <label v-for="opt in field.options" :key="opt.value" class="rgf-row">
          <input type="checkbox" :value="opt.value" v-model="attrs[field.key]" @change="emitUpdate" />
          <span class="rgf-label">{{ opt.label }}</span>
        </label>
      </div>
    </div>

    <div class="rgf-ft">
      <button class="rgf-btn" type="button" @click="selectAll">全选</button>
      <button class="rgf-btn" type="button" @click="reset">重置</button>
      <button class="rgf-btn primary" type="button" @click="$emit('close')">关闭</button>
    </div>
  </div>
</template>

<script>
/**
 * 导出面板的「列内筛选」面板 —— 替代原版注入的 `GraphColumnMenu`。
 *
 * 原版把画布列头那份筛选面板注入进导出弹窗；radialGraph 的列头筛选是引擎
 * 直接建的 DOM（不是 Vue 组件），这里按同一套语义重写一份：
 *
 *     keyword   节点名 / 标签模糊匹配
 *     values    勾选的节点（值是节点 id）
 *     attrs     勾选的属性值（{ 字段key: [值…] }）
 *
 * 条件由宿主的 `filtering.passes` 判定；本组件只负责编辑与回传。
 *
 * props  request  { column, kind:'filter', rect }  锚点
 *        bounds   对话框矩形（可选，用于把面板夹在弹窗内）
 *        filter   当前列已有条件
 *        nodes    可筛节点（宿主的 nodeOf 形状；带 column 时只显示当前列）
 *        fields   可筛属性字段（带 options）
 * 事件   update(column, filter) / close
 */
export default {
  name: 'GraphExportFilterPanel',
  props: {
    request: {
      type: Object,
      default: null
    },
    bounds: {
      type: Object,
      default: null
    },
    filter: {
      type: Object,
      default: null
    },
    nodes: {
      type: Array,
      default: () => []
    },
    fields: {
      type: Array,
      default: () => []
    }
  },
  data() {
    return {
      keyword: '',
      values: [],
      attrs: {}
    };
  },
  computed: {
    columnNodes() {
      const column = this.request && this.request.column;
      const list = this.nodes || [];
      if (!column) return list;
      const matched = list.filter(node => node && (node.column == null || String(node.column) === String(column)));
      return matched.length ? matched : list;
    },
    attrFields() {
      return (this.fields || []).filter(field => field && Array.isArray(field.options) && field.options.length);
    },
    panelStyle() {
      const rect = this.request && this.request.rect;
      const width = 280;
      const maxHeight = 360;
      let left = rect ? rect.x : 80;
      let top = rect ? rect.y + rect.height + 6 : 80;
      const bounds = this.bounds;
      const maxRight = bounds ? bounds.right : window.innerWidth;
      const maxBottom = bounds ? bounds.bottom : window.innerHeight;
      if (left + width > maxRight - 8) left = Math.max(8, maxRight - width - 8);
      if (top + maxHeight > maxBottom - 8) top = Math.max(8, maxBottom - maxHeight - 8);
      return { left: left + 'px', top: top + 'px', width: width + 'px' };
    }
  },
  mounted() {
    this.initFromFilter();
    this.onDocMouseDown = event => {
      const target = event.target;
      if (!target) return;
      if (this.$el && this.$el.contains(target)) return;
      if (target.closest && target.closest('.node-filter')) return;
      this.$emit('close');
    };
    this.onKeydown = event => {
      if (event.key === 'Escape') this.$emit('close');
    };
    document.addEventListener('mousedown', this.onDocMouseDown);
    document.addEventListener('keydown', this.onKeydown);
  },
  beforeUnmount() {
    document.removeEventListener('mousedown', this.onDocMouseDown);
    document.removeEventListener('keydown', this.onKeydown);
  },
  methods: {
    initFromFilter() {
      const filter = this.filter || {};
      this.keyword = filter.keyword || '';
      this.values = Array.isArray(filter.values) ? filter.values.slice() : [];
      const attrs = {};
      (this.fields || []).forEach(field => {
        const src = (filter.attrs || {})[field.key];
        attrs[field.key] = Array.isArray(src) ? src.slice() : [];
      });
      this.attrs = attrs;
    },
    emitUpdate() {
      const column = this.request && this.request.column;
      if (!column) return;
      const attrs = {};
      Object.keys(this.attrs).forEach(key => {
        attrs[key] = (this.attrs[key] || []).slice();
      });
      this.$emit('update', column, {
        keyword: this.keyword,
        values: this.values.slice(),
        attrs: attrs
      });
    },
    selectAll() {
      this.values = this.columnNodes.map(node => node.id);
      const attrs = {};
      this.attrFields.forEach(field => {
        attrs[field.key] = field.options.map(opt => opt.value);
      });
      this.attrs = attrs;
      this.emitUpdate();
    },
    reset() {
      this.keyword = '';
      this.values = [];
      const attrs = {};
      (this.fields || []).forEach(field => {
        attrs[field.key] = [];
      });
      this.attrs = attrs;
      this.emitUpdate();
    }
  }
};
</script>

<style scoped>
.rgf-panel{position:fixed;z-index:3100;display:flex;flex-direction:column;box-sizing:border-box;
  border:1px solid #e5e6eb;border-radius:8px;background:#fff;box-shadow:0 12px 32px rgba(0,0,0,.16);
  color:#1d2129;font-family:inherit;font-size:12px;line-height:18px}
.rgf-hd{display:flex;align-items:center;justify-content:space-between;padding:8px 10px 6px;
  border-bottom:1px solid #f0f2f5;font-size:13px}
.rgf-close{width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;
  color:#86909c;font-size:12px;line-height:1;cursor:pointer}
.rgf-close:hover{background:#f2f3f5;color:#1d2129}
.rgf-content{display:flex;flex-direction:column;gap:8px;padding:8px 10px;overflow:auto;max-height:300px}
.rgf-input{height:28px;padding:0 8px;border:1px solid #dcdcdc;border-radius:4px;background:#fff;
  color:#1d2129;font-family:inherit;font-size:12px;outline:none;box-sizing:border-box}
.rgf-input:focus{border-color:#0052d9;box-shadow:0 0 0 2px rgba(0,82,217,.1)}
.rgf-sec{display:flex;flex-direction:column;gap:2px}
.rgf-title{display:flex;align-items:center;justify-content:space-between;color:#4b5563;font-weight:600;
  padding:2px 0}
.rgf-title span{color:#86909c;font-weight:400}
.rgf-row{display:flex;align-items:center;gap:6px;padding:3px 2px;border-radius:4px;cursor:pointer}
.rgf-row:hover{background:#f6f9ff}
.rgf-row input{flex:none;margin:0;accent-color:#0052d9}
.rgf-label{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rgf-badge{flex:none;padding:0 4px;border-radius:3px;background:#fff3e8;color:#e37318;font-size:10px}
.rgf-empty{padding:12px 0;text-align:center;color:#86909c}
.rgf-ft{display:flex;justify-content:flex-end;gap:6px;padding:8px 10px;border-top:1px solid #f0f2f5}
.rgf-btn{height:26px;padding:0 10px;border:1px solid #dcdcdc;border-radius:4px;background:#fff;
  color:#4b5563;font-family:inherit;font-size:12px;cursor:pointer}
.rgf-btn:hover{border-color:#0052d9;color:#0052d9}
.rgf-btn.primary{border-color:#0052d9;background:#0052d9;color:#fff}
.rgf-btn.primary:hover{background:#266fe8;border-color:#266fe8;color:#fff}
</style>
