/**
 * 引擎共享状态。
 *
 * 原页面用三个 <script> 共享全局变量；模块化后收敛到单例 S，
 * 绘制 / 交互 / 控制各模块 import 同一份引用，读写语义与原来完全一致。
 * 常量单独导出，不放进 S，避免被误改。
 */
import { DEFAULT_CTRL } from '../ctrl';
import { resolveTheme } from '../theme';

/**
 * 运行控制默认值：唯一维护点在 ctrl.js（框架无关），
 * 引擎启动 / 重置与 Vue 设置面板共用同一份配置。
 */
export { DEFAULT_CTRL };

/**
 * 运行时列数据（由页面通过 startEngine({ cols }) 注入）。
 * 保持数组引用不变、原地 push，供其它模块直接 import COLS 使用。
 */
export const COLS = [];

/* ---------- 不随运行变化的常量 ---------- */

/* 圆心（校徽锚点）在画板中的比例坐标 */
export const HUB = { x: 0.122, y: 0.546 };
/* 三列圆弧：统一椭圆参数 */
export const ARC = { rx: 0.045, ry: 0.45, a0: -1.38, a1: 1.38 };
/* 节点卡片左缘相对轨道中线的外移量（K 倍数） */
export const NODE_GAP = 15;
/* 全景缩放上下限（下限放到 0.02：列很多时适配不裁列；15 列约 0.225，60 列约 0.06） */
export const ZMIN = 0.02;
export const ZMAX = 3.0;
/* 节点卡片纹理逻辑宽度（所有列统一默认 250；「节点宽度」设置里可逐列覆盖） */
export const NW = 250;

/** 各卡片类型的默认逻辑宽度（未设置「节点宽度」时使用）：先统一按 250。 */
export function baseCardWidth() {
  return NW;
}

/**
 * 连线「取消」按列排除（S.OPTIONS.wireDeleteExclude = 列 id 数组）：
 * 两端任一端落在这些列里的连线，不显示红 ✕、也不参与连线命中。
 */
export function isWireDeleteExcluded(aKey, bKey) {
  const ids = S.OPTIONS.wireDeleteExclude;
  if (!ids || !ids.length) return false;
  const set = new Set(ids.map(String));
  const blocked = (key) => {
    const m = /^c(\d+)i/.exec(key || '');
    const col = m ? COLS[+m[1]] : null;
    return !!(col && set.has(String(col.id)));
  };
  return blocked(aKey) || blocked(bKey);
}

/* 各卡片类型的默认逻辑高度与上下内边距（内容块 + 上下内边距 = 默认高度）；比早期各加 4–6px 留白 */
/* 默认高度三列统一 70（内容装不下时会继续撑开，见 nodeCardHeight） */
export const CARD_BASE_H = { point: 70, task: 70, path: 70 };
export const CARD_PAD_Y = { point: [3, 3], task: [4, 4], path: [2, 2] };

/** 各卡片类型的默认逻辑高度（「节点高度」请自适应的默认最小高度也用它）。 */
export function baseCardHeight(type) {
  return CARD_BASE_H[type] || 32;
}
/* 动车：每列 6 节，每节 34px（逻辑坐标），整列纹理按 6 段预烘焙 */
export const CAR_N = 6;
export const CAR_SPAN = 34;
export const CAR_LEN = CAR_N * CAR_SPAN;
/* 纹理显示比例（原 K/2=0.5K → 放大 1.56 倍） */
export const CAR_TEX_SCALE = 0.78;
/* 三列动车专属缩放：动车尺寸/弧长 + 轨道横截面同步等比（圆心动车不受影响） */
export const TRAIN_S = 0.8;
/* 每列动车纹理切片数 */
export const TRAIN_SEG = 128;
/* 圆心整体放大系数 */
export const CORE_SCALE = 0.92;

/* 三列动车的初始位置/方向/速度/配色 */
export const TRAIN_TPL = [
  { t: -0.55, dir: 1, v: 0.32, color: 0xef4550 },
  { t: 0.6, dir: -1, v: 0.24, color: 0x2f9df0 },
  { t: -0.42, dir: 1, v: 0.19, color: 0xf7b733 }
];

/* 三套列车配色循环复用：银红 / 白金黑 / 海空蓝黄 */
export const TRAIN_TEX_BY_COL = ['trainFull', 'trainGold', 'trainBlue'];

/* 三列主题色统一从 theme/ 读取（columnAt(S.THEME, ci)），不再在此导出常量 */

/* ---------- 运行期可变状态 ---------- */

export const S = {
  /* 生命周期 */
  alive: false,
  rafId: 0,
  listeners: [],
  timers: [],

  /* DOM / 画布 */
  boardEl: null,
  canvas: null,
  ctx: null,
  DPR: 1,

  /* 几何：K=画板宽/1400 的响应式比例；BR=画板尺寸缓存；ARC_CX=各列弧心 x 比例 */
  K: 1,
  BR: { left: 0, top: 0, width: 1, height: 1, bottom: 1 },
  R_FRAC: [],
  ARC_CX: [],
  ARC_CX_TO: [],
  layoutAnim: null,
  /* 缩放缓动：圆心显隐等「整块占位」变化时随列位置一起过渡（{from,to,start,dur}） */
  zoomAnim: null,

  /* 全景缩放：Z=倍率，pan=平移；pv*=面板开合联动的缓动值 */
  Z: 1,
  panX: 0,
  panY: 0,
  pv: { s: 1, x: 0, y: 0 },
  pvTarget: { s: 1, x: 0, y: 0 },
  panAnim: null,
  viewTouched: false, // 用户手动平移/缩放后为 true；resize 重算时不再自动回中
  fitCentering: false, // fitColsZoom 后每帧绘制前按真实布局校正 panX，稳定后自动关闭
  centerPendingKey: '', // 聚焦模式：待居中的节点 key（下一帧按最终布局位置执行）

  /* 纹理 / 节点 / 动车 */
  TEX: {},
  nodeSprites: [],
  /* 每列精灵（按 baseY 升序）：frameNodes 二分定位可视带，避免 10 万 / 100 万节点每帧扫全表 */
  colSprites: [],
  /* 本帧真正可见的精灵（drawNodes / 命中检测只遍历它） */
  visibleSprites: [],
  /* 整图 SVG 导出需要全部节点坐标进 posMap；导出期间置 true 走全量遍历 */
  forceAllSprites: false,
  TRAIN_CFG: [],
  TRAINS: [],
  railGeom: [],
  railLabels: [],
  colHeads: [],
  headRects: [], // 列头胶囊的实际位置/宽度（每帧由 drawLabels 写入，供「无轨道」节点对齐）
  /* 页头 / 页尾总览条条目（画在画布内容里，由 Vue 经 setPageBarItems 传入） */
  PAGEBARS: { header: [], footer: [] },
  colHeadButtons: [], // 列头右侧「新增 / 导入 / 导出」按钮的命中区（世界坐标，每帧重建）
  hoverColBtn: '', // 当前悬停的列头按钮：'ci:add' / 'ci:import' / 'ci:export'
  colEmptyAddRects: [], // 空列占位「新增」按钮命中区（世界坐标，每帧重建）
  hoverColEmpty: -1, // 当前悬停的空列「新增」按钮列下标
  coreTrainAng: 0,
  headShift: 0, // 列头显隐过渡的纵向位移（缓动当前值，目标值见 geometry.headOffsetTarget）
  searchFit: 1, // 底部搜索条占位后的等比缩放（1=不缩放；顶部锚定，避免列头被裁）
  bottomBarH: 0, // 底部搜索条高度（startEngine / recalc 时从 DOM 读取）
  searchAtTop: false, // 搜索条是否在画布上半部（此时改用顶部让位，不再按底部留白缩放）
  recalcFn: null, // engine 启动后回填，供设置面板改控件位置后立即重算
  barTopCss: null, // 搜索条上沿相对画板的 CSS y（recalc 时缓存；悬停操作栏边界按当前变换换算到世界坐标）
  usableBottomY: null, // 可用区下沿（世界坐标，= 搜索条上沿再留 12px；recalc 时按实际 rect 换算）
  /* 「全量展开」布局：内容总高与世界坐标起点（由 nodes.measureListContent 计算，geometry 读） */
  CONTENT_Y0: 0,
  CONTENT_H: 0,
  /* 鸟瞰图：open 面板显隐，drag 是否正在小地图上拖动视口 */
  BIRD: { open: false, drag: false, rect: null },

  /* 关系图与命中索引 */
  links: [], // 全局 id 边表（事实来源）：[{ id, from, to, dir, kind }]，由页面 graphData.links 注入
  nodeIndex: new Map(), // node.id → { ci, ii }（圆心 'core:0' 单独标记）；由 buildRelations 维护
  keyId: new Map(), // position key（c<ci>i<ii>）→ node.id，供交互写 extraRels / 导出回映射
  relations: [],
  adjacency: new Map(),
  posMap: new Map(),
  hiddenCols: new Set(), // 图例里手动隐藏的列下标（隐藏后关系跨列重连）
  /* 节点选择（卡内多选框 / 单选框）：选中节点的 key 集合 */
  nodeSel: new Set(),
  /* 卡内拖动换序：{ ci, ii, key, grabDy, pointerY, from, over, reflow? } */
  dragNode: null,
  /* 列头「全选框」命中区（世界坐标，每帧重建） */
  colSelRects: [],
  /* 列筛选（列头数量胶囊右侧的漏斗）：{ [ci]: Set<itemIndex> }；没条目 = 全部 */
  colFilter: {},
  colFilterRects: [], // 每帧重建：漏斗图标的命中区（世界坐标）
  hoverColFilter: -1, // 当前悬停的漏斗图标列下标
  colFilterCi: -1, // 当前打开筛选面板的列；-1 = 关闭
  removedRels: new Set(), // 手动取消的关联（按 node.id 对 'from>to'），buildRelations 时跳过，跨图例/重排保留
  extraRels: [], // 手动拖拽新增的关联 [{ from, to, dir, kind }]（按 node.id），buildRelations 时追加
  wireDrag: null, // 端口拖拽建连中的状态：{ fromKey, fromId, sx, sy, cx, cy, overKey, overToId }
  wireDeleteRects: [], // 连线中间的取消按钮命中区（世界坐标，每帧重建）
  hoverWire: '', // 当前悬停的连线 key（'a>b'）

  /* 换肤 / 主题（theme/ 目录）：引擎启动 / setTheme 时由 resolveTheme(props) 写入 */
  THEME: resolveTheme(),

  /* 圆心文案 / 徽标：嵌入页面可通过 coreTitle/coreLogo 覆盖默认校名 */
  CORE: { title: '', type: '', desc: '', logoSrc: null },

  /* 运行开关 */
  globalPause: false,
  globalSearchPause: false,
  /* 交互控制：全部取 ControlModal.vue 的 DEFAULT_CTRL（初始化时浅拷贝，运行期可改） */
  CTRL: { ...DEFAULT_CTRL, nodeWidths: {}, nodeHeights: {}},

  /* 页面回调：节点被点击时通知 Vue 层（导航 / 企业抽屉） */
  ACTIONS: {
    onNodeActivate: null,
    onNodeAction: null,
    onColumnAction: null, // 列头「新增 / 导入 / 导出」回调：({ action, ci, column })
    onGraphImport: null, // 右下角「导入」解析出的列数据回调：({ cols })
    onWireCreate: null, // 端口拖拽新建关联回调：({ fromKey, toKey, fromCi, toCi })
    onWireDelete: null, // 连线中点「取消关联」确认回调：({ aKey, bKey, fromCi, toCi, kind })
    onViewChange: null, // 用户平移/缩放结束回调（防抖）：({ z, x, y })
    onNodeReorder: null, // 卡内拖动换序回调：({ ci, from, to, key, column })
    onNodeSelection: null, // 卡内多选 / 单选变化回调：({ ci, keys })
    onNodeClick: null, // 点击节点主体（仅聚焦）后回调：({ key, ci, ii, item, column })
    onNodeClear: null, // 点击空白 / 清空聚焦后回调
    onNodeInfo: null // 节点「详情」段回调；设置后不再打开组件内置信息卡片
  },

  /* 交互开关：由页面 props 注入，默认全部关闭（纯展示） */
  OPTIONS: {
    dragEnabled: false, // 鼠标拖动图谱（空白处平移 / 列内拖动）
    wheelEnabled: false, // 仅鼠标滚轮滚动列（不启用平移 / 列拖动）
    zoomEnabled: false, // 鼠标缩放（Ctrl/Cmd+滚轮、缩放控件）
    searchVisible: false, // 底部搜索条是否显示（显示时内容整体上移让出空间）
    columnAddPred: null, // 每列「新增」显隐谓词 (column, index) => true|false|undefined（undefined 沿用列数据）
    /* 按钮级显隐（默认全开；分段按钮内所有段都关闭时整组不渲染） */
    showColumnCount: true, // 列头「数量胶囊」（列名后的 N 个）
    showColumnAdd: true, // 列头「新增」
    showColumnImport: true, // 列头「导入」
    showColumnExport: true, // 列头「导出」
    showColumnFilter: false, // 列头「筛选」（数量胶囊右侧的漏斗 + 节点多选筛选；默认关）
    showNodeDrag: false, // 节点卡内「拖动」手柄（⠿，换序；默认关）
    showNodeCheckbox: false, // 节点卡内「多选框」+ 列头全选框（默认关）
    showNodeRadio: false, // 节点卡内「单选框」（列头无对应控件；默认关）
    showNodeAdd: true, // 节点「新增」（同级上/下、下一级右；末级不提供下级）
    showNodeInfo: true, // 节点「详情」
    showNodeEdit: true, // 节点「编辑」
    showNodeDelete: true, // 节点「删除」
    showNodeJump: true, // 节点「查看总览」（企业列本身没有该段）
    showWires: true, // 节点连线（连线 / 端口整体显隐；false 时优先于设置里的开关）
    showWireDelete: true, // 连线中点的「取消关联」红 ✕
    wireDeleteExclude: [], // 连线「取消」按列排除：列 id 数组，这些列相关的连线不显示红 ✕
    showWireCreate: true, // 端口拖拽新建关联（源端口 / 拖拽预览）
    // 页头 / 页尾总览条显隐 / 尺寸 / 纵向位置变化回调（Vue 用它重新渲染 PageBar；HTML 侧自己切 display）
    onPageBarsChange: null,
    // 实时列带回调（{ left, width, centers, top, bottom }，CSS px；横向跟随 + 纵向跟随都用）
    onPageBarsLayout: null
    // 右下角「导出 / 导入 / 全屏」由 GraphStage.vue 的 props 直接控制，不进引擎
  },

  /* 专注高亮：只含关联节点的可滚动列表（间距与普通列一致，超出用蒙版隐藏） */
  focusLayout: new Map(), // key -> { y }（未加滚动 offset 的基准 y）
  focusSig: '', // 布局签名：选中/关联集合/画板尺寸变化时重建
  focusRev: 0, // 高亮集合版本号（applyHighlight 时递增；专注布局签名用它代替集合排序）
  focusWasActive: false,

  /* 选中 / 搜索 */
  hasSelection: false,
  hoveredKey: '',
  hoverPortKey: '', // 鼠标正压在其端口上的节点 key（端口放大 + 脉冲光圈）
  hoverPortSide: '', // 命中的端口侧：'s' 源端（可拖出连线）| 't' 被连接的目标端
  hoverIconRects: [],
  hoverIcon: '', // 当前悬停的快捷操作段：'info' | 'edit' | 'delete' | 'jump'
  activeKeys: new Set(),
  activeRels: new Set(), // 当前高亮的连线 key（'a>b'）：相邻 / 全关联模式由 interaction 计算
  hitKeys: new Set(),
  weakOnly: false,
  selectedKey: null,

  /* 指针拖拽 */
  dragCi: -1,
  panDrag: false,
  blankPress: null, // 空白处按下（{x,y,moved}）：没拖动就松手 = 点击空白 → 取消高亮
  panSX: 0,
  panSY: 0,
  panPX: 0,
  panPY: 0,
  spaceDown: false,

  /* 帧率统计 */
  frames: 0,
  fpsT: 0,
  last: 0,
  /* 脏渲染：场景静止时不再逐帧重绘，200ms 兜底刷新一次；有交互 / 动画时照常 60fps */
  needFrame: true,
  lastDraw: 0,
  inputFrame: false, // 本帧是否由指针移动触发（悬停签名没变时可跳过重绘）
  lastInputSig: '',
  progressiveBuildRunning: false // 渐进式构建进行中：暂停 recalc / 绘制循环
};
