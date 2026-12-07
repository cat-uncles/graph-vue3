/**
 * 运行控制默认值（框架无关，唯一维护点）。
 *
 * 改动这里会同时影响：
 *   1) Vue 设置弹窗的初始值 / 按钮高亮（@graph/radial-vue2|radial-vue3 的 ControlModal）；
 *   2) 引擎 state.js 的 S.CTRL 初始值（每次 startEngine 重置时也用这份配置）。
 *
 * 从原 components/ControlModal.vue 抽出，使 core 不再 import .vue（可被两个 Vue 封装共用）。
 */
export const DEFAULT_CTRL = {
  /* 节点悬停操作栏位置：top 节点上（默认）| bottom 节点下 */
  nodeActionPos: 'top',
  /* 图谱模式：fixed 固定高度（列内排布，放不下时列内滚动/循环）| list 全量展开（全部罗列、不滚动，拖动画布查看） */
  layoutMode: 'fixed',
  /* 固定高度模式的列内容高度：auto 撑满图谱容器可视高度（默认）| custom 取 colHeight（屏幕 px） */
  colHeightMode: 'auto',
  colHeight: 480,
  /* 全量展开在列头上方额外加的顶部留白（占视口高百分比；0 = 列头紧贴页头总览条下方，默认） */
  listTopPadPct: 0,
  /* 视图方式：fit 适配居中（多列自动缩放，整块水平/垂直居中）| actual 原始尺寸（100%，超出拖动画布） */
  viewMode: 'fit',
  focusMode: 'search', // 聚焦模式：search 全量展开下点击节点平滑居中（默认）| none 关闭
  /* 进入专注（高亮）时是否先把视图重置为「适配全景 + 回到列头」：默认 true（大屏口径）；
     页面传 false 则保留当前缩放 / 平移，只做平滑居中，避免整图突然跳一下 */
  focusRefit: true,
  /* 列头与列组（节点列）之间的垂直间距（逻辑 px）：默认 8，对应原有的 42K 内容顶边（34K 列头 + 8K） */
  headGap: 8,
  /* 内容交互 */
  contentMode: 'bounce',
  contentSpeed: 1,
  /* 动车运行 */
  trainMode: 'bounce',
  trainSpeed: 0.3,
  /* 圆心动车 */
  coreMode: 'down',
  coreSpeed: 1,
  /* 动车显隐：默认隐藏（默认没有动车） */
  colTrainsVisible: false,
  coreTrainVisible: false,
  /* 三列动车隐藏时的停放位置：none 不显示（默认） | top 上端 | mid 中段 | bottom 下端（静止不开） */
  trainPark: 'none',
  /* 圆心动车隐藏时的停放方向：none 不显示（默认） | top 上 | bottom 下 | left 左 | right 右（静止不开） */
  coreTrainPark: 'none',
  /* 动车大小（默认 1.2x：放大一档，仍与轨道 / 节点留出安全间距） */
  colTrainScale: 1.2,
  coreTrainScale: 1.2,
  /* 大小同步 */
  syncSize: true,
  /* 三列轨道：默认双轨、宽度 2.0x */
  colTrackMode: 'double',
  colTrackWidth: 2,
  colTrackScale: 1,
  colArcBend: 1,
  /* 无轨道时节点相对列头的对齐：left 左 | center 居中（默认） | right 右 */
  nodeAlign: 'center',
  /* 圆心轨道：默认双轨、宽度 2.0x；校徽大小 1x（设置里可调） */
  coreTrackMode: 'double',
  coreTrackWidth: 2,
  coreTrackScale: 1,
  coreEmblemScale: 1,
  /* 节点 */
  nodeGap: 15,
  /* 节点卡片之间的纵向间距（逻辑 px；默认 40，可在设置里改） */
  nodeVGap: 40,
  /* 卡片渲染阈值（屏幕 px）：卡片屏幕宽度低于该值时改画简化色块，避免多列时逐帧烘焙；
     0 = 关闭 LOD，始终画完整卡片 */
  nodeLodPx: 36,
  /* 列头位置：left / center（默认） / right 对齐卡带，再叠加 colHeadOffset（逻辑 px） */
  colHeadAlign: 'center',
  colHeadOffset: 0,
  colSpacing: 1, // 左右间距：圆心↔首列、列与列的横向间距倍率（1=基准，0.5=缩小一半）
  /* 每列「上滑/下滑」按钮：显示开关、对齐方式 left|center|right|custom、自定义偏移（屏幕 px）、是否显示列名 */
  scrollBtnVisible: true,
  scrollBtnShowStatic: false,
  scrollBtnAlign: 'center',
  scrollBtnOffset: 0,
  scrollBtnShowName: false,
  /* 滚轮缩放：false = 仅 Ctrl/Cmd+滚轮缩放（默认）；true = 直接滚轮就缩放（嵌入详情页时用） */
  wheelZoom: false,
  /* 圆心间距：滑条 0.5 = 基准 1×（有效倍率 = coreGap / 0.5，范围 1×–2.2×） */
  coreGap: 0.5,
  colHeadsVisible: true,
  /* 列头宽度模式：auto 内容撑开（默认）| node 与列节点卡片同宽（内容水平居中；
     与「节点宽度 = 列头同宽」互斥——那种模式下列头宽度会被节点反过来引用，拉伸会造成循环）
     | custom 固定宽度（取 colHeadWidth，内容更宽时仍以内容为准） */
  colHeadWidthMode: 'auto',
  /* 列头高度模式：auto 跟随皮肤默认 capH（默认）| custom 固定高度（取 colHeadHeight） */
  colHeadHeightMode: 'auto',
  /* 列头尺寸（逻辑 px）：colHeadWidth 仅在宽度模式 = custom 时生效（默认 250）；
     colHeadHeight 仅在高度模式 = custom 时生效（默认 40）；节点内容起点按实际高度自动下移 */
  colHeadWidth: 250,
  colHeadHeight: 40,
  highlightMode: 'lineage', // 高亮模式：adjacent 仅直接相邻 | lineage 全关联（直系祖先 + 后代）
  highlightFocus: true, // 高亮节点：true 专注（不关联节点隐藏） | false 不专注（只降透明度）
  searchHighlight: 'keep', // 搜索高亮：focus 只亮匹配（线全淡） | keep 不淡化（默认）
  searchMatch: 'all', // 搜索匹配：name 只匹配名称（默认精确） | all 全字段匹配
  /* 连线 */
  wireVisible: true,
  /* 允许的连线方向：
     ltr  = 仅左→右（默认，只用 relNext）
     both = 同时允许左→右（relNext）+ 右→左（relPrev）
     圆心→首列连线永远是左→右，不受此配置影响 */
  wireDirection: 'ltr',
  wireColor: 'dynamic',
  /* 节点拉线（端口拖拽建连的预览线）配色：static 深蓝（默认） | dynamic 跟随源节点列主题色 */
  wireDragColor: 'static',
  wireFlow: true,
  /* 连线末端实心箭头：表达方向（指向目标节点） */
  wireArrow: true,
  /* 端口显示：hover = 悬停节点才显示（默认） | always = 所有节点始终显示（有无连线都显示） */
  portDisplay: 'hover',
  /* 连线曲线：三次贝塞尔两个控制点的水平拉距倍率（1x = 原有 S 形，0 = 拉直） */
  wireCurveX1: 1,
  wireCurveX2: 1,
  /* 连线曲线：控制点纵向偏移倍率（× 该控制点拉距；±1 ≈ 45°，0 = 水平出/进线） */
  wireCurveY1: 0,
  wireCurveY2: 0,
  /* 圆心区域 / 背景 */
  /* 圆心区域：both 圆+校名文案（默认） | circle 仅圆 | title 仅校名文案 | none 隐藏（不占位） */
  coreDisplay: 'both',
  /* 圆心文案框（校名胶囊）：宽度模式 / 宽度下限 / 高度 / 字号 / 左右内边距（逻辑 px；0 或 -1 = 自适应） */
  coreTitleWidthMode: 'auto',
  coreTitleWidth: 220,
  coreTitleHeight: 0,
  coreTitleFontSize: 0,
  coreTitlePadX: -1,
  bgMode: 'rings',
  /* 页头 / 页尾横向圆角总览条：默认隐藏；内容由页面通过 pageHeaderItems / pageFooterItems 传入，
     打开后悬浮在画布上 / 下边缘（不额外占布局空间），画布在对应一侧让出条高 */
  pageHeaderVisible: false,
  pageFooterVisible: false,
  /* 控件位置：tl/tc/tr/bl/bc/br 六方位 + custom（用 *PosX / *PosY，屏幕 px，相对画布左上） */
  searchPos: 'bc',
  searchPosX: 0,
  searchPosY: 0,
  zoomPos: 'bl',
  zoomPosX: 0,
  zoomPosY: 0,
  toolsPos: 'br',
  toolsPosX: 0,
  toolsPosY: 0,
  /* 按钮级显隐（设置面板单独控制；对应页面 props 为 false 时仍然隐藏） */
  showBtnLegend: true,
  showBtnBird: true,
  showBtnExport: true,
  showBtnImport: true,
  showBtnSettings: true,
  showBtnFull: true,
  showZoomIn: true,
  showZoomOut: true,
  showZoomReset: true,
  showZoomSlider: true,
  /* 条带尺寸：宽度 cols 跟随可见列宽+列间距（默认）/ custom 固定 px；
     高度 auto 跟随默认 / custom 固定 px */
  pageBarWidthMode: 'cols',
  pageBarWidth: 1200,
  pageBarHeightMode: 'auto',
  pageBarHeight: 40,
  /* 位置（宽度不是 full 时生效）：按「列带」左缘 / 中心 / 右缘对齐，偏移 px 再微调 */
  pageBarAlign: 'center',
  pageBarOffset: 0,
  /* 纵向位置：follow 跟随图谱内容（默认：贴列头上方 / 内容下沿，随平移 / 缩放上下移动）；
     edge 固定在画布上 / 下边缘（不随图谱移动） */
  pageBarVerticalMode: 'follow',
  /* 页头 / 页尾纵向偏移（逻辑 px，K 缩放，0–400）：
     页头整体下移（列头 / 内容区同步让位）；固定高度下页尾整体上移
     （离可视底边的距离增大，用于避开底部工具条等浮层） */
  pageHeaderOffset: 0,
  pageFooterOffset: 0,
  /* 加载进度条（图谱加载层）：
     auto = 渐进式构建或节点数达到 loadingThreshold 才显示；always = 总是；off = 关闭自动显示。
     宿主 loading=true / showLoading() 不受 off 影响；loading=false 才是硬关闭。 */
  loadingMode: 'auto',
  /* 加载层样式：bar 进度条（默认）| ring 环形 */
  loadingStyle: 'bar',
  /* auto 模式下节点总数达到该值才显示（默认 3000） */
  loadingThreshold: 3000,
  /* 加载层最短展示时长（ms），避免小图一闪而过 */
  loadingMinMs: 400,
  /* 文案覆盖：空 = 用 DISPLAY_TEXTS.loading 的对应文案 */
  loadingTitle: '',
  loadingDataText: '',
  loadingRenderText: '',
  loadingDoneText: ''
};
