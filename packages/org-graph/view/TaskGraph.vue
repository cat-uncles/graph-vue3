<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import JSZip from 'jszip'
import { message } from './utils/message'
import { filesOf, fmtDate, fmtDateTime, fmtNum, ownerDept, TASK_STATUS } from './utils/maps'
import StatusTag from './components/StatusTag.vue'
import ProgressBar from './components/ProgressBar.vue'
import FilePreviewDialog from './components/FilePreviewDialog.vue'
import EmptyState from './components/EmptyState.vue'
import SgDialog from './components/SgDialog.vue'
import SgDrawer from './components/SgDrawer.vue'
import ElButton from './components/ui/ElButton.vue'
import ElIcon from './components/ui/ElIcon.vue'
import ElCheckbox from './components/ui/ElCheckbox.vue'
import ElInput from './components/ui/ElInput.vue'
import ElSelect from './components/ui/ElSelect.vue'
import ElOption from './components/ui/ElOption.vue'
import { Sort, Fold, User, OfficeBuilding, InfoFilled, ZoomOut, ZoomIn, Aim, Close, Document, Download, Setting, Upload, Collection, ArrowDown, MapLocation, Fullscreen, FullscreenExit } from './components/ui/icons.js'
import { normalizeFeatures } from '../core/config/features.js'
import GraphExportSimpleDialog from './export/GraphExportSimpleDialog.vue'
import { graphToSources, selectionToGraph, canvasToBlob } from '../core/export/adapters.js'
import { exportExcel } from '../core/export/exportExcel.js'
import { exportWord } from '../core/export/exportWord.js'
import { exportXmind } from '../core/export/exportXmind.js'
import { exportJson } from '../core/export/exportJson.js'
import { exportPng } from '../core/export/exportPng.js'
import { exportSvg } from '../core/export/exportSvg.js'
import { exportPdf } from '../core/export/exportPdf.js'
import { buildGraphExcel } from '../core/export/lib/graph-excel.js'
import { buildGraphWord } from '../core/export/lib/graph-word.js'
import { buildGraphXmind } from '../core/export/lib/graph-xmind.js'
import { buildGraphPdf } from '../core/export/lib/graph-pdf.js'
import { downloadBlob } from '../core/export/lib/download.js'
import { beginExportProgress } from '../core/export/beginExportProgress.js'
import { setExportProgress } from '../core/export/setExportProgress.js'
import { endExportProgress } from '../core/export/endExportProgress.js'
import { readXlsxRows, parseTaskRows, downloadImportTemplate as downloadTemplateFile } from '../core/import/index.js'

const props = defineProps({
  graph: { type: Object, default: () => ({}) },
  // 可选：文件在线预览解析器 (file) => Promise<{ mode, url, rawUrl, native }>（接入后端 fileApi.preview 时传入）
  fileResolver: { type: Function, default: null },
  // 功能开关配置（缺省字段取 core/config/features.js 的默认值）
  features: { type: Object, default: null }
})

const emit = defineEmits(['update:features', 'import'])
const featureState = reactive(normalizeFeatures(props.features))
// 节点阴影：未显式配置时小图默认开启、大图（LOD）默认关闭；功能开关 / props.features 传入布尔值时以显式值为准
const shadowOverride = ref(typeof props.features === 'object' && props.features && typeof props.features.shadows === 'boolean' ? props.features.shadows : null)
watch(
  () => props.features,
  (val) => {
    Object.assign(featureState, normalizeFeatures(val))
    if (val && typeof val.shadows === 'boolean') shadowOverride.value = val.shadows
  },
  { deep: true }
)
const F = computed(() => featureState)
// 开关显示值：节点阴影按实际生效状态（未显式配置时大图默认关、小图开），其余直接取 featureState
const featureOn = (it) => (it.key === 'shadows' ? shadowsOn.value : !!featureState[it.key])
const toggleLegend = (it) => { if (it && it.showKey) show[it.showKey] = !show[it.showKey] }
const setFeature = (key, val) => {
  featureState[key] = !!val
  if (key === 'shadows') shadowOverride.value = !!val
  emit('update:features', Object.assign({}, featureState))
}
const FEATURE_SWITCH_ITEMS = [
  { key: 'legend', label: '左下角图例', desc: '画布左下角显示节点类型图例' },
  { key: 'flowDots', label: '连线流光点', desc: '沿父子连线流动的流光点动画' },
  { key: 'cardImages', label: '异形卡片插图', desc: '卡片右侧显示现有主题 3D 插图' },
  { key: 'shadows', label: '节点阴影', desc: '卡片融合投影（大图默认关闭，开启后大图也绘制，可能影响流畅度）' },
  { key: 'export', label: '导出按钮', desc: '右上角显示导出按钮（打开导出弹窗）' },
  { key: 'import', label: '导入按钮', desc: '右上角显示导入按钮（下载模板 / 导入任务 Excel）' }
]
const switchOpen = ref(false)
// 导入后的本地图谱（优先级高于 props.graph；切换院校 / props.graph 变化时清除）
const importedGraph = ref(null)
const graphData = computed(() => importedGraph.value || props.graph || {})

watch(() => props.graph, () => { importedGraph.value = null })
const school = computed(() => graphData.value.school || {})
const isProvince = computed(() => !!graphData.value.province)
const provSchools = computed(() => graphData.value.schools || [])
const allTasks = computed(() => graphData.value.tasks || [])
const outcomes = computed(() => graphData.value.outcomes || [])
const indicators = computed(() => graphData.value.indicators || [])
const files = computed(() => graphData.value.files || [])
const funds = computed(() => graphData.value.funds || { sources: [], yearly: [], details: [] })
const changes = computed(() => graphData.value.changes || [])
const taskMap = computed(() => Object.fromEntries(allTasks.value.map((t) => [t.id, t])))
const taskName = (id) => taskMap.value[id]?.name || '—'
// 子任务索引：大图时避免每个任务都全表 filter（O(n²)）
const tasksByParent = computed(() => {
  const map = new Map()
  const list = allTasks.value
  for (let i = 0; i < list.length; i++) {
    const t = list[i]
    if (t.parentId === null || t.parentId === undefined) continue
    let arr = map.get(t.parentId)
    if (!arr) { arr = []; map.set(t.parentId, arr) }
    arr.push(t)
  }
  map.forEach((arr) => { if (arr.length > 1) arr.sort((a, c) => (a.sortNo || 0) - (c.sortNo || 0)) })
  return map
})

// ---------- 状态 ----------
const VIEWS = [
  { value: 'type', label: '全部' },
  { value: 'single', label: '单任务展开' },
  { value: 'owner', label: '按负责人' },
  { value: 'dept', label: '按部门' },
  { value: 'year', label: '按年度' },
  { value: 'status', label: '按状态' }
]
const viewLabels = { type: '全部', single: '单任务展开', school: '按单院校展开', owner: '按负责人', dept: '按部门', year: '按年度', status: '按状态' }
const view = ref('type')
const keywordInput = ref('')
const keyword = ref('')
const direction = ref('down')
const level = ref(3) // 默认展示三级：项目 → 一级任务 → 二级任务点/目标（更深层级折叠，可展开）
const defaultLevel = computed(() => (isProvince.value ? 1 : 3))
// 切换全省 / 单校时重置为各自默认显示层级（全省默认仅院校，单校默认三级）；全省不支持单任务展开，单校不支持按单院校展开
watch(isProvince, (v) => {
  level.value = v ? 1 : 3
  if (v && view.value === 'single') view.value = 'type'
  if (!v && view.value === 'school') view.value = 'type'
}, { immediate: true })
// 切到「按单院校展开」时全省默认层级为仅院校：补到三级，保证首条线可见
watch(view, (v) => { if (v === 'school' && level.value < 3) level.value = 3 })
const statusFilter = ref([])
const ownerFilter = ref('')
const show = reactive({ project: true, tasks: true, subtasks: true, points: true, outcomes: true, indicators: true, funds: true, evidence: true, owner: true, progress: true })

// 右上角工具栏 / 图例 / 鸟瞰图浮层状态
const legendOpen = ref(false)
const miniOpen = ref(false)
const filterOpen = ref(false)
const settingOpen = ref(false)
const topbarRef = ref(null)
const graphRootRef = ref(null)
const isGraphFs = ref(false)
const toggleGraphFs = async () => {
  try {
    if (!document.fullscreenElement) await graphRootRef.value?.requestFullscreen?.()
    else await document.exitFullscreen?.()
  } catch (e) { /* ignore */ }
}
const onGraphFsChange = () => {
  isGraphFs.value = document.fullscreenElement === graphRootRef.value
  nextTick(() => { resizeCanvas(); requestDraw() })
}
const filterCount = computed(() => statusFilter.value.length + (ownerFilter.value ? 1 : 0))
const settingCount = computed(() => (view.value !== 'type' ? 1 : 0) + (level.value !== defaultLevel.value ? 1 : 0) + (direction.value !== 'down' ? 1 : 0))
const resetFilters = () => { statusFilter.value = []; ownerFilter.value = '' }
const toggleFilter = () => { filterOpen.value = !filterOpen.value; if (filterOpen.value) settingOpen.value = false }
const toggleSetting = () => { settingOpen.value = !settingOpen.value; if (settingOpen.value) filterOpen.value = false }
const onDocClick = (e) => {
  const t = e.target
  if (topbarRef.value && topbarRef.value.contains(t)) return
  if (t && t.closest && t.closest('.el-popper, .el-select__popper, .el-select-dropdown, .el-select-dropdown__wrap, .el-select-dropdown__list')) return
  filterOpen.value = false
  settingOpen.value = false
}
// 清空搜索框时同步清空已生效关键词（不触发整图重建，直到回车 / 失焦）
watch(keywordInput, (v) => { if (!v) keyword.value = '' })

const viewLabel = computed(() => viewLabels[view.value] || '任务图谱')
const ownerTasks = computed(() => (isProvince.value ? provSchools.value.flatMap((g) => (g.tasks || []).filter((t) => t.level === 1)) : allTasks.value.filter((t) => t.level === 1)))
const owners = computed(() => [...new Set(ownerTasks.value.map((t) => t.owner).filter(Boolean))])
const VIEWS_ALL = [
  { value: 'type', label: '全部' },
  { value: 'single', label: '单任务展开' },
  { value: 'school', label: '按单院校展开' },
  { value: 'owner', label: '按负责人' },
  { value: 'dept', label: '按部门' },
  { value: 'year', label: '按年度' },
  { value: 'status', label: '按状态' }
]
// 单任务展开只适用于单校视图，按单院校展开只适用于全省视图
const viewOptions = computed(() => (isProvince.value ? VIEWS_ALL.filter((v) => v.value !== 'single') : VIEWS_ALL.filter((v) => v.value !== 'school')))
const levelOptions = computed(() => (isProvince.value
  ? [
      { value: 1, label: '仅院校' },
      { value: 3, label: '院校 + 一级任务' },
      { value: 9, label: '全部层级' }
    ]
  : [
      { value: 1, label: '仅一级任务' },
      { value: 3, label: '三级（默认）' },
      { value: 9, label: '全部层级' }
    ]))

const applyKeyword = () => { keyword.value = keywordInput.value.trim() }
const onKeywordInput = () => { if (!keywordInput.value) keyword.value = '' }

// ---------- 筛选 ----------

const filteredL1 = computed(() => {
  const list = allTasks.value
  const l1All = list.filter((t) => t.level === 1)
  const kw = keyword.value.toLowerCase()
  const of = ownerFilter.value
  const sf = statusFilter.value
  if (!kw && !of && !sf.length) return l1All
  const childMap = tasksByParent.value
  return l1All.filter((t) => {
    const l2s = childMap.get(t.id) || []
    if (of && t.owner !== of && !l2s.some((c) => c.owner === of)) return false
    if (sf.length) {
      if (![t, ...l2s].some((x) => sf.includes(x.status))) return false
    }
    if (kw) {
      const ids = new Set(l2s.map((c) => c.id))
      const hay = [
        t.name, t.code, t.owner || '', t.note || '',
        ...l2s.map((c) => c.name + ' ' + (c.owner || '')),
        ...outcomes.value.filter((o) => o.taskId === t.id || ids.has(o.taskId)).map((o) => o.name),
        ...indicators.value.filter((i) => i.taskId === t.id || ids.has(i.taskId)).map((i) => i.name),
        ...files.value.filter((f) => (f.bizType === 'task' && (f.bizId === t.id || ids.has(f.bizId)))).map((f) => f.name)
      ].join(' ').toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

// ---------- 节点构建 ----------
const fileNode = (f) => ({ id: 'file-' + f.id, type: 'file', title: f.name, sub: f.sizeText, ref: f, refType: 'file', children: [] })

// ---------- 节点构建（按原型结构：项目 → 一级任务 → 二级任务点(叶子) → 目标[任务要点/标志性成果/绩效目标/资金] → 佐证材料） ----------
const showFlagsOf = () => ({ points: show.points, outcomes: show.outcomes, indicators: show.indicators, funds: show.funds, evidence: show.evidence, owner: show.owner, progress: show.progress })
const defaultCtx = () => ({ tasks: allTasks.value, outcomes: outcomes.value, indicators: indicators.value, files: files.value, funds: funds.value, taskMap: taskMap.value, childMap: tasksByParent.value, flags: showFlagsOf() })
const subTasksOf = (t, tasks = allTasks.value, childMap = null) => {
  const map = childMap || (tasks === allTasks.value ? tasksByParent.value : null)
  if (map) return map.get(t.id) || []
  return tasks.filter((c) => c.parentId === t.id).sort((a, c) => (a.sortNo || 0) - (c.sortNo || 0))
}
const leafOfTask = (t, tasks = allTasks.value, childMap = null) => { if (!t) return null; const subs = subTasksOf(t, tasks, childMap); return subs.length ? subs[0] : t }
const statusOfPoint = (t) => (t.status === '已完成' ? '已完成' : (Number(t.progress || 0) > 0 ? '待提交' : '待上传'))
const statusOfPerf = (i) => { const cur = Number(i.current || 0); const tar = Number(i.target || 0); if (cur <= 0) return '待上传'; if (cur >= tar) return '已完成'; if (tar > 0 && cur >= tar * 0.8) return '审核中'; return '未达成' }
const statusOfFund = (budget, used) => (budget <= 0 ? '待上传' : (used >= budget ? '已完成' : (used > 0 ? '审核中' : '待上传')))

const EMPTY_FILES = []
const fundSummaryOf = (ctx) => {
  if (!ctx._fundSummary) {
    const f = ctx.funds || {}
    const sources = f.sources || []
    const yearly = f.yearly || []
    let tb = 0, tu = 0
    for (let i = 0; i < sources.length; i++) tb += Number(sources[i].amount || 0)
    for (let i = 0; i < yearly.length; i++) tu += Number(yearly[i].spent || 0)
    ctx._fundSummary = { totalBudget: tb, totalUsed: tu }
  }
  return ctx._fundSummary
}
const fundFilesOf = (ctx) => {
  if (!ctx._fundFiles) {
    const map = new Map()
    const files = ctx.files || []
    for (let i = 0; i < files.length; i++) {
      const f = files[i]
      if (f.bizType !== 'fund') continue
      let arr = map.get(f.bizId)
      if (!arr) { arr = []; map.set(f.bizId, arr) }
      arr.push(f)
    }
    ctx._fundFiles = map
  }
  return ctx._fundFiles
}
const EMPTY_CHILDREN = []
const EMPTY_MATERIAL_REF = { files: EMPTY_FILES, title: '佐证材料' }
const materialNode = (goalId, mats) => ({
  id: 'mg-' + goalId, type: 'file', title: mats.length ? `佐证材料 · ${mats.length} 份` : '佐证材料 · 0 份',
  sub: mats.length ? mats.slice(0, 2).map((f) => f.name).join('、') : '暂无佐证材料',
  files: mats,
  ref: mats.length ? { files: mats, title: '佐证材料' } : EMPTY_MATERIAL_REF, refType: 'material', children: EMPTY_CHILDREN
})

// 目标节点：挂在叶子任务（二级任务点）下；每个目标节点带一个「佐证材料」子节点
const goalsOfLeaf = (leaf, deepDefault, ctx = defaultCtx()) => {
  const cTasks = ctx.tasks, cOutcomes = ctx.outcomes, cIndicators = ctx.indicators, cFiles = ctx.files, cFunds = ctx.funds, cTaskMap = ctx.taskMap
  const sf = ctx.flags || show
  const top = leaf.parentId ? cTaskMap[leaf.parentId] : leaf
  const owner = leaf.owner || top?.owner || ''
  const goals = []
  if (sf.points) {
    const mats = cFiles.length ? cFiles.filter((f) => f.bizType === 'task' && f.bizId === leaf.id) : EMPTY_FILES
    goals.push({
      id: 'pt-' + leaf.id, type: 'point', title: leaf.name, code: '任务要点', sub: owner ? `负责人 ${owner}` : '任务要点',
      status: statusOfPoint(leaf), progress: sf.progress ? (leaf.progress ?? 0) : undefined,
      badge: mats.length ? `佐证 ${mats.length}` : '',
      ref: leaf, refType: 'point', children: sf.evidence ? [materialNode('pt-' + leaf.id, mats)] : [], defaultExpanded: deepDefault
    })
  }
  if (sf.outcomes && cOutcomes.length) {
    cOutcomes.forEach((o) => {
      const ol = leafOfTask(cTaskMap[o.taskId], cTasks, ctx.childMap)
      if (!ol || ol.id !== leaf.id) return
      const mats = cFiles.length ? cFiles.filter((f) => f.bizType === 'outcome' && f.bizId === o.id) : EMPTY_FILES
      goals.push({
        id: 'oc-' + o.id, type: 'outcome', title: o.name, code: '标志性成果',
        sub: `${o.type || ''}${o.level ? ' · ' + o.level : ''}${o.finishDate ? ' · ' + fmtDate(o.finishDate) : ''}`,
        status: mats.length ? '已完成' : '待上传', badge: mats.length ? `佐证 ${mats.length}` : '',
        ref: o, refType: 'outcome', children: sf.evidence ? [materialNode('oc-' + o.id, mats)] : [], defaultExpanded: deepDefault
      })
    })
  }
  if (sf.indicators && cIndicators.length) {
    cIndicators.forEach((i) => {
      const il = leafOfTask(cTaskMap[i.taskId], cTasks, ctx.childMap)
      if (!il || il.id !== leaf.id) return
      const mats = cFiles.length ? cFiles.filter((f) => f.bizType === 'indicator' && f.bizId === i.id) : EMPTY_FILES
      goals.push({
        id: 'pf-' + i.id, type: 'indicator', title: i.name, code: '绩效目标',
        sub: `${fmtNum(i.current, 2)} / ${fmtNum(i.target, 2)} ${i.unit}`, status: statusOfPerf(i),
        badge: mats.length ? `佐证 ${mats.length}` : '',
        ref: i, refType: 'indicator', children: sf.evidence ? [materialNode('pf-' + i.id, mats)] : [], defaultExpanded: deepDefault
      })
    })
  }
  if (sf.funds && top && leafOfTask(top, cTasks, ctx.childMap)?.id === leaf.id) {
    // 资金目标：每个一级任务按权重分摊全校预算，挂在首个叶子任务下
    const __fs = fundSummaryOf(ctx)
    const totalBudget = __fs.totalBudget
    const totalUsed = __fs.totalUsed
    const w = (Number(top.weight) || 10) / 100
    const budget = Math.round(totalBudget * w)
    const used = Math.round(totalUsed * w)
    const useRate = budget > 0 ? Math.round((used / budget) * 100) : 0
    const __details = cFunds.details || []
    let fundMats = EMPTY_FILES
    if (__details.length) {
      const __map = fundFilesOf(ctx)
      const __arr = []
      for (let i = 0; i < __details.length; i++) {
        const __fs2 = __map.get(__details[i].id)
        if (__fs2) { for (let j = 0; j < __fs2.length; j++) __arr.push(__fs2[j]) }
      }
      fundMats = __arr
    }
    goals.push({
      id: 'fd-' + top.id, type: 'fund', title: '建设资金预算与执行', code: '资金',
      sub: `预算 ${fmtNum(budget)} 万 · 已支出 ${fmtNum(used)} 万 · 使用率 ${useRate}%`,
      status: statusOfFund(budget, used), progress: sf.progress ? useRate : undefined,
      badge: fundMats.length ? `佐证 ${fundMats.length}` : '',
      ref: { budget, used, useRate, topId: top.id, topName: top.name }, refType: 'fund',
      children: sf.evidence ? [materialNode('fd-' + top.id, fundMats)] : [], defaultExpanded: deepDefault
    })
  }
  return goals
}

const buildTaskNode = (t, opts = {}) => {
  const ctx = opts.ctx || defaultCtx()
  const full = opts.full || isProvince.value
  const deep = opts.deep ?? (level.value >= 9 || full)
  const children = []
  if (level.value >= 3 || full) {
    const subs = subTasksOf(t, ctx.tasks, ctx.childMap)
    if (subs.length) {
      subs.forEach((c) => children.push(buildTaskNode(c, { ...opts, ctx, defaultExpanded: opts.defaultExpanded === false ? false : (deep || !!opts.expandChild), deep, expandChild: deep })))
    } else {
      children.push(...goalsOfLeaf(t, opts.defaultExpanded === false ? false : deep, ctx))
    }
  }
  const sf = ctx.flags || show
  let subText = ''
  if (sf.owner && t.owner) subText = t.owner
  if (t.weight) {
    const wt = '权重 ' + fmtNum(t.weight, 0) + '%'
    subText = subText ? subText + ' · ' + wt : wt
  }
  return {
    id: 'task-' + t.id, type: 'task', title: t.name, code: t.code, sub: subText,
    status: t.status, progress: sf.progress ? (t.progress ?? 0) : undefined,
    badge: t.level === 2 ? '二级任务点' : '',
    ref: t, refType: 'task', children, sid: ctx.sid || null,
    defaultExpanded: opts.defaultExpanded ?? false
  }
}

const rootNode = computed(() => {
  const filtering = !!keyword.value || statusFilter.value.length > 0 || !!ownerFilter.value
  const l1 = filteredL1.value
  // 默认展示三级（项目 → 一级任务 → 二级任务点）；目标（要点/成果/绩效/资金）与佐证材料默认隐藏，用户点击节点下方按钮手动展开
  const singleView = view.value === 'single'
  const expandTasks = filtering || level.value >= 3
  // ctx 只构建一次（大图时每个任务都构建一次 taskMap/childMap 会非常慢）
  const ctx = defaultCtx()
  const children = l1.map((t, i) => buildTaskNode(t, {
    ctx,
    // 单任务展开视图：只默认展开第一条一级任务，点击展开其他任务时自动收起同层级任务
    defaultExpanded: singleView ? (i === 0 && level.value >= 3) : (expandTasks && level.value >= 3),
    deep: level.value >= 9, expandChild: false
  }))
  return {
    id: 'project', type: 'project', title: `${school.value.shortName || school.value.name || '院校'} · 双高建设项目`,
    sub: `${school.value.type || ''}双高 · ${school.value.code || ''} · 负责人 ${school.value.leader || '—'}`.trim(),
    badge: `任务 ${allTasks.value.length} 项`, ref: null, children, defaultExpanded: true
  }
})

// ---------- 管理端「全部院校（全省 20 所）」图谱 ----------
const provFiltered = computed(() => {
  const kw = keyword.value.toLowerCase()
  const of = ownerFilter.value
  const sf = statusFilter.value
  return provSchools.value.map((g) => {
    const tasks = g.tasks || []
    const ctx = {
      tasks, outcomes: g.outcomes || [], indicators: g.indicators || [], files: g.files || [],
      funds: g.funds || { sources: [], yearly: [], details: [] },
      taskMap: Object.fromEntries(tasks.map((t) => [t.id, t])),
      childMap: (() => { const m = new Map(); tasks.forEach((t) => { if (t.parentId == null) return; let a = m.get(t.parentId); if (!a) { a = []; m.set(t.parentId, a) } a.push(t) }); m.forEach((a) => { if (a.length > 1) a.sort((x, y) => (x.sortNo || 0) - (y.sortNo || 0)) }); return m })(),
      sid: g.school?.id, schoolName: g.school?.shortName || g.school?.name
    }
    const l1 = tasks.filter((t) => t.level === 1).filter((t) => {
      const l2s = tasks.filter((c) => c.parentId === t.id)
      if (of && t.owner !== of && !l2s.some((c) => c.owner === of)) return false
      if (sf.length && ![t, ...l2s].some((x) => sf.includes(x.status))) return false
      if (kw) {
        const hay = [t.name, t.code, t.owner || '', ...l2s.map((c) => c.name + ' ' + (c.owner || '')), ...ctx.outcomes.filter((o) => o.taskId === t.id || l2s.some((c) => c.id === o.taskId)).map((o) => o.name)].join(' ').toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
    return { g, ctx, l1 }
  }).filter((x) => x.l1.length)
})
const provinceRoot = computed(() => {
  const groups = provFiltered.value
  const children = groups.map(({ g, ctx, l1 }) => {
    const sch = g.school || {}
    const tasks = ctx.tasks
    const avg = l1.length ? Math.round(l1.reduce((a, t) => a + Number(t.progress || 0), 0) / l1.length) : 0
    const lv = level.value
    const taskNodes = l1.map((t) => buildTaskNode(t, { ctx, defaultExpanded: lv >= 9, deep: lv >= 9, expandChild: false }))
    return {
      id: 'school-' + sch.id, type: 'school', title: sch.name || '—', code: sch.code,
      sub: `${sch.type || ''}双高 · ${sch.area || ''} · 负责人 ${sch.leader || '—'}`,
      badge: `任务 ${l1.length} 项`, progress: show.progress ? avg : undefined,
      sid: sch.id, ref: sch, refType: 'school', children: taskNodes, defaultExpanded: lv >= 3
    }
  })
  const allL1 = groups.flatMap((x) => x.l1)
  const avgAll = allL1.length ? Math.round(allL1.reduce((a, t) => a + Number(t.progress || 0), 0) / allL1.length) : 0
  return {
    id: 'province', type: 'project', title: '全省双高院校建设任务图谱',
    sub: `甘肃省教育厅 · 2025—2029 · ${groups.length} 所双高院校`,
    badge: `院校 ${groups.length} 所`, progress: show.progress ? avgAll : undefined,
    ref: null, children, defaultExpanded: true
  }
})

// 分组节点：entries = [{ t, ctx }]（ctx 缺省时使用当前单校上下文；全省视图按院校传入各自 ctx）
const groupNode = (id, title, sub, entries, expandFirst = false) => {
  const filtering = !!keyword.value || statusFilter.value.length > 0 || !!ownerFilter.value
  const fallbackCtx = entries.some((e) => !e.ctx) ? defaultCtx() : null
  return {
    id, type: 'group', title, sub, badge: `${entries.length} 项`,
    children: entries.map((e) => buildTaskNode(e.t, {
      ctx: e.ctx || fallbackCtx,
      defaultExpanded: level.value >= 3 || expandFirst || filtering,
      deep: level.value >= 9, expandChild: false
    })),
    defaultExpanded: true
  }
}

// 按负责人 / 部门
const ownerGroups = computed(() => {
  const map = new Map()
  filteredL1.value.forEach((t) => { const k = t.owner || '未指定'; if (!map.has(k)) map.set(k, []); map.get(k).push(t) })
  return [...map.entries()].map(([k, tasks]) => ({ key: k, tasks }))
})
const selectedOwner = ref('')
watch(ownerGroups, (g) => { if (!g.some((x) => x.key === selectedOwner.value)) selectedOwner.value = g[0]?.key || '' }, { immediate: true })
const ownerGroupNode = computed(() => {
  const g = ownerGroups.value.find((x) => x.key === selectedOwner.value)
  return g ? groupNode('grp-owner', `负责人 · ${g.key}`, `一级建设任务 ${g.tasks.length} 项`, g.tasks.map((t) => ({ t })), true) : null
})

const deptGroups = computed(() => {
  const map = new Map()
  filteredL1.value.forEach((t) => { const k = ownerDept(t.owner); if (!map.has(k)) map.set(k, []); map.get(k).push(t) })
  return [...map.entries()].map(([k, tasks]) => ({ key: k, tasks }))
})
const selectedDept = ref('')
watch(deptGroups, (g) => { if (!g.some((x) => x.key === selectedDept.value)) selectedDept.value = g[0]?.key || '' }, { immediate: true })
const deptGroupNode = computed(() => {
  const g = deptGroups.value.find((x) => x.key === selectedDept.value)
  return g ? groupNode('grp-dept', `负责部门 · ${g.key}`, `一级建设任务 ${g.tasks.length} 项`, g.tasks.map((t) => ({ t })), true) : null
})

// 按年度（按一级任务序号循环分配 2025 / 2026 / 2027，与原型一致）
const YEARS = [2025, 2026, 2027]
const yearNodes = computed(() => YEARS.map((y) => {
  const tasks = filteredL1.value.filter((t) => {
    const idx = allTasks.value.filter((x) => x.level === 1).findIndex((x) => x.id === t.id)
    return 2025 + (idx % 3) === y
  })
  return groupNode('grp-year-' + y, `${y} 年度`, `建设任务 ${tasks.length} 项`, tasks.map((t) => ({ t })))
}))

// 按状态
const STATUS_GROUPS = [
  { key: '已延期', label: '异常（已延期）' },
  { key: '未开始', label: '待办（未开始）' },
  { key: '进行中', label: '进行中' },
  { key: '已完成', label: '已完成' }
]
const statusNodes = computed(() => STATUS_GROUPS.map((g) => {
  const tasks = filteredL1.value.filter((t) => t.status === g.key)
  return groupNode('grp-st-' + g.key, g.label, g.key === '已延期' ? '需重点关注与催办' : '一级建设任务', tasks.map((t) => ({ t })))
}))

// 全省视图（按负责人 / 部门 / 年度 / 状态）：把各院校筛选后的一级任务汇总分组，每项携带各自院校 ctx
const provEntries = computed(() => {
  const out = []
  const groups = provFiltered.value
  for (let i = 0; i < groups.length; i++) {
    const { ctx, l1 } = groups[i]
    for (let j = 0; j < l1.length; j++) out.push({ t: l1[j], ctx })
  }
  return out
})
const provOwnerNodes = computed(() => {
  const map = new Map()
  provEntries.value.forEach((e) => { const k = e.t.owner || '未指定'; if (!map.has(k)) map.set(k, []); map.get(k).push(e) })
  return [...map.entries()].map(([k, entries]) => groupNode('prov-owner-' + k, `负责人 · ${k}`, `一级建设任务 ${entries.length} 项`, entries))
})
const provDeptNodes = computed(() => {
  const map = new Map()
  provEntries.value.forEach((e) => { const k = ownerDept(e.t.owner); if (!map.has(k)) map.set(k, []); map.get(k).push(e) })
  return [...map.entries()].map(([k, entries]) => groupNode('prov-dept-' + k, `负责部门 · ${k}`, `一级建设任务 ${entries.length} 项`, entries))
})
const provYearNodes = computed(() => YEARS.map((y, yi) => {
  const entries = provEntries.value.filter((e, idx) => idx % 3 === yi)
  return groupNode('prov-year-' + y, `${y} 年度`, `建设任务 ${entries.length} 项`, entries)
}))
const provStatusNodes = computed(() => STATUS_GROUPS.map((g) => {
  const entries = provEntries.value.filter((e) => e.t.status === g.key)
  return groupNode('prov-st-' + g.key, g.label, g.key === '已延期' ? '需重点关注与催办' : '一级建设任务', entries)
}))
// 全省「按单院校展开」：每所筛选后的院校各自作为一棵单校树，单条线展开——默认只展开首所院校及其首条一级任务，展开其他院校/同级任务时自动收起
const provSchoolTrees = computed(() => {
  const lv = level.value
  return provFiltered.value.map(({ g, ctx, l1 }, si) => {
    const sch = g.school || {}
    const avg = l1.length ? Math.round(l1.reduce((a, t) => a + Number(t.progress || 0), 0) / l1.length) : 0
    const taskNodes = l1.map((t, i) => buildTaskNode(t, {
      ctx,
      defaultExpanded: i === 0 && lv >= 3,
      deep: lv >= 9, expandChild: false
    }))
    return {
      id: 'school-' + sch.id, type: 'school', title: sch.name || '—', code: sch.code,
      sub: `${sch.type || ''}双高 · ${sch.area || ''} · 负责人 ${sch.leader || '—'}`,
      badge: `任务 ${l1.length} 项`, progress: show.progress ? avg : undefined,
      sid: sch.id, ref: sch, refType: 'school', children: taskNodes,
      defaultExpanded: si === 0 && lv >= 3
    }
  })
})

const hasResult = computed(() => (isProvince.value ? provFiltered.value.length > 0 : filteredL1.value.length > 0))

const clearFilters = () => {
  keywordInput.value = ''
  keyword.value = ''
  statusFilter.value = []
  ownerFilter.value = ''
}

// ---------- 节点显示设置 ----------

/* ==================== Canvas 图谱渲染引擎 ==================== */
// 节点层级配色：按层级区分（0=项目根 → 19），预留 20 个颜色；卡片 / 图标 / hover 阴影 / 抽屉统一使用
const LEVEL_HUES = [166, 214, 268, 28, 338, 190, 300, 48, 120, 240, 88, 205, 325, 10, 255, 150, 70, 285, 100, 220]
const LEVEL_ACCENTS = ['#24b291', '#2462b2', '#6624b2', '#b26624', '#b22458', '#249ab2', '#b224b2', '#b29624', '#24b224', '#2424b2', '#70b224', '#2477b2', '#b22477', '#b23c24', '#4824b2', '#24b26b', '#9ab224', '#8e24b2', '#54b224', '#2454b2']
const LEVEL_TINTS = ['#dcf9f2', '#dce9f9', '#eadcf9', '#f9eadc', '#f9dce7', '#dcf4f9', '#f9dcf9', '#f9f3dc', '#dcf9dc', '#dcdcf9', '#ecf9dc', '#dcedf9', '#f9dced', '#f9e1dc', '#e3dcf9', '#dcf9eb', '#f4f9dc', '#f2dcf9', '#e6f9dc', '#dce6f9']
const LEVEL_COUNT = LEVEL_ACCENTS.length
const lvOf = (depth) => (((Number(depth) || 0) % LEVEL_COUNT) + LEVEL_COUNT) % LEVEL_COUNT
const levelStyle = (depth) => { const i = lvOf(depth); return { accent: LEVEL_ACCENTS[i], tint: LEVEL_TINTS[i], hue: LEVEL_HUES[i] } }

// 层级化 3D 图标：每级一套同色系图标（assets/theme/levels/l00..l19/<icon>.png），卡片与抽屉共用
const levelIconMods = import.meta.glob('./assets/theme/levels/*/*.png', { eager: true, import: 'default' })
const LEVEL_ICON_URL = {}
for (const [path, url] of Object.entries(levelIconMods)) {
  const seg = path.split('/')
  const lv = parseInt(seg[seg.length - 2].replace('l', ''), 10)
  const name = seg[seg.length - 1].replace('.png', '')
  if (!LEVEL_ICON_URL[lv]) LEVEL_ICON_URL[lv] = {}
  LEVEL_ICON_URL[lv][name] = url
}
const TYPE_ICON = { project: 'office-building', group: 'network-topology', task: 'checklist-doc', point: 'document-analytics', outcome: 'trophy-award', indicator: 'data-visualization', fund: 'approval-stamp', file: 'document-search' }
const LEVEL_IMG = {}
const getLevelImg = (depth, type) => {
  const lv = lvOf(depth)
  const key = TYPE_ICON[type] || type
  if (!LEVEL_IMG[lv]) LEVEL_IMG[lv] = {}
  if (LEVEL_IMG[lv][key] !== undefined) return LEVEL_IMG[lv][key]
  const url = LEVEL_ICON_URL[lv]?.[key]
  if (!url) { LEVEL_IMG[lv][key] = null; return null }
  const im = new Image()
  im.onload = () => { clearCardCache(); requestDraw() }
  im.src = url
  LEVEL_IMG[lv][key] = im
  return im
}
const levelIconUrl = (depth, type) => LEVEL_ICON_URL[lvOf(depth)]?.[TYPE_ICON[type] || type] || ''
const FONT = '"PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif'

// 异形卡片插图：直接用本包现有主题 3D 素材（jade / danxia 两套，随 data-brand 切换）
const cardImgJadeMods = import.meta.glob('./assets/theme/jade/*.png', { eager: true, import: 'default' })
const cardImgDanxiaMods = import.meta.glob('./assets/theme/danxia/*.png', { eager: true, import: 'default' })
const toCardImgMap = (mods) => {
  const m = {}
  for (const [p, u] of Object.entries(mods)) m[p.split('/').pop().replace('.png', '')] = u
  return m
}
const CARD_IMG = { jade: toCardImgMap(cardImgJadeMods), danxia: toCardImgMap(cardImgDanxiaMods) }
const CARD_IMG_NAMES = {
  project: 'decor-campus', school: 'decor-campus', group: 'decor-blocks',
  task1: 'decor-target', task2: 'decor-rocket', point: 'decor-growth',
  outcome: 'trophy-award', indicator: 'data-visualization', fund: 'decor-chip', file: 'decor-cloud'
}
const CARD_IMG_CACHE = {}
const cardImgKeyOf = (n) => {
  if (n.type === 'project') return 'project'
  if (n.type === 'school') return 'school'
  if (n.type === 'group') return 'group'
  if (n.type === 'task') return n.badge === '二级任务点' ? 'task2' : 'task1'
  if (n.type === 'point' || n.type === 'outcome' || n.type === 'indicator' || n.type === 'fund') return n.type
  return 'file'
}
const getCardImg = (n) => {
  const brand = (typeof document !== 'undefined' && document.documentElement.dataset.brand) || 'jade'
  const name = CARD_IMG_NAMES[cardImgKeyOf(n)]
  const key = brand + '/' + name
  if (CARD_IMG_CACHE[key] !== undefined) return CARD_IMG_CACHE[key]
  const url = (CARD_IMG[brand] && CARD_IMG[brand][name]) || (CARD_IMG.jade && CARD_IMG.jade[name])
  if (!url) { CARD_IMG_CACHE[key] = null; return null }
  const im = new Image()
  im.onload = () => { clearCardCache(); requestDraw() }
  im.src = url
  CARD_IMG_CACHE[key] = im
  return im
}
// 左下角图例条目（颜色与卡片层级 / 顶部图例一致）
const LEGEND_ITEMS = [
  { key: 'project', label: '建设项目', color: levelStyle(0).accent, showKey: 'project' },
  { key: 'school', label: '院校', color: levelStyle(1).accent },
  { key: 'group', label: '分组', color: levelStyle(0).accent },
  { key: 'task1', label: '一级任务', color: levelStyle(1).accent, showKey: 'tasks' },
  { key: 'task2', label: '二级任务点', color: levelStyle(2).accent, showKey: 'subtasks' },
  { key: 'point', label: '任务要点', color: 'var(--td-brand-color-4)', showKey: 'points' },
  { key: 'outcome', label: '标志性成果', color: 'var(--td-brand-color-7)', showKey: 'outcomes' },
  { key: 'indicator', label: '绩效目标', color: 'var(--td-brand-color-5)', showKey: 'indicators' },
  { key: 'fund', label: '建设资金', color: 'var(--td-brand-color-8)', showKey: 'funds' },
  { key: 'file', label: '佐证材料', color: 'var(--td-text-color-placeholder)', showKey: 'evidence' }
]

// 调色板：从主题 Token 读取（青绿 / 丹霞红自动联动）
let PAL = null
let PAL_BRAND = ''
const readPal = () => {
  const brand = (typeof document !== 'undefined' && document.documentElement.dataset.brand) || 'jade'
  if (PAL && PAL_BRAND === brand) return PAL
  const cs = getComputedStyle(document.documentElement)
  const v = (n, fb) => (cs.getPropertyValue(n) || '').trim() || fb
  PAL = {
    b1: v('--td-brand-color-1', '#e9faf5'), b2: v('--td-brand-color-2', '#c9f3e8'), b3: v('--td-brand-color-3', '#9de8d9'),
    b4: v('--td-brand-color-4', '#6bd9c5'), b5: v('--td-brand-color-5', '#37cbae'), b6: v('--td-brand-color-6', '#16c2a3'),
    b7: v('--td-brand-color-7', '#12a98d'), b8: v('--td-brand-color-8', '#0e8b74'), b9: v('--td-brand-color-9', '#0a6f5d'),
    ink: v('--td-text-color-primary', '#16202b'), ink2: v('--td-text-color-secondary', '#5a6b7a'), ink3: v('--td-text-color-placeholder', '#93a3b1'),
    ok1: v('--td-success-color-light', '#e3f9e9'), ok5: v('--td-success-color-5', '#2ba471'), ok7: v('--td-success-color-active', '#006c45'),
    wn1: v('--td-warning-color-light', '#fff1e9'), wn5: v('--td-warning-color-5', '#e37318'), wn7: v('--td-warning-color-active', '#be5a00'),
    er1: v('--td-error-color-light', '#fff0ed'), er5: v('--td-error-color-5', '#f6685d'), er7: v('--td-error-color-active', '#ad352f')
  }
  PAL_BRAND = brand
  return PAL
}
const TYPE_LABEL = (n) => {
  if (n.type === 'project') return '建设项目'
  if (n.type === 'school') return '院校'
  if (n.type === 'group') return '分组'
  if (n.type === 'task') return n.badge === '二级任务点' ? '二级任务点' : '一级任务'
  if (n.type === 'point') return '任务要点'
  if (n.type === 'outcome') return '标志性成果'
  if (n.type === 'indicator') return '绩效目标'
  if (n.type === 'fund') return '建设资金'
  return '佐证材料'
}
const alphaColor = (hex, a) => {
  let h = String(hex || '#0e8b74').trim().replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const num = parseInt(h, 16)
  if (isNaN(num)) return hex
  return `rgba(${(num >> 16) & 255},${(num >> 8) & 255},${num & 255},${a})`
}
const mixColor = (a, b, t) => {
  const parse = (hex) => {
    let h = String(hex || '#ffffff').replace('#', '')
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    const num = parseInt(h, 16)
    return isNaN(num) ? [255, 255, 255] : [(num >> 16) & 255, (num >> 8) & 255, num & 255]
  }
  const ca = parse(a), cb = parse(b)
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}
// 层级配色：同一层级同一颜色（预留 20 级），不同层级颜色差异明显
const LOD_CARD_BG = LEVEL_TINTS.map((t) => mixColor(t, '#ffffff', 0.28))
const typeStyle = (n, p, depth = 0) => {
  const ls = levelStyle(depth)
  return { accent: ls.accent, tint: ls.tint }
}

// ---------- 展开状态 ----------
const expandedMap = reactive({})
const isExpanded = (n) => (expandedMap[n.id] !== undefined ? expandedMap[n.id] : !!n.defaultExpanded) && !!(n.children && n.children.length)
// 图例显隐：隐藏「建设项目 / 建设任务 / 二级任务点」时把该层节点剪掉、子节点上提（与双高平台 /admin/graph 一致）
const pruneByShow = (nodes) => (nodes || []).flatMap((n) => {
  const children = n.children && n.children.length ? pruneByShow(n.children) : n.children
  if (n.type === 'project' && !show.project) return children || []
  if (n.type === 'task' && n.ref && n.ref.level === 1 && !show.tasks) return children || []
  if (n.type === 'task' && n.ref && n.ref.level === 2 && !show.subtasks) return children || []
  return [{ ...n, children }]
})
const treeSet = computed(() => {
  let trees = []
  if (isProvince.value) {
    if (view.value === 'type') trees = provinceRoot.value ? [provinceRoot.value] : []
    else if (view.value === 'school') trees = provSchoolTrees.value
    else if (view.value === 'owner') trees = provOwnerNodes.value
    else if (view.value === 'dept') trees = provDeptNodes.value
    else if (view.value === 'year') trees = provYearNodes.value
    else if (view.value === 'status') trees = provStatusNodes.value
  } else if (view.value === 'type' || view.value === 'single') trees = rootNode.value ? [rootNode.value] : []
  else if (view.value === 'owner') trees = ownerGroupNode.value ? [ownerGroupNode.value] : []
  else if (view.value === 'dept') trees = deptGroupNode.value ? [deptGroupNode.value] : []
  else if (view.value === 'year') trees = yearNodes.value
  else if (view.value === 'status') trees = statusNodes.value
  // 快路径：结构开关全开时不复制节点（百万节点性能）
  if (show.project && show.tasks && show.subtasks) return trees
  return pruneByShow(trees)
})
const resetExpansion = () => {
  // 只清空显式展开/收起记录；默认展开状态由 isExpanded 回退读 node.defaultExpanded
  // （百万节点时避免给每个节点写 reactive 键）
  const keys = Object.keys(expandedMap)
  for (let i = 0; i < keys.length; i++) delete expandedMap[keys[i]]
}

// ---------- 文本 / 尺寸工具 ----------
let mctx = null
const getM = () => { if (!mctx) mctx = document.createElement('canvas').getContext('2d'); return mctx }
const wrapLines = (ctx, text, maxW, maxLines) => {
  const chars = [...String(text || '')]
  const lines = []
  let cur = ''
  for (const ch of chars) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      lines.push(cur); cur = ch
      if (lines.length === maxLines) break
    } else cur += ch
  }
  if (lines.length < maxLines && cur) lines.push(cur)
  if (lines.join('').length < chars.length && lines.length) {
    let last = lines[lines.length - 1]
    while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1)
    lines[lines.length - 1] = last + '…'
  }
  return lines
}
const BOX_PROJECT = { w: 410, h: 187 }
const BOX_GROUP = { w: 388, h: 187 }
const BOX_TASK = { w: 365, h: 187 }
const BOX_FILE_3 = { w: 365, h: 187 }
const BOX_FILE_4 = { w: 365, h: 214 }
const BOX_FILE_5 = { w: 365, h: 242 }
const BOX_FILE_6 = { w: 365, h: 269 }
const nodeBox = (n) => {
  if (n.type === 'project') return BOX_PROJECT
  if (n.type === 'group') return BOX_GROUP
  // 佐证材料卡片：1~4 行与其它节点同高；5 行 184；超过 5 行（含“还有 n 份”）204
  if (n.type === 'file') {
    const cnt = n.files ? n.files.length : 0
    // 与其它节点一致：标签下方预留标题行高度后再排清单；1~3 行保持默认 164，4/5/超5行分别 188/212/236
    return cnt <= 3 ? BOX_FILE_3 : (cnt === 4 ? BOX_FILE_4 : (cnt === 5 ? BOX_FILE_5 : BOX_FILE_6))
  }
  return BOX_TASK
}

// ---------- 布局引擎（往下：行/列树；往右：左根右列） ----------
const PAD = 39
let layout = { items: [], width: 0, height: 0 }
let layoutVersion = 0
let spatialGrid = null
let spatialDirty = true
let panCache = null
let lastDrawMs = 0
const LARGE_GRAPH_LIMIT = 2000
// 大图（节点数 > LARGE_GRAPH_LIMIT）走 LOD 简化绘制；节点阴影默认大图关闭，小图开启，可用功能开关 / features.shadows 显式覆盖
const layoutLarge = ref(false)
const shadowsOn = computed(() => (shadowOverride.value !== null ? shadowOverride.value : !layoutLarge.value))
const flowActive = () => F.value.flowDots
// 使用 dagre 进行组织架构式分层布局（TB 向下 / LR 向右），同层对齐、父节点居中于子节点之上
let layoutAnim = null
let animAnchor = null
let viewAnim = null
// 展开新节点的全局淡入进度（由 tick 统一推进，避免百万节点时每帧逐个写 alpha）
let freshFade = 1
// 每次布局过渡的淡入代次：只有属于当前代次的节点才跟随 freshFade，旧节点自动保持不透明，无需来回清除标记
let freshAnimGen = 0
const itemAlpha = (it) => ((it.fgen === freshAnimGen || (layout.freshAll && layout.freshGen === freshAnimGen && it !== layout.keepItem)) ? freshFade : (it.alpha === undefined ? 1 : it.alpha))
// 锚点接管平移后，在用户主动操作视图（拖拽 / 滚轮 / 缩放 / 定位）前暂停 clampPan：
// 否则布局过渡结束（layoutAnim 置空）后的下一帧会用新布局范围夹逼，把刚锚定的节点突然拉回视口内
let anchorHoldPan = false
const largestItem = () => { let m = null; layout.items.forEach((it) => { if (!m || it.w * it.h > m.w * m.h) m = it }); return m }
const stopLayoutAnim = () => { if (layoutAnim) { cancelAnimationFrame(layoutAnim.raf); layoutAnim = null }; freshFade = 1 }
const cancelViewAnim = () => { if (viewAnim) { cancelAnimationFrame(viewAnim.raf); viewAnim = null } }
// 按锚点节点重算平移量，使其在屏幕上的位置保持不变；需在 layout 已替换为新布局后调用
const applyAnchorPan = () => {
  if (!animAnchor || !canvasW) return false
  const a = (layout.byId && layout.byId.get(animAnchor.id)) || layout.items.find((it) => it.id === animAnchor.id) || largestItem()
  if (!a) return false
  const z = effZ()
  panX.value = animAnchor.sx - (a.x + a.w / 2) * z - (canvasW - layout.width * z) / 2
  panY.value = animAnchor.sy - (a.y + a.h / 2) * z - TOP_PAD
  anchorHoldPan = true
  return true
}

const startLayoutAnim = (dur = 300) => {
  stopLayoutAnim()
  const t0 = performance.now()
  layoutAnim = { raf: 0 }
  // 只有位置会变化的节点参与逐帧插值（computeLayout 时已收集到 layout.moving）：
  // 百万节点整图展开时 33 万新节点直接在目标位置淡入，不逐帧遍历、也不在结束帧全量回写
  const moving = layout.moving || EMPTY_CHILDREN
  freshFade = 0
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur)
    const e = 1 - Math.pow(1 - k, 3)
    for (let i = 0; i < moving.length; i++) {
      const it = moving[i]
      it.x = it.sx + (it.tx - it.sx) * e
      it.y = it.sy + (it.ty - it.sy) * e
    }
    freshFade = Math.max(0, Math.min(1, k * 1.5))
    // 展开 / 收起时保持锚点节点在屏幕上的位置稳定，避免整棵树跳动
    applyAnchorPan()
    requestDraw()
    if (k < 1) {
      layoutAnim.raf = requestAnimationFrame(tick)
    } else {
      for (let i = 0; i < moving.length; i++) { const it = moving[i]; it.x = it.tx; it.y = it.ty }
      freshFade = 1
      layoutAnim = null
      animAnchor = null
      requestDraw()
    }
  }
  layoutAnim.raf = requestAnimationFrame(tick)
}

const LT_POOL = []
let ltPoolN = 0
const layoutTrees = (trees, isLR, expandedFn) => {
  ltPoolN = 0
  if (!trees || !trees.length) return { items: [], width: 0, height: 0 }
  const items = []
  const SIB_GAP = isLR ? 32 : 43   // 同级节点间距（交叉方向）
  const RANK_GAP = isLR ? 105 : 84  // 层级间距（推进方向）
  const TREE_GAP = isLR ? 55 : 82  // 多棵树之间的间距

  // 递归测量子树在交叉方向占用的总长度（往下：x 轴；往右：y 轴）
  const NO_KIDS = EMPTY_CHILDREN
  // 测量节点对象复用池：大图反复展开收起时避免每次分配 33 万个临时测量对象触发 GC 卡顿
  const measure = (n) => {
    let o = LT_POOL[ltPoolN]
    if (!o) { o = { node: null, w: 0, h: 0, kids: NO_KIDS, arr: null, kt: 0, sz: 1, main: 0, total: 0 }; LT_POOL[ltPoolN] = o }
    ltPoolN++
    const b = nodeBox(n)
    const w = b.w, h = b.h
    const main = isLR ? h : w
    o.node = n; o.w = w; o.h = h; o.main = main
    const exv = expandedMap[n.id]
    const kids = (exv !== undefined ? exv : n.defaultExpanded) && n.children && n.children.length ? n.children : null
    const kc = kids ? kids.length : 0
    if (!kc) { o.kids = NO_KIDS; o.kt = 0; o.sz = 1; o.total = main; return o }
    let ms = o.arr
    if (!ms) { ms = o.arr = [] }
    ms.length = kc
    let sum = 0, sz = 1
    for (let i = 0; i < kc; i++) {
      const m = measure(kids[i])
      ms[i] = m
      sum += m.total; sz += m.sz
    }
    if (kc > 1) sum += SIB_GAP * (kc - 1)
    o.kids = ms; o.kt = sum; o.sz = sz; o.total = main > sum ? main : sum
    return o
  }
  const measured = new Array(trees.length)
  for (let i = 0; i < trees.length; i++) measured[i] = measure(trees[i])

  // 各层级在推进方向的厚度与起始位置
  const rankThick = []
  const collect = (m, d) => {
    const t = isLR ? m.w : m.h
    if (!(rankThick[d] >= t)) rankThick[d] = t
    const kids = m.kids
    for (let i = 0; i < kids.length; i++) collect(kids[i], d + 1)
  }
  for (let i = 0; i < measured.length; i++) collect(measured[i], 0)
  const rankPos = []
  let depthAcc = 0
  for (let d = 0; d < rankThick.length; d++) { rankPos[d] = depthAcc; depthAcc += (rankThick[d] || 0) + RANK_GAP }

  // 放置：父节点居中于自身子节点块；子节点块连续，不会跑到其他父节点下
  let cursor = 0
  const place = (m, d, start, parentIt) => {
    const center = start + m.total / 2
    const x = isLR ? rankPos[d] + (rankThick[d] - m.w) / 2 : center - m.w / 2
    const y = isLR ? center - m.h / 2 : rankPos[d] + (rankThick[d] - m.h) / 2
    const kids = m.kids
    const it = { id: typeof m.node.id === 'string' ? m.node.id : String(m.node.id), node: m.node, x, y, w: m.w, h: m.h, depth: d, children: kids.length ? [] : NO_KIDS, parentId: parentIt ? parentIt.id : null, parent: parentIt || null, st: m.total, kt: m.kt, sz: m.sz }
    if (parentIt) parentIt.children.push(it)
    items.push(it)
    if (kids.length) {
      let cur = center - m.kt / 2
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i]
        place(k, d + 1, cur, it)
        cur += k.total + SIB_GAP
      }
    }
  }
  for (let i = 0; i < measured.length; i++) { place(measured[i], 0, cursor, null); cursor += measured[i].total + TREE_GAP }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (it.x < minX) minX = it.x
    if (it.y < minY) minY = it.y
    const rx = it.x + it.w, by = it.y + it.h
    if (rx > maxX) maxX = rx
    if (by > maxY) maxY = by
  }
  if (!isFinite(minX)) return { items: [], width: 0, height: 0 }
  const dx = PAD - minX
  const dy = PAD - minY
  for (let i = 0; i < items.length; i++) { const it = items[i]; it.x += dx; it.y += dy; it.tx = it.x; it.ty = it.y }
  return { items, width: maxX - minX + PAD * 2, height: maxY - minY + PAD * 2, rankPos, rankThick, dx, dy }
}
const buildLayoutIndex = (items, isLR) => {
  // 各层级节点按交叉轴（往下= x，往右= y）递增排列（layoutTrees 放置顺序天然有序），用于二分查询可见区/命中
  const depths = []
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    const d = it.depth || 0
    const arr = depths[d]
    if (arr) arr.push(it)
    else depths[d] = [it]
  }
  const fanParents = []
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    const kids = it.children
    if (!kids || kids.length <= 48) continue
    let minAxis = Infinity, maxAxis = -Infinity, minChildX = Infinity
    for (let k = 0; k < kids.length; k++) {
      const c = kids[k]
      const ax = isLR ? bodyCenterY(c) : (c.x + c.w / 2)
      if (ax < minAxis) minAxis = ax
      if (ax > maxAxis) maxAxis = ax
      if (c.x < minChildX) minChildX = c.x
    }
    fanParents.push({ it, minAxis, maxAxis, minChildX })
  }
  return { depths, fanParents, isLR }
}
const layoutAxisPos = (it, isLR) => isLR ? (it.ty !== undefined ? it.ty : it.y) : (it.tx !== undefined ? it.tx : it.x)
const lowerBoundAxis = (arr, value, isLR) => {
  let lo = 0, hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (layoutAxisPos(arr[mid], isLR) < value) lo = mid + 1
    else hi = mid
  }
  return lo
}
/** 二分查出视口附近的节点（各层级分别定位区间），复杂度 O(可见数量 + log n) */
const collectVisibleItems = (cull, isLR, pad = 120) => {
  const idx = layout.index
  if (!idx) return []
  // 布局过渡动画期间有节点在位移（大图展开父节点滑向中心）：索引按目标位置 tx/ty 排序，
  // 与动画中当前坐标不一致，二分定位会漏掉/错选节点（父节点会被裁剪掉看不见），改为线性扫描当前坐标。
  // 只有新节点原地淡入（moving 为空）时坐标与索引一致，继续走二分快路径，避免 33 万节点整图展开时每帧全量扫描
  const hasMoving = layoutAnim && layout.moving && layout.moving.length > 0
  // 位移节点很少（如整图展开只有根节点在滑动，其余新节点原地淡入）时仍走索引快路径，再把位移节点单独补进来
  const sparseMoving = hasMoving && layout.items.length > LARGE_GRAPH_LIMIT && layout.moving.length * 20 < layout.items.length
  if (hasMoving && !sparseMoving) {
    const out = []
    const items = layout.items
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      const al = itemAlpha(it)
      if (al <= 0.01) continue
      if (it.x + it.w < cull.x0 - pad || it.x > cull.x1 + pad || it.y + it.h < cull.y0 - pad || it.y > cull.y1 + pad) continue
      out.push(it)
    }
    return out
  }
  const out = []
  const a0 = (isLR ? cull.y0 : cull.x0) - pad
  const a1 = (isLR ? cull.y1 : cull.x1) + pad
  for (let d = 0; d < idx.depths.length; d++) {
    const arr = idx.depths[d]
    if (!arr || !arr.length) continue
    let i = lowerBoundAxis(arr, a0, isLR)
    if (i > 0) i -= 1
    for (; i < arr.length; i++) {
      const it = arr[i]
      const pos = layoutAxisPos(it, isLR)
      if (pos > a1) break
      const size = isLR ? it.h : it.w
      if (pos + size < a0) continue
      if (it.x + it.w < cull.x0 - pad || it.x > cull.x1 + pad || it.y + it.h < cull.y0 - pad || it.y > cull.y1 + pad) continue
      out.push(it)
    }
  }
  if (sparseMoving) {
    const mv = layout.moving
    for (let i = 0; i < mv.length; i++) {
      const it = mv[i]
      if (itemAlpha(it) <= 0.01) continue
      if (it.x + it.w < cull.x0 - pad || it.x > cull.x1 + pad || it.y + it.h < cull.y0 - pad || it.y > cull.y1 + pad) continue
      out.push(it)
    }
  }
  return out
}

let exitAnim = null
const cancelExitAnim = () => {
  if (exitAnim) {
    if (exitAnim.raf) cancelAnimationFrame(exitAnim.raf)
    exitAnim = null
  }
}
const startExitAnim = (exs) => {
  cancelExitAnim()
  if (!exs || !exs.length) return
  const ex = { items: exs, start: typeof performance !== 'undefined' ? performance.now() : 0, duration: 280, raf: 0 }
  exitAnim = ex
  const tick = (now) => {
    if (exitAnim !== ex) return
    if (now - ex.start >= ex.duration) { exitAnim = null; ex.raf = 0; requestDraw(); return }
    requestDraw()
    ex.raf = requestAnimationFrame(tick)
  }
  ex.raf = requestAnimationFrame(tick)
}
const drawExitItems = (ctx, p, z, tier, large) => {
  if (!exitAnim || !exitAnim.items.length) return
  const now = typeof performance !== 'undefined' ? performance.now() : exitAnim.start + exitAnim.duration
  const k = Math.min(1, (now - exitAnim.start) / exitAnim.duration)
  const fade = 1 - k
  if (fade <= 0.01) return
  const ease = 1 - (1 - k) * (1 - k)
  const exItems = exitAnim.items
  // 视口裁剪：大图根节点收起时退场节点可能有上万个，只绘制视口附近的（含余量）
  const zz = viewState.z || z
  const cx0 = -viewState.ox / zz - 260, cx1 = (canvasW - viewState.ox) / zz + 260
  const cy0 = -viewState.oy / zz - 260, cy1 = (canvasH - viewState.oy) / zz + 260
  for (let i = 0; i < exItems.length; i++) {
    const ex = exItems[i]
    const it = ex.it
    // 跟随存活父节点在新布局中的实时位置（新布局整体坐标相对旧布局有平移，锚点又会带动视图平移），
    // 否则退场子节点会被画到错误的世界坐标，看起来像是朝别的父节点飞去
    const tg = ex.target
    const fx = tg ? tg.x - ex.ox : 0
    const fy = tg ? tg.y - ex.oy : 0
    const wx = it.x + fx + ex.dx * ease
    const wy = it.y + fy + ex.dy * ease
    if (wx + it.w < cx0 || wx > cx1 || wy + it.h < cy0 || wy > cy1) continue
    ctx.save()
    ctx.globalAlpha = fade
    ctx.translate(fx + ex.dx * ease, fy + ex.dy * ease)
    if (!large) {
      disableCardShadow = !shadowsOn.value
      drawCard(ctx, it, p, false)
      disableCardShadow = false
    } else if (tier <= 0) {
      disableCardShadow = !shadowsOn.value
      drawCard(ctx, it, p, false)
      disableCardShadow = false
    } else if (tier === 1) {
      drawLodCard(ctx, it, z, 1)
    } else if (tier === 2) {
      drawLodCard(ctx, it, z, 2)
    } else {
      const minW = 1.6 / z
      const minH = 1 / z
      ctx.fillStyle = LEVEL_ACCENTS[lvOf(it.depth || 0)]
      ctx.fillRect(it.x, it.y, Math.max(it.w, minW), Math.max(it.h, minH))
    }
    ctx.restore()
  }
}
// 上一套布局缓存：连续收起 / 展开同一节点（如大图根节点收起后再展开）时直接复用已算好的坐标与空间索引，避免重复跑 layoutTrees
let layoutCache = null
let layoutTreesRef = null
let layoutExpSig = ''
let layoutLastIsLR = false
const expandedSig = () => {
  let s = ''
  for (const k in expandedMap) s += k + '=' + (expandedMap[k] ? '1' : '0') + ';'
  return s
}
// 初始化本次布局的过渡状态（sx/sy/alpha/fresh），返回新增节点数。
// 独立成小函数：热循环更容易被 V8 OSR 优化，避免百万节点首次展开时整段跑在解释器里卡顿
const initTransitionItems = (items, canAnimate, singleOld, prev, moving, byId, gen) => {
  let freshCount = 0
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (byId) byId.set(it.id, it)
    const txx = it.tx !== undefined ? it.tx : it.x
    const tyy = it.ty !== undefined ? it.ty : it.y
    it.tx = txx; it.ty = tyy
    const pv = canAnimate ? (singleOld ? (it.id === singleOld.id ? singleOld : null) : prev.get(it.id)) : null
    if (pv) {
      it.sx = pv.x; it.sy = pv.y; it.fresh = false; it.x = it.sx; it.y = it.sy
      if (moving && (pv.x !== txx || pv.y !== tyy)) moving.push(it)
    } else if (canAnimate) { it.sx = txx; it.sy = tyy; it.fgen = gen; freshCount++; it.x = txx; it.y = tyy }
    else { it.sx = txx; it.sy = tyy; it.fresh = false; it.x = txx; it.y = tyy }
  }
  return freshCount
}
// 增量布局：只切换单个节点时，就地增删其子树并更新布局：
// 1) 子树占位宽度不变：只动该子树，其他节点位置不变；
// 2) 子树占位宽度变化（如二级任务展开 2 个目标节点）：沿祖先链更新占位并就地重排整棵树，不重建 33 万 item 对象/索引
const tryIncrementalToggle = (tn, willOpen, oldItems, oldById, isLR) => {
  if (!tn || !oldItems.length) return false
  const X = oldById && oldById.get(String(tn.id))
  if (!X || !X.parent) return false
  let rankPos = layout.rankPos
  let rankThick = layout.rankThick
  if (!rankPos || !rankThick || !layout.index || !layout.index.depths) return false
  const SIB = isLR ? 32 : 43
  const RANK_GAP = isLR ? 105 : 84
  const d0 = X.depth
  const dxS = layout.dxShift || 0, dyS = layout.dyShift || 0
  const node = X.node
  const b = nodeBox(node)
  const mainDim = isLR ? b.h : b.w
  const oldSt = X.st
  const oldX = X.x, oldY = X.y
  let newTotal = 0, newKt = 0
  let added = []
  let removed = []
  let topKids = []
  let extPos = null, extThick = null
  if (!willOpen) {
    const sz = X.sz || 1
    if (!X.children || !X.children.length) return false
    if (sz - 1 > 200) return false
    newKt = 0; newTotal = mainDim; topKids = []
    const stack = []
    for (let i = X.children.length - 1; i >= 0; i--) stack.push(X.children[i])
    while (stack.length) {
      const it = stack.pop()
      removed.push(it)
      const ks = it.children
      if (ks) for (let i = ks.length - 1; i >= 0; i--) stack.push(ks[i])
    }
    if (removed.length !== sz - 1) return false
  } else {
    const kidsNodes = node.children || []
    if (!kidsNodes.length) return false
    let md = d0
    let ok = true
    const needThick = []
    const measure = (n, d) => {
      if (!ok) return null
      if (d > md) md = d
      const bb = nodeBox(n)
      const th = isLR ? bb.w : bb.h
      if (!(needThick[d] >= th)) needThick[d] = th
      const cs = isExpanded(n) && n.children ? n.children : null
      const kc = cs ? cs.length : 0
      if (!kc) return { node: n, w: bb.w, h: bb.h, kids: null, kt: 0, sz: 1, total: isLR ? bb.h : bb.w }
      const ms = new Array(kc)
      let sum = 0, sz = 1
      for (let i = 0; i < kc; i++) {
        const m = measure(cs[i], d + 1)
        if (!m) return null
        ms[i] = m; sum += m.total; sz += m.sz
        if (sz > 200) { ok = false; return null }
      }
      if (kc > 1) sum += SIB * (kc - 1)
      const main = isLR ? bb.h : bb.w
      return { node: n, w: bb.w, h: bb.h, kids: ms, kt: sum, sz: sz, total: main > sum ? main : sum }
    }
    const ms = []
    let sum = 0, sz = 1
    for (let i = 0; i < kidsNodes.length; i++) {
      const m = measure(kidsNodes[i], d0 + 1)
      if (!m || !ok) return false
      ms.push(m); sum += m.total; sz += m.sz
      if (sz > 200) return false
    }
    if (kidsNodes.length > 1) sum += SIB * (kidsNodes.length - 1)
    newKt = sum
    newTotal = mainDim > sum ? mainDim : sum
    // 需要新增的更深层级：校验/扩展层级厚度与起点
    if (md >= rankThick.length) {
      extThick = rankThick.slice()
      extPos = rankPos.slice()
      for (let d = rankThick.length; d <= md; d++) {
        const need = needThick[d] || 0
        if (!need) return false
        extThick[d] = need
        extPos[d] = d === 0 ? 0 : extPos[d - 1] + extThick[d - 1] + RANK_GAP
        if (extPos[d] == null) return false
      }
      rankThick = extThick; rankPos = extPos
    } else {
      for (let d = d0 + 1; d <= md; d++) {
        const need = needThick[d] || 0
        if (need > rankThick[d] + 0.01) return false
      }
    }
    const buildAdded = (m, d, parentIt) => {
      const it = { id: typeof m.node.id === 'string' ? m.node.id : String(m.node.id), node: m.node, x: 0, y: 0, tx: 0, ty: 0, sx: 0, sy: 0, w: m.w, h: m.h, depth: d, children: [], parentId: parentIt.id, parent: parentIt, st: m.total, kt: m.kt, sz: m.sz, fgen: freshAnimGen }
      added.push(it)
      if (m.kids) for (let i = 0; i < m.kids.length; i++) it.children.push(buildAdded(m.kids[i], d + 1, it))
      return it
    }
    for (let i = 0; i < ms.length; i++) topKids.push(buildAdded(ms[i], d0 + 1, X))
  }
  // 仅支持单树布局：顶层根必须是 items[0]
  const path = []
  let top = X
  while (top.parent) { path.unshift(top); top = top.parent }
  if (top !== oldItems[0]) return false
  let xIdx = 0, curNode = top
  for (let k = 0; k < path.length; k++) {
    const step = path[k]
    const sib = curNode.children || []
    let s = 0
    for (let j = 0; j < sib.length; j++) { if (sib[j] === step) break; s += sib[j].sz || 1 }
    xIdx = xIdx + 1 + s
    curNode = step
  }
  const widthChanged = newTotal !== oldSt
  const rootMain = isLR ? top.h : top.w
  if (widthChanged && !(top.kt >= rootMain)) return false
  // 宽度变化：先暂存祖先链的 kt / st 更新，校验根节点占位后再提交
  let ancestorsUpdate = null
  let newRootSt = top.st
  if (widthChanged) {
    ancestorsUpdate = []
    let childOnPath = X
    let curSt = newTotal
    let A = X.parent
    while (A) {
      const kids = A.children || []
      let kt = 0
      for (let i = 0; i < kids.length; i++) { const c = kids[i]; kt += (c === childOnPath ? curSt : c.st) }
      if (kids.length > 1) kt += SIB * (kids.length - 1)
      const main = isLR ? A.h : A.w
      const st = main > kt ? main : kt
      const changedSt = st !== A.st
      ancestorsUpdate.push({ it: A, kt: kt, st: st })
      newRootSt = st
      childOnPath = A; curSt = st
      if (!changedSt) break
      A = A.parent
    }
    if (ancestorsUpdate.length && top !== ancestorsUpdate[ancestorsUpdate.length - 1].it) newRootSt = top.st
    if (newRootSt !== top.st) {
      const newRootKt = top.kt + (newRootSt - top.st)
      if (!(newRootKt >= rootMain)) return false
    }
  }

  const idx = layout.index
  const depths = idx.depths
  // ---- 提交变更 ----
  if (!willOpen) oldItems.splice(xIdx + 1, removed.length)
  else oldItems.splice(xIdx + 1, 0, ...added)
  X.children = topKids
  const oldXSz = X.sz || 1
  const newXSz = willOpen ? 1 + added.length : 1
  X.sz = newXSz
  if (newXSz !== oldXSz) {
    // 祖先的子树节点数同步增减（多级展开/收起后，上层节点收起时按 sz 计算要移除的后代数）
    const dSz = newXSz - oldXSz
    let P = X.parent
    while (P) { P.sz = (P.sz || 1) + dSz; P = P.parent }
  }
  X.st = newTotal
  X.kt = newKt
  if (ancestorsUpdate) {
    for (let i = 0; i < ancestorsUpdate.length; i++) { const u = ancestorsUpdate[i]; u.it.kt = u.kt; u.it.st = u.st }
  }
  const byId = layout.byId
  if (byId) {
    if (!willOpen) for (let i = 0; i < removed.length; i++) byId.delete(removed[i].id)
    else for (let i = 0; i < added.length; i++) byId.set(added[i].id, added[i])
  }
  const rmIdx = (it) => {
    const arr = depths[it.depth]
    if (!arr) return
    const axis = layoutAxisPos(it, isLR)
    let i = lowerBoundAxis(arr, axis, isLR)
    while (i > 0 && layoutAxisPos(arr[i - 1], isLR) === axis) i--
    for (; i < arr.length && layoutAxisPos(arr[i], isLR) === axis; i++) if (arr[i] === it) { arr.splice(i, 1); break }
  }
  const addIdx = (it) => {
    let arr = depths[it.depth]
    if (!arr) arr = depths[it.depth] = []
    const axis = layoutAxisPos(it, isLR)
    const i = lowerBoundAxis(arr, axis, isLR)
    arr.splice(i, 0, it)
  }
  if (removed.length) for (let i = 0; i < removed.length; i++) rmIdx(removed[i])

  const moving = []
  if (widthChanged) {
    // 就地重排整棵树（不新建 item / measure 对象）；若位移节点过多（几乎全图都会挪），直接落位不逐个做滑动动画
    let snap = false
    const moved = []
    const MOVE_LIMIT = 1500
    const reposition = (it, d, start) => {
      const ox = it.x, oy = it.y
      const c = start + it.st / 2
      const x = (isLR ? rankPos[d] + (rankThick[d] - it.w) / 2 : c - it.w / 2) + dxS
      const y = (isLR ? c - it.h / 2 : rankPos[d] + (rankThick[d] - it.h) / 2) + dyS
      it.x = x; it.y = y; it.tx = x; it.ty = y
      if (!snap && it.fgen !== freshAnimGen && (ox !== x || oy !== y)) {
        moved.push([it, ox, oy])
        if (moved.length > MOVE_LIMIT) { snap = true; moved.length = 0 }
      }
      const kids = it.children
      if (kids && kids.length) {
        let cur = c - (it.kt || 0) / 2
        for (let i = 0; i < kids.length; i++) { const k = kids[i]; reposition(k, d + 1, cur); cur += k.st + SIB }
      }
    }
    reposition(top, 0, 0)
    if (!snap) {
      for (let i = 0; i < moved.length; i++) { const m = moved[i]; const it = m[0]; it.sx = m[1]; it.sy = m[2]; it.x = m[1]; it.y = m[2]; moving.push(it) }
    }
  } else if (willOpen) {
    // 位置不变：只放置新增子树（父节点世界坐标已含整体偏移）
    const center = isLR ? (X.y + X.h / 2) : (X.x + X.w / 2)
    const placeNew = (it, d, start) => {
      const c = start + it.st / 2
      const x = isLR ? rankPos[d] + (rankThick[d] - it.w) / 2 + dxS : c - it.w / 2
      const y = isLR ? c - it.h / 2 : rankPos[d] + (rankThick[d] - it.h) / 2 + dyS
      it.x = x; it.y = y; it.tx = x; it.ty = y
      const kids = it.children
      if (kids && kids.length) {
        let cur = c - (it.kt || 0) / 2
        for (let i = 0; i < kids.length; i++) { const k = kids[i]; placeNew(k, d + 1, cur); cur += k.st + SIB }
      }
    }
    let curStart = center - newKt / 2
    for (let i = 0; i < topKids.length; i++) { placeNew(topKids[i], d0 + 1, curStart); curStart += topKids[i].st + SIB }
  }
  if (added.length) for (let i = 0; i < added.length; i++) addIdx(added[i])

  // 统一维护层级厚度与布局宽高：展开新增了更深层则补齐 rankPos/rankThick；收起后某些层已无节点则厚度归零并裁掉尾部空层
  let ranksChanged = !!extThick
  if (removed.length) {
    for (let d = 0; d < rankThick.length; d++) {
      if (!depths[d] || !depths[d].length) { if (rankThick[d]) { rankThick[d] = 0; ranksChanged = true } }
    }
  }
  let lastD = rankThick.length - 1
  while (lastD > 0 && !(rankThick[lastD] > 0.01)) lastD--
  if (lastD + 1 !== rankThick.length) {
    rankThick.length = lastD + 1
    rankPos.length = lastD + 1
    depths.length = Math.min(depths.length, lastD + 1)
    ranksChanged = true
  }
  const rootStChanged = newRootSt !== top.st && widthChanged
  if (widthChanged || ranksChanged || rootStChanged) {
    // 单树：占位轴 = 根 st + 2*PAD，层级轴 = 各层厚度和 + 间距 + 2*PAD
    if (isLR) {
      layout.width = rankPos[lastD] + rankThick[lastD] + PAD * 2
      layout.height = top.st + PAD * 2
    } else {
      layout.height = rankPos[lastD] + rankThick[lastD] + PAD * 2
      layout.width = top.st + PAD * 2
    }
    layout.rankPos = rankPos
    layout.rankThick = rankThick
  }

  // 更新高扇出父节点元数据
  if (idx.fanParents) {
    const fp = idx.fanParents
    const recomputeMeta = (it) => {
      let minAxis = Infinity, maxAxis = -Infinity, minChildX = Infinity
      const kids = it.children || []
      for (let i = 0; i < kids.length; i++) {
        const c = kids[i]
        const ax = isLR ? bodyCenterY(c) : (c.x + c.w / 2)
        if (ax < minAxis) minAxis = ax
        if (ax > maxAxis) maxAxis = ax
        if (c.x < minChildX) minChildX = c.x
      }
      return { it: it, minAxis: minAxis, maxAxis: maxAxis, minChildX: minChildX }
    }
    if (widthChanged) {
      // 全局重排后所有扇出父节点的子节点坐标都变了，逐个重算（通常只有根节点一个）
      for (let i = 0; i < fp.length; i++) fp[i] = recomputeMeta(fp[i].it)
    }
    let pos = -1
    for (let i = 0; i < fp.length; i++) if (fp[i].it === X) { pos = i; break }
    if (X.children.length > 48) {
      const meta = recomputeMeta(X)
      if (pos >= 0) fp[pos] = meta
      else fp.push(meta)
    } else if (pos >= 0) fp.splice(pos, 1)
  }

  // 新增节点从父节点当前位置滑出（进入淡入代次）；宽度变化导致大面积位移时已有节点直接落位
  for (let i = 0; i < added.length; i++) {
    const it = added[i]
    const p = it.parent
    if (!p) continue
    if (isLR) { it.sx = p.x + p.w - 6; it.sy = p.y + (p.h - it.h) / 2 }
    else { it.sx = p.x + (p.w - it.w) / 2; it.sy = p.y + p.h - 10 }
    it.x = it.sx; it.y = it.sy
    if (it.sx !== it.tx || it.sy !== it.ty) moving.push(it)
  }
  if (removed.length) {
    const exs = []
    for (let i = 0; i < removed.length; i++) {
      const it = removed[i]
      exs.push({ it: it, target: X, ox: oldX, oy: oldY, dx: (X.x + X.w / 2 - (it.x + it.w / 2)) * 0.28, dy: (bodyCenterY(X) - bodyCenterY(it)) * 0.28 })
    }
    startExitAnim(exs)
  } else {
    cancelExitAnim()
  }
  layout.moving = moving
  layout.freshAdded = added.length
  layout.freshAll = false
  layout.keepItem = null
  layout.freshGen = freshAnimGen
  return true
}
// 大图首屏：id→item 索引分片到多个任务里建，不阻塞首帧
const buildByIdChunks = (target, items) => {
  // 分片建立 id 索引；完成后补建空间索引（首屏布局跳过同步建索引，避免单帧耗时过长）
  const map = new Map()
  let i = 0
  const step = () => {
    if (layout !== target) return
    const end = Math.min(items.length, i + 15000)
    for (; i < end; i++) map.set(items[i].id, items[i])
    if (i < items.length) setTimeout(step, 0)
    else { target.byId = map; if (!target.index) target.index = buildLayoutIndex(items, direction.value === 'right') }
  }
  setTimeout(step, 0)
}
const computeLayout = (opts = {}) => {
  const animate = opts.animate !== false
  const isLR = direction.value === 'right'
  const trees = treeSet.value
  // 大图判定对同一视图/数据保持“粘性”：1M 大图即使收起成 1 个节点，也不回落到小图（阴影默认状态不随收起/展开翻转）；
  // 仅当树/视图/数据变化时才重新判定
  if (trees !== layoutTreesRef) layoutLarge.value = false
  const expSig = expandedSig()
  // 旧节点：直接复用旧 item 对象（含旧的 x/y），不额外复制对象
  const oldItems = layout.items
  const oldById = layout.byId || null
  // expandOnly：渲染层只改展开/收起状态就重建布局；若同一帧又改了其他状态（watch 回调），重排的是非展开状态，跳过缓存
  const expandOnly = !!opts.expandOnly
  const cached = expandOnly && layoutCache && layoutCache.trees === trees && layoutCache.sig === expSig && layoutCache.isLR === isLR ? layoutCache : null
  const wasAnimating = !!layoutAnim
  const oldSnap = expandOnly && oldItems.length && layoutTreesRef === trees && layoutLastIsLR === isLR ? { trees: layoutTreesRef, sig: layoutExpSig, isLR: layoutLastIsLR, items: oldItems, width: layout.width, height: layout.height, index: layout.index, byId: layout.byId || null, rankPos: layout.rankPos || null, rankThick: layout.rankThick || null, dxShift: layout.dxShift || 0, dyShift: layout.dyShift || 0, settled: !wasAnimating } : null
  stopLayoutAnim()
  // 上一次布局动画被打断（如快速连续切换节点）：先把位移节点落到目标位置、清掉淡入标记，后续增量/全量布局都在稳定状态上操作
  if (wasAnimating) {
    const mv = layout.moving
    if (mv) for (let i = 0; i < mv.length; i++) { const it = mv[i]; it.x = it.tx; it.y = it.ty }
    layout.moving = []
  }
  freshAnimGen++
  // 当前布局进缓存（供下次反向操作命中），如果当前（旧）状态没有快照则清空
  if (oldSnap) layoutCache = oldSnap
  else layoutCache = null
  layoutTreesRef = trees
  layoutExpSig = expSig
  layoutLastIsLR = isLR
  if (!trees.length) {
    layout = { items: [], width: 0, height: 0 }
    layoutLarge.value = false
    layoutVersion += 1
    spatialDirty = true
    panCache = null
    cancelExitAnim()
    if (flowRaf) stopFlow()
    return
  }
  // 增量布局快路径：大图下只切换单个节点且子树占位不变时，原地增删节点，不重排 33 万节点
  if (!cached && animate && expandOnly && opts.toggleNode && oldItems.length > LARGE_GRAPH_LIMIT && oldById && layout.index && layout.rankPos && layout.rankThick) {
    if (tryIncrementalToggle(opts.toggleNode, !!opts.willOpen, oldItems, oldById, isLR)) {
      layoutCache = null
      layoutVersion += 1
      spatialDirty = true
      panCache = null
      applyAnchorPan()
      if (layout.moving && layout.moving.length || (opts.willOpen && layout.freshAdded > 0)) startLayoutAnim()
      else { if (opts.willOpen && layout.freshAdded > 0) freshFade = 1; requestDraw() }
      return
    }
  }
  const res = cached || layoutTrees(trees, isLR, isExpanded)
  const items = res.items
  if (!items.length) {
    layout = { items: [], width: 0, height: 0 }
    layoutLarge.value = false
    layoutVersion += 1
    spatialDirty = true
    panCache = null
    cancelExitAnim()
    if (flowRaf) stopFlow()
    return
  }

  // 过渡动画：已有节点从当前位置滑动到新位置；新出现的子节点淡入（数量较少时从父节点当前位置滑出）
  // 大图（根节点下很多子节点）同样启用过渡，但新增节点过多时不再从父节点堆叠滑出
  // （几万个节点叠在父节点位置会导致裁剪 / 绘制爆炸），改为在原位淡入
  const canAnimate = animate && oldItems.length > 0
  // 首屏大图（animate:false 首次布局）：跳过逐节点初始化，id 索引改为空闲分片建立，避免 100 万节点加载时一帧卡 1 秒
  const skipInit = !animate && !oldItems.length && items.length > 20000
  // 旧布局的 id→item 索引在上次布局时（数据还是热的时候）建好并保存在 layout.byId，直接复用，
  // 不再每次收起/展开都遍历 33 万旧节点重新建 Map（大图闲置后首次遍历冷对象会卡几百毫秒）
  let prev = oldById
  if (!prev) {
    prev = new Map()
    if (oldItems.length > items.length * 4 && items.length === 1 && oldItems[0].id === items[0].id) {
      prev.set(items[0].id, oldItems[0])
    } else {
      for (let i = 0; i < oldItems.length; i++) prev.set(oldItems[i].id, oldItems[i])
    }
  }
  const newById = cached && cached.byId ? cached.byId : skipInit ? null : new Map()
  // 旧布局只有 1 个节点（如收起后展开根节点）：直接比较 id，避免对 33 万新节点逐个做 Map 查找
  const singleOld = prev.size === 1 ? (oldItems.length === 1 ? oldItems[0] : prev.values().next().value) : null
  let fastPrepped = false
  let freshCount = 0
  const moving = []
  if (cached && cached.byId && cached.settled && canAnimate && oldItems.length === 1 && items.length > LARGE_GRAPH_LIMIT && items[0].id === oldItems[0].id) {
    // 缓存快路径：快照里 33 万个新节点已在最终位置（x === tx，动画结束后保证），不再逐个写 fresh/sx/sy/x/y，
    // 改用布局级 freshAll（除根节点外全部按淡入画），只把仍存在的根节点改回从旧位置滑过去
    const it0 = items[0]
    const o0 = oldItems[0]
    it0.sx = o0.x; it0.sy = o0.y; it0.fresh = false; it0.x = o0.x; it0.y = o0.y
    if (o0.x !== it0.tx || o0.y !== it0.ty) moving.push(it0)
    freshCount = items.length - 1
    fastPrepped = true
  }
  if (!fastPrepped && !skipInit) freshCount = initTransitionItems(items, canAnimate, singleOld, prev, moving, newById, freshAnimGen)
  const slideFresh = canAnimate && freshCount <= 120
  if (slideFresh) {
    const itemMap = new Map(items.map((it) => [it.id, it]))
    items.forEach((it) => {
      if (it.fgen !== freshAnimGen) return
      const p = it.parentId ? itemMap.get(it.parentId) : null
      if (!p) return
      // 新节点从父节点“当前所在位置”（sx/sy，即旧布局坐标）滑出，而不是父节点的目标位置 tx/ty：
      // 否则父节点自身在布局里发生位移时（新布局整体重排 + 锚点平移），新子树会从看起来像另一个节点的位置冒出来
      if (isLR) { it.sx = p.sx + p.w - 6; it.sy = p.sy + (p.h - it.h) / 2 }
      else { it.sx = p.sx + (p.w - it.w) / 2; it.sy = p.sy + p.h - 10 }
      it.x = it.sx; it.y = it.sy
      if (it.sx !== it.tx || it.sy !== it.ty) moving.push(it)
    })
  }
  layout = { items, width: res.width, height: res.height, moving, byId: newById, rankPos: res.rankPos || null, rankThick: res.rankThick || null, dxShift: res.dxShift !== undefined ? res.dxShift : (res.dx || 0), dyShift: res.dyShift !== undefined ? res.dyShift : (res.dy || 0), freshAll: fastPrepped, keepItem: fastPrepped ? items[0] : null, freshGen: freshAnimGen }
  if (items.length > LARGE_GRAPH_LIMIT) layoutLarge.value = true
  layout.index = skipInit ? null : cached ? cached.index : buildLayoutIndex(items, isLR)
  if (skipInit) buildByIdChunks(layout, items)
  layoutVersion += 1
  spatialDirty = true
  panCache = null
  // 收起过渡：被移除的节点淡出并略微向父节点收拢（大图根节点整体收起同样生效）
  if (animate && oldItems.length > 0) {
    let hasNew = null
    let aliveAnc = null
    let removed = []
    if (oldSnap && oldSnap.index && oldSnap.index.depths && oldItems.length > 4000) {
      // 大图（百万节点）：只从旧索引的视口区间里取候选，O(可见数 + log n)，不遍历 33 万旧/新节点；
      // 是否退场直接看祖先节点当前是否仍展开
      const oidx = oldSnap.index
      const isLRd = oidx.isLR
      const vz = viewState.z || effZ()
      const mx = 240 / vz
      const wx0 = -viewState.ox / vz - mx, wx1 = (canvasW - viewState.ox) / vz + mx
      const wy0 = -viewState.oy / vz - mx, wy1 = (canvasH - viewState.oy) / vz + mx
      const a0 = isLRd ? wy0 : wx0, a1 = isLRd ? wy1 : wx1
      const depths = oidx.depths
      for (let d = 0; d < depths.length; d++) {
        const arr = depths[d]
        if (!arr || !arr.length) continue
        let i = lowerBoundAxis(arr, a0, isLRd)
        if (i > 0) i -= 1
        for (; i < arr.length; i++) {
          const it = arr[i]
          if (layoutAxisPos(it, isLRd) > a1) break
          if (it.x + it.w < wx0 || it.x > wx1 || it.y + it.h < wy0 || it.y > wy1) continue
          let p = it.parent, alive = true
          while (p) { if (!isExpanded(p.node)) { alive = false; break } p = p.parent }
          if (!alive) removed.push(it)
        }
      }
      aliveAnc = (p) => { let q = p.parent; while (q) { if (!isExpanded(q.node)) return false; q = q.parent } return true }
    } else {
      // 新布局 id 成员判断：旧布局极小（如整图收起后展开根节点）时不遍历新建 Set，避免为 33 万新节点建集合
      if (prev.size <= 2 && items.length > 1000) {
        const want = new Set()
        prev.forEach((_, id) => want.add(id))
        const found = new Set()
        for (let i = 0; i < items.length; i++) { const id = items[i].id; if (want.has(id)) { found.add(id); if (found.size === want.size) break } }
        hasNew = (id) => found.has(id)
      } else {
        const s = new Set()
        for (let i = 0; i < items.length; i++) s.add(items[i].id)
        hasNew = (id) => s.has(id)
      }
      // 大图退场节点只保留旧布局视口附近（含余量）的参与动画，其余直接消失（视野外不可见）
      let ax0 = -Infinity, ax1 = Infinity, ay0 = -Infinity, ay1 = Infinity
      if (oldItems.length > 4000) {
        const vz = viewState.z || effZ()
        const mx = 240 / vz
        ax0 = -viewState.ox / vz - mx; ax1 = (canvasW - viewState.ox) / vz + mx
        ay0 = -viewState.oy / vz - mx; ay1 = (canvasH - viewState.oy) / vz + mx
      }
      for (let oi = 0; oi < oldItems.length; oi++) {
        const it = oldItems[oi]
        if (hasNew(it.id)) continue
        if (it.x + it.w < ax0 || it.x > ax1 || it.y + it.h < ay0 || it.y > ay1) continue
        removed.push(it)
      }
    }
    if (removed.length) {
      const targetMap = new Map()
      const need = new Set()
      const findParent = (it) => {
        let p = it.parent || null
        if (aliveAnc) { while (p && !aliveAnc(p)) p = p.parent || null }
        else { while (p && !hasNew(p.id)) p = p.parent || null }
        return p
      }
      removed.forEach((it) => {
        const p = findParent(it)
        if (p) need.add(p.id)
      })
      if (need.size) items.forEach((it) => { if (need.has(it.id)) targetMap.set(it.id, it) })
      const exs = []
      removed.forEach((it) => {
        const p = findParent(it)
        const target = p ? (targetMap.get(p.id) || null) : null
        // 收拢方向按“旧父节点旧位置 → 退场节点旧位置”计算；绘制时再叠加父节点在新布局中的位移（target.x - p.x）
        let dx = 0, dy = 0, ox = it.x, oy = it.y
        if (target && p) {
          ox = p.x; oy = p.y
          dx = (p.x + p.w / 2 - (it.x + it.w / 2)) * 0.28
          dy = (bodyCenterY(p) - bodyCenterY(it)) * 0.28
        }
        exs.push({ it: it, target: target, ox: ox, oy: oy, dx: dx, dy: dy })
      })
      startExitAnim(exs)
    } else {
      cancelExitAnim()
    }
  } else {
    cancelExitAnim()
  }
  if (flowRaf && !flowActive()) stopFlow()
  else if (!flowRaf && flowActive() && canvasEl.value) startFlow()
  // 布局已替换：立即按锚点同步平移，避免本帧内已排队的绘制用旧 pan + 新布局画出一帧错位画面（闪到居中）
  applyAnchorPan()
  if (canAnimate) {
    startLayoutAnim()
  } else {
    // 无动画（如大图根节点展开/收起）：同步应用锚点，保持锚点节点（根节点）屏幕位置不变，
    // 避免往右布局展开后视图从根节点跳到顶部子节点
    animAnchor = null
    requestDraw()
  }
}

// ---------- 视图（缩放 / 平移） ----------
const canvasEl = ref(null)
const canvasRef = ref(null)
const zoom = ref(1)
const panX = ref(0)
const panY = ref(0)
let canvasW = 0
let canvasH = 0
let dpr = 1
const viewState = { ox: 0, oy: 0, z: 1 }
const hoverId = ref('')
const hoverToggle = ref(false)
// 省略号文本的完整内容悬浮提示
const textRegions = []
const tip = reactive({ show: false, x: 0, y: 0, text: '' })
const hideTip = () => { if (tip.show) tip.show = false }
const showTipAt = (sx, sy, text) => {
  tip.text = text
  tip.x = Math.max(48, Math.min(canvasW - 48, sx))
  tip.y = Math.max(76, Math.min(canvasH - 10, sy - 8))
  tip.show = true
}
let raf = 0
const MAX_CANVAS_PIXELS = 3.2e6
// 拖拽平移期间使用轻量绘制（跳过融合阴影 / 圆点阴影），松手后恢复完整效果
let fastDraw = false
// 拖拽快照：按下拖动时把当前画面渲染到带外扩边距的离屏画布，拖动过程只做 CSS translate3d（合成层移动，不重绘）
let dragSnap = null
let drawCanvasOverride = null
let skipClampPan = false
let snapshotRender = false
const minZoomOf = () => {
  if (!layout.width || !layout.height) return 0.12
  const b = graphBaseScale()
  const zx = (canvasW || 1200) / (layout.width * b)
  const zy = (canvasH || 800) / (layout.height * b)
  const fitAll = Math.min(0.12, zx, zy) * 0.85
  // 宽/高极端的超大图谱按宽度 fit 会把另一维压成 0.02px 看不见：限制最小缩放，保证最短边至少约 100px 可见
  const readable = 100 / Math.max(1, Math.min(layout.width, layout.height) * b)
  return Math.max(1e-7, Math.min(0.12, Math.max(fitAll, readable)))
}
const zoomText = computed(() => { const p = zoom.value * 100; return p >= 1 ? Math.round(p) + '%' : p.toFixed(3) + '%' })
// 画布基础显示倍率：默认 100% 下节点更紧凑，便于一屏展示更多节点（与双高平台 /admin/graph 的 0.7 基础倍率一致）
const GRAPH_BASE_SCALE = 0.7
const graphBaseScale = () => GRAPH_BASE_SCALE
const effZ = (z = zoom.value) => z * graphBaseScale()
const clampZoom = (z) => {
  const v = Math.min(2.2, Math.max(minZoomOf(), z))
  return v >= 0.01 ? Math.round(v * 10000) / 10000 : v
}
const requestDraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw() }) }
const TOP_PAD = 24
// 限制平移：缩放很小/拖拽时图谱不能被移出视口（优先保证整张图可见，其次至少保留约 35% 视口区域）
const clampPan = () => {
  // 布局过渡动画期间由锚点接管平移，不能再用新布局的范围夹逼，否则会与锚点互相抵消（收起根节点时整棵树被推回视口内）
  // 过渡结束后（anchorHoldPan）同样保持锚点位置，直到用户主动操作视图
  if (skipClampPan || layoutAnim || anchorHoldPan) return
  if (!layout.width || !layout.height || !canvasW || !canvasH) return
  const z = effZ()
  const W = layout.width * z
  const H = layout.height * z
  const ox0 = (canvasW - W) / 2 + panX.value
  const oy0 = TOP_PAD + panY.value
  let ox = ox0
  let oy = oy0
  // 每个轴至少保留 max(64px, 视口 20%) 的图谱区域可见；图谱很小则整张保持在视口内
  const keepX = Math.min(W, Math.max(64, canvasW * 0.2))
  const keepY = Math.min(H, Math.max(64, canvasH * 0.2))
  ox = Math.max(keepX - W, Math.min(canvasW - keepX, ox))
  oy = Math.max(keepY - H, Math.min(canvasH - keepY, oy))
  if (ox !== ox0) panX.value += ox - ox0
  if (oy !== oy0) panY.value += oy - oy0
}
const applyView = () => {
  clampPan()
  const z = effZ()
  viewState.z = z
  viewState.ox = (canvasW - layout.width * z) / 2 + panX.value
  viewState.oy = TOP_PAD + panY.value
}
// 视图平移 / 缩放过渡
const setView = (z, px, py, animate = true) => {
  cancelViewAnim()
  anchorHoldPan = false
  const from = { z: zoom.value, x: panX.value, y: panY.value }
  const to = { z, x: px, y: py }
  const moved = Math.abs(from.x - to.x) > 0.5 || Math.abs(from.y - to.y) > 0.5 || Math.abs(from.z - to.z) > 0.002
  if (!animate || !moved) { zoom.value = to.z; panX.value = to.x; panY.value = to.y; requestDraw(); return }
  viewAnim = { raf: 0 }
  const t0 = performance.now()
  const dur = 300
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur)
    const e = 1 - Math.pow(1 - k, 3)
    zoom.value = from.z + (to.z - from.z) * e
    panX.value = from.x + (to.x - from.x) * e
    panY.value = from.y + (to.y - from.y) * e
    requestDraw()
    if (k < 1) viewAnim.raf = requestAnimationFrame(tick)
    else { zoom.value = to.z; panX.value = to.x; panY.value = to.y; viewAnim = null; requestDraw() }
  }
  viewAnim.raf = requestAnimationFrame(tick)
}
/** 默认：100% 缩放，以最大节点为基准——往下：根节点顶部居中；往右：根节点左侧垂直居中；full=true 适应画布 */
const fitView = (full = false, animate = true) => {
  if (!canvasW || !layout.width) { zoom.value = 1; panX.value = 0; panY.value = 0; requestDraw(); return }
  const base = graphBaseScale()
  if (full) {
    const zx = (canvasW - 48) / (layout.width * base)
    const zy = (canvasH - 84) / (layout.height * base)
    const z = clampZoom(Math.min(1, zx, zy))
    const ez = z * base
    setView(z, 0, (canvasH - layout.height * ez) / 2 - TOP_PAD, animate)
    return
  }
  const main = largestItem()
  const mx = main ? (main.tx ?? main.x) : 0
  const my = main ? (main.ty ?? main.y) : 0
  const rx = main ? mx + main.w / 2 : layout.width / 2
  const ry = main ? my + main.h / 2 : layout.height / 2
  const ez = effZ()
  const baseX = (canvasW - layout.width * ez) / 2
  if (direction.value === 'right') {
    setView(1, 36 - mx * ez - baseX, canvasH / 2 - ry * ez - TOP_PAD, animate)
  } else {
    setView(1, canvasW / 2 - rx * ez - baseX, 0, animate)
  }
}
const zoomTo = (nz) => {
  const z = zoom.value
  const tz = clampZoom(nz)
  if (Math.abs(tz - z) < 0.001) return
  const ez = effZ(z), etz = effZ(tz)
  const ox = (canvasW - layout.width * ez) / 2 + panX.value
  const oy = TOP_PAD + panY.value
  const wx = (canvasW / 2 - ox) / ez
  const wy = (canvasH / 2 - oy) / ez
  const px = canvasW / 2 - wx * etz - (canvasW - layout.width * etz) / 2
  const py = canvasH / 2 - wy * etz - TOP_PAD
  setView(tz, px, py, true)
}
const zoomIn = () => zoomTo(zoom.value * 1.15)
const zoomOut = () => zoomTo(zoom.value / 1.15)
const fitCanvas = () => fitView(true, true)
const captureAnchor = (preferId) => {
  // 优先锚定本次展开/收起的节点（父节点），使其在布局重排后仍停留在屏幕原位置；找不到时回退到最大节点
  let m = null
  if (preferId != null) {
    const pid = String(preferId)
    // 优先用常驻 id 索引 O(1) 取锚点，避免百万节点时线性扫描冷数组卡几百毫秒
    if (layout.byId) m = layout.byId.get(pid) || null
    if (!m) {
      for (let i = 0; i < layout.items.length; i++) {
        if (layout.items[i].id === pid) { m = layout.items[i]; break }
      }
    }
  }
  if (!m) m = largestItem()
  if (!m || !canvasW) return null
  const z = effZ()
  const ox = (canvasW - layout.width * z) / 2 + panX.value
  const oy = TOP_PAD + panY.value
  return { id: m.id, sx: ox + (m.x + m.w / 2) * z, sy: oy + (m.y + m.h / 2) * z }
}

// ---------- 绘制工具 ----------
const roundRect = (ctx, x, y, w, h, r) => {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}
const STATUS_TONE = { 进行中: 'brand', 已完成: 'ok', 达标: 'ok', '已延期': 'er', 未开始: 'neutral', 预警: 'wn', 偏离: 'er', 待上传: 'neutral', 待提交: 'wn', 审核中: 'brand', 未达成: 'er', 不通过: 'er' }
const toneColors = (p, tone) => {
  if (tone === 'ok') return { bg: p.ok1, fg: p.ok7, dot: p.ok5 }
  if (tone === 'wn') return { bg: p.wn1, fg: p.wn7, dot: p.wn5 }
  if (tone === 'er') return { bg: p.er1, fg: p.er7, dot: p.er5 }
  if (tone === 'brand') return { bg: p.b1, fg: p.b8, dot: p.b6 }
  return { bg: '#eff3f7', fg: '#54687a', dot: '#93a3b1' }
}
const drawChip = (ctx, x, y, text, tone, p, dot = true) => {
  ctx.font = '600 15px ' + FONT
  const tw = ctx.measureText(text).width
  const w = tw + (dot ? 32 : 23)
  const tc = toneColors(p, tone)
  roundRect(ctx, x, y, w, 27, 9)
  ctx.fillStyle = tc.bg
  ctx.fill()
  let tx = x + 10
  if (dot) { ctx.beginPath(); ctx.arc(x + 13, y + 14, 3.2, 0, Math.PI * 2); ctx.fillStyle = tc.dot; ctx.fill(); tx = x + 21 }
  ctx.fillStyle = tc.fg
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(text, tx, y + 14.5)
  return w
}
const drawImg = (ctx, type, x, y, size, depth = 0) => {
  const im = getLevelImg(depth, type)
  if (im && im.complete && im.naturalWidth) ctx.drawImage(im, x, y, size, size)
}
// 异形卡片几何参数：顶部左侧低（肩）、右侧高；大图标从肩膀上方突出，不计入卡片本体
const topOver = () => 30
const notchW = () => 121
const stepH = () => 27
const bodyCenterY = (it) => { const t = topOver(it); return it.y + t + (it.h - t) / 2 }

// 展开圆点宽度按数字实际文本宽度计算（避免 166667 这类大数字超出圆点）；结果缓存
const TOGGLE_W_CACHE = new Map()
const toggleLabelW = (label) => {
  let w = TOGGLE_W_CACHE.get(label)
  if (w === undefined) {
    let tw = 0
    try {
      const mc = getM()
      mc.font = '700 15px ' + FONT
      tw = mc.measureText(label).width
    } catch (e) { tw = label.length * 9 }
    w = label.length > 1 ? Math.max(30, Math.ceil(tw + 20)) : 30
    TOGGLE_W_CACHE.set(label, w)
  }
  return w
}
const togglePos = (it) => {
  const n = it.node
  const cnt = n.children ? n.children.length : 0
  if (!cnt) return null
  const label = String(cnt)
  const w = toggleLabelW(label)
  if (direction.value === 'right') return { x: it.x + it.w + 24, y: bodyCenterY(it), w, h: 27, label }
  return { x: it.x + it.w / 2, y: it.y + it.h + 24, w, h: 27, label }
}
// 展开 / 收起按钮：连接线上的圆角数字标签，显示其子节点数量（无子节点不显示）
const drawToggle = (ctx, it, p) => {
  const pos = togglePos(it)
  if (!pos) return
  const open = isExpanded(it.node)
  const { x: cx, y: cy, w, h, label } = pos
  if (!open) {
    ctx.save()
    ctx.strokeStyle = p.b4; ctx.lineWidth = 2; ctx.lineCap = 'round'
    ctx.beginPath()
    if (direction.value === 'right') { ctx.moveTo(it.x + it.w, cy); ctx.lineTo(cx - w / 2, cy) }
    else { ctx.moveTo(cx, it.y + it.h); ctx.lineTo(cx, cy - h / 2) }
    ctx.stroke()
    ctx.restore()
  }
  if (!fastDraw && shadowsOn.value) {
    ctx.save()
    ctx.shadowColor = 'rgba(16, 24, 40, .18)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2
    roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 14)
    ctx.fillStyle = open ? p.b6 : '#ffffff'; ctx.fill()
    ctx.restore()
  }
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 14)
  ctx.fillStyle = open ? p.b6 : '#ffffff'; ctx.fill()
  ctx.strokeStyle = open ? p.b6 : p.b4; ctx.lineWidth = 1.5; ctx.stroke()
  ctx.font = '700 15px ' + FONT
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillStyle = open ? '#ffffff' : p.b8
  ctx.fillText(label, cx, cy + 0.5)
  ctx.textAlign = 'left'
}
// 直角折线 + 圆角转角（不是贝塞尔曲线，仅把 90° 转角做成圆角）
const roundedPath = (ctx, pts, r = 11) => {
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1], p = pts[i], next = pts[i + 1]
    const lenIn = Math.hypot(p.x - prev.x, p.y - prev.y)
    const lenOut = Math.hypot(next.x - p.x, next.y - p.y)
    const rr = Math.min(r, lenIn / 2, lenOut / 2)
    if (rr > 0.8) ctx.arcTo(p.x, p.y, next.x, next.y, rr)
    else ctx.lineTo(p.x, p.y)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last.x, last.y)
}
// 连线流光点：动画相位（0~1）持续推进，由 startFlow 的 rAF 循环驱动
let flowPhase = 0
let flowRaf = 0
let flowLast = 0
const FLOW_PERIOD_MS = 6500
// 折线上按比例 t 取点
const polyPoint = (pts, t) => {
  let total = 0
  const lens = []
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    lens.push(len)
    total += len
  }
  if (!total) return pts[0]
  let d = Math.max(0, Math.min(1, t)) * total
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const k = lens[i] ? d / lens[i] : 0
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k }
    }
    d -= lens[i]
  }
  return pts[pts.length - 1]
}
// 流光点光晕预渲染精灵（避免每帧每个流光点新建径向渐变）
const FLOW_GLOW_CACHE = new Map()
const getFlowGlow = (accent) => {
  let s = FLOW_GLOW_CACHE.get(accent)
  if (!s) {
    s = document.createElement('canvas')
    s.width = 32
    s.height = 32
    const c = s.getContext('2d')
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'rgba(255,255,255,0.98)')
    g.addColorStop(0.32, alphaColor(accent, 0.95))
    g.addColorStop(0.62, alphaColor(accent, 0.35))
    g.addColorStop(1, alphaColor(accent, 0))
    c.fillStyle = g
    c.beginPath()
    c.arc(16, 16, 16, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(16, 16, (1.9 / 6.5) * 16, 0, Math.PI * 2)
    c.fill()
    FLOW_GLOW_CACHE.set(accent, s)
  }
  return s
}
// 在一条连线上画流光点（两枚错开半个周期，沿父 → 子方向流动）
const drawFlowDotAt = (ctx, pt, accent, alpha) => {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.drawImage(getFlowGlow(accent), pt.x - 6.5, pt.y - 6.5, 13, 13)
  ctx.restore()
}
const drawFlowDots = (ctx, pts, p, alpha, seed) => {
  if (!F.value.flowDots) return
  const accent = p.b6 || '#16c2a3'
  for (let k = 0; k < 2; k++) {
    const t = (flowPhase + seed + k * 0.5) % 1
    if (t <= 0.001 || t >= 0.999) continue
    const pt = polyPoint(pts, t)
    if (!pt) continue
    drawFlowDotAt(ctx, pt, accent, alpha)
  }
}
/** 屏幕坐标下的流光点（与画布缩放无关，大小保持一致） */
const drawFlowDotsScreen = (ctx, pts, p, alpha, seed) => {
  if (!flowActive() || !pts || pts.length < 2) return
  const accent = p.b6 || '#16c2a3'
  for (let k = 0; k < 2; k++) {
    const t = (flowPhase + seed + k * 0.5) % 1
    if (t <= 0.001 || t >= 0.999) continue
    const pt = polyPoint(pts, t)
    if (!pt) continue
    drawFlowDotAt(ctx, pt, accent, alpha)
  }
}
/** 屏幕坐标线段裁剪到视口外扩区域（避免超大坐标描边精度问题） */
const clipSegScreen = (x1, y1, x2, y2) => {
  const xmin = -100, ymin = -100, xmax = canvasW + 100, ymax = canvasH + 100
  let t0 = 0, t1 = 1
  const dx = x2 - x1, dy = y2 - y1
  const p = [-dx, dx, -dy, dy]
  const q = [x1 - xmin, xmax - x1, y1 - ymin, ymax - y1]
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null
    } else {
      const r = q[i] / p[i]
      if (p[i] < 0) {
        if (r > t1) return null
        if (r > t0) t0 = r
      } else {
        if (r < t0) return null
        if (r < t1) t1 = r
      }
    }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy]
}
/** 描边一条屏幕坐标折线：坐标安全时保留圆角；含超大坐标时裁剪到视口逐段绘制；返回可放流光点的可见折线 */
const strokeEdgeScreen = (ctx, pts, roundR, alpha, p, flowOn, seed, limitFlow) => {
  const lim = 4000
  let far = false
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i]
    if (pt.x < -lim || pt.x > canvasW + lim || pt.y < -lim || pt.y > canvasH + lim) { far = true; break }
  }
  const draw = []
  ctx.beginPath()
  if (!far) {
    if (pts.length === 2) { ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y) }
    else roundedPath(ctx, pts, roundR)
    draw.push(pts)
  } else {
    for (let i = 1; i < pts.length; i++) {
      const c = clipSegScreen(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y)
      if (!c) continue
      ctx.moveTo(c[0], c[1])
      ctx.lineTo(c[2], c[3])
      draw.push([{ x: c[0], y: c[1] }, { x: c[2], y: c[3] }])
    }
  }
  ctx.stroke()
  if (flowOn && (!limitFlow || !limitFlow())) {
    for (let i = 0; i < draw.length; i++) {
      drawFlowDotsScreen(ctx, draw[i], p, alpha, (seed + i * 0.27) % 1)
    }
  }
}

const segVisible = (cull, x1, y1, x2, y2, m) => {
  const minX = Math.min(x1, x2) - m
  const maxX = Math.max(x1, x2) + m
  const minY = Math.min(y1, y2) - m
  const maxY = Math.max(y1, y2) + m
  return !(maxX < cull.x0 || minX > cull.x1 || maxY < cull.y0 || minY > cull.y1)
}
const drawEdges = (ctx, p, items = layout.items, cull = null, opt = {}) => {
  ctx.save()
  ctx.strokeStyle = p.b4
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const isLR = direction.value === 'right'
  const large = !!(cull && layout.items.length > LARGE_GRAPH_LIMIT)
  if (!large) {
    // 小图 / 导出场景：逐边圆角折线（+ 流光点）；传入 cull 时跳过完全在视口外的父节点/子节点
    const showFlow = flowActive()
    const cm = opt.margin || 0
    const inView = (it) => !cull || !(it.x + it.w < cull.x0 - cm || it.x > cull.x1 + cm || it.y + it.h < cull.y0 - cm || it.y > cull.y1 + cm)
    items.forEach((it, idx) => {
      const kids = it.children || []
      if (!kids.length) return
      const pIn = inView(it)
      if (cull && !pIn) {
        let anyKid = false
        for (let i = 0; i < kids.length; i++) { if (inView(kids[i])) { anyKid = true; break } }
        if (!anyKid) return
      }
      const alpha = itemAlpha(it)
      ctx.globalAlpha = alpha
      const edges = []
      if (isLR) {
        const x1 = it.x + it.w
        const y1 = bodyCenterY(it)
        let minChildX = Infinity
        for (let i = 0; i < kids.length; i++) if (kids[i].x < minChildX) minChildX = kids[i].x
        const trunkX = x1 + Math.max(22, Math.min(44, (minChildX - x1) / 2 || 30))
        for (let i = 0; i < kids.length; i++) {
          const k = kids[i]
          if (cull && !pIn && !inView(k)) continue
          const y2 = bodyCenterY(k)
          const pts = Math.abs(y1 - y2) < 0.5
            ? [{ x: x1, y: y1 }, { x: k.x, y: y2 }]
            : [{ x: x1, y: y1 }, { x: trunkX, y: y1 }, { x: trunkX, y: y2 }, { x: k.x, y: y2 }]
          ctx.beginPath()
          if (pts.length === 2) { ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y) }
          else roundedPath(ctx, pts, 10)
          ctx.stroke()
          if (showFlow) edges.push(pts)
        }
      } else {
        const x1 = it.x + it.w / 2
        const y1 = it.y + it.h
        let minTop = Infinity
        for (let i = 0; i < kids.length; i++) { const t = kids[i].y + topOver(kids[i]); if (t < minTop) minTop = t }
        const busY = y1 + Math.max(28, Math.min(42, (minTop - y1) / 2 || 30))
        for (let i = 0; i < kids.length; i++) {
          const k = kids[i]
          if (cull && !pIn && !inView(k)) continue
          const x2 = k.x + k.w / 2
          const y2 = k.y + topOver(k)
          const pts = Math.abs(x1 - x2) < 0.5
            ? [{ x: x1, y: y1 }, { x: x2, y: y2 }]
            : [{ x: x1, y: y1 }, { x: x1, y: busY }, { x: x2, y: busY }, { x: x2, y: y2 }]
          ctx.beginPath()
          if (pts.length === 2) { ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y) }
          else roundedPath(ctx, pts, 10)
          ctx.stroke()
          if (showFlow) edges.push(pts)
        }
      }
      if (showFlow) edges.forEach((pts, ei) => drawFlowDots(ctx, pts, p, alpha, ((idx * 0.137 + ei * 0.271) % 1)))
      ctx.globalAlpha = 1
    })
    ctx.restore()
    return
  }
  // 大图：在屏幕坐标系绘制（圆角折线 + 流光点；高扇出父节点共享干线/母线）
  const z = opt.z || 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const OX = viewState.ox
  const OY = viewState.oy
  const SX = (x) => OX + x * z
  const SY = (y) => OY + y * z
  ctx.lineWidth = Math.max(2 * z, 1.4)
  const roundR = Math.max(2, 10 * z)
  const margin = 80
  const maxSample = 4000
  const idx = layout.index
  const visible = opt.visible || null
  const overview = !visible
  const flowOn = flowActive()
  const maxFlowEdges = 800
  let flowCount = 0
  let flowSeed = 0
  const nextSeed = () => { flowSeed = (flowSeed + 0.137) % 1; return flowSeed }
  const flowLimited = () => { if (!flowOn) return true; if (flowCount >= maxFlowEdges) return true; flowCount += 1; return false }
  const samplesPerDepth = idx ? Math.max(1, Math.ceil(4000 / Math.max(1, idx.depths.length))) : 1

  // 1) 高扇出父节点（根节点等）
  const fan = idx ? idx.fanParents : []
  for (let fi = 0; fi < fan.length; fi++) {
    const meta = fan[fi]
    const it = meta.it
    const kids = it.children
    const alpha = itemAlpha(it)
    if (alpha < 0.05) continue
    ctx.globalAlpha = alpha
    if (isLR) {
      const x1 = it.x + it.w
      const y1 = bodyCenterY(it)
      const trunkX = x1 + Math.max(22, Math.min(44, (meta.minChildX - x1) / 2 || 30))
      const busMinY = Math.min(meta.minAxis, y1), busMaxY = Math.max(meta.maxAxis, y1)
      const busVisible = segVisible(cull, trunkX, busMinY, trunkX, busMaxY, margin)
      const trunkVisible = segVisible(cull, x1, y1, trunkX, y1, margin)
      let lo = 0, hi = kids.length
      const yMin = cull.y0 - margin - 300
      while (lo < hi) { const mid = (lo + hi) >> 1; if (bodyCenterY(kids[mid]) < yMin) lo = mid + 1; else hi = mid }
      const start = Math.max(0, lo - 1)
      let end = start
      const yMax = cull.y1 + margin
      while (end < kids.length && bodyCenterY(kids[end]) <= yMax) end++
      let stride = 1
      if (end - start > maxSample) stride = Math.ceil((end - start) / maxSample)
      if (overview) {
        const drops = []
        for (let i = start; i < end; i += stride) {
          const k = kids[i]
          const y2 = bodyCenterY(k)
          if (!segVisible(cull, trunkX, y2, k.x, y2, margin)) continue
          drops.push(y2, k.x)
        }
        if (!busVisible && !trunkVisible && !drops.length) { ctx.globalAlpha = 1; continue }
        ctx.beginPath()
        if (trunkVisible) { ctx.moveTo(SX(x1), SY(y1)); ctx.lineTo(SX(trunkX), SY(y1)) }
        if (busVisible) {
          const by0 = Math.max(SY(busMinY), -margin), by1 = Math.min(SY(busMaxY), canvasH + margin)
          if (by1 >= by0) { ctx.moveTo(SX(trunkX), by0); ctx.lineTo(SX(trunkX), by1) }
        }
        for (let i = 0; i < drops.length; i += 2) { ctx.moveTo(SX(trunkX), SY(drops[i])); ctx.lineTo(SX(drops[i + 1]), SY(drops[i])) }
        ctx.stroke()
      } else {
        if (busVisible) {
          const by0 = Math.max(SY(busMinY), -margin), by1 = Math.min(SY(busMaxY), canvasH + margin)
          if (by1 >= by0) { ctx.beginPath(); ctx.moveTo(SX(trunkX), by0); ctx.lineTo(SX(trunkX), by1); ctx.stroke() }
        }
        if (trunkVisible) { ctx.beginPath(); ctx.moveTo(SX(x1), SY(y1)); ctx.lineTo(SX(trunkX), SY(y1)); ctx.stroke() }
        for (let i = start; i < end; i += stride) {
          const k = kids[i]
          const y2 = bodyCenterY(k)
          if (!segVisible(cull, trunkX, y2, k.x, y2, margin)) continue
          const sx1 = SX(x1), sy1 = SY(y1), stx = SX(trunkX), sy2 = SY(y2), sx2 = SX(k.x)
          const pts = Math.abs(y1 - y2) < 0.5
            ? [{ x: sx1, y: sy1 }, { x: sx2, y: sy2 }]
            : [{ x: sx1, y: sy1 }, { x: stx, y: sy1 }, { x: stx, y: sy2 }, { x: sx2, y: sy2 }]
          strokeEdgeScreen(ctx, pts, roundR, alpha, p, flowOn, nextSeed(), flowLimited)
        }
      }
    } else {
      const x1 = it.x + it.w / 2
      const y1 = it.y + it.h
      const first = kids[0], last = kids[kids.length - 1]
      const minTop = first.y + topOver(first)
      const busY = y1 + Math.max(28, Math.min(42, (minTop - y1) / 2 || 30))
      const busMinX = Math.min(meta.minAxis, x1), busMaxX = Math.max(meta.maxAxis, x1)
      const busVisible = segVisible(cull, busMinX, busY, busMaxX, busY, margin)
      const trunkVisible = segVisible(cull, x1, y1, x1, busY, margin)
      let lo = 0, hi = kids.length
      const xMin = cull.x0 - margin - 300
      while (lo < hi) { const mid = (lo + hi) >> 1; if (kids[mid].x < xMin) lo = mid + 1; else hi = mid }
      const start = Math.max(0, lo - 1)
      let end = start
      const xMax = cull.x1 + margin
      while (end < kids.length && kids[end].x <= xMax) end++
      let stride = 1
      if (end - start > maxSample) stride = Math.ceil((end - start) / maxSample)
      if (overview) {
        const drops = []
        for (let i = start; i < end; i += stride) {
          const k = kids[i]
          const x2 = k.x + k.w / 2
          const y2 = k.y + topOver(k)
          if (!segVisible(cull, x2, busY, x2, y2, margin)) continue
          drops.push(x2, y2)
        }
        if (!busVisible && !trunkVisible && !drops.length) { ctx.globalAlpha = 1; continue }
        ctx.beginPath()
        if (trunkVisible) { ctx.moveTo(SX(x1), SY(y1)); ctx.lineTo(SX(x1), SY(busY)) }
        if (busVisible) {
          const bx0 = Math.max(SX(busMinX), -margin), bx1 = Math.min(SX(busMaxX), canvasW + margin)
          if (bx1 >= bx0) { ctx.moveTo(bx0, SY(busY)); ctx.lineTo(bx1, SY(busY)) }
        }
        for (let i = 0; i < drops.length; i += 2) { ctx.moveTo(SX(drops[i]), SY(busY)); ctx.lineTo(SX(drops[i]), SY(drops[i + 1])) }
        ctx.stroke()
      } else {
        if (busVisible) {
          const bx0 = Math.max(SX(busMinX), -margin), bx1 = Math.min(SX(busMaxX), canvasW + margin)
          if (bx1 >= bx0) { ctx.beginPath(); ctx.moveTo(bx0, SY(busY)); ctx.lineTo(bx1, SY(busY)); ctx.stroke() }
        }
        if (trunkVisible) { ctx.beginPath(); ctx.moveTo(SX(x1), SY(y1)); ctx.lineTo(SX(x1), SY(busY)); ctx.stroke() }
        for (let i = start; i < end; i += stride) {
          const k = kids[i]
          const x2 = k.x + k.w / 2
          const y2 = k.y + topOver(k)
          if (!segVisible(cull, x2, busY, x2, y2, margin)) continue
          const sx1 = SX(x1), sy1 = SY(y1), sby = SY(busY), sx2 = SX(x2), sy2 = SY(y2)
          const pts = Math.abs(x1 - x2) < 0.5
            ? [{ x: sx1, y: sy1 }, { x: sx2, y: sy2 }]
            : [{ x: sx1, y: sy1 }, { x: sx1, y: sby }, { x: sx2, y: sby }, { x: sx2, y: sy2 }]
          strokeEdgeScreen(ctx, pts, roundR, alpha, p, flowOn, nextSeed(), flowLimited)
        }
      }
    }
    ctx.globalAlpha = 1
  }

  // 2) 普通父节点（子节点 <= 48）
  const edgePtsOf = (it, k) => {
    if (isLR) {
      const x1 = it.x + it.w, y1 = bodyCenterY(it)
      const y2 = bodyCenterY(k)
      let trunkX = x1 + 30
      if (Math.abs(y1 - y2) >= 0.5) {
        let minCX = Infinity
        const ks = it.children || []
        for (let i = 0; i < ks.length; i++) if (ks[i].x < minCX) minCX = ks[i].x
        trunkX = x1 + Math.max(22, Math.min(44, (minCX - x1) / 2 || 30))
      }
      const loX = Math.min(x1, k.x), hiX = Math.max(x1, k.x, trunkX)
      const loY = Math.min(y1, y2), hiY = Math.max(y1, y2)
      if (hiX < cull.x0 - margin || loX > cull.x1 + margin || hiY < cull.y0 - margin || loY > cull.y1 + margin) return null
      const sx1 = SX(x1), sy1 = SY(y1), sy2 = SY(y2), sx2 = SX(k.x), tx = SX(trunkX)
      if (Math.abs(y1 - y2) < 0.5) return [{ x: sx1, y: sy1 }, { x: sx2, y: sy2 }]
      return [{ x: sx1, y: sy1 }, { x: tx, y: sy1 }, { x: tx, y: sy2 }, { x: sx2, y: sy2 }]
    }
    const x1 = it.x + it.w / 2, y1 = it.y + it.h
    const x2 = k.x + k.w / 2, y2 = k.y + topOver(k)
    let busY = y1 + 34
    if (Math.abs(x1 - x2) >= 0.5) {
      let minTop = Infinity
      const ks = it.children || []
      for (let i = 0; i < ks.length; i++) { const t = ks[i].y + topOver(ks[i]); if (t < minTop) minTop = t }
      busY = y1 + Math.max(28, Math.min(42, (minTop - y1) / 2 || 30))
    }
    const loX = Math.min(x1, x2), hiX = Math.max(x1, x2)
    const loY = Math.min(y1, y2), hiY = Math.max(y1, y2)
    if (hiX < cull.x0 - margin || loX > cull.x1 + margin || hiY < cull.y0 - margin || loY > cull.y1 + margin) return null
    const sx1 = SX(x1), sy1 = SY(y1), sx2 = SX(x2), sy2 = SY(y2), by = SY(busY)
    if (Math.abs(x1 - x2) < 0.5) return [{ x: sx1, y: sy1 }, { x: sx2, y: sy2 }]
    return [{ x: sx1, y: sy1 }, { x: sx1, y: by }, { x: sx2, y: by }, { x: sx2, y: sy2 }]
  }
  const drawOne = (it, k) => {
    const pts = edgePtsOf(it, k)
    if (!pts) return
    strokeEdgeScreen(ctx, pts, overview ? 1 : roundR, itemAlpha(it), p, flowOn && !overview, nextSeed(), flowLimited)
  }
  if (!overview) {
    const parentSet = new Set()
    for (let i = 0; i < visible.length; i++) {
      const it = visible[i]
      const kids = it.children
      if (!kids || !kids.length || kids.length > 48) continue
      parentSet.add(it)
      ctx.globalAlpha = itemAlpha(it)
      for (let k = 0; k < kids.length; k++) drawOne(it, kids[k])
      ctx.globalAlpha = 1
    }
    for (let i = 0; i < visible.length; i++) {
      const it = visible[i]
      const p = it.parent
      if (!p || parentSet.has(p)) continue
      const kids = p.children
      if (kids && kids.length > 48) continue
      ctx.globalAlpha = itemAlpha(p)
      drawOne(p, it)
      ctx.globalAlpha = 1
    }
  } else if (idx) {
    let drawn = 0
    for (let d = 0; d < idx.depths.length && drawn < maxSample; d++) {
      const arr = idx.depths[d]
      if (!arr || !arr.length) continue
      const stride = Math.max(1, Math.ceil(arr.length / samplesPerDepth))
      for (let i = 0; i < arr.length && drawn < maxSample; i += stride) {
        const it = arr[i]
        const kids = it.children
        if (!kids || !kids.length || kids.length > 48) continue
        ctx.globalAlpha = itemAlpha(it)
        drawOne(it, kids[0])
        ctx.globalAlpha = 1
        drawn += 1
      }
    }
  }
  ctx.restore()
}
// 流光点动画循环：开启时持续推进相位并重绘（约 30fps 节流，降低持续重绘开销）；关闭 / 卸载时停止
const FLOW_FRAME_MS = 33
const startFlow = () => {
  if (!flowActive() || flowRaf || typeof requestAnimationFrame === 'undefined') return
  flowLast = 0
  let flowAcc = 0
  const tick = (now) => {
    if (!flowActive()) { flowRaf = 0; flowLast = 0; requestDraw(); return }
    const dt = flowLast ? Math.min(80, now - flowLast) : 16
    flowLast = now
    flowAcc += dt
    if (flowAcc >= FLOW_FRAME_MS) {
      flowPhase = (flowPhase + flowAcc / FLOW_PERIOD_MS) % 1
      flowAcc = 0
      requestDraw()
    }
    flowRaf = requestAnimationFrame(tick)
  }
  flowRaf = requestAnimationFrame(tick)
}
const stopFlow = () => {
  if (flowRaf) { cancelAnimationFrame(flowRaf); flowRaf = 0 }
  flowLast = 0
}
const fitText = (ctx, text, maxW) => {
  const str = String(text ?? '')
  if (maxW <= 8) return ''
  if (ctx.measureText(str).width <= maxW) return str
  let t = str
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}
// 统一卡片样式：所有节点（项目 / 分组 / 任务 / 目标 / 佐证材料）同一套结构——
// 白底圆角卡片 + 左侧类型色条 + 3D 图标 + 明显的类型标签 + 标题 + 副标题 + 底部状态/进度
const cardShape = (ctx, x, y0, w, hBody, step, notch, r = 23) => {
  // 异形轮廓：左侧肩部低（step）、右侧顶部高 —— 顶部一低一高，肩部以 S 形圆角过渡到高顶
  ctx.beginPath()
  ctx.moveTo(x, y0 + step + r)
  ctx.arcTo(x, y0 + step, x + r, y0 + step, r)
  ctx.lineTo(x + notch - 16, y0 + step)
  ctx.bezierCurveTo(x + notch - 4, y0 + step, x + notch + 2, y0, x + notch + 18, y0)
  ctx.lineTo(x + w - r, y0)
  ctx.arcTo(x + w, y0, x + w, y0 + r, r)
  ctx.lineTo(x + w, y0 + hBody - r)
  ctx.arcTo(x + w, y0 + hBody, x + w - r, y0 + hBody, r)
  ctx.lineTo(x + r, y0 + hBody)
  ctx.arcTo(x, y0 + hBody, x, y0 + hBody - r, r)
  ctx.closePath()
}
// 融合阴影：把异形卡片轮廓 + 突出的大图标画进同一张离屏画布，作为一个整体投影（图标与卡片阴影不分开）
// 各层级图标尺寸与位置：再缩小一些，居中放置于卡片左肩之上
const iconGeom = (it) => {
  const n = it.node
  const x = it.x, y = it.y
  if (n.type === 'project') return { size: 84, ix: x + 15, iy: y + 11 }
  if (n.type === 'file') return { size: 66, ix: x + 21, iy: y + 11 }
  if (n.type === 'group') return { size: 75, ix: x + 21, iy: y + 14 }
  if (n.type === 'task') return it.depth >= 2 ? { size: 68, ix: x + 24, iy: y + 16 } : { size: 75, ix: x + 21, iy: y + 14 }
  return { size: 68, ix: x + 24, iy: y + 16 }
}
// 融合阴影：把异形卡片轮廓 + 突出的大图标画进同一张离屏画布，作为一个整体投影（图标与卡片阴影不分开）
// 阴影模糊（shadowBlur）开销高：按（类型 / 层级 / 尺寸 / hover 色）缓存预渲染结果，每帧只做一次 drawImage
let shadowLayer = null
let disableCardShadow = false
const SHADOW_CACHE = new Map()
const drawFusedShadow = (ctx, it, st, hover) => {
  if (disableCardShadow || fastDraw) return
  const n = it.node
  const { x, y, w, h } = it
  const { size, ix, iy } = iconGeom(it)
  const y0 = y + topOver(it)
  const blur = hover ? 34 : 18
  const offY = hover ? 11 : 7
  const M = blur + offY + 11
  const LW = Math.ceil(w + M * 2), LH = Math.ceil(h + M * 2 + 4 + blur)
  const iconKey = n.type === 'file' ? 'file' : n.type
  const im = getLevelImg(it.depth, iconKey)
  const iconReady = !!(im && im.complete && im.naturalWidth)
  const key = iconKey + '|' + it.depth + '|' + w + 'x' + h + '|' + (hover ? st.accent : '') + '|' + (iconReady ? '1' : '0')
  let cached = SHADOW_CACHE.get(key)
  if (!cached) {
    if (!shadowLayer) shadowLayer = document.createElement('canvas')
    if (shadowLayer.width !== LW || shadowLayer.height !== LH) { shadowLayer.width = LW; shadowLayer.height = LH }
    const sc = shadowLayer.getContext('2d')
    sc.clearRect(0, 0, LW, LH)
    const lx = x - M, ly = iy - M
    sc.fillStyle = '#ffffff'
    cardShape(sc, M, y0 - ly, w, y + h - y0, stepH(it), notchW(it), 23)
    sc.fill()
    if (iconReady) sc.drawImage(im, ix - lx, iy - ly, size, size)
    cached = document.createElement('canvas')
    cached.width = LW
    cached.height = LH
    const cc = cached.getContext('2d')
    cc.shadowColor = hover ? alphaColor(st.accent, 0.42) : 'rgba(16, 24, 40, 0.16)'
    cc.shadowBlur = blur
    cc.shadowOffsetY = offY
    cc.drawImage(shadowLayer, 0, 0)
    if (SHADOW_CACHE.size > 200) SHADOW_CACHE.clear()
    SHADOW_CACHE.set(key, cached)
  }
  ctx.drawImage(cached, x - M, iy - M)
}
// 异形卡片插图：右侧 3D 插图（现有主题素材）；返回占位与绘制信息
const cardImgGeom = (it, y0) => {
  if (!F.value.cardImages) return null
  const im = getCardImg(it.node)
  if (!im) return null
  const isFile = it.node.type === 'file'
  const size = isFile ? 46 : 56
  const ix = it.x + it.w - 18 - size
  const iy = y0 + (isFile ? 46 : 50)
  return { im, size, ix, iy, reserve: size + 10 }
}
// 统一异形卡片：所有节点同一套样式（仅类型色不同）——顶部左肩低右顶高，大图标无边框突出于左肩之上
const drawCard = (ctx, it, p, hover) => {
  const n = it.node
  const { x, y, w, h } = it
  const isFile = n.type === 'file'
  const st = typeStyle(n, p, it.depth)
  const y0 = y + topOver(it)
  const step = stepH(it), notch = notchW(it)
  const hBody = y + h - y0
  const r = 23
  const hasProgress = n.progress !== undefined && n.progress !== null
  const { size: baseSize, ix, iy } = iconGeom(it)
  const cardImg = cardImgGeom(it, y0)

  // 1) 融合阴影（卡片 + 图标同一整体投影）
  drawFusedShadow(ctx, it, st, hover)

  // 2) 异形玻璃卡片底
  cardShape(ctx, x, y0, w, hBody, step, notch, r)
  const g = ctx.createLinearGradient(x, y0, x, y0 + hBody)
  g.addColorStop(0, mixColor(st.tint, '#ffffff', 0.04)); g.addColorStop(0.58, mixColor(st.tint, '#ffffff', 0.62)); g.addColorStop(1, '#ffffff')
  ctx.fillStyle = g; ctx.fill()
  cardShape(ctx, x + 0.5, y0 + 0.5, w - 1, hBody - 1, step, notch, r)
  ctx.strokeStyle = '#e3ecf3'; ctx.lineWidth = 1
  ctx.stroke()

  // 玻璃高光
  ctx.save(); cardShape(ctx, x, y0, w, hBody, step, notch, r); ctx.clip()
  const hl = ctx.createRadialGradient(x + w - 27, y0 + 9, 5, x + w - 27, y0 + 9, 171)
  hl.addColorStop(0, alphaColor(st.accent, 0.16)); hl.addColorStop(1, alphaColor(st.accent, 0))
  ctx.fillStyle = hl; ctx.fillRect(x, y0, w, hBody)
  const lineG = ctx.createLinearGradient(x + notch, y0, x + w, y0)
  lineG.addColorStop(0, 'rgba(255,255,255,0)'); lineG.addColorStop(0.35, 'rgba(255,255,255,.95)'); lineG.addColorStop(1, 'rgba(255,255,255,.25)')
  ctx.strokeStyle = lineG; ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(x + notch + 11, y0 + 2.5); ctx.lineTo(x + w - r, y0 + 2.5); ctx.stroke()
  ctx.restore()

  // 3) 大图标
  drawImg(ctx, isFile ? 'file' : n.type, ix, iy, baseSize, it.depth)
  // 3.5) 异形卡片插图（右侧，现有 3D 素材）
  if (cardImg && cardImg.im && cardImg.im.complete && cardImg.im.naturalWidth) {
    ctx.save()
    ctx.globalAlpha = 0.92
    ctx.drawImage(cardImg.im, cardImg.ix, cardImg.iy, cardImg.size, cardImg.size)
    ctx.restore()
  }
  const imgReserve = cardImg ? cardImg.reserve : 0

  // 4) 文案：类型标签 / 编码 / 标题 / 副标题
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  const tx = x + notch + 14
  const maxTW = x + w - 18 - tx
  const tagY = y0 + 14
  const label = TYPE_LABEL(n)
  ctx.font = '700 14px ' + FONT
  const lw = ctx.measureText(label).width + 32
  roundRect(ctx, tx, tagY, lw, 27, 14); ctx.fillStyle = alphaColor(st.accent, 0.14); ctx.fill()
  ctx.beginPath(); ctx.arc(tx + 14, tagY + 14, 3.4, 0, Math.PI * 2); ctx.fillStyle = st.accent; ctx.fill()
  ctx.fillStyle = st.accent; ctx.fillText(label, tx + 22, tagY + 14.5)
  if (n.code && !isFile) {
    const sx = tx + lw + 8
    const avail = x + w - 18 - sx
    if (avail > 52) {
      ctx.font = '600 14px ' + FONT
      const fullCode = String(n.code)
      const code = fitText(ctx, fullCode, avail)
      if (code !== fullCode) textRegions.push({ x: sx, y: tagY, w: avail, h: 27, text: fullCode })
      const cw = ctx.measureText(code).width + 18
      roundRect(ctx, sx, tagY, cw, 27, 14); ctx.fillStyle = '#eef3f7'; ctx.fill()
      ctx.fillStyle = p.ink2; ctx.fillText(code, sx + 9, tagY + 14.5)
    }
  }

  // 佐证材料卡片：总数 + 材料清单（一份一行，格式 + 名称；最多 5 行，超出显示“还有 n 份”）
  if (isFile) {
    const files = n.files || []
    const ctext = `共 ${files.length} 份`
    ctx.font = '700 15px ' + FONT
    const cw = ctx.measureText(ctext).width + 27
    const cx0 = x + w - 18 - cw
    roundRect(ctx, cx0, tagY, cw, 27, 14); ctx.fillStyle = alphaColor(st.accent, 0.14); ctx.fill()
    ctx.fillStyle = st.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(ctext, cx0 + cw / 2, tagY + 14.5); ctx.textAlign = 'left'
    // 无标题的佐证卡片：在标签行下方预留与标题行等高的默认间距，使内容起点与其它节点一致
    const listX = x + 23, listW = w - 46 - imgReserve, top = y + 96, rowH = 27, MAXL = 5
    if (!files.length) {
      ctx.font = '500 15px ' + FONT; ctx.fillStyle = p.ink3; ctx.textBaseline = 'middle'
      ctx.fillText('暂无佐证材料', listX, top + 14)
    } else {
      const shown = files.slice(0, MAXL)
      const hasMore = files.length > MAXL
      shown.forEach((f, i) => {
        const fname = String(f.name || '')
        let ext = String(f.ext || (fname.includes('.') ? fname.split('.').pop() : '') || 'file').toUpperCase()
        if (ext.length > 4) ext = ext.slice(0, 4)
        const cy = top + i * rowH + rowH / 2
        // 圆形序号（1、2、3…，居中）
        const nx = listX + 10
        ctx.beginPath(); ctx.arc(nx, cy, 10, 0, Math.PI * 2)
        ctx.fillStyle = alphaColor(st.accent, 0.14); ctx.fill()
        ctx.strokeStyle = alphaColor(st.accent, 0.32); ctx.lineWidth = 1; ctx.stroke()
        ctx.font = '700 14px ' + FONT; ctx.fillStyle = st.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), nx, cy + 0.5); ctx.textAlign = 'left'
        // 格式胶囊
        const px = listX + 27
        ctx.font = '700 14px ' + FONT
        const bw = Math.min(52, Math.max(36, ctx.measureText(ext).width + 14))
        roundRect(ctx, px, cy - 10, bw, 19, 6); ctx.fillStyle = alphaColor(st.accent, 0.13); ctx.fill()
        ctx.fillStyle = st.accent; ctx.textAlign = 'center'
        ctx.fillText(ext, px + bw / 2, cy + 0.5); ctx.textAlign = 'left'
        // 名称
        ctx.font = '500 15px ' + FONT; ctx.fillStyle = p.ink
        const nameMax = listW - 27 - bw - 9
        const shownName = fitText(ctx, fname, nameMax)
        if (shownName !== fname) textRegions.push({ x: px + bw + 9, y: cy - 12.5, w: nameMax, h: 25, text: fname })
        ctx.fillText(shownName, px + bw + 9, cy + 0.5)
      })
      if (hasMore) {
        ctx.font = '600 15px ' + FONT; ctx.fillStyle = p.ink3; ctx.textBaseline = 'middle'
        ctx.fillText(`还有 ${files.length - MAXL} 份`, listX, top + MAXL * rowH + rowH / 2 + 0.5)
      }
    }
    return
  }

  ctx.font = '700 19px ' + FONT; ctx.fillStyle = p.ink
  const fullTitle = String(n.title || '')
  const titleMaxW = maxTW - imgReserve
  const shownTitle = fitText(ctx, fullTitle, titleMaxW)
  if (shownTitle !== fullTitle) textRegions.push({ x: tx, y: y0 + 59 - 14, w: titleMaxW, h: 27, text: fullTitle })
  ctx.fillText(shownTitle, tx, y0 + 59)
  ctx.font = '500 15px ' + FONT; ctx.fillStyle = p.ink3
  const subX = x + 23, subW = w - 46 - imgReserve
  const fullSub = String(n.sub || '')
  const shownSub = fitText(ctx, fullSub, subW)
  if (shownSub !== fullSub && fullSub) textRegions.push({ x: subX, y: y0 + 96 - 12.5, w: subW, h: 25, text: fullSub })
  ctx.fillText(shownSub, subX, y0 + 96)

  // 5) 底部：状态 / 徽标（左），进度百分比（右），进度条贴底
  const fy = y + h - 48
  let gx = x + 23
  if (n.type === 'project' || n.type === 'group') {
    if (n.badge) gx += drawChip(ctx, gx, fy, n.badge, 'brand', p, false) + 8
  } else {
    if (n.status) gx += drawChip(ctx, gx, fy, String(n.status), STATUS_TONE[n.status] || 'brand', p) + 8
    if (n.badge && n.type !== 'task') gx += drawChip(ctx, gx, fy, n.badge, 'brand', p, false) + 8
  }
  if (hasProgress) {
    const pct = Math.max(0, Math.min(100, Number(n.progress) || 0))
    ctx.font = '700 17px ' + FONT; ctx.fillStyle = p.ink; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText(Math.round(pct) + '%', x + w - 23, fy + 14); ctx.textAlign = 'left'
    const bx = x + 23, bw = w - 46, by = y + h - 14
    roundRect(ctx, bx, by, bw, 6, 3); ctx.fillStyle = '#e9eef3'; ctx.fill()
    roundRect(ctx, bx, by, Math.max(6, bw * pct / 100), 6, 3)
    ctx.fillStyle = n.status === '已完成' ? p.ok5 : (pct < 50 ? p.wn5 : p.b5); ctx.fill()
  } else {
    roundRect(ctx, x + 23, y + h - 14, w - 46, 5, 2.5); ctx.fillStyle = '#eef2f6'; ctx.fill()
  }
}

// ---------- 卡片位图缓存 ----------
// 拖拽平移 / 流光点动画 / hover 时不再重复绘制渐变、文字与阴影：按当前缩放倍率把整张卡片（含阴影）预渲染成位图，后续每帧只做 drawImage
const CARD_PAD = 120
const CARD_CACHE = new Map()
const CARD_CACHE_MAX_PX = 16e6
let cardCacheScale = 0
let cardCachePx = 0
const clearCardCache = () => {
  CARD_CACHE.clear()
  cardCachePx = 0
}
const ensureCardEntry = (it, p, hover, withShadow = true) => {
  const scale = viewState.z * dpr
  if (!scale || scale <= 0) return null
  // 缓存 key 带缩放倍率（交互降采样 1x 与静止高清倍率可共存，避免来回清缓存重建）
  const key = scale.toFixed(4) + '|' + it.node.id + '|' + (hover ? 'h' : 'n') + '|' + (it.node.type || '') + '|' + (it.depth || 0) + '|' + (withShadow ? 's' : '0')
  let entry = CARD_CACHE.get(key)
  if (!entry || entry.w !== it.w || entry.h !== it.h) {
    const fake = { node: it.node, id: it.id, x: 0, y: 0, w: it.w, h: it.h, depth: it.depth, alpha: 1 }
    const bw = Math.max(1, Math.ceil((it.w + CARD_PAD * 2) * scale))
    const bh = Math.max(1, Math.ceil((it.h + CARD_PAD * 2) * scale))
    const cv = document.createElement('canvas')
    cv.width = bw
    cv.height = bh
    const c2 = cv.getContext('2d')
    c2.setTransform(scale, 0, 0, scale, CARD_PAD * scale, CARD_PAD * scale)
    // 缓存按当前阴影开关绘制完整效果，拖拽时直接复用
    const prevFast = fastDraw, prevDisable = disableCardShadow
    fastDraw = false
    disableCardShadow = !withShadow
    const savedRegions = textRegions.splice(0, textRegions.length)
    drawCard(c2, fake, p, hover)
    const rel = textRegions.splice(0, textRegions.length)
    for (let i = 0; i < savedRegions.length; i++) textRegions.push(savedRegions[i])
    fastDraw = prevFast
    disableCardShadow = prevDisable
    entry = { canvas: cv, w: it.w, h: it.h, regions: rel, px: bw * bh }
    while (cardCachePx + entry.px > CARD_CACHE_MAX_PX && CARD_CACHE.size) {
      const k0 = CARD_CACHE.keys().next().value
      const e0 = CARD_CACHE.get(k0)
      CARD_CACHE.delete(k0)
      cardCachePx -= e0.px
    }
    CARD_CACHE.set(key, entry)
    cardCachePx += entry.px
  }
  return entry
}
// 设备像素 1:1 贴图（整数坐标 + 不缩放），避免每帧对卡片位图做双线性缩放
const blitCardEntry = (ctx, it, entry) => {
  const sx = viewState.ox + (it.x - CARD_PAD) * viewState.z
  const sy = viewState.oy + (it.y - CARD_PAD) * viewState.z
  ctx.drawImage(entry.canvas, Math.round(sx * dpr), Math.round(sy * dpr))
  const regs = entry.regions
  for (let i = 0; i < regs.length; i++) {
    const r = regs[i]
    textRegions.push({ x: it.x + r.x, y: it.y + r.y, w: r.w, h: r.h, text: r.text })
  }
}

// ---------- 主绘制（小图走完整卡片；大图按屏幕尺寸 LOD，但始终保留异形卡片轮廓与完整连线几何） ----------
/** 大图数量圆点在屏幕坐标系中的几何（绘制与命中检测共用同一份口径） */
const toggleBadgeMetrics = (it, z) => {
  const kids = it.node && it.node.children
  if (!kids || !kids.length) return null
  const label = String(kids.length)
  const isLR = direction.value === 'right'
  const gapScreen = (isLR ? 105 : 84) * z
  if (gapScreen < 8) return null
  const badgeH = Math.max(9, Math.min(22, gapScreen * 0.8))
  const fontPx = Math.max(7, badgeH * 0.56)
  let tw = 0
  if (typeof document !== 'undefined') {
    const mc = getM()
    mc.font = '700 ' + fontPx + 'px ' + FONT
    tw = mc.measureText(label).width
  }
  const padX = Math.max(4, badgeH * 0.34)
  const h = badgeH
  const w = label.length <= 1 ? h : Math.max(h, tw + padX * 2)
  // 圆点靠近卡片边缘（与原 drawToggle 24 world 偏移一致），并保证落在两层级空隙内不压卡片
  const off = Math.max(badgeH / 2 + 2, Math.min(gapScreen - badgeH / 2 - 2, 24 * z))
  let cx, cy
  if (isLR) {
    cx = viewState.ox + (it.x + it.w) * z + off
    cy = viewState.oy + bodyCenterY(it) * z
  } else {
    cx = viewState.ox + (it.x + it.w / 2) * z
    cy = viewState.oy + (it.y + it.h) * z + off
  }
  return { label, fontPx, w, h, cx, cy, open: isExpanded(it.node), gapScreen }
}
/** 大图展开/收起数量圆点：在屏幕坐标系按像素绘制（单数字为正圆，多数字为胶囊；文字按实际字形包围盒精确居中） */
const drawToggleLod = (ctx, it, p, z) => {
  const b = toggleBadgeMetrics(it, z)
  if (!b) return
  const isLR = direction.value === 'right'
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.font = '700 ' + b.fontPx + 'px ' + FONT
  const m = ctx.measureText(b.label)
  const cx = b.cx, cy = b.cy, w = b.w, h = b.h
  if (!b.open) {
    ctx.strokeStyle = p.b4
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    if (isLR) {
      ctx.moveTo(viewState.ox + (it.x + it.w) * z, cy)
      ctx.lineTo(cx - w / 2, cy)
    } else {
      ctx.moveTo(cx, viewState.oy + (it.y + it.h) * z)
      ctx.lineTo(cx, cy - h / 2)
    }
    ctx.stroke()
  }
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2)
  ctx.fillStyle = b.open ? p.b6 : '#ffffff'
  ctx.fill()
  ctx.strokeStyle = b.open ? p.b6 : p.b4
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = b.open ? '#ffffff' : p.b8
  const ascent = m.actualBoundingBoxAscent || b.fontPx * 0.72
  const descent = m.actualBoundingBoxDescent || b.fontPx * 0.22
  const baselineY = cy + (ascent - descent) / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(b.label, cx, baselineY)
  ctx.restore()
}
const drawLodCard = (ctx, it, z, detail) => {
  const lv = lvOf(it.depth || 0)
  const accent = LEVEL_ACCENTS[lv]
  const y0 = it.y + topOver(it)
  const hBody = it.h - (y0 - it.y)
  const step = stepH(it)
  const notch = notchW(it)
  const r = 23
  const screenW = it.w * z
  cardShape(ctx, it.x, y0, it.w, hBody, step, notch, r)
  if (detail === 1 && screenW >= 70) {
    const g = ctx.createLinearGradient(it.x, y0, it.x, y0 + hBody)
    g.addColorStop(0, mixColor(LEVEL_TINTS[lv], '#ffffff', 0.06))
    g.addColorStop(0.58, mixColor(LEVEL_TINTS[lv], '#ffffff', 0.62))
    g.addColorStop(1, '#ffffff')
    ctx.fillStyle = g
  } else {
    ctx.fillStyle = LOD_CARD_BG[lv]
  }
  ctx.fill()
  ctx.lineWidth = Math.max(0.8 / z, 1)
  ctx.strokeStyle = detail === 1 ? '#dbe7ef' : accent
  ctx.stroke()
  // 类型色点 / 标签（保持原卡片视觉识别）
  if (detail === 1 && screenW >= 30) {
    ctx.fillStyle = accent
    if (screenW >= 64) roundRect(ctx, it.x + notch + 12, y0 + 13, Math.min(84, it.w - notch - 26), 26, 13), ctx.fill()
    else { ctx.beginPath(); ctx.arc(it.x + notch + 18, y0 + 26, 8, 0, Math.PI * 2); ctx.fill() }
  }
  // 图标（够大时画 3D 图标）
  if (detail === 1 && screenW >= 50) {
    const n = it.node || {}
    const geo = iconGeom(it)
    drawImg(ctx, n.type === 'file' ? 'file' : n.type, geo.ix, geo.iy, geo.size, it.depth)
  }
  // 底部进度条
  const n = it.node || {}
  if (n.progress !== undefined && n.progress !== null) {
    const pct = Math.max(0, Math.min(100, Number(n.progress) || 0))
    const bx = it.x + 23, bw = it.w - 46, by = it.y + it.h - 16
    roundRect(ctx, bx, by, bw, 6, 3)
    ctx.fillStyle = '#e9eef3'
    ctx.fill()
    roundRect(ctx, bx, by, Math.max(6, (bw * pct) / 100), 6, 3)
    ctx.fillStyle = n.status === '已完成' ? '#2ba471' : accent
    ctx.fill()
  }
}
const draw = () => {
  if (dragSnap && !snapshotRender) return
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0
  const el = drawCanvasOverride || canvasEl.value
  if (!el) return
  const ctx = el.getContext('2d')
  const items = layout.items
  const total = items.length
  const large = total > LARGE_GRAPH_LIMIT
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.clearRect(0, 0, canvasW, canvasH)
  textRegions.length = 0
  if (!total) {
    lastDrawMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0
    return
  }
  const p = readPal()
  applyView()
  const z = viewState.z
  const vx0 = -viewState.ox / z
  const vy0 = -viewState.oy / z
  const vx1 = (canvasW - viewState.ox) / z
  const vy1 = (canvasH - viewState.oy) / z
  const cull = { x0: vx0, y0: vy0, x1: vx1, y1: vy1 }
  const cardW = 365 * z
  // 卡片在屏幕上过小（或节点数超过大图阈值）时走 LOD 简化绘制，避免缩小时绘制大量不可读文字
  const lod = large || cardW < 40
  ctx.save()
  ctx.translate(viewState.ox, viewState.oy)
  ctx.scale(z, z)
  if (!lod) {
    // 视口裁剪：只绘制视口内的卡片 / 圆点 / 连线（小图同样受益，避免整棵树每帧全量重绘）
    const M = Math.max(110, 120 / z)
    const vis = []
    for (let i = 0; i < total; i++) {
      const it = items[i]
      const al = itemAlpha(it)
      if (al <= 0.01) continue
      if (it.x + it.w < vx0 - M || it.x > vx1 + M || it.y + it.h < vy0 - M || it.y > vy1 + M) continue
      vis.push(it)
    }
    drawEdges(ctx, p, items, cull, { margin: M })
    ctx.restore()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (let i = 0; i < vis.length; i++) {
      const it = vis[i]
      const entry = ensureCardEntry(it, p, it.id === hoverId.value, shadowsOn.value)
      const al = itemAlpha(it)
      if (entry) {
        if (al !== 1) ctx.globalAlpha = al
        blitCardEntry(ctx, it, entry)
        if (al !== 1) ctx.globalAlpha = 1
      } else {
        ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(viewState.ox, viewState.oy); ctx.scale(z, z); ctx.globalAlpha = al; disableCardShadow = !shadowsOn.value; drawCard(ctx, it, p, it.id === hoverId.value); disableCardShadow = false; ctx.restore()
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.save()
    ctx.translate(viewState.ox, viewState.oy)
    ctx.scale(z, z)
    for (let i = 0; i < vis.length; i++) {
      const it = vis[i]
      ctx.save(); ctx.globalAlpha = itemAlpha(it); drawToggle(ctx, it, p); ctx.restore()
    }
    drawExitItems(ctx, p, z, 0, false)
    ctx.restore()
  } else {
    const tier = cardW >= 150 ? 0 : (cardW >= 40 ? 1 : (cardW >= 1.5 ? 2 : 3))
    // 连线始终绘制（完整几何；高扇出父节点共享干线/母线；只做视口裁剪）
    const visItems = tier < 3 ? collectVisibleItems(cull, direction.value === 'right') : null
    drawEdges(ctx, p, items, cull, { z, visible: visItems })
    if (tier === 3) {
      // 极小缩放：按真实位置抽样绘制概览色块（保证 1.5px 屏幕最小可见，不放大原始尺寸）
      const step = Math.max(1, Math.ceil(total / 4000))
      const minW = 1.6 / z
      const minH = 1 / z
      for (let i = 0; i < total; i += step) {
        const it = items[i]
        const al = itemAlpha(it)
        if (al <= 0.01) continue
        if (it.x + it.w < vx0 || it.x > vx1 || it.y + it.h < vy0 || it.y > vy1) continue
        ctx.globalAlpha = al
        ctx.fillStyle = LEVEL_ACCENTS[lvOf(it.depth || 0)]
        ctx.fillRect(it.x, it.y, Math.max(it.w, minW), Math.max(it.h, minH))
      }
      ctx.globalAlpha = 1
    } else if (tier === 2) {
      const list = visItems || items
      for (let i = 0; i < list.length; i++) {
        const it = list[i]
        const al = itemAlpha(it)
        if (al <= 0.01) continue
        if (it.x + it.w < vx0 || it.x > vx1 || it.y + it.h < vy0 || it.y > vy1) continue
        ctx.globalAlpha = al
        drawLodCard(ctx, it, z, 2)
      }
      ctx.globalAlpha = 1
    } else if (tier === 1) {
      const list = visItems || items
      for (let i = 0; i < list.length; i++) {
        const it = list[i]
        const al = itemAlpha(it)
        if (al <= 0.01) continue
        if (it.x + it.w < vx0 || it.x > vx1 || it.y + it.h < vy0 || it.y > vy1) continue
        ctx.globalAlpha = al
        drawLodCard(ctx, it, z, 1)
      }
      ctx.globalAlpha = 1
    } else {
      disableCardShadow = !shadowsOn.value
      const list = visItems || items
      for (let i = 0; i < list.length; i++) {
        const it = list[i]
        const al = itemAlpha(it)
        if (al <= 0.01) continue
        if (it.x + it.w < vx0 || it.x > vx1 || it.y + it.h < vy0 || it.y > vy1) continue
        ctx.save(); ctx.globalAlpha = al; drawCard(ctx, it, p, it.id === hoverId.value); ctx.restore()
      }
      disableCardShadow = false
    }
    // 展开/收起数量圆点：大图按屏幕尺寸绘制胶囊，缩放时圆点与数字不变形
    if (tier < 3) {
      const gapScreen = (direction.value === 'right' ? 105 : 84) * z
      if (gapScreen >= 8) {
        const tlist = visItems || items
        for (let i = 0; i < tlist.length; i++) {
          const it = tlist[i]
          const nodeKids = it.node && it.node.children
          if (!nodeKids || !nodeKids.length) continue
          const al2 = itemAlpha(it)
          if (al2 <= 0.01) continue
          if (it.x + it.w < vx0 || it.x > vx1 || it.y + it.h < vy0 || it.y > vy1) continue
          ctx.globalAlpha = al2
          drawToggleLod(ctx, it, p, z)
          ctx.globalAlpha = 1
        }
      }
    }
    drawExitItems(ctx, p, z, tier, true)
  }
  if (lod) ctx.restore()
  if (!snapshotRender) drawMini()
  lastDrawMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0
}

// ---------- 鸟瞰图（右下角 minimap） ----------
const miniEl = ref(null)
const miniState = { s: 1, ox: 0, oy: 0, w: 0, h: 0 }
const toggleMini = () => { miniOpen.value = !miniOpen.value; if (miniOpen.value) nextTick(() => drawMini()) }
const drawMini = () => {
  // 鸟瞰图收起时不绘制，也避免每帧读取隐藏元素尺寸（大图重绘性能）
  if (!miniOpen.value) return
  const el = miniEl.value
  if (!el) return
  const mw = el.clientWidth, mh = el.clientHeight
  if (!mw || !mh) return
  const mdpr = Math.min(2, window.devicePixelRatio || 1)
  if (el.width !== Math.round(mw * mdpr) || el.height !== Math.round(mh * mdpr)) { el.width = Math.round(mw * mdpr); el.height = Math.round(mh * mdpr) }
  const c = el.getContext('2d')
  c.setTransform(mdpr, 0, 0, mdpr, 0, 0)
  c.clearRect(0, 0, mw, mh)
  if (!layout.width || !layout.height) return
  const p = readPal()
  const pad = 5
  const sc = Math.min((mw - pad * 2) / layout.width, (mh - pad * 2) / layout.height)
  const ox = (mw - layout.width * sc) / 2, oy = (mh - layout.height * sc) / 2
  miniState.s = sc; miniState.ox = ox; miniState.oy = oy; miniState.w = mw; miniState.h = mh
  c.save(); c.beginPath(); c.rect(0, 0, mw, mh); c.clip()
  const miniTotal = layout.items.length
  const miniStep = miniTotal > LARGE_GRAPH_LIMIT ? Math.ceil(miniTotal / 4000) : 1
  for (let i = 0; i < miniTotal; i += miniStep) {
    const it = layout.items[i]
    const rx = ox + it.x * sc, ry = oy + it.y * sc
    const rw = Math.max(2.5, it.w * sc), rh = Math.max(1.8, it.h * sc)
    c.globalAlpha = 0.86
    roundRect(c, rx, ry, rw, rh, Math.min(3, rh / 2))
    c.fillStyle = LEVEL_ACCENTS[lvOf(it.depth || 0)]; c.fill()
  }
  c.globalAlpha = 1
  const z = viewState.z
  const wx1 = (0 - viewState.ox) / z, wy1 = (0 - viewState.oy) / z
  const wx2 = (canvasW - viewState.ox) / z, wy2 = (canvasH - viewState.oy) / z
  const vx = ox + wx1 * sc, vy = oy + wy1 * sc
  const vw = Math.max(6, (wx2 - wx1) * sc), vh = Math.max(6, (wy2 - wy1) * sc)
  c.fillStyle = 'rgba(14,139,116,.12)'; c.fillRect(vx, vy, vw, vh)
  c.strokeStyle = p.b6; c.lineWidth = 1.4; c.strokeRect(vx, vy, vw, vh)
  c.restore()
}
const onMiniDown = (e) => {
  e.preventDefault(); e.stopPropagation()
  hideTip()
  cancelViewAnim()
  anchorHoldPan = false
  const jump = (ev) => {
    const el = miniEl.value
    if (!el || !miniState.s) return
    const r = el.getBoundingClientRect()
    const mx = (ev.clientX - r.left) * (miniState.w / r.width)
    const my = (ev.clientY - r.top) * (miniState.h / r.height)
    const wx = (mx - miniState.ox) / miniState.s
    const wy = (my - miniState.oy) / miniState.s
    const z = effZ()
    panX.value = canvasW / 2 - wx * z - (canvasW - layout.width * z) / 2
    panY.value = canvasH / 2 - TOP_PAD - wy * z
    requestDraw()
  }
  jump(e)
  const mv = (ev) => jump(ev)
  const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
}

// ---------- 交互（命中检测 / 拖拽 / 缩放 / 展开折叠） ----------
const toWorld = (sx, sy) => ({ x: (sx - viewState.ox) / viewState.z, y: (sy - viewState.oy) / viewState.z })
const hitItem = (it, px, py) => {
  if (layout.items.length > LARGE_GRAPH_LIMIT) {
    const b = toggleBadgeMetrics(it, viewState.z)
    if (b) {
      const sx = viewState.ox + px * viewState.z
      const sy = viewState.oy + py * viewState.z
      if (sx >= b.cx - b.w / 2 - 4 && sx <= b.cx + b.w / 2 + 4 && sy >= b.cy - b.h / 2 - 4 && sy <= b.cy + b.h / 2 + 4) {
        return { it, toggle: true }
      }
    }
  } else {
    const tp = togglePos(it)
    if (tp) {
      const dx = Math.abs(px - tp.x), dy = Math.abs(py - tp.y)
      if (dx <= tp.w / 2 + 6 && dy <= tp.h / 2 + 6) return { it, toggle: true }
    }
  }
  if (px >= it.x && px <= it.x + it.w && py >= it.y && py <= it.y + it.h) {
    if (py >= it.y + topOver(it) || px <= it.x + notchW(it) - 2) return { it, toggle: false }
  }
  return null
}

const hitTest = (px, py) => {
  const items = layout.items
  const idx = layout.index
  // 索引命中：动画期间只有少量位移节点（sparseMoving）时同样可走索引，位移节点再单独检测
  const hitByIndex = idx && items.length > LARGE_GRAPH_LIMIT && (!layoutAnim || (layout.moving && layout.moving.length * 20 < items.length))
  if (hitByIndex) {
    const mv = layoutAnim && layout.moving
    if (mv && mv.length) {
      for (let i = 0; i < mv.length; i++) {
        const hit = hitItem(mv[i], px, py)
        if (hit) return hit
      }
    }
    const isLR = idx.isLR
    const pos = isLR ? py : px
    for (let d = 0; d < idx.depths.length; d++) {
      const arr = idx.depths[d]
      let i = lowerBoundAxis(arr, pos - 500, isLR)
      for (; i < arr.length; i++) {
        const it = arr[i]
        if (layoutAxisPos(it, isLR) > pos + 500) break
        const hit = hitItem(it, px, py)
        if (hit) return hit
      }
    }
    return null
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const hit = hitItem(items[i], px, py)
    if (hit) return hit
  }
  return null
}

const toggleNode = (n) => {
  hideTip()
  cancelViewAnim()
  animAnchor = captureAnchor(n && n.id)
  const willOpen = !isExpanded(n)
  // 单条线展开：单任务展开 / 按单院校展开模式下，同层级（任务按 ref.level、院校按 school）只允许展开一个，展开新的自动收起其他
  const singleLineView = view.value === 'single' || view.value === 'school'
  if (singleLineView && willOpen && n.type === 'task') {
    const lvl = n.ref?.level
    const walk = (node) => {
      if (node.type === 'task' && node.id !== n.id && node.ref?.level === lvl) expandedMap[node.id] = false
      if (node.children) node.children.forEach(walk)
    }
    treeSet.value.forEach(walk)
  } else if (view.value === 'school' && willOpen && n.type === 'school') {
    const walk = (node) => {
      if (node.type === 'school' && node.id !== n.id) expandedMap[node.id] = false
      if (node.children) node.children.forEach(walk)
    }
    treeSet.value.forEach(walk)
  }
  // 与默认展开状态一致时不写显式记录（保持状态签名稳定，便于命中布局缓存）
  if (willOpen === !!n.defaultExpanded) delete expandedMap[n.id]
  else expandedMap[n.id] = willOpen
  computeLayout({ expandOnly: true, toggleNode: n, willOpen })
}
const getPos = (e) => { const r = canvasEl.value.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top } }
// 拖拽快照：带 ±40% 视口外扩边距渲染当前画面，拖动时仅更新快照画布的 CSS transform（60fps 跟手），松手或超出安全边距时才重绘
const dropDragSnapshot = () => {
  const s = dragSnap
  if (!s) return
  dragSnap = null
  if (s.el && s.el.parentNode) s.el.parentNode.removeChild(s.el)
  if (canvasEl.value) canvasEl.value.style.visibility = ''
}
const buildDragSnapshot = () => {
  const el = canvasEl.value
  if (!el || !canvasW || !canvasH) return false
  // 大图外扩边距更大（±50% 视口），减少拖动过程中重建快照次数；小图 ±25%
  const frac = layout.items.length > LARGE_GRAPH_LIMIT ? 0.5 : 0.25
  const mx = Math.max(1, Math.round(canvasW * frac))
  const my = Math.max(1, Math.round(canvasH * frac))
  const W = canvasW + mx * 2
  const H = canvasH + my * 2
  // 拖拽快照按 CSS 1x 分辨率渲染（高 DPI 屏拖动时像素数降至 1/4，合成层移动更流畅），松手后恢复主画布高清重绘
  const snapDpr = Math.min(dpr, 1)
  let s = dragSnap
  if (!s) {
    const cv = document.createElement('canvas')
    cv.className = 'graph-cv-snap'
    cv.style.cssText = 'position:absolute;pointer-events:none;display:block;left:0;top:0;'
    el.insertAdjacentElement('afterend', cv)
    s = dragSnap = { el: cv, mx, my, panX0: 0, panY0: 0 }
  }
  const cv = s.el
  // 尺寸不变时不要重新赋值 width/height（会清空画布并触发纹理重建/整帧上传）
  const pw = Math.max(1, Math.round(W * snapDpr))
  const ph = Math.max(1, Math.round(H * snapDpr))
  if (cv.width !== pw) cv.width = pw
  if (cv.height !== ph) cv.height = ph
  cv.style.width = W + 'px'
  cv.style.height = H + 'px'
  cv.style.left = -mx + 'px'
  cv.style.top = -my + 'px'
  cv.style.transform = 'translate3d(0,0,0)'
  s.mx = mx; s.my = my
  s.panX0 = panX.value
  s.panY0 = panY.value
  const saveW = canvasW, saveH = canvasH, savePanY = panY.value, saveDpr = dpr
  const saveOverride = drawCanvasOverride, saveSkip = skipClampPan, saveSnap = snapshotRender
  canvasW = W; canvasH = H; panY.value = savePanY + my; dpr = snapDpr
  drawCanvasOverride = cv; skipClampPan = true; snapshotRender = true
  try { draw() } finally {
    canvasW = saveW; canvasH = saveH; panY.value = savePanY; dpr = saveDpr
    drawCanvasOverride = saveOverride; skipClampPan = saveSkip; snapshotRender = saveSnap
  }
  el.style.visibility = 'hidden'
  return true
}
let drag = null
const onWinMove = (e) => {
  if (!drag) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
  if (!drag.moved) return
  anchorHoldPan = false
  fastDraw = true
  panX.value = drag.px + dx
  panY.value = drag.py + dy
  clampPan()
  if (!dragSnap) buildDragSnapshot()
  if (dragSnap) {
    const ddx = panX.value - dragSnap.panX0
    const ddy = panY.value - dragSnap.panY0
    if (Math.abs(ddx) > dragSnap.mx * 0.8 || Math.abs(ddy) > dragSnap.my * 0.8) buildDragSnapshot()
    else dragSnap.el.style.transform = 'translate3d(' + ddx + 'px,' + ddy + 'px,0)'
    return
  }
  requestDraw()
}
const onWinUp = () => {
  window.removeEventListener('mousemove', onWinMove)
  window.removeEventListener('mouseup', onWinUp)
  const d = drag
  drag = null
  if (dragSnap) { dropDragSnapshot(); fastDraw = false; requestDraw() }
  else if (fastDraw) { fastDraw = false; requestDraw() }
  if (d && !d.moved && d.node) onNodeOpen(d.node)
}
const onCanvasDown = (e) => {
  if (e.button !== 0) return
  hideTip()
  cancelViewAnim()
  const { sx, sy } = getPos(e)
  const w = toWorld(sx, sy)
  const hit = hitTest(w.x, w.y)
  if (hit && hit.toggle) { toggleNode(hit.it.node); return }
  drag = { moved: false, x: e.clientX, y: e.clientY, px: panX.value, py: panY.value, node: hit ? hit.it.node : null }
  window.addEventListener('mousemove', onWinMove)
  window.addEventListener('mouseup', onWinUp)
}
const onCanvasMove = (e) => {
  if (drag) { hideTip(); return }
  const { sx, sy } = getPos(e)
  const w = toWorld(sx, sy)
  const hit = hitTest(w.x, w.y)
  const nid = hit ? hit.it.id : ''
  const tgl = hit ? !!hit.toggle : false
  if (nid !== hoverId.value || tgl !== hoverToggle.value) { hoverId.value = nid; hoverToggle.value = tgl; requestDraw() }
  // 省略号文本：悬浮显示完整内容
  let reg = null
  for (let i = textRegions.length - 1; i >= 0; i--) {
    const r = textRegions[i]
    if (w.x >= r.x - 2 && w.x <= r.x + r.w + 2 && w.y >= r.y && w.y <= r.y + r.h) { reg = r; break }
  }
  if (reg) showTipAt(sx, sy, reg.text)
  else hideTip()
  if (canvasEl.value) canvasEl.value.style.cursor = (hit || reg) ? 'pointer' : 'grab'
}
const onCanvasLeave = () => { hoverId.value = ''; hoverToggle.value = false; hideTip(); requestDraw() }
const onCanvasWheel = (e) => {
  hideTip()
  cancelViewAnim()
  anchorHoldPan = false
  if (dragSnap) { dropDragSnapshot(); fastDraw = false }
  const mult = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? canvasH : 1)
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault()
    const { sx, sy } = getPos(e)
    const oldZ = zoom.value
    const nz = clampZoom(oldZ * (e.deltaY > 0 ? 0.88 : 1.14))
    if (nz === oldZ) return
    const oldEZ = effZ(oldZ), newEZ = effZ(nz)
    const wx = (sx - viewState.ox) / oldEZ
    const wy = (sy - viewState.oy) / oldEZ
    zoom.value = nz
    panX.value = sx - wx * newEZ - (canvasW - layout.width * newEZ) / 2
    panY.value = sy - wy * newEZ - TOP_PAD
    requestDraw()
    return
  }
  // 鼠标在图谱内滚动：上下滚动画布（按住 Shift 横向滚动），不滚动页面
  e.preventDefault()
  if (e.shiftKey) {
    panX.value -= (e.deltaY || e.deltaX || 0) * mult
  } else {
    panX.value -= (e.deltaX || 0) * mult
    panY.value -= (e.deltaY || 0) * mult
  }
  requestDraw()
}

// ---------- 尺寸 / 监听 ----------
let ro = null
let mo = null
const resizeCanvas = () => {
  if (dragSnap) dropDragSnapshot()
  const el = canvasEl.value
  if (!el) return
  const p = el.parentElement
  if (!p) return
  const r = p.getBoundingClientRect()
  canvasW = Math.max(1, Math.floor(r.width))
  canvasH = Math.max(1, Math.floor(r.height))
  // 轻度超采样，兼顾清晰度与拖拽 / 缩放流畅度；同时限制画布总像素（高分屏/大窗口防止背板过大导致整体卡顿）
  const wantDpr = Math.min(2.5, (window.devicePixelRatio || 1) * 1.25)
  const area = Math.max(1, canvasW * canvasH)
  dpr = Math.max(0.75, Math.min(wantDpr, Math.sqrt(MAX_CANVAS_PIXELS / area)))
  el.width = Math.round(canvasW * dpr)
  el.height = Math.round(canvasH * dpr)
  applyView()
}
const onResizeWin = () => { resizeCanvas(); requestDraw() }

watch(treeSet, (trees) => {
  clearCardCache()
  resetExpansion(trees)
  nextTick(() => { computeLayout(); fitView(); requestDraw() })
})
watch([direction], () => { nextTick(() => { computeLayout(); fitView(); requestDraw() }) })

onMounted(() => {
  resizeCanvas()
  // 大图首屏：把“构建节点树”和“计算布局”拆到两帧里做，避免单个任务超过 500ms 导致压测页 FPS 瞬间掉到个位数
  const gdata = graphData.value || {}
  const taskCnt = gdata.tasks ? gdata.tasks.length : 0
  if (taskCnt > 20000) {
    setTimeout(() => {
      const trees = treeSet.value
      if (!trees || !trees.length) return
      requestAnimationFrame(() => {
        if (!canvasEl.value) return
        computeLayout({ animate: false })
        fitView(false, false)
        requestDraw()
      })
    }, 0)
  } else {
    computeLayout({ animate: false })
    fitView(false, false)
  }
  document.addEventListener('pointerdown', onDocClick)
  document.addEventListener('fullscreenchange', onGraphFsChange)
  const el = canvasEl.value
  if (el) el.addEventListener('wheel', onCanvasWheel, { passive: false })
  if (el && el.parentElement && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { resizeCanvas(); requestDraw() })
    ro.observe(el.parentElement)
  }
  window.addEventListener('resize', onResizeWin)
  if (typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(() => { PAL = null; clearCardCache(); requestDraw() })
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-brand'] })
  }
  window.__graphDebug = {
    nodes: () => layout.items.length > LARGE_GRAPH_LIMIT ? [] : layout.items.map((it) => {
      const tp = togglePos(it)
      return {
        id: it.id, type: it.node.type, title: it.node.title, children: it.children ? it.children.length : 0,
        hasChildren: it.node.children ? it.node.children.length : 0, expanded: isExpanded(it.node),
        x: viewState.ox + it.x * viewState.z, y: viewState.oy + it.y * viewState.z,
        w: it.w * viewState.z, h: it.h * viewState.z,
        toggleX: tp ? viewState.ox + tp.x * viewState.z : null, toggleY: tp ? viewState.oy + tp.y * viewState.z : null
      }
    }),
    pan: () => ({ x: panX.value, y: panY.value }),
    zoom: () => zoom.value,
    stats: () => ({ items: layout.items.length, drawMs: Math.round(lastDrawMs * 100) / 100, width: layout.width, height: layout.height }),
    redraw: () => { const t0 = performance.now(); draw(); return Math.round((performance.now() - t0) * 100) / 100 }
  }
  nextTick(() => { requestDraw() })
  if (F.value.flowDots) startFlow()
})
watch(() => [F.value.flowDots, F.value.cardImages, F.value.shadows], ([flow]) => {
  clearCardCache()
  if (flow) startFlow()
  else stopFlow()
  requestDraw()
})
onBeforeUnmount(() => {
  dropDragSnapshot()
  document.removeEventListener('pointerdown', onDocClick)
  document.removeEventListener('fullscreenchange', onGraphFsChange)
  cancelExitAnim()
  clearCardCache()
  stopFlow()
  stopLayoutAnim()
  cancelViewAnim()
  if (canvasEl.value) canvasEl.value.removeEventListener('wheel', onCanvasWheel)
  window.removeEventListener('resize', onResizeWin)
  window.removeEventListener('mousemove', onWinMove)
  window.removeEventListener('mouseup', onWinUp)
  if (ro) ro.disconnect()
  if (mo) mo.disconnect()
  if (raf) cancelAnimationFrame(raf)
  try { delete window.__graphDebug } catch (e) { window.__graphDebug = undefined }
})

// ---------- 详情抽屉 ----------
const detailOpen = ref(false)
const detailKind = ref('task')
const detailData = ref(null)
const previewVisible = ref(false)
const previewFile = ref(null)
const preview = (f) => { previewFile.value = f; previewVisible.value = true }

const onNodeOpen = (node) => {
  if (node.refType === 'file') { preview(node.ref); return }
  detailNode.value = node
  if (node.type === 'school') { detailKind.value = 'school'; detailData.value = node.ref || null; detailOpen.value = true; return }
  if (node.type === 'project') { detailKind.value = 'project'; detailData.value = null; detailOpen.value = true; return }
  if (node.type === 'group') { detailKind.value = 'group'; detailData.value = null; detailOpen.value = true; return }
  if (node.refType === 'material') { detailKind.value = 'material'; detailData.value = node.ref; detailOpen.value = true; return }
  if (node.refType === 'fund') { detailKind.value = 'fund'; detailData.value = node.ref || null; detailOpen.value = true; return }
  detailKind.value = node.refType
  detailData.value = node.ref
  detailOpen.value = true
}
const dTask = computed(() => (['task', 'point'].includes(detailKind.value) ? detailData.value : null))
const detailNode = ref(null)
// 管理端全省图谱：详情抽屉读取当前节点所属院校的数据
const provinceSchoolData = computed(() => {
  const sid = detailNode.value?.sid
  if (!sid) return null
  return provSchools.value.find((g) => (g.school?.id) === sid) || null
})
const curSchool = computed(() => provinceSchoolData.value?.school || school.value)
const curTasks = computed(() => provinceSchoolData.value?.tasks || allTasks.value)
const curOutcomes = computed(() => provinceSchoolData.value?.outcomes || outcomes.value)
const curIndicators = computed(() => provinceSchoolData.value?.indicators || indicators.value)
const curFiles = computed(() => provinceSchoolData.value?.files || files.value)
const curFunds = computed(() => provinceSchoolData.value?.funds || funds.value)
const curChanges = computed(() => provinceSchoolData.value?.changes || changes.value)
const curTaskMap = computed(() => Object.fromEntries(curTasks.value.map((t) => [t.id, t])))
const dParent = computed(() => (dTask.value?.parentId ? curTaskMap.value[dTask.value.parentId] : null))
const dFiles = computed(() => {
  const d = detailData.value
  if (!d) return []
  if (detailKind.value === 'task' || detailKind.value === 'point') return filesOf(curFiles.value, 'task', d.id)
  if (detailKind.value === 'outcome') return filesOf(curFiles.value, 'outcome', d.id)
  if (detailKind.value === 'indicator') return filesOf(curFiles.value, 'indicator', d.id)
  return []
})
const dOutcomes = computed(() => (detailKind.value === 'task' && detailData.value ? curOutcomes.value.filter((o) => o.taskId === detailData.value.id) : []))
const dIndicators = computed(() => (detailKind.value === 'task' && detailData.value ? curIndicators.value.filter((i) => i.taskId === detailData.value.id) : []))
const dChanges = computed(() => (detailKind.value === 'task' && detailData.value ? curChanges.value.filter((c) => c.taskId === detailData.value.id) : []))
const fundKpi = computed(() => {
  const f = curFunds.value
  const budget = f.sources?.reduce((a, s) => a + Number(s.amount || 0), 0) || 0
  const spent = f.yearly?.reduce((a, y) => a + Number(y.spent || 0), 0) || 0
  return { budget, spent, rate: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0 }
})
const detailMeta = computed(() => {
  const k = detailKind.value
  const isL2 = detailData.value?.level === 2
  // 与画布卡片层级一致：0 项目根/分组 → 1 一级任务 → 2 二级任务点 → 3 目标 → 4 佐证材料
  const depth = k === 'project' || k === 'group' ? 0 : k === 'school' ? 1 : k === 'task' ? (isL2 ? 2 : 1) : k === 'material' ? 4 : 3
  const ls = levelStyle(depth)
  const label = k === 'project' ? '建设项目' : k === 'group' ? '分组' : k === 'school' ? '院校' : k === 'task' ? (isL2 ? '二级任务点' : '一级任务') : k === 'point' ? '任务要点' : k === 'outcome' ? '标志性成果' : k === 'indicator' ? '绩效目标' : k === 'fund' ? '建设资金' : k === 'material' ? '佐证材料' : '详情'
  const iconType = k === 'project' ? 'project' : k === 'group' ? 'group' : k === 'school' ? 'project' : k === 'task' ? 'task' : k === 'material' ? 'file' : k
  return { label, accent: ls.accent, tint: ls.tint, iconUrl: levelIconUrl(depth, iconType) }
})
const projectStats = computed(() => {
  if (isProvince.value) {
    let l1 = 0, l2 = 0, outs = 0, inds = 0, done = 0, total = 0, budget = 0, spent = 0, sum = 0
    for (const g of provSchools.value) {
      const ts = g.tasks || []
      const tl1 = ts.filter((t) => t.level === 1)
      l1 += tl1.length
      l2 += ts.filter((t) => t.level === 2).length
      outs += (g.outcomes || []).length
      inds += (g.indicators || []).length
      done += ts.filter((t) => t.status === '已完成').length
      total += ts.length
      sum += (g.school ? (g.stats?.topAvg || 0) : 0)
      budget += (g.funds?.sources || []).reduce((a, s) => a + Number(s.amount || 0), 0)
      spent += (g.funds?.yearly || []).reduce((a, y) => a + Number(y.spent || 0), 0)
    }
    const avg = provSchools.value.length ? Math.round(sum / provSchools.value.length) : 0
    return { l1, l2, outcomes: outs, indicators: inds, done, total, avg, budget, spent, rate: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0 }
  }
  const l1 = curTasks.value.filter((t) => t.level === 1).length
  const l2 = curTasks.value.filter((t) => t.level === 2).length
  const done = curTasks.value.filter((t) => t.status === '已完成').length
  const avg = curTasks.value.length ? Math.round(curTasks.value.reduce((acc, t) => acc + Number(t.progress || 0), 0) / curTasks.value.length) : 0
  return { l1, l2, outcomes: curOutcomes.value.length, indicators: curIndicators.value.length, done, total: curTasks.value.length, avg, budget: fundKpi.value.budget, spent: fundKpi.value.spent, rate: fundKpi.value.rate }
})
const schoolDetailStats = computed(() => {
  const g = provinceSchoolData.value
  if (!g) return null
  const sch = g.school || {}
  const ts = g.tasks || []
  const l1 = ts.filter((t) => t.level === 1)
  const l2 = ts.filter((t) => t.level === 2)
  const done = l1.filter((t) => t.status === '已完成').length
  const avg = l1.length ? Math.round(l1.reduce((a, t) => a + Number(t.progress || 0), 0) / l1.length) : 0
  const rating = avg >= 70 ? 'A 领先' : avg >= 55 ? 'B 良好' : avg >= 40 ? 'C 推进' : 'D 加力'
  const targets = l1.length + (g.outcomes || []).length + (g.indicators || []).length
  const evidence = (g.files || []).filter((f) => ['task', 'outcome', 'indicator'].includes(f.bizType)).length
  return { sch, l1: l1.length, l2: l2.length, done, avg, rating, targets, evidence, outs: (g.outcomes || []).length, inds: (g.indicators || []).length }
})
const fundView = computed(() => {
  const d = detailData.value
  if (detailKind.value === 'fund' && d && d.budget !== undefined) return { budget: d.budget, spent: d.used, rate: d.useRate, scoped: true, topName: d.topName }
  return { budget: fundKpi.value.budget, spent: fundKpi.value.spent, rate: fundKpi.value.rate, scoped: false, topName: '' }
})
const groupTasks = computed(() => (detailKind.value === 'group' && detailNode.value
  ? (detailNode.value.children || []).map((c) => ({ id: c.id, title: c.title, code: c.code, sub: c.sub, progress: c.progress }))
  : []))
const detailTitle = computed(() => {
  switch (detailKind.value) {
    case 'project': return isProvince.value ? '全省双高院校建设任务图谱' : `${school.value.shortName || school.value.name || '院校'} · 双高建设项目`
    case 'group': return detailNode.value?.title || '分组节点'
    case 'school': return detailData.value?.name || '院校详情'
    case 'task': return detailData.value?.name || '任务详情'
    case 'point': return detailData.value?.name || '任务要点'
    case 'outcome': return detailData.value?.name || '标志性成果'
    case 'indicator': return detailData.value?.name || '绩效目标'
    case 'fund': return detailData.value?.topName ? '建设资金 · ' + detailData.value.topName : '建设资金'
    case 'material': return detailData.value?.title || '佐证材料'
    default: return '详情'
  }
})
const detailSub = computed(() => {
  const d = detailData.value
  switch (detailKind.value) {
    case 'project': return isProvince.value ? (school.value.leader ? `${school.value.leader} · ${school.value.period || '2025—2029'} · ${provSchools.value.length} 所双高院校` : '全省双高院校任务层级结构') : `${school.value.type || ''}双高 · ${school.value.code || ''} · 负责人 ${school.value.leader || '—'}`
    case 'group': return detailNode.value?.sub || '分组节点'
    case 'school': return `${detailData.value?.type || ''}双高 · ${detailData.value?.code || ''} · ${detailData.value?.area || ''} · 负责人 ${detailData.value?.leader || '—'}`
    case 'task': return `${d?.code || ''} · ${d?.level === 1 ? '一级建设任务' : '二级任务点'} · 负责人 ${d?.owner || '—'}`
    case 'point': return `${d?.code || ''} · 负责人 ${d?.owner || '—'} · ${ownerDept(d?.owner)}`
    case 'outcome': return `标志性成果 · ${d?.type || ''} · ${d?.level || ''}`
    case 'indicator': return `绩效目标 · ${d?.code || ''} · ${d?.type || ''}`
    case 'fund': return d?.budget !== undefined ? `任务分摊预算 ${fmtNum(d.budget)} 万元 · 已支出 ${fmtNum(d.used)} 万元 · 使用率 ${d.useRate}%` : `预算 ${fmtNum(fundKpi.value.budget)} 万元 · 已支出 ${fmtNum(fundKpi.value.spent)} 万元`
    case 'material': return `共 ${d?.files?.length || 0} 份佐证材料`
    default: return ''
  }
})

// ---------- 导出（照搬径向关系图谱：GraphExportSimpleDialog + core/export） ----------
const exportOpen = ref(false)
const exportError = ref('')
const exportGraph = ref({ columns: [], nodes: [], links: [] })
const exportColumns = ref([])
const exportNodes = ref([])
const EXPORT_COLUMNS = [
  { key: 'project', label: '建设项目' },
  { key: 'school', label: '院校' },
  { key: 'group', label: '分组' },
  { key: 'task1', label: '一级任务' },
  { key: 'task2', label: '二级任务点' },
  { key: 'point', label: '任务要点' },
  { key: 'outcome', label: '标志性成果' },
  { key: 'indicator', label: '绩效目标' },
  { key: 'fund', label: '建设资金' },
  { key: 'file', label: '佐证材料' }
]
const EXPORT_FIELDS = [
  { key: 'code', label: '编码', field: 'code' },
  { key: 'typeLabel', label: '类型', field: 'typeLabel' },
  { key: 'status', label: '状态', field: 'status' },
  { key: 'progress', label: '进度', field: 'progress' },
  { key: 'owner', label: '负责人', field: 'owner' },
  { key: 'sub', label: '说明', field: 'sub' }
]
const exportFields = EXPORT_FIELDS.map((f) => ({ key: f.key, label: f.label }))
const exportColumnKeyOf = (n) => {
  if (n.type === 'project') return 'project'
  if (n.type === 'school') return 'school'
  if (n.type === 'group') return 'group'
  if (n.type === 'task') return n.badge === '二级任务点' ? 'task2' : 'task1'
  if (n.type === 'point' || n.type === 'outcome' || n.type === 'indicator' || n.type === 'fund') return n.type
  return 'file'
}
const buildExportGraph = () => {
  const nodes = []
  const links = []
  const seen = new Set()
  const walk = (n, parentId) => {
    if (!n) return
    const id = String(n.id)
    if (seen.has(id)) return
    seen.add(id)
    const col = exportColumnKeyOf(n)
    nodes.push({
      id,
      column: col,
      label: n.title || '—',
      fullName: n.title || '—',
      badge: n.code || '',
      abilityType: TYPE_LABEL(n),
      generality: n.status || (n.progress !== undefined && n.progress !== null ? Math.round(Number(n.progress)) + '%' : ''),
      requirement: n.sub || '',
      code: n.code || '',
      typeLabel: TYPE_LABEL(n),
      status: n.status || '',
      progress: n.progress !== undefined && n.progress !== null ? Math.round(Number(n.progress)) + '%' : '',
      owner: (n.ref && n.ref.owner) || '',
      sub: n.sub || ''
    })
    if (parentId) links.push({ from: parentId, to: id, dir: 'ltr' })
    ;(n.children || []).forEach((c) => walk(c, id))
  }
  ;(treeSet.value || []).forEach((root) => walk(root, null))
  const present = new Set(nodes.map((n) => n.column))
  const columns = EXPORT_COLUMNS.filter((c) => present.has(c.key)).map((c) => ({ id: c.key, name: c.label }))
  return { columns, nodes, links }
}
const openExport = () => {
  if (!F.value.export) return
  const graph = buildExportGraph()
  if (!graph.nodes.length) { message.info('当前没有可导出的内容'); return }
  exportGraph.value = graph
  const sources = graphToSources(graph)
  exportColumns.value = sources.columns.map((c) => ({ key: c.key, label: c.label }))
  exportNodes.value = sources.nodes
  exportError.value = ''
  exportOpen.value = true
}
const EXPORT_FORMAT_NAMES = { svg: 'SVG', png: 'PNG', xlsx: 'Excel', xmind: 'XMind', pdf: 'PDF', word: 'Word', json: 'JSON' }
const safeName = (v) => String(v || '任务图谱').replace(/[\\/:*?"<>|]/g, '_') || '任务图谱'
const exportBaseName = () => {
  const who = isProvince.value ? '全省院校' : (school.value.shortName || school.value.name || '院校')
  return safeName(`${who}_任务图谱_${viewLabel.value}`)
}
const MAX_EXPORT_SIDE = 12000
const MAX_EXPORT_PIXELS = 40e6
/** 导出用的节点集合：克隆并固定 alpha=1；有勾选时只保留勾选节点（保留原有相对位置） */
const buildExportItems = (selection) => {
  // 导出时所有未展开的下级全部展开（与画布当前展开状态无关）
  const full = layoutTrees(treeSet.value, direction.value === 'right', () => true)
  const all = full.items
  const allow = selection && Array.isArray(selection.nodeIds) && selection.nodeIds.length
    ? new Set(selection.nodeIds.map(String))
    : null
  const kept = allow ? all.filter((it) => allow.has(String(it.id))) : all
  return kept.map((it) => Object.assign({}, it, {
    alpha: 1,
    children: (it.children || []).filter((k) => !allow || allow.has(String(k.id))).map((k) => Object.assign({}, k, { alpha: 1 }))
  }))
}
const exportItemsBounds = (items) => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  items.forEach((it) => {
    minX = Math.min(minX, it.x); minY = Math.min(minY, it.y)
    maxX = Math.max(maxX, it.x + it.w); maxY = Math.max(maxY, it.y + it.h)
  })
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}
/** 整图（非视口截图）离屏渲染为白底画布：scale = 世界坐标倍率（0/缺省 = 按像素上限取最大）；maxWidth > 0 时按目标宽度计算倍率 */
const renderExportCanvas = (items, scale, maxWidth) => {
  if (!items.length) throw new Error('没有可导出的节点')
  const b = exportItemsBounds(items)
  const pad = 28
  const worldW = b.width + pad * 2
  const worldH = b.height + pad * 2
  let k = Number(scale) > 0 ? Number(scale) : 0
  if (maxWidth > 0) k = maxWidth / worldW
  const cap = Math.min(MAX_EXPORT_SIDE / worldW, MAX_EXPORT_SIDE / worldH, Math.sqrt(MAX_EXPORT_PIXELS / (worldW * worldH)))
  if (!(k > 0)) k = Math.min(2, cap)
  k = Math.max(0.0001, Math.min(k, cap))
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.ceil(worldW * k))
  out.height = Math.max(1, Math.ceil(worldH * k))
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  const p = readPal()
  ctx.save()
  ctx.scale(k, k)
  ctx.translate(pad - b.minX, pad - b.minY)
  drawEdges(ctx, p, items)
  items.forEach((it) => { ctx.save(); ctx.globalAlpha = 1; drawCard(ctx, it, p, false); ctx.restore() })
  items.forEach((it) => { ctx.save(); ctx.globalAlpha = 1; drawToggle(ctx, it, p); ctx.restore() })
  ctx.restore()
  textRegions.length = 0
  return out
}
const EXPORT_TILE_SIDE = 6000
const EXPORT_SINGLE_MAX_SIDE = 16000
const EXPORT_SINGLE_MAX_PIXELS = 100e6
const EXPORT_MAX_PIXELS = 1.2e9
const hitsRect = (x, y, w, h, rect, m = 90) => x + w >= rect.x0 - m && x <= rect.x1 + m && y + h >= rect.y0 - m && y <= rect.y1 + m
/**
 * 导出图片的「分栏网格」布局：当整棵树全部展开后过于扁长（如全省 20 所院校 / 单校 10 个一级任务）时，
 * 把顶层子树各作为一块面板按网格排布，但保持 1:1 原始尺寸（不再为了塞进固定宽度把尺寸压小）。
 */
const buildPanelScene = (root, children) => {
  const isLR = direction.value === 'right'
  const panels = children.map((child) => layoutTrees([child], isLR, () => true)).filter((p) => p.items.length)
  if (!panels.length) return null
  const gap = 76
  const maxPW = Math.max(...panels.map((p) => p.width))
  const maxPH = Math.max(...panels.map((p) => p.height))
  let best = null
  const maxCols = Math.min(panels.length, 6)
  for (let cols = 1; cols <= maxCols; cols++) {
    const rows = Math.ceil(panels.length / cols)
    const tw = cols * maxPW + (cols - 1) * gap
    const th = rows * maxPH + (rows - 1) * gap
    const score = Math.abs(Math.log((tw / Math.max(1, th)) / 1.6))
    if (!best || score < best.score) best = { cols, rows, tw, th, score }
  }
  const rootBox = nodeBox(root)
  const pad = 56
  const headerH = rootBox.h + 76
  const totalW = Math.max(best.tw, rootBox.w + 80) + pad * 2
  const totalH = pad * 2 + headerH + best.th
  const rootPos = { id: String(root.id), node: root, x: (totalW - rootBox.w) / 2, y: pad, w: rootBox.w, h: rootBox.h, depth: 0, children: [], parentId: null }
  const panelPositions = panels.map((res, i) => {
    const col = i % best.cols
    const row = Math.floor(i / best.cols)
    const ox = pad + col * (maxPW + gap) + (maxPW - res.width) / 2
    const oy = pad + headerH + row * (maxPH + gap) + (maxPH - res.height) / 2
    const head = res.items[0]
    return { res, ox, oy, headX: ox + head.x + head.w / 2, headY: oy + head.y }
  })
  return {
    width: totalW,
    height: totalH,
    minX: 0,
    minY: 0,
    paint(ctx, rect, p) {
      const rx = rootPos.x + rootPos.w / 2
      const ry = rootPos.y + rootPos.h
      ctx.save()
      ctx.strokeStyle = p.b4
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.globalAlpha = 0.4
      panelPositions.forEach((pt) => {
        const midY = ry + Math.max(24, Math.min(70, (pt.headY - ry) / 2))
        ctx.beginPath()
        roundedPath(ctx, [{ x: rx, y: ry }, { x: rx, y: midY }, { x: pt.headX, y: midY }, { x: pt.headX, y: pt.headY }], 14)
        ctx.stroke()
      })
      ctx.restore()
      if (hitsRect(rootPos.x, rootPos.y, rootPos.w, rootPos.h, rect, 120)) {
        ctx.save()
        ctx.globalAlpha = 1
        drawCard(ctx, rootPos, p, false)
        ctx.restore()
      }
      panelPositions.forEach(({ res, ox, oy }) => {
        if (!hitsRect(ox, oy, res.width, res.height, rect, 160)) return
        const lr = { x0: rect.x0 - ox, y0: rect.y0 - oy, x1: rect.x1 - ox, y1: rect.y1 - oy }
        ctx.save()
        ctx.translate(ox, oy)
        drawEdges(ctx, p, res.items)
        res.items.forEach((it) => {
          if (!hitsRect(it.x, it.y, it.w, it.h, lr, 90)) return
          ctx.save()
          ctx.globalAlpha = 1
          drawCard(ctx, it, p, false)
          ctx.restore()
        })
        res.items.forEach((it) => {
          if (!hitsRect(it.x, it.y, it.w, it.h, lr, 90)) return
          ctx.save()
          ctx.globalAlpha = 1
          drawToggle(ctx, it, p)
          ctx.restore()
        })
        ctx.restore()
      })
    }
  }
}
const makeFlatScene = (items) => {
  if (!items.length) throw new Error('没有可导出的节点')
  const b = exportItemsBounds(items)
  const pad = 28
  const minX = b.minX - pad
  const minY = b.minY - pad
  return {
    width: b.width + pad * 2,
    height: b.height + pad * 2,
    minX,
    minY,
    paint(ctx, rect, p) {
      ctx.save()
      ctx.translate(-minX, -minY)
      const r = { x0: rect.x0 + minX, y0: rect.y0 + minY, x1: rect.x1 + minX, y1: rect.y1 + minY }
      drawEdges(ctx, p, items)
      items.forEach((it) => {
        if (!hitsRect(it.x, it.y, it.w, it.h, r, 90)) return
        ctx.save()
        ctx.globalAlpha = 1
        drawCard(ctx, it, p, false)
        ctx.restore()
      })
      items.forEach((it) => {
        if (!hitsRect(it.x, it.y, it.w, it.h, r, 90)) return
        ctx.save()
        ctx.globalAlpha = 1
        drawToggle(ctx, it, p)
        ctx.restore()
      })
      ctx.restore()
    }
  }
}
/** 图片导出场景：整图全展开；过扁时长树自动分栏网格（勾选内容 / 批量链路走平铺） */
const buildExportScene = (selection) => {
  const picked = selection && Array.isArray(selection.nodeIds) && selection.nodeIds.length
  if (!picked) {
    const trees = treeSet.value || []
    if (trees.length === 1 && trees[0] && (trees[0].children || []).length >= 4) {
      const flat = layoutTrees(trees, direction.value === 'right', () => true)
      const aspect = flat.width / Math.max(1, flat.height)
      if (Math.max(aspect, 1 / Math.max(0.0001, aspect)) > 6) {
        const scene = buildPanelScene(trees[0], trees[0].children)
        if (scene) return scene
      }
    }
  }
  return makeFlatScene(buildExportItems(selection))
}
/** 渲染导出画布：tileSize > 0 且超出单张上限时按网格切片（逐片回调、及时释放，不保留全部画布）；不缩小尺寸 */
const renderExportTiles = async (scene, k, tileSize, onTile) => {
  const totalW = Math.max(1, Math.ceil(scene.width * k))
  const totalH = Math.max(1, Math.ceil(scene.height * k))
  const single = !(tileSize > 0)
  const cols = single ? 1 : Math.ceil(totalW / tileSize)
  const rows = single ? 1 : Math.ceil(totalH / tileSize)
  const totalTiles = cols * rows
  const p = readPal()
  let count = 0
  let singleCanvas = null
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = single ? 0 : c * tileSize
      const py = single ? 0 : r * tileSize
      const tw = single ? totalW : Math.min(tileSize, totalW - px)
      const th = single ? totalH : Math.min(tileSize, totalH - py)
      if (tw <= 0 || th <= 0) continue
      const cv = document.createElement('canvas')
      cv.width = tw
      cv.height = th
      const ctx = cv.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, tw, th)
      ctx.save()
      ctx.scale(k, k)
      ctx.translate(-px / k, -py / k)
      scene.paint(ctx, { x0: px / k, y0: py / k, x1: (px + tw) / k, y1: (py + th) / k }, p)
      ctx.restore()
      count += 1
      setExportProgress('正在渲染图谱（' + count + ' / ' + totalTiles + '）…', 30 + Math.round((count / totalTiles) * 45))
      if (single) {
        singleCanvas = cv
      } else {
        if (onTile) await onTile({ canvas: cv, x: px, y: py, index: count, total: totalTiles })
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
  }
  textRegions.length = 0
  return { canvas: singleCanvas, width: totalW, height: totalH, count }
}
/** 缩放倍率：尊重用户选择的倍率（不因展开节点多而压小），仅按像素总量上限保护 */
const fitExportScale = (scene, wanted) => {
  let k = Number(wanted) > 0 ? Number(wanted) : 1
  const pixels = scene.width * scene.height * k * k
  if (pixels > EXPORT_MAX_PIXELS) k = Math.sqrt(EXPORT_MAX_PIXELS / (scene.width * scene.height))
  return k
}
const isSingleExportFit = (scene, k) => {
  const totalW = Math.ceil(scene.width * k)
  const totalH = Math.ceil(scene.height * k)
  return totalW <= EXPORT_SINGLE_MAX_SIDE && totalH <= EXPORT_SINGLE_MAX_SIDE && totalW * totalH <= EXPORT_SINGLE_MAX_PIXELS
}
const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result || ''))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})
const svgTextFromDataUrl = (href, width, height) =>
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
  'width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' +
  '<image x="0" y="0" width="' + width + '" height="' + height + '" xlink:href="' + href + '"/></svg>'
const onExportConfirm = (selection, format, scale, mode, batch) => {
  if (batch && batch.column) return runBatchExport(selection, format, scale, batch.column)
  return runExport(selection, format, scale, mode)
}
const exportAs = (format = 'xlsx', scale = 0) => runExport(null, format, scale, 'live')
const runExport = async (selection, format, scale, mode) => {
  const key = format === 'excel' ? 'xlsx' : format
  const base = exportBaseName()
  let graph = exportGraph.value
  if (!graph || !graph.nodes || !graph.nodes.length) {
    graph = buildExportGraph()
    if (graph.nodes.length) exportGraph.value = graph
  }
  if (!graph || !graph.nodes || !graph.nodes.length) {
    exportError.value = '当前没有可导出的内容'
    return
  }
  const picked = mode === 'live' ? null : selection
  const name = EXPORT_FORMAT_NAMES[key] || String(key).toUpperCase()
  beginExportProgress('正在准备导出数据…', { title: '正在导出 ' + name })
  try {
    if (key === 'xlsx' || key === 'word' || key === 'xmind') {
      setExportProgress('正在生成 ' + name + '…', 25)
      let data = graph
      if (picked) {
        const sub = selectionToGraph(graph, picked)
        if (sub.nodes.length) data = sub
      }
      const opts = {
        graphData: data,
        selection: picked || undefined,
        fields: EXPORT_FIELDS,
        filename: base + (key === 'xlsx' ? '.xlsx' : key === 'word' ? '.docx' : '.xmind'),
        sheetName: base,
        title: base
      }
      if (key === 'xlsx') await exportExcel(opts)
      else if (key === 'word') await exportWord(opts)
      else await exportXmind(opts)
    } else if (key === 'json') {
      setExportProgress('正在生成 JSON…', 25)
      let data = graph
      if (picked) {
        const sub = selectionToGraph(graph, picked)
        if (sub.nodes.length) data = sub
      }
      exportJson({ graphData: data, filename: base + '.json' })
    } else {
      setExportProgress('正在准备渲染图谱…', 25)
      const scene = buildExportScene(picked)
      if (key === 'svg') {
        const targetWidth = Number(scale) > 0 ? Number(scale) : 0
        const k = fitExportScale(scene, Math.max(1, targetWidth > 0 ? targetWidth / scene.width : 1))
        const single = isSingleExportFit(scene, k)
        if (single) {
          const res = await renderExportTiles(scene, k, 0)
          const canvas = res.canvas
          setExportProgress('正在生成 SVG…', 85)
          const blob = await canvasToBlob(canvas, 'image/png')
          if (!blob) throw new Error('画布快照失败')
          const href = await blobToDataUrl(blob)
          const svg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + res.width + '" height="' + res.height + '" viewBox="0 0 ' + res.width + ' ' + res.height + '">' +
            '<image x="0" y="0" width="' + res.width + '" height="' + res.height + '" xlink:href="' + href + '"/></svg>'
          downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), base + '.svg')
        } else {
          const totalW = Math.ceil(scene.width * k)
          const totalH = Math.ceil(scene.height * k)
          const useJpeg = totalW * totalH > 150e6
          const mime = useJpeg ? 'image/jpeg' : 'image/png'
          const parts = []
          const res = await renderExportTiles(scene, k, EXPORT_TILE_SIDE, async (t) => {
            const blob = await canvasToBlob(t.canvas, mime)
            if (!blob) throw new Error('画布快照失败')
            const href = await blobToDataUrl(blob)
            parts.push('<image x="' + t.x + '" y="' + t.y + '" width="' + t.canvas.width + '" height="' + t.canvas.height + '" xlink:href="' + href + '"/>')
          })
          setExportProgress('正在拼装 SVG…', 85)
          const svg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + res.width + '" height="' + res.height + '" viewBox="0 0 ' + res.width + ' ' + res.height + '">' +
            parts.join('') + '</svg>'
          downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), base + '.svg')
        }
      } else if (key === 'png') {
        const k = fitExportScale(scene, Number(scale) > 0 ? Number(scale) : 1)
        const single = isSingleExportFit(scene, k)
        if (single) {
          const res = await renderExportTiles(scene, k, 0)
          setExportProgress('正在生成 PNG…', 88)
          await exportPng({ canvas: res.canvas, filename: base + '.png' })
        } else {
          const pages = []
          await renderExportTiles(scene, k, EXPORT_TILE_SIDE, async (t) => {
            const b = await canvasToBlob(t.canvas, 'image/png')
            if (b) pages.push(b)
          })
          setExportProgress('正在编码 PNG 分页…', 88)
          await exportPng({ pages, filename: base + '.png' })
        }
      } else if (key === 'pdf') {
        const k = fitExportScale(scene, Number(scale) > 0 ? Number(scale) : 1)
        const pages = []
        await renderExportTiles(scene, k, EXPORT_TILE_SIDE, async (t) => {
          const b = await canvasToBlob(t.canvas, 'image/jpeg')
          if (b) pages.push(b)
        })
        setExportProgress('正在生成 PDF…', 88)
        await exportPdf({ pages, filename: base + '.pdf' })
      } else {
        throw new Error('未知导出格式：' + key)
      }
    }
    setExportProgress('正在下载…', 95)
    exportOpen.value = false
    exportError.value = ''
    message.success('导出成功')
  } catch (e) {
    exportError.value = (e && (e.message || e.msg)) || '导出失败'
    message.error('导出失败')
    if (typeof console !== 'undefined') console.error('[org-graph-export]', key, e)
  } finally {
    endExportProgress()
  }
}
const safeFileLabel = (v) => String(v == null ? '' : v).replace(/[\\/:*?"<>|]/g, '_').trim() || '未命名'
/** 从子图里取某节点的链路（祖先 + 自己 + 后代），返回 { columns, nodes, links } 子集（照搬径向导出） */
const extractChainGraph = (graph, targetId) => {
  const nodesIn = (graph && graph.nodes) || []
  const columnsIn = (graph && graph.columns) || []
  const linksIn = (graph && graph.links) || []
  const target = String(targetId)
  const fwd = new Map()
  const rev = new Map()
  const add = (m, a, b) => { let arr = m.get(a); if (!arr) { arr = []; m.set(a, arr); } arr.push(b) }
  linksIn.forEach((l) => {
    const f = String(l.from)
    const t = String(l.to)
    add(fwd, f, t)
    add(rev, t, f)
    if (l.dir === 'both') { add(fwd, t, f); add(rev, f, t) }
  })
  const keep = new Set([target])
  const walk = (adj) => {
    const seen = new Set([target])
    const q = [target]
    while (q.length) {
      const cur = q.shift()
      ;(adj.get(cur) || []).forEach((n) => {
        if (seen.has(n)) return
        seen.add(n)
        keep.add(n)
        q.push(n)
      })
    }
  }
  walk(fwd)
  walk(rev)
  const nodes = nodesIn.filter((n) => keep.has(String(n.id)))
  const links = linksIn.filter((l) => keep.has(String(l.from)) && keep.has(String(l.to)))
  const colsWithNodes = new Set(nodes.map((n) => String(n.column)))
  const columns = columnsIn.filter((c) => colsWithNodes.has(String(c && c.id)))
  return { columns, nodes, links }
}
const blobToArrayBuffer = (blob) => {
  if (blob && typeof blob.arrayBuffer === 'function') return blob.arrayBuffer()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error || new Error('读取文件失败'))
    reader.readAsArrayBuffer(blob)
  })
}
const zipBlobFiles = async (files) => {
  const zip = new JSZip()
  for (const f of files) zip.file(f.name, await blobToArrayBuffer(f.blob))
  return zip.generateAsync({ type: 'blob', compression: 'STORE' })
}
const runBatchExport = async (selection, format, scale, columnKey) => {
  const key = format === 'excel' ? 'xlsx' : format
  const base = exportBaseName()
  let graph = exportGraph.value
  if (!graph || !graph.nodes || !graph.nodes.length) {
    graph = buildExportGraph()
    if (graph.nodes.length) exportGraph.value = graph
  }
  if (!selection || !graph || !graph.nodes.length) { exportError.value = '没有可导出的内容'; return }
  const name = EXPORT_FORMAT_NAMES[key] || key.toUpperCase()
  beginExportProgress('正在准备逐节点导出…', { title: '正在导出 ' + name, subtitle: '按层级逐节点导出' })
  try {
    const subset = selectionToGraph(graph, selection)
    const colIndex = subset.columns.findIndex((c) => String(c.id) === String(columnKey))
    if (colIndex < 0) throw new Error('找不到要导出的层级')
    const positions = subset.positions || new Map()
    const byId = new Map(subset.nodes.map((n) => [String(n.id), n]))
    const targets = []
    ;(selection.nodeIds || []).forEach((id) => {
      const at = positions.get(String(id))
      if (!at || at.ci !== colIndex) return
      const item = byId.get(String(id))
      if (item) targets.push({ id: String(id), label: item.fullName || item.label || item.name || String(id) })
    })
    if (!targets.length) throw new Error('当前层级没有勾选节点')
    const files = []
    for (let k = 0; k < targets.length; k++) {
      const target = targets[k]
      setExportProgress('正在导出 ' + target.label + '（' + (k + 1) + '/' + targets.length + '）', Math.round((k / targets.length) * 100), { done: k, total: targets.length })
      const chain = extractChainGraph(subset, target.id)
      const sources = graphToSources(chain)
      let blob
      if (key === 'xlsx') blob = await buildGraphExcel({ columns: sources.columns, nodes: sources.nodes, edges: sources.edges, fields: EXPORT_FIELDS, sheetName: target.label })
      else if (key === 'word') blob = await buildGraphWord({ columns: sources.columns, nodes: sources.nodes, edges: sources.edges, fields: EXPORT_FIELDS, sheetName: target.label })
      else if (key === 'xmind') blob = await buildGraphXmind({ columns: sources.columns, nodes: sources.nodes, edges: sources.edges, fields: EXPORT_FIELDS, title: target.label })
      else if (key === 'json') blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), columns: chain.columns || [], nodes: chain.nodes || [], links: chain.links || [] }, null, 2)], { type: 'application/json' })
      else {
        const items = buildExportItems({ nodeIds: (chain.nodes || []).map((n) => String(n.id)) })
        if (!items.length) throw new Error('没有可导出的节点')
        if (key === 'png') {
          const canvas = renderExportCanvas(items, Number(scale) > 0 ? Number(scale) : 0.8)
          blob = await canvasToBlob(canvas, 'image/png')
        } else if (key === 'svg') {
          const canvas = renderExportCanvas(items, 0, Number(scale) > 0 ? Number(scale) : 1600)
          const png = await canvasToBlob(canvas, 'image/png')
          if (!png) throw new Error('画布快照失败')
          blob = new Blob([svgTextFromDataUrl(await blobToDataUrl(png), canvas.width, canvas.height)], { type: 'image/svg+xml' })
        } else if (key === 'pdf') {
          const canvas = renderExportCanvas(items, 1.2)
          const jpeg = await canvasToBlob(canvas, 'image/jpeg')
          if (!jpeg) throw new Error('画布快照失败')
          blob = await buildGraphPdf([jpeg])
        } else {
          throw new Error('未知导出格式：' + key)
        }
      }
      const ext = key === 'word' ? 'docx' : key
      files.push({ name: String(k + 1).padStart(2, '0') + '-' + safeFileLabel(target.label) + '.' + ext, blob })
    }
    setExportProgress('正在打包…', 99, { done: targets.length, total: targets.length })
    const zipBlob = await zipBlobFiles(files)
    downloadBlob(zipBlob, base + '-' + safeFileLabel(columnKey) + '.zip')
    exportOpen.value = false
    exportError.value = ''
    message.success('导出成功')
  } catch (e) {
    exportError.value = (e && (e.message || e.msg)) || '导出失败'
    message.error('导出失败')
    if (typeof console !== 'undefined') console.error('[org-graph-export]', key, e)
  } finally {
    endExportProgress()
  }
}

// ---------- 导入（模板下载 + 任务 Excel 导入） ----------
const importOpen = ref(false)
const importFileEl = ref(null)
const importError = ref('')
const importFileName = ref('')
const importPreview = ref(null)
const openImport = () => {
  if (!featureState['import']) return
  importOpen.value = true
  importError.value = ''
  importPreview.value = null
  importFileName.value = ''
  if (importFileEl.value) importFileEl.value.value = ''
}
const downloadImportTemplateFile = async () => {
  try {
    await downloadTemplateFile()
    message.success('导入模板已下载')
  } catch (e) {
    message.error('模板下载失败')
  }
}
const handleImportFile = async (file) => {
  importError.value = ''
  importPreview.value = null
  importFileName.value = ''
  if (!file) return
  importFileName.value = file.name
  if (!/\.xlsx$/i.test(file.name)) {
    importError.value = '仅支持 .xlsx 文件，请使用「下载导入模板」生成的模板填写'
    return
  }
  try {
    const buf = await file.arrayBuffer()
    const rows = await readXlsxRows(buf)
    const res = parseTaskRows(rows, graphData.value)
    if (!res.ok) {
      importError.value = (res.errors || ['解析失败']).join('；')
      return
    }
    importPreview.value = { graph: res.graph, counts: res.counts }
  } catch (e) {
    importError.value = (e && (e.message || e.msg)) || '文件解析失败'
  }
}
const onImportFileChange = (e) => {
  const f = e && e.target && e.target.files ? e.target.files[0] : null
  handleImportFile(f)
}
const confirmImport = () => {
  const p = importPreview.value
  if (!p || !p.graph) return
  importedGraph.value = p.graph
  importOpen.value = false
  importPreview.value = null
  importError.value = ''
  message.success(`已导入任务图谱（一级任务 ${p.counts.l1} 项，二级任务点 ${p.counts.l2} 个）`)
  emit('import', p.graph)
  nextTick(() => { computeLayout(); fitView(); requestDraw() })
}

const resetAll = () => {
  view.value = 'type'
  clearFilters()
  ownerFilter.value = ''
  level.value = defaultLevel.value
  direction.value = 'down'
  Object.assign(show, { project: true, tasks: true, subtasks: true, points: true, outcomes: true, indicators: true, funds: true, evidence: true, owner: true, progress: true })
  nextTick(() => { computeLayout(); fitView() })
  message.success('已重置视图、筛选、节点显示与画布缩放')
}
</script>

<template>
  <div ref="graphRootRef" class="graph-root">
    <!-- 分组选择（负责人 / 部门） -->
    <div v-if="view === 'owner' && !isProvince && hasResult" class="group-chips">
      <button v-for="g in ownerGroups" :key="g.key" type="button" class="gchip" :class="{ 'is-on': selectedOwner === g.key }" @click="selectedOwner = g.key">
        <el-icon><User /></el-icon>{{ g.key }}<span class="gc-count">{{ g.tasks.length }}</span>
      </button>
    </div>
    <div v-if="view === 'dept' && !isProvince && hasResult" class="group-chips">
      <button v-for="g in deptGroups" :key="g.key" type="button" class="gchip" :class="{ 'is-on': selectedDept === g.key }" @click="selectedDept = g.key">
        <el-icon><OfficeBuilding /></el-icon>{{ g.key }}<span class="gc-count">{{ g.tasks.length }}</span>
      </button>
    </div>

    <!-- 画布（Canvas 渲染） -->
    <div class="panel graph-canvas-wrap">
      <div ref="canvasRef" class="graph-canvas">
        <canvas ref="canvasEl" class="graph-cv" @mousedown="onCanvasDown" @mousemove="onCanvasMove" @mouseleave="onCanvasLeave" />
        <!-- 右上悬浮工具栏：搜索 + 筛选 / 设置 / 导入 / 导出（照搬双高平台 /admin/graph） -->
        <div ref="topbarRef" class="graph-topbar" @mousedown.stop>
          <div class="gt-search">
            <el-input v-model="keywordInput" placeholder="搜索任务 / 负责人 / 成果 / 文件" clearable prefix-icon="Search" style="width: 300px" @enter="applyKeyword" @blur="applyKeyword" />
          </div>
          <div class="graph-actionbar">
            <div class="gt-pop-wrap">
              <el-button :icon="'Filter'" :class="{ 'gt-btn-on': filterOpen }" @click="toggleFilter">筛选<span v-if="filterCount" class="gt-badge">{{ filterCount }}</span></el-button>
              <div v-if="filterOpen" class="gt-pop gt-filter-pop">
                <div class="gt-lb">任务状态</div>
                <el-select v-model="statusFilter" multiple collapse-tags collapse-tags-tooltip placeholder="任务状态（全部）" style="width: 100%">
                  <el-option v-for="s in TASK_STATUS" :key="s" :label="s" :value="s" />
                </el-select>
                <div class="gt-lb">负责人</div>
                <el-select v-model="ownerFilter" clearable placeholder="负责人（全部）" style="width: 100%">
                  <el-option v-for="o in owners" :key="o" :label="o" :value="o" />
                </el-select>
                <el-button :icon="'RefreshLeft'" @click="resetFilters">重置筛选</el-button>
              </div>
            </div>
            <div class="gt-pop-wrap">
              <el-button :icon="'Setting'" :class="{ 'gt-btn-on': settingOpen }" @click="toggleSetting">设置<span v-if="settingCount" class="gt-badge">{{ settingCount }}</span></el-button>
              <div v-if="settingOpen" class="gt-pop gt-set-pop">
                <div class="gt-lb">布局方向</div>
                <div class="seg">
                  <button type="button" class="seg-btn" :class="{ 'is-on': direction === 'down' }" @click="direction = 'down'"><el-icon><Sort /></el-icon>往下</button>
                  <button type="button" class="seg-btn" :class="{ 'is-on': direction === 'right' }" @click="direction = 'right'"><el-icon><Fold /></el-icon>往右</button>
                </div>
                <div class="gt-lb">视图</div>
                <el-select v-model="view" style="width: 100%">
                  <el-option v-for="v in viewOptions" :key="v.value" :label="v.label" :value="v.value" />
                </el-select>
                <div class="gt-lb">显示层级</div>
                <el-select v-model="level" style="width: 100%">
                  <el-option v-for="o in levelOptions" :key="o.value" :value="o.value" :label="o.label" />
                </el-select>
                <el-button :icon="'RefreshLeft'" @click="resetAll">重置视图</el-button>
              </div>
            </div>
            <button v-if="featureState['import']" type="button" class="graph-import-btn" @click="openImport"><el-icon><Upload /></el-icon>导入</button>
            <button v-if="F.export" type="button" class="graph-export-btn" @click="openExport"><el-icon><Download /></el-icon>导出</button>
          </div>
        </div>
        <div class="graph-hint"><el-icon><InfoFilled /></el-icon>滚轮上下浏览 · 拖拽平移 · Ctrl + 滚轮缩放 · 点击节点查看详情 · 点击数字标签展开 / 收起</div>
        <!-- 左下角图例（可收起，点击节点类型切换显隐） -->
        <div v-if="F.legend" class="graph-legend" :class="{ 'is-collapsed': !legendOpen }" aria-label="图例" @mousedown.stop>
          <div class="lg-head" @click="legendOpen = !legendOpen">
            <el-icon><Collection /></el-icon>
            <span>图例</span>
            <span class="lg-sub">点击切换显隐</span>
            <el-icon class="lg-chev" :class="{ open: legendOpen }"><ArrowDown /></el-icon>
          </div>
          <div v-show="legendOpen" class="lg-body">
            <div class="lg-group">
              <div class="lg-title">节点类型</div>
              <div class="lg-grid">
                <button
                  v-for="it in LEGEND_ITEMS"
                  :key="it.key"
                  type="button"
                  class="lg-chip"
                  :class="{ 'is-toggle': !!it.showKey, 'is-off': !!it.showKey && !show[it.showKey] }"
                  :disabled="!it.showKey"
                  :title="it.showKey ? '点击切换显隐' : ''"
                  @click="toggleLegend(it)"
                ><i class="gl-dot" :style="{ background: it.color }" />{{ it.label }}</button>
              </div>
            </div>
          </div>
        </div>
        <div class="graph-tools" :class="{ 'with-legend': F.legend }" @mousedown.stop>
          <button type="button" title="缩小" @click="zoomOut"><el-icon><ZoomOut /></el-icon></button>
          <span class="gt-zoom mono">{{ zoomText }}</span>
          <button type="button" title="放大" @click="zoomIn"><el-icon><ZoomIn /></el-icon></button>
          <button type="button" title="适应画布" @click="fitCanvas"><el-icon><Aim /></el-icon></button>
          <span class="gt-tool-sep" />
          <button type="button" :title="isGraphFs ? '退出全屏' : '全屏显示'" :class="{ 'is-on': isGraphFs }" @click="toggleGraphFs">
            <el-icon>
              <FullscreenExit v-if="isGraphFs" />
              <Fullscreen v-else />
            </el-icon>
          </button>
        </div>
        <div class="minimap-card" :class="{ 'is-collapsed': !miniOpen }" @mousedown.stop>
          <div class="lg-head" @click="toggleMini">
            <el-icon><MapLocation /></el-icon>
            <span>鸟瞰图</span>
            <el-icon class="lg-chev" :class="{ open: miniOpen }"><ArrowDown /></el-icon>
          </div>
          <div v-show="miniOpen" class="mm-body">
            <div class="graph-minimap" title="点击或拖动定位" @mousedown.stop>
              <canvas ref="miniEl" class="mini-cv" @mousedown="onMiniDown" />
            </div>
          </div>
        </div>
        <button type="button" class="graph-switch-btn" @mousedown.stop @click="switchOpen = true"><el-icon><Setting /></el-icon>功能开关</button>
        <div v-if="tip.show" class="graph-tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">{{ tip.text }}</div>
        <div v-if="!hasResult" class="graph-empty">
          <EmptyState icon="network-topology" title="没有符合筛选条件的节点" :desc="allTasks.length ? '可尝试清空关键词、状态或负责人筛选后重试。' : '该院校尚未生成建设任务台账，完成申报审批后系统将自动生成建设台账，即可查看任务图谱。'">
            <template v-if="allTasks.length" #action><el-button type="primary" @click="clearFilters">清空筛选</el-button></template>
          </EmptyState>
        </div>
      </div>
    </div>

    <!-- 功能开关（整合：功能开关 / 布局方向） -->
    <SgDialog v-model="switchOpen" title="功能开关" width="547px" append-to-body>
      <div class="switch-list">
        <div class="switch-sec-title">功能开关</div>
        <div v-for="it in FEATURE_SWITCH_ITEMS" :key="it.key" class="switch-row">
          <div class="switch-info">
            <div class="switch-label">{{ it.label }}</div>
            <div class="muted">{{ it.desc }}</div>
          </div>
          <button
            type="button"
            class="og-switch"
            :class="{ 'is-on': featureOn(it) }"
            role="switch"
            :aria-checked="featureOn(it)"
            :aria-label="it.label"
            @click="setFeature(it.key, !featureOn(it))"
          ><span class="og-switch-dot" /></button>
        </div>

        <template v-if="featureState.directionSwitch">
          <div class="switch-sec-title">布局方向</div>
          <div class="switch-row">
            <div class="switch-info">
              <div class="switch-label">布局方向</div>
              <div class="muted">往下（TB）/ 往右（LR）切换</div>
            </div>
            <div class="dir-switch">
              <span class="dir-label" :class="{ 'is-on': direction === 'down' }">往下</span>
              <button
                type="button"
                class="og-switch"
                :class="{ 'is-on': direction === 'right' }"
                role="switch"
                :aria-checked="direction === 'right'"
                aria-label="切换布局方向"
                @click="direction = direction === 'down' ? 'right' : 'down'"
              ><span class="og-switch-dot" /></button>
              <span class="dir-label" :class="{ 'is-on': direction === 'right' }">往右</span>
            </div>
          </div>
        </template>

      </div>
      <template #footer><el-button type="primary" @click="switchOpen = false">完成</el-button></template>
    </SgDialog>

    <!-- 导出图谱（照搬径向关系图谱 GraphExportSimpleDialog） -->
    <GraphExportSimpleDialog
      v-model:visible="exportOpen"
      :columns="exportColumns"
      :nodes="exportNodes"
      :fields="exportFields"
      :formats="F.exportFormats"
      :supports-live="true"
      title="导出图谱"
      :error-text="exportError"
      @confirm="onExportConfirm"
    />

    <!-- 导入任务图谱（模板下载 + Excel 导入） -->
    <SgDialog v-model="importOpen" title="导入任务图谱" width="620px" append-to-body>
      <div class="imp-box">
        <div class="imp-step">
          <div class="imp-step-hd">
            <b>1. 下载导入模板</b>
            <el-button size="small" :icon="'Download'" @click="downloadImportTemplateFile">下载导入模板</el-button>
          </div>
          <div class="muted">模板含表头与示例行：一级任务（编码 / 名称 / 负责人 / 权重 / 进度 / 状态 / 说明）+ 二级任务点（可选）</div>
        </div>
        <div class="imp-step">
          <div class="imp-step-hd">
            <b>2. 选择填写好的 Excel 文件</b>
            <span v-if="importFileName" class="muted imp-file-name">{{ importFileName }}</span>
          </div>
          <input ref="importFileEl" class="imp-file" type="file" accept=".xlsx" @change="onImportFileChange" />
          <div class="muted">仅支持按模板填写的 .xlsx 文件；相同一级任务编码的多行会自动合并为同一任务，未填写二级列则只生成一级任务。</div>
        </div>
        <div v-if="importPreview" class="imp-ok">解析成功：一级任务 {{ importPreview.counts.l1 }} 项 · 二级任务点 {{ importPreview.counts.l2 }} 个</div>
        <div v-if="importError" class="imp-err">{{ importError }}</div>
        <div class="form-tip">导入后将替换当前画布显示的任务图谱（切换院校可恢复原数据）。</div>
      </div>
      <template #footer>
        <el-button @click="importOpen = false">取消</el-button>
        <el-button type="primary" :disabled="!importPreview" @click="confirmImport">开始导入</el-button>
      </template>
    </SgDialog>

    <!-- 节点详情抽屉（自定义头部，无默认头部横条） -->
    <SgDrawer v-model="detailOpen" size="889px" bare class="tg-drawer">
      <div class="tg-shell" :style="{ '--tg-accent': detailMeta.accent, '--tg-tint': detailMeta.tint }">
        <header class="tg-head" :class="'is-' + detailKind">
          <div class="tg-head-bg" aria-hidden="true"></div>
          <div class="tg-head-ico"><img :src="detailMeta.iconUrl" alt="" /></div>
          <div class="tg-head-main">
            <div class="tg-head-top">
              <span class="tg-kind">{{ detailMeta.label }}</span>
              <button type="button" class="tg-close" aria-label="关闭" @click="detailOpen = false"><el-icon><Close /></el-icon></button>
            </div>
            <h2 class="tg-title">{{ detailTitle }}</h2>
            <div class="tg-sub">{{ detailSub }}</div>
            <div v-if="detailKind === 'task' && detailData" class="tg-chips">
              <StatusTag :status="detailData.status" />
              <span class="tg-pill">进度 <b class="mono">{{ detailData.progress }}%</b></span>
              <span class="tg-pill">{{ detailData.level === 1 ? '一级建设任务' : '二级任务点' }}</span>
            </div>
            <div v-else-if="detailKind === 'indicator' && detailData" class="tg-chips">
              <StatusTag :status="detailData.status" />
              <span class="tg-pill">目标 <b class="mono">{{ fmtNum(detailData.target, 2) }} {{ detailData.unit }}</b></span>
            </div>
            <div v-else-if="detailKind === 'fund'" class="tg-chips">
              <span class="tg-pill">预算 <b class="mono">{{ fmtNum(fundView.budget) }} 万元</b></span>
              <span class="tg-pill">执行率 <b class="mono">{{ fundView.rate }}%</b></span>
            </div>
            <div v-else-if="detailKind === 'outcome' && detailData" class="tg-chips">
              <span class="tg-pill">级别 <b>{{ detailData.level }}</b></span>
              <span class="tg-pill">类型 <b>{{ detailData.type }}</b></span>
            </div>
          </div>
        </header>

        <div class="tg-content">
          <!-- 项目概览 -->
          <template v-if="detailKind === 'project'">
            <div class="tg-tiles">
              <div class="tg-tile"><span class="tg-tile-k">一级建设任务</span><span class="tg-tile-v mono">{{ projectStats.l1 }}<small> 项</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">二级任务点</span><span class="tg-tile-v mono">{{ projectStats.l2 }}<small> 个</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">标志性成果</span><span class="tg-tile-v mono">{{ projectStats.outcomes }}<small> 项</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">绩效目标</span><span class="tg-tile-v mono">{{ projectStats.indicators }}<small> 项</small></span></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">项目进度</div>
              <div class="tg-prog-row"><div class="tg-prog"><i :style="{ width: projectStats.avg + '%' }" /></div><b class="mono">{{ projectStats.avg }}%</b></div>
              <div class="tg-meta-line">已完成任务 {{ projectStats.done }} / {{ projectStats.total }} 项 · 资金预算 {{ fmtNum(projectStats.budget) }} 万元 · 已支出 {{ fmtNum(projectStats.spent) }} 万元（执行率 {{ projectStats.rate }}%）</div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">项目信息</div>
              <div class="tg-kv">
                <div class="tg-kv-item"><div class="k">{{ isProvince ? '覆盖范围' : '建设院校' }}</div><div class="v">{{ isProvince ? `全省 ${provSchools.length} 所双高院校` : curSchool.name }}</div></div>
                <div class="tg-kv-item"><div class="k">{{ isProvince ? '建设类别' : '院校类别 / 编码' }}</div><div class="v">{{ isProvince ? `国家级 ${provSchools.filter(g => (g.school && g.school.type) === '国家级').length} 所 · 省级 ${provSchools.filter(g => (g.school && g.school.type) === '省级').length} 所` : `${curSchool.type}双高` }}<template v-if="!isProvince"> · <span class="mono">{{ curSchool.code }}</span></template></div></div>
                <div class="tg-kv-item"><div class="k">项目负责人</div><div class="v">{{ curSchool.leader || '—' }}</div></div>
                <div class="tg-kv-item"><div class="k">建设周期</div><div class="v">{{ curSchool.period || '2025—2029' }}</div></div>
                <div class="tg-kv-item span2"><div class="k">台账生成时间</div><div class="v mono">{{ isProvince ? '各院校按可行性研究报告通过后系统自动生成' : (fmtDateTime(curSchool.extractedAt) || '—') }}</div></div>
              </div>
            </div>
            <div class="tg-tip"><el-icon><InfoFilled /></el-icon>滚轮上下浏览图谱，点击任务卡片查看详情；点击连线上的数字标签展开或收起下级节点（数字为子节点数量）。</div>
          </template>

          <!-- 院校详情（管理端全省图谱） -->
          <template v-else-if="detailKind === 'school' && schoolDetailStats">
            <div class="tg-tiles">
              <div class="tg-tile"><span class="tg-tile-k">总体进度</span><span class="tg-tile-v mono">{{ schoolDetailStats.avg }}<small>%</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">一级任务</span><span class="tg-tile-v mono">{{ schoolDetailStats.l1 }}<small> 项</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">二级任务点</span><span class="tg-tile-v mono">{{ schoolDetailStats.l2 }}<small> 个</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">任务目标</span><span class="tg-tile-v mono">{{ schoolDetailStats.targets }}<small> 个</small></span></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">院校信息</div>
              <div class="tg-kv">
                <div class="tg-kv-item"><div class="k">院校名称</div><div class="v">{{ schoolDetailStats.sch.name }}</div></div>
                <div class="tg-kv-item"><div class="k">类别 / 编码</div><div class="v">{{ schoolDetailStats.sch.type }}双高 · <span class="mono">{{ schoolDetailStats.sch.code }}</span></div></div>
                <div class="tg-kv-item"><div class="k">所属市州</div><div class="v">{{ schoolDetailStats.sch.area }}</div></div>
                <div class="tg-kv-item"><div class="k">负责人</div><div class="v">{{ schoolDetailStats.sch.leader || '—' }}</div></div>
                <div class="tg-kv-item"><div class="k">标志性成果</div><div class="v">{{ schoolDetailStats.outs }} 项</div></div>
                <div class="tg-kv-item"><div class="k">绩效指标</div><div class="v">{{ schoolDetailStats.inds }} 项</div></div>
                <div class="tg-kv-item"><div class="k">已登记佐证</div><div class="v">{{ schoolDetailStats.evidence }} 份</div></div>
                <div class="tg-kv-item"><div class="k">综合评级</div><div class="v"><StatusTag :status="schoolDetailStats.rating" :text="schoolDetailStats.rating" /></div></div>
              </div>
            </div>
            <div class="tg-tip"><el-icon><InfoFilled /></el-icon>点击连线数字标签展开该院校的十大建设任务、二级任务点与任务目标；点击任务卡片查看任务详情。</div>
          </template>

          <!-- 分组节点 -->
          <template v-else-if="detailKind === 'group'">
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">分组下的一级建设任务</div><span class="tg-count">{{ groupTasks.length }} 项</span></div>
              <div v-if="!groupTasks.length" class="tg-empty">暂无任务</div>
              <div v-for="t in groupTasks" :key="t.id" class="tg-row">
                <span class="tg-row-dot" />
                <div class="tg-row-main"><div class="tg-row-t">{{ t.title }}</div><div class="tg-row-s">{{ t.code }}<template v-if="t.sub"> · {{ t.sub }}</template></div></div>
                <span class="tg-row-val mono">{{ t.progress || 0 }}%</span>
              </div>
            </div>
            <div class="tg-tip"><el-icon><InfoFilled /></el-icon>该节点为分组节点，展开后点击任务卡片可查看具体任务详情。</div>
          </template>

          <!-- 任务详情 -->
          <template v-else-if="detailKind === 'task' && detailData">
            <div class="tg-sec">
              <div class="tg-sec-title">基本信息</div>
              <div class="tg-kv">
                <div class="tg-kv-item"><div class="k">任务编码</div><div class="v mono">{{ detailData.code }}</div></div>
                <div class="tg-kv-item"><div class="k">任务类型 / 层级</div><div class="v">{{ detailData.level === 1 ? '一级建设任务' : '二级任务点' }}</div></div>
                <div class="tg-kv-item"><div class="k">上级任务</div><div class="v">{{ dParent ? dParent.name : '—（项目根）' }}</div></div>
                <div class="tg-kv-item"><div class="k">负责部门</div><div class="v">{{ ownerDept(detailData.owner) }}</div></div>
                <div class="tg-kv-item"><div class="k">负责人</div><div class="v">{{ detailData.owner || '—' }}</div></div>
                <div class="tg-kv-item"><div class="k">权重</div><div class="v mono">{{ fmtNum(detailData.weight, 0) }}%</div></div>
                <div class="tg-kv-item span2"><div class="k">描述 / 本期进展说明</div><div class="v">{{ detailData.note || '暂无进展说明（可在填报工作台填写）' }}</div></div>
              </div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">任务进度</div>
              <div class="tg-prog-row"><div class="tg-prog"><i :style="{ width: (detailData.progress || 0) + '%' }" /></div><b class="mono">{{ detailData.progress || 0 }}%</b></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">佐证材料</div><span class="tg-count">{{ dFiles.length }} 份</span></div>
              <div v-if="!dFiles.length" class="tg-empty">暂无佐证材料</div>
              <div v-for="f in dFiles" :key="f.id" class="tg-row">
                <span class="tg-file-ico"><el-icon><Document /></el-icon></span>
                <div class="tg-row-main"><div class="tg-row-t">{{ f.name }}</div><div class="tg-row-s">{{ f.sizeText }}</div></div>
                <el-button link type="primary" size="small" @click="preview(f)">预览</el-button>
              </div>
            </div>
            <div v-if="dIndicators.length || dOutcomes.length" class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">关联目标</div><span class="tg-count">{{ dIndicators.length + dOutcomes.length }} 项</span></div>
              <div v-for="i in dIndicators" :key="'i' + i.id" class="tg-row">
                <span class="tg-tag is-warn">绩效</span>
                <div class="tg-row-main"><div class="tg-row-t">{{ i.name }}</div><div class="tg-row-s mono">{{ fmtNum(i.current, 2) }} / {{ fmtNum(i.target, 2) }} {{ i.unit }}</div></div>
                <StatusTag :status="i.status" />
              </div>
              <div v-for="o in dOutcomes" :key="'o' + o.id" class="tg-row">
                <span class="tg-tag is-out">成果</span>
                <div class="tg-row-main"><div class="tg-row-t">{{ o.name }}</div><div class="tg-row-s">{{ o.type }} · {{ o.level }}</div></div>
              </div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">历史记录</div>
              <div class="tg-tl">
                <div class="tg-tl-item is-ok">
                  <span class="tg-tl-dot" />
                  <div class="tg-tl-main"><div class="tg-tl-t">{{ fmtDateTime(curSchool.extractedAt) || '—' }}</div><div class="tg-tl-d">台账生成：可行性研究报告通过审批后，系统自动生成建设任务、成果、绩效与资金台账</div></div>
                </div>
                <div class="tg-tl-item">
                  <span class="tg-tl-dot" />
                  <div class="tg-tl-main"><div class="tg-tl-t">当前</div><div class="tg-tl-d">批次进度更新：进度 {{ detailData.progress }}%，状态「{{ detailData.status }}」</div></div>
                </div>
                <div v-for="c in dChanges" :key="c.id" class="tg-tl-item" :class="{ 'is-ok': c.status === '已通过', 'is-er': c.status === '已退回' }">
                  <span class="tg-tl-dot" />
                  <div class="tg-tl-main"><div class="tg-tl-t">{{ fmtDateTime(c.submittedAt) }} · 任务变更（{{ c.type }} · {{ c.status }}）</div><div class="tg-tl-d">{{ c.beforeContent }} → {{ c.afterContent }}</div></div>
                </div>
              </div>
            </div>
          </template>

          <!-- 任务要点 -->
          <template v-else-if="detailKind === 'point' && detailData">
            <div class="tg-tip"><el-icon><InfoFilled /></el-icon>任务要点来源于可行性研究报告与本批次填报的「本期进展说明」，由院校端在填报工作台维护。</div>
            <div class="tg-sec">
              <div class="tg-sec-title">要点信息</div>
              <div class="tg-kv">
                <div class="tg-kv-item"><div class="k">所属任务</div><div class="v">{{ detailData.name }}（<span class="mono">{{ detailData.code }}</span>）</div></div>
                <div class="tg-kv-item"><div class="k">负责人</div><div class="v">{{ detailData.owner || '—' }}</div></div>
                <div class="tg-kv-item"><div class="k">当前进度</div><div class="v mono">{{ detailData.progress || 0 }}%</div></div>
                <div class="tg-kv-item"><div class="k">任务状态</div><div class="v"><StatusTag :status="detailData.status" /></div></div>
              </div>
              <div class="tg-prog-row" style="margin-top: 14px"><div class="tg-prog"><i :style="{ width: (detailData.progress || 0) + '%' }" /></div><b class="mono">{{ detailData.progress || 0 }}%</b></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">任务要点 / 本期进展说明</div>
              <div class="tg-note">{{ detailData.note || '该任务尚未填写本期进展说明，可在填报工作台的任务详情中补充。' }}</div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">佐证材料</div><span class="tg-count">{{ dFiles.length }} 份</span></div>
              <div v-if="!dFiles.length" class="tg-empty">暂无佐证材料</div>
              <div v-for="f in dFiles" :key="f.id" class="tg-row">
                <span class="tg-file-ico"><el-icon><Document /></el-icon></span>
                <div class="tg-row-main"><div class="tg-row-t">{{ f.name }}</div><div class="tg-row-s">{{ f.sizeText }}</div></div>
                <el-button link type="primary" size="small" @click="preview(f)">预览</el-button>
              </div>
            </div>
          </template>

          <!-- 标志性成果 -->
          <template v-else-if="detailKind === 'outcome' && detailData">
            <div class="tg-sec">
              <div class="tg-sec-title">成果信息</div>
              <div class="tg-kv">
                <div class="tg-kv-item"><div class="k">成果级别</div><div class="v">{{ detailData.level }}</div></div>
                <div class="tg-kv-item"><div class="k">成果类型</div><div class="v">{{ detailData.type }}</div></div>
                <div class="tg-kv-item"><div class="k">完成时间</div><div class="v mono">{{ fmtDate(detailData.finishDate) }}</div></div>
                <div class="tg-kv-item"><div class="k">关联任务</div><div class="v">{{ taskName(detailData.taskId) }}</div></div>
                <div class="tg-kv-item span2"><div class="k">成果说明</div><div class="v">{{ detailData.note || detailData.remark || '—' }}</div></div>
              </div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">佐证材料</div><span class="tg-count">{{ dFiles.length }} 份</span></div>
              <div v-if="!dFiles.length" class="tg-empty">暂无佐证材料</div>
              <div v-for="f in dFiles" :key="f.id" class="tg-row">
                <span class="tg-file-ico"><el-icon><Document /></el-icon></span>
                <div class="tg-row-main"><div class="tg-row-t">{{ f.name }}</div><div class="tg-row-s">{{ f.sizeText }}</div></div>
                <el-button link type="primary" size="small" @click="preview(f)">预览</el-button>
              </div>
            </div>
          </template>

          <!-- 绩效目标 -->
          <template v-else-if="detailKind === 'indicator' && detailData">
            <div class="tg-tiles c3">
              <div class="tg-tile"><span class="tg-tile-k">目标值</span><span class="tg-tile-v mono">{{ fmtNum(detailData.target, 2) }}<small> {{ detailData.unit }}</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">当前值</span><span class="tg-tile-v mono">{{ fmtNum(detailData.current, 2) }}<small> {{ detailData.unit }}</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">完成率</span><span class="tg-tile-v mono">{{ Number(detailData.target) > 0 ? Math.min(100, Math.round((Number(detailData.current) / Number(detailData.target)) * 100)) : 0 }}<small>%</small></span></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">目标进度</div>
              <div class="tg-prog-row"><div class="tg-prog"><i :style="{ width: (Number(detailData.target) > 0 ? Math.min(100, Math.round((Number(detailData.current) / Number(detailData.target)) * 100)) : 0) + '%' }" /></div><b class="mono">{{ Number(detailData.target) > 0 ? Math.min(100, Math.round((Number(detailData.current) / Number(detailData.target)) * 100)) : 0 }}%</b></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">指标信息</div>
              <div class="tg-kv">
                <div class="tg-kv-item"><div class="k">指标编码</div><div class="v mono">{{ detailData.code }}</div></div>
                <div class="tg-kv-item"><div class="k">指标类型</div><div class="v">{{ detailData.type }}</div></div>
                <div class="tg-kv-item"><div class="k">关联任务</div><div class="v">{{ taskName(detailData.taskId) }}</div></div>
                <div class="tg-kv-item"><div class="k">状态</div><div class="v"><StatusTag :status="detailData.status" /></div></div>
                <div class="tg-kv-item span2"><div class="k">数据来源 / 说明</div><div class="v">{{ detailData.source || '—' }}</div></div>
              </div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">佐证材料</div><span class="tg-count">{{ dFiles.length }} 份</span></div>
              <div v-if="!dFiles.length" class="tg-empty">暂无佐证材料</div>
              <div v-for="f in dFiles" :key="f.id" class="tg-row">
                <span class="tg-file-ico"><el-icon><Document /></el-icon></span>
                <div class="tg-row-main"><div class="tg-row-t">{{ f.name }}</div><div class="tg-row-s">{{ f.sizeText }}</div></div>
                <el-button link type="primary" size="small" @click="preview(f)">预览</el-button>
              </div>
            </div>
          </template>

          <!-- 资金 -->
          <template v-else-if="detailKind === 'fund'">
            <div class="tg-tiles c3">
              <div class="tg-tile"><span class="tg-tile-k">{{ fundView.scoped ? '任务分摊预算' : '预算总额' }}</span><span class="tg-tile-v mono">{{ fmtNum(fundView.budget) }}<small> 万元</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">累计支出</span><span class="tg-tile-v mono">{{ fmtNum(fundView.spent) }}<small> 万元</small></span></div>
              <div class="tg-tile"><span class="tg-tile-k">资金执行率</span><span class="tg-tile-v mono">{{ fmtNum(fundView.rate) }}<small>%</small></span></div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">资金来源</div>
              <div v-for="src in curFunds.sources || []" :key="src.id || src.name" class="tg-row">
                <div class="tg-row-main"><div class="tg-row-t">{{ src.name }}</div></div>
                <span class="tg-row-val mono">{{ fmtNum(src.amount) }} 万元</span>
              </div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-title">分年度预算与支出</div>
              <div v-for="y in curFunds.yearly || []" :key="y.id || y.year" class="tg-row">
                <div class="tg-row-main"><div class="tg-row-t">{{ y.year }} 年度</div></div>
                <span class="tg-row-val mono">预算 {{ fmtNum(y.budget) }} · 支出 {{ fmtNum(y.spent) }} 万元</span>
              </div>
            </div>
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">支出明细</div><span class="tg-count">{{ (curFunds.details || []).length }} 条</span></div>
              <div v-if="!(curFunds.details || []).length" class="tg-empty">尚无支出明细</div>
              <div v-for="d in curFunds.details || []" :key="d.id" class="tg-row">
                <span class="tg-row-s mono" style="flex: none">{{ fmtDate(d.spendDate) }}</span>
                <div class="tg-row-main"><div class="tg-row-t">{{ d.item }}</div></div>
                <span class="tg-row-val mono">{{ fmtNum(d.amount, 2) }} 万元</span>
              </div>
            </div>
          </template>

          <!-- 佐证材料 -->
          <template v-else-if="detailKind === 'material' && detailData">
            <div class="tg-sec">
              <div class="tg-sec-hd"><div class="tg-sec-title">佐证材料</div><span class="tg-count">{{ (detailData.files || []).length }} 份</span></div>
              <div v-if="!(detailData.files || []).length" class="tg-empty">暂无佐证材料</div>
              <div v-for="f in detailData.files || []" :key="f.id" class="tg-row">
                <span class="tg-file-ico"><el-icon><Document /></el-icon></span>
                <div class="tg-row-main"><div class="tg-row-t">{{ f.name }}</div><div class="tg-row-s">{{ f.sizeText }}</div></div>
                <el-button link type="primary" size="small" @click="preview(f)">预览</el-button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </SgDrawer>

    <FilePreviewDialog v-model="previewVisible" :file="previewFile" :resolver="fileResolver" />
  </div>
</template>

<style scoped>
.graph-root { --graph-line: color-mix(in srgb, var(--td-brand-color-5) 60%, #a3b7c5); }
.group-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 11px; }
.gchip {
  display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 13px;
  border: 1px solid var(--app-line); border-radius: 999px; background: var(--app-surface);
  font-size: 16px; color: var(--td-text-color-secondary); cursor: pointer; transition: all .14s;
}
.gchip:hover { border-color: var(--td-brand-color-4); color: var(--td-text-color-primary); }
.gchip.is-on { background: var(--td-brand-color-light); border-color: var(--td-brand-color-3); color: var(--td-brand-color-8); font-weight: 600; }
.gc-count { font-size: 14px; padding: 0 7px; height: 21px; line-height: 21px; border-radius: 999px; background: var(--app-surface-3); color: var(--td-text-color-secondary); font-variant-numeric: tabular-nums; }
.gchip.is-on .gc-count { background: var(--app-surface); color: var(--td-brand-color-8); }

.graph-root { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: var(--gap); }
.graph-root:fullscreen { padding: 8px; background: #fff; }
.graph-root > .panel { flex: none; }
.graph-canvas-wrap { overflow: hidden; border-radius: 21px; flex: 1 1 0 !important; min-height: 240px; display: flex; flex-direction: column; }
.graph-canvas { flex: 1; height: auto !important; min-height: 0; }
.graph-canvas-wrap .graph-tools { z-index: 6; }
.graph-canvas {
  position: relative;
  height: 798px;
  overflow: hidden;
  border-radius: 21px;
  cursor: grab;
  background:
    radial-gradient(760px 340px at 50% -12%, color-mix(in srgb, var(--td-brand-color-1) 90%, transparent), transparent 72%),
    radial-gradient(color-mix(in srgb, var(--td-brand-color-4) 24%, #e2e9ef) 1.2px, transparent 1.2px) 0 0 / 20px 20px,
    #fff;
  user-select: none;
}
.graph-cv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; }
.graph-topbar {
  position: absolute; right: 12px; top: 12px; z-index: 12;
  display: flex; align-items: center; gap: 8px; max-width: calc(100% - 24px); cursor: default;
}
.gt-search { display: flex; align-items: center; }
.graph-actionbar { display: flex; align-items: center; gap: 6px; }
.graph-actionbar .el-button { position: relative; height: 42px; }
.gt-pop-wrap { position: relative; }
.gt-badge {
  position: absolute; z-index: 2; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
  border-radius: 999px; background: var(--td-error-color-6); color: #fff; font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; border: 2px solid #fff;
}
.gt-pop {
  position: absolute; top: calc(100% + 8px); right: 0; z-index: 13; width: 236px;
  display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 14px;
  background: rgba(255, 255, 255, .96);
  border: 1px solid color-mix(in srgb, var(--td-brand-color-3) 50%, #fff);
  box-shadow: 0 16px 36px -20px rgba(16, 24, 40, .38), inset 0 1px 0 #fff;
}
.gt-lb { font-size: 13px; font-weight: 700; color: var(--td-brand-color-8); padding: 2px 2px 0; letter-spacing: .3px; }
.gt-btn-on { background: linear-gradient(120deg, var(--td-brand-color-1), var(--td-brand-color-2)) !important; border-color: var(--td-brand-color-4) !important; }
.seg { display: inline-flex; gap: 2px; padding: 3px; background: #eef2f6; border-radius: 11px; }
.seg-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 32px; padding: 0 11px; flex: 1;
  border: none; border-radius: 9px; background: transparent; color: var(--td-text-color-secondary);
  font-size: 15px; cursor: pointer; font-family: inherit;
}
.seg-btn.is-on { background: #fff; color: var(--td-brand-color-8); font-weight: 650; box-shadow: 0 2px 6px rgba(16, 24, 40, .1); }

/* 画布内悬浮工具：缩放（底部左侧，避开图例） */
.graph-tools {
  position: absolute; left: 16px; bottom: 16px; z-index: 7;
  display: flex; align-items: center; gap: 2px; padding: 4px;
  background: rgba(255, 255, 255, .94); border: 1px solid #e3ebf2; border-radius: 14px;
  box-shadow: var(--sh-2); cursor: default;
}
.graph-tools.with-legend { left: 214px; }
.graph-import-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 42px; padding: 0 14px;
  border: 1px solid #e3ebf2; border-radius: 14px; background: rgba(255, 255, 255, .94); color: var(--ink-2);
  font: 600 15px/1 var(--td-font-family); cursor: pointer;
  box-shadow: var(--sh-2); transition: color .16s, border-color .16s, transform .16s;
}
.graph-import-btn:hover { color: var(--td-brand-color-8); border-color: var(--td-brand-color-4); transform: translateY(-1px); }
.graph-import-btn:active { transform: scale(.96); }
.graph-import-btn .el-icon { font-size: 16px; }
.graph-export-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 42px; padding: 0 15px;
  border: none; border-radius: 14px; background: var(--td-brand-color-6); color: #fff;
  font: 600 15px/1 var(--td-font-family); cursor: pointer;
  box-shadow: 0 10px 20px -12px color-mix(in srgb, var(--td-brand-color-7) 80%, transparent);
  transition: background .16s, transform .16s;
}
.graph-export-btn:hover { background: var(--td-brand-color-5); transform: translateY(-1px); }
.graph-export-btn:active { transform: scale(.96); }
.graph-export-btn .el-icon { font-size: 17px; }
.graph-tools button { width: 34px; height: 34px; border: none; background: transparent; border-radius: 9px; color: var(--ink-2); display: grid; place-items: center; cursor: pointer; font-size: 18px; transition: background .16s, color .16s, transform .16s; }
.graph-tools button:hover { background: var(--td-brand-color-light); color: var(--td-brand-color-8); transform: translateY(-1px); }
.graph-tools button:active { transform: scale(.94); }
.graph-tools .gt-tool-sep { width: 1px; height: 20px; background: var(--line); margin: 0 2px; }
.graph-tools button.is-on { background: var(--td-brand-color-1); color: var(--td-brand-color-8); }

/* 左下角图例（可收起） */
.graph-legend {
  position: absolute; left: 12px; bottom: 12px; z-index: 11;
  display: flex; flex-direction: column; max-height: calc(100% - 24px);
  width: 190px; border-radius: 16px;
  background: rgba(255, 255, 255, .94); border: 1px solid color-mix(in srgb, var(--td-brand-color-3) 45%, #fff);
  box-shadow: 0 16px 36px -22px rgba(16, 24, 40, .35), inset 0 1px 0 #fff; overflow: hidden;
  cursor: default; user-select: none;
}
.lg-head {
  display: flex; align-items: center; gap: 7px; height: 42px; box-sizing: border-box; padding: 0 12px;
  font-size: 15px; font-weight: 750; color: var(--ink); cursor: pointer; user-select: none;
  background: linear-gradient(120deg, #fff 40%, var(--td-brand-color-1));
}
.lg-head > .el-icon:first-child { color: var(--td-brand-color-7); font-size: 16px; }
.lg-sub { font-size: 12px; font-weight: 500; color: var(--ink-3); margin-left: 2px; }
.lg-chev { margin-left: auto; color: var(--ink-3); font-size: 14px; transition: transform .2s ease; }
.lg-chev.open { transform: rotate(180deg); }
.lg-body { display: flex; flex-direction: column; gap: 10px; padding: 4px 12px 12px; min-height: 0; overflow-y: auto; }
.lg-group { display: flex; flex-direction: column; gap: 5px; }
.lg-title { font-size: 13px; font-weight: 600; color: var(--td-text-color-placeholder); margin-right: 2px; }
.lg-grid { display: flex; flex-direction: column; align-items: stretch; gap: 4px; }
.lg-chip {
  display: flex; align-items: center; justify-content: flex-start; gap: 6px; width: 100%; height: 27px;
  padding: 0 8px; border: 1px solid color-mix(in srgb, var(--td-brand-color-3) 45%, #fff); border-radius: 8px;
  background: #fff; font-size: 13px; font-weight: 600; color: var(--ink-2); cursor: pointer;
  transition: all .14s; font-family: inherit; white-space: nowrap; overflow: hidden;
}
.lg-chip.is-toggle:hover { background: var(--td-brand-color-1); border-color: var(--td-brand-color-4); color: var(--td-brand-color-8); }
.lg-chip.is-off { opacity: .5; text-decoration: line-through; background: var(--app-surface-2); border-color: var(--line); }
.lg-chip:disabled { cursor: default; opacity: 1; }
.gl-dot { width: 9px; height: 9px; border-radius: 3px; flex: none; display: inline-block; }
.graph-switch-btn {
  position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 7;
  display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 16px;
  border: 1px solid rgba(255, 255, 255, .9); border-radius: 999px;
  background: rgba(255, 255, 255, .94); color: var(--ink-2);
  font: 600 14px/1 var(--td-font-family); cursor: pointer;
  box-shadow: 0 12px 26px -16px rgba(16, 24, 40, .38), inset 0 1px 0 #fff;
  transition: color .16s, background .16s, transform .16s;
}
.graph-switch-btn:hover { color: var(--td-brand-color-8); background: #fff; transform: translateX(-50%) translateY(-1px); }
.graph-switch-btn:active { transform: translateX(-50%) scale(.96); }
.graph-switch-btn .el-icon { font-size: 16px; }

/* 右下角鸟瞰图（可收起） */
.minimap-card {
  position: absolute; right: 12px; bottom: 12px; z-index: 11;
  width: 244px; border-radius: 16px;
  background: rgba(255, 255, 255, .94); border: 1px solid color-mix(in srgb, var(--td-brand-color-3) 45%, #fff);
  box-shadow: 0 16px 36px -22px rgba(16, 24, 40, .35), inset 0 1px 0 #fff; overflow: hidden;
  cursor: default; user-select: none;
}
.minimap-card .lg-head { background: linear-gradient(120deg, #fff 40%, var(--td-brand-color-1)); }
.mm-body { padding: 6px 8px 8px; }
.graph-minimap {
  position: relative; width: 100%; height: 160px; padding: 4px; box-sizing: border-box;
  background: #f7fafc; border: 1px solid var(--line-soft); border-radius: 10px; cursor: pointer;
}
.mini-cv { display: block; width: 100%; height: 100%; border-radius: 8px; background: transparent; }
.graph-tip {
  position: absolute; z-index: 20; transform: translate(-50%, -100%);
  max-width: 433px; padding: 9px 14px; border-radius: 11px;
  background: rgba(22, 32, 43, .95); color: #fff; font-size: 15px; line-height: 1.55;
  box-shadow: 0 12px 26px -12px rgba(0, 0, 0, .45); pointer-events: none;
  white-space: normal; word-break: break-all;
}
.graph-hint {
  position: absolute; left: 16px; top: 16px; z-index: 6; max-width: min(502px, calc(100% - 46px));
  display: inline-flex; align-items: flex-start; gap: 6px; line-height: 1.5;
  padding: 7px 14px; border-radius: 16px; background: rgba(255, 255, 255, .9);
  border: 1px solid #eaf0f5; box-shadow: 0 4px 10px -8px rgba(16, 24, 40, .25);
  font-size: 16px; color: var(--ink-3); pointer-events: none;
}
.graph-stage {
  position: absolute; left: 50%; top: 0; padding: 41px 34px 55px;
  transform-origin: top center;
  transition: transform .16s var(--app-ease-out, ease);
  width: max-content;
}
.graph-lines {
  position: absolute; left: 0; top: 0;
  overflow: visible; pointer-events: none; z-index: 0;
}
.graph-lines :deep(path) {
  fill: none;
  stroke: var(--graph-line, #a7bcc9);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.graph-stage :deep(.gn-node) { position: relative; z-index: 1; }
.graph-canvas.is-dragging .graph-stage { transition: none; }
.graph-stage.dir-right { display: flex; justify-content: flex-start; }
.graph-empty { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 4; width: min(638px, 80vw); background: var(--app-surface); border: 1px solid #eaf0f5; border-radius: 18px; box-shadow: var(--sh-1); }
.group-grid { display: flex; gap: 25px; align-items: flex-start; flex-wrap: wrap; }
.group-cell { display: flex; flex-direction: column; align-items: center; }
.exp-row { margin-bottom: var(--gap); }
.exp-label { font-size: 16px; color: var(--td-text-color-secondary); margin-bottom: 7px; font-weight: 500; }
.exp-rec { display: flex; align-items: center; gap: 11px; padding: 9px 0; border-bottom: 1px solid var(--app-line-soft); }
.exp-rec-name { font-size: 16px; font-weight: 500; word-break: break-all; }

.switch-list { display: flex; flex-direction: column; gap: 2px; }
.imp-box { display: flex; flex-direction: column; gap: 14px; }
.imp-step { padding: 12px 14px; border-radius: 12px; background: var(--app-surface-2); border: 1px solid var(--app-line-soft); }
.imp-step-hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; font-size: 16px; color: var(--td-text-color-primary); }
.imp-step .muted { line-height: 1.6; }
.imp-file { display: block; width: 100%; margin: 4px 0 8px; padding: 8px 10px; border-radius: 10px; border: 1px dashed var(--app-line-strong); background: #fff; font: 15px/1.4 var(--td-font-family); color: var(--ink-2); cursor: pointer; box-sizing: border-box; }
.imp-file-name { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.imp-ok { padding: 10px 14px; border-radius: 12px; background: var(--td-success-color-light); color: var(--td-success-color-active); font-size: 15px; font-weight: 600; }
.imp-err { padding: 10px 14px; border-radius: 12px; background: var(--td-error-color-light); color: var(--td-error-color-active); font-size: 15px; line-height: 1.6; word-break: break-word; }
.switch-sec-title {
  margin: 10px 0 4px; padding-left: 9px; font-size: 14px; font-weight: 700; color: var(--ink-3);
  border-left: 3px solid var(--td-brand-color-5); line-height: 1.2;
}
.switch-sec-title:first-child { margin-top: 0; }
.switch-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 9px 10px; border-radius: 10px; }
.switch-row:hover { background: var(--app-surface-2); }
.switch-info { min-width: 0; }
.switch-label { font-size: 16px; font-weight: 600; color: var(--td-text-color-primary); }
.switch-info .muted { margin-top: 2px; line-height: 1.45; }
.og-switch {
  position: relative; flex: none; width: 44px; height: 24px; padding: 0; border: none; border-radius: 999px;
  background: #cfd9e2; cursor: pointer; transition: background .18s;
}
.og-switch-dot {
  position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 3px rgba(16, 24, 40, .28); transition: transform .18s;
}
.og-switch.is-on { background: var(--td-brand-color-6); }
.og-switch.is-on .og-switch-dot { transform: translateX(20px); }
.dir-switch { display: inline-flex; align-items: center; gap: 8px; flex: none; }
.dir-label { font-size: 14px; color: var(--ink-3); transition: color .16s; }
.dir-label.is-on { color: var(--td-brand-color-8); font-weight: 700; }
.detail-sec { margin-top: var(--gap); }
.detail-sec-title { font-size: 16px; font-weight: 600; color: var(--td-text-color-primary); margin-bottom: 9px; padding-left: 9px; border-left: 3px solid var(--td-brand-color); line-height: 1.2; }
.d-file-row { display: flex; align-items: center; gap: 9px; padding: 8px 0; border-bottom: 1px solid var(--app-line-soft); font-size: 16px; }
.d-rel-row { display: flex; align-items: center; gap: 9px; padding: 7px 0; border-bottom: 1px solid var(--app-line-soft); font-size: 16px; }
.mini-stat { background: var(--app-surface-2); border: 1px solid var(--app-line); border-radius: 11px; padding: 11px 14px; }
.mini-stat .v { font-size: 21px; font-weight: 700; }
.mini-stat .v small { font-size: 14px; font-weight: 500; color: var(--td-text-color-placeholder); }
.mini-stat .k { font-size: 15px; color: var(--td-text-color-secondary); margin-top: 2px; }

/* ---------- 节点详情抽屉（重新设计：自定义头部，无默认头部横条） ---------- */
.tg-shell { --tg-accent: var(--td-brand-color-6); --tg-tint: var(--td-brand-color-1); display: flex; flex-direction: column; height: 100%; background: #f4f8fa; }
.tg-head { position: relative; flex: none; display: flex; align-items: flex-start; gap: 14px; padding: 18px 25px 23px 21px; background: linear-gradient(155deg, #ffffff 0%, color-mix(in srgb, var(--tg-tint) 78%, #fff) 100%); border-bottom: 1px solid rgba(16, 24, 40, .05); overflow: hidden; }
.tg-head-bg { position: absolute; right: -57px; top: -80px; width: 274px; height: 274px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--tg-accent) 30%, transparent), transparent 68%); pointer-events: none; }
.tg-head-ico { position: relative; flex: none; width: 96px; height: 96px; margin-top: -4px; display: grid; place-items: center; filter: drop-shadow(0 10px 14px rgba(16, 24, 40, .2)); }
.tg-head-ico :deep(img) { width: 89px; height: 89px; object-fit: contain; }
.tg-head-main { position: relative; flex: 1; min-width: 0; }
.tg-head-top { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 11px; }
.tg-kind { position: relative; display: inline-flex; align-items: center; height: 27px; padding: 0 13px 0 25px; border-radius: 999px; background: color-mix(in srgb, var(--tg-accent) 13%, #fff); border: 1px solid color-mix(in srgb, var(--tg-accent) 28%, #fff); color: var(--tg-accent); font-size: 14px; font-weight: 700; }
.tg-kind::before { content: ''; position: absolute; left: 11px; top: 50%; width: 6px; height: 6px; margin-top: -2.5px; border-radius: 50%; background: var(--tg-accent); }
.tg-close { width: 40px; height: 40px; border-radius: 50%; border: none; background: rgba(255, 255, 255, .85); color: var(--ink-2); display: grid; place-items: center; cursor: pointer; font-size: 18px; transition: all .16s; }
.tg-close:hover { background: #fff; color: var(--td-brand-color-8); transform: rotate(90deg); }
.tg-close:hover { color: var(--ink); border-color: var(--td-brand-color-3); box-shadow: 0 4px 10px -6px rgba(16, 24, 40, .2); }
.tg-title { position: relative; margin: 11px 0 0; font-size: 23px; font-weight: 700; letter-spacing: -.3px; color: var(--ink); line-height: 1.35; word-break: break-word; }
.tg-sub { position: relative; margin-top: 6px; font-size: 16px; color: var(--ink-3); line-height: 1.5; }
.tg-chips { position: relative; display: flex; flex-wrap: wrap; gap: 9px; margin-top: 14px; }
.tg-pill { display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 11px; border-radius: 999px; background: rgba(255, 255, 255, .88); border: 1px solid var(--line); font-size: 14px; color: var(--ink-2); }
.tg-pill b { color: var(--tg-accent); font-weight: 700; }
.tg-content { flex: 1; min-height: 0; overflow-y: auto; padding: 0; display: flex; flex-direction: column; gap: 0; }
.tg-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 11px; padding: 16px 22px; }
.tg-tiles.c3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.tg-tile { display: flex; flex-direction: column; gap: 7px; padding: 15px 16px; border-radius: 16px; background: #fff; border: 1px solid #e8eff4; box-shadow: 0 8px 18px -16px rgba(16, 24, 40, .25), inset 0 1px 0 #fff; }
.tg-tile-k { font-size: 14px; color: var(--ink-3); }
.tg-tile-v { font-size: 23px; font-weight: 700; color: var(--ink); line-height: 1.15; }
.tg-tile-v small { font-size: 14px; font-weight: 500; color: var(--ink-3); margin-left: 1px; }
.tg-sec { padding: 16px 22px 16px; border-radius: 0; background: #fff; border: none; border-top: 1px solid var(--line-soft); box-shadow: none; }
.tg-sec-hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; }
.tg-sec-title { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 650; color: var(--ink); margin-bottom: 9px; }
.tg-sec-hd .tg-sec-title { margin-bottom: 0; }
.tg-sec-title::before { content: ''; width: 3px; height: 16px; border-radius: 2px; background: linear-gradient(var(--tg-accent), color-mix(in srgb, var(--tg-accent) 50%, #fff)); flex: none; }
.tg-count { font-size: 14px; color: var(--ink-3); }
.tg-kv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px 25px; }
.tg-kv-item { min-width: 0; }
.tg-kv-item .k { font-size: 14px; color: var(--ink-3); margin-bottom: 3px; }
.tg-kv-item .v { font-size: 16px; font-weight: 550; color: var(--ink); line-height: 1.55; word-break: break-word; }
.tg-kv-item.span2 { grid-column: 1 / -1; }
.tg-prog-row { display: flex; align-items: center; gap: 14px; }
.tg-prog { flex: 1; height: 9px; border-radius: 999px; background: #e9eff4; overflow: hidden; }
.tg-prog i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, color-mix(in srgb, var(--tg-accent) 55%, #fff), var(--tg-accent)); }
.tg-prog-row b { font-size: 17px; color: var(--ink); min-width: 52px; text-align: right; }
.tg-meta-line { margin-top: 11px; font-size: 15px; color: var(--ink-3); line-height: 1.6; }
.tg-row { display: flex; align-items: center; gap: 11px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 16px; }
.tg-row:last-child { border-bottom: none; }
.tg-row-main { flex: 1; min-width: 0; }
.tg-row-t { font-size: 16px; font-weight: 550; color: var(--ink); line-height: 1.5; word-break: break-word; }
.tg-row-s { font-size: 14px; color: var(--ink-3); margin-top: 2px; word-break: break-all; }
.tg-row-val { flex: none; font-size: 15px; font-weight: 600; color: var(--ink); }
.tg-row-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tg-accent); flex: none; }
.tg-file-ico { width: 36px; height: 36px; flex: none; border-radius: 10px; background: color-mix(in srgb, var(--tg-accent) 12%, #fff); color: var(--tg-accent); display: grid; place-items: center; font-size: 17px; }
.tg-tag { flex: none; height: 25px; padding: 0 9px; border-radius: 7px; display: inline-grid; place-items: center; font-size: 14px; font-weight: 600; }
.tg-tag.is-warn { background: var(--td-warning-color-light); color: var(--td-warning-color-active); }
.tg-tag.is-out { background: var(--td-brand-color-1); color: var(--td-brand-color-8); }
.tg-note { font-size: 16px; line-height: 1.8; color: var(--ink-2); white-space: pre-wrap; }
.tg-empty { padding: 11px 0 7px; font-size: 15px; color: var(--ink-3); }
.tg-tip { display: flex; align-items: flex-start; gap: 8px; padding: 11px 15px; border-radius: 14px; background: color-mix(in srgb, var(--tg-accent) 9%, #fff); color: color-mix(in srgb, var(--tg-accent) 82%, #0f1c26); font-size: 15px; line-height: 1.6; }
.tg-tip .el-icon { margin-top: 2px; flex: none; }
.tg-tl { display: flex; flex-direction: column; margin-top: 4px; }
.tg-tl-item { position: relative; display: flex; gap: 14px; padding: 9px 0 9px 2px; }
.tg-tl-item::before { content: ''; position: absolute; left: 6px; top: 25px; bottom: -9px; width: 1px; background: var(--line); }
.tg-tl-item:last-child::before { display: none; }
.tg-tl-dot { width: 14px; height: 14px; margin-top: 4px; flex: none; border-radius: 50%; background: #fff; border: 2.5px solid var(--td-brand-color-4); z-index: 1; }
.tg-tl-item.is-ok .tg-tl-dot { border-color: var(--td-success-color-5); background: var(--td-success-color-5); }
.tg-tl-item.is-er .tg-tl-dot { border-color: var(--td-error-color-5); background: var(--td-error-color-5); }
.tg-tl-main { min-width: 0; }
.tg-tl-t { font-size: 15px; font-weight: 600; color: var(--ink-2); }
.tg-tl-d { font-size: 15px; color: var(--ink-2); line-height: 1.6; margin-top: 2px; }

@media (max-width: 768px) {
  .graph-canvas { height: 593px; }
  .graph-hint { display: none; }
  .graph-minimap { height: 119px; }
  .minimap-card { width: 190px; }
  .graph-topbar { left: 12px; right: 12px; flex-wrap: wrap; }
  .gt-search { flex: 1 1 100%; }
  .gt-search .el-input { width: 100% !important; }
  .graph-tools.with-legend { left: 16px; }
  .tg-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tg-head { padding: 16px 16px 18px 14px; gap: 9px; }
  .tg-head-ico { width: 68px; height: 68px; margin-top: 0; }
  .tg-head-ico :deep(img) { width: 64px; height: 64px; }
  .tg-content { padding: 16px 18px 23px; }
}
</style>
