/**
 * 交互：平移 / 缩放 / 拖拽列 / 选中节点 / 搜索 / 工具栏与设置弹窗。
 *
 * 手势约定（与原页面一致）：
 *   - 空白处拖拽、中键、右键、空格+拖拽 = 平移整图
 *   - 列区域拖拽 / 滚轮 = 上下滚动该列
 *   - 点击节点 = 选中并高亮关联；再次点击取消（打开详情由「详情」段触发，且不改变高亮）
 *   - Ctrl/Cmd + 滚轮 = 以光标为锚点缩放
 */
import { S, COLS, NW, baseCardWidth, baseCardHeight, isWireDeleteExcluded } from './state';
import { columnAt } from '../theme';
import { buildRelations, forEachVisibleRelation, nodeIdOfKey } from './relations';
import { DISPLAY_TEXTS } from '../config/displayTexts';
import { $, on } from './dom';
import {
  applyZoom, resetZoom, fitColsZoom, panelViewForOpen, toWorldX, toWorldY,
  centerViewAtWorld, easePanToWorld, coreTitleBox, coreTrackRadius, viewS, viewX, viewY, contentOffsetY, contentTopY, layerGeom,
  pageBarHeightK, colGapPxOf, colSpacingForGapPx, columnBandBottom
} from './geometry';
import { applyLegendLayout, applyCoreLayout, easeZoomToCurrent } from './layout';
import { buildLabels } from './rails';
import { nodeCardWidth, nodeCardHeight, rebuildColumnTextures, NODE_W_MIN, NODE_W_MAX, NODE_H_MIN, NODE_H_MAX } from './textures';
import {
  pickNode, colAt, normalizeOffset, clampColumnOff, bounceMaxOff, visiblePos, portPoint, portPosOf,
  keysOfCol, nextVisibleColOf, rebuildColumnNodes, buildNodes, measureListContent, applyColumnFilter, nodeWorldPos, wirePointAt,
  wireEnds, wireCanStartEdge, wireCanTargetEdge, prevVisibleColOf,
  startNodeDrag, updateNodeDrag, endNodeDrag, nodeControlAt, toggleNodeSelection, toggleColumnSelection
} from './nodes';

/* ---------- 选中 / 搜索 / 抽屉 ---------- */

/**
 * 某节点的直接父 / 子：从邻接表 + relMap 的边方向按需推导。
 * 不在 buildRelations 里为每条关系维护全局 children/parents（10 万 / 100 万节点时
 * 那会多出上百万次 Map/数组操作，构建明显变慢）。只有选中节点时才走这里。
 */
function parentsOf(key) {
  const out = [];
  const seen = new Set();
  const nbrs = S.adjacency && S.adjacency.get(key);
  if (!nbrs) return out;
  nbrs.forEach((n) => {
    if (seen.has(n)) return;
    // 按边方向判定：n→key 为父；无向边（both）两个方向都认
    const fwd = S.relMap && S.relMap.get(key + '>' + n); // key→n
    const bwd = S.relMap && S.relMap.get(n + '>' + key); // n→key
    // 父：存在 n→key；或 key→n 是无向边
    if (bwd || (fwd && fwd.both)) {
      seen.add(n);
      out.push(n);
    }
  });
  return out;
}

function childrenOf(key) {
  const out = [];
  const seen = new Set();
  const nbrs = S.adjacency && S.adjacency.get(key);
  if (!nbrs) return out;
  nbrs.forEach((n) => {
    if (seen.has(n)) return;
    const fwd = S.relMap && S.relMap.get(key + '>' + n); // key→n
    const bwd = S.relMap && S.relMap.get(n + '>' + key); // n→key
    // 子：存在 key→n；或 n→key 是无向边
    if (fwd || (bwd && bwd.both)) {
      seen.add(n);
      out.push(n);
    }
  });
  return out;
}

/** 相邻模式：选中节点 + 直接父/子节点；只高亮与其直接相连的边。 */
function adjacentHighlight(k) {
  const nodes = new Set([k]);
  const rels = new Set();
  const nbrs = S.adjacency.get(k);
  if (nbrs) {
    nbrs.forEach((nb) => {
      nodes.add(nb);
      const fk = k + '>' + nb;
      const rk = nb + '>' + k;
      if (S.relMap && S.relMap.has(fk)) rels.add(fk);
      if (S.relMap && S.relMap.has(rk)) rels.add(rk);
    });
  }
  return { nodes, rels };
}

/**
 * 全关联模式：沿直系血缘链向上追溯到根、向下延伸到叶。
 * 只沿父子链路递归，不横向扩散到同级旁支（兄弟节点及其分支）。
 */
function lineageHighlight(k) {
  const nodes = new Set([k]);
  const rels = new Set();
  // 向上：选中节点的全部祖先
  const up = [k];
  while (up.length) {
    const cur = up.pop();
    parentsOf(cur).forEach(p => {
      rels.add(p + '>' + cur);
      if (!nodes.has(p)) {
        nodes.add(p);
        up.push(p);
      }
    });
  }
  // 向下：选中节点的全部后代
  const down = [k];
  while (down.length) {
    const cur = down.pop();
    childrenOf(cur).forEach(c => {
      rels.add(cur + '>' + c);
      if (!nodes.has(c)) {
        nodes.add(c);
        down.push(c);
      }
    });
  }
  return { nodes, rels };
}

/** 按当前高亮模式（相邻 / 全关联）计算高亮节点与高亮连线。 */
function applyHighlight(k) {
  const res = S.CTRL.highlightMode === 'adjacent' ? adjacentHighlight(k) : lineageHighlight(k);
  S.activeKeys = res.nodes;
  S.activeRels = res.rels;
  S.focusRev = (S.focusRev || 0) + 1; // 专注布局按版本号判断是否需要重建
}

/** 高亮模式切换 / 关系重建后，按当前选中节点重算。 */
function refreshHighlight() {
  if (S.selectedKey) applyHighlight(S.selectedKey);
}

export function selectNode(k) {
  if (!k) return;
  // 点击节点主体只做聚焦高亮，不打开信息卡片（信息卡片由 ℹ️ 触发）
  if (S.selectedKey === k) return;
  S.needFrame = true;
  S.selectedKey = k;
  S.hasSelection = true;
  applyHighlight(k);
  // 页面可据此打开自己的详情抽屉（业务详情页）
  if (S.ACTIONS.onNodeClick) S.ACTIONS.onNodeClick(metaOf(k));
}

/**
 * 聚焦模式（setting「聚焦模式」默认 search）：全量展开下点击节点后，
 * 平滑把该节点移到视口中心；固定高度 / 关闭时不处理。
 *
 * ⚠️ 不能在点击当下直接算坐标：专注高亮会在**下一帧**按 focusLayout 重排节点，
 * 旧坐标已失效（点「最后一个」就会算到旧位置）。这里只登记 key，由 applyPendingCenter
 * 在 frameNodes 之后用最终位置执行。
 */
export function centerNodeInViewport(key) {
  if (!key || S.CTRL.layoutMode !== 'list') return;
  if ((S.CTRL.focusMode || 'search') === 'none') return;
  S.centerPendingKey = key;
}

/** 每帧 frameNodes 之后调用：按节点最终位置开始居中缓动。 */
export function applyPendingCenter() {
  const key = S.centerPendingKey;
  if (!key) return;
  S.centerPendingKey = '';
  const p = visiblePos(key);
  if (!p) return;
  const wx = p.x + p.w / 2;
  const wy = p.y + p.h / 2;
  const cx = toWorldX(S.BR.width / 2);
  const cy = toWorldY((S.BR.fullHeight || S.BR.height) / 2);
  if (Math.hypot(wx - cx, wy - cy) < 12 * S.K) return; // 已居中，不抖动
  easePanToWorld(wx, wy, 420);
}

/** 命中当前悬停卡片右上角的快捷图标 */
function iconAt(gx, gy) {
  return S.hoverIconRects.find((rect) => gx >= rect.x && gx <= rect.x + rect.w && gy >= rect.y && gy <= rect.y + rect.h) || null;
}

/** 点到线段的距离（退化为点距时也正确） */
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** 点到某条连线（三次贝塞尔，按端口坐标）的最小距离，用于「鼠标移入线才显示叉号」 */
function distToWire(gx, gy, r) {
  const ends = wireEnds(r);
  if (!ends) return Infinity;
  const { x1, y1, x2, y2 } = ends;
  // 端点包围盒粗筛：鼠标离这条线很远时直接放弃，不再做 24 段贝塞尔采样。
  // 全量展开时（posMap 含全部节点）连线可达上千条，没有这一步每次鼠标移动都要算几万个曲线点。
  // 外扩量取「端部直线 + 默认控制点拉距」的上限，够包含设置里 ±1 的纵向控制点偏移。
  const pad = 120 * S.K;
  if (gx < Math.min(x1, x2) - pad || gx > Math.max(x1, x2) + pad ||
    gy < Math.min(y1, y2) - pad || gy > Math.max(y1, y2) + pad) return Infinity;
  // 与绘制同一条路径按折线采样（wirePointAt），量「到折线段的距离」而不是到采样点的距离：
  // 只量采样点的话，线越长采样间距越大，鼠标压在线上也会判成远离，长线几乎点不出叉号
  let best = Infinity;
  let px = x1;
  let py = y1;
  for (let i = 1; i <= 24; i++) {
    const [qx, qy] = wirePointAt(x1, y1, x2, y2, i / 24);
    const d = distToSeg(gx, gy, px, py, qx, qy);
    if (d < best) best = d;
    px = qx;
    py = qy;
  }
  return best;
}

/** 鼠标下最近的连线（阈值 12K）；连线关闭 / 取消关联按钮关闭时返回 null。 */
function wireHitAt(gx, gy) {
  if (!S.OPTIONS.showWires || !S.CTRL.wireVisible || !S.OPTIONS.showWireDelete) return null;
  let best = null;
  let bd = 12 * S.K;
  // 只测可见连线：10w 节点时不再每次指针移动都扫全量 relations
  forEachVisibleRelation((r) => {
    if (isWireDeleteExcluded(r.a, r.b)) return; // 排除列相关的连线不可取消
    const d = distToWire(gx, gy, r);
    if (d < bd) {
      bd = d;
      best = r;
    }
  });
  return best;
}

/** 连线中点与「取消」按钮半径（与 drawWires 绘制口径一致）。 */
function wireButtonOf(r) {
  if (!r) return null;
  const ends = wireEnds(r);
  if (!ends) return null;
  const { x1, y1, x2, y2 } = ends;
  // 与 drawWires 画 ✕ 的位置保持一致：取曲线 t=0.5 的点，而不是两端点的直线中点
  // （弯曲 / 长途连线上两者能差出几十像素，点看得见的 ✕ 反而判不中）
  const [mx, my] = wirePointAt(x1, y1, x2, y2, 0.5);
  return { x: mx, y: my, r: Math.max(12 * S.K, 6.4 * S.K + 4 * S.K), key: r.a + '>' + r.b, a: r.a, b: r.b };
}

/** 命中列头胶囊右侧的「新增 / 导入 / 导出」按钮 */
function colHeadButtonAt(gx, gy) {
  return S.colHeadButtons.find((rect) => gx >= rect.x && gx <= rect.x + rect.w && gy >= rect.y && gy <= rect.y + rect.h) || null;
}

/** 命中空列占位里的「新增」按钮（rails.drawEmptyColumns 每帧写入） */
function colEmptyAddAt(gx, gy) {
  return S.colEmptyAddRects.find((rect) => gx >= rect.x && gx <= rect.x + rect.w && gy >= rect.y && gy <= rect.y + rect.h) || null;
}

/** 列头按钮动作：优先抛给页面；没有回调时用 toast 演示 */
function handleColumnAction(action, ci) {
  const column = COLS[ci];
  if (S.ACTIONS.onColumnAction) {
    S.ACTIONS.onColumnAction({ action, ci, column });
    return;
  }
  const label = DISPLAY_TEXTS.columnActions[action] || DISPLAY_TEXTS.columnActions.add;
  toast(label + '：' + ((column && column.name) || '') + DISPLAY_TEXTS.columnActions.toastSuffix);
}

/* ---------- 列筛选（列头数量胶囊右侧的漏斗 + 节点多选面板，props 控制默认关） ---------- */

/** 命中列头的漏斗图标（世界坐标）。 */
function colFilterAt(gx, gy) {
  return S.colFilterRects.find((r) => gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h) || null;
}

/** 命中列头「全选框」（多选模式下才有）。 */
function colSelAt(gx, gy) {
  return S.colSelRects.find((r) => gx >= r.x && gx <= r.x + r.w && gy >= r.y && gy <= r.y + r.h) || null;
}

/** 面板里正在编辑的选择集：null = 全部；Set<itemIndex> = 只选这些。 */
let cfSel = null;
/** 打开面板的时间戳：用于「同一次点击」不触发外部点击收起。 */
let cfOpenedAt = 0;

function cfItemName(it, ii) {
  return (it && (it.fullName || it.name)) || String(ii);
}

function renderCfList(query) {
  const list = $('#cfList');
  const c = COLS[S.colFilterCi];
  if (!list || !c) return;
  const T = DISPLAY_TEXTS.columnFilter;
  const q = (query || '').trim().toLowerCase();
  const rows = [];
  c.items.forEach((it, ii) => {
    const name = cfItemName(it, ii);
    if (q && name.toLowerCase().indexOf(q) < 0) return;
    const checked = !cfSel || cfSel.has(ii);
    rows.push(
      '<label class="cf-row"><input type="checkbox" data-ii="' + ii + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="nm" title="' + escapeHtml(name) + '">' + escapeHtml(name) + '</span></label>'
    );
  });
  list.innerHTML = rows.length ? rows.join('') : '<div class="cf-empty">' + escapeHtml(T.empty) + '</div>';
}

function cfAllState() {
  const all = $('#cfAll');
  const ci = S.colFilterCi;
  const c = COLS[ci];
  if (!all || !c) return;
  /* 三态：全选 = 勾上；一个都不选 = 不勾；只选了一部分 = 半选（indeterminate 显示横杠）。
     跟面板里正在编辑的 cfSel 走（cfCommit 会即时写回 S.colFilter，两者同步）。 */
  const total = c.items.length;
  const picked = !cfSel ? total : cfSel.size;
  all.checked = total > 0 && picked >= total;
  all.indeterminate = picked > 0 && picked < total;
}

/** 把当前选择集写回 S.colFilter 并重排该列（空集 = 一个都不显示；全选 = 清除筛选）。 */
function cfCommit() {
  const ci = S.colFilterCi;
  const c = COLS[ci];
  if (!c) return;
  /* 只有「全选」才算没筛选；空集要保留成「筛掉全部」——否则取消勾选了最后一个
     节点会突然把所有节点又显示回来。 */
  if (!cfSel || cfSel.size >= c.items.length) delete S.colFilter[ci];
  else S.colFilter[ci] = new Set(cfSel);
  applyColumnFilter(ci);
  buildLabels(); // 列头数量胶囊按筛选后的节点数重绘
  syncScrollCtrl(); // 筛选后节点数变了：不滚动的列不再生成按钮
  S.focusSig = '';
  const ciOut = (key) => {
    const m = /^c(\d+)i(\d+)$/.exec(key || '');
    if (!m || +m[1] !== ci) return false;
    const set = S.colFilter[ci];
    return set instanceof Set && !set.has(+m[2]);
  };
  if (ciOut(S.selectedKey)) clearSelection();
  if (ciOut(S.hoveredKey)) S.hoveredKey = '';
  cfAllState();
}

export function openColFilter(ci) {
  const c = COLS[ci];
  if (!c) return;
  if (S.colFilterCi === ci) {
    // 再点同一列的漏斗：收起
    closeColFilter();
    return;
  }
  S.colFilterCi = ci;
  cfOpenedAt = performance.now();
  const cur = S.colFilter[ci];
  /* 空集也要还原成「一个都没选」，不能当成没筛选 */
  cfSel = cur instanceof Set ? new Set(cur) : null;
  const T = DISPLAY_TEXTS.columnFilter;
  const title = $('#cfTitle');
  if (title) title.textContent = c.name + T.titleSuffix;
  const search = $('#cfSearch');
  if (search) {
    search.value = '';
    search.placeholder = T.searchPlaceholder;
  }
  const allLabel = $('#cfAllLabel');
  if (allLabel) allLabel.textContent = T.all;
  renderCfList('');
  cfAllState();
  const panel = $('#colFilterPanel');
  if (panel) panel.classList.add('show');
  positionColFilterPanel();
}

export function closeColFilter() {
  S.colFilterCi = -1;
  cfSel = null;
  const panel = $('#colFilterPanel');
  if (panel) panel.classList.remove('show');
}

/** 面板跟随列头（每帧调用）：世界坐标 → CSS px（含 searchFit / 缩放 / 平移）。 */
export function positionColFilterPanel() {
  if (S.colFilterCi < 0) return;
  const panel = $('#colFilterPanel');
  const rect = S.colFilterRects.find((r) => r.ci === S.colFilterCi);
  if (!panel || !rect) return;
  const f = S.searchFit || 1;
  const sx = rect.x * viewS() * f + f * viewX() + (1 - f) * (S.BR.left + S.BR.width / 2);
  const sy = (rect.y + rect.h) * viewS() * f + f * (viewY() + contentOffsetY());
  panel.style.left = Math.round(sx) + 'px';
  panel.style.top = Math.round(sy + 8) + 'px';
}

/** 快捷图标动作：＋ 新增 / ℹ️ 详情 / ✏️ 编辑 / 🗑️ 删除 / ↗️ 跳转 */
function handleNodeAction(action, key) {
  const meta = metaOf(key);
  if (!meta) return;
  if (action === 'add') {
    // 新增弹窗在组件层；末级（最后一列）不能「向右新增下级」
    if (S.ACTIONS.onNodeAction) {
      S.ACTIONS.onNodeAction({ action: 'add', ...meta, isLast: meta.ci >= COLS.length - 1 });
    }
    return;
  }
  if (action === 'info') {
    // 「详情」只展示信息，不改变选中/高亮。
    // 页面接管（监听 node-info）时用页面自己的抽屉，否则打开组件内置右侧信息卡片。
    if (S.ACTIONS.onNodeInfo) {
      S.ACTIONS.onNodeInfo(meta);
      return;
    }
    openDrawer(key);
    return;
  }
  if (action === 'jump') {
    const col = COLS[meta.ci];
    const canJump = col && Array.isArray(col.actions)
      ? col.actions.indexOf('jump') >= 0
      : (meta.ci === 0 || meta.ci === 1);
    if (canJump) activate(key);
    return;
  }
  if ((action === 'edit' || action === 'delete') && S.ACTIONS.onNodeAction) {
    // 删除确认：节点在当前高亮集合里时，询问「取消高亮 / 保留高亮」
    S.ACTIONS.onNodeAction({ action, ...meta, askHl: action === 'delete' && S.hasSelection && S.activeKeys.has(key) });
  }
}

/** 解析节点 key 为页面需要的元信息 */
function metaOf(key) {
  if (!key) return null;
  if (key.startsWith('core')) return { key, core: true, ci: -1, item: null, column: null };
  const m = /^c(\d+)i(\d+)$/.exec(key);
  if (!m) return null;
  const ci = +m[1];
  const ii = +m[2];
  const column = COLS[ci];
  return { key, core: false, ci, ii, item: column && column.items[ii], column };
}

/** 把节点点击抛给 Vue 层（节点点击抛给 Vue 层） */
function activate(key) {
  const fn = S.ACTIONS.onNodeActivate;
  const meta = typeof key === 'string' ? metaOf(key) : key;
  if (fn && meta) fn(meta);
}

const arrOf = (value) => (Array.isArray(value) ? value : []);
const namesOf = (list, field) => arrOf(list).map((x) => x && x[field]).filter(Boolean);

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 原三列大屏的信息卡片抽屉：沿用 .drawer 样式与居中逻辑，
 * 内容改为真实接口字段；节点详情底部提供跳转按钮。
 */
function openDrawer(k, detail) {
  const meta = metaOf(k);
  const drawer = $('#rgDrawer');
  if (!meta || !drawer) return;
  const item = meta.item || {};
  // detail（/detail/<type>/<id> 返回）优先，画布内联字段兜底缺项
  const raw = detail ? { ...(item.raw || {}), ...detail } : (item.raw || {});
  const detailName = (key) => (detail && detail[key]) || '';
  const rows = [];
  // 名称列表分组：每组带标题和数量，避免只看到一串名字不知道是什么数据
  const groups = [];
  let name = '';
  let type = '';
  let desc = '';
  let descLabel = '';
  let action = '';
  // 列相关标签一律取实际列头名（列名来自 shared/config/relationColumns.js），不再写死
  const colName = (ci) => ((COLS[ci] && COLS[ci].name) || DISPLAY_TEXTS.fallbacks.column(ci));
  if (meta.core) {
    name = (S.CORE && S.CORE.title) || DISPLAY_TEXTS.drawer.coreName;
    type = (S.CORE && S.CORE.type) || DISPLAY_TEXTS.drawer.coreType;
    COLS.slice(0, 3).forEach((c, ci) => {
      rows.push([colName(ci) + '数', String((c && c.items.length) || 0) + ' 个']);
    });
    desc = (S.CORE && S.CORE.desc) || DISPLAY_TEXTS.drawer.coreDesc;
    descLabel = DISPLAY_TEXTS.drawer.coreDescLabel;
  } else if (meta.ci === 0) {
    name = detailName('academyName') || item.fullName || item.name || colName(0);
    type = colName(0);
    groups.push({ label: DISPLAY_TEXTS.drawer.academyIndustries, items: namesOf(raw.industries, 'industryName') });
    desc = raw.academyDesc || DISPLAY_TEXTS.drawer.academyDescFallback;
    descLabel = DISPLAY_TEXTS.drawer.academyDescLabel;
    action = DISPLAY_TEXTS.drawer.academyAction;
  } else if (meta.ci === 1) {
    name = detailName('industryName') || item.fullName || item.name || colName(1);
    type = colName(1);
    const academyNames = namesOf(raw.academies, 'academyName');
    const companyNames = namesOf(raw.companies, 'companyName');
    groups.push({ label: DISPLAY_TEXTS.drawer.industryAcademies, items: academyNames, unit: '个' });
    groups.push({ label: DISPLAY_TEXTS.drawer.industryCompanies, items: companyNames, unit: '家' });
    desc = raw.industryDesc || DISPLAY_TEXTS.drawer.industryDescFallback;
    descLabel = DISPLAY_TEXTS.drawer.industryDescLabel;
    action = DISPLAY_TEXTS.drawer.industryAction;
  } else {
    name = detailName('companyName') || item.fullName || item.name || colName(2);
    type = colName(2);
    rows.push([DISPLAY_TEXTS.drawer.companyType, raw.companyType || DISPLAY_TEXTS.fallbacks.dash]);
    rows.push([DISPLAY_TEXTS.drawer.companyScale, raw.companyScale || DISPLAY_TEXTS.fallbacks.dash]);
    rows.push([DISPLAY_TEXTS.drawer.companyAddress, raw.companyAddress || DISPLAY_TEXTS.fallbacks.dash]);
    groups.push({ label: DISPLAY_TEXTS.drawer.companyIndustries, items: namesOf(raw.industries, 'industryName') });
    desc = raw.companyDesc || DISPLAY_TEXTS.drawer.companyDescFallback;
    descLabel = DISPLAY_TEXTS.drawer.companyDescLabel;
  }
  if (type) rows.unshift([DISPLAY_TEXTS.drawer.dataDimension, type]);
  const rowsHtml = rows.map(([label, value]) => `<div class="kv"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join('');
  // 分组 = 可展开 / 收起的折叠块：标题行「分组名 + 数量胶囊 + 箭头」，
  // 展开后名称一行一个（不再用标签胶囊）；名称名单都走同一结构
  const groupsHtml = groups
    .filter((g) => g.items && g.items.length)
    .map((g, gi) => {
      const foldId = 'rgDrawerFold' + gi;
      return '<div class="fold">' +
        `<div class="fold-head" data-fold="${foldId}" role="button" tabindex="0" aria-expanded="false">` +
        `<span class="fold-label">${escapeHtml(g.label)}</span>` +
        `<span class="fold-count">${g.items.length} ${escapeHtml(g.unit || '个')}</span>` +
        '<svg class="fold-caret" viewBox="0 0 16 16" aria-hidden="true">' +
        '<path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</div>' +
        `<div class="fold-body" id="${foldId}" hidden>` +
        g.items.map((x) => `<div class="fold-item" title="${escapeHtml(x)}">${escapeHtml(x)}</div>`).join('') +
        '</div></div>';
    })
    .join('');
  const descLabelHtml = descLabel ? `<div class="kv"><span>${escapeHtml(descLabel)}</span></div>` : '';
  const actionHtml = action ? `<button class="act" id="rgDrawerGoto" type="button">${escapeHtml(action)}</button>` : '';
  drawer.innerHTML = `<div class="drawer-inner"><div class="dh"><div class="dt">${escapeHtml(name)}</div><button class="close" id="rgDrawerClose" type="button" aria-label="关闭">✕</button></div>
    ${rowsHtml}
    ${groupsHtml}
    ${descLabelHtml}
    <p class="rt">${escapeHtml(desc)}</p>
    ${actionHtml}</div>`;
  // 大屏模式 fixed 相对视口；嵌入模式 absolute 相对组件根，取 offsetParent 的高度居中
  const hostHeight = () => (drawer.offsetParent && drawer.offsetParent.clientHeight) || window.innerHeight;
  const centerDrawer = () => {
    drawer.style.top = '50%';
    const h = drawer.offsetHeight;
    // 内容比视口还高时贴顶（配合 .drawer-inner 的 max-height + 滚动）
    drawer.style.top = Math.max(12, Math.round((hostHeight() - h) / 2)) + 'px';
  };
  centerDrawer();
  drawer.classList.add('show');
  // 折叠：点标题行展开 / 收起名单，展开后重新垂直居中
  drawer.querySelectorAll('[data-fold]').forEach((head) => {
    const toggle = () => {
      const body = drawer.querySelector('#' + head.dataset.fold);
      if (!body) return;
      const willOpen = body.hidden;
      body.hidden = !willOpen;
      head.classList.toggle('is-open', willOpen);
      head.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      centerDrawer();
    };
    head.onclick = toggle;
    head.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    };
  });
  S.pvTarget = panelViewForOpen();
  const closeBtn = $('#rgDrawerClose');
  if (closeBtn) closeBtn.onclick = clearSelection;
  const gotoBtn = $('#rgDrawerGoto');
  if (gotoBtn) gotoBtn.onclick = () => activate(k);
}

/** 打开组件内置详情卡片；detail（详情接口返回）可选，用来覆盖画布内联字段 */
export function openNodeDrawer(key, detail) {
  openDrawer(key, detail);
}

export function clearSelection() {
  S.needFrame = true;
  S.selectedKey = null;
  S.hasSelection = false;
  S.activeKeys = new Set();
  S.activeRels = new Set();
  const drawer = $('#rgDrawer');
  if (drawer) drawer.classList.remove('show');
  S.pvTarget = { s: 1, x: 0, y: 0 };
  if (S.ACTIONS.onNodeClear) S.ACTIONS.onNodeClear();
}

/* ---------- 图例（点击隐藏/显示列，关系跨列重连） ---------- */

/** 节点 key 所属列；圆心 / 非法 key 返回 -1。 */
function colOfKey(k) {
  const m = /^c(\d+)i\d+$/.exec(k || '');
  return m ? +m[1] : -1;
}

/** 重建图例列表：列名 / 数量 / 主题色圆点，点击切换该列显隐。 */
export function buildLegend() {
  const list = $('#legendList');
  if (!list) return;
  list.innerHTML = COLS.map((c, ci) => {
    const off = S.hiddenCols.has(ci);
    const dot = '#' + columnAt(S.THEME, ci).dot.toString(16).padStart(6, '0');
    return '<button type="button" class="legend-item' + (off ? ' off' : '') + '" data-ci="' + ci + '"' +
      ' title="' + (off ? DISPLAY_TEXTS.legend.showTitle : DISPLAY_TEXTS.legend.hideTitle) + '">' +
      '<i class="legend-dot" style="background:' + dot + '"></i>' +
      '<span class="legend-name">' + escapeHtml(c.name || DISPLAY_TEXTS.fallbacks.column(ci)) + '</span>' +
      '<span class="legend-count">' + (c.items ? c.items.length : 0) + '</span>' +
      '</button>';
  }).join('');
  list.querySelectorAll('.legend-item').forEach(el => {
    el.onclick = () => toggleColumn(+el.dataset.ci);
  });
  syncScrollCtrl(); // 列显隐变了：上滑/下滑按钮按可见列重建
}

/** 当前隐藏的列下标（升序），供外部图例同步 */
export function getHiddenCols() {
  return Array.from(S.hiddenCols).sort((a, b) => a - b);
}

/** 各列主题色（与图谱列头 / 内建图例圆点一致），供外部图例配色 */
export function getColumnColors() {
  return COLS.map((c, ci) => '#' + columnAt(S.THEME, ci).dot.toString(16).padStart(6, '0'));
}

/** 列显隐变化通知：外部图例 / 页面通过 ACTIONS.onColumnVisibility 接收 */
function notifyColumnVisibility() {
  if (typeof S.ACTIONS.onColumnVisibility === 'function') {
    S.ACTIONS.onColumnVisibility({
      hidden: getHiddenCols(),
      total: Array.isArray(COLS) ? COLS.length : 0,
      colors: getColumnColors()
    });
  }
}

/** 隐藏 / 显示某列：重建跨列关系；若选中/悬停节点在该列则清理。 */
export function toggleColumn(ci) {
  if (S.hiddenCols.has(ci)) S.hiddenCols.delete(ci);
  else S.hiddenCols.add(ci);
  if (S.hiddenCols.has(colOfKey(S.selectedKey))) clearSelection();
  if (S.hiddenCols.has(colOfKey(S.hoveredKey))) {
    S.hoveredKey = '';
    S.hoverIconRects = [];
  }
  buildRelations();
  refreshHighlight(); // 关系变了，按当前选中节点重算高亮
  buildLegend();
  applyLegendLayout(); // 剩余可见列重新均分，620ms 缓动
  notifyColumnVisibility();
}

/** 设置某列显隐（外部图例用）：状态没变化时不动 */
export function setColumnVisible(ci, visible) {
  if (!COLS[ci]) return;
  const off = S.hiddenCols.has(ci);
  if (visible === off) toggleColumn(ci);
}

/* ---------- 连线「取消关联」二次确认 ---------- */

let wireModalEl = null;
let wireModalState = null;

/** 取节点显示名（圆心 / 列节点） */
function wireNameOf(key) {
  if (!key) return '';
  if (key.indexOf('core') === 0) return (S.CORE && S.CORE.title) || DISPLAY_TEXTS.schoolName;
  const m = /^c(\d+)i(\d+)$/.exec(key);
  if (!m) return key;
  const col = COLS[+m[1]];
  const it = col && col.items[+m[2]];
  return (it && (it.fullName || it.name)) || key;
}

function closeWireDeleteModal() {
  if (wireModalEl) wireModalEl.classList.remove('show');
}

/** 懒创建确认弹窗（样式复用 .modal / node-action-modal，额外块用行内样式保证两版一致） */
function ensureWireModal() {
  const T = DISPLAY_TEXTS.wireDelete;
  const host = (S.boardEl && S.boardEl.closest && S.boardEl.closest('.radial-graph')) || document.body;
  // 只复用仍挂在「当前」图谱根节点上的弹窗：路由切换 / 多实例后旧弹窗会随旧根节点
  // 一起脱离文档，但 parentNode 仍非空；继续复用会让内部 #wireModalText 查不到，
  // 点叉号时抛 innerHTML of null。
  if (wireModalEl && wireModalEl.parentNode === host) return wireModalEl;
  if (wireModalEl && wireModalEl.parentNode) wireModalEl.parentNode.removeChild(wireModalEl);
  const el = document.createElement('div');
  el.id = 'wireModal';
  el.className = 'modal node-action-modal';
  el.style.background = 'rgba(15,32,58,.58)';
  el.innerHTML = '<div class="box" style="width:min(460px,92vw)">' +
    '<div class="mh"><span>' + T.title + '</span><button type="button" id="wireModalClose" aria-label="关闭">✕</button></div>' +
    '<p class="sub" id="wireModalText"></p>' +
    '<div id="wireModalHl" style="display:none;margin:2px 0 12px">' +
    '<p class="sub" style="margin:0 0 8px">' + T.highlightAsk + '</p>' +
    '<div class="seg" id="wireHlModes">' +
    '<button type="button" data-whl="off" class="on">' + T.hlOff + '</button>' +
    '<button type="button" data-whl="keep">' + T.hlKeep + '</button>' +
    '</div></div>' +
    '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px">' +
    '<button class="btn" type="button" id="wireModalCancel">' + T.cancel + '</button>' +
    '<button class="btn" type="button" id="wireModalOk" style="background:#e15a66;color:#fff;border-color:transparent">' + T.confirm + '</button>' +
    '</div>' +
    '<p style="margin:12px 0 0;color:#e15a66;font-size:12px" id="wireModalNotice"></p>' +
    '</div>';
  host.appendChild(el);
  wireModalEl = el;
  el.querySelector('#wireModalClose').onclick = closeWireDeleteModal;
  el.querySelector('#wireModalCancel').onclick = closeWireDeleteModal;
  el.onclick = (e) => { if (e.target === el) closeWireDeleteModal(); };
  el.querySelector('#wireModalOk').onclick = confirmWireDelete;
  el.querySelectorAll('#wireHlModes button').forEach(b => {
    b.onclick = () => {
      el.querySelectorAll('#wireHlModes button').forEach(x => x.classList.toggle('on', x === b));
      if (wireModalState) wireModalState.hlMode = b.dataset.whl;
    };
  });
  return el;
}

/** 打开确认弹窗：若当前有高亮且该连线属于高亮，额外询问是否随之取消高亮 */
function openWireDeleteModal(btn) {
  const T = DISPLAY_TEXTS.wireDelete;
  const el = ensureWireModal();
  const askHl = !!(S.hasSelection && (S.activeKeys.has(btn.a) || S.activeKeys.has(btn.b)));
  wireModalState = { key: btn.key, a: btn.a, b: btn.b, askHl, hlMode: 'off' };
  // 弹窗内部一律在 el 内查询，避免页面上同时存在多个图谱实例时命中别人的节点
  el.querySelector('#wireModalText').innerHTML = escapeHtml(T.confirmPrefix + wireNameOf(btn.a) + T.confirmMiddle + wireNameOf(btn.b) + T.confirmSuffix) +
    '<br>' + escapeHtml(T.note);
  el.querySelector('#wireModalHl').style.display = askHl ? 'block' : 'none';
  el.querySelectorAll('#wireHlModes button').forEach(x => x.classList.toggle('on', x.dataset.whl === 'off'));
  el.querySelector('#wireModalNotice').textContent = '';
  el.classList.add('show');
}

/** 确认取消关联：记录到 removedRels 后重建关系；按选择决定是否保留高亮 */
function confirmWireDelete() {
  const st = wireModalState;
  if (!st) return;
  const rel = S.relMap && S.relMap.get(st.key);
  const relKind = (rel && rel.kind) || (st.a.indexOf('core') === 0 ? 'core' : 'normal');
  const fromId = rel && rel.fromId != null ? rel.fromId : (S.keyId && S.keyId.get(st.a));
  const toId = rel && rel.toId != null ? rel.toId : (S.keyId && S.keyId.get(st.b));
  // 取消记录按 node.id 对（与 S.links 同口径）；缺 id 时回退位置 key
  const removeKey = (fromId != null && toId != null) ? (fromId + '>' + toId) : st.key;
  S.removedRels.add(removeKey);
  buildRelations();
  // 取消高亮：按新关系重算 → 不再关联的节点退出高亮集合（专注模式下随之隐藏）
  // 保留高亮：activeKeys 原样保留，关系消失但节点仍高亮；下次点击节点会按新关系重算
  if (st.askHl && st.hlMode === 'off') refreshHighlight();
  S.focusSig = ''; // 关联集合可能变化 → 下一帧重建专注布局
  closeWireDeleteModal();
  // 页面接管落库时不再提示「已取消关联」，由页面的成功/失败提示负责
  if (S.ACTIONS.onWireDelete) {
    S.ACTIONS.onWireDelete({
      from: fromId != null ? fromId : st.a,
      to: toId != null ? toId : st.b,
      aKey: st.a,
      bKey: st.b,
      fromCi: colOfKey(st.a),
      toCi: colOfKey(st.b),
      kind: relKind,
      direction: (rel && rel.both) ? 'both' : ((rel && rel.dir) || 'ltr')
    });
  } else {
    toast(DISPLAY_TEXTS.wireDelete.done);
  }
}

/** 用户平移 / 缩放结束后的视图变更通知（防抖 450ms，页面用于保存 overlay 等） */
let viewNotifyTimer = null;
function scheduleViewNotify() {
  if (!S.ACTIONS || !S.ACTIONS.onViewChange) return;
  clearTimeout(viewNotifyTimer);
  viewNotifyTimer = setTimeout(() => {
    viewNotifyTimer = null;
    if (S.ACTIONS && S.ACTIONS.onViewChange) {
      S.ACTIONS.onViewChange({ z: S.Z, x: S.panX, y: S.panY });
    }
  }, 450);
}

/** 轻提示。 */
export function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- 端口拖拽建连（只能连下一级；不重复；不自连） ---------- */

/** 命中可起拖的源端口（卡片右缘中点），阈值 8K。 */
function sourcePortAt(gx, gy) {
  if (!S.OPTIONS.showWires || !S.OPTIONS.showWireCreate || !S.CTRL.wireVisible) return null;
  let best = null;
  let bd = 8 * S.K;
  // 视口外端口命中不到（见 anyPortAt 的说明）：全量展开时 posMap 含全部节点，
  // 不裁的话每次鼠标移动都要对 500+ 个看不见的端口算一遍距离。
  const viewTop = toWorldY(0);
  const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
  S.posMap.forEach((arr, key) => {
    const p = visiblePos(key);
    if (!p) return;
    if (p.y + (p.h || 0) < viewTop - 16 * S.K || p.y > viewBottom + 16 * S.K) return;
    // ltr 只有右缘可起拖；both 模式下左缘 = 右→左（连上一列）
    ['right', 'left'].forEach((edge) => {
      if (!wireCanStartEdge(key, edge)) return;
      const [x, y] = portPoint(p, key, edge);
      const d = Math.hypot(gx - x, gy - y);
      if (d < bd) {
        bd = d;
        best = { key: key, edge: edge };
      }
    });
  });
  return best;
}

/** 命中任意端口（源端 / 被连接的目标端），返回 { key, side }；用于悬停放大反馈。 */
function anyPortAt(gx, gy) {
  if (!S.OPTIONS.showWires || !S.OPTIONS.showWireCreate || !S.CTRL.wireVisible) return null;
  // 源 / 目标端口是否可命中由 wireCanStart / wireCanTarget 统一判断（方向、首末列、圆心显隐）
  let best = null;
  let bd = 8 * S.K;
  const viewTop = toWorldY(0);
  const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
  S.posMap.forEach((arr, key) => {
    const p = visiblePos(key);
    if (!p) return;
    // 视口外的端口画不到、也点不到；跳过（list 模式 posMap 是全部节点）
    if (p.y + (p.h || 0) < viewTop - 16 * S.K || p.y > viewBottom + 16 * S.K) return;
    ['left', 'right'].forEach((edge) => {
      if (!wireCanStartEdge(key, edge) && !wireCanTargetEdge(key, edge)) return;
      const [x, y] = portPoint(p, key, edge);
      const d = Math.hypot(gx - x, gy - y);
      if (d < bd) {
        bd = d;
        best = { key: key, side: edge };
      }
    });
  });
  return best;
}

/** 拖拽中的目标端口：任意可见节点（≠源）最近端口，阈值 12K。 */
function targetPortAt(gx, gy) {
  const d = S.wireDrag;
  if (!d) return '';
  let best = '';
  let bd = 12 * S.K;
  const viewTop = toWorldY(0);
  const viewBottom = toWorldY(S.BR.fullHeight || S.BR.height);
  S.posMap.forEach((arr, k) => {
    if (k === d.fromKey) return; // 不能自己连自己
    const p = visiblePos(k);
    if (!p) return;
    if (p.y + (p.h || 0) < viewTop - 16 * S.K || p.y > viewBottom + 16 * S.K) return;
    ['left', 'right'].forEach((side) => {
      const pp = portPoint(p, k, side);
      const dist = Math.hypot(gx - pp[0], gy - pp[1]);
      if (dist < bd) {
        bd = dist;
        best = k;
      }
    });
  });
  return best;
}

/** 开始从源端口拖出连线（任意图：目标可以是任意可见节点）。 */
function beginWireDrag(key, gx, gy, edge) {
  const fromEdge = edge === 'left' ? 'left' : 'right';
  const dir = key.indexOf('core') === 0 ? 'ltr' : (fromEdge === 'left' ? 'rtl' : 'ltr');
  const p = portPosOf(key, fromEdge);
  S.wireDrag = {
    fromKey: key,
    fromId: nodeIdOfKey(key),
    dir: dir,
    edge: fromEdge,
    sx: p ? p[0] : gx,
    sy: p ? p[1] : gy,
    cx: gx,
    cy: gy,
    overKey: ''
  };
  S.hoverWire = '';
  S.canvas.style.cursor = 'crosshair';
}

/** 拖拽中：更新预览线终点与候选目标（端口附近或整张卡片都算命中）。 */
function updateWireDrag(e) {
  const d = S.wireDrag;
  if (!d) return;
  const r = S.canvas.getBoundingClientRect();
  d.cx = toWorldX(e.clientX - r.left);
  d.cy = toWorldY(e.clientY - r.top);
  let over = targetPortAt(d.cx, d.cy);
  if (!over) {
    const node = pickNode(d.cx, d.cy);
    if (node && node.key !== d.fromKey) over = node.key;
  }
  d.overKey = over;
}

/** 松手：命中目标则新增关联；已存在 / 跨级 / 自连给出提示，空白处放弃。 */
function finishWireDrag() {
  const d = S.wireDrag;
  S.wireDrag = null;
  if (!d) return;
  S.canvas.style.cursor = '';
  const b = d.overKey;
  if (!b) {
    const node = pickNode(d.cx, d.cy);
    const moved = Math.hypot(d.cx - d.sx, d.cy - d.sy) > 6 * S.K;
    // 落回源节点本身：拖出去又拖回来算自连提示，原地点击/松手算放弃
    if (node && node.key === d.fromKey) {
      if (moved) toast(DISPLAY_TEXTS.wireCreate.self);
    } else if (node) {
      toast(DISPLAY_TEXTS.wireCreate.crossLevel);
    }
    return;
  }
  if (b === d.fromKey) {
    toast(DISPLAY_TEXTS.wireCreate.self);
    return;
  }
  /*
   * 新关系模型：边按 node.id 存（S.extraRels）。任意图允许连到任意节点，
   * 方向仅影响视觉端口（按两列相对位置定 ltr/rtl），拓扑本身不限制。
   */
  const aKey = d.fromKey;
  const bKey = b;
  const fromId = d.fromId || nodeIdOfKey(aKey);
  const toId = nodeIdOfKey(bKey);
  if (!fromId || !toId || String(fromId) === String(toId)) {
    toast(DISPLAY_TEXTS.wireCreate.self);
    return;
  }
  const fromCi = colOfKey(aKey);
  const toCi = colOfKey(bKey);
  const dir = (fromCi >= 0 && toCi >= 0 && toCi < fromCi) ? 'rtl' : 'ltr';
  const kind = String(fromId) === 'core:0' ? 'core' : 'normal';
  // 已存在（含无向反向）
  const exists = (S.links || []).concat(S.extraRels || []).some((l) => {
    const f = String(l.from);
    const t = String(l.to);
    if (f === String(fromId) && t === String(toId)) return true;
    return l.dir === 'both' && f === String(toId) && t === String(fromId);
  });
  if (exists) {
    toast(DISPLAY_TEXTS.wireCreate.exists);
    return;
  }
  // 取消过的关联重新拉上：从 removedRels 里删掉（id 对），否则 buildRelations 会继续跳过
  S.removedRels.delete(fromId + '>' + toId);
  S.removedRels.delete(toId + '>' + fromId);
  if (!(S.extraRels || []).some(e => e && String(e.from) === String(fromId) && String(e.to) === String(toId))) {
    S.extraRels.push({ from: fromId, to: toId, dir: dir, kind: kind });
  }
  buildRelations();
  refreshHighlight(); // 关系变了，按当前选中节点重算高亮
  S.focusSig = ''; // 关联集合可能变化 → 下一帧重建专注布局
  // 通知页面把新关联落库（from/to 为 node.id；fromKey/toKey 为位置 key，兼容旧消费方）
  if (S.ACTIONS.onWireCreate) {
    S.ACTIONS.onWireCreate({
      from: fromId,
      to: toId,
      fromKey: aKey,
      toKey: bKey,
      fromCi: fromCi,
      toCi: toCi,
      direction: dir,
      kind: kind
    });
  } else {
    toast(DISPLAY_TEXTS.wireCreate.added);
  }
}

/* ---------- 指针交互 ---------- */

function beginPan(e) {
  S.viewTouched = true;
  S.zoomAnim = null; // 手动平移优先：打断圆心显隐的缩放缓动
  S.panAnim = null; // 打断聚焦模式居中缓动
  closeColFilter();
  S.panDrag = true;
  S.panSX = e.clientX;
  S.panSY = e.clientY;
  S.panPX = S.panX;
  S.panPY = S.panY;
  // 按下先保持「抓手」，指针真正移动后才在 pointermove 里变「拳头」
  S.canvas.style.cursor = 'grab';
  COLS.forEach(c => {
    c.hover = false;
  });
}

/** 绑定画布与窗口级手势（页面挂载后调用一次）。 */
export function bindInteraction() {
  const canvas = S.canvas;

  canvas.addEventListener('pointermove', e => {
    S.needFrame = true; // 脏渲染：交互输入强制下一帧重绘
    S.inputFrame = true; // 悬停签名没变时 drawFrame 会跳过重绘
    S.interactUntil = performance.now() + 220; // 高 DPI 交互期降分辨率（见 drawFrame）
    S.hoverPortKey = ''; // 每次移动先清空，命中源端口时再置（避免各提前 return 分支留下残影）
    if (S.wireDrag) return; // 端口拖拽中：由窗口级处理器更新预览
    if (S.panDrag) {
      canvas.style.cursor = 'grabbing';
      return;
    }
    const r = canvas.getBoundingClientRect();
    const gx = toWorldX(e.clientX - r.left);
    const gy = toWorldY(e.clientY - r.top);
    // 卡内拖动换序中：只更新落点（卡片跟手由 frameNodes 处理），不参与高亮 / 命中
    if (S.dragNode) {
      updateNodeDrag(gy);
      canvas.style.cursor = 'grabbing';
      return;
    }
    S.hoverColEmpty = -1; // 下面命中空列「新增」按钮时再置列下标（提前 return 的分支据此收起高亮）
    // 卡内控件（拖动 ⠿ / 选择框）：在圆点左侧，优先给专用光标
    const cardCtl = nodeControlAt(gx, gy);
    // 列头「全选框」：多选模式下才有
    const selBtn = colSelAt(gx, gy);
    if (selBtn) {
      canvas.style.cursor = 'pointer';
      return;
    }
    // 列头「筛选」漏斗：悬停高亮 + 手型光标
    const cfBtn = colFilterAt(gx, gy);
    S.hoverColFilter = cfBtn ? cfBtn.ci : -1;
    if (cfBtn) {
      canvas.style.cursor = 'pointer';
      return;
    }
    // 列头右侧「新增 / 导入 / 导出」按钮：悬停高亮 + 手型光标
    const colBtn = colHeadButtonAt(gx, gy);
    S.hoverColBtn = colBtn ? colBtn.ci + ':' + colBtn.action : '';
    if (colBtn) {
      canvas.style.cursor = 'pointer';
      return;
    }
    // 空列占位「新增」按钮：悬停高亮 + 手型光标
    const emptyBtn = colEmptyAddAt(gx, gy);
    S.hoverColEmpty = emptyBtn ? emptyBtn.ci : -1;
    if (emptyBtn) {
      canvas.style.cursor = 'pointer';
      return;
    }
    // 操作栏（分段按钮）优先于节点/列命中：按钮浮在卡片上方、可能压住上一张卡片，
    // 鼠标停在按钮上时必须保持当前悬停节点，不能被下层卡片“穿透”抢走，也不能收起按钮。
    const icon = iconAt(gx, gy);
    S.hoverIcon = icon ? icon.action : '';
    if (icon) {
      canvas.style.cursor = 'pointer';
      return;
    }
    const node = pickNode(gx, gy);
    // 连线中点的红 ✕：只有鼠标移入某条线时才显示；卡片优先，卡片之外才判定连线
    const hitWire = node ? null : wireHitAt(gx, gy);
    S.hoverWire = hitWire ? hitWire.a + '>' + hitWire.b : '';
    if (hitWire) {
      const b = wireButtonOf(hitWire);
      if (b && Math.hypot(gx - b.x, gy - b.y) <= b.r) {
        COLS.forEach(c => {
          c.hover = false;
        });
        canvas.style.cursor = 'pointer';
        return;
      }
    }
    COLS.forEach(c => {
      c.hover = false;
    });
    const ci = colAt(gx, gy);
    if (ci >= 0) COLS[ci].hover = true;
    const nextKey = node ? node.key : '';
    if (nextKey !== S.hoveredKey) {
      S.hoveredKey = nextKey;
      S.hoverIconRects = [];
      S.hoverIcon = '';
      // 悬停浮窗：把当前节点与指针位置抛给页面（nextKey 为空 = 移出节点，收起浮窗）
      if (S.ACTIONS && S.ACTIONS.onNodeHover) {
        const meta = metaOf(nextKey);
        S.ACTIONS.onNodeHover(meta ? { ...meta, clientX: e.clientX, clientY: e.clientY } : null);
      }
    }
    // 节点可点选；源端口显示十字光标提示可拖出连线；开启拖动（或全量展开 / 原始尺寸视图）才显示平移光标
    const canDrag = S.OPTIONS.dragEnabled || S.CTRL.layoutMode === 'list' || S.CTRL.viewMode === 'actual';
    // 记录鼠标是否正压在端口上（源端或目标端）：drawPorts 据此放大端口 + 脉冲光圈
    const portHit = !S.wireDrag ? anyPortAt(gx, gy) : null;
    const portCanDrag = !!(portHit && wireCanStartEdge(portHit.key, portHit.side));
    S.hoverPortKey = portHit ? portHit.key : '';
    S.hoverPortSide = portHit ? portHit.side : '';
    canvas.style.cursor = portCanDrag
      ? 'crosshair'
      : cardCtl
        ? cardCtl.type === 'grip'
          ? 'grab'
          : 'pointer'
        : node
          ? 'pointer'
          : ci >= 0 && canDrag
            ? 'ns-resize'
            : canDrag
              ? 'grab'
              : 'default';
  });
  canvas.addEventListener('pointerleave', () => {
    S.needFrame = true;
    if (S.hoveredKey && S.ACTIONS && S.ACTIONS.onNodeHover) S.ACTIONS.onNodeHover(null);
    S.hoveredKey = '';
    S.hoverPortKey = '';
    S.hoverPortSide = '';
    S.hoverIconRects = [];
    S.hoverIcon = '';
    S.hoverWire = '';
    S.hoverColBtn = '';
    S.hoverColEmpty = -1;
    S.hoverColFilter = -1;
    COLS.forEach(c => {
      c.hover = false;
    });
    if (!S.panDrag) canvas.style.cursor = '';
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('auxclick', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    S.needFrame = true;
    const r = canvas.getBoundingClientRect();
    const gx = toWorldX(e.clientX - r.left);
    const gy = toWorldY(e.clientY - r.top);
    if (e.button === 1 || e.button === 2 || S.spaceDown) {
      e.preventDefault();
      if (S.OPTIONS.dragEnabled || S.CTRL.layoutMode === 'list' || S.CTRL.viewMode === 'actual') beginPan(e);
      return;
    } // 任意位置平移

    // 拖动换序进行中：其他按下忽略（松手才结算）
    if (S.dragNode) return;
    // 端口优先：both 模式下左缘端口与卡内拖动 ⠿ 重叠，端口命中半径很小，先判端口
    const srcPre = sourcePortAt(gx, gy);
    if (srcPre) {
      beginWireDrag(srcPre.key, gx, gy, srcPre.edge);
      return;
    }
    // 卡内控件（拖动 ⠿ / 选择框）：先于节点点选
    const cardCtl = nodeControlAt(gx, gy);
    if (cardCtl) {
      if (cardCtl.type === 'grip') startNodeDrag(cardCtl.ns, gy);
      else toggleNodeSelection(cardCtl.ns);
      return;
    }
    // 列头「全选框」：全选 / 清空该列（多选模式）
    const selBtn = colSelAt(gx, gy);
    if (selBtn) {
      toggleColumnSelection(selBtn.ci);
      return;
    }
    // 列头「筛选」漏斗优先：打开 / 收起该列的节点多选面板
    const cfBtn = colFilterAt(gx, gy);
    if (cfBtn) {
      openColFilter(cfBtn.ci);
      return;
    }
    // 列头「新增 / 导入 / 导出」按钮优先：只触发列操作，不穿透到画布空白
    const colBtn = colHeadButtonAt(gx, gy);
    if (colBtn) {
      handleColumnAction(colBtn.action, colBtn.ci);
      return;
    }
    // 空列占位「新增」：与列头「新增」同一条动作链路
    const emptyBtn = colEmptyAddAt(gx, gy);
    if (emptyBtn) {
      handleColumnAction('add', emptyBtn.ci);
      return;
    }
    // 操作栏优先：点在快捷图标上只触发图标动作，不冒泡/穿透到下层卡片或空白区
    const icon = iconAt(gx, gy);
    if (icon) {
      handleNodeAction(icon.action, S.hoveredKey);
      return;
    }
    // 源端口优先于节点点选：按住端口拉出连线，松手连到目标节点
    const ns = pickNode(gx, gy);
    if (ns) {
      // 按下节点：先只记一笔「可能是拖动画布」；**不立即 beginPan**，
      // 指针移动超过阈值才真正平移，松手时没移动就当作点击选中（避免轻微抖动变成拖动）
      const canPan = S.OPTIONS.dragEnabled || S.CTRL.layoutMode === 'list' || S.CTRL.viewMode === 'actual';
      if (canPan) {
        S.nodePress = { key: ns.key, x: e.clientX, y: e.clientY, moved: false };
      } else {
        selectNode(ns.key);
      }
      return;
    }
    // 连线中点的红 ✕：打开「取消关联」二次确认弹窗（不改变当前选中/高亮）
    const hitWire = wireHitAt(gx, gy);
    if (hitWire) {
      const b = wireButtonOf(hitWire);
      if (b && Math.hypot(gx - b.x, gy - b.y) <= b.r) {
        openWireDeleteModal(b);
        return;
      }
    }
    // 点击节点/图标之外的空白区：**先不清除高亮** —— 只有「按下后没拖动就松手」才算点击空白，
    // 拖动 / 平移画布时保持当前高亮（行为见 window pointerup）
    S.blankPress = { x: e.clientX, y: e.clientY, moved: false };
    // 拖动关闭时：只保留节点点选，不响应平移 / 列拖动
    // （全量展开 / 原始尺寸视图例外：拖动 = 平移画布，否则超出画板的内容看不到）
    const panMode = S.CTRL.layoutMode === 'list' || S.CTRL.viewMode === 'actual';
    if (!S.OPTIONS.dragEnabled && !panMode) return;
    const ci = colAt(gx, gy); // 全量展开：colAt 恒为 -1 → 直接走 beginPan
    // 单组静态列（内容不足一屏）不允许拖动滚动，否则会被拖离居中位置
    if (ci >= 0 && COLS[ci].loop !== false) {
      S.dragCi = ci;
      COLS[ci].drag = true;
      COLS[ci].offAnim = null; // 拖动接管滚动，取消按钮缓动
      COLS[ci]._dy = e.clientY;
      COLS[ci]._doff = COLS[ci].off;
      return;
    }
    beginPan(e); // 空白处拖=平移整图
  });
  on(window, 'pointermove', e => {
    S.needFrame = true;
    S.inputFrame = true;
    if (S.wireDrag) {
      updateWireDrag(e);
      return;
    }
    // 在节点上按下后拖动超过阈值 = 平移画布（不再当点击）；此时才真正开始平移
    if (S.nodePress && !S.nodePress.moved) {
      if (Math.hypot(e.clientX - S.nodePress.x, e.clientY - S.nodePress.y) > 4) {
        S.nodePress.moved = true;
        if (!S.panDrag) beginPan(e);
      }
    }
    // 空白处按下后拖动 = 平移画布：标记为拖动，松手时不再当作「点击空白」清除高亮
    if (S.blankPress && !S.blankPress.moved) {
      if (Math.hypot(e.clientX - S.blankPress.x, e.clientY - S.blankPress.y) > 4) S.blankPress.moved = true;
    }
    if (S.panDrag) {
      const fs = S.searchFit || 1;
      S.panX = S.panPX + (e.clientX - S.panSX) / (S.pv.s * fs);
      S.panY = S.panPY + (e.clientY - S.panSY) / (S.pv.s * fs);
      return;
    }
    if (S.dragCi >= 0) {
      const c = COLS[S.dragCi];
      c.off = c._doff + ((c._dy - e.clientY) * 1.2) / (S.Z * (S.searchFit || 1));
      clampColumnOff(c);
      if (S.CTRL.contentMode === 'bounce' && c.off !== c._doff) c.dir = c.off > c._doff ? 1 : -1;
      c.manualUntil = performance.now() + 1600;
    }
  });
  on(window, 'pointerup', () => {
    S.needFrame = true;
    const wasPan = S.panDrag;
    // 节点上按下且没拖动 → 视为点击选中
    if (S.nodePress) {
      if (!S.nodePress.moved) selectNode(S.nodePress.key);
      S.nodePress = null;
    }
    // 空白处按下且没拖动 → 点击空白：取消高亮并关闭抽屉；拖动过则保持高亮
    if (S.blankPress) {
      if (!S.blankPress.moved) clearSelection();
      S.blankPress = null;
    }
    if (S.wireDrag) finishWireDrag();
    if (S.dragNode) {
      const res = endNodeDrag();
      if (res && S.ACTIONS.onNodeReorder) S.ACTIONS.onNodeReorder(res);
      canvas.style.cursor = '';
    }
    if (S.dragCi >= 0) COLS[S.dragCi].drag = false;
    S.dragCi = -1;
    S.panDrag = false;
    canvas.style.cursor = '';
    if (wasPan) scheduleViewNotify(); // 平移结束：交给页面保存视图（如产业画布 overlay）
  });
  on(window, 'keydown', e => {
    if (e.code === 'Space') {
      const t = ((document.activeElement && document.activeElement.tagName) || '').toUpperCase();
      if (t !== 'INPUT' && t !== 'TEXTAREA') {
        S.spaceDown = true;
        e.preventDefault();
      }
    }
  });
  on(window, 'keyup', e => {
    if (e.code === 'Space') S.spaceDown = false;
  });
  on(window, 'blur', () => {
    S.spaceDown = false;
    S.panDrag = false;
    S.wireDrag = null;
    S.nodePress = null;
    S.blankPress = null;
    canvas.style.cursor = '';
  });
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      S.needFrame = true;
      S.interactUntil = performance.now() + 220; // 高 DPI 交互期降分辨率
      closeColFilter(); // 滚轮 = 视图/列滚动，收起筛选面板
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      // Ctrl / Cmd + 滚轮 = 缩放（任何模式、以光标为锚）
      if (e.ctrlKey || e.metaKey) {
        if (S.OPTIONS.zoomEnabled) {
          applyZoom(S.Z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), mx, my);
          scheduleViewNotify();
        }
        return;
      }
      // 全量展开 + 专注：colAt 恒为 -1，但关联列表可能超出一屏 —— 鼠标悬在关联节点上时
      // 滚轮优先滚动该列的专注列表（否则后面的关联节点永远看不到）
      if (S.hasSelection && S.CTRL.highlightFocus && S.CTRL.layoutMode === 'list') {
        let fci = S.hoveredKey ? colOfKey(S.hoveredKey) : -1;
        if (fci < 0) {
          // 没有悬停节点：按指针 x 找最近的列（阈值约 18% 画板宽）
          const wx = toWorldX(mx);
          let bd = S.BR.width * 0.18;
          for (let i = 0; i < COLS.length; i += 1) {
            if (S.hiddenCols.has(i)) continue;
            const d = Math.abs(wx - (S.BR.left + S.ARC_CX[i] * S.BR.width));
            if (d < bd) {
              bd = d;
              fci = i;
            }
          }
        }
        const fc = fci >= 0 ? COLS[fci] : null;
        if (fc && (fc.focusMaxOff || 0) > 0) {
          fc.offAnim = null;
          fc.off = Math.max(0, Math.min(fc.focusMaxOff, fc.off + (e.deltaY * 0.55) / S.Z));
          fc.manualUntil = performance.now() + 1600;
          return;
        }
      }
      /*
       * 固定高度：鼠标位于某列的实际内容带上时，滚轮**优先滚动该列**
       * （手势约定：列区域滚轮 = 上下滚动该列）。只在列确实可滚时接管，
       * 内容不足一屏 / 指针不在列上则继续走下面的缩放 / 平移。
       * 该分支放在 wheelZoom 之前：开了「滚轮缩放」时，悬停在列上依然滚列，空白处才缩放。
       */
      if (S.CTRL.layoutMode !== 'list' && (S.OPTIONS.wheelEnabled || S.OPTIONS.dragEnabled)) {
        const ci = colAt(toWorldX(mx), toWorldY(my));
        if (ci >= 0) {
          const c = COLS[ci];
          // 专注高亮：关联节点排成紧凑列表，c.off 控制该列表滚动；静态列在专注溢出时也允许滚
          const focusActive = S.hasSelection && !!S.CTRL.highlightFocus;
          const focusMax = focusActive ? (c.focusMaxOff || 0) : 0;
          if (c.loop !== false || focusMax > 0) {
            c.offAnim = null; // 滚轮接管，取消按钮缓动
            c.off += (e.deltaY * 0.55) / S.Z;
            if (focusActive) c.off = Math.max(0, Math.min(focusMax, c.off));
            else clampColumnOff(c);
            if (S.CTRL.contentMode === 'bounce') c.dir = e.deltaY > 0 ? 1 : -1;
            c.manualUntil = performance.now() + 1600;
            return;
          }
        }
      }
      // 设置 wheelZoom 后直接滚轮即缩放；但全量展开下普通滚轮改为滚动图谱（见下）
      if (S.CTRL.wheelZoom && S.CTRL.layoutMode !== 'list') {
        if (S.OPTIONS.zoomEnabled) {
          applyZoom(S.Z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), mx, my);
          scheduleViewNotify();
        }
        return;
      } // 缩放开关关闭时忽略
      if (!S.OPTIONS.wheelEnabled && !S.OPTIONS.dragEnabled) return; // 纯展示：滚轮不滚动内容
      // 全量展开：普通滚轮 = 上下滚动图谱（平移画布）；缩放只走 Ctrl + 滚轮
      if (S.CTRL.layoutMode === 'list') {
        S.viewTouched = true;
        S.zoomAnim = null;
        S.panAnim = null;
        S.panY -= (e.deltaY * 0.9) / (S.pv.s * (S.searchFit || 1));
        scheduleViewNotify();
      }
    },
    { passive: false }
  );
}

/* ---------- 导出 / 导入（JSON，仅本页演示） ---------- */

/** 导出当前三列数据（列头名 / 类型 / 速度 / 节点），文件名 relation-graph.json */
/** 图谱全屏：页面顶部与舞台右下角共用同一个入口 */
export function toggleFullscreen() {
  // 图谱全屏：只把图谱根节点（.radial-graph）全屏，不是整页全屏
  const doc = document;
  const root = (S.boardEl && S.boardEl.closest && S.boardEl.closest('.radial-graph')) || S.boardEl || doc.documentElement;
  const current = doc.fullscreenElement || doc.webkitFullscreenElement;
  if (!current) {
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (req) {
      const p = req.call(root);
      if (p && p.catch) p.catch(() => {});
    }
    return;
  }
  const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
  if (exit) {
    const p = exit.call(doc);
    if (p && p.catch) p.catch(() => {});
  }
}

export function exportGraphJson() {
  const columns = COLS.map(c => ({ id: c.id, name: c.name, type: c.type, speed: c.speed, loop: c.loop, cardWidth: c.cardWidth }));
  const nodes = [];
  for (let ci = 0; ci < COLS.length; ci += 1) {
    const c = COLS[ci];
    const items = Array.isArray(c.items) ? c.items : [];
    const colRef = c.id != null ? c.id : ci;
    for (let ii = 0; ii < items.length; ii += 1) {
      const node = items[ii];
      if (!node) continue;
      nodes.push(node.column == null && node.ci == null ? Object.assign({}, node, { column: colRef }) : node);
    }
  }
  const links = (S.links || []).map(l => ({ from: l.from, to: l.to, dir: l.dir, kind: l.kind }));
  const data = { exportedAt: new Date().toISOString(), columns, nodes, links };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'relation-graph.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('已导出当前图谱数据（JSON）');
}

/** 校验并标准化导入图谱：{ columns?, nodes, links }。旧 {cols} 格式不再支持。 */
function normalizeImportedGraph(parsed) {
  if (parsed && Array.isArray(parsed.cols)) {
    throw new Error('旧格式（{ cols }）已不再支持，请使用 { nodes, links }');
  }
  if (!parsed || !Array.isArray(parsed.nodes) || !parsed.nodes.length) {
    throw new Error('数据格式不符：需要 { nodes, links }');
  }
  return {
    columns: Array.isArray(parsed.columns) ? parsed.columns : undefined,
    nodes: parsed.nodes,
    links: Array.isArray(parsed.links) ? parsed.links : []
  };
}

/** 读取导入文件并交给页面（Vue 通过 onGraphImport 更新 graphData） */
function importGraphFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      let parsed = JSON.parse(String(reader.result || ''));
      if (parsed && Array.isArray(parsed.cols)) {
        throw new Error('旧格式（{ cols }）已不再支持，请使用 { nodes, links }');
      }
      if (Array.isArray(parsed)) {
        // 裸数组：元素带 items 说明是旧的列数组，拒绝；否则当作 nodes 列表
        if (parsed.length && parsed[0] && Array.isArray(parsed[0].items)) {
          throw new Error('旧格式（列数组）已不再支持，请使用 { nodes, links }');
        }
        parsed = { nodes: parsed };
      }
      const graph = normalizeImportedGraph(parsed);
      if (S.ACTIONS.onGraphImport) S.ACTIONS.onGraphImport(graph);
      else toast('导入已解析，但当前页面未接入数据更新');
    } catch (err) {
      toast('导入失败：' + ((err && err.message) || err));
    }
  };
  reader.onerror = () => toast('导入失败：读取文件出错');
  reader.readAsText(file, 'utf-8');
}

export function pickGraphFile() {
  // 页面接管导入（自定义导入窗口）：存在 onImportRequest 时不再弹默认文件选择器
  if (S.ACTIONS && typeof S.ACTIONS.onImportRequest === 'function') {
    S.ACTIONS.onImportRequest();
    return;
  }
  let inp = $('#graphImportInput');
  if (!inp) {
    inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.id = 'graphImportInput';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (f) importGraphFile(f);
      inp.value = '';
    };
  }
  inp.click();
}

/* ---------- 工具栏 / 设置弹窗 ---------- */

function bindClick(selector, fn) {
  const el = $(selector);
  if (el) el.onclick = fn;
}

function bindInput(selector, fn) {
  const el = $(selector);
  if (el) el.oninput = fn;
}

export function updatePlayBtn() {
  const b = $('#btnPlay');
  if (!b) return;
  b.classList.toggle('on', !S.globalPause);
  b.querySelector('.ic').textContent = S.globalPause ? '▶' : '⏸';
  b.querySelector('span:last-child').textContent = S.globalPause ? DISPLAY_TEXTS.controls.resume : DISPLAY_TEXTS.controls.pause;
}

/** 背景标识切换：光环 / 官网白色校徽 / 隐藏。 */
export function applyBgMode() {
  const rings = document.querySelector('.stage>.rings');
  const crest = document.querySelector('.stage>.crest');
  if (rings) rings.classList.toggle('off', S.CTRL.bgMode !== 'rings');
  if (crest) crest.classList.toggle('off', S.CTRL.bgMode !== 'crest');
}

/**
 * 三列轨道 = 无时：显示「节点对齐」，隐藏失效的「节点间距（贴合轨道）」；
 * 其余轨道模式反过来。由轨道样式按钮切换时调用。
 */
export function applyNodeAlignBox() {
  const noTrack = S.CTRL.colTrackMode === 'none';
  const alignBox = $('#nodeAlignBox');
  const gapBox = $('#nodeGapBox');
  if (alignBox) alignBox.style.display = noTrack ? '' : 'none';
  if (gapBox) gapBox.style.display = noTrack ? 'none' : '';
}

/**
 * 图谱模式：
 * - `fixed`：固定高度（默认）——列内按画板高度排布，放不下时列内滚动 / 循环；
 * - `list`：全量展开——所有节点从列头下方依次罗列，不滚动、不按端点淡出隐藏，
 *   内容超出画板时拖动画布（平移）查看全部。
 * 切换后重建几何 / 节点并复位缩放与平移。
 */
/**
 * 固定高度模式：每列一组「上滑 / 下滑」按钮（DOM 由引擎按当前可见列生成）。
 * 只在 fixed 模式显示；list 模式靠拖动画布。
 */
function syncScrollCtrl() {
  const box = $('#scrollCtrl');
  if (!box) return;
  // 设置里选了「不显示（不占位）」或全量展开模式：整组按钮隐藏，不留任何占位
  if (S.CTRL.layoutMode === 'list' || S.CTRL.scrollBtnVisible === false) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  box.innerHTML = '';
  let rows = 0;
  COLS.forEach((c, ci) => {
    if (S.hiddenCols.has(ci)) return;
    const canScroll = c.loop !== false;
    // 内容不足一屏、不滚动的列：默认不生成按钮；设置「无数据也显示」时生成但置灰禁用
    if (!canScroll && S.CTRL.scrollBtnShowStatic !== true) return;
    rows += 1;
    const row = document.createElement('div');
    row.className = 'scc-row';
    row.dataset.ci = String(ci);
    if (S.CTRL.scrollBtnShowName !== false) {
      const name = document.createElement('span');
      name.className = 'scc-name';
      name.textContent = c.name || '第' + (ci + 1) + '列';
      row.appendChild(name);
    }
    const mk = (label, tip, dir) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scc-btn';
      btn.textContent = label;
      if (canScroll) {
        btn.title = tip;
        btn.onclick = () => nudgeColumn(ci, dir);
      } else {
        btn.disabled = true;
        btn.title = '本列内容不足一屏，暂不可滚动';
      }
      return btn;
    };
    row.appendChild(mk('↑', '本列内容上滑（看下方节点）', 1));
    row.appendChild(mk('↓', '本列内容下滑（看上方节点）', -1));
    box.appendChild(row);
  });
  box.style.display = rows ? '' : 'none';
}

/**
 * 只滚动某一列：dir=+1 上滑（看下方）/ -1 下滑（看上方），暂停该列自动滚动 2.5s。
 * 平滑过渡：写入 c.offAnim，由 frameNodes 逐帧缓动（300ms easeOutCubic），不再瞬移。
 */
function nudgeColumn(ci, dir) {
  const c = COLS[ci];
  if (!c || S.hiddenCols.has(ci)) return;
  if (c.loop === false) return; // 内容不足一屏的静态列不滚
  const from = c.off || 0;
  let to = from + dir * 90 * S.K;
  // 来回模式夹到 [0,maxOff]；循环模式允许越过边界（渲染取模连续），结束时再规整
  if (S.CTRL.contentMode === 'bounce') to = Math.max(0, Math.min(bounceMaxOff(c), to));
  if (Math.abs(to - from) < 0.5) return; // 已在端点，点了不滚
  c.offAnim = { from, to, start: performance.now(), dur: 300 };
  if (S.CTRL.contentMode === 'bounce') c.dir = dir > 0 ? 1 : -1;
  c.manualUntil = performance.now() + 2500;
}

/**
 * 跟随每列的「上滑 / 下滑」按钮定位：放在各列正下方（列头/卡片带中心对齐），
 * 随缩放 / 平移 / 布局动画每帧更新。
 */
export function positionScrollCtrls() {
  const box = $('#scrollCtrl');
  if (!box || box.style.display === 'none') return;
  const canvas = S.canvas;
  if (!canvas) return;
  const boxRect = box.getBoundingClientRect();
  const cvRect = canvas.getBoundingClientRect();
  const f = S.searchFit;
  const sc = viewS();
  const ox = viewX();
  const align = S.CTRL.scrollBtnAlign || 'center';
  const offset = S.CTRL.scrollBtnOffset || 0;
  box.querySelectorAll('.scc-row').forEach((row) => {
    const ci = +row.dataset.ci;
    const head = S.headRects[ci];
    const g = layerGeom(ci);
    // 列的范围（世界坐标）：有列头用列头胶囊，没有就退回弧线中点 ± Rx
    const leftX = head && head.w ? head.x : g.cx;
    const rightX = head && head.w ? head.x + head.w : g.cx + g.Rx * 2;
    let anchorX = (leftX + rightX) / 2;
    let tx = '-50%';
    if (align === 'left') {
      anchorX = leftX;
      tx = '0';
    } else if (align === 'right') {
      anchorX = rightX;
      tx = '-100%';
    }
    const screenX = f * (sc * anchorX + ox) + (align === 'custom' ? offset : 0);
    row.style.transform = 'translateX(' + tx + ')';
    row.style.left = (cvRect.left - boxRect.left + screenX) + 'px';
  });
}

/**
 * 当前可见列的实际范围（CSS px，相对画布左上角）：
 *   横向：从第一个可见列列头左缘到最后一个可见列列头右缘（= 所有列宽 + 列间距），
 *         并给出每列列头的中心 x（centers，用于页头 / 页尾条目与列头逐一对齐）；
 *   纵向：列头胶囊上沿 top 与列内容下沿 bottom（「跟随图谱」模式用，随平移 / 缩放移动）。
 * 没有列头时横向退回弧线中点 ± Rx。
 */
export function pageBarsBand() {
  if (!S.alive || !S.canvas) return null;
  const f = S.searchFit;
  const sc = f * viewS();
  const ox = f * viewX() + (1 - f) * (S.BR.left + S.BR.width / 2);
  const oy = f * (viewY() + contentOffsetY());
  let left = Infinity;
  let right = -Infinity;
  let contentBottom = -Infinity;
  const centers = [];
  for (let ci = 0; ci < COLS.length; ci += 1) {
    if (S.hiddenCols.has(ci)) continue;
    const head = S.headRects[ci];
    const g = layerGeom(ci);
    const leftX = head && head.w ? head.x : g.cx;
    const rightX = head && head.w ? head.x + head.w : g.cx + g.Rx * 2;
    const l = sc * leftX + ox;
    const r = sc * rightX + ox;
    if (l < left) left = l;
    if (r > right) right = r;
    centers.push((l + r) / 2);
    // 列内容纵向下沿：固定高度用**当前视图**的列内容带下沿（columnBandBottom，与
    // frameNodes 裁剪/渐隐同一口径）；全量展开沿弧段下缘（即全部节点末尾）。
    const c = COLS[ci];
    let bottomWorld;
    if (S.CTRL.layoutMode === 'list') {
      bottomWorld = g.cy + g.Ry * Math.sin(g.a1);
    } else {
      bottomWorld = columnBandBottom();
      if (c && S.CTRL.colHeightMode === 'custom' && +S.CTRL.colHeight > 0) {
        const fitScaleNow = (S.searchFit || 1) * viewS() || 1;
        bottomWorld = Math.min(bottomWorld,
          (S.BR.top || 0) + (c.contentTopPad || 0) + (+S.CTRL.colHeight) / fitScaleNow);
      }
    }
    if (bottomWorld > contentBottom) contentBottom = bottomWorld;
  }
  if (!Number.isFinite(left) || !Number.isFinite(right) || right < left) return null;
  return {
    left,
    width: right - left,
    centers,
    // 纵向跟随：列头胶囊上沿（与 rails.buildLabels / centerPanForZoom 同一取值 6K）
    top: sc * ((S.BR.top || 0) + 6 * S.K) + oy,
    bottom: Number.isFinite(contentBottom) ? sc * contentBottom + oy : null
  };
}

/**
 * 「列内容高度」只在固定高度模式生效：全量展开时置灰按钮 / 输入框并给出提示，
 * 避免点了没反应、误以为功能坏了。
 */
function syncColHeightAvailability() {
  const isList = S.CTRL.layoutMode === 'list';
  const wrap = $('#colHeightModes');
  if (wrap) {
    wrap.querySelectorAll('button').forEach((b) => {
      b.disabled = isList;
      const base = b.dataset.colh === 'custom'
        ? '固定列内容高度，取右侧输入值（屏幕 px）'
        : '列内容高度撑满当前图谱容器（按屏幕可视高度，随缩放自适应）';
      b.title = isList
        ? '仅「固定高度」模式生效（当前为全量展开：内容按全部节点自然铺开，无列高概念）'
        : base + '（仅固定高度模式生效）';
    });
  }
  const inp = $('#colHeight');
  if (inp) inp.disabled = isList || S.CTRL.colHeightMode !== 'custom';
}

/**
 * 设置联动：某个开关关闭 / 模式不匹配时，把不生效的子设置整体置灰（disabled），
 * 避免用户点了没反应。与「列内容高度（全量展开置灰）」「节点间距 / 节点对齐」同一套口径。
 *
 * 联动关系：
 *   全量展开顶部留白  ← 图谱模式 = 全量展开
 *   页头页尾（宽度/高度/对齐/偏移） ← 页头或页尾至少一个显示
 *   页头下移 / 页尾上移 ← 对应条带显示且有内容
 *   连线 配色/拉线配色/流光/箭头/端口/曲线 ← 连线显示
 *   列滚动按钮 显示范围/对齐/文案/偏移 ← 列滚动按钮显示
 *   动车运行/速度 ← 三列动车显示，或隐藏但停放在轨道上
 *   圆心动车 运行/速度 ← 圆心显示，或隐藏但停放在圆环上
 */
function syncLinkedStates() {
  const C = S.CTRL || {};
  const P = S.PAGEBARS || {};
  const btn = (sel, off) => document.querySelectorAll(sel).forEach((el) => { el.disabled = off; });
  const inp = (sel, off) => document.querySelectorAll(sel).forEach((el) => { el.disabled = off; });

  // 全量展开专属：顶部留白
  inp('#listTopPad', C.layoutMode !== 'list');

  // 页头页尾：宽度 / 高度 / 对齐 / 水平偏移随总开关；下移 / 上移随各自条带
  const barOn = C.pageHeaderVisible === true || C.pageFooterVisible === true;
  btn('#pageBarWidthModes button, #pageBarHeightModes button, #pageBarAlignModes button', !barOn);
  const w = $('#pageBarW');
  if (w) w.disabled = !barOn || C.pageBarWidthMode !== 'custom';
  const h = $('#pageBarH');
  if (h) h.disabled = !barOn || C.pageBarHeightMode !== 'custom';
  inp('#pageBarOffset', !barOn);
  const headOn = C.pageHeaderVisible === true && !!(P.header && P.header.length);
  const footOn = C.pageFooterVisible === true && !!(P.footer && P.footer.length);
  inp('#pageHeaderOffset', !headOn);
  inp('#pageFooterOffset', !footOn);

  // 连线：总开关关闭 → 子项全部置灰
  const wireOff = C.wireVisible === false;
  btn('#wireColorModes button, #wireDragColorModes button, #wireFlowModes button, #wireArrowModes button, #portDisplayModes button', wireOff);
  inp('#wireC1X, #wireC1Y, #wireC2X, #wireC2Y', wireOff);

  // 列滚动按钮：整组隐藏（不占位）→ 子项置灰
  const sbOff = C.scrollBtnVisible === false;
  btn('#scrollBtnStaticModes button, #scrollBtnAlignModes button, #scrollBtnNameModes button', sbOff);
  inp('#scrollBtnOffset', sbOff);

  // 动车：隐藏且停放 = 不显示 → 运行方式 / 速度无处生效
  const colTrainOff = !C.colTrainsVisible && C.trainPark === 'none';
  btn('#trainModes button', colTrainOff);
  inp('#trainSpeed', colTrainOff);
  const coreTrainOff = !C.coreTrainVisible && C.coreTrainPark === 'none';
  btn('#coreModes button', coreTrainOff);
  inp('#coreSpeed', coreTrainOff);

  /*
   * 联动分组视觉：依赖不满足时整组变灰（.ctrl-sub.is-off）+ 显示依赖说明（.ctrl-dep）——
   * 让用户能直接看出「这些设置属于上面的开关 / 仅某模式生效」，而不只是点了没反应。
   */
  const dep = (key, off) => {
    document.querySelectorAll('[data-dep="' + key + '"]').forEach((el) => el.classList.toggle('is-off', off));
  };
  dep('fixedmode', C.layoutMode === 'list');   // 列内容高度：仅固定高度
  dep('listmode', C.layoutMode !== 'list');    // 顶部留白：仅全量展开
  dep('pagebar', !barOn);                      // 页头页尾子项：随总开关
  dep('wire', wireOff);                        // 连线子项：随连线显示
  dep('scrollbtn', sbOff);                     // 列滚动按钮子项：随按钮显示
  dep('coltrain', colTrainOff);                // 动车运行 / 速度：需显示或停放
  dep('coretrain', coreTrainOff);              // 圆心运行 / 速度：需显示或停放
}

function applyLayoutMode(mode) {
  S.CTRL.layoutMode = mode === 'list' ? 'list' : 'fixed';
  syncColHeightAvailability();
  syncLinkedStates();
  COLS.forEach(c => {
    c.drag = false;
    c.offAnim = null;
    c.off = 0;
  });
  S.dragCi = -1;
  S.panDrag = false;
  S.wireDrag = null;
  S.hoverWire = '';
  measureListContent(); // 先量内容总高，geometry 的弧线纵向范围按它放大
  buildLabels();
  buildNodes();
  fitColsZoom(); // 复位缩放 / 平移：从列头处开始往下拖
  syncScrollCtrl();
  S.focusSig = '';
  S.focusLayout = new Map();
}

/** 绑定所有控件；窗口 resize / 全屏变化由引擎入口绑定。 */
/* ---------- 搜索联想面板（输入 → 搜索中 → 结果列表 → 点击定位） ---------- */

let searchTimer = 0;

/** 列类型标签：直接用实际列头名（如 实际列头名）。 */
function searchTypeLabel(ci) {
  return (COLS[ci] && COLS[ci].name) || DISPLAY_TEXTS.search.typeFallback;
}

/** HTML 转义（避免数据里的尖括号破坏结果列表）。 */
function escHtml(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 关键词高亮：命中部分包 <mark>（蓝色），其余保持深色。 */
function highlightText(text, q) {
  if (!q) return escHtml(text);
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    out += escHtml(text.slice(last, m.index)) + '<mark>' + escHtml(m[0]) + '</mark>';
    last = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  return out + escHtml(text.slice(last));
}

/** 按当前搜索匹配模式判断节点是否命中：name = 只看名称，all = 全字段。 */
/** 全字段搜索文本：首次搜索时缓存（WeakMap，不污染数据 / 导出），10w 节点重复搜索不再反复重建。 */
const SEARCH_TEXT_CACHE = new WeakMap();
function searchTextOf(item) {
  if (item == null || typeof item !== 'object') return String(item || '');
  let text = SEARCH_TEXT_CACHE.get(item);
  if (text == null) {
    // 只拼「可展示给用户」的字段：名称 / 卡片预览 / 有中文名映射的原始字段。
    // 不把整条数据 JSON 进去：id、icon、theme 等内部字段不该参与命中，
    // 否则会出现「命中了但结果行什么都展示不出来」的条目。
    const parts = [];
    const add = (v) => {
      if (v != null && v !== '') parts.push(String(v));
    };
    add(item.name);
    add(item.fullName);
    add(item.sub);
    add(item.meta);
    add(item.badge);
    collectLabeledStrings(item.raw, add);
    text = parts.join('\n');
    SEARCH_TEXT_CACHE.set(item, text);
  }
  return text;
}

/** 递归收集原始数据里**有中文展示名**的字符串字段（未映射的英文键 / 内部字段直接跳过）。 */
function collectLabeledStrings(raw, add) {
  if (!raw || typeof raw !== 'object') return;
  if (Array.isArray(raw)) {
    raw.forEach(v => collectLabeledStrings(v, add));
    return;
  }
  Object.keys(raw).forEach((k) => {
    const v = raw[k];
    if (typeof v === 'string') {
      if (SEARCH_FIELD_LABELS[k]) add(v);
    } else if (v && typeof v === 'object') {
      collectLabeledStrings(v, add);
    }
  });
}

function matchSearchItem(item, q) {
  if (!q) return false;
  if (S.CTRL.searchMatch === 'name') {
    const name = (item && (item.fullName || item.name)) || '';
    return String(name).includes(q);
  }
  return searchTextOf(item).includes(q);
}

/** 重算画布搜索命中集合（hitKeys）。 */
function computeSearchHits(q) {
  S.needFrame = true;
  S.hitKeys = new Set();
  if (!q) return;
  for (const ns of S.nodeSprites) {
    if (ns.core) continue;
    if (matchSearchItem(COLS[ns.ci].items[ns.ii], q)) S.hitKeys.add(ns.key);
  }
}

const SEARCH_FIELD_LABELS = DISPLAY_TEXTS.fields;

/** 截取关键词前后一小段，避免长文本把结果行撑满。 */
function snippetAround(text, q, radius) {
  const i = text.indexOf(q);
  if (i < 0) return text.length > radius * 2 ? text.slice(0, radius * 2) + '…' : text;
  const start = Math.max(0, i - radius);
  const end = Math.min(text.length, i + q.length + radius);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

/** 递归扫描 raw 里的字符串字段，命中关键词时用**中文字段名**收集（数组也会展开）。
 *  没有中文名映射的键（id / icon / theme 等内部字段）不展示，避免把实现细节暴露给用户。 */
function collectRawMatches(raw, q, push) {
  if (!raw || typeof raw !== 'object') return;
  if (Array.isArray(raw)) {
    raw.forEach(v => collectRawMatches(v, q, push));
    return;
  }
  Object.keys(raw).forEach(k => {
    const v = raw[k];
    const label = SEARCH_FIELD_LABELS[k];
    if (typeof v === 'string') {
      if (label) push(label, v);
    } else if (v && typeof v === 'object') {
      collectRawMatches(v, q, push);
    }
  });
}

/**
 * 全字段模式：找出**名称之外**命中关键词的字段，返回 [{ label, snippet }]（最多 3 条），
 * 每条都是「中文字段名 + 命中值附近的一小段文本」，绝不输出整条 JSON。
 * - 结果名称本身含关键词：名称已高亮，不再重复显示「名称/企业名称：…」等字段行；
 * - 名称没命中、但其他字段命中：显示命中字段（如「企业简介：…华为…」「所属学院：…」）；
 * - 原始数据优先（字段名准确）；原始数据无命中时，再用卡片预览字段（sub/meta/badge）兜底，
 *   避免「描述：…」与「产业简介：…」这类同源重复。
 */
function matchSnippets(item, q) {
  const nameText = String(item.fullName || item.name || '');
  if (nameText.indexOf(q) >= 0) return []; // 名称已命中，直接靠名称高亮
  const out = [];
  const seen = new Set();
  const push = (label, value) => {
    const text = value == null ? '' : String(value);
    if (!text || text.indexOf(q) < 0) return;
    if (seen.has(text)) return;
    seen.add(text);
    out.push({ label, snippet: snippetAround(text, q, 24) });
  };
  collectRawMatches(item.raw, q, push);
  if (!out.length) ['sub', 'meta', 'badge'].forEach(k => push(SEARCH_FIELD_LABELS[k] || k, item[k]));
  return out.slice(0, 3);
}

function hideSearchPanel() {
  const panel = $('#searchPanel');
  if (panel) panel.classList.remove('show');
  clearTimeout(searchTimer);
}

/** 立即弹出面板并显示「搜索中…」，防抖 300ms 后切换为结果列表。 */
function renderSearchResults(q) {
  const panel = $('#searchPanel');
  const loading = $('#searchLoading');
  const list = $('#searchResults');
  const empty = $('#searchEmpty');
  if (!panel || !loading || !list || !empty) return;
  panel.classList.add('show');
  loading.style.display = 'flex';
  list.innerHTML = '';
  empty.style.display = 'none';
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const input = $('#search');
    const kw = ((input && input.value) || '').trim();
    if (!kw) {
      hideSearchPanel();
      return;
    }
    const results = [];
    COLS.forEach((c, ci) => {
      (c.items || []).forEach((item, ii) => {
        if (!matchSearchItem(item, kw)) return;
        results.push({ key: 'c' + ci + 'i' + ii, ci, item, name: (item && (item.fullName || item.name)) || '' });
      });
    });
    loading.style.display = 'none';
    if (!results.length) {
      empty.style.display = 'block';
      return;
    }
    list.innerHTML = results.slice(0, 50).map(r => {
      const hex = '#' + columnAt(S.THEME, r.ci).dot.toString(16).padStart(6, '0');
      // 全字段模式：列出名称之外命中的字段（如「企业简介：…华为…」）
      const extras = S.CTRL.searchMatch === 'all' ? matchSnippets(r.item || {}, kw) : [];
      // 「中文字段名：命中值」格式统一走 displayTexts.search.fieldHit
      const snippets = extras.map(s =>
        '<span class="search-snippet">' + DISPLAY_TEXTS.search.fieldHit(escHtml(s.label), highlightText(s.snippet, kw)) + '</span>'
      ).join('');
      return '<button type="button" class="search-item" data-key="' + r.key + '">' +
        '<span class="search-type" style="background:' + hex + '26;color:' + hex + '">' + escHtml(searchTypeLabel(r.ci)) + '</span>' +
        '<span class="search-main">' +
        '<span class="search-name">' + highlightText(r.name, kw) + '</span>' +
        snippets +
        '</span>' +
        '</button>';
    }).join('');
    list.querySelectorAll('.search-item').forEach(el => {
      el.onclick = () => focusSearchResult(el.dataset.key);
    });
  }, 300);
}

/** 点击结果：恢复被隐藏的列 → 滚动到该节点 → 选中并关闭面板。 */
function focusSearchResult(key) {
  const m = /^c(\d+)i(\d+)$/.exec(key || '');
  if (!m) return;
  const ci = +m[1];
  if (S.hiddenCols.has(ci)) {
    S.hiddenCols.delete(ci);
    buildRelations();
    refreshHighlight();
    buildLegend();
    applyLegendLayout();
    notifyColumnVisibility();
  }
  const col = COLS[ci];
  const sp = S.nodeSprites.find(n => n.key === key);
  if (col && sp && col.loop !== false) {
    if (S.CTRL.contentMode === 'bounce') {
      // 来回模式不取模：直接把目标节点滚到可视区中部，再夹到 [0,maxOff]
      col.off = Math.max(0, Math.min(bounceMaxOff(col), sp.baseY - S.BR.height / 2));
    } else {
      const cyc = Math.max(1, sp.cycH || col.groupH || 1);
      col.off = ((sp.baseY - S.BR.height / 2) % cyc + cyc) % cyc;
      normalizeOffset(col);
    }
    col.manualUntil = performance.now() + 2500;
  }
  const input = $('#search');
  if (input) input.value = '';
  S.hitKeys = new Set();
  hideSearchPanel();
  selectNode(key);
  centerNodeInViewport(key); // 聚焦模式：搜索结果点击后平滑居中（同节点重复点击也生效）
}

/* ---------- 节点宽度（设置）：每列独立控制，列数随数据动态变化 ---------- */

/** 列 id：优先用列自带的 id（重新拉数据后设置不丢），没有则退回列号（宽度 / 高度共用）。 */
function nodeSettingId(ci) {
  const c = COLS[ci] || {};
  return c.id != null && String(c.id) !== '' ? String(c.id) : 'ci' + ci;
}

/** 某列宽度设置：head（列头同宽）/ custom（输入值）；未设置过 = 默认宽 200。 */
function nodeWidthCfg(ci) {
  const c = COLS[ci] || {};
  const map = S.CTRL.nodeWidths || (S.CTRL.nodeWidths = {});
  const cfg = map[nodeSettingId(ci)];
  const base = baseCardWidth(c.type);
  const value = cfg && +cfg.value > 0 ? +cfg.value : base;
  return { mode: cfg && cfg.mode === 'head' ? 'head' : 'custom', value };
}

function nodeWidthRow(ci) {
  return document.querySelector('#nodeWidthBox .nw-row[data-ci="' + ci + '"]');
}

/** 把某一行的按钮高亮 / 输入框可用态 / 当前实际宽度刷新成最新状态（不重建 DOM，避免输入时丢焦点）。 */
function syncNodeWidthRow(ci, echoInput) {
  const row = nodeWidthRow(ci);
  if (!row) return;
  const cfg = nodeWidthCfg(ci);
  row.querySelectorAll('[data-nwmode]').forEach(b => b.classList.toggle('on', b.dataset.nwmode === cfg.mode));
  const inp = row.querySelector('.nw-input');
  if (inp) {
    inp.disabled = cfg.mode === 'head';
    if (echoInput) inp.value = String(Math.round(cfg.value));
  }
  const now = row.querySelector('.nw-now');
  if (now) now.textContent = String(Math.round(nodeCardWidth(ci)));
}

/** 应用某列宽度：只重烘该列纹理（卡片高度不变，滚动位置 / 节点不重建）。 */
function applyNodeWidth(ci) {
  rebuildColumnTextures(ci);
  S.focusSig = ''; // 专注布局按卡片宽度算 x，缓存作废、下一帧重建
  syncNodeWidthRow(ci, false);
}

const nwInputTimers = {};

/** 自定义宽度输入：逐字输入合并 120ms 重烘，失焦 / 回车立即生效并回显夹紧后的值。 */
function setNodeWidthInput(ci, raw, commit) {
  if (!isFinite(raw)) return;
  if (!commit && raw < NODE_W_MIN) return; // 还没输完整（如刚敲一个「3」）先不重烘
  const value = Math.min(NODE_W_MAX, Math.max(NODE_W_MIN, Math.round(raw)));
  const map = S.CTRL.nodeWidths || (S.CTRL.nodeWidths = {});
  map[nodeSettingId(ci)] = { mode: 'custom', value };
  clearTimeout(nwInputTimers[ci]); // 每列一个计时器：连改多列时互不取消
  if (commit) applyNodeWidth(ci);
  else nwInputTimers[ci] = setTimeout(() => applyNodeWidth(ci), 120);
  syncNodeWidthRow(ci, commit);
}

/** 切换某列宽度模式（列头同宽 / 自定义），保留上次输入的自定义值。 */
function setNodeWidthMode(ci, mode) {
  const cfg = nodeWidthCfg(ci);
  const map = S.CTRL.nodeWidths || (S.CTRL.nodeWidths = {});
  map[nodeSettingId(ci)] = { mode: mode === 'head' ? 'head' : 'custom', value: cfg.value };
  applyNodeWidth(ci);
  syncNodeWidthRow(ci, true);
}

/**
 * 重建设置里的「节点宽度」区：每列一行（列名 + 列头同宽/自定义 + 输入框 + 当前宽度）。
 * 列数动态，所以在启动 / setGraphData / 列头按钮显隐变化时重新生成。
 */
export function buildNodeWidthControls() {
  const box = $('#nodeWidthBox');
  if (!box) return;
  const T = DISPLAY_TEXTS.nodeWidth;
  box.innerHTML = '<div class="ctrl-cap"><b>' + T.caption + '</b><i>' + T.captionEn + '</i></div>' +
    (COLS.length
      ? COLS.map((c, ci) => {
        const cfg = nodeWidthCfg(ci);
        const dot = '#' + columnAt(S.THEME, ci).dot.toString(16).padStart(6, '0');
        return '<div class="nw-row" data-ci="' + ci + '">' +
          '<span class="nw-name" title="' + escapeHtml(c.name || '') + '"><i class="nw-dot" style="background:' + dot + '"></i>' +
            escapeHtml(c.name || DISPLAY_TEXTS.fallbacks.column(ci)) + '</span>' +
          '<span class="seg nw-seg">' +
            '<button type="button" data-nwmode="head" class="' + (cfg.mode === 'head' ? 'on' : '') + '" title="' + T.headTitle + '">' + T.head + '</button>' +
            '<button type="button" data-nwmode="custom" class="' + (cfg.mode === 'custom' ? 'on' : '') + '" title="' + T.customTitle + '">' + T.custom + '</button>' +
          '</span>' +
          '<input class="nw-input" type="number" min="' + NODE_W_MIN + '" max="' + NODE_W_MAX + '" step="1" value="' +
            Math.round(cfg.value) + '"' + (cfg.mode === 'head' ? ' disabled' : '') + ' title="' + T.inputTitle + '">' +
          '<b class="nw-now" title="' + T.nowTitle + '">' + Math.round(nodeCardWidth(ci)) + '</b>' +
        '</div>';
      }).join('')
      : '<span class="nw-empty">' + T.empty + '</span>');
  box.querySelectorAll('.nw-row').forEach(row => {
    const ci = +row.dataset.ci;
    row.querySelectorAll('[data-nwmode]').forEach(btn => {
      btn.onclick = () => setNodeWidthMode(ci, btn.dataset.nwmode);
    });
    const inp = row.querySelector('.nw-input');
    inp.oninput = () => setNodeWidthInput(ci, +inp.value, false);
    inp.onchange = () => {
      const v = +inp.value;
      if (inp.value === '' || !isFinite(v)) syncNodeWidthRow(ci, true);
      else setNodeWidthInput(ci, v, true);
    };
  });
}

/** 列头胶囊宽度可能变化后（列头按钮显隐），重烘「列头同宽」模式的列。 */
export function refreshHeadNodeWidths() {
  COLS.forEach((c, ci) => {
    if (nodeWidthCfg(ci).mode === 'head') rebuildColumnTextures(ci);
  });
}

/* ---------- 节点高度（设置）：每列独立，固定 / 自适应（带最小高度） ---------- */

/** 某列高度设置：fixed（固定高度）/ auto（内容撑开，value = 最小高度）；未设置 = 类型默认高。 */
function nodeHeightCfg(ci) {
  const c = COLS[ci] || {};
  const map = S.CTRL.nodeHeights || (S.CTRL.nodeHeights = {});
  const cfg = map[nodeSettingId(ci)];
  const base = baseCardHeight(c.type);
  const value = cfg && +cfg.value > 0 ? +cfg.value : base;
  return { mode: cfg && cfg.mode === 'fixed' ? 'fixed' : 'auto', value };
}

/** 该列当前实际高度：自适应时同列卡片可能不同 → 显示 min–max。 */
function columnHeightLabel(ci) {
  const c = COLS[ci];
  const items = (c && c.items) || [];
  if (!items.length) return String(Math.round(nodeCardHeight(ci, 0, null)));
  let lo = Infinity;
  let hi = -Infinity;
  items.forEach((it, ii) => {
    const h = Math.round(nodeCardHeight(ci, ii, it));
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  });
  return lo === hi ? String(lo) : lo + '–' + hi;
}

/** 刷新高度行（不重建 DOM，输入时不丢焦点）。 */
function syncNodeHeightRow(ci, echoInput) {
  const row = document.querySelector('#nodeHeightBox .nw-row[data-ci="' + ci + '"]');
  if (!row) return;
  const T = DISPLAY_TEXTS.nodeHeight;
  const cfg = nodeHeightCfg(ci);
  row.querySelectorAll('[data-nhmode]').forEach(b => b.classList.toggle('on', b.dataset.nhmode === cfg.mode));
  const inp = row.querySelector('.nw-input');
  if (inp) {
    if (echoInput) inp.value = String(Math.round(cfg.value));
    inp.title = cfg.mode === 'fixed' ? T.inputFixedTitle : T.inputAutoTitle;
  }
  const now = row.querySelector('.nw-now');
  if (now) now.textContent = columnHeightLabel(ci);
}

/** 应用某列高度：按新高度重烘纹理并重排节点。 */
function applyNodeHeight(ci) {
  rebuildColumnTextures(ci);
  if (S.CTRL.layoutMode === 'list') {
    // 全量展开：单列变高会改变内容总高 → 弧线几何和所有列的堆叠位置都要重算
    measureListContent();
    buildNodes();
    S.focusSig = '';
  } else {
    rebuildColumnNodes(ci); // 只重排该列，保留其它列 / 滚动位置
  }
  syncNodeHeightRow(ci, false);
  syncScrollCtrl(); // 列高变了：放得下（不滚）的列不再生成按钮
}

const nhInputTimers = {};

/** 高度 / 最小高度输入：逐字输入合并 120ms，失焦 / 回车立即生效并回显夹紧后的值。 */
function setNodeHeightInput(ci, raw, commit) {
  if (!isFinite(raw)) return;
  if (!commit && raw < NODE_H_MIN) return; // 还没输完整先不重排
  const value = Math.min(NODE_H_MAX, Math.max(NODE_H_MIN, Math.round(raw)));
  const map = S.CTRL.nodeHeights || (S.CTRL.nodeHeights = {});
  const cfg = nodeHeightCfg(ci);
  map[nodeSettingId(ci)] = { mode: cfg.mode, value };
  clearTimeout(nhInputTimers[ci]);
  if (commit) applyNodeHeight(ci);
  else nhInputTimers[ci] = setTimeout(() => applyNodeHeight(ci), 120);
  syncNodeHeightRow(ci, commit);
}

/** 切换某列高度模式（固定 / 自适应），保留输入框里的数值。 */
function setNodeHeightMode(ci, mode) {
  const cfg = nodeHeightCfg(ci);
  const map = S.CTRL.nodeHeights || (S.CTRL.nodeHeights = {});
  map[nodeSettingId(ci)] = { mode: mode === 'fixed' ? 'fixed' : 'auto', value: cfg.value };
  applyNodeHeight(ci);
  syncNodeHeightRow(ci, true);
}

/** 重建设置里的「节点高度」区：每列一行（列名 + 固定/自适应 + 输入 + 当前实际高度）。 */
export function buildNodeHeightControls() {
  const box = $('#nodeHeightBox');
  if (!box) return;
  const T = DISPLAY_TEXTS.nodeHeight;
  box.innerHTML = '<div class="ctrl-cap"><b>' + T.caption + '</b><i>' + T.captionEn + '</i></div>' +
    (COLS.length
      ? COLS.map((c, ci) => {
        const cfg = nodeHeightCfg(ci);
        const dot = '#' + columnAt(S.THEME, ci).dot.toString(16).padStart(6, '0');
        return '<div class="nw-row" data-ci="' + ci + '">' +
          '<span class="nw-name" title="' + escapeHtml(c.name || '') + '"><i class="nw-dot" style="background:' + dot + '"></i>' +
            escapeHtml(c.name || DISPLAY_TEXTS.fallbacks.column(ci)) + '</span>' +
          '<span class="seg nw-seg">' +
            '<button type="button" data-nhmode="fixed" class="' + (cfg.mode === 'fixed' ? 'on' : '') + '" title="' + T.fixedTitle + '">' + T.fixed + '</button>' +
            '<button type="button" data-nhmode="auto" class="' + (cfg.mode === 'auto' ? 'on' : '') + '" title="' + T.autoTitle + '">' + T.auto + '</button>' +
          '</span>' +
          '<input class="nw-input" type="number" min="' + NODE_H_MIN + '" max="' + NODE_H_MAX + '" step="1" value="' +
            Math.round(cfg.value) + '" title="' + (cfg.mode === 'fixed' ? T.inputFixedTitle : T.inputAutoTitle) + '">' +
          '<b class="nw-now" title="' + T.nowTitle + '">' + columnHeightLabel(ci) + '</b>' +
        '</div>';
      }).join('')
      : '<span class="nw-empty">' + T.empty + '</span>');
  box.querySelectorAll('.nw-row').forEach(row => {
    const ci = +row.dataset.ci;
    row.querySelectorAll('[data-nhmode]').forEach(btn => {
      btn.onclick = () => setNodeHeightMode(ci, btn.dataset.nhmode);
    });
    const inp = row.querySelector('.nw-input');
    inp.oninput = () => setNodeHeightInput(ci, +inp.value, false);
    inp.onchange = () => {
      const v = +inp.value;
      if (inp.value === '' || !isFinite(v)) syncNodeHeightRow(ci, true);
      else setNodeHeightInput(ci, v, true);
    };
  });
}

/* ---------- 鸟瞰图：全图缩略 + 当前视口框，点击 / 拖动导航 ---------- */

/** 鸟瞰图内容包围盒（世界坐标）：整块列布局 + 上下内容范围，四周留余量。 */
function birdBounds() {
  const fixed = S.CTRL.layoutMode !== 'list';
  // 固定高度：只取**当前可见窗口**的节点（frameNodes 本帧刚写过 sp）——所见即所得，
  // 不会把整列上千个滚动内容压成一条长线。窗口位置随滚动变化，所以不缓存。
  // 全量展开：按节点静态排布求包围盒（抽样，最多 2000 个），仅在数据 / 列 / 缩放变化时缓存。
  const list = fixed ? (S.visibleSprites || []) : S.nodeSprites;
  // 列位置（ARC_CX）也要进缓存 key：图例隐藏列后剩余列有 620ms 滑动动画，
  // 只用「隐藏列集合」做 key 会把动画开始瞬间的旧位置缓存下来 → 色块 / 视口框错位。
  const arcSig = S.ARC_CX.map(v => Math.round(v * 10000)).join(',');
  // 圆心区域（coreDisplay）显隐 / 尺寸也会改变包围盒（圆 + 校名框），必须进缓存 key
  const coreMode = S.CTRL.coreDisplay || 'both';
  const coreTb = coreMode === 'none' ? null : coreTitleBox();
  const coreSig = coreMode === 'none'
    ? 'none'
    : coreMode + '|' + Math.round(coreTrackRadius() * 1000) + '|' +
      Math.round(coreTb.w) + 'x' + Math.round(coreTb.h);
  const key = list.length + '|' + Math.round(S.K * 1000) + '|' + (S.CTRL.layoutMode || '') +
    '|' + Math.round(S.CONTENT_H || 0) + '|' + [...S.hiddenCols].sort().join(',') + '|' + arcSig +
    '|' + coreSig;
  if (!fixed && S.__birdBoundsKey === key && S.__birdBounds) return S.__birdBounds;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const step = fixed ? Math.max(1, Math.ceil(list.length / 2000)) : 1;
  for (let i = 0; i < list.length; i += step) {
    const ns = list[i];
    if (ns.core) continue;
    if (S.hiddenCols.has(ns.ci)) continue;
    const p = fixed ? liveBirdPos(ns) : nodeWorldPos(ns);
    if (!isFinite(p.x) || !isFinite(p.y)) continue;
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x + p.w > x1) x1 = p.x + p.w;
    if (p.y + p.h > y1) y1 = p.y + p.h;
  }
  /*
   * 圆心区域：不在列精灵里（ci=-1），必须单独并入包围盒。
   * 否则鸟瞰图会从首列开始映射，圆心（在首列左侧）被画到面板外 —— 表现为「看不到圆心」。
   */
  if (coreMode !== 'none' && coreTb) {
    const coreNs = S.nodeSprites[S.nodeSprites.length - 1];
    if (coreNs && coreNs.core) {
      const cp = nodeWorldPos(coreNs);
      const R = coreTrackRadius();
      if (coreMode !== 'title') {
        x0 = Math.min(x0, cp.x - R);
        x1 = Math.max(x1, cp.x + R);
        y0 = Math.min(y0, cp.y - R);
        y1 = Math.max(y1, cp.y + R);
      }
      if (coreMode !== 'circle') {
        const by = coreMode !== 'title' ? cp.y + R + 13 * coreTb.CS : cp.y - coreTb.h / 2;
        const cy = by + coreTb.h / 2;
        x0 = Math.min(x0, cp.x - coreTb.w / 2);
        x1 = Math.max(x1, cp.x + coreTb.w / 2);
        y0 = Math.min(y0, cy - coreTb.h / 2);
        y1 = Math.max(y1, cy + coreTb.h / 2);
      }
    }
  }
  const pad = 10 * S.K;
  // 顶部把列头区域也算进包围盒（列头不画，但视口框要能移动到这里，对应主画布顶部）
  const headWorld = S.CTRL.colHeadsVisible === false ? 0 : Math.max(0, contentTopY() - (S.BR.top || 0));
  if (x0 === Infinity || !(x1 > x0)) {
    return { x0: S.BR.left, y0: S.BR.top - pad, x1: S.BR.left + S.BR.width, y1: S.BR.bottom };
  }
  // 顶部至少到「画板顶 − pad」：保证列头能完整进入可视区（全量展开首行下移了 LIST_TOP_INSET，
  // 只按首行 − headWorld 会差一截，列头显示不全）
  const topY = Math.min(y0 - pad - headWorld, S.BR.top - pad);
  const bb = { x0: x0 - pad, y0: topY, x1: x1 + pad, y1: y1 + pad };
  if (!fixed) {
    S.__birdBoundsKey = key;
    S.__birdBounds = bb;
  }
  return bb;
}

/** 固定高度鸟瞰用：节点在当前窗口里的实时位置与尺寸（与 nodeWorldPos 的字段口径一致）。 */
function liveBirdPos(ns) {
  const sp = ns.sp;
  return {
    x: sp.x,
    y: sp.y,
    w: (ns.cardW || NW) * S.K,
    h: (ns.cardH || 30) * S.K
  };
}

/** 小地图内边距（绘制 / 命中共用，避免两套数字漂移）。 */
const BIRD_PAD = 4;

/** 当前可见的世界矩形：按实际渲染同一套变换反解（含搜索占位缩放 / 面板联动）。 */
function birdViewRect() {
  const x0 = toWorldX(0);
  const y0 = toWorldY(0);
  return {
    x: x0,
    y: y0,
    w: toWorldX(S.BR.width) - x0,
    h: toWorldY(S.BR.fullHeight || S.BR.height) - y0
  };
}

/**
 * 世界坐标 → 小地图像素的映射（绘制 / 视口框 / 命中共用同一套）。
 * 映射范围 = **节点实际包围盒**（`birdBounds`：只算可见列、静态排布）；
 * 横纵分别缩放铺满面板可用区（内容不留大块空白）；
 * 视口框与色块共用同一套 sX/sY：框宽/面板宽 = 可见世界宽/包围盒宽（逐轴成立），
 * 即「看到 1/5 就约占 1/5」。
 */
/**
 * 页头 / 页尾总览条的世界坐标纵向位置（画在画布内容里，与 pagebars.js 一致）：
 *   headerTop    页头条带顶边（列头胶囊上方）；
 *   footerTop    页尾条带顶边（列内容下沿之后；条带底边 = footerTop + hH）；
 *   没显示 / 没条目时对应项为 null。
 */
function pageBarWorldSpan() {
  const C = S.CTRL || {};
  const P = S.PAGEBARS || {};
  const hH = pageBarHeightK();
  const hGap = 6 * S.K;
  const headTop = (S.BR.top || 0) + 6 * S.K;
  const headerTop = C.pageHeaderVisible === true && P.header && P.header.length
    ? headTop - hGap - hH
    : null;
  let footerTop = null;
  if (C.pageFooterVisible === true && P.footer && P.footer.length) {
    let cb;
    if (C.layoutMode === 'list') {
      cb = (S.CONTENT_Y0 || 0) + (S.CONTENT_H || 0);
    } else {
      cb = (S.BR.top || 0) + (S.BR.height || 0);
      for (let ci = 0; ci < COLS.length; ci += 1) {
        const c = COLS[ci];
        if (!c || S.hiddenCols.has(ci) || !(+c.contentViewH > 0)) continue;
        cb = Math.max(cb, (S.BR.top || 0) + (c.contentTopPad || 0) + (+c.contentViewH));
      }
    }
    footerTop = cb + hGap;
  }
  return { hH, headerTop, footerTop };
}

function birdMap(cv, view) {
  const b = birdBounds();
  // 映射范围只取「节点内容包围盒 + 外边距」，**不并入视口、也不并入页头/页尾总览条**：
  // 页头 / 页尾贴着视口上下沿，世界位置随平移缩放变，若算进映射范围会让整张地图每帧抖动
  // （观感：页头页尾小地图里「一直在动」，视口框尺寸也被带偏）。小地图只表达图内容本身。
  const mx = Math.max(24, (b.x1 - b.x0) * 0.05);
  const my = Math.max(24, (b.y1 - b.y0) * 0.05);
  const x0 = b.x0 - mx;
  const y0 = b.y0 - my;
  const x1 = b.x1 + mx;
  const y1 = b.y1 + my;
  const rw = Math.max(1, x1 - x0);
  const rh = Math.max(1, y1 - y0);
  const availW = Math.max(1, cv.clientWidth - BIRD_PAD * 2);
  const availH = Math.max(1, cv.clientHeight - BIRD_PAD * 2);
  // 横纵分别铺满面板（不再等比）：压测这种「又高又窄」的内容等比映射后会缩成一条细线，
  // 视口框几乎看不见；逐轴铺满后内容占满小地图，框也清晰可拖。
  // 色块尺寸仍用 min(sX,sY) 保持卡片长宽比（见 drawBirdView 的 sBlock）。
  const sX = availW / rw;
  const sY = availH / rh;
  return {
    b,
    s: Math.min(sX, sY),
    sX,
    sY,
    ox: BIRD_PAD - x0 * sX,
    oy: BIRD_PAD - y0 * sY
  };
}

/** 视口框在小地图里的尺寸：与实际视口同一比例（逐轴）；最小 4px，最大不超过可用区。 */
function birdFrameSize(cv, view, sX, sY) {
  return {
    w: Math.max(4, view.w * sX),
    h: Math.max(4, view.h * sY)
  };
}

/** 夹值 —— 落点与视口框共用同一套夹法，避免两边各写一份。 */
function clampNum(v, lo, hi) {
  return Math.min(Math.max(v, lo), hi);
}

/** 小地图圆角矩形（列头色条用） */
function birdRoundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 绘制鸟瞰图（每帧在主循环里调用，仅在面板打开时）。 */
export function drawBirdView() {
  const cv = $('#birdCanvas');
  if (!cv || !cv.clientWidth || !S.BIRD.open) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(cv.clientWidth * dpr);
  const h = Math.round(cv.clientHeight * dpr);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
  const view = birdViewRect();
  const { b, sX, sY, ox, oy } = birdMap(cv, view);
  const X = v => v * sX + ox;
  const Y = v => v * sY + oy;
  // 色块尺寸用**同一个比例系数**（横纵取小者）：位置仍按横纵分别映射铺满面板，
  // 但每张卡片的宽高保持真实长宽比，不会因两轴比例不同被拉扁 / 拉高。
  const sBlock = Math.min(sX, sY);
  // 内容底框
  ctx.fillStyle = 'rgba(75,129,255,.05)';
  ctx.fillRect(X(b.x0), Y(b.y0), (b.x1 - b.x0) * sX, (b.y1 - b.y0) * sY);
  // 节点色块：
  //   全量展开 = 画全部节点（静态排布，不叠加滚动 offset），鸟瞰图看整体分布；
  //   固定高度 = 只画**当前可见窗口**的节点（实时位置），所见即所得 ——
  //   否则一列上千个滚动内容会被压成一条长线，与演示页观感不一致。
  // 数量多时抽样（上限 2000 个），与 logic-diagram 的 overview(limit) 一致。
  ctx.globalAlpha = 0.55;
  const coreMode = S.CTRL.coreDisplay || 'both';
  const fixed = S.CTRL.layoutMode !== 'list';
  const all = fixed ? (S.visibleSprites || []) : S.nodeSprites;
  const step = Math.max(1, Math.ceil(all.length / 2000));
  // 圆心精灵固定是 nodeSprites 最后一个（ci=-1，不参与抽样 / 不在 visibleSprites 里也照样画）
  const coreNs = (() => {
    const last = S.nodeSprites[S.nodeSprites.length - 1];
    return last && last.core ? last : null;
  })();
  const paintCore = (ns) => {
    const p = nodeWorldPos(ns);
    ctx.fillStyle = '#2f6fe4';
    const tb = coreTitleBox();
    const R = coreTrackRadius();
    if (coreMode !== 'title') {
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), Math.max(1, R * sBlock), 0, Math.PI * 2);
      ctx.fill();
    }
    if (coreMode !== 'circle') {
      const by = coreMode !== 'title' ? p.y + R + 13 * tb.CS : p.y - tb.h / 2;
      const cw = Math.max(1, tb.w * sBlock);
      const chh = Math.max(1, tb.h * sBlock);
      ctx.fillRect(X(p.x) - cw / 2, Y(by + tb.h / 2) - chh / 2, cw, chh);
    }
  };
  // 圆心区域按实际设置显示：both=圆+校名框 / circle=仅圆 / title=仅校名框 / none=整块不画
  if (coreNs && coreMode !== 'none') paintCore(coreNs);
  // 专注高亮时节点会被重排：鸟瞰图按**实际渲染位置**（posMap）画，
  // 非关联节点（不渲染）不画；非专注时沿用静态排布。
  const focusActive = S.hasSelection && !!S.CTRL.highlightFocus;
  for (let i = 0; i < all.length; i += step) {
    const ns = all[i];
    if (ns.core || S.hiddenCols.has(ns.ci)) continue;
    let p;
    if (fixed) {
      // 固定高度：直接读本帧渲染位置（visibleSprites 只含可见节点，专注高亮时也只含关联节点）
      p = liveBirdPos(ns);
    } else if (focusActive) {
      if (!S.activeKeys.has(ns.key)) continue;
      const live = S.posMap.get(ns.key);
      if (!live || !live.length) continue;
      p = live[0];
    } else {
      p = nodeWorldPos(ns);
    }
    ctx.fillStyle = '#' + columnAt(S.THEME, ns.ci).dot.toString(16).padStart(6, '0');
    // 以节点中心对齐、按真实比例绘制（宽高同系数 sBlock）
    const bw = Math.max(1, p.w * sBlock);
    const bh = Math.max(1, p.h * sBlock);
    ctx.fillRect(X(p.x + p.w / 2) - bw / 2, Y(p.y + p.h / 2) - bh / 2, bw, bh);
  }
  ctx.globalAlpha = 1;
  // 列头：鸟瞰图里也画出来，与节点色块区分开 —— 不透明圆角条 + 白色描边（节点是半透明色块）
  if (S.CTRL.colHeadsVisible !== false) {
    const headTop = (S.BR.top || 0) + 6 * S.K;
    const headLogH = S.CTRL.colHeadHeightMode === 'custom'
      ? Math.max(20, Math.min(120, +S.CTRL.colHeadHeight || 40))
      : ((S.THEME && S.THEME.head && S.THEME.head.capH) || 28);
    // 横向按 sX（与位置同一套映射）、纵向按 sY：列头是横跨整列的长条，
    // 全量展开时 sY 远小于 sX，用等比系数 sBlock 会把列头压成一个小点。
    const hh = Math.max(2, headLogH * S.K * sY);
    for (let ci = 0; ci < COLS.length; ci += 1) {
      if (S.hiddenCols.has(ci)) continue;
      const head = S.headRects[ci];
      if (!head || !head.w) continue;
      const bw = Math.max(3, head.w * sX);
      birdRoundRect(ctx, X(head.x + head.w / 2) - bw / 2, Y(headTop), bw, hh, Math.min(hh / 2, 3));
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#' + columnAt(S.THEME, ci).dot.toString(16).padStart(6, '0');
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 当前视口框：等比映射后**夹在小地图卡片内**（参考 logic-diagram 的 GraphOverview）。
  // 视口比内容大 / 被拖到内容外时框贴边、一直看得见；不按内容范围夹 ——
  // 那样框到边之后画面还会追着指针跑，观感是「框贴住了，内容还在动」。
  const fs = birdFrameSize(cv, view, sX, sY);
  /*
   * 框的尺寸 / 位置夹在小地图可用区内：导航只夹视口中心（保留半个视口的拖动余量），
   * 视口被拖到内容外时框会越过面板边缘 —— 这里贴边显示，保证边框永远在小地图里面。
   */
  const availW = Math.max(1, cv.clientWidth - BIRD_PAD * 2);
  const availH = Math.max(1, cv.clientHeight - BIRD_PAD * 2);
  fs.w = Math.min(fs.w, availW);
  fs.h = Math.min(fs.h, availH);
  const fx = clampNum(X(view.x), BIRD_PAD, BIRD_PAD + availW - fs.w);
  const fy = clampNum(Y(view.y), BIRD_PAD, BIRD_PAD + availH - fs.h);
  ctx.fillStyle = 'rgba(47,111,228,.10)';
  ctx.strokeStyle = 'rgba(47,111,228,.95)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(fx, fy, fs.w, fs.h);
  ctx.strokeRect(fx, fy, fs.w, fs.h);
  // 页头 / 页尾总览条：固定吸附在小地图内容区的顶 / 底边（不再跟实时世界坐标走），
  // 既始终可见、又不会随平移缩放「一直在动」；样式与主画布一致（浅蓝圆角条）。
  {
    const span = pageBarWorldSpan();
    const hasH = span.headerTop != null;
    const hasF = span.footerTop != null;
    if (hasH || hasF) {
      let bx0 = null;
      let bx1 = null;
      for (let ci = 0; ci < COLS.length; ci += 1) {
        if (S.hiddenCols.has(ci)) continue;
        const hd = S.headRects[ci];
        if (!hd || !hd.w) continue;
        if (bx0 == null || hd.x < bx0) bx0 = hd.x;
        if (bx1 == null || hd.x + hd.w > bx1) bx1 = hd.x + hd.w;
      }
      const x0m = bx0 != null ? X(bx0) : BIRD_PAD;
      const x1m = bx1 != null ? X(bx1) : cv.clientWidth - BIRD_PAD;
      const bw = Math.max(3, x1m - x0m);
      const bh = Math.max(4, Math.min(10, span.hH * sY));
      const cx = (x0m + x1m) / 2;
      const pill = (py) => {
        birdRoundRect(ctx, cx - bw / 2, py, bw, bh, bh / 2);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = 'rgba(216,230,255,.98)';
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(75,129,255,.7)';
        ctx.stroke();
      };
      if (hasH) pill(BIRD_PAD);
      if (hasF) pill(cv.clientHeight - BIRD_PAD - bh);
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * 小地图点击 / 拖动导航：视口框以指针为中心（框夹在面板内），
 * 再由框左上角反解「要让哪个世界点落到视口中心」——横纵都可控，只平移不缩放。
 * 入参是页面坐标（clientX / clientY）；画布 rect 在按下时缓存一次，避免每个 move 都强制布局。
 */
function birdNavigateNow(cx, cy) {
  const cv = $('#birdCanvas');
  if (!cv) return;
  const r = S.BIRD.rect || cv.getBoundingClientRect();
  const view = birdViewRect();
  const { sX, sY, ox, oy } = birdMap(cv, view);
  const fs = birdFrameSize(cv, view, sX, sY);
  // 视口框太大（几乎覆盖整张卡片）时不再夹取，按指针居中即可
  const maxLeft = Math.max(BIRD_PAD, cv.clientWidth - BIRD_PAD - fs.w);
  const maxTop = Math.max(BIRD_PAD, cv.clientHeight - BIRD_PAD - fs.h);
  const left = clampNum(cx - r.left - fs.w / 2, BIRD_PAD, maxLeft);
  const top = clampNum(cy - r.top - fs.h / 2, BIRD_PAD, maxTop);
  // 框左上角反解世界坐标 → 视口中心（横纵都跟随；缩放不变）
  let wx = (left - ox) / (sX || 1) + view.w / 2;
  let wy = (top - oy) / (sY || 1) + view.h / 2;
  /*
   * 只夹视口**中心点**（不把整个视口矩形锁死在内容包围盒内）：
   * 锁矩形时视口框会停在内容边缘、再也拖不过去，手感是「拖不动」；
   * 只夹中心则保留「越过内容边最多半个视口」的拖动余量，框能一直跟手，
   * 同时也不会把整个视口甩到空白的远处。
   */
  const bb = birdBounds();
  if (bb.x1 > bb.x0) wx = clampNum(wx, bb.x0, bb.x1);
  if (bb.y1 > bb.y0) wy = clampNum(wy, bb.y0, bb.y1);
  centerViewAtWorld(wx, wy);
  // 主循环每帧都会重画小地图（S.BIRD.open），这里不再同步重画，拖动更顺
  scheduleViewNotify();
}

/** 拖动事件按 rAF 合并：一帧只处理一次指针位置，拖动更顺滑 */
let birdNavRaf = 0;
let birdNavX = 0;
let birdNavY = 0;
function queueBirdNav(cx, cy) {
  birdNavX = cx;
  birdNavY = cy;
  if (birdNavRaf) return;
  birdNavRaf = requestAnimationFrame(() => {
    birdNavRaf = 0;
    if (S.BIRD.drag) birdNavigateNow(birdNavX, birdNavY);
  });
}

/* ---------- 控件位置 / 按钮级显隐 ---------- */
const CTRL_POS_KEYS = ['tl', 'tc', 'tr', 'bl', 'bc', 'br', 'custom'];
const BTN_VIS_MAP = [
  ['showBtnLegend', 'rg-hide-legend'],
  ['showBtnBird', 'rg-hide-bird'],
  ['showBtnExport', 'rg-hide-export'],
  ['showBtnImport', 'rg-hide-import'],
  ['showBtnSettings', 'rg-hide-settings'],
  ['showBtnFull', 'rg-hide-full'],
  ['showZoomIn', 'rg-hide-zoomin'],
  ['showZoomOut', 'rg-hide-zoomout'],
  ['showZoomReset', 'rg-hide-zoomreset'],
  ['showZoomSlider', 'rg-hide-zoomslider']
];

/**
 * 应用控件位置（搜索栏 / 缩放组 / 功能按钮组）与按钮级显隐。
 * 位置写 data-pos（tl/tc/tr/bl/bc/br/custom）+ 自定义偏移 --pos-x/--pos-y；
 * 搜索栏额外写 data-vpos（top/bottom）并把顶部占位写进 --rg-search-top，画板顶部据此让位。
 */
export function applyControlLayout() {
  const stage = $('.stage');
  if (!stage) return;
  const keyOf = (v, fallback) => (CTRL_POS_KEYS.indexOf(v) >= 0 ? v : fallback);
  const setPos = (selector, pos, x, y, fallback) => {
    const el = stage.querySelector(selector);
    if (!el) return null;
    const key = keyOf(pos, fallback);
    el.dataset.pos = key;
    if (key === 'custom') {
      el.style.setProperty('--pos-x', Math.round(+x || 0) + 'px');
      el.style.setProperty('--pos-y', Math.round(+y || 0) + 'px');
    } else {
      el.style.removeProperty('--pos-x');
      el.style.removeProperty('--pos-y');
    }
    return el;
  };
  const searchEl = setPos('.stage-search', S.CTRL.searchPos, S.CTRL.searchPosX, S.CTRL.searchPosY, 'bc');
  setPos('.stage-bottomleft', S.CTRL.zoomPos, S.CTRL.zoomPosX, S.CTRL.zoomPosY, 'bl');
  setPos('.stage-bottomright', S.CTRL.toolsPos, S.CTRL.toolsPosX, S.CTRL.toolsPosY, 'br');

  if (searchEl) {
    let top;
    if (searchEl.dataset.pos === 'custom') {
      // 用 stage 高度判断上/下半部，避免画板顶部让位后高度变化造成来回抖动
      const h = stage.clientHeight || 1;
      top = (+S.CTRL.searchPosY || 0) < h / 2;
    } else {
      top = ['tl', 'tc', 'tr'].indexOf(searchEl.dataset.pos) >= 0;
    }
    searchEl.dataset.vpos = top ? 'top' : 'bottom';
    const sr = searchEl.getBoundingClientRect();
    const st = stage.getBoundingClientRect();
    const reserve = top && S.OPTIONS.searchVisible ? Math.max(0, sr.bottom - st.top + 8) : 0;
    stage.style.setProperty('--rg-search-top', Math.round(reserve) + 'px');
  } else {
    stage.style.setProperty('--rg-search-top', '0px');
  }

  BTN_VIS_MAP.forEach(([key, cls]) => {
    stage.classList.toggle(cls, S.CTRL[key] === false);
  });
}

export function bindToolbar() {
  bindClick('#btnPlay', () => {
    S.globalPause = !S.globalPause;
    updatePlayBtn();
    toast(S.globalPause ? DISPLAY_TEXTS.controls.allPaused : DISPLAY_TEXTS.controls.allResumed);
  });

  // 动车模式
  document.querySelectorAll('#trainModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#trainModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.trainMode = b.dataset.tmode;
      // 切到 topdown/bottomup 时同步每列动车方向
      if (S.CTRL.trainMode === 'topdown') S.TRAINS.forEach(t => (t.dir = 1));
      if (S.CTRL.trainMode === 'bottomup') S.TRAINS.forEach(t => (t.dir = -1));
    };
  });
  // 圆心动车方向
  document.querySelectorAll('#coreModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#coreModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.coreMode = b.dataset.comode;
    };
  });
  // 内容模式
  document.querySelectorAll('#contentModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#contentModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.contentMode = b.dataset.cmode;
    };
  });
  // 节点连线显示/隐藏
  document.querySelectorAll('#wireModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#wireModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.wireVisible = b.dataset.wire === '1';
      syncLinkedStates(); // 关闭连线后，配色 / 流光 / 箭头 / 端口 / 曲线子项置灰
    };
  });
  // 连线展示方向：左→右 / 右→左（视觉反转；数据 relNext 不变，圆心→首列不反转）
  document.querySelectorAll('#wireDirModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#wireDirModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.wireDirection = b.dataset.wiredir === 'both' ? 'both' : 'ltr';
      // 方向切换会增删 relPrev 反向关系：重建关系索引，并清掉进行中的拉线 / 悬停
      S.wireDrag = null;
      S.hoverWire = '';
      S.hoverPortKey = '';
      S.hoverPortSide = '';
      buildRelations();
      refreshHighlight();
      S.focusSig = '';
      S.needFrame = true;
    };
  });
  // 连线配色：深蓝 / 动态彩色
  document.querySelectorAll('#wireColorModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#wireColorModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.wireColor = b.dataset.wirecolor;
    };
  });
  // 节点拉线（拖拽建连预览线）配色：深蓝 / 跟随源列主题色
  document.querySelectorAll('#wireDragColorModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#wireDragColorModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.wireDragColor = b.dataset.wiredragcolor;
    };
  });
  // 连线流光点
  document.querySelectorAll('#wireFlowModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#wireFlowModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.wireFlow = b.dataset.wireflow === '1';
    };
  });
  // 连线方向箭头：末端（指向目标节点）画实心三角
  document.querySelectorAll('#wireArrowModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#wireArrowModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.wireArrow = b.dataset.wirearrow === '1';
    };
  });
  // 端口显示：悬停节点才显示 / 所有节点始终显示
  document.querySelectorAll('#portDisplayModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#portDisplayModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.portDisplay = b.dataset.portdisplay === 'always' ? 'always' : 'hover';
    };
  });
  // 连线曲线：两个贝塞尔控制点的水平拉距倍率（X）与纵向偏移倍率（Y）
  const bindCurve = (key, inputSel, valSel, signed) => {
    bindInput(inputSel, e => {
      S.CTRL[key] = +e.target.value / 100;
      const label = $(valSel);
      if (label) label.textContent = (signed && S.CTRL[key] > 0 ? '+' : '') + S.CTRL[key].toFixed(2) + 'x';
    });
  };
  bindCurve('wireCurveX1', '#wireC1X', '#wireC1XVal', false);
  bindCurve('wireCurveY1', '#wireC1Y', '#wireC1YVal', true);
  bindCurve('wireCurveX2', '#wireC2X', '#wireC2XVal', false);
  bindCurve('wireCurveY2', '#wireC2Y', '#wireC2YVal', true);
  // 全量展开顶部留白（%视口高）：滑杆改动后按新值重新适配
  const listTopPad = $('#listTopPad');
  if (listTopPad) {
    const syncListTopPad = () => {
      const val = $('#listTopPadVal');
      if (val) val.textContent = (S.CTRL.listTopPadPct != null ? S.CTRL.listTopPadPct : 0) + '%';
    };
    listTopPad.oninput = () => {
      S.CTRL.listTopPadPct = +listTopPad.value;
      syncListTopPad();
      if (S.CTRL.layoutMode === 'list') fitColsZoom();
    };
    syncListTopPad();
  }
  // 聚焦模式：全量展开下点击节点后是否平滑居中到视口
  document.querySelectorAll('#focusModeModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#focusModeModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.focusMode = b.dataset.focusmode === 'none' ? 'none' : 'search';
    };
  });
  // 高亮模式：相邻节点 / 全关联节点（默认）；切换后按当前选中节点重算
  document.querySelectorAll('#highlightModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#highlightModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.highlightMode = b.dataset.hl;
      refreshHighlight();
    };
  });
  // 高亮节点：专注（不关联节点隐藏，默认） / 不专注（只降透明度）；每帧渲染时读取
  document.querySelectorAll('#highlightFocusModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#highlightFocusModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.highlightFocus = b.dataset.focus === 'focus';
    };
  });
  // 搜索高亮：只亮匹配（线全淡） / 不淡化（默认）；每帧渲染时读取，无需重算
  document.querySelectorAll('#searchHlModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#searchHlModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.searchHighlight = b.dataset.searchhl;
    };
  });
  // 搜索匹配：精确匹配（只看名称，默认） / 全字段；切换后若输入框有内容立即重算
  document.querySelectorAll('#searchMatchModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#searchMatchModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.searchMatch = b.dataset.searchmatch;
      const inp = $('#search');
      const q = ((inp && inp.value) || '').trim();
      if (q) {
        computeSearchHits(q);
        renderSearchResults(q);
      }
    };
  });
  // 圆心区域：圆+文案 / 仅圆 / 仅文案 / 隐藏（隐藏时整块不占位，列吃掉那块空白）
  document.querySelectorAll('#coreZoneModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#coreZoneModes button').forEach(x => x.classList.toggle('on', x === b));
      const prev = S.CTRL.coreDisplay || 'both';
      const next = b.dataset.coredisplay || 'both';
      S.CTRL.coreDisplay = next;
      // 仅文案 / 隐藏时圆心节点已不存在，顺手清掉核心高亮
      if ((next === 'title' || next === 'none') && S.selectedKey && S.selectedKey.indexOf('core') === 0) clearSelection();
      // 显隐圆心会改变整块占位：可见列 620ms 滑动重新均分，缩放同步缓动到新的适配值
      if ((prev === 'none') !== (next === 'none')) {
        const fromZ = S.Z;
        applyCoreLayout();
        easeZoomToCurrent(fromZ);
      }
    };
  });
  // 圆心文案框（校名胶囊）：宽度模式 / 宽度下限 / 高度 / 字号 / 左右内边距
  const applyCoreTitleBox = () => {
    // 尺寸变化会影响文案框占位与圆心区域整体居中 → 重排一次列位
    applyCoreLayout(true);
    S.focusSig = '';
  };
  document.querySelectorAll('#coreTitleWidthModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#coreTitleWidthModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.coreTitleWidthMode = b.dataset.ctitlewm === 'custom' ? 'custom' : 'auto';
      applyCoreTitleBox();
    };
  });
  const bindCoreTitleNum = (sel, valSel, key, min, fallbackShow) => {
    const el = $(sel);
    if (!el) return;
    el.oninput = () => {
      const raw = el.value === '' ? null : +el.value;
      const num = raw == null || !isFinite(raw) ? null : Math.max(min, raw);
      S.CTRL[key] = num == null ? (min < 0 ? -1 : 0) : num;
      const label = $(valSel);
      if (label) label.textContent = fallbackShow(S.CTRL[key]);
      applyCoreTitleBox();
    };
  };
  bindCoreTitleNum('#coreTitleW', '#coreTitleWVal', 'coreTitleWidth', 80, (v) => v + 'px');
  bindCoreTitleNum('#coreTitleH', '#coreTitleHVal', 'coreTitleHeight', 0, (v) => (v > 0 ? v + 'px' : '自动'));
  bindCoreTitleNum('#coreTitleFont', '#coreTitleFontVal', 'coreTitleFontSize', 0, (v) => (v > 0 ? v + 'px' : '自动'));
  bindCoreTitleNum('#coreTitlePad', '#coreTitlePadVal', 'coreTitlePadX', -1, (v) => (v >= 0 ? v + 'px' : '自动'));
  // 背景标识切换：光环 / 官网白色校徽 / 隐藏
  document.querySelectorAll('#bgModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#bgModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.bgMode = b.dataset.bg;
      applyBgMode();
    };
  });

  // 独立速度（0 = 暂停）
  bindInput('#trainSpeed', e => {
    S.CTRL.trainSpeed = +e.target.value / 100;
    $('#trainSpeedVal').textContent = S.CTRL.trainSpeed === 0 ? DISPLAY_TEXTS.controls.stopped : S.CTRL.trainSpeed.toFixed(1) + DISPLAY_TEXTS.controls.speedSuffix;
  });
  bindInput('#contentSpeed', e => {
    S.CTRL.contentSpeed = +e.target.value / 100;
    $('#contentSpeedVal').textContent = S.CTRL.contentSpeed === 0 ? DISPLAY_TEXTS.controls.stopped : S.CTRL.contentSpeed.toFixed(1) + DISPLAY_TEXTS.controls.speedSuffix;
  });
  bindInput('#coreSpeed', e => {
    S.CTRL.coreSpeed = +e.target.value / 100;
    $('#coreSpeedVal').textContent = S.CTRL.coreSpeed === 0 ? DISPLAY_TEXTS.controls.stopped : S.CTRL.coreSpeed.toFixed(1) + DISPLAY_TEXTS.controls.speedSuffix;
  });

  // 大小联动：动车大小 / 轨道宽度 / 轨道大小同组按同比例跟随（三列、圆心各自成组）。
  // 关闭「大小同步」后各滑杆独立生效；受各自 min/max 限制，跟随值会被夹到范围内。
  const SIZE_GROUPS = {
    col: [
      ['colTrainScale', '#colTrainScale', '#colTrainScaleVal'],
      ['colTrackWidth', '#colTrackWidth', '#colTrackWidthVal'],
      ['colTrackScale', '#colTrackScale', '#colTrackScaleVal']
    ],
    core: [
      ['coreTrainScale', '#coreTrainScale', '#coreTrainScaleVal'],
      ['coreTrackWidth', '#coreTrackWidth', '#coreTrackWidthVal'],
      ['coreTrackScale', '#coreTrackScale', '#coreTrackScaleVal']
    ]
  };
  const applySiblingScales = (groupKey, sourceKey, factor) => {
    let relayout = false;
    SIZE_GROUPS[groupKey].forEach(([key, inputSel, valSel]) => {
      if (key === sourceKey) return;
      const el = $(inputSel);
      if (!el) return;
      const min = +el.min / 100;
      const max = +el.max / 100;
      const next = Math.min(max, Math.max(min, S.CTRL[key] * factor));
      S.CTRL[key] = next;
      el.value = Math.round(next * 100);
      const label = $(valSel);
      if (label) label.textContent = next.toFixed(2) + 'x';
      if (key === 'colTrackScale') relayout = true;
    });
    if (relayout) buildLabels();
  };
  // 圆心轨道会随校徽自动外扩：尺寸变化后整块占位要重算（防抖，避免拖动滑条时每帧重排）
  let coreLayoutTimer = 0;
  const scheduleCoreLayout = () => {
    clearTimeout(coreLayoutTimer);
    coreLayoutTimer = setTimeout(() => applyLegendLayout(true), 60);
  };
  const bindSize = (groupKey, key, inputSel, valSel, after) => {
    bindInput(inputSel, e => {
      const prev = S.CTRL[key] || 1;
      const next = +e.target.value / 100;
      S.CTRL[key] = next;
      const label = $(valSel);
      if (label) label.textContent = next.toFixed(2) + 'x';
      if (S.CTRL.syncSize && prev > 0) applySiblingScales(groupKey, key, next / prev);
      if (after) after();
    });
  };
  bindSize('col', 'colTrainScale', '#colTrainScale', '#colTrainScaleVal');
  bindSize('core', 'coreTrainScale', '#coreTrainScale', '#coreTrainScaleVal');
  bindSize('col', 'colTrackWidth', '#colTrackWidth', '#colTrackWidthVal');
  bindSize('core', 'coreTrackWidth', '#coreTrackWidth', '#coreTrackWidthVal', scheduleCoreLayout);
  bindSize('col', 'colTrackScale', '#colTrackScale', '#colTrackScaleVal', buildLabels);
  // 三列圆弧度：只改弯曲程度（横向凸出量），几何变化后重建标签/列头位置
  bindInput('#colArcBend', e => {
    S.CTRL.colArcBend = +e.target.value / 100;
    $('#colArcBendVal').textContent = S.CTRL.colArcBend > 0 ? S.CTRL.colArcBend.toFixed(2) + 'x' : '直线';
    buildLabels();
  });
  bindSize('core', 'coreTrackScale', '#coreTrackScale', '#coreTrackScaleVal', scheduleCoreLayout);
  // 校徽大小：只影响圆心中间的校徽图片（不参与「大小同步」）；轨道会自动外扩，占位重算
  bindInput('#coreEmblemScale', e => {
    S.CTRL.coreEmblemScale = +e.target.value / 100;
    const label = $('#coreEmblemScaleVal');
    if (label) label.textContent = S.CTRL.coreEmblemScale.toFixed(2) + 'x';
    scheduleCoreLayout();
  });
  document.querySelectorAll('#syncModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#syncModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.syncSize = b.dataset.sync === '1';
    };
  });
  document.querySelectorAll('#colTrackModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#colTrackModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.colTrackMode = b.dataset.coltrack;
      applyNodeAlignBox();
    };
  });
  // 无轨道时的节点对齐：左 / 居中 / 右（对应列头胶囊）
  document.querySelectorAll('#nodeAlignModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#nodeAlignModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.nodeAlign = b.dataset.nodealign;
    };
  });
  applyNodeAlignBox();
  document.querySelectorAll('#coreTrackModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#coreTrackModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.coreTrackMode = b.dataset.coretrack;
      scheduleCoreLayout(); // 轨道模式下最内侧范围不同 → 有效圆心缩放可能变化
    };
  });
  document.querySelectorAll('#colHeadModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#colHeadModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.colHeadsVisible = b.dataset.colhead === '1';
      // 列头比卡片宽，显隐会影响整块占位 → 重新居中
      applyLegendLayout(true);
    };
  });
  // 列头尺寸：宽度 auto 内容撑开 | node 同节点宽 | custom 自定义；高度 auto 皮肤默认 | custom 自定义
  const headSkinCapH = () => (S.THEME && S.THEME.head && S.THEME.head.capH ? S.THEME.head.capH : 40);
  const syncColHeadSizeUI = () => {
    const wMode = S.CTRL.colHeadWidthMode === 'node' || S.CTRL.colHeadWidthMode === 'custom' ? S.CTRL.colHeadWidthMode : 'auto';
    const hMode = S.CTRL.colHeadHeightMode === 'custom' ? 'custom' : 'auto';
    document.querySelectorAll('#colHeadWidthModes button').forEach(b => b.classList.toggle('on', b.dataset.chwmode === wMode));
    document.querySelectorAll('#colHeadHeightModes button').forEach(b => b.classList.toggle('on', b.dataset.chhmode === hMode));
    const wi = $('#colHeadW');
    if (wi) {
      wi.disabled = wMode !== 'custom';
      const wv = S.CTRL.colHeadWidth > 0 ? S.CTRL.colHeadWidth : 250;
      if (+wi.value !== wv) wi.value = String(wv);
    }
    const wLabel = $('#colHeadWVal');
    if (wLabel) wLabel.textContent = wMode === 'custom' ? String(Math.round(S.CTRL.colHeadWidth || 250)) : DISPLAY_TEXTS.controls.auto;
    const hi = $('#colHeadH');
    if (hi) {
      hi.disabled = hMode !== 'custom';
      const hv = S.CTRL.colHeadHeight > 0 ? S.CTRL.colHeadHeight : 40;
      if (+hi.value !== hv) hi.value = String(hv);
    }
    const hLabel = $('#colHeadHVal');
    if (hLabel) hLabel.textContent = hMode === 'custom' ? String(Math.round(S.CTRL.colHeadHeight || 40)) : String(headSkinCapH());
  };
  const setColHeadSize = () => {
    buildLabels();
    refreshHeadNodeWidths(); // 列头宽度变了 → 「节点宽度 = 列头同宽」的列要重烘
    buildNodes(); // 高度变了 → contentTopY 变、节点重排
    applyLegendLayout(true);
    S.focusSig = '';
    syncColHeadSizeUI();
  };
  document.querySelectorAll('#colHeadWidthModes button').forEach(b => {
    b.onclick = () => {
      S.CTRL.colHeadWidthMode = b.dataset.chwmode === 'node' || b.dataset.chwmode === 'custom' ? b.dataset.chwmode : 'auto';
      setColHeadSize();
    };
  });
  document.querySelectorAll('#colHeadHeightModes button').forEach(b => {
    b.onclick = () => {
      S.CTRL.colHeadHeightMode = b.dataset.chhmode === 'custom' ? 'custom' : 'auto';
      setColHeadSize();
    };
  });
  const colHeadWInput = $('#colHeadW');
  if (colHeadWInput) {
    colHeadWInput.oninput = () => {
      const v = Math.round(+colHeadWInput.value);
      if (!isFinite(v) || v < 60) return; // 还没输完整（如刚敲「2」）先不重排
      S.CTRL.colHeadWidth = Math.min(800, v);
      setColHeadSize();
    };
  }
  const colHeadHInput = $('#colHeadH');
  if (colHeadHInput) {
    colHeadHInput.oninput = () => {
      const v = Math.round(+colHeadHInput.value);
      if (!isFinite(v) || v < 20) return; // 还没输完整先不重排
      S.CTRL.colHeadHeight = Math.min(120, v);
      setColHeadSize();
    };
  }
  syncColHeadSizeUI();
  // 列头位置：左 / 居中（默认） / 右 对齐卡带 + 水平偏移（逻辑 px，可负数）
  document.querySelectorAll('#colHeadAlignModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#colHeadAlignModes button').forEach(x => x.classList.toggle('on', x === b));
      const a = b.dataset.chalign;
      S.CTRL.colHeadAlign = a === 'left' || a === 'right' ? a : 'center';
    };
  });
  const colHeadOffsetInput = $('#colHeadOffset');
  if (colHeadOffsetInput) {
    colHeadOffsetInput.oninput = () => {
      const v = Math.round(+colHeadOffsetInput.value);
      S.CTRL.colHeadOffset = isFinite(v) ? Math.max(-400, Math.min(400, v)) : 0;
      const val = $('#colHeadOffsetVal');
      if (val) val.textContent = String(S.CTRL.colHeadOffset);
    };
  }
  // 图谱模式：固定高度（列内滚动） / 全量展开（全部罗列、拖动画布查看）
  document.querySelectorAll('#layoutModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#layoutModes button').forEach(x => x.classList.toggle('on', x === b));
      applyLayoutMode(b.dataset.layout);
    };
  });
  // 固定高度模式的列内容高度：自适应（撑满图谱容器可视高度）/ 自定义（屏幕 px）
  // 自定义值只在 layoutMode=fixed 时参与列带高度计算；全量展开下不生效。
  const colHeightInput = $('#colHeight');
  const syncColHeightUI = () => {
    const mode = S.CTRL.colHeightMode === 'custom' ? 'custom' : 'auto';
    document.querySelectorAll('#colHeightModes button').forEach((x) => {
      x.classList.toggle('on', x.dataset.colh === mode);
    });
    const v = Math.max(120, Math.min(1200, Math.round(+S.CTRL.colHeight || 480)));
    if (colHeightInput) {
      colHeightInput.disabled = mode !== 'custom';
      if (+colHeightInput.value !== v) colHeightInput.value = String(v);
    }
    const val = $('#colHeightVal');
    if (val) val.textContent = mode === 'custom' ? v + 'px' : '自适应';
    syncColHeightAvailability(); // 全量展开时整组置灰（输入框 disabled 也在这里统一处理）
  };
  const applyColHeight = () => {
    if (S.CTRL.layoutMode !== 'fixed') return;
    buildNodes(); // 列带高度变了：节点 / 连线 / 端口按新可视带重排
    syncScrollCtrl();
    S.needFrame = true;
  };
  document.querySelectorAll('#colHeightModes button').forEach((b) => {
    b.onclick = () => {
      S.CTRL.colHeightMode = b.dataset.colh === 'custom' ? 'custom' : 'auto';
      syncColHeightUI();
      applyColHeight();
    };
  });
  let colHeightTimer = 0;
  if (colHeightInput) {
    colHeightInput.oninput = () => {
      const n = Math.round(+colHeightInput.value);
      if (!isFinite(n)) return;
      S.CTRL.colHeight = Math.max(1, n);
      const val = $('#colHeightVal');
      if (val) val.textContent = Math.max(120, Math.min(1200, n)) + 'px';
      clearTimeout(colHeightTimer);
      colHeightTimer = setTimeout(applyColHeight, 120);
    };
    colHeightInput.onchange = () => {
      syncColHeightUI();
      applyColHeight();
    };
  }
  syncColHeightUI();
  // 操作栏位置：节点上（默认） / 节点下
  document.querySelectorAll('#nodeActionPosModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#nodeActionPosModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.nodeActionPos = b.dataset.nactionpos === 'bottom' ? 'bottom' : 'top';
    };
  });
  // 视图方式：适配居中（多列自动缩放并居中） / 原始尺寸（100%，超出拖动画布）
  document.querySelectorAll('#viewModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#viewModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.viewMode = b.dataset.view === 'actual' ? 'actual' : 'fit';
      fitColsZoom(); // 重算缩放与居中平移
      S.focusSig = '';
    };
  });
  // 列头间距：预设值 + 自定义输入（列组顶边 = 列头胶囊下沿 + 间距）
  const syncHeadGapUI = () => {
    const gap = S.CTRL.headGap != null ? S.CTRL.headGap : 8;
    const inp = $('#headGap');
    if (inp && +inp.value !== gap) inp.value = String(gap);
    const val = $('#headGapVal');
    if (val) val.textContent = String(gap);
    document.querySelectorAll('#headGapPresets button').forEach(b => b.classList.toggle('on', +b.dataset.gap === gap));
  };
  const setHeadGap = (v) => {
    const n = isFinite(v) ? Math.round(v) : 8;
    S.CTRL.headGap = Math.min(400, Math.max(0, n));
    measureListContent(); // 列组顶边变了：全量展开的内容起点 / 弧线纵向范围跟着变
    buildLabels();
    buildNodes(); // 固定高度模式的滚动区 / 静态居中上沿也从新顶边开始
    S.focusSig = '';
    syncHeadGapUI();
  };
  document.querySelectorAll('#headGapPresets button').forEach(b => {
    b.onclick = () => setHeadGap(+b.dataset.gap);
  });
  const headGapInput = $('#headGap');
  if (headGapInput) headGapInput.oninput = () => setHeadGap(+headGapInput.value);
  syncHeadGapUI();

  bindInput('#nodeGap', e => {
    S.CTRL.nodeGap = +e.target.value;
    $('#nodeGapVal').textContent = String(S.CTRL.nodeGap);
  });

  // 节点纵向间距：默认 40 / 自定义 input（0–200）；改完重排节点
  const syncNodeVGapUI = () => {
    const v = S.CTRL.nodeVGap != null ? S.CTRL.nodeVGap : 40;
    const inp = $('#nodeVGap');
    if (inp && +inp.value !== v) inp.value = String(v);
    const val = $('#nodeVGapVal');
    if (val) val.textContent = String(v);
    document.querySelectorAll('#nodeVGapModes button').forEach(b => b.classList.toggle('on', v === 40));
  };
  const setNodeVGap = (v) => {
    const n = isFinite(v) ? Math.round(v) : 40;
    S.CTRL.nodeVGap = Math.max(0, Math.min(200, n));
    measureListContent(); // 全量展开的内容总高依赖纵向间距
    buildLabels();
    buildNodes(); // 固定高度模式：按新间距重排每列节点
    S.focusSig = '';
    syncNodeVGapUI();
  };
  document.querySelectorAll('#nodeVGapModes button').forEach(b => {
    b.onclick = () => setNodeVGap(40);
  });
  const nodeVGapInput = $('#nodeVGap');
  if (nodeVGapInput) nodeVGapInput.oninput = () => setNodeVGap(+nodeVGapInput.value);
  syncNodeVGapUI();

  // 卡片渲染阈值（LOD）：屏幕宽度低于该值的卡片画简化色块；0 = 关闭
  const syncNodeLodUI = () => {
    const v = S.CTRL.nodeLodPx != null ? S.CTRL.nodeLodPx : 36;
    const inp = $('#nodeLodPx');
    if (inp && +inp.value !== v) inp.value = String(v);
    const val = $('#nodeLodPxVal');
    if (val) val.textContent = v ? `${v}px` : '关闭';
  };
  const setNodeLodPx = (v) => {
    const n = isFinite(v) ? Math.round(v) : 36;
    S.CTRL.nodeLodPx = Math.max(0, Math.min(160, n));
    syncNodeLodUI(); // 只影响绘制方式，不改布局 / 不需要重建节点
  };
  const nodeLodInput = $('#nodeLodPx');
  if (nodeLodInput) nodeLodInput.oninput = () => setNodeLodPx(+nodeLodInput.value);
  syncNodeLodUI();

  // 列间距：相邻两列（学院列↔产业列等）的空白缝隙；滑杆改倍率，数字框改逻辑 px
  const syncColGapUI = () => {
    const px = colGapPxOf(S.CTRL.colSpacing);
    const input = $('#colGapPx');
    if (input) input.value = String(px);
    const val = $('#colGapPxVal');
    if (val) val.textContent = String(px);
    const label = $('#colSpacingVal');
    if (label) label.textContent = (S.CTRL.colSpacing != null ? S.CTRL.colSpacing : 1).toFixed(2) + 'x';
  };
  bindInput('#colSpacing', e => {
    S.CTRL.colSpacing = +e.target.value / 100;
    syncColGapUI();
    applyLegendLayout(true);
  });
  bindInput('#colGapPx', e => {
    S.CTRL.colSpacing = colSpacingForGapPx(e.target.value);
    const slider = $('#colSpacing');
    if (slider) slider.value = String(Math.round(S.CTRL.colSpacing * 100));
    syncColGapUI();
    applyLegendLayout(true);
  });
  syncColGapUI();

  // 圆心间距：调圆心↔首列距离；整块会重新居中，列位置随之缓动过渡
  bindInput('#coreGap', e => {
    S.CTRL.coreGap = +e.target.value / 100;
    const label = $('#coreGapVal');
    // 滑条 0.5 处 = 基准 1×（有效倍率 = coreGap / 0.5）
    if (label) label.textContent = (S.CTRL.coreGap / 0.5).toFixed(2) + 'x';
    applyLegendLayout(true);
  });

  // 动车显隐
  document.querySelectorAll('#colTrainModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#colTrainModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.colTrainsVisible = b.dataset.coltrain === '1';
      syncLinkedStates(); // 运行方式 / 速度随「显示 或 有停放」联动
    };
  });
  // 动车停放：仅在「三列隐藏」时生效；none = 不显示（默认），top/mid/bottom = 静止停在该位置不开动
  document.querySelectorAll('#trainParkModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#trainParkModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.trainPark = b.dataset.park || 'none';
      syncLinkedStates();
    };
  });
  document.querySelectorAll('#coreTrainModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#coreTrainModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.coreTrainVisible = b.dataset.coretrain === '1';
      syncLinkedStates();
    };
  });
  // 圆心停放：仅在「圆心隐藏」时生效；none = 不显示（默认），上/下/左/右 = 静止停在圆环对应方向
  document.querySelectorAll('#coreTrainParkModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#coreTrainParkModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.coreTrainPark = b.dataset.cpark || 'none';
      syncLinkedStates();
    };
  });

  // 右下角：导入（「导出」已改为格式菜单，由 GraphStage 抛 export 事件）
  bindClick('#btnImport', pickGraphFile);
  // 列滚动按钮：显隐 / 对齐 / 偏移 / 文案显隐
  document.querySelectorAll('#scrollBtnVisibleModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#scrollBtnVisibleModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.scrollBtnVisible = b.dataset.sbvisible === '1';
      syncScrollCtrl();
      positionScrollCtrls();
      syncLinkedStates(); // 整组隐藏后，显示范围 / 对齐 / 文案 / 偏移子项置灰
    };
  });
  document.querySelectorAll('#scrollBtnStaticModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#scrollBtnStaticModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.scrollBtnShowStatic = b.dataset.sbstatic === '1';
      syncScrollCtrl();
      positionScrollCtrls();
    };
  });
  document.querySelectorAll('#scrollBtnAlignModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#scrollBtnAlignModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.scrollBtnAlign = b.dataset.sbalign;
      positionScrollCtrls();
    };
  });
  document.querySelectorAll('#scrollBtnNameModes button').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('#scrollBtnNameModes button').forEach(x => x.classList.toggle('on', x === b));
      S.CTRL.scrollBtnShowName = b.dataset.sbname === '1';
      syncScrollCtrl();
    };
  });
  const sbOffset = $('#scrollBtnOffset');
  if (sbOffset) {
    sbOffset.oninput = () => {
      const v = +sbOffset.value;
      S.CTRL.scrollBtnOffset = isFinite(v) ? v : 0;
      const val = $('#scrollBtnOffsetVal');
      if (val) val.textContent = String(S.CTRL.scrollBtnOffset);
      positionScrollCtrls();
    };
  }
  syncScrollCtrl();

  bindClick('#btnFull', toggleFullscreen);

  // 左下角缩放控件
  bindClick('#zoomIn', () => {
    if (S.OPTIONS.zoomEnabled) {
      applyZoom(S.Z * 1.18);
      scheduleViewNotify();
    }
  });
  bindClick('#zoomOut', () => {
    if (S.OPTIONS.zoomEnabled) {
      applyZoom(S.Z / 1.18);
      scheduleViewNotify();
    }
  });
  bindClick('#zoomReset', () => {
    if (S.OPTIONS.zoomEnabled) {
      resetZoom();
      scheduleViewNotify();
    }
  });
  bindInput('#zoomBar', e => {
    if (S.OPTIONS.zoomEnabled) {
      applyZoom(+e.target.value / 100);
      scheduleViewNotify();
    }
  });

  // 设置弹窗
  bindClick('#btnSetting', () => $('#ctrlModal').classList.add('show'));
  bindClick('#closeCtrl', () => $('#ctrlModal').classList.remove('show'));
  // 图例面板：按钮开合 / 关闭；列表点击切换列显隐（见 buildLegend）
  const btnLegend = $('#btnLegend');
  const legendPanel = $('#legendPanel');
  if (btnLegend && legendPanel) {
    const syncLegendBtn = () => btnLegend.classList.toggle('on', legendPanel.classList.contains('show'));
    btnLegend.onclick = () => {
      legendPanel.classList.toggle('show');
      syncLegendBtn();
    };
    const legendClose = $('#legendClose');
    if (legendClose) {
      legendClose.onclick = () => {
        legendPanel.classList.remove('show');
        syncLegendBtn();
      };
    }
    /* 进来默认展开（页面 props legendOpen，默认 true；显式 false 才收起） */
    if (S.OPTIONS.defaultLegendOpen !== false) {
      legendPanel.classList.add('show');
      syncLegendBtn();
    }
  }
  buildLegend();
  // 鸟瞰图：按钮开合 + 小地图点击 / 拖动导航（视口框以指针为中心、夹在小地图卡片内）
  const btnBird = $('#btnBird');
  const birdPanel = $('#birdPanel');
  if (btnBird && birdPanel) {
    const syncBirdBtn = () => btnBird.classList.toggle('on', birdPanel.classList.contains('show'));
    btnBird.onclick = () => {
      const open = !birdPanel.classList.contains('show');
      birdPanel.classList.toggle('show', open);
      S.BIRD.open = open;
      S.BIRD.drag = false;
      syncBirdBtn();
      if (open) drawBirdView();
    };
    const birdClose = $('#birdClose');
    if (birdClose) {
      birdClose.onclick = () => {
        birdPanel.classList.remove('show');
        S.BIRD.open = false;
        S.BIRD.drag = false;
        syncBirdBtn();
      };
    }
    const bcv = $('#birdCanvas');
    if (bcv) {
      bcv.onpointerdown = e => {
        S.BIRD.drag = true;
        S.BIRD.rect = bcv.getBoundingClientRect(); // 按下时缓存一次，拖动过程中不再反复量
        if (bcv.setPointerCapture) bcv.setPointerCapture(e.pointerId);
        birdNavigateNow(e.clientX, e.clientY);
      };
      bcv.onpointermove = e => {
        if (S.BIRD.drag) queueBirdNav(e.clientX, e.clientY);
      };
      const endDrag = () => {
        S.BIRD.drag = false;
        S.BIRD.rect = null;
      };
      bcv.onpointerup = endDrag;
      bcv.onpointercancel = endDrag;
    }
    /* 进来默认展开（页面 props birdOpen，默认 true；显式 false 才收起） */
    if (S.OPTIONS.defaultBirdOpen !== false) {
      birdPanel.classList.add('show');
      S.BIRD.open = true;
      S.BIRD.drag = false;
      syncBirdBtn();
      drawBirdView();
    }
  }
  const ctrlModal = $('#ctrlModal');
  if (ctrlModal) {
    ctrlModal.onclick = e => {
      if (e.target.id === 'ctrlModal') ctrlModal.classList.remove('show');
    };
  }

  // 搜索：只做命中高亮 + 联想面板；不暂停列滚动 / 动车 / 圆心等任何动画
  const searchInput = $('#search');
  const searchClear = $('#searchClear');
  let searchHitTimer = 0;
  bindInput('#search', e => {
    const q = e.target.value.trim();
    // 防抖：命中高亮要扫全量节点，逐键触发会和 canvas 渲染抢主线程
    clearTimeout(searchHitTimer);
    if (!q) computeSearchHits('');
    else searchHitTimer = setTimeout(() => {
      const cur = (searchInput && searchInput.value || '').trim();
      if (cur === q) computeSearchHits(q);
    }, 200);
    if (q) {
      renderSearchResults(q);
    } else {
      hideSearchPanel();
    }
  });
  if (searchInput) {
    // 重新聚焦且有内容时，恢复联想面板
    searchInput.onfocus = () => {
      const q = searchInput.value.trim();
      if (q) renderSearchResults(q);
    };
  }
  if (searchClear) {
    searchClear.onclick = () => {
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      S.hitKeys = new Set();
      hideSearchPanel();
    };
  }
  // 点击搜索区域外收起面板
  on(document, 'pointerdown', e => {
    const wrap = document.querySelector('.stage-search');
    if (wrap && !wrap.contains(e.target)) hideSearchPanel();
  });

  // 列筛选面板：勾选即时生效；搜索只过滤列表、不改选择集
  const cfPanel = $('#colFilterPanel');
  if (cfPanel) {
    cfPanel.onpointerdown = e => e.stopPropagation();
    const cfClose = $('#cfClose');
    if (cfClose) cfClose.onclick = () => closeColFilter();
    const cfSearch = $('#cfSearch');
    if (cfSearch) cfSearch.oninput = () => renderCfList(cfSearch.value);
    const cfAll = $('#cfAll');
    if (cfAll) {
      cfAll.onchange = () => {
        /* 勾上 = 全选（清空筛选）；取消勾选 = 一个都不选（该列暂时不显示节点）。
           半选（indeterminate）时点一下按「勾上」处理，和原生 checkbox 一致。 */
        cfSel = cfAll.checked ? null : new Set();
        cfCommit();
        renderCfList(cfSearch ? cfSearch.value : '');
        cfAllState();
      };
    }
    const cfList = $('#cfList');
    if (cfList) {
      cfList.onchange = e => {
        const inp = e.target && e.target.closest ? e.target.closest('input[data-ii]') : null;
        if (!inp) return;
        const ci = S.colFilterCi;
        if (!COLS[ci]) return;
        if (!cfSel) {
          cfSel = new Set();
          for (let i = 0; i < COLS[ci].items.length; i++) cfSel.add(i);
        }
        const ii = +inp.dataset.ii;
        if (inp.checked) cfSel.add(ii);
        else cfSel.delete(ii);
        cfCommit();
        renderCfList(cfSearch ? cfSearch.value : '');
      };
    }
  }
  // 点击面板 / 漏斗以外的地方收起（同一次点击打开面板时按时间戳跳过）
  on(document, 'pointerdown', e => {
    if (S.colFilterCi < 0) return;
    if (performance.now() - cfOpenedAt < 250) return;
    if (cfPanel && cfPanel.contains(e.target)) return;
    closeColFilter();
  });

  // 页头 / 页尾总览条：显隐 / 高度变化会影响内容区上下内缩（BR），需要重算布局。
  // 没有页头 / 页尾时内缩为 0 —— 即条带不占据任何空间。
  const applyPageBarInset = () => {
    if (!S.alive) return;
    S.needFrame = true;
    if (typeof S.recalcFn === 'function') S.recalcFn();
  };
  // 页头 / 页尾横向总览条：显隐开关（Vue 通过 onPageBarsChange 重新渲染 PageBar）
  const notifyPageBars = () => {
    const cb = S.OPTIONS.onPageBarsChange;
    if (typeof cb !== 'function') return;
    cb({
      header: S.CTRL.pageHeaderVisible === true,
      footer: S.CTRL.pageFooterVisible === true,
      // 纵向位置：edge 固定在画布上下边缘（默认）/ follow 跟随图谱内容上下移动
      vertical: S.CTRL.pageBarVerticalMode === 'follow' ? 'follow' : 'edge',
      widthMode: S.CTRL.pageBarWidthMode === 'custom' ? 'custom' : 'cols',
      width: +S.CTRL.pageBarWidth || 1200,
      heightMode: S.CTRL.pageBarHeightMode === 'custom' ? 'custom' : 'auto',
      height: +S.CTRL.pageBarHeight || 40,
      align: S.CTRL.pageBarAlign === 'left' || S.CTRL.pageBarAlign === 'right' ? S.CTRL.pageBarAlign : 'center',
      offset: Math.max(-400, Math.min(400, Math.round(+S.CTRL.pageBarOffset || 0)))
    });
  };
  document.querySelectorAll('#pageHeaderModes button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#pageHeaderModes button').forEach((x) => x.classList.toggle('on', x === b));
      S.CTRL.pageHeaderVisible = b.dataset.pageheader === '1';
      notifyPageBars();
      applyPageBarInset();
      syncLinkedStates(); // 页头/页尾全部关闭后，宽度 / 高度 / 对齐 / 偏移子项置灰
    };
  });
  document.querySelectorAll('#pageFooterModes button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#pageFooterModes button').forEach((x) => x.classList.toggle('on', x === b));
      S.CTRL.pageFooterVisible = b.dataset.pagefooter === '1';
      notifyPageBars();
      applyPageBarInset();
      syncLinkedStates();
    };
  });
  // 初始高亮按 S.CTRL（ctrlOptions 预置可能与 DEFAULT_CTRL 不同）
  document.querySelectorAll('#pageHeaderModes button').forEach((x) => {
    x.classList.toggle('on', x.dataset.pageheader === (S.CTRL.pageHeaderVisible === true ? '1' : '0'));
  });
  document.querySelectorAll('#pageFooterModes button').forEach((x) => {
    x.classList.toggle('on', x.dataset.pagefooter === (S.CTRL.pageFooterVisible === true ? '1' : '0'));
  });
  // 页头 / 页尾尺寸：宽度 铺满 / 跟随列宽 / 自定义 px；高度 自动 / 自定义 px
  const pageBarWInput = $('#pageBarW');
  const pageBarHInput = $('#pageBarH');
  const pageBarOffsetInput = $('#pageBarOffset');
  const syncPageBarSizeUI = () => {
    const wMode = S.CTRL.pageBarWidthMode === 'custom' ? 'custom' : 'cols';
    const hMode = S.CTRL.pageBarHeightMode === 'custom' ? 'custom' : 'auto';
    const vMode = S.CTRL.pageBarVerticalMode === 'follow' ? 'follow' : 'edge';
    document.querySelectorAll('#pageBarWidthModes button').forEach((x) => {
      x.classList.toggle('on', x.dataset.pbwm === wMode);
    });
    document.querySelectorAll('#pageBarHeightModes button').forEach((x) => {
      x.classList.toggle('on', x.dataset.pbhm === hMode);
    });
    document.querySelectorAll('#pageBarVModes button').forEach((x) => {
      x.classList.toggle('on', x.dataset.pbv === vMode);
    });
    const w = Math.max(200, Math.min(4000, Math.round(+S.CTRL.pageBarWidth || 1200)));
    if (pageBarWInput) {
      pageBarWInput.disabled = wMode !== 'custom';
      if (+pageBarWInput.value !== w) pageBarWInput.value = String(w);
    }
    const wVal = $('#pageBarWVal');
    if (wVal) {
      wVal.textContent = wMode === 'custom' ? w + 'px' : '跟随列宽';
    }
    const h = Math.max(20, Math.min(120, Math.round(+S.CTRL.pageBarHeight || 40)));
    if (pageBarHInput) {
      pageBarHInput.disabled = hMode !== 'custom';
      if (+pageBarHInput.value !== h) pageBarHInput.value = String(h);
    }
    const hVal = $('#pageBarHVal');
    if (hVal) hVal.textContent = hMode === 'custom' ? h + 'px' : '自动';
    // 位置：宽度铺满时不生效，但仍同步按钮高亮 / 偏移值
    const align = S.CTRL.pageBarAlign === 'left' || S.CTRL.pageBarAlign === 'right'
      ? S.CTRL.pageBarAlign
      : 'center';
    document.querySelectorAll('#pageBarAlignModes button').forEach((x) => {
      x.classList.toggle('on', x.dataset.pba === align);
    });
    const off = Math.max(-400, Math.min(400, Math.round(+S.CTRL.pageBarOffset || 0)));
    if (pageBarOffsetInput) {
      pageBarOffsetInput.disabled = false;
      if (+pageBarOffsetInput.value !== off) pageBarOffsetInput.value = String(off);
    }
    const offVal = $('#pageBarOffsetVal');
    if (offVal) offVal.textContent = String(off);
  };
  document.querySelectorAll('#pageBarWidthModes button').forEach((b) => {
    b.onclick = () => {
      S.CTRL.pageBarWidthMode = b.dataset.pbwm === 'cols' || b.dataset.pbwm === 'custom'
        ? b.dataset.pbwm
        : 'full';
      syncPageBarSizeUI();
      notifyPageBars();
    };
  });
  document.querySelectorAll('#pageBarHeightModes button').forEach((b) => {
    b.onclick = () => {
      S.CTRL.pageBarHeightMode = b.dataset.pbhm === 'custom' ? 'custom' : 'auto';
      syncPageBarSizeUI();
      notifyPageBars();
      applyPageBarInset();
    };
  });
  // 输入过程中不回写 input.value（否则输入「9」会被立刻夹成 200），失焦/回车再统一纠正
  if (pageBarWInput) {
    pageBarWInput.oninput = () => {
      const n = Math.round(+pageBarWInput.value);
      if (!isFinite(n)) return;
      S.CTRL.pageBarWidth = Math.max(1, n);
      const wVal = $('#pageBarWVal');
      if (wVal) wVal.textContent = Math.max(200, Math.min(4000, S.CTRL.pageBarWidth)) + 'px';
      notifyPageBars();
    };
    pageBarWInput.onchange = syncPageBarSizeUI;
  }
  if (pageBarHInput) {
    pageBarHInput.oninput = () => {
      const n = Math.round(+pageBarHInput.value);
      if (!isFinite(n)) return;
      S.CTRL.pageBarHeight = Math.max(1, n);
      const hVal = $('#pageBarHVal');
      if (hVal) hVal.textContent = Math.max(20, Math.min(120, S.CTRL.pageBarHeight)) + 'px';
      notifyPageBars();
      applyPageBarInset();
    };
    pageBarHInput.onchange = syncPageBarSizeUI;
  }
  // 位置：左 / 中 / 右（按列带对齐）+ 水平偏移
  document.querySelectorAll('#pageBarAlignModes button').forEach((b) => {
    b.onclick = () => {
      S.CTRL.pageBarAlign = b.dataset.pba === 'left' || b.dataset.pba === 'right' ? b.dataset.pba : 'center';
      syncPageBarSizeUI();
      notifyPageBars();
    };
  });
  if (pageBarOffsetInput) {
    pageBarOffsetInput.oninput = () => {
      const n = Math.round(+pageBarOffsetInput.value);
      if (!isFinite(n)) return;
      S.CTRL.pageBarOffset = Math.max(-400, Math.min(400, n));
      const offVal = $('#pageBarOffsetVal');
      if (offVal) offVal.textContent = String(S.CTRL.pageBarOffset);
      notifyPageBars();
    };
    pageBarOffsetInput.onchange = syncPageBarSizeUI;
  }
  // 页头 / 页尾纵向位置：edge 固定在画布上下边缘（默认）/ follow 跟随图谱内容（随平移缩放上下移动）
  document.querySelectorAll('#pageBarVModes button').forEach((b) => {
    b.onclick = () => {
      S.CTRL.pageBarVerticalMode = b.dataset.pbv === 'follow' ? 'follow' : 'edge';
      syncPageBarSizeUI();
      notifyPageBars();
    };
  });
  // 页头下移 / 页尾上移（逻辑 px）：内缩变化 → 列头与内容带一起让位（recalc 重算内容区）
  const bindPageBarVOFF = (inputSel, valSel, key) => {
    const inp = $(inputSel);
    let timer = 0;
    const sync = () => {
      const v = Math.max(0, Math.min(400, Math.round(+S.CTRL[key] || 0)));
      if (inp && +inp.value !== v) inp.value = String(v);
      const val = $(valSel);
      if (val) val.textContent = v + 'px';
    };
    if (inp) {
      inp.oninput = () => {
        const n = Math.round(+inp.value);
        if (!isFinite(n)) return;
        S.CTRL[key] = Math.max(0, Math.min(400, n));
        const val = $(valSel);
        if (val) val.textContent = S.CTRL[key] + 'px';
        S.needFrame = true;
        clearTimeout(timer);
        timer = setTimeout(applyPageBarInset, 120); // 连续输入时防抖重算
      };
      inp.onchange = () => {
        sync();
        S.needFrame = true;
        applyPageBarInset();
      };
    }
    sync();
  };
  bindPageBarVOFF('#pageHeaderOffset', '#pageHeaderOffsetVal', 'pageHeaderOffset');
  bindPageBarVOFF('#pageFooterOffset', '#pageFooterOffsetVal', 'pageFooterOffset');
  syncPageBarSizeUI();
  notifyPageBars();

  // 控件位置：搜索栏 / 缩放组 / 功能按钮组（六方位 + 自定义 X/Y）
  const bindPosGroup = (segId, attr, keyPos, keyX, keyY, fallback, xId, yId) => {
    const seg = document.getElementById(segId);
    const xi = document.getElementById(xId);
    const yi = document.getElementById(yId);
    const normalize = () => (CTRL_POS_KEYS.indexOf(S.CTRL[keyPos]) >= 0 ? S.CTRL[keyPos] : fallback);
    const sync = () => {
      const p = normalize();
      if (seg) {
        seg.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('on', b.dataset[attr] === p);
        });
      }
      if (xi) {
        xi.disabled = p !== 'custom';
        const nx = Math.round(+S.CTRL[keyX] || 0);
        if (+xi.value !== nx) xi.value = String(nx);
      }
      if (yi) {
        yi.disabled = p !== 'custom';
        const ny = Math.round(+S.CTRL[keyY] || 0);
        if (+yi.value !== ny) yi.value = String(ny);
      }
    };
    const reflow = () => {
      applyControlLayout();
      if (typeof S.recalcFn === 'function') S.recalcFn();
    };
    if (seg) {
      seg.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          const v = b.dataset[attr];
          S.CTRL[keyPos] = CTRL_POS_KEYS.indexOf(v) >= 0 ? v : fallback;
          sync();
          reflow();
        };
      });
    }
    if (xi) {
      xi.oninput = () => {
        const n = Math.round(+xi.value);
        if (isFinite(n)) S.CTRL[keyX] = n;
        reflow();
      };
      xi.onchange = sync;
    }
    if (yi) {
      yi.oninput = () => {
        const n = Math.round(+yi.value);
        if (isFinite(n)) S.CTRL[keyY] = n;
        reflow();
      };
      yi.onchange = sync;
    }
    sync();
  };
  bindPosGroup('searchPosModes', 'spos', 'searchPos', 'searchPosX', 'searchPosY', 'bc', 'searchPosX', 'searchPosY');
  bindPosGroup('zoomPosModes', 'zpos', 'zoomPos', 'zoomPosX', 'zoomPosY', 'bl', 'zoomPosX', 'zoomPosY');
  bindPosGroup('toolsPosModes', 'tpos', 'toolsPos', 'toolsPosX', 'toolsPosY', 'br', 'toolsPosX', 'toolsPosY');

  // 按钮级显隐
  const VIS_KEYS = {
    legend: 'showBtnLegend',
    bird: 'showBtnBird',
    export: 'showBtnExport',
    import: 'showBtnImport',
    settings: 'showBtnSettings',
    full: 'showBtnFull',
    zoomin: 'showZoomIn',
    zoomout: 'showZoomOut',
    zoomreset: 'showZoomReset',
    zoomslider: 'showZoomSlider'
  };
  const visSeg = document.getElementById('btnVisModes');
  const syncBtnVis = () => {
    if (!visSeg) return;
    visSeg.querySelectorAll('button').forEach((b) => {
      const key = VIS_KEYS[b.dataset.vis];
      if (key) b.classList.toggle('on', S.CTRL[key] !== false);
    });
  };
  if (visSeg) {
    visSeg.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        const key = VIS_KEYS[b.dataset.vis];
        if (!key) return;
        S.CTRL[key] = S.CTRL[key] === false;
        syncBtnVis();
        applyControlLayout();
      };
    });
  }
  syncBtnVis();
  applyControlLayout();

  // 节点宽度 / 高度：按当前 COLS 生成「每列一行」（列数动态，setGraphData 后重建）
  buildNodeWidthControls();
  buildNodeHeightControls();

  // 初始联动状态（按页面预设：如全量展开时列高 / 顶部留白自动置灰）
  syncColHeightAvailability();
  syncLinkedStates();
}
