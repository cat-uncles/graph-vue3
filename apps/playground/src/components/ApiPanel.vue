<template>
  <div v-if="visible" class="api-mask" @click.self="close">
    <section class="api-panel" role="dialog" aria-modal="true">
      <header class="api-head">
        <div>
          <h2>图谱功能 / API</h2>
          <p>Props 参数表从组件真实定义读取；事件表列出全部对外事件与默认行为</p>
        </div>
        <div class="api-head-actions">
          <button type="button" class="api-copy" @click="copyDoc">{{ copied ? '已复制' : '复制 Markdown' }}</button>
          <button type="button" class="api-close" aria-label="关闭" @click="close">✕</button>
        </div>
      </header>

      <nav class="api-tabs">
        <button type="button" :class="{ on: tab === 'features' }" @click="tab = 'features'">功能</button>
        <button type="button" :class="{ on: tab === 'props' }" @click="tab = 'props'">Props <b>{{ propCount }}</b></button>
        <button type="button" :class="{ on: tab === 'ctrl' }" @click="tab = 'ctrl'">设置 <b>{{ ctrlCount }}</b></button>
        <button type="button" :class="{ on: tab === 'events' }" @click="tab = 'events'">事件 <b>{{ EVENT_ROWS.length }}</b></button>
        <button type="button" :class="{ on: tab === 'guide' }" @click="tab = 'guide'">用法 / 方法</button>
        <button type="button" :class="{ on: tab === 'perf' }" @click="tab = 'perf'">性能</button>
        <button type="button" :class="{ on: tab === 'export' }" @click="tab = 'export'">导出</button>
      </nav>

      <div ref="body" class="api-body">
        <!-- 功能清单 -->
        <div v-if="tab === 'features'" class="feat-groups">
          <div v-for="g in FEATURES" :key="g.title" class="feat-group">
            <h3>{{ g.title }}</h3>
            <ul>
              <li v-for="it in g.items" :key="it">{{ it }}</li>
            </ul>
          </div>
        </div>

        <!-- Props 参数表 -->
        <table v-else-if="tab === 'props'" class="api-table">
          <thead>
            <tr><th>参数</th><th>类型</th><th>默认</th><th>说明</th></tr>
          </thead>
          <tbody>
            <tr v-for="r in propRows" :key="r.k" :class="{ 'group-row': r.group }">
              <td v-if="r.group" colspan="4">{{ r.group }}</td>
              <template v-else>
                <td class="mono">{{ r.name }}<i v-if="r.required" class="req">*</i></td>
                <td class="mono muted">{{ r.type }}</td>
                <td class="mono muted">{{ r.def }}</td>
                <td>{{ r.desc || '—' }}</td>
              </template>
            </tr>
          </tbody>
        </table>

        <!-- 设置（ctrlOptions）表 -->
        <table v-else-if="tab === 'ctrl'" class="api-table">
          <thead>
            <tr><th>设置项</th><th>默认</th><th>说明 / 可选值</th></tr>
          </thead>
          <tbody>
            <tr v-for="r in ctrlRows" :key="r.k" :class="{ 'group-row': r.group }">
              <td v-if="r.group" colspan="3">{{ r.group }}</td>
              <template v-else>
                <td class="mono">{{ r.name }}</td>
                <td class="mono muted">{{ r.def }}</td>
                <td>{{ r.desc || '—' }}</td>
              </template>
            </tr>
          </tbody>
        </table>

        <!-- 用法 / 方法（详细手册） -->
        <div v-else-if="tab === 'guide'" class="guide">
          <section v-for="s in GUIDE_SECTIONS" :key="s.title" class="guide-sec">
            <h3>{{ s.title }}</h3>
            <p v-for="(p, i) in s.paras || []" :key="'p' + i" class="guide-p">{{ p }}</p>
            <ul v-if="s.bullets && s.bullets.length" class="guide-list">
              <li v-for="(b, i) in s.bullets" :key="'b' + i">{{ b }}</li>
            </ul>
            <pre v-if="s.code" class="guide-code">{{ s.code }}</pre>
            <table v-if="s.table" class="api-table">
              <thead>
                <tr><th v-for="(h, j) in s.table.head" :key="'h' + j">{{ h }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="(row, i) in s.table.rows" :key="'r' + i">
                  <td v-for="(c, j) in row" :key="'c' + j" :class="{ mono: j === 0 }">{{ c }}</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>

        <!-- 性能优化 -->
        <div v-else-if="tab === 'perf'" class="guide">
          <section class="guide-sec">
            <h3>最终方案：八层模型（可迁移到其他图谱）</h3>
            <p class="guide-p">完整参考手册见仓库 docs/PERFORMANCE.md；排查顺序：数据 → 构建 → 布局/绘制 → 帧循环 → 交互 → 导出。</p>
            <table class="api-table">
              <thead><tr><th>层</th><th>要解决的问题</th><th>核心手段</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in PERF_LAYERS" :key="'l' + i">
                  <td>{{ r[0] }}</td>
                  <td>{{ r[1] }}</td>
                  <td>{{ r[2] }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section class="guide-sec">
            <h3>迁移 Checklist（其他图谱照做）</h3>
            <ol class="guide-list">
              <li v-for="(t, i) in PERF_MIGRATE" :key="'m' + i">{{ t }}</li>
            </ol>
          </section>
          <section class="guide-sec">
            <h3>优化迭代（4 代，代码注释归纳）</h3>
            <p class="guide-p">仓库不维护性能版本号；按实现形态可归纳为四代。压测路由 /#/stress/fixed|list（10 万 / 100 万）与异形路由 /#/skin-graph/fixed|list（1 万）是验证入口。</p>
            <table class="api-table">
              <thead><tr><th>代</th><th>主题</th><th>代表方案</th><th>涉及文件</th></tr></thead>
              <tbody>
                <tr v-for="g in PERF_GENS" :key="g.v">
                  <td class="mono">{{ g.v }}</td>
                  <td>{{ g.topic }}</td>
                  <td>{{ g.items }}</td>
                  <td class="muted">{{ g.files }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section v-for="s in PERF_SECTIONS" :key="s.title" class="guide-sec">
            <h3>{{ s.title }}</h3>
            <ul class="guide-list">
              <li v-for="(it, i) in s.items" :key="'i' + i">{{ it }}</li>
            </ul>
          </section>
          <section class="guide-sec">
            <h3>最有效的方案（按收益排序）</h3>
            <ol class="guide-list">
              <li v-for="(t, i) in PERF_TOP" :key="'t' + i">{{ t }}</li>
            </ol>
          </section>
          <section class="guide-sec">
            <h3>实测数据（代码注释记录）</h3>
            <ul class="guide-list">
              <li>100 万节点全量拖动：frameNodes ~190ms/帧、drawNodes 遍历 ~60ms/帧 → 可视带二分后只遍历几百个</li>
              <li>10 万节点全量逐节点布局 ~220ms/帧 → 缓冲带外只做一次 y 比较</li>
              <li>连线逐条绘制每帧 ~650 次 stroke → Path2D 合并后个位数</li>
              <li>10 万节点若每卡一张纹理会吃十几 GB → 懒烘焙 + LRU 后只保留可见的 256 张</li>
              <li>1 万异形节点：同列共享纹理 ≈ 20 张；海报卡 1.5× 烘焙后长帧 p95 43 → 27ms，与 10 万普通节点同量级</li>
            </ul>
          </section>
        </div>

        <!-- 导出方案 -->
        <div v-else-if="tab === 'export'" class="guide">
          <section class="guide-sec">
            <h3>通用导出架构（可迁移到其他图谱）</h3>
            <p class="guide-p">任何图谱导出都可拆成同样六步；①②⑤⑥ 与渲染技术无关。完整方案见仓库 docs/EXPORT.md。</p>
            <table class="api-table">
              <thead><tr><th>步骤</th><th>做什么</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in EXPORT_GENERIC" :key="'eg' + i">
                  <td>{{ r[0] }}</td>
                  <td>{{ r[1] }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section class="guide-sec">
            <h3>格式分类与通用做法</h3>
            <table class="api-table">
              <thead><tr><th>类别</th><th>常见格式</th><th>通用做法</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in EXPORT_KINDS" :key="'ek' + i">
                  <td>{{ r[0] }}</td>
                  <td class="mono">{{ r[1] }}</td>
                  <td>{{ r[2] }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section class="guide-sec">
            <h3>迁移指引（含 Three.js / WebGL）</h3>
            <ul class="guide-list">
              <li v-for="(t, i) in EXPORT_MIGRATE" :key="'ex' + i">{{ t }}</li>
            </ul>
          </section>
          <section class="guide-sec">
            <h3>支持格式（本图谱 7 种）</h3>
            <p class="guide-p">图片格式（SVG/PNG）有清晰度 / 尺寸档位，数据格式不受影响。</p>
            <table class="api-table">
              <thead><tr><th>格式</th><th>性质</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in EXPORT_FORMATS" :key="'ef' + i">
                  <td class="mono">{{ r[0] }}</td>
                  <td>{{ r[1] }}</td>
                  <td>{{ r[2] }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section class="guide-sec">
            <h3>导出方式（3 种）</h3>
            <table class="api-table">
              <thead><tr><th>方式</th><th>含义</th><th>取数口径</th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in EXPORT_MODES" :key="'em' + i">
                  <td>{{ r[0] }}</td>
                  <td>{{ r[1] }}</td>
                  <td>{{ r[2] }}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section class="guide-sec">
            <h3>实现管线</h3>
            <ul class="guide-list">
              <li v-for="(t, i) in EXPORT_PIPELINE" :key="'ep' + i">{{ t }}</li>
            </ul>
          </section>
          <section class="guide-sec">
            <h3>相关 props / 事件</h3>
            <ul class="guide-list">
              <li>props：show-export、export-pos、export-variant、export-name、export-title、export-formats、export-png-scales、export-svg-sizes、export-default-*、export-show-*、export-fields、export-filtering、export-hint（详见「Props」页签）。</li>
              <li>事件：export-request（监听后自定义导出）、export-success / export-error / export-cancelled、graph-import（导入完成）。</li>
              <li>页面接管：监听 export-request 后不再打开内置弹窗，可直接调用 core 的 exportExcel / exportPng / exportJson 等一站式方法。</li>
            </ul>
          </section>
        </div>

        <!-- 事件表 -->
        <table v-else class="api-table">
          <thead>
            <tr><th>事件</th><th>触发</th><th>说明（含默认行为 / 接管方式）</th></tr>
          </thead>
          <tbody>
            <tr v-for="e in EVENT_ROWS" :key="e.name">
              <td class="mono">{{ e.name }}</td>
              <td class="muted">{{ e.when }}</td>
              <td>{{ e.desc }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script>
import RadialGraph from '@graph/radial-graph';
import { DEFAULT_CTRL } from '@graph/radial-graph/core/ctrl';

/*
 * 功能 / API 面板（演示页用）。
 * Props 表不手抄：直接读组件 props 定义（Vue2 / Vue3 SFC 都是 options.props），
 * 名称 / 类型 / 默认值自动与组件同步；中文说明从 DESC 映射补。
 */
const DESC = {
  embedded: '嵌入模式：相对定位撑满父容器（默认页面级铺满视口）',
  coreTitle: '圆心标题，空 = 用内置文案',
  coreType: '圆心类型名',
  coreDesc: '圆心描述',
  coreLogo: '圆心徽标图片地址（dataURI / URL），空 = 不画',
  graphData: '三列数据 { cols, counts }',
  ctrlOptions: '运行控制预设（覆盖设置面板默认值，如 colArcBend / coreDisplay）',
  runtimeConfig: '运行期配置快照（getRuntimeConfig() 的返回值）；重挂组件时回传以保留设置弹窗里改过的配置',
  showSearch: '显示搜索框',
  showFullscreen: '显示全屏按钮',
  showLegend: '显示图例按钮与面板',
  showBirdView: '显示鸟瞰图按钮与小地图',
  legendOpen: '图例面板默认展开',
  birdOpen: '鸟瞰图面板默认展开',
  showZoomControl: '显示左下角缩放控件',
  exportPos: '导出按钮位置：bottomright / topright',
  enableDrag: '允许鼠标拖动 / 滚轮滚动',
  enableWheel: '只允许滚轮滚动列（不平移）',
  enableZoom: '允许鼠标缩放',
  editEnabled: '写操作开关（无 store 时的新增 / 编辑 / 删除 / 导入 / 导出）',
  showSettings: '显示设置入口与设置弹窗',
  showColumnCount: '列头数量胶囊',
  showColumnAdd: '列头「新增」段',
  showColumnImport: '列头「导入」段',
  showColumnExport: '列头「导出」段',
  showColumnFilter: '列头筛选漏斗 + 节点多选面板',
  showColumnCountHint: '',
  nodeSkin: '节点卡片皮肤：glass / light / dark；异型 ticket 票券 / stack 层叠 / tab 标签 / fold 折页 / organic 柔边 / train 列车',
  headSkin: '列头皮肤：light / dark',
  coreSkin: '圆心皮肤：light / dark',
  trackSkin: '轨道皮肤：light / dark',
  trainSkin: '动车皮肤：light / dark',
  pillSkin: '节点悬停操作栏皮肤（空 = 跟随 nodeSkin）',
  palette: '基础调色板：light / dark',
  columnColors: '逐列颜色覆盖（按列循环）',
  wireColors: '连线颜色覆盖 { direct, base, core }',
  showNodeDrag: '卡内拖动换序手柄',
  showNodeCheckbox: '卡内多选框 + 列头全选',
  showNodeRadio: '卡内单选框',
  showNodeAdd: '节点「新增」段',
  addAskPosition: '节点新增先弹「新增位置」选择（监听 node-add 时不再弹）',
  showNodeInfo: '节点「详情」段',
  showNodeEdit: '节点「编辑」段',
  showNodeDelete: '节点「删除」段',
  showNodeJump: '节点「查看总览」段',
  showWires: '连线整体显隐',
  showWireDelete: '连线中点「取消关联」红 ✕',
  wireDeleteExclude: '不显示取消按钮的列 id 数组',
  showWireCreate: '端口拖拽新建关联',
  columnAdd: '每列「新增」按钮显隐 { 列id: true/false }',
  keepViewOnDataChange: '刷新数据时保留当前缩放 / 平移',
  nativeDrawer: 'true = 组件内置详情卡片；false = 抛 node-info 给页面',
  detailFetcher: '内置详情取数：(type, id) => Promise<data|null>',
  showExport: '右下角「导出」按钮',
  exportName: '导出文件名前缀',
  exportTitle: '导出面板标题',
  exportVariant: '导出弹窗版本：simple / classic',
  exportFormats: '导出格式白名单 svg/png/xlsx/xmind/pdf/word/json',
  exportPngScales: 'PNG 清晰度档位',
  exportSvgSizes: 'SVG 尺寸档位',
  exportDefaultPngScale: '默认 PNG 档位',
  exportDefaultSvgSize: '默认 SVG 档位',
  exportShowScale: '显示尺寸 / 清晰度档位',
  exportSupportsPicked: '导出方式：按选择',
  exportSupportsLive: '导出方式：按如图',
  exportSupportsBatch: '导出方式：逐节点',
  exportColumnOnly: '简约弹窗只在列上勾选',
  exportShowSvg: '弹窗显示 SVG',
  exportShowPng: '弹窗显示 PNG',
  exportShowXlsx: '弹窗显示 Excel',
  exportShowXmind: '弹窗显示 XMind',
  exportShowPdf: '弹窗显示 PDF',
  exportShowWord: '弹窗显示 Word',
  exportShowJson: '弹窗显示 JSON',
  exportShowSearch: '弹窗显示搜索框',
  exportShowColumns: '弹窗显示列选择',
  exportShowFields: '弹窗显示属性列',
  exportShowCheckboxes: '弹窗显示勾选框',
  exportFields: '属性列定义（Excel / Word 额外列、XMind 备注）',
  exportFiltering: '列内筛选注入点',
  exportHint: '导出弹窗补充提示',
  showImport: '右下角「导入」按钮（监听 import-request 可自定义窗口）',
  pageHeaderItems: '页头总览条条目',
  pageFooterItems: '页尾总览条条目',
  loading: '加载层宿主接管：null = 按 loadingMode 自动；true = 数据阶段（接口请求）；false = 挂载时强制关闭内置加载层',
  loadingText: '数据阶段文案（空 = loadingDataText / 内置文案）',
  loadingTitle: '加载层标题覆盖（空 = loadingTitle / 内置文案）',
  loadingProgress: '数据阶段进度 0–100；null = 不确定进度（进度条来回走）'
};

const FEATURES = [
  { title: '布局与视图', items: ['固定高度：列内滚动 / 循环，自适应铺满可视区', '全量展开：节点不滚动，拖动 / 滚轮查看全部', '圆弧度 0–2x（0 = 直线），纵向高度不变', '适配全景 / 1:1 原始尺寸 / 缩放控件 / 全屏'] },
  { title: '列与滚动', items: ['列头：名称 / 数量 / 筛选 / 新增 / 导入 / 导出', '列宽、列间距、列内容高度、列头高度', '内容滚动方向：来回 / 向下 / 向上，速度 0–10x', '列显隐（图例）、空列占位新增'] },
  { title: '节点', items: ['卡片皮肤 / 宽度 / 高度 / 缩略图 / 右上角标签', '悬停操作栏：新增 / 详情 / 编辑 / 删除 / 查看总览', '卡内拖拽换序（带让位动画）、多选 / 单选', '点击聚焦关联、搜索命中高亮 / 聚焦'] },
  { title: '连线', items: ['端口拖拽新建关联、连线中点红 ✕ 删除', '按列排除取消按钮、连线颜色 / 流光'] },
  { title: '轨道 / 动车', items: ['轨道样式：无 / 单轨 / 双轨 / 纯线 / 单线', '动车运行方式 / 速度 / 大小；圆心轨道与校徽', '轨道宽度 / 大小 / 圆弧度'] },
  { title: '搜索 / 图例 / 鸟瞰', items: ['搜索联想与结果定位、命中高亮 / 聚焦', '图例点击隐藏列、鸟瞰图（固定高度只画当前窗口）'] },
  { title: '导出 / 导入', items: ['SVG / PNG / Excel / Word / PDF / XMind / JSON', '按选择 / 按如图 / 逐节点，尺寸与清晰度档位', 'JSON 导入（默认文件选择；可监听 import-request 自定义）'] },
  { title: '页头 / 页尾', items: ['总览条条目、跟随图谱 / 固定边缘', '宽度铺满 / 跟随列宽 / 自定义，左中右对齐'] },
  { title: '加载进度', items: ['内置进度条：数据阶段（接口）+ 渲染阶段（引擎构建）', 'auto / always / off、进度条 / 环形、阈值、文案可配', '设置面板可一键预览（按当前样式 / 文案播放一次）', '宿主可通过 loading props 或 showLoading() 接管'] },
  { title: '主题', items: ['浅色 / 深色皮肤（节点 / 列头 / 圆心 / 轨道 / 动车）', '调色板、逐列颜色、连线颜色覆盖'] },
  { title: '性能', items: ['10 万 / 100 万节点渐进式构建', 'LOD 色块、纹理懒加载 + LRU 缓存', '异形节点 1 万演示：/#/skin-graph/fixed|list（纹理共享，全量/静止 60 FPS）'] },
  { title: '事件接管', items: ['全部业务动作对外抛事件（见「事件」页）', '监听后优先走页面：新增 / 导入 / 导出等不再弹内置窗口'] }
];

const EVENT_ROWS = [
  { name: 'node-add', when: '节点「新增」段', desc: '监听后直接抛（position 默认 below），不再弹内置「新增位置」；未监听且 addAskPosition 时走内置位置选择' },
  { name: 'node-edit', when: '节点「编辑」段', desc: '组件只抛事件，表单由页面打开' },
  { name: 'node-delete', when: '节点「删除」段', desc: '组件只抛事件，确认框由页面负责' },
  { name: 'node-info', when: '节点「详情」段', desc: 'native-drawer=false 时抛给页面；true 用组件内置详情卡片' },
  { name: 'node-activate', when: '「查看总览」/ 跳转图标', desc: '页面自定义跳转' },
  { name: 'node-click', when: '点击卡片主体', desc: '聚焦关联关系' },
  { name: 'node-hover', when: '悬停卡片', desc: 'payload 为空 = 移出节点' },
  { name: 'node-clear', when: '点击空白 / 清空聚焦', desc: '页面可同步关闭抽屉' },
  { name: 'node-reorder', when: '卡内拖动换序落位', desc: '组件已先改画面，页面持久化排序' },
  { name: 'selection-change', when: '多选 / 单选 / 列头全选', desc: '{ ci, keys } 当前列选中的节点 key' },
  { name: 'column-action', when: '列头 / 空列「新增 · 导入 · 导出」', desc: '{ action, ci, column }；未监听时引擎 toast 演示' },
  { name: 'column-visibility', when: '列显示 / 隐藏', desc: '内建图例 / 外部调用 / 搜索跳转都会触发' },
  { name: 'wire-create', when: '端口拖拽连线', desc: '{ fromKey, toKey, fromCi, toCi, direction }；direction=rtl 时 fromKey 是右列节点、应写入 relPrev，ltr 写入 relNext' },
  { name: 'wire-delete', when: '点击连线中点红 ✕', desc: '页面弹确认并调删除接口' },
  { name: 'import-request', when: '右下角「导入」', desc: '监听后不再弹默认文件选择器，页面打开自定义导入窗口' },
  { name: 'graph-import', when: '默认导入解析完成', desc: '{ cols }，组件已更新 graphData' },
  { name: 'export-request', when: '右下角「导出」', desc: '监听后不再打开内置导出弹窗，页面自定义导出' },
  { name: 'export-success', when: '内置导出成功', desc: '{ format, ... }' },
  { name: 'export-error', when: '内置导出失败', desc: '{ format, error }' },
  { name: 'export-cancelled', when: '内置导出取消', desc: '{ format }' },
  { name: 'view-change', when: '缩放 / 平移变化', desc: '{ z, x, y }' },
  { name: 'loading-start', when: '加载层实际显示', desc: '{ title, text, percent }；宿主 loading=true / 引擎构建 / showLoading() 都会触发' },
  { name: 'loading-progress', when: '加载进度变化', desc: '{ percent, phase, text, detail }；按整数百分比去重，phase: data / prepare / relations / layout / nodes / textures / done' },
  { name: 'loading-end', when: '加载层完全隐藏', desc: '{ cancelled? }；完成态停留 loadingMinMs 后触发' },
  { name: 'graph-ready', when: '引擎构建完成', desc: '页面可收起自定义 loading；内置加载层会自行收尾' }
];

/* ---------- 设置（ctrlOptions）说明：默认值直接读 DEFAULT_CTRL，文案在此维护 ---------- */
const CTRL_DESC = {
  nodeActionPos: '节点悬停操作栏位置：top 上 / bottom 下',
  layoutMode: '图谱模式：fixed 固定高度（列内滚动）/ list 全量展开（拖动查看全部）',
  colHeightMode: '固定高度列内容高度：auto 撑满可视区 / custom 用 colHeight',
  colHeight: 'custom 时的列内容高度（屏幕 px）',
  listTopPadPct: '全量展开时列头上方额外留白（占视口高 %）',
  viewMode: '视图：fit 适配居中 / actual 原始 100%',
  focusMode: '点击节点聚焦：search 平滑居中 / none 关闭',
  focusRefit: '进入专注时是否先重置为适配全景',
  headGap: '列头与节点列之间的垂直间距（逻辑 px）',
  contentMode: '列内容滚动方式：bounce 来回 / topdown 向下 / bottomup 向上',
  contentSpeed: '列内容滚动速度（倍率，0 = 停）',
  trainMode: '三列动车运行方式',
  trainSpeed: '三列动车速度',
  coreMode: '圆心动车方向',
  coreSpeed: '圆心动车速度',
  colTrainsVisible: '显示三列动车',
  coreTrainVisible: '显示圆心动车',
  trainPark: '三列动车隐藏时的停放位置：none / top / mid / bottom',
  coreTrainPark: '圆心动车隐藏时停放方向：none / top / bottom / left / right',
  colTrainScale: '三列动车大小（倍率）',
  coreTrainScale: '圆心动车大小（倍率）',
  syncSize: '动车 / 轨道宽度 / 轨道大小同组同比例联动',
  colTrackMode: '三列轨道：none / single / double / pure / line',
  colTrackWidth: '三列轨道宽度（倍率）',
  colTrackScale: '三列轨道大小（倍率）',
  colArcBend: '三列圆弧度 0–2x（0 = 直线）',
  nodeAlign: '无轨道时节点按列头对齐：left / center / right',
  coreTrackMode: '圆心轨道样式',
  coreTrackWidth: '圆心轨道宽度',
  coreTrackScale: '圆心轨道大小',
  coreEmblemScale: '圆心校徽大小（倍率）',
  nodeGap: '节点贴合轨道的水平间距',
  nodeVGap: '节点卡片纵向间距（逻辑 px）',
  nodeLodPx: '卡片渲染阈值：屏幕宽度低于该值画简化色块（0 = 关闭 LOD）',
  colHeadAlign: '列头对齐卡带：left / center / right',
  colHeadOffset: '列头水平偏移（逻辑 px）',
  colSpacing: '列与列 / 圆心↔首列的横向间距倍率',
  scrollBtnVisible: '显示每列「上滑 / 下滑」按钮',
  scrollBtnShowStatic: '静态列（内容不足一屏）也显示滚动按钮',
  scrollBtnAlign: '滚动按钮对齐：left / center / right / custom',
  scrollBtnOffset: '滚动按钮自定义偏移（px）',
  scrollBtnShowName: '滚动按钮上显示列名',
  wheelZoom: 'false = 仅 Ctrl+滚轮缩放；true = 直接滚轮缩放',
  coreGap: '圆心↔首列距离（0.5 = 基准 1×）',
  colHeadsVisible: '显示列头',
  colHeadWidthMode: '列头宽度：auto / node（与卡片同宽）/ custom',
  colHeadHeightMode: '列头高度：auto / custom',
  colHeadWidth: 'custom 列头宽度（逻辑 px）',
  colHeadHeight: 'custom 列头高度（逻辑 px）',
  highlightMode: '高亮：adjacent 仅直接相邻 / lineage 全关联',
  highlightFocus: '高亮时专注（隐藏非关联节点）',
  searchHighlight: '搜索高亮：focus 只亮匹配 / keep 不淡化',
  searchMatch: '搜索匹配：name 仅名称 / all 全字段',
  wireVisible: '显示连线',
  wireDirection: '允许的连线方向：ltr 仅左→右（默认）/ both 同时允许左→右（relNext）+ 右→左（relPrev）',
  wireColor: '连线颜色：dynamic 跟随列色 / static',
  wireDragColor: '拉线预览颜色：static / dynamic 跟随源列',
  wireFlow: '连线流光',
  wireArrow: '连线末端箭头',
  portDisplay: '端口显示：hover 悬停时 / always 始终',
  wireCurveX1: '连线曲线起点控制点水平拉距倍率',
  wireCurveX2: '连线曲线终点控制点水平拉距倍率',
  wireCurveY1: '连线曲线起点控制点纵向偏移倍率',
  wireCurveY2: '连线曲线终点控制点纵向偏移倍率',
  coreDisplay: '圆心区域：both 圆+文案 / circle 仅圆 / title 仅文案 / none 隐藏',
  coreTitleWidthMode: '圆心文案框宽度：auto / custom',
  coreTitleWidth: '圆心文案框宽度（逻辑 px）',
  coreTitleHeight: '圆心文案框高度（0 = 自适应）',
  coreTitleFontSize: '圆心文案字号（0 = 自适应）',
  coreTitlePadX: '圆心文案左右内边距（-1 = 自适应）',
  bgMode: '背景标识：rings 光环 / logo / none',
  pageHeaderVisible: '显示页头总览条',
  pageFooterVisible: '显示页尾总览条',
  searchPos: '搜索条位置：tl/tc/tr/bl/bc/br/custom',
  searchPosX: '搜索条自定义 x（pos=custom）',
  searchPosY: '搜索条自定义 y（pos=custom）',
  zoomPos: '缩放控件位置（六方位 + custom）',
  zoomPosX: '缩放控件自定义 x',
  zoomPosY: '缩放控件自定义 y',
  toolsPos: '右下工具栏位置（六方位 + custom）',
  toolsPosX: '工具栏自定义 x',
  toolsPosY: '工具栏自定义 y',
  showBtnLegend: '显示图例按钮',
  showBtnBird: '显示鸟瞰图按钮',
  showBtnExport: '显示导出按钮',
  showBtnImport: '显示导入按钮',
  showBtnSettings: '显示设置按钮',
  showBtnFull: '显示全屏按钮',
  showZoomIn: '显示放大按钮',
  showZoomOut: '显示缩小按钮',
  showZoomReset: '显示重置按钮',
  showZoomSlider: '显示缩放滑条',
  pageBarWidthMode: '页头条宽度：full / cols / custom',
  pageBarWidth: 'custom 页头条宽度（px）',
  pageBarHeightMode: '页头条高度：auto / custom',
  pageBarHeight: 'custom 页头条高度（px）',
  pageBarAlign: '页头条对齐：left / center / right',
  pageBarOffset: '页头条水平偏移（px）',
  pageBarVerticalMode: '页头 / 页尾纵向位置：follow 跟随图谱 / edge 固定画布边缘',
  pageHeaderOffset: '页头纵向偏移（逻辑 px）',
  pageFooterOffset: '页尾纵向偏移（逻辑 px）',
  loadingMode: '加载层：auto 渐进式构建或节点数达到阈值才显示 / always 总是 / off 关闭自动进度',
  loadingStyle: '加载层样式：bar 进度条 / ring 环形',
  loadingThreshold: 'auto 模式节点总数阈值（默认 3000；渐进式构建始终显示）',
  loadingMinMs: '加载层最短展示时长（ms，默认 400，避免小图闪烁）',
  loadingTitle: '加载层标题覆盖（空 = 内置「正在加载图谱」）',
  loadingDataText: '数据阶段文案覆盖（空 = 内置「正在获取图谱数据…」）',
  loadingRenderText: '渲染阶段文案覆盖（空 = 按阶段使用内置文案）',
  loadingDoneText: '加载完成文案覆盖（空 = 内置「加载完成」）'
};

const CTRL_GROUPS = [
  { g: '布局 / 视图', keys: ['layoutMode', 'viewMode', 'focusMode', 'focusRefit', 'colHeightMode', 'colHeight', 'listTopPadPct', 'headGap', 'colSpacing', 'coreGap', 'wheelZoom'] },
  { g: '内容滚动', keys: ['contentMode', 'contentSpeed'] },
  { g: '轨道 / 动车', keys: ['colTrackMode', 'colTrackWidth', 'colTrackScale', 'colArcBend', 'nodeAlign', 'coreTrackMode', 'coreTrackWidth', 'coreTrackScale', 'coreEmblemScale', 'colTrainsVisible', 'coreTrainVisible', 'trainMode', 'trainSpeed', 'coreMode', 'coreSpeed', 'trainPark', 'coreTrainPark', 'colTrainScale', 'coreTrainScale', 'syncSize'] },
  { g: '节点 / 列头', keys: ['nodeActionPos', 'nodeGap', 'nodeVGap', 'nodeLodPx', 'colHeadsVisible', 'colHeadWidthMode', 'colHeadHeightMode', 'colHeadWidth', 'colHeadHeight', 'colHeadAlign', 'colHeadOffset', 'scrollBtnVisible', 'scrollBtnShowStatic', 'scrollBtnAlign', 'scrollBtnOffset', 'scrollBtnShowName'] },
  { g: '高亮 / 搜索', keys: ['highlightMode', 'highlightFocus', 'searchHighlight', 'searchMatch'] },
  { g: '连线', keys: ['wireVisible', 'wireDirection', 'wireColor', 'wireDragColor', 'wireFlow', 'wireArrow', 'portDisplay', 'wireCurveX1', 'wireCurveX2', 'wireCurveY1', 'wireCurveY2'] },
  { g: '圆心 / 背景', keys: ['coreDisplay', 'coreTitleWidthMode', 'coreTitleWidth', 'coreTitleHeight', 'coreTitleFontSize', 'coreTitlePadX', 'bgMode'] },
  { g: '页头 / 页尾', keys: ['pageHeaderVisible', 'pageFooterVisible', 'pageBarWidthMode', 'pageBarWidth', 'pageBarHeightMode', 'pageBarHeight', 'pageBarAlign', 'pageBarOffset', 'pageBarVerticalMode', 'pageHeaderOffset', 'pageFooterOffset'] },
  { g: '控件位置', keys: ['searchPos', 'searchPosX', 'searchPosY', 'zoomPos', 'zoomPosX', 'zoomPosY', 'toolsPos', 'toolsPosX', 'toolsPosY'] },
  { g: '按钮级显隐', keys: ['showBtnLegend', 'showBtnBird', 'showBtnExport', 'showBtnImport', 'showBtnSettings', 'showBtnFull', 'showZoomIn', 'showZoomOut', 'showZoomReset', 'showZoomSlider'] },
  { g: '加载进度', keys: ['loadingMode', 'loadingStyle', 'loadingThreshold', 'loadingMinMs', 'loadingTitle', 'loadingDataText', 'loadingRenderText', 'loadingDoneText'] }
];

/* ---------- 导出方案 ---------- */
const EXPORT_GENERIC = [
  ['① 数据快照', '取稳定的导出数据，不拿被动画改写的对象'],
  ['② 选择 / 裁剪', '勾选子集 / 当前可见 / 按层级拆分；裁剪后重接连线'],
  ['③ 格式适配', '数据类 / 文档类 / 图片类（含矢量）三条独立管线'],
  ['④ 资源化', '打包（zip）、压缩（deflate）、分页、档位（清晰度 / 尺寸）'],
  ['⑤ 下载', 'Blob / a[download] 触发浏览器下载'],
  ['⑥ 进度与取消', '长任务分块 + 进度回调 + 可中止']
];

const EXPORT_KINDS = [
  ['数据类', 'JSON / Excel / CSV', '统一「行模型」：列定义 + 字段映射 + 行生成；JSON 直接序列化'],
  ['文档类', 'Word / PDF / XMind', '生成最小合法容器（OOXML / PDF / zip 内 XML），jszip 打包'],
  ['图片类', 'PNG / JPG', '栅格化画布（或离屏渲染）、分页、按档位缩放、压缩'],
  ['矢量类', 'SVG', '有布局模型重画真矢量；没有则位图嵌 <svg><image>']
];

const EXPORT_MIGRATE = [
  '2D Canvas：canvas.toBlob()；高倍率按 scale 放大离屏画布重绘；矢量可重画或嵌位图。',
  'Three.js / WebGL：preserveDrawingBuffer=true 或同帧读取，renderer.domElement.toDataURL；高清晰度临时 setPixelRatio/setSize 重渲染后还原；超大图分块截图拼接。',
  'Three.js 无原生矢量导出：可用布局数据离屏画 2D SVG 兜底，或导出 GLTF/JSON。',
  '文档类与渲染技术无关：Word/PDF/XMind 可直接复用 jszip + 最小容器方案。',
  '共性：档位做成配置 + 上限夹取防 OOM；长任务分块 + 可取消 + 进度；打包类懒加载；裁剪后重连连线。',
  '新增格式：core/export/exportFoo.js → 弹窗白名单 export-formats 加 foo → 需要档位时 exportScales 注册 → export/index.js 导出并接入 runExport。'
];

const EXPORT_FORMATS = [
  ['SVG (.svg)', '矢量', '有布局时重画真矢量；无布局时把画布快照嵌为 <image>'],
  ['PNG (.png)', '位图', '按清晰度倍率栅格化；大图分页；流式压缩（CompressionStream → pako）'],
  ['Excel (.xlsx)', '数据表', '列 / 节点 / 连线一行一条，属性列可勾选（jszip 懒加载）'],
  ['Word (.docx)', '文档', '图谱说明 + 表格（jszip 拼最小 docx，懒加载）'],
  ['PDF (.pdf)', '文档', '画布出 JPEG 分页（整张一页）再拼最小 PDF'],
  ['XMind (.xmind)', '脑图', '层级结构；属性列可作主题备注（jszip 懒加载）'],
  ['JSON (.json)', '数据', '列 / 节点 / 关系原样导出，可再导入']
];

const EXPORT_MODES = [
  ['按选择（picked）', '弹窗勾选列 / 节点 / 属性列后导出', '用勾选结果构建子图，连线自动重接到可见节点'],
  ['按如图（live）', '导出当前画布所见（含筛选 / 隐藏列）', '数据格式取引擎可见列与筛选后节点；图片取当前画布'],
  ['逐节点（batch）', '以某列为单位，每个节点导出独立文件并打包', '常用于「一家企业一份 Word / Excel」']
];

const EXPORT_PIPELINE = [
  '入口：右下角导出按钮 / 页面 ref.openExport()；监听 export-request 时改为抛事件由页面接管。',
  '取数：buildExportOptions(graphData)，按方式取「勾选子集 / 引擎实时可见 / 按列拆分」。',
  '分发：svg→exportSvg（真矢量或快照）；png→exportPng（栅格化+分页）；xlsx→exportExcel；docx→exportWord；pdf→exportPdf；xmind→exportXmind；json→exportJson。',
  '下载：downloadBlob / downloadText / downloadPngPages；结束时发 export-success / -error / -cancelled。',
  '性能：jszip/pako 懒加载；长导出带进度与取消（beginExportProgress / requestExportCancel）；PNG 档位有像素上限防 OOM。',
  '图片档位：PNG 清晰度 0.6–4x（0 = 最高）；SVG 输出宽度 2000–5000px（0 = 最高）。'
];

const PERF_GENS = [
  {
    v: 'V1 基线', topic: '先跑通 10 万',
    items: '视口剔除、按需纹理 + LRU、hover 预烘焙、连线只画可见',
    files: 'textures.js（texFor/LRU、hover 预烘焙）、nodes.js（frameNodes 视口剔除、drawWires）、relations.js（adjacency/relMap、forEachVisibleRelation）'
  },
  {
    v: 'V2 批量与降级', topic: '减少绘制调用',
    items: 'Path2D 批量、LOD 色块 + 抽样、纹理共享、自适应纹理预算',
    files: 'nodes.js（LOD 批绘/lodSample/adaptiveLod、悬停操作栏预烘焙）、textures.js（NODE_TEX_SHARE 同内容纹理共享）'
  },
  {
    v: 'V3 结构与缓存', topic: '减少每帧计算',
    items: '可视带二分、几何/高度缓存、float32 局部坐标、脏渲染、输入信号比较、时间基准滚动',
    files: 'nodes.js（collectFrameSprites/lowerBoundBaseY、LOX/LOY）、geometry.js（GEOM_CACHE、contentTopY 缓存）、textures.js（卡片高度 WeakMap）、index.js（sceneAnimating、inputVisualSig、dt 传参）'
  },
  {
    v: 'V4 规模与渐进', topic: '冲 100 万',
    items: '渐进式构建 + MessageChannel、专注模式按 key 索引、窗口化鸟瞰、rAF 合并',
    files: 'index.js（startProgressiveBuild）、nodes.js（begin/append/finish 构建、focus 按 key 索引、spriteByIi）、utils/yieldMain.js（MessageChannel 让出）、interaction.js（鸟瞰抽样 2000、拖动 rAF 合并、固定高度窗口化）'
  }
];

const PERF_LAYERS = [
  ['1 数据层', '巨型数据进响应式 / 重复对象', '非响应式 store、对象复用、稳定引用'],
  ['2 构建层', '长任务冻结主线程', '渐进式分帧 + MessageChannel 让出、按列构建'],
  ['3 纹理层', '每帧烘焙 / 内存爆 / 首悬停卡', '按需烘焙 + LRU + 同内容共享 + hover 预烘焙'],
  ['4 布局层', '每帧 O(N) 计算', '可视带二分 + 缓冲带 + 签名缓存'],
  ['5 绘制层', 'draw call / 栅格化调用爆炸', 'LOD 降级 + Path2D 批量 + 抽样 + 亚像素跳过'],
  ['6 帧循环层', '空转耗电、掉帧抖动', '脏渲染 + 输入信号比较 + rAF 合并 + dt'],
  ['7 交互层', '命中计算重、悬停重绘', '命中与纹理解耦、预烘焙切换、节流合并'],
  ['8 导出层', '大数据导出卡死', '分块渲染 + 可取消 + 流式压缩']
];

const PERF_MIGRATE = [
  '先建基线：同数据 / 同视口 / 同交互，压测页记录 FPS、帧间隔、构图耗时。',
  '大数组不进响应式；超过 ~5000 个对象就考虑分帧构建（MessageChannel 让出）。',
  '资源懒加载 + LRU + 同内容共享 + 悬停/选中态预烘焙（2D 离屏 canvas；WebGL 用纹理 atlas）。',
  '按主排布轴排序 + 二分/空间分区，只算可视带并缓存几何。',
  '2D：LOD + Path2D 批量 + 抽样；WebGL/Three：InstancedMesh + LOD + 视锥剔除 + 合并 draw call。',
  '帧循环做脏渲染与 dt；交互命中与渲染解耦；导出分块 + 可取消。'
];

const PERF_SECTIONS = [
  {
    title: '纹理（textures.js）',
    items: [
      '按需烘焙 + LRU 256 张（NODE_TEX_MAX）：只烘画到的卡片，启动不再逐节点建离屏 canvas。',
      '同内容共享（NODE_TEX_SHARE WeakMap）：item + 列宽高 + 缩略图相同 ⇒ 复用一张纹理。',
      '异形（海报式）皮肤共用同一套纹理管线：同列复用 item 时命中共享缓存（1 万节点约 20 张纹理）。',
      '海报卡专用烘焙倍率（textures.js 的 nodeTexScale）：普通卡 3×，海报卡 1.5×。适配视图下纹理与显示像素约 1:1，逐帧 drawImage 填充量降约 75%，长帧 p95 43ms → 27ms；hover 预烘焙同步 1.5×；导出由 EXPORT_TEX_SCALE 抬升，仍按导出倍率烘焙，不受影响。',
      'hover 纹理预烘焙 + 独立 LRU 40：悬停只 drawImage，不缩放位图、不 shadowBlur。',
      '悬停操作栏整图预烘焙（getPillTexture）：每段高亮是另一张整图，切换只换图不重排字。',
      '启动预热 warmVisibleTextures / warmHoverTextures：首屏与首次悬停不卡。',
      '淘汰时清 ns.tex（dropNodeTex）：释放精灵强引用，内存不涨。'
    ]
  },
  {
    title: '渲染（nodes.js）',
    items: [
      '视口剔除 + 缓冲带：正常 1.5 屏、LOD 档 0.5 屏、连线亚像素 0.15 屏。',
      '可视带二分定位（collectFrameSprites + lowerBoundBaseY）：每帧只遍历可见几百个节点。',
      'posMap 只建可见节点；连线/端口/命中都从 posMap 出发。',
      'LOD 色块 + Path2D 批量 + 直角快路径 + 行号取模抽样（>4000 块时）。',
      '自适应 LOD 预算（adaptiveLod）：按纹理容量反推阈值，避免 LRU 抖动。',
      '连线批量 Path2D；不足 0.1 设备像素时整层跳过。',
      'float32 局部坐标（LOX/LOY）：千万级坐标下细线与箭头不消失。',
      '几何缓存 GEOM_CACHE、contentTopY 签名缓存、卡片高度 WeakMap。'
    ]
  },
  {
    title: '帧循环（index.js）',
    items: [
      '脏渲染：静止不重绘，200ms 兜底；sceneAnimating 列全所有动画源。',
      'inputVisualSig：悬停状态没变化不重绘。',
      '时间基准滚动（dt）：掉帧不减速、高刷不加速。',
      'rAF 合并：鸟瞰拖动、ResizeObserver 一帧只处理一次。'
    ]
  },
  {
    title: '构建与关系（index.js / relations.js）',
    items: [
      '渐进式构建 + MessageChannel yieldMain：避开嵌套 setTimeout 的 4ms 下限。',
      '按列分帧构建（begin/append/finishColumnBuild）。',
      '关系索引 adjacency / parents / children / relMap + forEachVisibleRelation：连线不扫全量。'
    ]
  },
  {
    title: '交互 / 鸟瞰 / 导出',
    items: [
      '命中用卡片实际宽高 + 中心距离，不依赖纹理是否已烘。',
      '鸟瞰抽样上限 2000；固定高度只画当前窗口；包围盒缓存；拖动 rAF 合并。',
      '导出分块渲染（nextEngineFrame）可取消；PNG 用 CompressionStream，退回 pako。'
    ]
  }
];

const PERF_TOP = [
  '可视带二分 + 缓冲带：100 万节点从 ~190ms/帧 降到只遍历可视几百个。',
  '纹理懒烘焙 + LRU + 共享：10 万不炸内存，百万拖动只剩 drawImage。',
  'LOD 色块 + 自适应预算 + 抽样：绘制调用数量级下降，且杜绝每帧淘汰重烘。',
  '渐进式构建 + MessageChannel：首屏不冻、构建墙钟更短。',
  '连线 Path2D 批量：每帧几百次 stroke 合并为个位数。',
  '脏渲染 + 输入信号比较：空闲 / 同卡内移动时 CPU 接近 0。',
  'hover 整图预烘焙：悬停不卡、文字不闪。',
  '海报卡按 1.5× 烘焙（普通卡 3×）：异形卡面积是普通卡 4–6 倍，降倍率后长帧 p95 43→27ms，与 10 万普通节点同量级。',
  'float32 局部坐标：超长列表下细线/箭头不再被量化掉。'
];

const GUIDE_SECTIONS = [
  {
    title: '1. 快速开始',
    paras: [
      'Vue 2 / Vue 3 各有一份仓库（@graph/radial-graph），组件从包根引入，纯引擎从 /core 引入。'
    ],
    code: `<template>
  <radial-graph
    ref="graph"
    :graph-data="graphData"
    :ctrl-options="ctrl"
    :native-drawer="false"
    @node-add="openMyAdd"
    @node-edit="openMyEdit"
    @node-delete="onDelete"
    @node-info="openMyDrawer"
    @column-action="onColumnAction"
  >
    <template #topbar>页面自己的顶部导航</template>
  </radial-graph>
</template>

<script>
import RadialGraph from '@graph/radial-graph';
import { makeSampleCols } from '@graph/radial-graph/core';

export default {
  components: { RadialGraph },
  data() {
    return {
      graphData: makeSampleCols(),
      ctrl: { layoutMode: 'fixed', colArcBend: 0, coreDisplay: 'none' }
    };
  }
};
<\/script>`,
    bullets: [
      '数据：graphData（列 + 节点 + 关系）',
      '运行参数：ctrlOptions（与设置弹窗同一套，启动时合并）',
      '界面能力：show-* / enable-* props',
      '业务动作：监听事件，接自己的弹窗 / 接口',
      '命令式操作：ref 调实例方法（重置视图、显隐列…）'
    ]
  },
  {
    title: '2. 全功能示例（照搬即可）',
    paras: [
      '下面是覆盖全部 props 的完整写法（界面开关 + 主题 + 导出细节 + 高级）。整段复制后按需删减即可；逐项默认值以「Props」页签为准。'
    ],
    code: `<radial-graph
  ref="graph"
  :graph-data="graphData"
  :ctrl-options="ctrl"
  :core-title="'示例中心'"
  :core-type="'组织'"
  :core-desc="'中心节点的描述'"
  :core-logo="''"

  :native-drawer="true"
  :edit-enabled="true"

  :loading="loading"
  :loading-text="loadingText"
  :loading-progress="loadingProgress"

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
  :legend-open="true"
  :bird-open="true"
  export-pos="bottomright"

  :show-column-count="true"
  :show-column-add="true"
  :show-column-import="true"
  :show-column-export="true"
  :show-column-filter="true"

  :show-node-drag="true"
  :show-node-checkbox="true"
  :show-node-radio="true"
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
  export-name="演示图谱"

  :page-header-items="pageHeaderItems"
  :page-footer-items="pageFooterItems"


  node-skin="glass"
  head-skin="light"
  core-skin="light"
  track-skin="light"
  train-skin="light"
  pill-skin=""
  palette="light"
  :column-colors="[]"
  :wire-colors="{}"


  :export-formats="['svg','png','xlsx','xmind','pdf','word','json']"
  :export-png-scales="[1, 2, 3]"
  :export-svg-sizes="[1600, 2400, 3200]"
  :export-default-png-scale="2"
  :export-default-svg-size="2400"
  :export-show-scale="true"
  :export-supports-picked="true"
  :export-supports-live="true"
  :export-supports-batch="true"
  :export-column-only="false"
  :export-show-svg="true"
  :export-show-png="true"
  :export-show-xlsx="true"
  :export-show-xmind="true"
  :export-show-pdf="true"
  :export-show-word="true"
  :export-show-json="true"
  :export-show-search="true"
  :export-show-columns="true"
  :export-show-fields="true"
  :export-show-checkboxes="true"
  :export-fields="[]"
  export-title="导出图谱"
  export-hint=""
  :export-filtering="null"


  :detail-fetcher="(type, id) => api.detail(type, id)"
  :column-add="{ groups: true, companies: false }"
  :wire-delete-exclude="['academy']"
  :keep-view-on-data-change="false"
  :embedded="false"

  @node-add="onNodeAdd"
  @node-edit="onNodeEdit"
  @node-delete="onNodeDelete"
  @node-info="onNodeInfo"
  @node-click="onNodeClick"
  @node-activate="onNodeActivate"
  @node-reorder="onNodeReorder"
  @selection-change="onSelectionChange"
  @column-action="onColumnAction"
  @column-visibility="onColumnVisibility"
  @wire-create="onWireCreate"
  @wire-delete="onWireDelete"
  @import-request="onImportRequest"
  @export-request="onExportRequest"
  @view-change="onViewChange"
  @node-hover="onNodeHover"
  @node-clear="onNodeClear"
  @graph-import="onGraphImport"
  @export-success="onExportSuccess"
  @export-error="onExportError"
  @export-cancelled="onExportCancelled"
  @loading-start="onLoadingStart"
  @loading-progress="onLoadingProgress"
  @loading-end="onLoadingEnd"
  @graph-ready="onGraphReady"
>
  <template #topbar>页面自己的顶部导航</template>
</radial-graph>`,
    table: {
      head: ['props 分组', '管什么', '不传时'],
      rows: [
        ['enable-drag / enable-wheel / enable-zoom', '拖动 / 滚轮 / 缩放交互', '不可交互'],
        ['show-search / show-settings / show-legend / show-bird-view / show-zoom-control / show-fullscreen', '全局面板与工具按钮', '不显示'],
        ['show-export / show-import', '右下角导入导出', '不显示'],
        ['show-column-count / -add / -import / -export / -filter', '列头数量、分段按钮、筛选漏斗', '不显示'],
        ['show-node-drag / -checkbox / -radio', '卡内拖拽换序、多选、单选', '不显示'],
        ['show-node-add / -info / -edit / -delete / -jump', '悬停操作栏各段按钮', '不显示'],
        ['add-ask-position', '新增前先选位置（监听 node-add 时不再弹）', '直接向下同级'],
        ['show-wires / show-wire-create / show-wire-delete', '连线、拖拽建连、中点取消', '不显示'],
        ['native-drawer / detail-fetcher', '内置详情卡片 / 详情取数 (type, id)', 'true / 只用画布字段'],
        ['edit-enabled', '写操作总开关（有登录态时以登录态为准）', 'true'],
        ['node-skin / head-skin / core-skin / track-skin / train-skin / pill-skin / palette', '各部件皮肤与调色板（light / dark / glass；node-skin 另有 5 种异型）', 'glass + light'],
        ['column-colors / wire-colors', '逐列颜色 / 连线颜色覆盖', '跟随调色板'],
        ['export-variant / export-name / export-formats', '导出弹窗版本、文件名、格式白名单', 'simple / 内置名 / 全格式'],
        ['export-png-scales / export-svg-sizes / export-default-* / export-show-scale', '导出清晰度 / 尺寸档位与默认值', '内置档位'],
        ['export-supports-picked / -live / -batch', '导出方式：按选择 / 按如图 / 逐节点', '全部支持'],
        ['export-show-svg…export-show-json / export-show-search / -columns / -fields / -checkboxes', '导出弹窗里各格式与区块的显隐', '全部显示'],
        ['export-fields', '属性列定义（Excel / Word 额外列、XMind 备注）', '无'],
        ['column-add', '逐列「新增」按钮显隐（列 id → 布尔）', '按列数据配置'],
        ['wire-delete-exclude', '不显示连线取消按钮的列 id', '无'],
        ['keep-view-on-data-change', '刷新数据保留当前缩放 / 平移', 'false'],
        ['embedded', '嵌入模式：相对定位撑满父容器', 'false（页面级铺满）'],
        ['legend-open / bird-open / export-pos', '图例 / 鸟瞰默认展开、导出按钮位置', 'true / bottomright']
      ]
    },
    bullets: [
      'show-* 全部默认 true，示例里显式写出来是为了让人一眼看到「能开哪些功能」，实际用时删掉不需要的即可。',
      '事件全部接上代表「所有默认窗口都交给页面」；只接其中一部分时，未接的动作仍走内置窗口。'
    ]
  },
  {
    title: '3. graphData 数据契约',
    paras: [
      '根是对象 { cols, counts? }，不是裸数组：可放 counts 等附加字段、与导入/导出 JSON 同构、组件签名以后加字段也不用改。',
      '导入的 JSON 文件两种都接受：裸数组 [...] 或 { cols: [...] }；组件 graph-data prop 需 { cols }。'
    ],
    table: {
      head: ['字段', '类型', '说明'],
      rows: [
        ['cols[]', 'Array', '列数组，按从左到右顺序排列'],
        ['cols[].id', 'String', '列 id（导入导出、wire-delete-exclude、column-add 用）'],
        ['cols[].name', 'String', '列头名称'],
        ['cols[].type', 'point | task | path', '节点卡片样式类型'],
        ['cols[].speed', 'Number', '该列滚动速度倍率（默认 1）'],
        ['cols[].items', 'Array', '该列节点数组（顺序即列内顺序）'],
        ['cols[].cardWidth', 'Number', '可选：该列卡片宽度（设置弹窗的按列宽度优先；海报式皮肤常用 300–340）'],
        ['cols[].relNext', 'Array', 'relNext[i]：本列第 i 个节点连到下一列的下标数组'],
        ['cols[].coreLinks', 'Array', '仅首列：圆心连到首列哪些节点'],
        ['cols[].actions / actionLabels', 'Array / Object', '可选：覆盖该列可用动作 / 操作段文案'],
        ['items[]', 'Object', '节点：{ id, name, fullName, sub, badge, cardTag, meta, footnote, count, raw, skin }'],
        ['cols[].relPrev', 'Array', 'relPrev[i]：本列第 i 个节点连到「上一列」的下标数组（右→左；仅 wireDirection=both 时渲染/建连）'],
        ['cardTag', 'String', '分类/眉标：普通皮肤是右上角胶囊；海报式异型皮肤是左上小字（tab 皮肤位于凸起下方）'],
        ['footnote', 'String', '海报式皮肤按钮下方的小字（如票券日期；不传不显示）'],
        ['counts', 'Object', '可选，总览数量等页面自用数据']
      ]
    },
    code: `{
  cols: [
    {
      id: 'level1', name: '分组', type: 'point', speed: 1,
      items: [{ id: 'g1', name: '分组 A', sub: '3 个主题', count: 6 }],
      relNext: [[0, 1]],     // 第 0 个节点 -> 下一列第 0、1 个
      coreLinks: [0, 1, 2]   // 圆心 -> 首列第 0、1、2 个
    }
  ],
  counts: { groups: 4 }
}`
  },
  {
    title: '4. 节点之间的连线',
    paras: [
      '连线方向：圆心 → 首列（coreLinks，始终左→右）；节点之间 ltr 用 relNext（左→右），rtl 用 relPrev（右→左）。默认 wireDirection=ltr 只显示 relNext；切到 both 时两套同时显示/可建连，圆心连线不反转。'
    ],
    table: {
      head: ['规则', '说明'],
      rows: [
        ['相邻列', 'relNext 只连下一列，不跨列、不反向；一对多 / 多对一都支持'],
        ['去重', '重复关系自动去重（relMap）'],
        ['缺省', 'relNext / coreLinks 缺省或空数组 = 无连线'],
        ['隐藏列穿透', '图例隐藏中间列后，两端自动直连（reachSet），不会断线'],
        ['节点 key', 'c{列号}i{行号}；圆心 core:0（事件 / 导出同格式）'],
        ['换序同步', '列内拖拽换序后，组件自动重排 relNext 行/值与 coreLinks，并重建连线'],
        ['运行时新增', '端口拖拽只能连「下一个可见列」；同列 / 跨列 / 反向 / 自连会提示；成功后进 extraRels 并抛 wire-create'],
        ['运行时删除', '中点红 ✕ → removedRels（本会话内不再画）；抛 wire-delete'],
        ['展示方向', 'ctrlOptions.wireDirection = ltr（默认，仅左→右）/ both（同时允许 relNext 左→右 + relPrev 右→左；both 下从节点右缘拖出=左→右，从左缘拖出=右→左；圆心→首列始终左→右）'],
        ['持久化', '事件里调后端保存；保存后重新下发 graph-data（推荐由关系表生成 relNext，避免下标漂移）']
      ]
    },
    code: `// 一对多 + 多对一
{
  cols: [
    { id: 'a', name: '分组', type: 'point',
      items: [{ id: 'a1', name: 'A' }, { id: 'a2', name: 'B' }],
      relNext: [[0, 1], [1]],   // A→1、2；B→2
      coreLinks: [0, 1] },
    { id: 'b', name: '事项', type: 'task',
      items: [{ id: 'b1', name: '1' }, { id: 'b2', name: '2' }] }
  ]
}

// 运行时事件
wire-create({ fromKey, toKey, fromCi, toCi, direction })
// ltr（左→右，写 relNext）：fromKey='c0i1' → toKey='c1i0'
// rtl（右→左，写 relPrev）：fromKey='c1i0' → toKey='c0i1'
wire-delete({ aKey, bKey, fromCi, toCi, kind })        // kind: 'core' | 'normal'`
  },
  {
    title: '5. 三层配置怎么分工',
    table: {
      head: ['层', '传法', '用途', '例子'],
      rows: [
        ['Props', '组件属性', '界面显隐 / 能力开关 / 数据', 'show-search、show-node-add、edit-enabled'],
        ['ctrlOptions', '对象，启动合并进 S.CTRL', '运行参数（布局、滚动、轨道、间距…）', '{ layoutMode: "fixed", colArcBend: 0 }'],
        ['事件', '@事件名', '业务动作交给页面', '@node-add、@wire-create'],
        ['实例方法', 'this.$refs.graph.xxx()', '命令式操作', 'resetView()、setColumnVisible()']
      ]
    },
    bullets: [
      'ctrlOptions 只需传想覆盖的键，其余用 DEFAULT_CTRL（见「设置」页签）。',
      '设置弹窗改的是同一份 S.CTRL，运行中即时生效；layoutMode 只在挂载时读取，切换需重新挂载组件（如换 key）。',
      '同一能力同时受 props 与 ctrlOptions 控制时，props 为 false 优先隐藏。',
      '需要换 key 重挂组件又要保留设置时：重挂前调 getRuntimeConfig()，把结果经 runtime-config 传回；启动时会合并进 ctrlOptions，并恢复界面 / 主题 / 加载层的运行期覆盖（压测面板的「保留设置」开关就是它的用法：开 = 跨「重新生成」保留，关 = 回到页面预设）。',
      '设置弹窗的「界面 / 主题 / 导出 / 圆心 / 加载」页签会实时修改 props 的运行期值（会话级，不写回页面），方便预览；props=false 视为硬上限，面板内锁定并提示原因。'
    ]
  },
  {
    title: '6. 事件接入（含接管默认窗口）',
    code: `// 节点「新增」：监听后不再弹内置「新增位置」，由页面打开自己的表单
onNodeAdd(payload) {
  // payload: { key, ci, ii, item, column, isLast, position }
  this.form = { visible: true, mode: 'add', ...payload };
}
// 编辑 / 删除：组件只抛事件
onNodeEdit(p) { this.form = { visible: true, mode: 'edit', node: p }; }
onNodeDelete(p) { this.confirm('确认删除？', () => this.api.delete(p.item.id)); }
// 列头 / 空列 新增·导入·导出
onColumnAction({ action, ci, column }) { /* 自己开窗口 */ }
// 导入 / 导出：监听后不再走内置窗口
@import-request="openMyImport"   // 自己选文件后更新 graphData
@export-request="openMyExport"`,
    bullets: [
      'node-info：native-drawer=false 时抛给页面；true 用组件内置详情卡片（可配 detail-fetcher 拉详情）。',
      'selection-change / node-reorder 用于持久化多选状态与列内排序。',
      '完整事件列表见「事件」页签。'
    ]
  },
  {
    title: '7. 实例方法（ref 调用）',
    table: {
      head: ['方法', '参数', '返回', '说明'],
      rows: [
        ['resetView()', '—', '—', '重置缩放 / 平移（回到适配全景或原始尺寸）'],
        ['clearSelection()', '—', '—', '清空聚焦 / 高亮（数据刷新前调用，避免悬空高亮）'],
        ['toggleColumn(ci)', 'ci: 列下标', '—', '切换某列显隐（同图例点击），触发 column-visibility'],
        ['setColumnVisible(ci, visible)', 'ci, Boolean', '—', '设置某列显隐'],
        ['getRuntimeConfig()', '—', '{ ctrl, settings, loading }', '导出当前运行期配置；重挂组件前保存，挂载时经 runtime-config 回传即可保留设置'],
        ['getHiddenCols()', '—', 'Number[]', '当前隐藏的列下标'],
        ['getColumnColors()', '—', 'String[]', '各列主题色（与列头 / 图例一致）'],
        ['openExport()', '—', '—', '打开内置导出弹窗（监听 export-request 时改为抛事件）'],
        ['closeExport()', '—', '—', '关闭导出弹窗'],
        ['showLoading(opts)', '{ title?, text?, percent?, phase? }', '—', '手动打开加载层；phase=data 按 0–40% 映射，absolute 按传入值'],
        ['setLoadingProgress(percent, text?)', 'Number, String', '—', '更新手动加载层的进度 / 文案'],
        ['hideLoading()', '—', '—', '收起手动加载层']
      ]
    },
    code: `this.$refs.graph.resetView();
this.$refs.graph.setColumnVisible(1, false);
const hidden = this.$refs.graph.getHiddenCols();`
  },
  {
    title: '8. 插槽',
    table: {
      head: ['插槽', '说明'],
      rows: [['topbar', '页面级顶部导航：放在组件根节点内，设置弹窗（z-index 更高）可覆盖它']]
    },
    code: `<radial-graph ...>
  <template #topbar>
    <header class="my-page-header">返回 / 标题 / 导出导入</header>
  </template>
</radial-graph>`
  },
  {
    title: '9. 动态更新与生命周期',
    bullets: [
      'graph-data 变化：组件内部重建引擎；需要保留当前缩放 / 平移时加 keep-view-on-data-change。',
      '运行参数：优先用设置弹窗；页面也可改 graphData 后重新挂载（换 key）来应用新的 ctrlOptions。',
      '注意：layoutMode 只在挂载时读取；切换固定高度 / 全量展开需让组件重新挂载。',
      '页面卸载前可调 clearSelection()，再销毁组件。'
    ],
    code: `// 替换数据（沿用当前视图）
this.graphData = await api.loadGraph();
// 组件上：:keep-view-on-data-change="true"`
  },
  {
    title: '10. 自定义详情 / 新增 / 导入 / 导出',
    bullets: [
      '详情：native-drawer=false 时监听 @node-info；若想用内置卡片，native-drawer=true 并传 detail-fetcher(type, id)。',
      '新增 / 编辑 / 删除：监听 @node-add / @node-edit / @node-delete，组件不弹业务表单。',
      '导入：监听 @import-request 后自行选文件；解析出 cols 后更新 graphData 即可。',
      '导出：监听 @export-request 打开自己的导出窗口；仍要用内置导出就调用 ref.openExport()。'
    ],
    code: `// 内置详情取数
:detail-fetcher="(type, id) => api.detail(type, id)"
// 自定义新增（页面自己的表单）
async submit() {
  await api.create(this.form);
  this.graphData = await api.loadGraph();
}`
  },
  {
    title: '11. 主题与配色',
    bullets: [
      '皮肤：node-skin / head-skin / core-skin / track-skin / train-skin / pill-skin（light | dark | glass）。',
      '异型节点：node-skin = ticket 票券 / stack 层叠 / tab 标签 / fold 折页 / organic 柔边 / train 列车（海报式排版 + 默认形状）。',
      '海报式字段：cardTag = 左上眉标，name = 标题，sub = 说明，meta = 按钮文案，footnote = 按钮下小字，item.skin.thumb = 右侧插画 URL。',
      '单节点覆盖：item.skin = 形状名（如 "fold"）或 { shape, bg, bgTop, bgBottom, title, sub, meta, border, radius, decor, poster, tagText, thumb }。',
      '调色板：palette（light / dark）；逐列颜色 column-colors；连线 wire-colors。',
      '皮肤与调色板都是 props，运行中变更会重绘。'
    ],
    code: `<radial-graph node-skin="ticket" head-skin="light" palette="light" />

// 同一列里混用形状 / 配色
graphData.cols[0].items.push({
  name: '切角卡片',
  skin: { shape: 'fold' }            // 也可写成 skin: 'fold'
})`
  },
  {
    title: '12. 大数据性能',
    bullets: [
      '10 万 / 100 万节点建议：nodeLodPx 保持默认 36（低倍率画简化色块，放大恢复）。',
      '固定高度只渲染可视窗口，适合直播大屏；全量展开适合关系梳理（可拖动画布查看全部）。',
      '压测页用 progressiveBuild 分帧构建 + 纹理 LRU；宿主页面避免把大数组放进 Vue 响应式 data（Vue2 尤其注意）。',
      '异形节点：与普通卡同一套优化（按需烘焙 + 共享纹理）；海报卡面积大，纹理改 1.5× 烘焙后长帧 p95 约 27ms，与 10 万普通节点同量级。演示入口 /#/skin-graph/fixed|list。'
    ]
  },
  {
    title: '13. 页头 / 页尾总览条',
    paras: [
      '页头 / 页尾是引擎画在画布内容里的圆角总览条（与列头同坐标，不是 DOM 浮层），数据通过两个 props 传入，显隐与位置走 ctrlOptions。'
    ],
    table: {
      head: ['入口', '传法', '说明'],
      rows: [
        ['page-header-items', 'Array，如 [{ label, value, unit, icon }]', '页头条目；也支持字符串（如 "学院 12"）；空数组 = 不渲染'],
        ['page-footer-items', 'Array，格式同页头', '页尾条目'],
        ['pageHeaderVisible / pageFooterVisible', 'ctrlOptions，默认 false', '显隐（设置弹窗也可切）'],
        ['pageBarVerticalMode', 'follow | edge', '跟随图谱内容 / 固定画布上下边缘'],
        ['pageBarWidthMode', 'full | cols | custom', '铺满 / 跟随可见列宽+列间距 / 自定义 px（pageBarWidth）'],
        ['pageBarAlign / pageBarOffset', 'left | center | right / px', '按列带左缘 / 中心 / 右缘对齐，偏移微调'],
        ['pageBarHeightMode / pageBarHeight', 'auto | custom / px', '条高'],
        ['pageHeaderOffset / pageFooterOffset', '逻辑 px，0–400', '页头下移 / 页尾上移（避让底部工具条等）']
      ]
    },
    code: `<template>
  <radial-graph
    :page-header-items="pageHeaderItems"
    :page-footer-items="pageFooterItems"
    :ctrl-options="{
      pageHeaderVisible: true,
      pageFooterVisible: true,
      pageBarVerticalMode: 'follow',
      pageBarWidthMode: 'cols'
    }"
  />
</template>

<script>
export default {
  data() {
    return {
      // 字符串写法
      pageHeaderItems: ['学院 12', '产业 6', '企业 24'],
      // 对象写法：icon + label + value + unit
      pageFooterItems: [
        { label: '结果', value: 8, unit: '个' },
        { icon: '◎', label: '资源', value: 12, unit: '个' }
      ]
    };
  }
};
<\/script>`,
    bullets: [
      '运行时直接改绑定数组即可，组件会同步给引擎重绘。',
      'cols 宽度模式下，条目数与可见列数一致时每条对齐对应列头中心；数量不同时在列带内均分。',
      '条带隐藏时零占位；显示后画布在对应一侧让出条高，列头 / 内容不会被挡住。',
      '页头 / 页尾也支持「跟随图谱」随缩放平移移动，或固定在画布边缘。'
    ]
  },
  {
    title: '14. 加载进度条（数据 + 渲染）',
    paras: [
      '组件内置加载层，同时覆盖「对接后端接口获取数据」与「渲染图谱」两段时间：数据阶段由宿主 loading / loadingProgress 驱动（0–40%），渲染阶段由引擎 onBuildProgress 自动接续（40–100%）。',
      '默认 loadingMode=auto：渐进式构建或节点总数达到 loadingThreshold（默认 3000）才显示，小图不闪；设置弹窗「加载」页签可切换 always / off、进度条 / 环形、阈值、最短展示时长与文案。',
      '宿主推荐时序：loading=true → 拉接口（可更新 loadingProgress）→ 数据到手后 graphData=...; loading=false → 组件接管渲染阶段，直到 graph-ready 后 loading-end。不要在数据到手后继续把 loading 保持为 true。',
      '也可以在任意时刻用 ref.showLoading() / setLoadingProgress() / hideLoading() 手动接管。'
    ],
    table: {
      head: ['入口', '用法', '说明'],
      rows: [
        ['loading', 'Boolean，null / true / false', 'null = 按 loadingMode 自动；true = 数据阶段；false = 挂载时强制关闭内置加载层并锁定设置「加载」页签'],
        ['loadingText / loadingTitle / loadingProgress', 'String / String / Number', '数据阶段文案、标题覆盖、进度（null = 不确定进度）'],
        ['loading-* 事件', '@loading-start / @loading-progress / @loading-end', '进度按整数百分比去重；loading-end 在完成态停留后触发'],
        ['ctrlOptions', 'loadingMode / loadingStyle / loadingThreshold / loadingMinMs / loadingTitle / loadingDataText / loadingRenderText / loadingDoneText', '设置弹窗「加载」页签与页面预设共用同一套键'],
        ['实例方法', 'showLoading / setLoadingProgress / hideLoading', '手动接管数据阶段（不依赖 props）']
      ]
    },
    code: `<radial-graph
  :graph-data="graphData"
  :loading="loading"
  :loading-text="loadingText"
  :loading-progress="loadingProgress"
  @loading-progress="onLoadingProgress"
  @graph-ready="onGraphReady"
/>

<script>
export default {
  data() {
    return { graphData: null, loading: true, loadingText: '正在请求图谱数据…', loadingProgress: 0 };
  },
  async created() {
    const data = await api.loadGraph((pct) => { this.loadingProgress = Math.min(40, pct * 0.4); });
    this.graphData = data;
    this.loading = false; // 渲染阶段由内置加载层自动接续
  }
};
<\/script>`
  },
  {
    title: '15. 注意事项',
    bullets: [
      '写操作入口由 edit-enabled 与登录态共同决定；游客只读时新增 / 编辑 / 删除 / 导入 / 导出入口隐藏。',
      '组件与页面靠 DOM id 协作（#board / #search / #btn* …），不要改这些 id。',
      '嵌入页面用 embedded；页面级大屏铺满视口时不要开。',
      '切换 layoutMode / 主题大改，建议用 v-if 或 :key 让组件重新挂载，确保引擎按新配置初始化。'
    ]
  }
];

function typeName(t) {
  if (Array.isArray(t)) return t.map(typeName).join(' | ');
  if (typeof t === 'function') return t.name || '—';
  return '—';
}

function formatDefault(v) {
  if (v === undefined) return '';
  if (typeof v === 'function') {
    try {
      const r = v();
      if (Array.isArray(r)) return '[]';
      if (r && typeof r === 'object') return '{}';
      return JSON.stringify(r);
    } catch (e) {
      return '函数';
    }
  }
  if (typeof v === 'string') return JSON.stringify(v);
  return String(v);
}

function groupOf(name) {
  if (/^loading/.test(name)) return '加载';
  if (/^export/.test(name) || name === 'showImport') return '导出 / 导入';
  if (/^showColumn/.test(name)) return '列头';
  if (/^(showNode|addAsk|nativeDrawer|detailFetcher)/.test(name)) return '节点';
  if (/^(showWire|wire)/.test(name)) return '连线';
  if (/^(enable|editEnabled|keepView|embedded|ctrlOptions)/.test(name)) return '交互 / 基础';
  if (/^(node|head|core|track|train|pill)Skin$|^palette$|Colors$/.test(name)) return '主题';
  if (/^page(Header|Footer)/.test(name)) return '页头 / 页尾';
  if (/^(showSearch|showFullscreen|showLegend|showBirdView|legendOpen|birdOpen|showZoomControl|showSettings|exportPos)/.test(name)) return '工具栏 / 面板';
  if (/^(graphData|coreTitle|coreType|coreDesc|coreLogo)/.test(name)) return '基础';
  return '其他';
}

const GROUP_ORDER = ['基础', '交互 / 基础', '工具栏 / 面板', '列头', '节点', '连线', '主题', '页头 / 页尾', '加载', '导出 / 导入', '其他'];

export default {
  name: 'ApiPanel',
  props: {
    visible: { type: Boolean, default: false }
  },
  data() {
    const opts = (RadialGraph && RadialGraph.props) || {};
    const rows = Object.keys(opts).map((name) => {
      const d = opts[name];
      let type = '—';
      let def = '';
      let required = false;
      if (Array.isArray(d) || typeof d === 'function') {
        type = typeName(d);
      } else if (d && typeof d === 'object') {
        type = typeName(d.type);
        required = !!d.required;
        if ('default' in d) def = formatDefault(d.default);
      }
      return { name, type, def, required, desc: DESC[name] || '' };
    });
    const groups = {};
    rows.forEach((r) => {
      const g = groupOf(r.name);
      (groups[g] = groups[g] || []).push(r);
    });
    // 展开成「分组标题行 + 参数行」的扁平表，模板只用一个 v-for（Vue2/3 都稳）
    const propRows = [];
    GROUP_ORDER.forEach((g) => {
      if (!groups[g] || !groups[g].length) return;
      propRows.push({ k: 'g-' + g, group: g });
      groups[g].forEach((r) => propRows.push({ k: r.name, ...r }));
    });
    if (!rows.length) propRows.push({ k: 'empty', group: '（未能读取到 props 定义）' });

    // 设置项：默认值读 DEFAULT_CTRL，说明读 CTRL_DESC，按 CTRL_GROUPS 分组扁平化
    const ctrlRows = [];
    const seen = new Set();
    CTRL_GROUPS.forEach(({ g, keys }) => {
      const list = keys.filter((k) => k in DEFAULT_CTRL);
      if (!list.length) return;
      ctrlRows.push({ k: 'cg-' + g, group: g });
      list.forEach((k) => {
        seen.add(k);
        ctrlRows.push({ k, name: k, def: formatDefault(DEFAULT_CTRL[k]), desc: CTRL_DESC[k] || '' });
      });
    });
    const rest = Object.keys(DEFAULT_CTRL).filter((k) => !seen.has(k));
    if (rest.length) {
      ctrlRows.push({ k: 'cg-rest', group: '其他' });
      rest.forEach((k) => ctrlRows.push({ k, name: k, def: formatDefault(DEFAULT_CTRL[k]), desc: CTRL_DESC[k] || '' }));
    }

    return {
      tab: 'features',
      propCount: rows.length,
      propRows,
      ctrlCount: Object.keys(DEFAULT_CTRL).length,
      ctrlRows,
      FEATURES,
      EVENT_ROWS,
      GUIDE_SECTIONS,
      EXPORT_FORMATS,
      EXPORT_MODES,
      EXPORT_PIPELINE,
      EXPORT_GENERIC,
      EXPORT_KINDS,
      EXPORT_MIGRATE,
      PERF_GENS,
      PERF_LAYERS,
      PERF_MIGRATE,
      PERF_SECTIONS,
      PERF_TOP,
      copied: false
    };
  },
  watch: {
    /* 切换页签 / 重新打开面板：内容区滚动条回到顶部，避免停在上一个页签的中段 */
    tab() {
      this.$nextTick(this.resetScroll);
    },
    visible(v) {
      if (v) this.$nextTick(this.resetScroll);
    }
  },
  mounted() {
    // 面板在 App 里只挂一个实例、常驻，不需要销毁时移除监听
    window.addEventListener('keydown', this.onKey);
  },
  methods: {
    resetScroll() {
      const b = this.$refs.body;
      if (b) b.scrollTop = 0;
    },
    close() {
      this.$emit('close');
    },
    /** 把全部说明导出为 Markdown（便于贴到团队文档） */
    buildMarkdown() {
      const out = ['# 图谱 API 速查', ''];
      out.push('## 功能', '');
      this.FEATURES.forEach((g) => {
        out.push(`### ${g.title}`);
        g.items.forEach((it) => out.push(`- ${it}`));
        out.push('');
      });
      out.push('## Props', '', '| 参数 | 类型 | 默认 | 说明 |', '| --- | --- | --- | --- |');
      this.propRows.filter((r) => !r.group).forEach((r) => {
        out.push(`| ${r.name} | ${r.type} | ${r.def} | ${r.desc} |`);
      });
      out.push('', '## 设置（ctrlOptions）', '', '| 设置项 | 默认 | 说明 |', '| --- | --- | --- |');
      this.ctrlRows.filter((r) => !r.group).forEach((r) => {
        out.push(`| ${r.name} | ${r.def} | ${r.desc} |`);
      });
      out.push('', '## 事件', '', '| 事件 | 触发 | 说明 |', '| --- | --- | --- |');
      this.EVENT_ROWS.forEach((e) => out.push(`| ${e.name} | ${e.when} | ${e.desc} |`));
      this.GUIDE_SECTIONS.forEach((s) => {
        out.push('', '## ' + s.title.replace(/^\d+\.\s*/, ''));
        (s.paras || []).forEach((p) => out.push(p));
        (s.bullets || []).forEach((b) => out.push('- ' + b));
        if (s.code) out.push('', '```', s.code, '```');
        if (s.table) {
          out.push('', '| ' + s.table.head.join(' | ') + ' |', '| ' + s.table.head.map(() => '---').join(' | ') + ' |');
          s.table.rows.forEach((r) => out.push('| ' + r.join(' | ') + ' |'));
        }
      });
      out.push('', '## 导出方案', '', '> 完整方案见仓库 docs/EXPORT.md', '', '### 通用导出架构（可迁移）', '', '| 步骤 | 做什么 |', '| --- | --- |');
      this.EXPORT_GENERIC.forEach((r) => out.push(`| ${r[0]} | ${r[1]} |`));
      out.push('', '### 格式分类与通用做法', '', '| 类别 | 常见格式 | 通用做法 |', '| --- | --- | --- |');
      this.EXPORT_KINDS.forEach((r) => out.push(`| ${r[0]} | ${r[1]} | ${r[2]} |`));
      out.push('', '### 迁移指引');
      this.EXPORT_MIGRATE.forEach((t) => out.push('- ' + t));
      out.push('', '### 支持格式（本图谱）', '', '| 格式 | 性质 | 说明 |', '| --- | --- | --- |');
      this.EXPORT_FORMATS.forEach((r) => out.push(`| ${r[0]} | ${r[1]} | ${r[2]} |`));
      out.push('', '### 导出方式', '', '| 方式 | 含义 | 取数口径 |', '| --- | --- | --- |');
      this.EXPORT_MODES.forEach((r) => out.push(`| ${r[0]} | ${r[1]} | ${r[2]} |`));
      out.push('', '### 实现管线');
      this.EXPORT_PIPELINE.forEach((t) => out.push('- ' + t));
      out.push('', '## 性能优化', '', '### 最终方案：八层模型', '', '> 完整参考手册见仓库 docs/PERFORMANCE.md', '', '| 层 | 要解决的问题 | 核心手段 |', '| --- | --- | --- |');
      this.PERF_LAYERS.forEach((r) => out.push(`| ${r[0]} | ${r[1]} | ${r[2]} |`));
      out.push('', '### 迁移 Checklist');
      this.PERF_MIGRATE.forEach((t, i) => out.push(`${i + 1}. ${t}`));
      out.push('', '### 迭代（4 代）', '', '| 代 | 主题 | 代表方案 | 涉及文件 |', '| --- | --- | --- | --- |');
      this.PERF_GENS.forEach((g) => out.push(`| ${g.v} | ${g.topic} | ${g.items} | ${g.files} |`));
      this.PERF_SECTIONS.forEach((s) => {
        out.push('', '### ' + s.title);
        s.items.forEach((it) => out.push('- ' + it));
      });
      out.push('', '### 最有效的方案');
      this.PERF_TOP.forEach((t, i) => out.push(`${i + 1}. ${t}`));
      return out.join('\n');
    },
    copyDoc() {
      const text = this.buildMarkdown();
      const done = () => {
        this.copied = true;
        clearTimeout(this._copyTimer);
        this._copyTimer = setTimeout(() => { this.copied = false; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => this.copyFallback(text, done));
      } else {
        this.copyFallback(text, done);
      }
    },
    copyFallback(text, done) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
    },
    onKey(e) {
      if (e.key === 'Escape' && this.visible) this.close();
    }
  }
};
</script>

<style scoped>
.api-mask {
  position: fixed;
  inset: 0;
  z-index: 5000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(18, 32, 56, 0.42);
  backdrop-filter: blur(3px);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  color: #1f2d3d;
}

.api-panel {
  display: flex;
  flex-direction: column;
  width: min(1080px, 94vw);
  height: min(84vh, 860px);
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 24px 70px rgba(20, 45, 90, 0.35);
  overflow: hidden;
}

.api-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px 14px;
  border-bottom: 1px solid #e8eef7;
}

.api-head h2 {
  margin: 0 0 6px;
  font-size: 20px;
  letter-spacing: 1px;
}

.api-head p {
  margin: 0;
  font-size: 12px;
  color: #6b7a90;
}

.api-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.api-copy {
  height: 30px;
  padding: 0 14px;
  border: 1px solid rgba(75, 129, 255, 0.3);
  border-radius: 8px;
  background: #f3f7ff;
  color: #2f6fe4;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.api-copy:hover {
  background: #e6efff;
}

.api-close {
  flex: none;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 50%;
  background: #eef3fb;
  color: #5a6a85;
  font-size: 13px;
  cursor: pointer;
}

.api-close:hover {
  background: #e2ebfa;
  color: #2f6fe4;
}

.api-tabs {
  display: flex;
  gap: 8px;
  padding: 12px 24px;
  border-bottom: 1px solid #eef2f8;
  background: #f8fbff;
}

.api-tabs button {
  padding: 7px 16px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: #4a5a72;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.api-tabs button b {
  margin-left: 4px;
  font-weight: 700;
  color: #8fa1bb;
}

.api-tabs button.on {
  background: linear-gradient(180deg, #7aa3ff, #3a6fe6);
  color: #fff;
  box-shadow: 0 6px 16px rgba(58, 111, 230, 0.26);
}

.api-tabs button.on b {
  color: rgba(255, 255, 255, 0.8);
}

.api-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  /* 顶部不留 padding：滚动时表头紧贴标签栏，行内容从它下面滚过（被表头挡住） */
  padding: 0 0 22px;
}

.api-table {
  width: 100%;
  border-collapse: separate; /* sticky 表头 + collapse 在 Chrome 下背景盖不住滚动行 */
  border-spacing: 0;
  font-size: 12.5px;
}

.api-table th {
  position: sticky;
  top: 0;
  z-index: 6;
  padding: 10px 14px;
  text-align: left;
  font-weight: 700;
  color: #4a5a72;
  background: #f2f7ff;
  border-bottom: 1px solid #dfe9f7;
  box-shadow: 0 2px 6px rgba(40, 80, 140, 0.06);
  white-space: nowrap;
}

.api-table th:first-child,
.api-table td:first-child {
  padding-left: 24px;
}

.api-table th:last-child,
.api-table td:last-child {
  padding-right: 24px;
}

.api-table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f0f4fa;
  vertical-align: top;
  line-height: 1.6;
}

.api-table tr:hover td {
  background: #fafcff;
}

.api-table .group-row td {
  padding: 14px 10px 6px;
  font-size: 12px;
  font-weight: 800;
  color: #2f6fe4;
  background: #fff;
  border-bottom: 1px dashed #dbe6f5;
}

.mono {
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 12px;
}

.muted {
  color: #7a8aa2;
}

.req {
  font-style: normal;
  color: #e15a66;
  margin-left: 2px;
}

.feat-groups {
  columns: 2 340px;
  column-gap: 26px;
  padding: 18px 24px 2px;
}

/* 用法 / 方法 */
.guide {
  padding: 16px 24px 4px;
}

.guide-sec {
  margin-bottom: 18px;
}

.guide-sec h3 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #2f6fe4;
}

.guide-p {
  margin: 0 0 8px;
  font-size: 12.5px;
  line-height: 1.75;
  color: #40506a;
}

.guide-code {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: #0f1b2e;
  color: #d7e3f7;
  font-family: 'JetBrains Mono', Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
  overflow-x: auto;
}

.guide-list {
  margin: 0;
  padding-left: 18px;
}

.guide-list li {
  margin: 4px 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: #40506a;
}

.feat-group {
  break-inside: avoid;
  margin-bottom: 18px;
  padding: 14px 16px;
  border: 1px solid #e8eef7;
  border-radius: 12px;
  background: linear-gradient(180deg, #fbfdff, #f6faff);
}

.feat-group h3 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #2f6fe4;
}

.feat-group ul {
  margin: 0;
  padding-left: 18px;
}

.feat-group li {
  margin: 3px 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: #40506a;
}
</style>
