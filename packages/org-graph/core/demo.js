/**
 * 演示数据：甘肃省 20 所双高院校 · 建设任务台账（与管理端 /admin/graph 接口返回结构一致）
 *
 * 单校：{ school, tasks, outcomes, indicators, files, funds, changes, stats }
 * 全省：{ province: true, school: 汇总信息, schools: [单校数据...] }
 *
 * 纯函数、无框架依赖（core 入口），playground 与本地演示直接使用。
 */

const SCHOOL_DEFS = [
  ['甘肃工业职业技术学院', '甘工职院', '国家级', '天水市', '赵明远'],
  ['兰州石化职业技术大学', '兰石化职技', '国家级', '兰州市', '李建国'],
  ['兰州资源环境职业技术大学', '兰资环职技', '国家级', '兰州市', '王海涛'],
  ['酒泉职业技术大学', '酒泉职技', '国家级', '酒泉市', '张振华'],
  ['甘肃交通职业技术学院', '甘交职院', '国家级', '兰州市', '刘志强'],
  ['甘肃林业职业技术学院', '甘林职院', '国家级', '天水市', '陈国平'],
  ['甘肃建筑职业技术学院', '甘建职院', '省级', '兰州市', '杨文博'],
  ['兰州职业技术学院', '兰职院', '省级', '兰州市', '周晓东'],
  ['甘肃畜牧工程职业技术学院', '甘牧职院', '省级', '武威市', '马红军'],
  ['甘肃农业职业技术学院', '甘农职院', '省级', '兰州市', '高志远'],
  ['甘肃机电职业技术学院', '甘机电职院', '省级', '天水市', '何建新'],
  ['甘肃能源化工职业学院', '甘能化职院', '省级', '白银市', '吴天明'],
  ['甘肃财贸职业学院', '甘财贸职院', '省级', '兰州市', '郑晓丽'],
  ['甘肃卫生职业学院', '甘卫职院', '省级', '兰州市', '孙丽华'],
  ['甘肃警察职业学院', '甘警职院', '省级', '兰州市', '李文斌'],
  ['甘肃钢铁职业技术学院', '甘钢职院', '省级', '嘉峪关市', '曹永刚'],
  ['武威职业学院', '武威职院', '省级', '武威市', '徐志斌'],
  ['张掖职业学院', '张掖职院', '省级', '张掖市', '田海峰'],
  ['平凉职业技术学院', '平凉职技', '省级', '平凉市', '罗建军'],
  ['庆阳职业技术学院', '庆阳职技', '省级', '庆阳市', '冯春生']
]

const L1_DEFS = [
  ['A01', '党建与思政引领工程', '院校负责人', 10],
  ['A02', '人才培养模式创新', '分管校领导', 12],
  ['A03', '高水平专业群建设', '专业带头人', 14],
  ['A04', '课程与教材建设', '教务处处长', 10],
  ['A05', '双师型师资队伍建设', '人事处处长', 10],
  ['A06', '产教融合实训基地建设', '二级学院院长', 12],
  ['A07', '技术技能创新服务平台', '科研处处长', 8],
  ['A08', '社会服务与国际交流', '分管校领导', 8],
  ['A09', '治理体系与质量保障', '院校负责人', 8],
  ['A10', '数字化校园与信息化', '信息中心主任', 8]
]

const L2_NAMES = [
  '制定年度实施方案与任务清单',
  '开展专题调研与需求论证',
  '建立过程管理与考核机制',
  '组织师资培训与能力提升',
  '建设校内实践教学条件',
  '推进校企协同育人项目',
  '形成阶段性成果与典型案例',
  '完善质量监测与反馈改进'
]

const OUTCOME_NAMES = [
  ['省级教学成果一等奖', '教学成果', '省级'],
  ['国家级职业教育教师教学创新团队', '平台基地', '国家级'],
  ['省级精品在线开放课程', '课程资源', '省级'],
  ['职业教育国家规划教材', '规划教材', '国家级'],
  ['省级产教融合实训基地', '实训基地', '省级'],
  ['全国职业院校技能大赛一等奖', '技能竞赛', '国家级'],
  ['省级技术技能创新服务平台', '科研平台', '省级'],
  ['省级职业教育标准制定', '标准制定', '省级'],
  ['省级课程思政示范课程', '课程资源', '省级'],
  ['校级特色专业群建设成果', '平台基地', '校级']
]

const INDICATOR_DEFS = [
  ['KPI-01', '双师型教师占比', '产出-质量', '%', 85, 0],
  ['KPI-02', '校企合作单位数量', '产出-数量', '家', 60, 0],
  ['KPI-03', '建成在线开放课程数', '产出-数量', '门', 24, 0],
  ['KPI-04', '毕业生就业率', '产出-质量', '%', 96, 0],
  ['KPI-05', '教师企业实践人均天数', '产出-时效', '天', 30, 0],
  ['KPI-06', '年度社会培训人次', '效益', '人次', 8000, 0],
  ['KPI-07', '教材编写出版数量', '产出-数量', '部', 12, 0],
  ['KPI-08', '实训基地设备总值', '产出-数量', '万元', 3000, 0],
  ['KPI-09', '企业满意度', '满意度', '%', 95, 0],
  ['KPI-10', '科研与技术服务到款额', '效益', '万元', 600, 0]
]

const UNITS = ['份', 'MB']
const TASK_STATUS = ['未开始', '进行中', '已完成', '已延期']

/** 简单确定性伪随机（同参数每次生成同样的演示数据） */
const rngOf = (seed) => {
  let s = (seed * 2654435761) >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const pad2 = (n) => String(n).padStart(2, '0')
const statusOfProgress = (progress, r) => {
  if (progress >= 100) return '已完成'
  if (progress <= 0) return '未开始'
  if (r < 0.1) return '已延期'
  return '进行中'
}

/** 生成单所院校的图谱数据 */
export const makeSchoolGraph = (index = 0) => {
  const def = SCHOOL_DEFS[index % SCHOOL_DEFS.length]
  const id = index + 1
  const rng = rngOf(id * 97 + 13)
  const school = {
    id,
    name: def[0],
    shortName: def[1],
    type: def[2],
    code: `GS${pad2(id)}`,
    area: def[3],
    leader: def[4],
    period: '2025—2029',
    extractedAt: `2026-03-${pad2(6 + (id % 18))} 10:${pad2((id * 7) % 60)}:00`
  }

  const tasks = []
  const outcomes = []
  const indicators = []
  const files = []
  const changes = []
  let taskSeq = 0
  let fileSeq = 0
  const addFile = (bizType, bizId, name) => {
    fileSeq += 1
    const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
    files.push({
      id: id * 100000 + fileSeq,
      name,
      ext,
      bizType,
      bizId,
      sizeText: `${(0.4 + rng() * 8).toFixed(1)} ${UNITS[1]}`,
      uploadedAt: `2026-0${1 + (fileSeq % 9)}-${pad2(1 + (fileSeq % 27))} 09:30:00`
    })
  }
  const fileWord = ['pdf', 'docx', 'xlsx', 'pptx']

  L1_DEFS.forEach(([code, name, owner, weight], i) => {
    taskSeq += 1
    const l1Id = id * 1000 + taskSeq
    const progress = i === 0 ? 100 : Math.round((rng() * 92 + 4) / 5) * 5
    tasks.push({
      id: l1Id, code, name, parentId: null, level: 1, owner, weight,
      progress, status: statusOfProgress(progress, rng()),
      note: `${name}年度重点推进事项，已完成阶段性台账登记，正在按计划推进。`,
      sortNo: i + 1
    })
    if (i % 3 === 0) addFile('task', l1Id, `${name}实施方案.pdf`)

    const subCount = 2 + (i % 2)
    for (let j = 0; j < subCount; j++) {
      taskSeq += 1
      const l2Id = id * 1000 + taskSeq
      const subProgress = Math.max(0, Math.min(100, progress + Math.round((rng() - 0.4) * 30)))
      const subOwner = j === 0 ? owner : (j === 1 ? '课程负责人' : '专业带头人')
      tasks.push({
        id: l2Id, code: `${code}-${pad2(j + 1)}`, name: L2_NAMES[(i * 2 + j) % L2_NAMES.length],
        parentId: l1Id, level: 2, owner: subOwner, weight: Number((weight / subCount).toFixed(1)),
        progress: subProgress, status: statusOfProgress(subProgress, rng()),
        note: j === 0 ? '本期进展说明：按建设方案完成阶段目标，佐证材料已上传。' : '',
        sortNo: j + 1
      })
      if (j === 0 || rng() < 0.45) {
        const ext = fileWord[(i + j) % fileWord.length]
        addFile('task', l2Id, `${name}-${L2_NAMES[(i * 2 + j) % L2_NAMES.length]}.${ext}`)
      }
    }
  })

  const l1Tasks = tasks.filter((t) => t.level === 1)
  const l2Tasks = tasks.filter((t) => t.level === 2)

  // 标志性成果
  const outCount = 6 + (id % 4)
  for (let i = 0; i < outCount; i++) {
    const odef = OUTCOME_NAMES[(i + id) % OUTCOME_NAMES.length]
    const oid = id * 10000 + i + 1
    const task = rng() < 0.6 ? l2Tasks[(i * 3 + id) % l2Tasks.length] : l1Tasks[(i * 2) % l1Tasks.length]
    outcomes.push({
      id: oid, name: `${odef[0]}（${school.shortName}）`, taskId: task.id,
      type: odef[1], level: odef[2],
      finishDate: `2026-${pad2(1 + ((i + id) % 9))}-${pad2(10 + ((i * 5) % 18))}`,
      note: `${odef[0]}建设成果，已纳入学校标志性成果库。`,
      remark: ''
    })
    if (i % 3 !== 2) addFile('outcome', oid, `${odef[0]}佐证材料.pdf`)
  }

  // 绩效指标
  const indCount = 8 + (id % 3)
  for (let i = 0; i < indCount; i++) {
    const idef = INDICATOR_DEFS[i % INDICATOR_DEFS.length]
    const iid = id * 20000 + i + 1
    const task = i % 2 === 0 ? l1Tasks[(i * 2 + id) % l1Tasks.length] : l2Tasks[(i * 3 + id) % l2Tasks.length]
    const ratio = 0.55 + rng() * 0.5
    const target = idef[4]
    const current = Math.min(target * 1.02, Number((target * ratio).toFixed(target >= 100 ? 0 : 1)))
    const cur = Number(current)
    const status = cur <= 0 ? '待上传' : cur >= target ? '已完成' : cur >= target * 0.8 ? '审核中' : '未达成'
    indicators.push({
      id: iid, code: `${idef[0]}`, name: `${idef[1]}（${school.shortName}）`, taskId: task.id,
      type: idef[2], unit: idef[3], target, current: cur, status,
      source: '学校事业统计报表与年度质量报告'
    })
    if (i % 4 === 0) addFile('indicator', iid, `${idef[1]}统计表.xlsx`)
  }

  // 建设资金
  const basic = 1200 + (id % 5) * 150
  const funds = {
    sources: [
      { id: id * 300 + 1, name: '中央财政专项资金', amount: basic * 0.45 },
      { id: id * 300 + 2, name: '省级财政配套资金', amount: basic * 0.35 },
      { id: id * 300 + 3, name: '学校自筹经费', amount: basic * 0.2 }
    ],
    yearly: [2025, 2026, 2027].map((year, i) => {
      const budget = Math.round(basic / 3)
      const spent = Math.round(budget * (0.4 + rng() * 0.65))
      return { id: id * 400 + i + 1, year, budget, spent }
    }),
    details: Array.from({ length: 5 }, (_, i) => ({
      id: id * 500 + i + 1,
      item: ['实训设备采购', '课程资源建设', '师资培训', '校企合作项目', '信息化平台建设'][i],
      amount: Math.round(20 + rng() * 90),
      spendDate: `2026-${pad2(i * 2 + 1)}-${pad2(5 + i * 4)}`
    }))
  }
  funds.details.forEach((d, i) => {
    if (i % 2 === 0) addFile('fund', d.id, `${d.item}凭证.pdf`)
  })

  // 任务变更记录
  changes.push({
    id: id * 600 + 1, taskId: l1Tasks[1].id, type: '进度调整', status: '已通过',
    submittedAt: `2026-04-${pad2(8 + (id % 15))} 14:20:00`,
    beforeContent: '三级任务点进度 45%', afterContent: '三级任务点进度 60%，年度目标不变'
  })
  changes.push({
    id: id * 600 + 2, taskId: l1Tasks[4].id, type: '目标调整', status: id % 4 === 0 ? '已退回' : '审核中',
    submittedAt: `2026-05-${pad2(10 + (id % 12))} 10:05:00`,
    beforeContent: '双师型教师占比目标 80%', afterContent: '双师型教师占比目标 85%'
  })

  const avg = l1Tasks.length ? Math.round(l1Tasks.reduce((a, t) => a + Number(t.progress || 0), 0) / l1Tasks.length) : 0
  return { school, tasks, outcomes, indicators, files, funds, changes, stats: { topAvg: avg } }
}

const SCHOOLS = SCHOOL_DEFS.map((def, i) => {
  const g = makeSchoolGraph(i)
  return {
    id: g.school.id, name: g.school.name, shortName: g.school.shortName,
    type: g.school.type, code: g.school.code, area: g.school.area
  }
})

/** 院校下拉列表（与 adminApi.schools() 返回结构一致） */
export const getDemoSchools = () => SCHOOLS.map((s) => ({ ...s }))

/** 取得图谱数据：school = 'all' 返回全省图谱，数字 / 数字字符串返回单校图谱 */
export const getDemoGraph = (school = 'all') => {
  if (school === 'all' || school === null || school === undefined || school === '') {
    const schools = SCHOOL_DEFS.map((_, i) => makeSchoolGraph(i))
    return {
      province: true,
      school: {
        id: 0, name: '甘肃省教育厅', shortName: '全省', type: '', code: '',
        area: '甘肃省', leader: '省教育厅', period: '2025—2029', extractedAt: ''
      },
      schools
    }
  }
  const idx = Math.max(0, Number(school) - 1)
  return makeSchoolGraph(Number.isFinite(idx) ? idx : 0)
}

/** 默认异步加载器（模拟接口请求） */
export const createDemoLoader = (delay = 120) => ({
  schools: () => new Promise((resolve) => setTimeout(() => resolve(getDemoSchools()), delay)),
  graph: (school) => new Promise((resolve) => setTimeout(() => resolve(getDemoGraph(school)), delay))
})

/* ============================================================
 * 性能压测数据：生成约 n 个图谱节点（1 个一级任务 + 1 个二级任务点 → 树里约 4 个节点：
 * 任务 + 任务点 + 任务要点目标 + 佐证材料目标）。分帧生成，避免阻塞页面。
 * ============================================================ */
export async function makeStressGraph(n = 1000000, onProgress) {
  const target = Math.max(4, Math.floor(Number(n) || 0))
  // 每 1 个单元在树中产生 6 个节点：一级任务 + 二级任务点 + 任务要点 + 佐证材料(要点) + 建设资金 + 佐证材料(资金)
  const units = Math.max(1, Math.ceil((target - 1) / 6))
  const OWNERS = ['院校负责人', '分管校领导', '教务处处长', '人事处处长', '科研处处长', '信息中心主任']
  const STATUS = ['未开始', '进行中', '已完成', '已延期']
  const tasks = []
  let id = 1000
  const CHUNK = 5000
  const yieldTick = () => new Promise((r) => setTimeout(r, 0))
  for (let i = 0; i < units; i++) {
    const owner = OWNERS[i % OWNERS.length]
    const progress = (i % 5) * 20
    const l1Id = ++id
    tasks.push({
      id: l1Id, code: 'L' + (i + 1), name: '一级任务 ' + (i + 1), parentId: null, level: 1,
      owner, weight: 10, progress, status: STATUS[i % STATUS.length], note: '', sortNo: i + 1
    })
    const l2Id = ++id
    tasks.push({
      id: l2Id, code: 'L' + (i + 1) + '-01', name: '二级任务点 ' + (i + 1), parentId: l1Id, level: 2,
      owner, weight: 5, progress, status: STATUS[i % STATUS.length], note: '', sortNo: 1
    })
    if (i % CHUNK === CHUNK - 1) {
      if (onProgress) onProgress(i / units)
      await yieldTick()
    }
  }
  if (onProgress) onProgress(1)
  return {
    school: {
      id: 0, name: '性能压测院校', shortName: '性能压测', type: '国家级', code: 'STRESS',
      area: '压测', leader: '性能测试', period: '2025—2029', extractedAt: ''
    },
    tasks,
    outcomes: [],
    indicators: [],
    files: [],
    funds: { sources: [], yearly: [], details: [] },
    changes: [],
    stats: { topAvg: 50 }
  }
}
