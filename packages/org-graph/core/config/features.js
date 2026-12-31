/**
 * 组织架构图谱 · 功能开关配置
 *
 * 用法（Vue 3）：
 *   <org-graph :features="{ flowDots: false, legend: false }" />
 *   <org-graph :features="ORG_GRAPH_FEATURES" />
 *
 * 传入对象只覆盖对应字段，其余取默认值（normalizeFeatures 会合并）。
 */
export const ORG_GRAPH_FEATURES = {
  /** 左下角图例 */
  legend: true,
  /** 连线流光点（沿连线移动的光点动画） */
  flowDots: true,
  /** 异形卡片插图（卡片右侧的 3D 插图，取自项目现有主题素材） */
  cardImages: true,
  /** 节点阴影（卡片 + 图标的融合投影；大图 / 压测 LOD 默认关闭，手动开启后大图也绘制，可能影响流畅度） */
  shadows: true,
  /** 右上角导出按钮 / 导出弹窗 */
  export: true,
  /** 右上角导入按钮 / 导入弹窗（下载模板 + 导入任务 Excel） */
  import: true,
  /** 导出弹窗可选格式（顺序即弹窗展示顺序） */
  exportFormats: ['svg', 'png', 'xlsx', 'xmind', 'pdf', 'word', 'json'],
  /** 功能开关弹窗内显示「布局方向（往下 / 往右）」switch */
  directionSwitch: true
}

/** 合并默认开关：仅布尔开关允许覆盖，exportFormats 传数组时整体替换 */
export function normalizeFeatures(input) {
  const src = input && typeof input === 'object' ? input : {}
  const out = Object.assign({}, ORG_GRAPH_FEATURES)
  Object.keys(ORG_GRAPH_FEATURES).forEach((key) => {
    if (key === 'exportFormats') {
      if (Array.isArray(src.exportFormats)) out.exportFormats = src.exportFormats.slice()
      return
    }
    if (typeof src[key] === 'boolean') out[key] = src[key]
  })
  return out
}
