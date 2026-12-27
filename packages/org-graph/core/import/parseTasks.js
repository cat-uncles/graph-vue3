/**
 * 导入 Excel 行 → 任务图谱数据（结构同 /admin/graph 单校返回）。
 *
 * 模板列：
 *   一级任务编码 / 一级任务名称 / 一级任务负责人 / 一级任务权重 / 一级任务进度 / 一级任务状态 / 一级任务说明
 *   二级任务点编码 / 二级任务点名称 / 二级任务点负责人 / 二级任务点权重 / 二级任务点进度 / 二级任务点状态 / 二级任务点说明
 * 同行填写一级列可定义一级任务（多行相同一级编码会合并）；填写二级列则生成该一级任务下的二级任务点。
 */
import { TASK_STATUS } from '../maps.js'

export const IMPORT_L1_HEADERS = ['一级任务编码', '一级任务名称', '一级任务负责人', '一级任务权重', '一级任务进度', '一级任务状态', '一级任务说明']
export const IMPORT_L2_HEADERS = ['二级任务点编码', '二级任务点名称', '二级任务点负责人', '二级任务点权重', '二级任务点进度', '二级任务点状态', '二级任务点说明']
export const IMPORT_HEADERS = IMPORT_L1_HEADERS.concat(IMPORT_L2_HEADERS)

const str = (v) => String(v === null || v === undefined ? '' : v).trim()
const num = (v, fallback = 0) => {
  if (v === null || v === undefined || v === '') return fallback
  const n = Number(String(v).replace(/[%\s]/g, ''))
  return Number.isFinite(n) ? n : fallback
}
const clampPct = (v) => Math.max(0, Math.min(100, Math.round(num(v, 0))))
const statusOf = (raw, progress) => {
  const s = str(raw)
  if (TASK_STATUS.indexOf(s) >= 0) return s
  if (progress >= 100) return '已完成'
  if (progress <= 0) return '未开始'
  return '进行中'
}

export function parseTaskRows(rows, baseGraph) {
  const errors = []
  if (!Array.isArray(rows) || !rows.length) {
    return { ok: false, errors: ['文件内容为空'], graph: null, counts: { l1: 0, l2: 0 } }
  }
  const headerRow = (rows[0] || []).map(str)
  const colOf = (name) => headerRow.indexOf(name)
  const idx = {}
  IMPORT_HEADERS.forEach((name) => { idx[name] = colOf(name) })
  const missing = ['一级任务编码', '一级任务名称'].filter((name) => idx[name] < 0)
  if (missing.length) {
    return {
      ok: false,
      errors: ['表头不匹配，缺少列：' + missing.join('、') + '。请使用「下载导入模板」生成的模板填写'],
      graph: null,
      counts: { l1: 0, l2: 0 }
    }
  }
  const cell = (row, name) => {
    const i = idx[name]
    return i >= 0 ? str(row && row[i]) : ''
  }

  const baseSchool = (baseGraph && baseGraph.school) || {}
  const school = Object.assign({
    id: 0,
    name: '导入图谱',
    shortName: '导入图谱',
    type: '',
    code: '',
    area: '',
    leader: '',
    period: '2025—2029',
    extractedAt: new Date().toISOString().slice(0, 19).replace('T', ' ')
  }, baseGraph && baseGraph.province ? { id: 0, name: '导入图谱', shortName: '导入图谱', type: '', code: '', area: '', leader: '', period: '2025—2029' } : baseSchool)

  const tasks = []
  const l1ByKey = new Map()
  const l2Seen = new Set()
  let seq = 0
  let l1No = 0
  let l2Count = 0

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || []
    const allEmpty = row.every((v) => str(v) === '')
    if (allEmpty) continue
    const rowNo = r + 1

    const l1Code = cell(row, '一级任务编码')
    const l1Name = cell(row, '一级任务名称')
    const hasL1 = l1Code !== '' || l1Name !== ''
    if (!hasL1) {
      errors.push(`第 ${rowNo} 行：缺少一级任务编码 / 名称`)
      continue
    }
    const l1Key = l1Code || l1Name
    let parent = l1ByKey.get(l1Key)
    if (!parent) {
      l1No += 1
      seq += 1
      const progress = clampPct(cell(row, '一级任务进度'))
      parent = {
        id: 1000 + seq,
        code: l1Code || `L1-${String(l1No).padStart(2, '0')}`,
        name: l1Name || l1Code,
        parentId: null,
        level: 1,
        owner: cell(row, '一级任务负责人'),
        weight: num(cell(row, '一级任务权重'), 10),
        progress,
        status: statusOf(cell(row, '一级任务状态'), progress),
        note: cell(row, '一级任务说明'),
        sortNo: l1No
      }
      tasks.push(parent)
      l1ByKey.set(l1Key, parent)
    }

    const l2Code = cell(row, '二级任务点编码')
    const l2Name = cell(row, '二级任务点名称')
    if (l2Code !== '' || l2Name !== '') {
      const l2Key = parent.id + '|' + (l2Code || l2Name)
      if (l2Seen.has(l2Key)) {
        errors.push(`第 ${rowNo} 行：二级任务点「${l2Code || l2Name}」重复`)
        continue
      }
      l2Seen.add(l2Key)
      seq += 1
      l2Count += 1
      const progress = clampPct(cell(row, '二级任务点进度'))
      tasks.push({
        id: 1000 + seq,
        code: l2Code || `${parent.code}-${String(l2Count).padStart(2, '0')}`,
        name: l2Name || l2Code,
        parentId: parent.id,
        level: 2,
        owner: cell(row, '二级任务点负责人') || parent.owner,
        weight: num(cell(row, '二级任务点权重'), 5),
        progress,
        status: statusOf(cell(row, '二级任务点状态'), progress),
        note: cell(row, '二级任务点说明'),
        sortNo: l2Count
      })
    }
  }

  const l1Tasks = tasks.filter((t) => t.level === 1)
  if (!l1Tasks.length && !errors.length) errors.push('没有可导入的任务数据')
  if (errors.length) {
    return { ok: false, errors, graph: null, counts: { l1: l1Tasks.length, l2: l2Count } }
  }
  const avg = Math.round(l1Tasks.reduce((a, t) => a + Number(t.progress || 0), 0) / l1Tasks.length)
  const graph = {
    school,
    tasks,
    outcomes: [],
    indicators: [],
    files: [],
    funds: { sources: [], yearly: [], details: [] },
    changes: [],
    stats: { topAvg: avg }
  }
  return { ok: true, errors: [], graph, counts: { l1: l1Tasks.length, l2: l2Count } }
}
