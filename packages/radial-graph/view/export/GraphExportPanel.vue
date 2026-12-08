<template>
  <div v-if="visible" class="rg-export-mask" @click.self="onMaskClick">
    <div class="rg-export-panel" role="dialog" aria-modal="true" aria-label="导出图谱">
      <div class="rg-export-hd">
        <div>
          <h3 class="rg-export-title">{{ title }}</h3>
          <p class="rg-export-hint">{{ hint }}</p>
        </div>
        <button class="rg-export-close" type="button" title="关闭" @click="close">✕</button>
      </div>

      <section v-if="dataItems.length" class="rg-export-group">
        <div class="rg-export-group-title">数据（整份图谱）</div>
        <div class="rg-export-grid">
          <button
            v-for="item in dataItems"
            :key="item.key"
            class="rg-export-item"
            type="button"
            :disabled="!!busyFormat || !hasData"
            @click="run(item.key)"
          >
            <span class="rg-export-item-name">{{ item.label }}</span>
            <span class="rg-export-item-desc">{{ item.desc }}</span>
            <span class="rg-export-item-ext">{{ item.hint }}</span>
          </button>
        </div>
      </section>

      <section v-if="imageItems.length" class="rg-export-group">
        <div class="rg-export-group-title">图片（当前视图）</div>
        <div class="rg-export-grid">
          <button
            v-for="item in imageItems"
            :key="item.key"
            class="rg-export-item"
            type="button"
            :disabled="!!busyFormat || !canvas"
            @click="run(item.key)"
          >
            <span class="rg-export-item-name">{{ item.label }}</span>
            <span class="rg-export-item-desc">{{ item.desc }}</span>
            <span class="rg-export-item-ext">{{ item.hint }}</span>
          </button>
        </div>
      </section>

      <div class="rg-export-ft">
        <span class="rg-export-status" :class="{ 'is-error': !!error }">{{ error || status }}</span>
        <button class="rg-export-done" type="button" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script>
/**
 * 图谱导出面板（弹窗）—— 所有导出格式集中在这里，按需显隐、可编程调用。
 *
 *   <graph-export-panel
 *     ref="exportPanel"
 *     :visible.sync="visible"
 *     :graph-data="{ cols }"
 *     :canvas="canvas"
 *     name="专业能力图谱"
 *     :formats="['excel', 'word', 'xmind', 'json', 'png', 'svg', 'pdf']"
 *   />
 *
 *   this.$refs.exportPanel.open()          // 打开
 *   this.$refs.exportPanel.exportAs('png') // 不开面板直接导出
 *
 * props 控制：
 *   visible     面板显隐（.sync）
 *   graphData   radialGraph 的 { cols }
 *   canvas      引擎画布（图片类用；缺省时图片项禁用）
 *   name        文件名前缀（不含扩展名）
 *   formats     显示哪些格式（不传 = 全部）
 *
 * 事件：update:visible / close / success({format,label}) / error({format,error})
 */
/* 直接引各格式的包装文件（不走 barrel，避免 barrel 再导出本组件造成循环） */
import { exportExcel } from '@graph/radial-graph/core/export/exportExcel';
import { exportWord } from '@graph/radial-graph/core/export/exportWord';
import { exportXmind } from '@graph/radial-graph/core/export/exportXmind';
import { exportJson } from '@graph/radial-graph/core/export/exportJson';
import { exportPng } from '@graph/radial-graph/core/export/exportPng';
import { exportSvg } from '@graph/radial-graph/core/export/exportSvg';
import { exportPdf } from '@graph/radial-graph/core/export/exportPdf';

const DATA_ITEMS = [
  { key: 'excel', label: 'Excel 表格', hint: '.xlsx', desc: '列 + 节点 + 连线，按列铺行' },
  { key: 'word', label: 'Word 文档', hint: '.docx', desc: '与 Excel 同一套表格口径' },
  { key: 'xmind', label: 'XMind 脑图', hint: '.xmind', desc: '按父子关系导出树' },
  { key: 'json', label: 'JSON 数据', hint: '.json', desc: '可直接再导入的列数据' }
];

const IMAGE_ITEMS = [
  { key: 'png', label: 'PNG 图片', hint: '.png', desc: '当前视图，白底' },
  { key: 'svg', label: 'SVG 图片', hint: '.svg', desc: '当前视图，可缩放' },
  { key: 'pdf', label: 'PDF 文档', hint: '.pdf', desc: '当前视图，单页' }
];

const ALL_KEYS = DATA_ITEMS.concat(IMAGE_ITEMS).map(item => item.key);

/** 引擎画布是透明的：图片导出先铺白底（JPEG / PDF 的透明区域会变黑） */
function flattenToWhite(source) {
  if (!source) return null;
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  return out;
}

function safeName(name) {
  return String(name || '能力图谱').replace(/[\\/:*?"<>|]/g, '_') || '能力图谱';
}

export default {
  name: 'GraphExportPanel',
  props: {
    /** 面板显隐 —— 用 :visible.sync 控制 */
    visible: {
      type: Boolean,
      default: false
    },
    /** radialGraph 的 { cols } */
    graphData: {
      type: Object,
      default: null
    },
    /** 引擎画布；缺省时图片类格式禁用 */
    canvas: {
      type: Object,
      default: null
    },
    /** 文件名前缀（不含扩展名） */
    name: {
      type: String,
      default: '能力图谱'
    },
    title: {
      type: String,
      default: '导出图谱'
    },
    hint: {
      type: String,
      default: '数据类导出整份图谱；图片类导出当前视图画布（白底）'
    },
    /** 显示哪些格式，如 ['excel', 'png']；不传 = 全部 */
    formats: {
      type: Array,
      default: () => ALL_KEYS.slice()
    },
    /** 点遮罩是否关闭 */
    closeOnMask: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      /** 正在导出的格式 key（空 = 空闲） */
      busyFormat: '',
      error: '',
      status: ''
    };
  },
  computed: {
    hasData() {
      return !!(this.graphData && Array.isArray(this.graphData.nodes) && this.graphData.nodes.length);
    },
    dataItems() {
      return DATA_ITEMS.filter(item => this.formats.indexOf(item.key) >= 0);
    },
    imageItems() {
      return IMAGE_ITEMS.filter(item => this.formats.indexOf(item.key) >= 0);
    }
  },
  watch: {
    visible(val) {
      if (!val) return;
      this.error = '';
      this.status = '';
    }
  },
  mounted() {
    this.onKeydown = event => {
      if (event.key === 'Escape' && this.visible) this.close();
    };
    document.addEventListener('keydown', this.onKeydown);
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.onKeydown);
  },
  methods: {
    /** 打开面板（面板自带 visible prop，也可由父级 .sync 控制） */
    open() {
      this.$emit('update:visible', true);
    },
    close() {
      this.$emit('update:visible', false);
      this.$emit('close');
    },
    toggle() {
      if (this.visible) this.close();
      else this.open();
    },
    onMaskClick() {
      if (this.closeOnMask) this.close();
    },
    /** 供外部直接调用：exportAs('excel') —— 不依赖面板是否打开 */
    exportAs(format) {
      return this.run(format);
    },
    async run(format) {
      if (this.busyFormat) return;
      if (ALL_KEYS.indexOf(format) < 0) {
        this.error = '未知导出格式：' + format;
        return;
      }
      const graph = this.graphData && Array.isArray(this.graphData.nodes)
        ? this.graphData : { nodes: [], links: [] };
      if (!graph.nodes.length) {
        this.error = '暂无可导出的图谱数据';
        return;
      }
      const label = this.labelOf(format);
      this.busyFormat = format;
      this.error = '';
      this.status = '正在导出' + label + '…';
      try {
        await this.dispatch(format, graph, label);
        this.status = '已导出：' + label;
        this.$emit('success', { format, label });
      } catch (e) {
        this.error = (e && (e.message || e.msg)) || '导出失败';
        this.status = '';
        this.$emit('error', { format, error: e });
      } finally {
        this.busyFormat = '';
      }
    },
    labelOf(format) {
      const item = DATA_ITEMS.concat(IMAGE_ITEMS).find(entry => entry.key === format);
      return item ? item.label : format;
    },
    dispatch(format, graph, label) {
      const base = safeName(this.name || label);
      const graphData = graph;
      if (format === 'excel') {
        return exportExcel({ graphData, filename: base + '.xlsx', sheetName: base });
      }
      if (format === 'word') {
        return exportWord({ graphData, filename: base + '.docx', sheetName: base });
      }
      if (format === 'xmind') {
        return exportXmind({ graphData, filename: base + '.xmind', title: base });
      }
      if (format === 'json') {
        return Promise.resolve(exportJson({ graphData, filename: base + '.json' }));
      }
      const canvas = flattenToWhite(this.canvas);
      if (!canvas) throw new Error('画布未就绪，无法导出图片');
      if (format === 'png') return exportPng({ canvas, filename: base + '.png' });
      if (format === 'svg') return exportSvg({ canvas, filename: base + '.svg' });
      if (format === 'pdf') return exportPdf({ canvas, filename: base + '.pdf' });
      throw new Error('未知导出格式：' + format);
    }
  }
};
</script>

<style>
/* 导出面板（全局样式，类名统一 rg-export- 前缀；变量带兜底，脱离 radialGraph 也能用） */
.rg-export-mask{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;
  padding:24px;background:rgba(15,23,42,.35);backdrop-filter:blur(2px)}
.rg-export-panel{width:min(600px,100%);max-height:min(80vh,640px);overflow:auto;box-sizing:border-box;
  padding:20px 22px 16px;border-radius:16px;background:#fff;box-shadow:0 24px 64px rgba(15,23,42,.28);
  color:var(--txt,#1d2129);font-family:inherit}
.rg-export-hd{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.rg-export-title{margin:0;font-size:16px;font-weight:700;line-height:24px}
.rg-export-hint{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--txt2,#4e5969)}
.rg-export-close{flex:none;width:28px;height:28px;border:0;border-radius:8px;background:#f2f3f5;
  color:var(--txt2,#4e5969);font-size:14px;line-height:1;cursor:pointer;transition:.16s}
.rg-export-close:hover{background:#e7e9ec;color:var(--txt,#1d2129)}
.rg-export-group{margin-top:18px}
.rg-export-group-title{margin-bottom:8px;font-size:12px;font-weight:600;color:var(--txt2,#4e5969)}
.rg-export-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media (max-width:520px){.rg-export-grid{grid-template-columns:1fr}}
.rg-export-item{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px;
  padding:12px 14px;border:1px solid var(--line,#e5e7eb);border-radius:12px;background:#fff;
  text-align:left;font-family:inherit;cursor:pointer;transition:.16s}
.rg-export-item:hover:not(:disabled){border-color:var(--blue,#2f6fe4);box-shadow:0 8px 20px rgba(47,111,228,.12)}
.rg-export-item:disabled{opacity:.45;cursor:not-allowed}
.rg-export-item-name{font-size:13px;font-weight:600;color:var(--txt,#1d2129)}
.rg-export-item-desc{font-size:11px;line-height:16px;color:var(--txt2,#4e5969)}
.rg-export-item-ext{position:absolute;top:12px;right:14px;font-size:11px;color:var(--txt3,#8f959e)}
.rg-export-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:20px;
  padding-top:12px;border-top:1px solid var(--line,#e5e7eb)}
.rg-export-status{min-height:18px;font-size:12px;color:var(--txt2,#4e5969)}
.rg-export-status.is-error{color:#d54941}
.rg-export-done{height:32px;padding:0 18px;border:0;border-radius:8px;background:var(--blue,#2f6fe4);
  color:#fff;font-size:13px;font-family:inherit;cursor:pointer;transition:.16s}
.rg-export-done:hover{filter:brightness(1.06)}
</style>
