<template>
  <div class="rg-dialog-root">
    <div
      v-if="visible"
      class="export-dialog-mask"
      @click.self.stop="onMaskClick"
      @pointerdown.stop
      @wheel.stop
      @contextmenu.stop
    >
      <div
        class="export-dialog"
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
        <div class="export-dialog__hd">
          <span class="export-dialog__title">{{ title }}</span>
          <button class="export-dialog__close" type="button" title="关闭" @click="close">✕</button>
        </div>

        <div class="export-dialog__body">
          <!--
            ⚠️ 正文**定高**（`.export-body`，560px）：格式 / 方式 / 提示文字怎么折行，
            弹窗总高都不变。列表用 `flex:1` 吃掉剩余空间（实际高度实测给虚拟列表用）。
          -->
          <div class="export-body">
            <div class="export-format">
              <span class="label">格式</span>
              <div class="rg-radio-group">
                <button
                  v-for="item in availableFormats"
                  :key="item"
                  type="button"
                  class="rg-radio-btn"
                  :class="{ 'is-on': format === item }"
                  @click="format = item"
                >{{ formatLabels[item] || item }}</button>
              </div>
            </div>

            <div v-if="scaleSupported && showScale" class="export-format export-quality">
              <span class="label">{{ format === 'svg' ? '尺寸（宽 px）' : '清晰度' }}</span>
              <div class="rg-radio-group">
                <button
                  v-for="option in scaleChoices"
                  :key="option.value"
                  type="button"
                  class="rg-radio-btn"
                  :class="{ 'is-on': currentScale === option.value }"
                  :title="option.hint"
                  @click="setScale(option.value)"
                >{{ option.label }}</button>
              </div>
            </div>

            <div v-if="supportsLive" class="export-format export-mode">
              <span class="label">方式</span>
              <div class="rg-radio-group">
                <button v-if="supportsPicked" type="button" class="rg-radio-btn" :class="{ 'is-on': mode === 'data' }" @click="mode = 'data'">按选择导出</button>
                <button type="button" class="rg-radio-btn" :class="{ 'is-on': mode === 'live' }" @click="mode = 'live'">按如图导出</button>
              </div>
            </div>

            <div v-if="supportsBatch && mode === 'data'" class="export-format export-batch">
              <span class="label">范围</span>
              <div class="rg-radio-group">
                <button type="button" class="rg-radio-btn" :class="{ 'is-on': !batchOn }" @click="batchKind = 'pick'">按所选</button>
                <button type="button" class="rg-radio-btn" :class="{ 'is-on': batchOn }" @click="batchKind = 'layer'">按层级逐节点</button>
              </div>
            </div>

            <div v-if="batchOn" class="batch-summary">
              <span class="batch-summary__label">当前层级：</span>
              <strong class="batch-summary__level">{{ activeColumnMeta ? activeColumnMeta.label : '未选择' }}</strong>
              <span class="batch-summary__dot">·</span>
              <span class="batch-summary__picked">已选 <strong>{{ batchCount }}</strong> / {{ batchTotal }} 个</span>
              <span class="batch-summary__arrow" aria-hidden="true">→</span>
              <span
                class="batch-summary__files"
                :class="{ 'is-empty': batchCount === 0 }"
                :title="batchCount === 0 ? '当前层级还没有勾选节点' : ('将生成 ' + batchCount + ' 份文件')"
              >
                <strong>{{ batchCount }}</strong> 份
              </span>
              <span class="batch-summary__tip">点下方列胶囊切换层级</span>
            </div>

            <template v-if="mode === 'data'">
              <!-- 全局搜索：跨全部列找节点（命中结果带列名） -->
              <div class="export-tree-head">
                <span class="label">{{ batchOn ? '勾选范围（决定每份文件的内容）' : '导出范围（原始数据）' }}</span>
                <span v-if="searching" class="matched">匹配 {{ visibleCount }} 个</span>
                <div v-if="showSearch" class="export-search export-search--inline rg-input-wrap">
                  <span class="search-scope">全局</span>
                  <svg class="rg-search-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.5" /><path d="m10.4 10.4 3 3" />
                  </svg>
                  <input v-model="query" class="rg-input" type="text" placeholder="搜索节点 / 列名 / id" />
                  <button v-if="query" class="rg-input-clear" type="button" title="清空" @click="query = ''">✕</button>
                </div>
                <span class="selected">已选 {{ selectedCount.nodes }} 个节点 / {{ selectedCount.columns }} 列</span>
                <button
                  class="rg-btn-sm"
                  type="button"
                  :title="searching ? '勾上搜索结果里的全部节点' : '勾上当前这一列的全部节点'"
                  @click="checkAll"
                >{{ searching ? '全选匹配' : '全选本列' }}</button>
                <button
                  class="rg-btn-sm"
                  type="button"
                  title="清空所有已勾选（包括被搜索藏起来的）"
                  @click="clearAll"
                >清空</button>
              </div>

              <!-- 列胶囊：永远全部可见（多了自动换行） -->
              <div v-if="showColumns" class="column-chips">
                <div
                  v-for="column in columns"
                  :key="column.key"
                  class="column-chip"
                  :class="{ active: !searching && activeColumn === column.key }"
                  role="button"
                  tabindex="0"
                  :title="'看「' + column.label + '」的节点'"
                  @click="focusColumn(column.key)"
                  @keydown.enter="focusColumn(column.key)"
                >
                  <button
                    v-if="showCheckboxes"
                    type="button"
                    class="rg-checkbox"
                    :class="{ 'is-on': columnState(column.key).checked, 'is-half': columnState(column.key).indeterminate }"
                    :aria-checked="columnState(column.key).checked"
                    @click.stop="onColumnCheck(column.key, !columnState(column.key).checked)"
                  />
                  <span class="chip-label">{{ column.label }}</span>
                  <span class="chip-count">{{ columnPicked(column.key) }}/{{ nodesOfColumn(column.key).length }}</span>
                  <span v-if="batchOn && activeColumn === column.key" class="chip-level-tag">当前层级</span>
                  <span v-if="(columnQueries[column.key] || '') !== ''" class="chip-query-dot" title="这一列正在搜索" />
                  <span v-if="columnFilterCount(column.key) > 0" class="chip-query-dot" title="这一列正在筛选" />
                </div>
              </div>

              <!-- 属性列：只有能承载「列」的格式显示 -->
              <div v-if="showFields && showsFields" class="field-row">
                <span class="label field-label">属性列</span>
                <div class="field-chip-list">
                  <div
                    v-for="field in fields"
                    :key="field.key"
                    class="column-chip field-chip"
                    :class="{ active: fieldChecked(field.key) }"
                    role="button"
                    tabindex="0"
                    :title="'导出时带上「' + field.label + '」'"
                    @click="onFieldCheck(field.key, !fieldChecked(field.key))"
                    @keydown.enter="onFieldCheck(field.key, !fieldChecked(field.key))"
                  >
                    <button
                      v-if="showCheckboxes"
                      type="button"
                      class="rg-checkbox"
                      :class="{ 'is-on': fieldChecked(field.key) }"
                      :aria-checked="fieldChecked(field.key)"
                      @click.stop="onFieldCheck(field.key, !fieldChecked(field.key))"
                    />
                    <span class="chip-label">{{ field.label }}</span>
                  </div>
                </div>
                <span class="field-count">已选 {{ checkedFieldCount }}/{{ fields.length }}</span>
              </div>

              <!-- 节点区：只放当前这一列（或搜索结果），固定高度 + 内部滚动 + 虚拟列表 -->
              <div class="node-pane">
                <div class="node-head">
                  <span class="node-title">
                    <template v-if="searching">搜索结果（{{ visibleCount }}）</template>
                    <template v-else-if="activeColumnMeta">{{ activeColumnMeta.label }}（{{ visibleCount }}）</template>
                    <template v-else>节点</template>
                  </span>
                  <span v-if="searching" class="node-scope">来自全部列</span>
                  <template v-else-if="showSearch && activeColumnMeta">
                    <span class="node-search rg-input-wrap">
                      <span class="search-scope">本列</span>
                      <input
                        class="rg-input"
                        type="text"
                        :value="activeColumnQuery()"
                        :placeholder="'在「' + activeColumnMeta.label + '」中搜索'"
                        @input="onActiveColumnQuery($event.target.value)"
                      />
                    </span>
                    <button
                      v-if="filtering"
                      type="button"
                      class="node-filter"
                      :class="{ active: columnFilterCount(activeColumn) > 0 }"
                      @click.stop="onFilterOpen($event)"
                    >
                      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                        <path d="M2.5 3.5h11l-4.2 5v4l-2.6-1.2V8.5z" />
                      </svg>
                      <span>筛选</span>
                      <span v-if="columnFilterCount(activeColumn) > 0" class="filter-count">{{ columnFilterCount(activeColumn) }}</span>
                    </button>
                  </template>
                </div>

                <div ref="nodeList" class="node-list" @scroll.passive="onListScroll">
                  <div class="node-list-body" :style="{ height: (rowLayout.total + 1) + 'px' }">
                    <div
                      v-for="item in windowRows"
                      :key="item.row.value"
                      class="node-row"
                      :style="{ top: item.top + 'px', height: item.height + 'px' }"
                      :title="rowTitle(item.row)"
                    >
                      <button
                        v-if="showCheckboxes"
                        type="button"
                        class="rg-checkbox node-check"
                        :class="{ 'is-on': nodeChecked(item.row.value) }"
                        :aria-checked="nodeChecked(item.row.value)"
                        @click.stop="onNodeCheck(item.row.value, !nodeChecked(item.row.value))"
                      />
                      <div class="node-body">
                        <div class="node-line node-title-line">
                          <span v-if="item.row.badge" class="node-badge">{{ item.row.badge }}</span>
                          <span class="node-label">{{ item.row.label }}</span>
                          <span v-if="searching" class="node-column">{{ item.row.columnName }}</span>
                        </div>

                        <div v-if="hasAbility(item.row)" class="node-line ability-line">
                          <template v-if="item.row.abilityType">
                            <span class="ability-label">能力类型:</span>
                            <span class="ability-chip ability-type">{{ item.row.abilityType }}</span>
                          </template>
                          <template v-if="item.row.generality">
                            <span class="ability-label">通用程度:</span>
                            <span class="ability-chip ability-generality">{{ item.row.generality }}</span>
                          </template>
                          <template v-if="item.row.requirement">
                            <span class="ability-label">要求程度:</span>
                            <span class="ability-chip ability-requirement">{{ item.row.requirement }}</span>
                          </template>
                        </div>

                        <div v-if="item.row.tags && item.row.tags.length > 0" class="node-line tag-line">
                          <span v-for="(tag, index) in shownTags(item.row)" :key="index" class="node-tag">{{ tag }}</span>
                          <span v-if="hiddenTags(item.row) > 0" class="node-more">+{{ hiddenTags(item.row) }}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="rows.length === 0" class="node-empty">
                    {{ searching ? '没有匹配的节点' : '这一列还没有节点' }}
                  </div>
                </div>
              </div>

              <!-- 列内筛选：面板由业务方注入（与画布列头同一份） -->
              <component
                v-if="filterRequest && filtering"
                :is="filtering.panel"
                :request="filterRequest"
                :bounds="filterBounds"
                :filter="columnFilters[activeColumn]"
                :nodes="menuNodes"
                :fields="filtering.fields"
                @update="onColumnFilterUpdate"
                @close="filterOpen = false"
              />

              <p class="hint">
                「按选择导出」取的是<strong>原始数据</strong>（画布上是否隐藏 / 搜索不影响它）；
                「按如图导出」才取当前显示出来的内容。只导出勾选的列 / 节点；边只在两端都选中时导出。
                没勾的节点不会出现在导出结果里。Excel / Word 里勾了子级、没勾父级时，子级照常导出、
                上级那一格留空；XMind 必须沿父级成树，<strong>上级没勾，它下面的节点即使勾了也不出现</strong>。
                导出的图（SVG / PNG / PDF）会像点图例隐藏一层那样，把线接到最近的可见上级。
                属性列按勾选导出（XMind 写在主题备注里）。
                搜索只影响列表显示，不会取消已勾选；「全选匹配 / 全选本列」只勾当前列表里看得到的节点。
              </p>
              <p v-if="hint" class="hint">{{ hint }}</p>
              <p v-if="selectedCount.nodes > 3000" class="hint hint-warn">
                已选 {{ selectedCount.nodes }} 个节点，生成 SVG / PNG 可能需要较长时间（Excel / XMind 更快），
                点「导出」后请稍候。
              </p>
              <p v-if="batchOn" class="hint hint-batch">
                逐节点导出：<strong>「当前层级」里勾中的每个节点各导出一份</strong>
                它自己的链路（节点 + 已勾选的上级 / 下级），按勾选的列 / 节点范围裁、按所选格式收进一个 zip。
                PDF 每个节点仍是一份多页 PDF；PNG 长图切页时按 <code>-01 / -02</code> 编号。
              </p>
              <p v-if="batchOn && batchCount > 30" class="hint hint-warn">
                当前层级已选 {{ batchCount }} 个节点，将生成 {{ batchCount }} 份文件；
                逐份生成耗时较长，可以随时点「取消导出」，或先缩小勾选范围。
              </p>
            </template>

            <div v-else class="live-hint-wrap">
              <p class="hint live-hint">
                按如图导出（所见即所得）：按当前画布上<strong>显示出来的内容</strong>导出（当前筛选 / 折叠 / 聚焦），
                忽略勾选范围。<strong>尺寸与「按选择导出」一致</strong>（整图、自动最高清晰度；不再按视口裁剪）。
                Excel / XMind / Word 用当前画出来的节点与顺序。
              </p>
            </div>
          </div>
        </div>

        <div class="export-dialog__ft">
          <span class="rg-status" :class="{ 'is-error': !!errorText }">{{ errorText || notice }}</span>
          <div class="rg-actions">
            <button class="rg-btn" type="button" @click="close">取消</button>
            <button class="rg-btn primary" type="button" @click="confirm">导出</button>
          </div>
        </div>
      </div>
    </div>

    <!--
      **行高探针（常驻）** —— 不放在弹窗里：组件挂载时就量好并缓存，
      用户打开弹窗时行高已经是最终值。四种形态各一条。
    -->
    <div class="node-probe-host" aria-hidden="true">
      <div ref="probeTitle" class="node-row-probe">
        <div class="node-check node-check--probe" />
        <div class="node-body">
          <div class="node-line node-title-line">
            <span class="node-badge">徽标</span>
            <span class="node-label">示例节点名称</span>
          </div>
        </div>
      </div>
      <div ref="probeAbility" class="node-row-probe">
        <div class="node-check node-check--probe" />
        <div class="node-body">
          <div class="node-line node-title-line">
            <span class="node-badge">徽标</span>
            <span class="node-label">示例节点名称</span>
          </div>
          <div class="node-line ability-line">
            <span class="ability-label">能力类型:</span>
            <span class="ability-chip ability-type">综合素质</span>
            <span class="ability-label">通用程度:</span>
            <span class="ability-chip ability-generality">小众</span>
            <span class="ability-label">要求程度:</span>
            <span class="ability-chip ability-requirement">掌握</span>
          </div>
        </div>
      </div>
      <div ref="probeTag" class="node-row-probe">
        <div class="node-check node-check--probe" />
        <div class="node-body">
          <div class="node-line node-title-line">
            <span class="node-badge">徽标</span>
            <span class="node-label">示例节点名称</span>
          </div>
          <div class="node-line tag-line">
            <span class="node-tag">自定义标签</span>
            <span class="node-tag">自定义标签</span>
            <span class="node-tag">自定义标签</span>
            <span class="node-tag">自定义标签</span>
            <span class="node-more">+2</span>
          </div>
        </div>
      </div>
      <div ref="probeBoth" class="node-row-probe">
        <div class="node-check node-check--probe" />
        <div class="node-body">
          <div class="node-line node-title-line">
            <span class="node-badge">徽标</span>
            <span class="node-label">示例节点名称</span>
          </div>
          <div class="node-line ability-line">
            <span class="ability-label">能力类型:</span>
            <span class="ability-chip ability-type">综合素质</span>
            <span class="ability-label">通用程度:</span>
            <span class="ability-chip ability-generality">小众</span>
            <span class="ability-label">要求程度:</span>
            <span class="ability-chip ability-requirement">掌握</span>
          </div>
          <div class="node-line tag-line">
            <span class="node-tag">自定义标签</span>
            <span class="node-tag">自定义标签</span>
            <span class="node-tag">自定义标签</span>
            <span class="node-tag">自定义标签</span>
            <span class="node-more">+2</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
/**
 * **导出选择面板** —— 1:1 复刻 `@edustd/logic-export/src/GraphExportDialog.vue`
 *（原版是 Vue3 `<script setup>` + TDesign；这里只把 TDesign 控件换成本地等价物，
 * 结构 / 交互 / 虚拟列表 / 行高探针 全部照原版）。
 *
 * 只负责「选什么」，不负责导出：确认时把 `selection / format / scale / mode / batch`
 * 交给宿主（radialGraph）执行。
 *
 * 用法：
 *   <graph-export-dialog
 *     :visible.sync="visible"
 *     :columns="[{ key, label }]"
 *     :nodes="[{ id, label, column, badge?, tags?, abilityType?, generality?, requirement? }]"
 *     :fields="[{ key, label }]"
 *     :formats="['svg','png','xlsx','xmind','pdf','word']"
 *     supports-live
 *     @confirm="onExportConfirm"
 *   />
 *   this.$refs.dialog.currentSelection()   // 当前勾选范围
 */
import { buildExportSelection, columnValue, nodeValue } from '@graph/radial-graph/core/export/lib/selection.js';
import {
  DEFAULT_EXPORT_SCALE,
  DEFAULT_SVG_SIZE,
  supportsExportScale,
  resolveScaleOptions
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

const DEFAULT_FORMATS = ['svg', 'png', 'xlsx', 'xmind', 'pdf', 'word', 'json'];

/* 列表里最多铺四枚标签，剩下的折成 +N */
const MAX_TAGS = 4;

/* 节点列表的初始高度（实测前 / 没有 ResizeObserver 时用） */
const TREE_HEIGHT = 360;

/** 设计稿口径下的行高（原版在 1600 宽实测后换算到 1920） */
const ROW_HEIGHT_DESIGN = {
  title: 35.3,
  ability: 61.4,
  tag: 63.8,
  both: 90
};

/** 上一次量到的行高 + 当时的视口宽 —— 模块级缓存 */
let rowHeightCache = null;

function initialRowHeights() {
  if (rowHeightCache && Math.abs(rowHeightCache.width - window.innerWidth) < 2) {
    return Object.assign({}, rowHeightCache.heights);
  }
  const baseWidth = rowHeightCache ? rowHeightCache.width : 1920;
  const scale = window.innerWidth / baseWidth;
  const source = rowHeightCache ? rowHeightCache.heights : ROW_HEIGHT_DESIGN;
  return {
    title: Math.round(source.title * scale * 100) / 100,
    ability: Math.round(source.ability * scale * 100) / 100,
    tag: Math.round(source.tag * scale * 100) / 100,
    both: Math.round(source.both * scale * 100) / 100
  };
}

/** 模糊匹配：空格分词，每个词都命中才算 */
function fuzzy(haystack, keyword) {
  const tokens = String(keyword || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const hay = String(haystack || '').toLowerCase();
  return tokens.every(token => hay.indexOf(token) >= 0);
}

export default {
  name: 'GraphExportDialog',
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    /** 列：[{ key, label }] */
    columns: {
      type: Array,
      default: () => []
    },
    /** 节点：[{ id, label, column, badge?, tags?, abilityType?, generality?, requirement? }] */
    nodes: {
      type: Array,
      default: () => []
    },
    /** 属性列：[{ key, label }] —— 只有 Excel / Word / XMind 显示 */
    fields: {
      type: Array,
      default: () => []
    },
    title: {
      type: String,
      default: '导出图谱'
    },
    /** 可用格式：svg / png / xlsx / xmind / pdf / word（json 也可显式传入） */
    formats: {
      type: Array,
      default: () => DEFAULT_FORMATS.slice()
    },
    /** 是否提供「按如图导出」 */
    supportsLive: {
      type: Boolean,
      default: false
    },
    /** 是否提供「按层级逐节点」（需要宿主实现批量导出） */
    supportsBatch: {
      type: Boolean,
      default: false
    },
    /** 「按选择导出」这一档是否可用（false 时只剩按如图） */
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
    /** 全局搜索 + 本列搜索 */
    showSearch: { type: Boolean, default: true },
    /** 列胶囊 */
    showColumns: { type: Boolean, default: true },
    /** 属性列 */
    showFields: { type: Boolean, default: true },
    /** 勾选框（列 / 节点 / 属性列） */
    showCheckboxes: { type: Boolean, default: true },
    /** 宿主回传的导出失败原因（显示在底栏） */
    errorText: { type: String, default: '' },
    /**
     * 列内筛选注入点（可选）：{ panel, fields?, nodeOf, passes }
     * 不传 = 不显示「筛选」按钮。
     */
    filtering: {
      type: Object,
      default: null
    },
    /** 追加提示（显示在默认说明下方） */
    hint: {
      type: String,
      default: ''
    },
    /** 点遮罩是否关闭 */
    closeOnMask: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      format: '',
      mode: 'data',
      /* PNG 清晰度倍率 / SVG 输出宽度各自记一份，切格式不串档 */
      pngScale: this.defaultScaleOf('png'),
      svgWidth: this.defaultScaleOf('svg'),
      batchKind: 'pick',
      query: '',
      columnQueries: {},
      columnFilters: {},
      filterOpen: false,
      filterRect: null,
      filterBounds: null,
      checkedSet: new Set(),
      checkedFields: new Set(),
      knownFieldKeys: new Set(),
      activeColumn: '',
      notice: '',
      noticeTimer: null,
      /* 虚拟列表：逐行高度（探针实测）+ 滚动位置 + 可视高度 */
      rowHeights: initialRowHeights(),
      listScrollTop: 0,
      listHeight: TREE_HEIGHT,
      measureAttempts: 0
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
    formatLabels() {
      return FORMAT_LABELS;
    },
    availableFormats() {
      const base = this.formats && this.formats.length ? this.formats : DEFAULT_FORMATS;
      return base.filter(key => this.formatVisible(key));
    },
    searching() {
      return String(this.query || '').trim() !== '';
    },
    activeColumnMeta() {
      const key = this.activeColumn;
      return this.columns.find(column => column.key === key) || null;
    },
    /** 列 → 节点桶：只建一次，后面 O(1) */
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
        const result = [];
        for (const column of this.columns) {
          const own = this.columnQueries[column.key] || '';
          const columnMatches = fuzzy(column.label, this.query) || fuzzy(column.key, this.query);
          for (const node of this.nodesOfColumn(column.key)) {
            const byGlobal = columnMatches || fuzzy(this.searchTextOf(node), this.query);
            const byOwn = !own.trim() || fuzzy(this.searchTextOf(node), own);
            if (byGlobal && byOwn && this.passesHeaderFilter(node, column.key)) {
              result.push(this.rowOf(node, column));
            }
          }
        }
        return result;
      }
      const column = this.activeColumnMeta;
      if (!column) return [];
      const own = this.columnQueries[column.key] || '';
      return this.nodesOfColumn(column.key)
        .filter(node => !own.trim() || fuzzy(this.searchTextOf(node), own))
        .filter(node => this.passesHeaderFilter(node, column.key))
        .map(node => this.rowOf(node, column));
    },
    visibleCount() {
      return this.rows.length;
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
    batchOn() {
      return this.batchKind === 'layer';
    },
    batchCount() {
      return this.activeColumn ? this.columnPicked(this.activeColumn) : 0;
    },
    batchTotal() {
      return this.activeColumn ? this.nodesOfColumn(this.activeColumn).length : 0;
    },
    menuNodes() {
      const adapter = this.filtering;
      if (!adapter) return [];
      return this.nodes.map(node => adapter.nodeOf(node));
    },
    filterRequest() {
      if (!this.filtering || !this.filterOpen || !this.filterRect || this.activeColumn === '') return null;
      return { column: this.activeColumn, kind: 'filter', rect: this.filterRect };
    },
    /** 每一行的位置与高度（前缀和，O(行数)） */
    rowLayout() {
      const items = [];
      let top = 0;
      for (const row of this.rows) {
        const height = this.rowHeights[this.shapeOf(row)];
        items.push({ row: row, top: top, height: height });
        top += height;
      }
      return { items: items, total: top };
    },
    /** 当前滚动位置下要渲染的那一段（按累计高度二分找起点） */
    windowRows() {
      const items = this.rowLayout.items;
      const scrollTop = this.listScrollTop;
      if (items.length === 0) return [];
      let low = 0;
      let high = items.length - 1;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (items[mid].top + items[mid].height <= scrollTop) low = mid + 1;
        else high = mid;
      }
      const start = Math.max(0, low - 4);
      const limit = scrollTop + this.listHeight;
      const result = [];
      for (let index = start; index < items.length; index += 1) {
        const item = items[index];
        if (item.top > limit) break;
        result.push(item);
      }
      return result;
    }
  },
  watch: {
    visible(val) {
      if (!val) {
        this.disconnectListObserver();
        return;
      }
      this.init();
      this.$nextTick(() => {
        this.measureRowHeights();
        this.observeList();
        this.resetListScroll();
      });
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
    query(val) {
      if (String(val || '').trim() === '') return;
      /* 同一时间只有一种搜索口径：开始全局搜索就清掉列内搜索 / 筛选 */
      if (Object.keys(this.columnQueries).length) this.columnQueries = {};
      if (Object.keys(this.columnFilters).length) this.columnFilters = {};
      this.filterOpen = false;
      this.resetListScroll();
    },
    activeColumn() {
      this.resetListScroll();
    },
    columnQueries: {
      deep: true,
      handler() {
        this.resetListScroll();
      }
    },
    columnFilters: {
      deep: true,
      handler() {
        this.resetListScroll();
      }
    },
    mode(next) {
      if (next === 'live') this.batchKind = 'pick';
    }
  },
  created() {
    /** 搜索文本缓存（非响应式） */
    this.searchCache = new Map();
    this.probeObserver = null;
    this.listObserver = null;
    this.measureFrame = 0;
  },
  mounted() {
    this.onKeydown = event => {
      if (event.key === 'Escape' && this.visible) this.close();
    };
    document.addEventListener('keydown', this.onKeydown);
    window.addEventListener('resize', this.onViewportResize);
    /* 探针常驻：挂载即量，打开弹窗时行高已是最终值 */
    this.measureRowHeights();
    this.setupProbeObserver();
    this.$nextTick(() => {
      this.measureRowHeights();
      /* 字体是运行期注入的（swap），换上来后行高会变 —— 再量一次 */
      if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
        document.fonts.ready.then(() => this.measureRowHeights()).catch(() => {});
      }
      if (this.visible) {
        this.init();
        this.observeList();
        this.resetListScroll();
      }
    });
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.onKeydown);
    window.removeEventListener('resize', this.onViewportResize);
    if (this.probeObserver) this.probeObserver.disconnect();
    this.disconnectListObserver();
    if (this.measureFrame) cancelAnimationFrame(this.measureFrame);
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
  },
  methods: {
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
    /** 点档位：按当前格式写到各自的状态里（PNG 倍数 / SVG 尺寸互不干扰） */
    setScale(value) {
      if (this.format === 'svg') this.svgWidth = value;
      else this.pngScale = value;
    },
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
    /* ---------------- 初始化 ---------------- */
    init() {
      this.format = this.availableFormats[0] || '';
      this.mode = this.supportsPicked ? 'data' : (this.supportsLive ? 'live' : 'data');
      this.pngScale = this.defaultScaleOf('png');
      this.svgWidth = this.defaultScaleOf('svg');
      this.batchKind = 'pick';
      this.query = '';
      this.columnQueries = {};
      this.columnFilters = {};
      this.filterOpen = false;
      this.filterRect = null;
      this.filterBounds = null;
      this.listScrollTop = 0;
      this.activeColumn = this.columns.length ? this.columns[0].key : '';
      this.notice = '';
      /* 属性列默认全选 —— 清掉「见过」的集合，让 sync 把它们都当新字段 */
      this.knownFieldKeys = new Set();
      this.syncFieldChecks(this.fields);
      /* 默认全选；整列没有节点的用列值当叶子（允许只导出列头） */
      const next = new Set();
      for (const column of this.columns) {
        const nodes = this.nodesOfColumn(column.key);
        if (nodes.length) {
          for (const node of nodes) next.add(nodeValue(node.id));
        } else {
          next.add(columnValue(column.key));
        }
      }
      this.checkedSet = next;
    },
    nodesOfColumn(key) {
      return this.nodesByColumn.get(key) || [];
    },
    /* ---------------- 虚拟列表 ---------------- */
    probeOf(shape) {
      if (shape === 'title') return this.$refs.probeTitle || null;
      if (shape === 'ability') return this.$refs.probeAbility || null;
      if (shape === 'tag') return this.$refs.probeTag || null;
      return this.$refs.probeBoth || null;
    },
    shapeOf(row) {
      const hasAbilityLine = this.hasAbility(row);
      const hasTagLine = Boolean(row.tags && row.tags.length > 0);
      if (hasAbilityLine && hasTagLine) return 'both';
      if (hasAbilityLine) return 'ability';
      if (hasTagLine) return 'tag';
      return 'title';
    },
    /** 量四种探针的真实高度；量到不合理的小值就下一帧再试（最多 ~60 帧） */
    measureRowHeights() {
      const shapes = ['title', 'ability', 'tag', 'both'];
      const next = Object.assign({}, this.rowHeights);
      let ready = true;
      let changed = false;
      for (const shape of shapes) {
        const el = this.probeOf(shape);
        if (!el) {
          ready = false;
          continue;
        }
        const height = el.getBoundingClientRect().height;
        if (height > 20) {
          const rounded = Math.round(height * 100) / 100;
          if (Math.abs(rounded - next[shape]) > 0.5) changed = true;
          next[shape] = rounded;
        } else {
          ready = false;
        }
      }
      if (ready) {
        this.measureAttempts = 0;
        rowHeightCache = { width: window.innerWidth, heights: next };
        if (changed) this.rowHeights = next;
        return;
      }
      if (this.measureAttempts >= 60) return;
      this.measureAttempts += 1;
      this.measureFrame = requestAnimationFrame(() => this.measureRowHeights());
    },
    setupProbeObserver() {
      if (typeof ResizeObserver === 'undefined') return;
      const probe = this.$refs.probeBoth;
      if (!probe) return;
      if (this.probeObserver) this.probeObserver.disconnect();
      this.probeObserver = new ResizeObserver(() => this.measureRowHeights());
      this.probeObserver.observe(probe.parentElement || probe);
    },
    /** 节点列表实际高度 → 虚拟列表 */
    observeList() {
      const el = this.$refs.nodeList;
      if (!el) return;
      this.listHeight = el.clientHeight || this.listHeight;
      if (typeof ResizeObserver === 'undefined') return;
      this.disconnectListObserver();
      this.listObserver = new ResizeObserver(() => {
        const height = el.clientHeight;
        if (height > 0) this.listHeight = height;
      });
      this.listObserver.observe(el);
    },
    disconnectListObserver() {
      if (this.listObserver) {
        this.listObserver.disconnect();
        this.listObserver = null;
      }
    },
    onListScroll(event) {
      const target = event && event.currentTarget;
      this.listScrollTop = target ? target.scrollTop : 0;
    },
    resetListScroll() {
      this.listScrollTop = 0;
      this.$nextTick(() => {
        if (this.$refs.nodeList) this.$refs.nodeList.scrollTop = 0;
      });
    },
    onViewportResize() {
      this.measureRowHeights();
      this.resetListScroll();
    },
    /* ---------------- 勾选 ---------------- */
    setChecked(values, on) {
      const next = new Set(this.checkedSet);
      for (const value of values) {
        if (on) next.add(value);
        else next.delete(value);
      }
      this.checkedSet = next;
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
    toggleColumn(key, on) {
      const nodes = this.nodesOfColumn(key);
      if (nodes.length === 0) {
        this.setChecked([columnValue(key)], on);
        return;
      }
      this.setChecked(nodes.map(node => nodeValue(node.id)), on);
    },
    onColumnCheck(key, value) {
      this.toggleColumn(key, value);
    },
    nodeChecked(value) {
      return this.checkedSet.has(value);
    },
    onNodeCheck(value, on) {
      this.setChecked([value], on);
    },
    checkAll() {
      this.setChecked(this.rows.map(row => row.value), true);
    },
    clearAll() {
      this.checkedSet = new Set();
    },
    /* ---------------- 属性列 ---------------- */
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
    onFieldCheck(key, on) {
      const next = new Set(this.checkedFields);
      if (on) next.add(key);
      else next.delete(key);
      this.checkedFields = next;
    },
    /* ---------------- 搜索 / 列 ---------------- */
    searchTextOf(node) {
      const cached = this.searchCache.get(node);
      if (cached !== undefined) return cached;
      const text = []
        .concat(node.label, node.id, node.badge, node.abilityType, node.generality, node.requirement)
        .concat(Array.isArray(node.tags) ? node.tags : [])
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      this.searchCache.set(node, text);
      return text;
    },
    rowOf(node, column) {
      return {
        value: nodeValue(node.id),
        label: node.label,
        columnKey: column.key,
        columnName: column.label,
        tags: node.tags,
        badge: node.badge,
        abilityType: node.abilityType,
        generality: node.generality,
        requirement: node.requirement
      };
    },
    focusColumn(key) {
      if (this.searching) this.query = '';
      this.filterOpen = false;
      this.activeColumn = key;
    },
    activeColumnQuery() {
      return this.columnQueries[this.activeColumn] || '';
    },
    onActiveColumnQuery(value) {
      const text = value == null ? '' : String(value);
      const next = Object.assign({}, this.columnQueries);
      if (text.trim() === '' || this.activeColumn === '') delete next[this.activeColumn];
      else next[this.activeColumn] = text;
      this.columnQueries = next;
    },
    /* ---------------- 列内筛选（注入） ---------------- */
    onFilterOpen(event) {
      const el = event && event.currentTarget;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      this.filterRect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      const dialog = el.closest('.export-dialog');
      if (dialog) {
        const bounds = dialog.getBoundingClientRect();
        this.filterBounds = {
          left: bounds.left,
          top: bounds.top,
          right: bounds.right,
          bottom: bounds.bottom
        };
      } else {
        this.filterBounds = null;
      }
      this.filterOpen = true;
    },
    isEmptyFilterValue(filter) {
      if (!filter) return true;
      let attrsHit = false;
      const attrs = filter.attrs || {};
      for (const key of Object.keys(attrs)) {
        if (attrs[key] && attrs[key].length) { attrsHit = true; break; }
      }
      return !String(filter.keyword || '').trim() && !(filter.values && filter.values.length) && !attrsHit;
    },
    onColumnFilterUpdate(column, filter) {
      const next = Object.assign({}, this.columnFilters);
      if (filter && !this.isEmptyFilterValue(filter)) next[column] = filter;
      else delete next[column];
      this.columnFilters = next;
    },
    columnFilterCount(key) {
      const filter = this.columnFilters[key];
      if (!filter) return 0;
      let attrs = 0;
      const map = filter.attrs || {};
      for (const attrKey of Object.keys(map)) {
        attrs += (map[attrKey] && map[attrKey].length) || 0;
      }
      return ((filter.values && filter.values.length) || 0) + attrs;
    },
    passesHeaderFilter(node, key) {
      const adapter = this.filtering;
      const filter = this.columnFilters[key];
      if (!adapter || !filter) return true;
      return adapter.passes(node, filter);
    },
    /* ---------------- 行展示 ---------------- */
    shownTags(row) {
      return (row.tags || []).slice(0, MAX_TAGS);
    },
    hiddenTags(row) {
      return Math.max(0, (row.tags || []).length - MAX_TAGS);
    },
    hasAbility(row) {
      return Boolean(row.abilityType || row.generality || row.requirement);
    },
    abilityText(row) {
      const parts = [];
      if (row.abilityType) parts.push('能力类型: ' + row.abilityType);
      if (row.generality) parts.push('通用程度: ' + row.generality);
      if (row.requirement) parts.push('要求程度: ' + row.requirement);
      return parts.join('，');
    },
    rowTitle(row) {
      return [row.label, row.badge]
        .concat(row.tags || [])
        .concat([this.abilityText(row)])
        .filter(Boolean)
        .join('\n');
    },
    /* ---------------- 导出 ---------------- */
    /** 当前勾选 → ExportSelection（公开方法，宿主可直接取） */
    currentSelection() {
      return buildExportSelection({
        columns: this.columns,
        nodes: this.nodes,
        checked: this.checkedSet,
        fields: this.fields,
        checkedFields: this.checkedFields
      });
    },
    confirm() {
      if (!this.availableFormats.length) {
        this.warn('没有启用的导出格式');
        return;
      }
      if (this.mode === 'data' && !this.supportsPicked) {
        this.warn('当前未启用按选择导出');
        return;
      }
      if (this.mode === 'live' && !this.supportsLive) {
        this.warn('当前未启用按如图导出');
        return;
      }
      if (this.batchOn && this.mode === 'data') {
        if (!this.activeColumn) {
          this.warn('请先选择要逐节点导出的层级');
          return;
        }
        const batchSelection = this.currentSelection();
        if (!batchSelection) {
          this.warn('至少勾选一列');
          return;
        }
        if (this.batchCount === 0) {
          this.warn('当前层级还没有勾选节点，无法逐节点导出');
          return;
        }
        this.$emit('confirm', batchSelection, this.format, this.currentScale, 'data', {
          column: this.activeColumn
        });
        return;
      }
      if (this.supportsLive && this.mode === 'live') {
        this.$emit('confirm', null, this.format, this.currentScale, 'live');
        return;
      }
      const selection = this.currentSelection();
      if (!selection) {
        this.warn('至少勾选一列');
        return;
      }
      this.$emit('confirm', selection, this.format, this.currentScale, 'data');
    },
    warn(text) {
      this.notice = text;
      if (this.noticeTimer) clearTimeout(this.noticeTimer);
      this.noticeTimer = setTimeout(() => {
        this.notice = '';
        this.noticeTimer = null;
      }, 3000);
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
/* 弹窗外壳（原版用的是 TDesign t-dialog，这里手写等价外观） */
.export-dialog-mask{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;
  padding:24px;background:rgba(0,0,0,.4)}
/* ⚠️ 遮罩不要加 backdrop-filter / filter —— 会变成 fixed 后代的包含块，筛选面板定位会偏 */
.export-dialog{display:flex;flex-direction:column;width:1060px;max-width:calc(100vw - 48px);
  max-height:calc(100vh - 48px);background:#fff;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.14);
  overflow:hidden;color:#1d2129;font-family:inherit;font-size:14px;line-height:22px}
.export-dialog__hd{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 24px;
  font-size:16px;font-weight:600;line-height:24px}
.export-dialog__title{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.export-dialog__close{flex:none;width:24px;height:24px;padding:0;border:0;border-radius:4px;background:transparent;
  color:#86909c;font-size:16px;line-height:1;cursor:pointer;transition:.15s}
.export-dialog__close:hover{background:#f2f3f5;color:#1d2129}
.export-dialog__body{padding:0 24px;overflow-y:auto;min-height:0;
  scrollbar-width:none;-ms-overflow-style:none}
.export-dialog__body::-webkit-scrollbar{display:none;width:0;height:0}
.export-dialog__ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 24px}
.rg-status{font-size:12px;color:#4b5563}
.rg-status.is-error{color:#d54941}
.rg-actions{display:flex;gap:8px}
.rg-btn{height:32px;padding:0 16px;border:1px solid #dcdcdc;border-radius:4px;background:#fff;color:#4b5563;
  font-family:inherit;font-size:14px;cursor:pointer;transition:.15s}
.rg-btn:hover{border-color:#0052d9;color:#0052d9}
.rg-btn.primary{border-color:#0052d9;background:#0052d9;color:#fff}
.rg-btn.primary:hover{background:#266fe8;border-color:#266fe8;color:#fff}

/* ── 本地控件（替代 TDesign：radio-button / input / checkbox / button） ── */
.rg-radio-group{display:flex;flex-wrap:wrap;gap:8px}
.rg-radio-btn{height:32px;padding:0 18px;border:1px solid #dcdcdc;border-radius:4px;background:#fff;
  color:#4b5563;font-family:inherit;font-size:13px;cursor:pointer;transition:.15s;white-space:nowrap}
.rg-radio-btn:hover{border-color:#0052d9;color:#0052d9}
.rg-radio-btn.is-on{border-color:#0052d9;background:#eef4ff;color:#0052d9;font-weight:500}
/* 档位多（9 档），用更紧凑的按钮 */
.export-quality .rg-radio-btn{height:28px;padding:0 10px;font-size:12px}
.rg-input-wrap{display:flex;align-items:center;gap:6px;height:32px;padding:0 8px;
  border:1px solid #dcdcdc;border-radius:4px;background:#fff;box-sizing:border-box}
.rg-input-wrap:focus-within{border-color:#0052d9;box-shadow:0 0 0 2px rgba(0,82,217,.1)}
.rg-input{flex:1 1 auto;min-width:0;height:100%;padding:0;border:0;background:transparent;outline:none;
  color:#1d2129;font-family:inherit;font-size:13px}
.rg-input::placeholder{color:#a9aeb8}
.rg-search-ic{flex:none;color:#86909c}
.rg-input-clear{flex:none;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:#f2f3f5;
  color:#86909c;font-size:11px;line-height:1;cursor:pointer}
.rg-input-clear:hover{background:#e7e9ec;color:#1d2129}
.rg-checkbox{flex-shrink:0;position:relative;width:16px;height:16px;padding:0;border:1px solid #c5cbd4;
  border-radius:2px;background:#fff;cursor:pointer;transition:.15s}
.rg-checkbox:hover{border-color:#0052d9}
.rg-checkbox.is-on{border-color:#0052d9;background:#0052d9}
.rg-checkbox.is-on::after{content:"";position:absolute;left:4.5px;top:1.5px;width:4px;height:8px;
  border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.rg-checkbox.is-half{border-color:#0052d9;background:#0052d9}
.rg-checkbox.is-half::after{content:"";position:absolute;left:3px;top:6.5px;width:8px;height:2px;background:#fff}
.rg-btn-sm{height:30px;padding:0 10px;flex-shrink:0;border:1px solid #dcdcdc;border-radius:4px;background:#fff;
  color:#4b5563;font-family:inherit;font-size:12px;cursor:pointer;transition:.15s}
.rg-btn-sm:hover{border-color:#0052d9;color:#0052d9}

/* ── 以下照搬原版样式 ── */
.export-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 560px;
}

.live-hint-wrap {
  flex: 1 1 auto;
  min-height: 0;
}

.export-format {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.export-mode {
  margin-top: -4px;
}

.batch-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: -2px 0 10px;
  padding: 8px 12px;
  border: 1px solid rgb(0 82 217 / 18%);
  border-radius: 6px;
  background: rgb(0 82 217 / 5%);
  color: #4b5563;
  font-size: 12px;
  line-height: 20px;
}

.batch-summary__label { flex-shrink: 0; color: #86909c; }
.batch-summary__level {
  flex-shrink: 0;
  max-width: 220px;
  overflow: hidden;
  color: #1d2129;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.batch-summary__tip { margin-left: auto; flex-shrink: 0; color: #86909c; font-size: 11px; }
.batch-summary__dot,
.batch-summary__arrow { flex-shrink: 0; color: #86909c; }
.batch-summary__picked { flex-shrink: 0; font-variant-numeric: tabular-nums; }
.batch-summary__picked strong { color: #1d2129; font-weight: 600; }
.batch-summary__files {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  height: 24px;
  padding: 0 10px;
  border-radius: 12px;
  background: #0052d9;
  color: #fff;
  font-size: 12px;
  line-height: 24px;
  font-variant-numeric: tabular-nums;
}
.batch-summary__files strong { font-size: 14px; font-weight: 700; }
.batch-summary__files.is-empty { background: #e5e6eb; color: #86909c; }

.hint-batch { margin: 0 0 10px; }

.export-search { margin-bottom: 10px; }
/* 搜索放进范围标题行：与 30px 的按钮同高，不再单独占一行 */
.export-search--inline{flex:1 1 200px;min-width:150px;max-width:360px;height:30px;margin:0 6px}

.search-scope {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  margin-right: 0;
  border-radius: 4px;
  background: rgb(0 82 217 / 10%);
  color: #0052d9;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  flex-shrink: 0;
}

.export-tree-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.export-tree-head .matched { color: #0052d9; font-size: 12px; }
.export-tree-head .selected { margin-left: auto; color: #4b5563; font-size: 12px; white-space: nowrap; }

.column-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.column-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 8px;
  border: 1px solid rgb(0 0 0 / 10%);
  border-radius: 15px;
  background: #fff;
  color: #4b5563;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
  user-select: none;
}
.column-chip:hover { border-color: #0052d9; }
.column-chip.active { border-color: #0052d9; background: rgb(0 82 217 / 6%); color: #0052d9; }
.chip-label { max-width: 120px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.chip-count { color: #86909c; font-variant-numeric: tabular-nums; }
.column-chip.active .chip-count { color: #0052d9; }
.chip-query-dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: 50%; background: #0052d9; }
.chip-level-tag {
  flex-shrink: 0;
  height: 16px;
  padding: 0 5px;
  border-radius: 4px;
  background: #0052d9;
  color: #fff;
  font-size: 10px;
  line-height: 16px;
  white-space: nowrap;
}

.field-row { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.field-label { flex-shrink: 0; }
.field-chip-list { display: flex; flex: 1 1 auto; flex-wrap: wrap; gap: 6px; min-width: 0; }
.field-chip { height: 28px; border-radius: 14px; }
.field-count { flex-shrink: 0; color: #86909c; font-size: 12px; font-variant-numeric: tabular-nums; }

.node-pane {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 6px;
  background: #fafafa;
}
.node-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-bottom: 1px solid rgb(0 0 0 / 6%);
}
.node-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #1d2129;
  font-size: 13px;
  font-weight: 500;
}
.node-scope { color: #86909c; font-size: 12px; }
.node-search { width: 320px; max-width: 55%; height: 30px; flex-shrink: 0; }
.node-search .search-scope { margin-right: 0; }
.node-filter {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  flex-shrink: 0;
  padding: 0 8px;
  border: 1px solid rgb(0 0 0 / 12%);
  border-radius: 4px;
  background: #fff;
  color: #4b5563;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.node-filter:hover { border-color: #0052d9; color: #0052d9; }
.node-filter.active { border-color: #0052d9; background: rgb(0 82 217 / 6%); color: #0052d9; }
.node-filter svg { width: 14px; height: 14px; }
.filter-count {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #0052d9;
  color: #fff;
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}
.node-list { flex: 1 1 auto; min-height: 0; padding: 0 10px; overflow-y: auto; }
.node-list-body { position: relative; width: 100%; }

.node-row,
.node-row-probe {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  box-sizing: border-box;
  padding: 5px 0;
  overflow: hidden;
  border-bottom: 1px solid rgb(0 0 0 / 5%);
}
.node-row { position: absolute; left: 0; right: 0; min-height: 24px; }
.node-probe-host {
  position: fixed;
  top: 0;
  left: -10000px;
  width: 600px;
  visibility: hidden;
  pointer-events: none;
  font-size: 14px;
  line-height: 22px;
}
.node-row-probe { position: relative; }
.node-check--probe { width: 16px; height: 16px; flex-shrink: 0; }
.node-row:last-child { border-bottom: none; }
.node-empty { padding: 24px 0; color: #86909c; font-size: 12px; text-align: center; }
.node-check { flex-shrink: 0; margin-top: 2px; }

.node-body { display: flex; flex: 1 1 auto; flex-direction: column; gap: 2px; min-width: 0; }
.node-line { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 18px; overflow: hidden; }
.node-title-line .node-label {
  flex: 0 1 auto;
  max-width: 70%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #1d2129;
  font-size: 13px;
}
.node-badge {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 4px;
  background: #fff3e8;
  color: #e37318;
  font-size: 11px;
  white-space: nowrap;
}
.ability-label { flex-shrink: 0; color: #86909c; font-size: 11px; white-space: nowrap; }
.ability-chip { flex-shrink: 0; padding: 1px 5px; border-radius: 4px; color: #1d2129; font-size: 11px; white-space: nowrap; }
.ability-type { background: #e8f3ff; }
.ability-generality { background: #e8ffea; }
.ability-requirement { background: #fff3e8; }
.node-tag {
  flex-shrink: 0;
  padding: 1px 5px;
  border: 1px solid #e5e6eb;
  border-radius: 4px;
  background: #f7f8fa;
  color: #4e5969;
  font-size: 11px;
  white-space: nowrap;
}
.node-more {
  flex-shrink: 0;
  padding: 1px 4px;
  border: 1px dashed #c9cdd4;
  border-radius: 4px;
  color: #86909c;
  font-size: 11px;
  white-space: nowrap;
}
.node-column {
  flex-shrink: 0;
  margin-left: auto;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgb(0 82 217 / 8%);
  color: #0052d9;
  font-size: 11px;
}
.label { color: #4b5563; font-size: 12px; }
.hint { margin-top: 8px; color: #6b7280; font-size: 12px; line-height: 1.6; }
.hint-warn { color: #e37318; }
</style>

<style>
/* 滚动条隐藏：::-webkit-scrollbar 在 scoped 里匹配不到，必须放全局（类名前缀唯一） */
.export-dialog__body{scrollbar-width:none;-ms-overflow-style:none}
.export-dialog__body::-webkit-scrollbar{display:none;width:0;height:0}
</style>
