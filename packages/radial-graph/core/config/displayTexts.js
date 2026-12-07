/**
 * 大屏固定展示文案配置（列头名称在 relationColumns.js）。
 *
 * 抽屉字段名、搜索字段名、卡片角标、编辑弹窗按钮、KPI 标签、空态/兜底文案等
 * 集中在这里维护；改文案只改本文件。业务数据本身（名称/简介等）仍来自接口。
 */
export const DISPLAY_TEXTS = {
  /* 圆心 / 页头默认标题（宿主可覆盖） */
  schoolName: '关系图谱',

  /* 类型名（详情页节点类型、兜底标题等） */
  typeLabels: {
    academy: '分组',
    group: '主题',
    major: '事项',
    company: '资源',
    industry: '结果'
  },

  /* 未命名兜底 */
  unnamed: {
    academy: '未命名分组',
    industry: '未命名结果',
    company: '未命名资源',
    group: '未命名主题',
    any: '未命名',
    node: '节点'
  },

  /* 数量单位 */
  units: {
    industryDirection: ' 个关联',
    company: ' 个资源',
    academy: ' 个分组'
  },

  /* 通用兜底文本 */
  fallbacks: {
    dash: '—',
    /** 字段 / 实体特有的兜底：缺失时给业务含义明确的文案，而不是统一「—」 */
    campus: '未标注',
    companySub: '资源',
    academy: '未标注',
    group: '未归属',
    major: '未标注',
    company: '未标注',
    industry: '未标注',
    status: '未标注状态',
    companyType: '未标注类型',
    companyScale: '未标注规模',
    companyAddress: '未标注位置',
    updateTime: '未标注时间',
    coreIndustry: '未标注方向',
    desc: {
      academy: '暂无说明',
      group: '暂无说明',
      major: '暂无说明',
      company: '暂无说明',
      industry: '暂无说明'
    },
    /** 列名缺失时的兜底（如「第 2 列」） */
    column: (ci) => '第' + (ci + 1) + '列'
  },

  /* 关系板信息抽屉 */
  drawer: {
    coreName: '关系图谱 · 总览',
    coreType: '核心',
    coreDesc: '关系总览',
    dataDimension: '类型',
    academyIndustries: '关联分组',
    industryAcademies: '关联分组',
    industryCompanies: '关联资源',
    companyIndustries: '关联结果',
    companyType: '类型',
    companyScale: '规模',
    companyAddress: '位置',
    coreDescLabel: '说明',
    academyDescLabel: '说明',
    industryDescLabel: '说明',
    companyDescLabel: '说明',
    academyDescFallback: '暂无说明',
    industryDescFallback: '暂无说明',
    companyDescFallback: '暂无说明',
    academyAction: '查看总览',
    industryAction: '查看详情'
  },

  /* 列头文案：数量 + 列名，如「56个分组」 */
  columnHead: {
    countSuffix: '个'
  },

  /* 列头右侧操作按钮 */
  columnActions: {
    add: '新增',
    import: '导入',
    export: '导出',
    toastSuffix: '',
  },

  /* 空列占位（列里没有节点时）：虚线框文案 + 框内「新增」按钮 */
  columnEmpty: {
    none: (name) => '暂无' + (name || ''),
    add: (name) => '新增' + (name || '')
  },

  /* 列头「筛选」下拉（数量胶囊右侧的漏斗）：按节点名称多选，只显示所选节点 */
  columnFilter: {
    titleSuffix: ' · 筛选',
    searchPlaceholder: '搜索节点',
    all: '全部',
    empty: '无可选节点'
  },

  /* 节点卡片固定文案 */
  card: {
    academyBadge: '分组',
    corePrefix: '核心：',
    chainPrefix: '对接：'
  },

  /* 节点 hover 快捷操作栏（分段按钮）的段名 */
  nodeActions: {
    add: '新增',
    info: '详情',
    edit: '编辑',
    delete: '删除',
    jump: '查看总览'
  },

  /* 节点「新增」弹窗：同级（上/下）或下一级（右） */
  nodeAdd: {
    title: '新增节点',
    forNodePrefix: '在节点「',
    forNodeSuffix: '」旁新增，请选择新增位置：',
    below: '向下新增同级',
    above: '向上新增同级',
    child: '向右新增下级',
    belowTip: '在当前节点所在列的下方新增一个同级节点（默认）',
    aboveTip: '在当前节点所在列的上方新增一个同级节点',
    childTip: '在右侧下一级列中新增该节点的下级节点',
    childDisabledTip: '当前已是末级节点，不能新增下级',
    cancel: '取消',
    confirm: '去新增',
  },

  /* 字段名（搜索命中片段 / 抽屉 / 详情通用） */
  fields: {
    academyName: '名称',
    academyDesc: '说明',
    industryName: '名称',
    industryDesc: '说明',
    companyName: '名称',
    companyType: '类型',
    companyScale: '规模',
    companyAddress: '位置',
    companyDesc: '说明',
    majorName: '名称',
    groupName: '名称',
    groupDesc: '说明',
    groupStatus: '状态',
    groupUpdatedAt: '更新时间',
    campus: '位置',
    schoolName: '标题',
    title: '标题',
    name: '名称',
    fullName: '名称',
    src: '来源',
    channel: '来源',
    org: '所属分组',
    desc: '说明',
    chain: '关联结果',
    badge: '标签',
    sub: '简介',
    meta: '描述'
  },

  /* 删除确认正文（关系板页面复用数量口径） */
  nodeModal: {
    /** 删除弹窗正文：按实体类型带关联数量 */
    deleteAcademyBody: '同时解除 {n} 条关联关系；相关对象若无其他关联，将标记为「未对接」。',
    deleteIndustryBody: '同时解除 {academy} 条分组关联、{company} 条资源关联。',
    deleteCompanyBody: '同时解除 {n} 条关联关系。',
    deleteWarning: '删除后不可恢复',
    currentNodeFallback: '当前节点'
  },

  /* 工具栏 / 播放 / 速度等控件文案 */
  controls: {
    pause: '暂停',
    resume: '继续',
    allPaused: '已全部暂停',
    allResumed: '已全部继续',
    stopped: '停',
    speedSuffix: 'x',
    auto: '自动'
  },

  /* 图谱加载进度条（数据阶段 + 渲染阶段；设置面板可覆盖，空 = 用这里） */
  loading: {
    title: '正在加载图谱',
    data: '正在获取图谱数据…',
    prepare: '正在准备渲染…',
    relations: '正在构建关联…',
    layout: '正在排布节点…',
    render: '正在渲染图谱…',
    nodes: '正在渲染节点（{done}/{total}）…',
    textures: '正在准备首屏…',
    done: '加载完成'
  },

  /* 设置：节点宽度（每列独立一行，列数随数据动态变化） */
  nodeWidth: {
    caption: '节点宽度',
    captionEn: 'NODE WIDTH',
    head: '列头同宽',
    headTitle: '卡片宽度跟随该列列头胶囊的实际宽度',
    custom: '自定义',
    customTitle: '手动输入卡片宽度',
    inputTitle: '卡片宽度（逻辑 px，按 1400 宽设计稿）',
    nowTitle: '当前实际宽度（逻辑 px）',
    empty: '暂无列'
  },

  /* 设置：节点高度（每列独立一行，列数随数据动态变化） */
  nodeHeight: {
    caption: '节点高度',
    captionEn: 'NODE HEIGHT',
    fixed: '固定',
    fixedTitle: '卡片使用下面输入的固定高度',
    auto: '自适应',
    autoTitle: '卡片高度随内容撑开，但不会低于下面输入的最小高度',
    inputFixedTitle: '卡片高度（逻辑 px）',
    inputAutoTitle: '最小高度（逻辑 px）',
    nowTitle: '当前实际高度（逻辑 px；同列卡片高度不同时显示范围）',
    empty: '暂无列'
  },

  /* 图例 */
  legend: {
    showTitle: '点击显示该列',
    hideTitle: '点击隐藏该列'
  },

  /* 连线「取消关联」二次确认 */
  wireDelete: {
    title: '取消关联',
    confirmPrefix: '确认取消「',
    confirmMiddle: '」与「',
    confirmSuffix: '」之间的关联关系？',
    note: '确认后将解除这两个节点之间的关联关系。',
    highlightAsk: '当前有高亮节点：取消后是否同时取消相关节点的高亮？',
    hlOff: '取消高亮（不再关联的节点随之隐藏）',
    hlKeep: '保留高亮（仅断开关系）',
    cancel: '取消',
    confirm: '确认取消关联',
    done: '已取消关联'
  },

  /* 拖拽端口新建关联 */
  wireCreate: {
    added: '已添加关联',
    exists: '该关联已存在',
    crossLevel: '只能连接到相邻列节点',
    self: '不能连接到自身',
    noNext: '当前列没有可连接的下一级',
    noPrev: '当前列没有可连接的上一级'
  },

  /* 搜索面板 */
  search: {
    placeholderPrefix: '搜索',
    loading: '搜索中…',
    empty: '没有匹配结果',
    typeFallback: '节点',
    /** 全字段模式下「某个字段命中」的展示格式 */
    fieldHit: (label, snippet) => label + '：' + snippet
  },

  /* 详情页 KPI / 小节标签 */
  detail: {
    kpi: {
      groupCount: '主题数量',
      majorCount: '事项数量',
      industryCount: '关联结果数量',
      /* 分组详情页专用口径 */
      coveredMajorCount: '覆盖事项数量',
      industryDirectionCount: '关联方向数量',
      company: '资源数量',
      companyCount: '资源数量',
      relations: '关系总数',
      /* 兼容旧字段名（口径同新名） */
      coveredMajors: '事项数量',
      industryDirections: '关联结果数量',
      benchmarkIndustries: '关联结果数量',
      benchmarkMajors: '事项数量',
      benchmarkGroups: '主题数量'
    },
    status: '建设状态',
    campus: '所在位置',
    academyCount: '覆盖分组',
    intro: '简介',
    academyOverview: '分组',
    fallbackBadge: '详情'
  },

  /* 写操作（新增 / 编辑 / 删除 / 解绑 / 导入导出） */
  write: {
    loginRequired: '登录后可用',
    saveSuccess: '保存成功',
    deleteSuccess: '删除成功',
    removeSuccess: '已移除',
    unlinkSuccess: '已解除关联',
    restoreSuccess: '已恢复',
    importSuccess: '导入完成',
    exportEmpty: '导出文件为空',
    emptyOptions: '暂无可选项',
    noCompanyIndustries: '该资源没有关联结果，无法保存',
    noCandidates: '当前画布没有可选的关联项',
    /** 编辑弹窗标题下注释：按节点类型生成（资源是链路说法） */
    editSub: (typeLabel) => typeLabel === '资源'
      ? '修改资源信息与关联结果、关联事项会同步更新关系链路。'
      : '修改' + typeLabel + '信息与关联关系会同步更新画布与节点详情。',
    /** 新增弹窗标题下注释：按节点类型生成 */
    addSub: (typeLabel) => typeLabel === '资源'
      ? '填写资源信息并选择关联结果、关联事项，保存后自动接入关系链路。'
      : '填写' + typeLabel + '信息并设置关联关系，保存后同步更新画布与节点详情。',
    /** 弹窗「节点类型」只读值：按表单 mode 映射 */
    editNodeTypes: {
      academyProfile: '分组',
      academyEdit: '分组',
      academyCreate: '分组',
      groupEdit: '主题',
      groupCreate: '主题',
      majorEdit: '事项',
      majorCreate: '事项',
      companyEdit: '资源',
      companyCreate: '资源',
      industryEdit: '结果',
      industryCreate: '结果',
      profileEdit: '结果'
    },
    titles: {
      addAcademy: '新增分组',
      addIndustry: '新增关联结果',
      addCompany: '新增资源',
      editAcademy: '编辑分组资料',
      editIndustry: '编辑结果资料',
      addGroup: '新增主题',
      editGroup: '编辑主题',
      addMajor: '新增事项',
      editMajor: '编辑事项',
      editCompany: '编辑资源',
      addGroupIndustry: '新增结果',
      editGroupIndustry: '编辑结果'
    },
    fields: {
      industryIds: '对接结果',
      academyIds: '对接分组',
      companyIds: '关联资源',
      majorIds: '关联事项',
      groupIds: '覆盖主题',
      majorGroupId: '所属主题',
      campus: '所在位置',
      groupStatus: '建设状态',
      academyBelong: '所属分组',
      updateTime: '更新时间',
      academyName: '分组名称',
      academyDesc: '分组简介',
      industryName: '结果名称',
      industryDesc: '结果简介',
      companyName: '资源名称',
      companyType: '资源类型',
      companyScale: '资源规模',
      companyAddress: '资源地址',
      companyDesc: '资源简介',
      groupName: '主题名称',
      groupDesc: '主题简介',
      majorName: '事项名称',
      majorDesc: '事项简介'
    },
    placeholders: {
      name: '请输入名称（2–60 字）',
      desc: '请输入简介（选填）',
      select: '请选择',
      multi: '可多选'
    },
    buttons: {
      save: '保存',
      close: '关闭',
      confirm: '确认',
      cancel: '取消',
      remove: '移除',
      unlink: '解除关联',
      delete: '删除',
      edit: '编辑',
      restore: '恢复',
      addRelation: '新增关联',
      removed: '已移除',
      downloadTemplate: '下载模板',
      preview: '预览',
      commit: '确认导入',
      errorReport: '下载错误报告',
      export: '导出'
    },
    actions: {
      edit: '编辑',
      delete: '删除',
      unlink: '解除关联',
      remove: '移除'
    },
    confirms: {
      deleteAcademy: '删除分组会同时删除该分组下的主题、事项及分组-结果关系，确认删除？',
      deleteIndustry: '删除结果会同时删除分组-结果、结果-资源关系，确认删除？',
      deleteCompany: '删除资源会同时删除结果-资源关系，确认删除？',
      deleteGroup: '删除主题会同时删除群下事项，确认删除？',
      deleteCanvasGroup: '删除该主题后，群下事项会转为未归属，确认删除？',
      unlinkCompany: '解除后，本分组范围内该资源的事项-资源、结果-资源关系会被删除，资源档案保留。确认解除？',
      unlinkIndustry: '确认取消该结果与本分组的对接？',
      removeGroupIndustry: '移除后该结果从当前主题可见列表消失，可在「已移除」中恢复。确认移除？',
      removeGroupCompany: '移除后该资源从当前主题可见列表消失，可在「已移除」中恢复。确认移除？',
      unlinkIndustryCompany: '确认取消该资源与本结果的合作关系？',
      unlinkIndustryMajor: '确认取消该事项与本结果的对接？',
      unlinkIndustryGroup: '确认取消该主题与本结果的对接？',
      unlinkIndustryAcademy: '确认取消该分组对本结果的覆盖？'
    },
    import: {
      title: '导入关系对接数据',
      batchTitlePrefix: '批量导入',
      datasetTitle: '导入平台数据（Excel）',
      /** dataset（全量 Excel）专用说明：单表、覆盖式、错误行默认跳过 */
      datasetIntro: '支持「导出数据」生成的 .xlsx，也可先下载空白模板再填写；单表结构，表头为：序号 / 分组 / 主题 / 事项 / 资源 / 结果。每行一条链路，空列表示该层无数据（例如只填分组 + 结果，即建立两者的对接关系）。',
      datasetRules: [
        '分组必填（仅登记未关联资源时可只填资源）；填写事项时必须同时填写所属主题',
        '同一主题只能属于一个分组，同一事项只能属于一个主题',
        '名称长度：分组 / 主题 / 事项 / 结果 2–40 字，资源 2–60 字；完全重复的行会被标记为错误',
        '错误行默认跳过，可下载错误报告按序号修改后重新导入'
      ],
      datasetWarn: '导入以本表为准，将覆盖现有分组 / 主题 / 事项 / 资源 / 结果及其对接关系，建议先「导出数据」备份。',
      level: '导入层级',
      levels: {
        academy: '分组',
        industry: '关联结果',
        company: '资源',
        dataset: '全量数据'
      },
      intro: '请先下载模板，从第 2 行开始填写。关联字段支持多个值（用顿号、逗号或分号分隔）；系统按名称匹配已有数据，缺失的关联对象会自动新建。',
      ruleFile: '仅支持 .xlsx 文件，大小不超过 10MB，单次最多 500 行',
      ruleHeader: '第 1 行必须为模板表头，缺列（如「分组名称」、「对接结果」）将被拒绝导入',
      ruleCheck: '文件名后缀与文件内容都会校验，改扩展名的其他文件无法导入',
      stepTemplate: '下载模板',
      stepFile: '选择文件',
      downloadTemplate: '下载导入模板',
      templateNotDownloaded: '尚未下载模板',
      noFile: '未选择文件',
      dropHint: '拖拽 .xlsx 文件到这里，或',
      chooseFileAction: '选择 Excel 文件',
      fileRule: '.xlsx文件须含模板表头；同名数据将跳过',
      removeFile: '移除',
      fileType: '只支持 .xlsx 文件',
      fileTooLarge: '文件大小不能超过 10MB',
      fileEmpty: '文件为空或没有数据行',
      fileTooMany: '单次最多导入 500 行（当前 {n} 行）',
      headerMissing: '缺少表头：{list}；请使用下载的模板',
      sheetMissing: '未找到「关系对接数据」Sheet',
      readFailed: '文件解析失败，请确认是有效的 .xlsx 文件',
      validating: '文件校验中...',
      previewing: '正在生成预览…',
      noImportable: '没有可导入的数据（例如全部为同名跳过）',
      chooseFile: '选择 Excel 文件',
      fileTip: '仅支持一个文件，字段名见下载的模板',
      previewTitle: '预览结果',
      datasetSheet: '关系对接数据',
      importableRows: '可导入行',
      readRows: '读取总行数',
      importableSummary: '{n}/{total} 行可导入',
      rowImportable: '可导入',
      rowNotImportable: '不可导入',
      datasetColumns: {
        no: '序号',
        academy: '分组',
        group: '主题',
        major: '事项',
        company: '资源',
        industry: '结果'
      },
      totalRows: '总行数',
      addCount: '新增',
      skipCount: '跳过',
      autoCreateCount: '自动创建',
      errorCount: '错误行',
      ignoreErrors: '忽略错误行继续导入',
      ignoreErrorsTip: '不勾选时，存在错误行会整批拒绝',
      rows: '逐行结果',
      rowNo: '行号',
      rowName: '名称',
      rowRelations: '关联',
      rowStatus: '状态',
      datasetHint: '全量模板 Sheet：关系对接数据；列为 序号/分组/主题/事项/资源/结果',
      noPreview: '请先选择文件并预览',
      needFile: '请先选择文件',
      done: '导入完成',
      added: '新增',
      skipped: '跳过',
      autoCreated: '自动创建',
      commitRejected: '存在错误行，请下载错误报告或勾选「忽略错误行」后重试'
    },
    removed: {
      title: '已移除项',
      empty: '暂无已移除的结果或资源',
      industry: '结果',
      company: '资源'
    }
  }
};
