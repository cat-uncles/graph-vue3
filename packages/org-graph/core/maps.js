// 状态 → 视觉语义（颜色 + 形状 + 文字三重表达中的颜色/标签映射）
const TONES = {
  success: ['已通过', '已上报', '已完成', '达标', '通过', '启用', '已提交', '已入库', '校验通过', '已提炼', '已归档'],
  purple: ['审核中'],
  info: ['进行中', '开放中'],
  warning: ['待审核', '预警', '整改', '待省厅复核'],
  danger: ['已退回', '已延期', '偏离', '不通过', '未上报', '超限'],
  neutral: ['待上传', '未开始', '未开放', '未评', '未填', '已结束', '停用', '未提交', '待提交']
}
const TONE_MAP = {}
for (const [tone, list] of Object.entries(TONES)) list.forEach((s) => { TONE_MAP[s] = tone })

export const toneOf = (status) => TONE_MAP[status] || 'neutral'
export const TASK_STATUS = ['未开始', '进行中', '已完成', '已延期']
export const OUTCOME_TYPES = ['课程资源', '实训基地', '教学成果', '规划教材', '技能竞赛', '标准制定', '平台基地', '科研平台']
export const OUTCOME_LEVELS = ['国家级', '省级', '校级']
export const INDICATOR_TYPES = ['产出-数量', '产出-质量', '产出-时效', '产出-成本', '效益', '满意度']
export const CHANGE_TYPES = ['目标调整', '进度调整', '权重调整', '新增任务', '取消任务']
export const FILE_TYPES = ['申报书', '建设方案', '可行性研究报告', '佐证材料', '凭证', '压缩包']

export const DOC_META = {
  book: { label: '申报书', no: '01', desc: '学校基本情况、建设基础、建设目标与举措' },
  plan: { label: '建设方案', no: '02', desc: '建设方案全文（PDF / Word），可补充方案说明' },
  bookTask: { label: '可行性研究报告', no: '03', desc: '任务分解、绩效目标与资金预算表' }
}

export const AREAS = ['兰州市', '嘉峪关市', '金昌市', '白银市', '天水市', '武威市', '张掖市', '平凉市', '酒泉市', '庆阳市', '定西市', '陇南市', '临夏州', '甘南州']

export const fmtDateTime = (v) => (v ? String(v).slice(0, 16) : '—')
export const fmtDate = (v) => (v ? String(v).slice(0, 10) : '—')
export const fmtNum = (v, digits = 1) => {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  if (Number.isNaN(n)) return String(v)
  // 小数字快路径：避免百万节点构图时反复调用 toLocaleString
  if (Math.abs(n) < 1000) {
    if (!digits) return String(Math.round(n))
    const p = Math.pow(10, digits)
    return String(Math.round(n * p) / p)
  }
  return n.toLocaleString('zh-CN', { maximumFractionDigits: digits })
}
export const shortSize = (v) => { const n = Number(v) || 0; return n >= 1 ? n.toFixed(1) : String(n) }

/** 依据文件数/业务对象拼装 佐证 列表 */
export const filesOf = (files, bizType, bizId) => (files || []).filter((f) => f.bizType === bizType && f.bizId === bizId)

/** 经营指标 / 进度色调 */
export const rateTone = (v, good = 80, mid = 60) => (v >= good ? 'is-ok' : v >= mid ? '' : 'is-warn')

/** 任务负责人 → 部门（图谱部门视图） */
export const ownerDept = (owner) => {
  if (!owner) return '其他部门'
  if (owner.includes('院校负责人') || owner.includes('分管校领导')) return '校领导班子'
  if (owner.includes('二级学院')) return '二级学院'
  if (owner.includes('教务')) return '教务处'
  if (owner.includes('专业带头人')) return '专业群建设办公室'
  if (owner.includes('人事')) return '人事处'
  if (owner.includes('宣传')) return '宣传部'
  if (owner.includes('信息中心')) return '信息中心'
  if (owner.includes('科研')) return '科研处'
  if (owner.includes('课程')) return '教务处'
  return '其他部门'
}
