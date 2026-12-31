<template>
  <div class="org-demo">
    <org-graph :default-school="defaultSchool" />

    <!-- 功能 / API 面板（与 3D 地图一致：模块页自带弹窗） -->
    <div v-if="apiOpen" class="od-mask" @click.self="apiOpen = false">
      <div class="od-api">
        <div class="od-api-head">
          <div>
            <h3>组织架构图谱 · 功能 / API</h3>
            <p>照搬自双高平台管理端 <code>/#/admin/graph</code>（Canvas 树形任务图谱）</p>
          </div>
          <button type="button" @click="apiOpen = false">✕</button>
        </div>
        <div class="od-api-body">
          <section>
            <h4>功能清单</h4>
            <ul>
              <li>院校切换：全省 20 所双高院校汇总图谱 / 单校建设任务图谱</li>
              <li>视图分组：全部、单任务展开（单校）、按单院校展开（全省）、按负责人、按部门、按年度、按状态</li>
              <li>右上悬浮工具栏：搜索框（关键词定位，回车 / 失焦生效）+「筛选」弹层（任务状态多选、负责人）+「设置」弹层（布局方向、视图、显示层级、重置视图）；单校视图：全部 / 单任务展开（同层级任务只展开一个，展开新任务自动收起其他）/ 按负责人 / 按部门 / 按年度 / 按状态；全省视图：全部 / 按单院校展开（单条线展开：每所院校为一棵单校树，默认仅首所院校及首条一级任务展开，展开其他院校或同级任务时自动收起，其余不展开）/ 按负责人 / 按部门 / 按年度 / 按状态，筛选（关键词 / 任务状态 / 负责人）在新视图下同样生效（只保留有匹配任务的院校），显示层级全省默认「仅院校」（可选 院校 + 一级任务 / 全部层级），单校默认「三级」</li>
              <li>布局方向：往下（TB）/ 往右（LR），节点展开 / 收起动画、缩放平移、鸟瞰图定位</li>
              <li>异形卡片：层级 3D 图标 + 卡片右侧插图（现有主题素材，随青绿 / 丹霞主题切换）</li>
              <li>连线流光点：沿父子连线流动的光点动画</li>
              <li>左下角图例（可收起）：节点类型（建设项目 / 院校 / 分组 / 一级任务 / 二级任务点 / 任务要点 / 成果 / 绩效 / 资金 / 佐证材料）；点击切换显隐</li>
              <li>节点详情抽屉：项目、院校、分组、任务、任务要点、成果、绩效、资金、佐证材料</li>
              <li>导出图谱（照搬径向关系图谱）：勾选内容 / 当前视图 / 逐节点（zip）；默认未展开的下级导出时自动全部展开（数据类与图片类一致）；格式 SVG / PNG / Excel(.xlsx) / XMind / PDF / Word(.docx) / JSON（全格式含逐节点），PNG 倍率与 SVG 尺寸档位、导出进度与取消；图片类导出整张图谱（非视口截图）</li>
              <li>导入任务图谱：右上角「导入」按钮，弹窗内下载导入模板（.xlsx：一级任务 + 二级任务点列）并上传填写后的模板，解析后替换当前画布图谱（支持事件 <code>@import</code> 回传）</li>
              <li>功能开关弹窗：画布底部中间悬浮「功能开关」按钮，弹窗整合全部开关——左下角图例 / 连线流光点 / 异形卡片插图 / 导出按钮 / 导入按钮 / 布局方向（往下 / 往右 switch）</li>
              <li>图例切换：点击「建设项目 / 建设任务 / 二级任务点」隐藏对应层级并上提子节点；点击任务要点 / 成果 / 绩效 / 资金 / 佐证材料切换节点显隐</li>
              <li>鸟瞰图（右下角，可收起）：点击或拖动定位；缩放工具位于画布左下角（缩小 / 放大 / 适应画布 / 全屏）</li>
              <li>性能：支持 100 万节点（大图自动 LOD 简化 / 视口裁剪（常规图同样裁剪）/ 边界裁剪 / 卡片位图缓存 + 融合阴影响应缓存 / 流光点精灵与 30fps 节流 / 拖拽快照 CSS translate3d 跟随 + 拖拽期间跳过阴影轻量绘制 fastDraw / 画布 dpr 轻度超采样（1.25x，上限 2.5）提升清晰度 / 空间索引命中；压测入口 <code>/#/org-graph/stress</code>）</li>
              <li>文件在线预览：支持注入 resolver（kkFileView / 浏览器原生降级），默认演示占位</li>
            </ul>
          </section>
          <section>
            <h4>组件与 Props</h4>
            <table>
              <thead><tr><th>组件 / 参数</th><th>类型</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td><code>&lt;org-graph&gt;</code> loader</td><td>Object | Function</td><td><code>{ schools(), graph(schoolId) }</code>；不传使用内置演示数据</td></tr>
                <tr><td>features</td><td>Object</td><td>功能开关初始配置（见下方 <code>ORG_GRAPH_FEATURES</code>）；组件内弹窗可实时切换，透传给 TaskGraph</td></tr>
                <tr><td>@update:features</td><td>Event</td><td>弹窗内切换开关时回传最新功能开关配置</td></tr>
                <tr><td>fileResolver</td><td>Function</td><td>文件预览解析器，透传给 FilePreviewDialog</td></tr>
                <tr><td>schools</td><td>Array</td><td>院校列表（可选，不传从 loader 获取）</td></tr>
                <tr><td>defaultSchool</td><td>String | Number</td><td>初始院校：'all' 全省 / 院校 id</td></tr>
                <tr><td><code>&lt;task-graph&gt;</code> graph</td><td>Object</td><td>图谱数据（结构与 /admin/graph 返回一致）；导入后本地覆盖显示，prop 变化时恢复</td></tr>
                <tr><td>@import</td><td>Event</td><td>导入完成后回传解析生成的图谱数据</td></tr>
                <tr><td>features</td><td>Object</td><td>功能开关：<code>legend / flowDots / cardImages / shadows / export / import / exportFormats / directionSwitch</code></td></tr>
                <tr><td>fileResolver</td><td>Function</td><td><code>(file) =&gt; Promise&lt;{ mode, url, rawUrl, native }&gt;</code></td></tr>
                <tr><td>FilePreviewDialog resolver</td><td>Function</td><td>同上（直接使用 FilePreviewDialog 时传入）</td></tr>
              </tbody>
            </table>
          </section>
          <section>
            <h4>功能开关（ORG_GRAPH_FEATURES）</h4>
            <table>
              <thead><tr><th>字段</th><th>类型</th><th>默认值</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td><code>legend</code></td><td>Boolean</td><td>true</td><td>左下角图例</td></tr>
                <tr><td><code>flowDots</code></td><td>Boolean</td><td>true</td><td>连线流光点动画</td></tr>
                <tr><td><code>cardImages</code></td><td>Boolean</td><td>true</td><td>异形卡片右侧插图</td></tr>
                <tr><td><code>shadows</code></td><td>Boolean</td><td>true</td><td>节点融合阴影（大图 LOD 默认关闭，显式开启后大图也绘制）</td></tr>
                <tr><td><code>export</code></td><td>Boolean</td><td>true</td><td>右上角导出按钮 / 导出弹窗</td></tr>
                <tr><td><code>import</code></td><td>Boolean</td><td>true</td><td>右上角导入按钮 / 导入弹窗（模板下载 + Excel 导入）</td></tr>
                <tr><td><code>exportFormats</code></td><td>Array</td><td>['svg','png','xlsx','xmind','pdf','word','json']</td><td>导出弹窗可用格式</td></tr>
                <tr><td><code>directionSwitch</code></td><td>Boolean</td><td>true</td><td>功能开关弹窗内显示「布局方向（往下 / 往右）」switch</td></tr>
              </tbody>
            </table>
            <p class="od-code mono">import { ORG_GRAPH_FEATURES, normalizeFeatures } from '@graph/org-graph/core'</p>
          </section>
          <section>
            <h4>导出（照搬径向关系图谱）</h4>
            <p>弹窗组件 <code>GraphExportSimpleDialog</code>、导出实现 <code>@graph/org-graph/core/export</code>（Excel / Word / XMind / JSON / PNG / SVG / PDF）均从径向关系图谱原样拷贝；数据按完整图谱树生成（默认折叠的下级自动展开），图片类（SVG / PNG / PDF）按全部展开的整张图谱离屏渲染（白底、非视口截图；勾选内容只导出勾选节点；逐节点导出各节点祖先+后代链路），数据类按整份展开树 / 勾选范围导出。</p>
            <p class="od-code mono">import { GraphExportSimpleDialog } from '@graph/org-graph'</p>
          </section>
          <section>
            <h4>纯 JS 核心（@graph/org-graph/core）</h4>
            <p class="od-code mono">import { getDemoGraph, getDemoSchools, createDemoLoader, ORG_GRAPH_FEATURES, normalizeFeatures, TASK_STATUS, fmtDate, fmtNum, ownerDept } from '@graph/org-graph/core'</p>
            <p class="od-code mono">import { readXlsxRows, parseTaskRows, buildImportTemplateBlob, downloadImportTemplate, IMPORT_HEADERS } from '@graph/org-graph/core'</p>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import OrgGraph from '@graph/org-graph';

export default {
  name: 'OrgGraphDemo',
  components: { OrgGraph },
  props: {
    defaultSchool: { type: [String, Number], default: 'all' }
  },
  data() {
    return {
      apiOpen: false
    };
  },
  mounted() {
    this._onOpenApi = () => this.openApi();
    window.addEventListener('module-open-api', this._onOpenApi);
  },
  beforeUnmount() {
    window.removeEventListener('module-open-api', this._onOpenApi);
  },
  methods: {
    openApi() {
      this.apiOpen = true;
    }
  }
};
</script>

<style scoped>
.org-demo {
  position: relative;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
.od-mask {
  position: fixed;
  inset: 0;
  z-index: 4000;
  background: rgba(14, 26, 38, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.od-api {
  width: min(920px, 92vw);
  max-height: 84vh;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-radius: 20px;
  box-shadow: 0 30px 80px -30px rgba(16, 24, 40, 0.45);
  overflow: hidden;
}
.od-api-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px 14px;
  border-bottom: 1px solid #eff4f7;
}
.od-api-head h3 {
  margin: 0;
  font-size: 19px;
  color: #16202b;
}
.od-api-head p {
  margin: 5px 0 0;
  font-size: 13px;
  color: #6b7a90;
}
.od-api-head button {
  border: none;
  background: #f1f5f8;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  cursor: pointer;
  color: #5a6b7a;
}
.od-api-body {
  padding: 16px 24px 22px;
  overflow: auto;
  font-size: 13.5px;
  color: #334155;
  line-height: 1.7;
}
.od-api-body section + section {
  margin-top: 14px;
}
.od-api-body h4 {
  margin: 0 0 6px;
  font-size: 14px;
  color: #16202b;
}
.od-api-body ul {
  margin: 0;
  padding-left: 18px;
}
.od-api-body p {
  margin: 4px 0 0;
}
.od-api-body code {
  background: #f1f5f8;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 12.5px;
  color: #0e8b74;
}
.od-api-body table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.od-api-body th,
.od-api-body td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid #eff4f7;
  vertical-align: top;
}
.od-api-body th {
  color: #6b7a90;
  font-weight: 600;
}
.od-code {
  margin: 6px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #f6f9fb;
  color: #0e8b74;
  font-size: 12px;
  overflow-x: auto;
}
</style>
