<template>
  <div
    v-if="visible"
    class="rgs-mask"
    @click.self.stop="onMaskClick"
    @pointerdown.stop
    @wheel.stop
    @contextmenu.stop
  >
    <div
      class="rgs-dialog"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      @click.stop
      @pointerdown.stop
      @wheel.stop
      @contextmenu.stop
      @keydown.stop
      @keydown.esc.stop="close"
    >
      <header class="rgs-hd">
        <div class="rgs-hd-text">
          <h3 class="rgs-title">{{ title }}</h3>
          <p class="rgs-sub">左侧选内容，右侧选方式与格式</p>
        </div>
        <button class="rgs-close" type="button" title="关闭" @click="close">✕</button>
      </header>

      <div class="rgs-main">
        <!-- 左：选择内容 -->
        <section v-if="action !== 'live'" class="rgs-left">
          <div v-if="showColumns" class="rgs-cols">
            <div
              v-for="column in columns"
              :key="column.key"
              class="rgs-col"
              :class="{ active: !searching && activeColumn === column.key }"
              role="button"
              tabindex="0"
              :title="columnOnly ? '点击选中 / 取消整列「' + column.label + '」' : '看「' + column.label + '」的节点'"
              @click="onColumnClick(column.key)"
              @keydown.enter="onColumnClick(column.key)"
            >
              <!-- columnOnly（只在列上勾选）时左侧不显示多选框：点列胶囊本身即选中整列 -->
              <span
                v-if="showCheckboxes && !columnOnly"
                class="rgs-check"
                :class="{ on: columnState(column.key).checked, half: columnState(column.key).indeterminate }"
                :aria-checked="columnState(column.key).checked"
                @click.stop="toggleColumn(column.key)"
              />
              <span class="rgs-col-name">{{ column.label }}</span>
              <span class="rgs-col-count">{{ columnPicked(column.key) }}/{{ nodesOfColumn(column.key).length }}</span>
            </div>
          </div>

          <div v-if="showFields && showsFields" class="rgs-fields">
            <span class="rgs-field-label">属性列</span>
            <button
              v-for="field in fields"
              :key="field.key"
              type="button"
              class="rgs-field-chip"
              :class="{ on: fieldChecked(field.key) }"
              :title="'导出时带上「' + field.label + '」'"
              @click="toggleField(field.key)"
            >
              <span v-if="showCheckboxes && !columnOnly" class="rgs-check mini" :class="{ on: fieldChecked(field.key) }" />
              {{ field.label }}
            </button>
          </div>

          <div class="rgs-list-head">
            <span class="rgs-list-title">
              {{ searching ? '搜索结果' : (activeColumnMeta ? activeColumnMeta.label : '节点') }}
              <em>{{ rows.length }}</em>
            </span>
            <label v-if="showSearch" class="rgs-search rgs-search--inline">
              <svg class="rgs-search-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" /><path d="m10.4 10.4 3 3" />
              </svg>
              <input v-model="query" class="rgs-search-input" type="text" placeholder="搜索节点 / 列名 / id" />
              <button v-if="query" class="rgs-clear-input" type="button" title="清空" @click="query = ''">✕</button>
            </label>
            <span v-if="!columnOnly" class="rgs-list-actions">
              <button class="rgs-link" type="button" @click="checkVisible(true)">全选</button>
              <button class="rgs-link" type="button" @click="checkVisible(false)">清空</button>
            </span>
          </div>

          <div class="rgs-list">
            <div
              v-for="row in displayRows"
              :key="row.value"
              class="rgs-node"
              :class="{ on: checkedSet.has(row.value) }"
              role="checkbox"
              :aria-checked="checkedSet.has(row.value)"
              :title="row.title"
              @click="columnOnly ? focusColumn(row.columnKey) : toggleNode(row.value)"
            >
              <span v-if="showCheckboxes && !columnOnly" class="rgs-check" :class="{ on: checkedSet.has(row.value) }" />
              <span class="rgs-node-main">
                <span class="rgs-node-line">
                  <span v-if="row.badge" class="rgs-badge">{{ row.badge }}</span>
                  <span class="rgs-node-name">{{ row.label }}</span>
                  <span v-if="searching" class="rgs-node-col">{{ row.columnName }}</span>
                </span>
                <span v-if="row.meta" class="rgs-node-meta">{{ row.meta }}</span>
              </span>
            </div>
            <div v-if="!rows.length" class="rgs-empty">
              {{ searching ? '没有匹配的节点' : '这一列还没有节点' }}
            </div>
            <div v-else-if="truncated" class="rgs-list-hint">
              结果较多，仅显示前 {{ displayLimit }} 个；请用搜索缩小范围（勾选仍作用于全部匹配项）
            </div>
          </div>
        </section>

        <section v-else class="rgs-left rgs-live">
          <div class="rgs-live-badge">当前视图</div>
          <h4>导出画布上显示的内容</h4>
          <p>忽略勾选范围：图片导出整图长图（当前显示出来的列与节点，不按视口裁剪）；Excel / Word / XMind / JSON 取当前显示出来的节点与顺序。</p>
        </section>

        <!-- 右：导出设置 -->
        <aside class="rgs-right">
          <div class="rgs-sec">
            <div class="rgs-sec-title">导出方式</div>
            <button
              v-for="option in actionOptions"
              :key="option.key"
              type="button"
              class="rgs-action"
              :class="{ on: action === option.key }"
              @click="action = option.key"
            >
              <span class="rgs-radio" :class="{ on: action === option.key }" />
              <span class="rgs-action-body">
                <span class="rgs-action-title">{{ option.title }}</span>
                <span class="rgs-action-desc">{{ option.desc }}</span>
              </span>
            </button>
          </div>

          <div class="rgs-sec">
            <div class="rgs-sec-title">格式</div>
            <div class="rgs-formats">
              <button
                v-for="item in availableFormats"
                :key="item"
                type="button"
                class="rgs-fmt"
                :class="{ on: format === item }"
                @click="format = item"
              >
                <span class="rgs-fmt-name">{{ formatLabels[item] || item }}</span>
                <span class="rgs-fmt-ext">{{ formatExts[item] || '' }}</span>
              </button>
            </div>
            <div v-if="scaleSupported && showScale" class="rgs-quality">
              <div class="rgs-quality-title">{{ format === 'svg' ? '尺寸（宽 px）' : '清晰度' }}</div>
              <div class="rgs-quality-opts">
                <button
                  v-for="option in scaleChoices"
                  :key="option.value"
                  type="button"
                  class="rgs-quality-opt"
                  :class="{ on: currentScale === option.value }"
                  :title="option.hint"
                  @click="setScale(option.value)"
                >{{ option.label }}</button>
              </div>
              <p class="rgs-scale-hint">{{ scaleHint }}</p>
            </div>
          </div>

          <div class="rgs-sec rgs-summary">
            <div class="rgs-sec-title">当前选择</div>
            <template v-if="action !== 'live'">
              <div class="rgs-sum-row"><span>节点</span><b>{{ selectedCount.nodes }}</b></div>
              <div class="rgs-sum-row"><span>列</span><b>{{ selectedCount.columns }}</b></div>
              <div v-if="showFields && showsFields" class="rgs-sum-row"><span>属性列</span><b>{{ checkedFieldCount }}/{{ fields.length }}</b></div>
              <div v-if="action === 'node'" class="rgs-sum-row"><span>目标层</span><b>{{ activeColumnMeta ? activeColumnMeta.label : '未选择' }}</b></div>
              <div v-if="action === 'node'" class="rgs-sum-row"><span>已勾选</span><b>{{ batchCount }} / {{ batchTotal }}</b></div>
              <div v-if="action === 'node'" class="rgs-sum-row" :class="{ 'is-warn': batchCount === 0 }"><span>将生成</span><b>{{ batchCount }} 份</b></div>
            </template>
            <div v-else class="rgs-sum-row"><span>范围</span><b>当前显示</b></div>
          </div>
        </aside>
      </div>

      <footer class="rgs-ft">
        <span class="rgs-status" :class="{ warn: !canExport || !!errorText }">{{ errorText || statusText }}</span>
        <div class="rgs-actions">
          <button class="rgs-btn" type="button" @click="close">取消</button>
          <button class="rgs-btn primary" type="button" :disabled="!canExport" @click="confirm">导出</button>
        </div>
      </footer>
    </div>
  </div>
</template>

<script>
/**
 * **导出弹窗（简约版）** —— 左选内容 / 右设导出。
 *
 * 对比完整版（`GraphExportDialog`）：
 *   · 只保留一个「导出方式」选择（不再分开问「方式」+「范围」）：
 *       勾选内容  只导出左侧勾选的列 / 节点
 *       当前视图  按画布当前显示的内容导出，忽略勾选
 *       逐节点    当前列每个勾选节点各导出一份自己的链路，打包 zip
 *   · 去掉：列内筛选、本列搜索、虚拟列表探针（超 600 行只渲染前 600）
 *
 * 对外契约与完整版一致：`confirm(selection, format, scale, mode, batch)`，
 * `currentSelection()` 可经 ref 取；两种弹窗可在 radialGraph 互换。
 */
import { buildExportSelection, columnValue, nodeValue } from '@graph/radial-graph/core/export/lib/selection.js';
import {
  DEFAULT_EXPORT_SCALE,
  DEFAULT_SVG_SIZE,
  supportsExportScale,
  resolveScaleOptions,
  exportScaleHint
} from '@graph/radial-graph/core/export/exportScales';

const FORMAT_LABELS = {
  svg: 'SVG',
  png: 'PNG',
  xlsx: 'Excel',
  xmind: 'XMind',
  pdf: 'PDF',
  word: 'Word',
  json: 'JSON'
};

const FORMAT_EXTS = {
  svg: '.svg',
  png: '.png',
  xlsx: '.xlsx',
  xmind: '.xmind',
  pdf: '.pdf',
  word: '.docx',
  json: '.json'
};

const DEFAULT_FORMATS = ['svg', 'png', 'xlsx', 'xmind', 'pdf', 'word', 'json'];

const ACTION_ITEMS = [
  { key: 'picked', title: '勾选内容', desc: '只导出左侧勾选的列与节点' },
  { key: 'live', title: '当前视图', desc: '按画布当前显示的内容导出，忽略勾选' },
  { key: 'node', title: '逐节点', desc: '当前列每个勾选节点各导出一份，打包 zip' }
];

function fuzzy(haystack, keyword) {
  const tokens = String(keyword || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const hay = String(haystack || '').toLowerCase();
  return tokens.every(token => hay.indexOf(token) >= 0);
}

export default {
  name: 'GraphExportSimpleDialog',
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    columns: {
      type: Array,
      default: () => []
    },
    nodes: {
      type: Array,
      default: () => []
    },
    fields: {
      type: Array,
      default: () => []
    },
    title: {
      type: String,
      default: '导出图谱'
    },
    formats: {
      type: Array,
      default: () => DEFAULT_FORMATS.slice()
    },
    supportsLive: {
      type: Boolean,
      default: false
    },
    supportsBatch: {
      type: Boolean,
      default: true
    },
    /** 「勾选内容」这一档是否可用 */
    supportsPicked: {
      type: Boolean,
      default: true
    },
    /* ── 格式逐项开关（formats 仍是白名单，这里再单独控制） ── */
    showSvg: { type: Boolean, default: true },
    showPng: { type: Boolean, default: true },
    showXlsx: { type: Boolean, default: true },
    showXmind: { type: Boolean, default: true },
    showPdf: { type: Boolean, default: true },
    showWord: { type: Boolean, default: true },
    showJson: { type: Boolean, default: true },
    /* ── 图片导出档位（PNG 清晰度 / SVG 尺寸）—— 每个档位都由宿主用 props 决定 ── */
    /**
     * PNG「清晰度」档位：数字（倍率），或 `{ value, label?, hint? }`。
     * 不传 = 内置档位；传了就整体替换，宿主可自行裁剪 / 增加 / 改文案。
     */
    pngScales: { type: Array, default: null },
    /** SVG「尺寸」档位：数字（宽 px），或 `{ value, label?, hint? }`；不传 = 内置档位 */
    svgSizes: { type: Array, default: null },
    /** 初始 PNG 清晰度（应出现在 `pngScales` 里）；不传 = 内置默认 */
    defaultPngScale: { type: Number, default: null },
    /** 初始 SVG 宽度（应出现在 `svgSizes` 里）；不传 = 内置默认 */
    defaultSvgSize: { type: Number, default: null },
    /** 是否显示「尺寸 / 清晰度」档位；关掉时按该格式的第一档导出 */
    showScale: { type: Boolean, default: true },
    /* ── 选择区各块的显隐 ── */
    /** 是否显示搜索框 */
    showSearch: { type: Boolean, default: true },
    /** 是否显示列胶囊（class=rgs-cols） */
    showColumns: { type: Boolean, default: true },
    /** 是否显示属性列 */
    showFields: { type: Boolean, default: true },
    /** 是否显示勾选框（列 / 节点 / 属性列） */
    showCheckboxes: { type: Boolean, default: true },
    /**
     * 只在列上勾选：节点行不再单独勾选（也不显示勾选框和列表「全选/清空」），
     * 勾某一列 = 选中该列全部节点；点节点行只切换当前列视图。
     */
    columnOnly: { type: Boolean, default: false },
    /** 宿主回传的导出失败原因（显示在底栏） */
    errorText: { type: String, default: '' },
    closeOnMask: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      action: 'picked',
      format: '',
      /* PNG 清晰度倍率 / SVG 输出宽度各自记一份，切格式不串档 */
      pngScale: this.defaultScaleOf('png'),
      svgWidth: this.defaultScaleOf('svg'),
      query: '',
      activeColumn: '',
      checkedSet: new Set(),
      checkedFields: new Set(),
      knownFieldKeys: new Set(),
      displayLimit: 600
    };
  },
  computed: {
    /** 图片格式（SVG / PNG）才有档位可选 */
    scaleSupported() {
      return supportsExportScale(this.format);
    },
    /** 当前格式的档位列表：宿主传的档位优先，缺省用内置 PNG 倍数 / SVG 尺寸 */
    scaleChoices() {
      return resolveScaleOptions(this.format, this.pngScales, this.svgSizes);
    },
    /** 当前格式选中的档位（两种格式各存一份，切格式不互相污染） */
    currentScale() {
      return this.format === 'svg' ? this.svgWidth : this.pngScale;
    },
    scaleHint() {
      return exportScaleHint(this.format, this.currentScale, this.scaleChoices);
    },
    formatLabels() {
      return FORMAT_LABELS;
    },
    formatExts() {
      return FORMAT_EXTS;
    },
    availableFormats() {
      const base = this.formats && this.formats.length ? this.formats : DEFAULT_FORMATS;
      return base.filter(key => this.formatVisible(key));
    },
    actionOptions() {
      return ACTION_ITEMS.filter(item => {
        if (item.key === 'picked') return this.supportsPicked;
        if (item.key === 'live') return this.supportsLive;
        if (item.key === 'node') return this.supportsBatch;
        return true;
      });
    },
    searching() {
      return String(this.query || '').trim() !== '';
    },
    activeColumnMeta() {
      const key = this.activeColumn;
      return this.columns.find(column => column.key === key) || null;
    },
    nodesByColumn() {
      const map = new Map();
      for (const node of this.nodes) {
        const list = map.get(node.column);
        if (list) list.push(node);
        else map.set(node.column, [node]);
      }
      return map;
    },
    rows() {
      if (this.searching) {
        const out = [];
        for (const column of this.columns) {
          const columnMatches = fuzzy(column.label, this.query) || fuzzy(column.key, this.query);
          for (const node of this.nodesOfColumn(column.key)) {
            if (columnMatches || fuzzy(this.searchTextOf(node), this.query)) {
              out.push(this.rowOf(node, column));
            }
          }
        }
        return out;
      }
      const column = this.activeColumnMeta;
      if (!column) return [];
      return this.nodesOfColumn(column.key).map(node => this.rowOf(node, column));
    },
    displayRows() {
      return this.rows.length > this.displayLimit ? this.rows.slice(0, this.displayLimit) : this.rows;
    },
    truncated() {
      return this.rows.length > this.displayLimit;
    },
    totalNodes() {
      return this.nodes.length;
    },
    selectedCount() {
      let nodes = 0;
      let columns = 0;
      for (const column of this.columns) {
        const all = this.nodesOfColumn(column.key);
        if (all.length === 0) {
          if (this.checkedSet.has(columnValue(column.key))) columns += 1;
          continue;
        }
        let picked = 0;
        for (const node of all) {
          if (this.checkedSet.has(nodeValue(node.id))) picked += 1;
        }
        if (picked > 0) {
          columns += 1;
          nodes += picked;
        }
      }
      return { nodes: nodes, columns: columns };
    },
    showsFields() {
      return this.fields.length > 0 && ['xlsx', 'word', 'xmind'].indexOf(this.format) >= 0;
    },
    checkedFieldCount() {
      let count = 0;
      for (const field of this.fields) {
        if (this.checkedFields.has(field.key)) count += 1;
      }
      return count;
    },
    batchTotal() {
      return this.activeColumn ? this.nodesOfColumn(this.activeColumn).length : 0;
    },
    batchCount() {
      return this.activeColumn ? this.columnPicked(this.activeColumn) : 0;
    },
    canExport() {
      if (!this.availableFormats.length) return false;
      if (this.action === 'live' && !this.supportsLive) return false;
      if (this.action === 'node' && !this.supportsBatch) return false;
      if (this.action === 'picked' && !this.supportsPicked) return false;
      if (this.action === 'live') return this.nodes.length > 0;
      if (this.selectedCount.nodes === 0 && this.selectedCount.columns === 0) return false;
      if (this.action === 'node') return Boolean(this.activeColumn) && this.batchCount > 0;
      return true;
    },
    statusText() {
      if (!this.availableFormats.length) return '没有启用的导出格式';
      if (this.action === 'live') {
        return this.canExport ? '将导出当前视图' : '当前没有可导出的内容';
      }
      if (!this.canExport) {
        if (this.action === 'node') {
          return this.columnOnly ? '请在左侧点击目标层对应的列' : '请在左侧选择目标层并勾选节点';
        }
        return '请至少勾选一个节点或一列';
      }
      if (this.action === 'node') return '将生成 ' + this.batchCount + ' 份文件（zip）';
      return '将导出已勾选的 ' + this.selectedCount.nodes + ' 个节点';
    }
  },
  watch: {
    visible(val) {
      if (val) this.init();
    },
    columns() {
      if (this.visible) this.init();
    },
    nodes() {
      this.searchCache.clear();
      if (this.visible) this.init();
    },
    fields(fields) {
      this.syncFieldChecks(fields);
    },
    action(next) {
      if (next === 'node' && (!this.activeColumn || !this.activeColumnMeta)) {
        const first = this.columns[0];
        this.activeColumn = first ? first.key : '';
      }
    }
  },
  created() {
    this.searchCache = new Map();
  },
  mounted() {
    this.onKeydown = event => {
      if (event.key === 'Escape' && this.visible) this.close();
    };
    document.addEventListener('keydown', this.onKeydown);
    if (this.visible) this.init();
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.onKeydown);
  },
  methods: {
    formatVisible(key) {
      if (key === 'svg') return this.showSvg !== false;
      if (key === 'png') return this.showPng !== false;
      if (key === 'xlsx') return this.showXlsx !== false;
      if (key === 'xmind') return this.showXmind !== false;
      if (key === 'pdf') return this.showPdf !== false;
      if (key === 'word') return this.showWord !== false;
      if (key === 'json') return this.showJson !== false;
      return true;
    },
    init() {
      this.action = (this.actionOptions[0] && this.actionOptions[0].key) || 'picked';
      this.format = this.availableFormats[0] || '';
      this.pngScale = this.defaultScaleOf('png');
      this.svgWidth = this.defaultScaleOf('svg');
      this.query = '';
      this.activeColumn = this.columns.length ? this.columns[0].key : '';
      this.knownFieldKeys = new Set();
      this.syncFieldChecks(this.fields);
      const next = new Set();
      for (const column of this.columns) {
        const nodes = this.nodesOfColumn(column.key);
        if (nodes.length) nodes.forEach(node => next.add(nodeValue(node.id)));
        else next.add(columnValue(column.key));
      }
      this.checkedSet = next;
    },
    nodesOfColumn(key) {
      return this.nodesByColumn.get(key) || [];
    },
    searchTextOf(node) {
      const cached = this.searchCache.get(node);
      if (cached !== undefined) return cached;
      const text = [node.label, node.id, node.badge, node.abilityType, node.generality, node.requirement]
        .concat(Array.isArray(node.tags) ? node.tags : [])
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      this.searchCache.set(node, text);
      return text;
    },
    metaOf(node) {
      const parts = [];
      if (node.abilityType) parts.push(node.abilityType);
      if (node.generality) parts.push(node.generality);
      if (node.requirement) parts.push(node.requirement);
      if (Array.isArray(node.tags) && node.tags.length) parts.push(node.tags.slice(0, 3).join(' / '));
      return parts.join(' · ');
    },
    rowOf(node, column) {
      const meta = this.metaOf(node);
      return {
        value: nodeValue(node.id),
        label: node.label,
        columnKey: column.key,
        columnName: column.label,
        badge: node.badge,
        meta: meta,
        title: [node.label, node.badge, meta].filter(Boolean).join('\n')
      };
    },
    focusColumn(key) {
      if (this.searching) this.query = '';
      this.activeColumn = key;
    },
    /**
     * 点列胶囊：总是聚焦该列；columnOnly（左侧不显示多选框）时，
     * 列胶囊本身就代表「选中整列」——幂等地把该列节点全部勾上（默认本来就全勾，点哪列都不影响结果）。
     */
    onColumnClick(key) {
      this.focusColumn(key);
      if (this.columnOnly && !this.columnState(key).checked) this.toggleColumn(key);
    },
    columnState(key) {
      const nodes = this.nodesOfColumn(key);
      if (nodes.length === 0) {
        return { checked: this.checkedSet.has(columnValue(key)), indeterminate: false };
      }
      let picked = 0;
      for (const node of nodes) {
        if (this.checkedSet.has(nodeValue(node.id))) picked += 1;
      }
      return {
        checked: picked === nodes.length,
        indeterminate: picked > 0 && picked < nodes.length
      };
    },
    columnPicked(key) {
      let picked = 0;
      for (const node of this.nodesOfColumn(key)) {
        if (this.checkedSet.has(nodeValue(node.id))) picked += 1;
      }
      return picked;
    },
    toggleColumn(key) {
      const nodes = this.nodesOfColumn(key);
      const on = !this.columnState(key).checked;
      const next = new Set(this.checkedSet);
      if (nodes.length === 0) {
        if (on) next.add(columnValue(key));
        else next.delete(columnValue(key));
      } else {
        nodes.forEach(node => {
          if (on) next.add(nodeValue(node.id));
          else next.delete(nodeValue(node.id));
        });
      }
      this.checkedSet = next;
    },
    toggleNode(value) {
      const next = new Set(this.checkedSet);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      this.checkedSet = next;
    },
    checkVisible(on) {
      const next = new Set(this.checkedSet);
      this.rows.forEach(row => {
        if (on) next.add(row.value);
        else next.delete(row.value);
      });
      this.checkedSet = next;
    },
    syncFieldChecks(fields) {
      const keys = new Set(fields.map(field => field.key));
      const next = new Set();
      for (const key of this.checkedFields) {
        if (keys.has(key)) next.add(key);
      }
      for (const key of keys) {
        if (!this.knownFieldKeys.has(key)) next.add(key);
      }
      let same = next.size === this.checkedFields.size && keys.size === this.knownFieldKeys.size;
      if (same) {
        for (const key of next) {
          if (!this.checkedFields.has(key)) { same = false; break; }
        }
      }
      if (same) {
        for (const key of keys) {
          if (!this.knownFieldKeys.has(key)) { same = false; break; }
        }
      }
      if (same) return;
      this.checkedFields = next;
      this.knownFieldKeys = keys;
    },
    fieldChecked(key) {
      return this.checkedFields.has(key);
    },
    toggleField(key) {
      const next = new Set(this.checkedFields);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      this.checkedFields = next;
    },
    currentSelection() {
      return buildExportSelection({
        columns: this.columns,
        nodes: this.nodes,
        checked: this.checkedSet,
        fields: this.fields,
        checkedFields: this.checkedFields
      });
    },
    /** 初始档位：默认值在档位里就用它，否则退到第一档（宿主给的默认值可能不在自定义档位里） */
    defaultScaleOf(format) {
      const options = resolveScaleOptions(format, this.pngScales, this.svgSizes);
      const wanted = format === 'svg' ? this.defaultSvgSize : this.defaultPngScale;
      if (wanted != null && options.some(item => item.value === wanted)) return wanted;
      /* 没传默认值 / 默认值不在档位里 → 取第一档（隐藏档位模块时就用这一档导出） */
      if (options.length) return options[0].value;
      if (wanted != null) return wanted;
      return format === 'svg' ? DEFAULT_SVG_SIZE : DEFAULT_EXPORT_SCALE;
    },
    /** 点档位：按当前格式写到各自的状态里 */
    setScale(value) {
      if (this.format === 'svg') this.svgWidth = value;
      else this.pngScale = value;
    },
    confirm() {
      if (!this.availableFormats.length) return;
      if (!this.canExport) return;
      if (this.action === 'live') {
        this.$emit('confirm', null, this.format, this.currentScale, 'live');
        return;
      }
      const selection = this.currentSelection();
      if (!selection) return;
      if (this.action === 'node') {
        if (!this.activeColumn || this.batchCount <= 0) return;
        this.$emit('confirm', selection, this.format, this.currentScale, 'data', { column: this.activeColumn });
        return;
      }
      this.$emit('confirm', selection, this.format, this.currentScale, 'data');
    },
    close() {
      this.$emit('update:visible', false);
      this.$emit('close');
    },
    onMaskClick() {
      if (this.closeOnMask) this.close();
    }
  }
};
</script>

<style scoped>
.rgs-mask{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;
  padding:20px;background:rgba(15,23,42,.42)}
.rgs-dialog{display:flex;flex-direction:column;width:min(1060px,100%);height:min(90vh,760px);
  box-sizing:border-box;border-radius:12px;background:#fff;box-shadow:0 24px 60px rgba(0,0,0,.25);
  overflow:hidden;color:#1d2129;font-family:inherit;font-size:13px;line-height:20px}

/* 头 */
.rgs-hd{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;
  padding:18px 22px 12px;border-bottom:1px solid #f0f2f5}
.rgs-hd-text{min-width:0}
.rgs-title{margin:0;font-size:18px;font-weight:600;line-height:26px}
.rgs-sub{margin:2px 0 0;font-size:12px;line-height:18px;color:#86909c}
.rgs-close{flex:none;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;
  color:#86909c;font-size:15px;line-height:1;cursor:pointer;transition:.15s}
.rgs-close:hover{background:#f2f3f5;color:#1d2129}

/* 左内容 / 右设置 */
.rgs-main{display:flex;flex:1 1 auto;min-height:0;padding:14px 22px 0}
.rgs-left{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;min-height:0;padding-right:22px}
/* 右侧放宽；内容默认放得下 —— 不显示滚动条（窄屏仍可滚动，只是隐藏轨道） */
.rgs-right{flex:0 0 390px;display:flex;flex-direction:column;gap:10px;min-height:0;overflow-y:auto;
  padding:2px 0 6px 22px;border-left:1px solid #eef1f5;background:#fbfcfe;
  scrollbar-width:none;-ms-overflow-style:none}
.rgs-right::-webkit-scrollbar{display:none;width:0;height:0}

/* 左：搜索 / 列胶囊 / 属性列 / 节点 */
.rgs-search{display:flex;align-items:center;gap:6px;height:30px;padding:0 8px;
  border:1px solid #e0e4ea;border-radius:7px;background:#fff;box-sizing:border-box}
.rgs-search--inline{flex:1 1 200px;min-width:130px;max-width:280px;margin:0 0 0 auto}
.rgs-search:focus-within{border-color:#0052d9;box-shadow:0 0 0 3px rgba(0,82,217,.1)}
.rgs-search-ic{flex:none;color:#86909c}
.rgs-search-input{flex:1 1 auto;min-width:0;height:100%;padding:0;border:0;outline:none;background:transparent;
  color:#1d2129;font-family:inherit;font-size:13px}
.rgs-search-input::placeholder{color:#a9aeb8}
.rgs-clear-input{flex:none;width:22px;height:22px;padding:0;border:0;border-radius:4px;background:#f2f3f5;
  color:#86909c;font-size:11px;cursor:pointer}
.rgs-cols{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.rgs-col{display:inline-flex;align-items:center;gap:7px;max-width:100%;padding:5px 11px 5px 8px;
  border:1px solid #e0e4ea;border-radius:999px;background:#fff;cursor:pointer;transition:.15s;user-select:none}
.rgs-col:hover{border-color:#0052d9}
.rgs-col.active{border-color:#0052d9;background:#f2f6ff}
.rgs-col.active .rgs-col-name{color:#0052d9;font-weight:600}
.rgs-col.active .rgs-col-count{color:#0052d9}
.rgs-col-name{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:180px;font-size:13px}
.rgs-col-count{color:#86909c;font-size:12px;font-variant-numeric:tabular-nums}

.rgs-fields{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.rgs-field-label{font-size:12px;color:#4e5969}
.rgs-field-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;
  border:1px solid #e0e4ea;border-radius:14px;background:#fff;color:#4e5969;font-family:inherit;
  font-size:12px;cursor:pointer;transition:.15s}
.rgs-field-chip:hover{border-color:#0052d9}
.rgs-field-chip.on{border-color:#0052d9;background:#f2f6ff;color:#0052d9}

.rgs-list-head{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px}
.rgs-list-title{font-size:13px;font-weight:600;color:#1d2129;min-width:0;overflow:hidden;
  white-space:nowrap;text-overflow:ellipsis}
.rgs-list-title em{font-style:normal;color:#86909c;font-weight:400;margin-left:4px}
.rgs-list-actions{display:flex;gap:10px}
.rgs-link{padding:0;border:0;background:transparent;color:#0052d9;font-family:inherit;font-size:12px;cursor:pointer}
.rgs-link:hover{text-decoration:underline}
.rgs-list{flex:1 1 auto;min-height:160px;overflow:auto;border:1px solid #eef1f5;border-radius:8px;padding:4px;
  display:flex;flex-direction:column;gap:6px}
.rgs-node{display:flex;align-items:flex-start;gap:8px;padding:7px 8px;border-radius:6px;cursor:pointer;
  transition:.12s;user-select:none}
.rgs-node:hover{background:#f6f9ff}
.rgs-node.on{background:#f2f6ff}
.rgs-node .rgs-check{margin-top:2px}
.rgs-node-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}
.rgs-node-line{display:flex;align-items:center;gap:6px;min-width:0}
.rgs-node-name{flex:0 1 auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;font-weight:500}
.rgs-node-col{flex:none;margin-left:auto;padding:0 5px;border-radius:3px;background:rgba(0,82,217,.08);
  color:#0052d9;font-size:10px;line-height:16px;white-space:nowrap}
.rgs-node-meta{font-size:11px;line-height:16px;color:#86909c;overflow:hidden;white-space:nowrap;
  text-overflow:ellipsis}
.rgs-badge{flex:none;padding:0 5px;border-radius:3px;background:#fff3e8;color:#e37318;font-size:10px;line-height:16px}
.rgs-empty{padding:28px 0;text-align:center;color:#86909c;font-size:12px}
.rgs-list-hint{padding:10px 8px;color:#86909c;font-size:11px;line-height:16px;text-align:center}

/* 勾选框 */
.rgs-check{flex:none;position:relative;width:16px;height:16px;border:1px solid #c5cbd4;border-radius:3px;
  background:#fff;transition:.15s}
.rgs-check.on,.rgs-check.half{border-color:#0052d9;background:#0052d9}
.rgs-check.on::after{content:"";position:absolute;left:4.5px;top:1.5px;width:4px;height:8px;
  border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.rgs-check.half::after{content:"";position:absolute;left:3px;top:6.5px;width:8px;height:2px;background:#fff}
.rgs-check.mini{width:14px;height:14px;border-radius:3px}
.rgs-check.mini.on::after{left:3.5px;top:1px;width:3px;height:7px}

/* 按如图空态 */
.rgs-live{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  padding:40px 24px;text-align:center;border:1px dashed #e0e4ea;border-radius:10px}
.rgs-live-badge{padding:4px 12px;border-radius:999px;background:#eef2ff;color:#0052d9;font-size:12px;font-weight:600}
.rgs-live h4{margin:4px 0 0;font-size:15px;color:#1d2129}
.rgs-live p{margin:0;max-width:480px;font-size:12px;line-height:20px;color:#4e5969}

/* 右：设置 */
.rgs-sec{display:flex;flex-direction:column;gap:5px}
.rgs-sec + .rgs-sec{padding-top:1px}
.rgs-sec-title{font-size:12px;font-weight:600;color:#4e5969}
.rgs-action{display:flex;align-items:flex-start;gap:8px;width:100%;padding:6px 10px;
  border:1px solid #e0e4ea;border-radius:8px;background:#fff;font-family:inherit;text-align:left;
  cursor:pointer;transition:.15s}
.rgs-action:hover{border-color:#0052d9}
.rgs-action.on{border-color:#0052d9;background:#f2f6ff;box-shadow:0 0 0 2px rgba(0,82,217,.08)}
.rgs-radio{flex:none;position:relative;width:16px;height:16px;margin-top:2px;border:1px solid #c5cbd4;
  border-radius:50%;background:#fff;transition:.15s}
.rgs-action.on .rgs-radio{border-color:#0052d9}
.rgs-action.on .rgs-radio::after{content:"";position:absolute;inset:3px;border-radius:50%;background:#0052d9}
.rgs-action-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}
.rgs-action-title{font-size:13px;font-weight:600;color:#1d2129}
.rgs-action.on .rgs-action-title{color:#0052d9}
.rgs-action-desc{font-size:11px;line-height:16px;color:#86909c}

.rgs-formats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.rgs-fmt{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;
  min-width:0;height:40px;padding:0 9px;border:1px solid #e0e4ea;border-radius:8px;background:#fff;
  font-family:inherit;text-align:left;cursor:pointer;transition:.15s}
.rgs-fmt:hover{border-color:#0052d9}
.rgs-fmt.on{border-color:#0052d9;background:#f2f6ff;box-shadow:0 0 0 2px rgba(0,82,217,.08)}
.rgs-fmt-name{font-size:12px;font-weight:600;color:#1d2129;max-width:100%;overflow:hidden;
  white-space:nowrap;text-overflow:ellipsis}
.rgs-fmt.on .rgs-fmt-name{color:#0052d9}
.rgs-fmt-ext{font-size:10px;color:#86909c}
.rgs-quality{margin-top:12px}
.rgs-quality-title{margin-bottom:6px;font-size:12px;font-weight:600;color:#4e5969}
.rgs-quality-opts{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.rgs-quality-opt{display:flex;align-items:center;justify-content:center;
  min-width:0;height:30px;padding:0 2px;border:1px solid #e0e4ea;border-radius:8px;background:#fff;
  font-family:inherit;font-size:12px;font-weight:600;color:#1d2129;cursor:pointer;transition:.15s}
.rgs-quality-opt:hover{border-color:#0052d9}
.rgs-quality-opt.on{border-color:#0052d9;background:#f2f6ff;color:#0052d9;box-shadow:0 0 0 2px rgba(0,82,217,.08)}
.rgs-scale{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:2px}
.rgs-scale-label{font-size:12px;color:#4e5969}
.rgs-seg{display:flex;gap:4px;padding:3px;border-radius:7px;background:#f2f4f8}
.rgs-seg-btn{height:26px;padding:0 12px;border:0;border-radius:5px;background:transparent;color:#4e5969;
  font-family:inherit;font-size:12px;cursor:pointer;transition:.15s}
.rgs-seg-btn.on{background:#fff;color:#0052d9;font-weight:600;box-shadow:0 1px 4px rgba(15,23,42,.12)}
.rgs-scale-hint{margin:4px 0 0;font-size:11px;line-height:16px;color:#86909c}

.rgs-summary{padding:6px 10px;border-radius:8px;background:#f7f9fc}
.rgs-sum-row{display:flex;align-items:center;justify-content:space-between;gap:8px;
  font-size:12px;line-height:18px;color:#4e5969}
.rgs-sum-row b{color:#1d2129;font-variant-numeric:tabular-nums;max-width:180px;overflow:hidden;
  white-space:nowrap;text-overflow:ellipsis}
.rgs-sum-row.is-warn b{color:#b26a00}

/* 底 */
.rgs-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 22px 16px;
  border-top:1px solid #f0f2f5}
.rgs-status{min-height:18px;font-size:12px;color:#4e5969}
.rgs-status.warn{color:#b26a00}
.rgs-actions{display:flex;gap:10px}
.rgs-btn{height:34px;padding:0 22px;border:1px solid #e0e4ea;border-radius:6px;background:#fff;
  color:#4e5969;font-family:inherit;font-size:13px;cursor:pointer;transition:.15s}
.rgs-btn:hover{border-color:#0052d9;color:#0052d9}
.rgs-btn.primary{border-color:#0052d9;background:#0052d9;color:#fff}
.rgs-btn.primary:hover:not(:disabled){background:#266fe8;border-color:#266fe8;color:#fff}
.rgs-btn:disabled{opacity:.5;cursor:not-allowed}

/* 窄屏：上下堆叠 */
@media (max-width:760px){
  .rgs-mask{padding:12px}
  .rgs-dialog{height:92vh;max-height:92vh}
  .rgs-main{flex-direction:column;overflow:auto;padding:12px 16px 0}
  .rgs-left{padding-right:0;min-height:320px;flex:none}
  .rgs-right{flex:none;width:auto;overflow:visible;border-left:0;border-top:1px solid #eef1f5;
    padding:16px 0 12px;background:transparent}
  .rgs-formats{grid-template-columns:repeat(3,minmax(0,1fr))}
  .rgs-ft{padding:10px 16px 14px}
}
</style>

<style>
/* 滚动条隐藏：::-webkit-scrollbar 在 scoped 里匹配不到，必须放全局（类名前缀唯一） */
.rgs-right{scrollbar-width:none;-ms-overflow-style:none}
.rgs-right::-webkit-scrollbar{display:none;width:0;height:0}
</style>
