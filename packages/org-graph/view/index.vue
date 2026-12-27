<script>
import { createDemoLoader } from '../core/demo.js'
import TaskGraph from './TaskGraph.vue'

let sharedDemoLoader = null

/**
 * 组织架构图谱（任务图谱）页面组件 —— 照搬自双高平台管理端 `/#/admin/graph`。
 *
 * 用法（Vue 3）：
 *   <org-graph :loader="loader" :schools="schools" default-school="all" />
 * 数据接口与原平台 adminApi 保持一致：
 *   loader.schools() => Promise<[{ id, name, shortName, type, code }]>
 *   loader.graph(schoolId) => Promise<graph>（schoolId = 'all' 返回全省图谱，数字返回单校图谱）
 * 不传 loader 时使用包内演示数据（甘肃省 20 所双高院校）。
 */
export default {
  name: 'OrgGraph',
  components: { TaskGraph },
  props: {
    /** 数据加载器：{ schools(), graph(schoolId) }；也可直接传函数 (schoolId) => Promise<graph> */
    loader: { type: [Object, Function], default: null },
    /** 院校列表（可选，不传则从 loader.schools() 获取） */
    schools: { type: Array, default: null },
    /** 初始选中的院校：'all' 表示全省，数字 / 数字字符串表示单校 id */
    defaultSchool: { type: [String, Number], default: 'all' },
    /** 可选：文件在线预览解析器 (file) => Promise<{ mode, url, rawUrl, native }> */
    fileResolver: { type: Function, default: null },
    /** 功能开关配置（见 core/config/features.js，未传字段取默认值） */
    features: { type: Object, default: null }
  },
  data() {
    return {
      innerSchools: [],
      schoolId: null,
      loading: true,
      graphLoading: false,
      graph: null
    }
  },
  computed: {
    api() {
      if (!this.loader) {
        if (!sharedDemoLoader) sharedDemoLoader = createDemoLoader()
        return sharedDemoLoader
      }
      if (typeof this.loader === 'function') {
        return { schools: null, graph: this.loader }
      }
      return this.loader
    }
  },
  mounted() {
    this.init()
  },
  methods: {
    async init() {
      this.loading = true
      try {
        if (this.schools) this.innerSchools = this.schools
        else if (this.api.schools) this.innerSchools = await this.api.schools()
        else this.innerSchools = []
        const q = this.defaultSchool
        if (q === 'all' || q === null || q === undefined || q === '') {
          this.schoolId = 'all'
        } else {
          const qn = Number(q)
          const hit = this.innerSchools.find((s) => s.id === qn)
          const def = hit || this.innerSchools[0]
          this.schoolId = def ? def.id : 'all'
        }
        await this.loadGraph()
      } catch (e) {
        this.loading = false
      }
    },
    async loadGraph() {
      if (this.schoolId === null || this.schoolId === undefined || this.schoolId === '') return
      this.graphLoading = true
      try {
        this.graph = await this.api.graph(this.schoolId)
      } catch (e) {
        this.graph = null
      } finally {
        this.graphLoading = false
        this.loading = false
      }
    },
  }
}
</script>
<template>
  <div class="org-graph-page">
    <div class="gv-body">
      <TaskGraph v-if="graph" :graph="graph" :file-resolver="fileResolver" :features="features" />
      <div v-else-if="!loading && !graphLoading" class="panel">
        <div class="table-empty">请选择院校查看任务图谱</div>
      </div>
      <div v-if="loading || graphLoading" class="gv-loading" aria-busy="true">
        <span class="gv-spin" aria-hidden="true" />
        <span>加载中…</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gv-body { position: relative; flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; }
.gv-loading {
  position: absolute; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; gap: 10px;
  background: rgba(255, 255, 255, .62); backdrop-filter: blur(3px); border-radius: 18px;
  font-size: 17px; font-weight: 600; color: var(--td-brand-color-8);
}
.gv-spin {
  width: 22px; height: 22px; border-radius: 50%;
  border: 3px solid var(--td-brand-color-2); border-top-color: var(--td-brand-color-6);
  animation: gv-rot .8s linear infinite;
}
@keyframes gv-rot { to { transform: rotate(360deg); } }
</style>
