import { createRouter, createWebHashHistory } from 'vue-router';
import Home from './pages/Home.vue';
import GraphDemo from './pages/GraphDemo.vue';
import Stress from './pages/Stress.vue';
import SkinGallery from './pages/SkinGallery.vue';
import MapDemo from './pages/MapDemo.vue';
import MapScreen from './pages/MapScreen.vue';
import MapBoard from './pages/MapBoard.vue';
import OrgGraphDemo from './pages/OrgGraphDemo.vue';
import OrgGraphStress from './pages/OrgGraphStress.vue';

// hash 模式：直接静态托管也能用，压测页参数走 #/stress?n=100000
// 引导页（一个图谱一张卡片）→ 各图谱演示；同一套 demo 组件挂两种模式
export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: Home },
    { path: '/fixed', name: 'fixed', component: GraphDemo, props: { layoutMode: 'fixed' } },
    /* 圆心区域展示页：固定高度 + 圆心 / 轨道 / 圆弧度 */
    { path: '/fixed-core', name: 'fixed-core', component: GraphDemo, props: { layoutMode: 'fixed', variant: 'core' } },
    { path: '/list', name: 'list', component: GraphDemo, props: { layoutMode: 'list' } },
    /* 异形节点图谱：同一套径向图谱，固定高度 / 全量展开各一个入口 */
    { path: '/skin-graph/fixed', name: 'skin-graph-fixed', component: GraphDemo, props: { layoutMode: 'fixed', skinDemo: true } },
    { path: '/skin-graph/list', name: 'skin-graph-list', component: GraphDemo, props: { layoutMode: 'list', skinDemo: true } },
    /* 静态异形卡片：/skins 只看异形本身，/skins-framed 是带白色外框的版本 */
    { path: '/skins', name: 'skins', component: SkinGallery },
    { path: '/skins-framed', name: 'skins-framed', component: SkinGallery, props: { framed: true } },
    // 组织架构图谱（任务图谱）：全省汇总 / 单校
    { path: '/org-graph', name: 'org-graph', component: OrgGraphDemo, props: { defaultSchool: 'all' } },
    { path: '/org-graph/school', name: 'org-graph-school', component: OrgGraphDemo, props: { defaultSchool: 1 } },
    { path: '/org-graph/stress', name: 'org-graph-stress', component: OrgGraphStress },
    // 3D 地图：Canvas 2D 软件 3D，多级下钻
    { path: '/map-3d', name: 'map-3d', component: MapDemo },

    // 带数据集参数的多图谱演示路由：/map-3d = 广东省，/map-3d/china = 中国地图

    { path: '/map-3d/china', name: 'map-3d-china', component: MapDemo, props: { dataset: 'china' } },

    // 大数据压测：1000 个柱状图数据点

    { path: '/map-3d/bigdata', name: 'map-3d-bigdata', component: MapDemo, props: { dataset: 'bigdata' } },

    // 数据大屏示例：复刻「广东省数据可视化平台」

    { path: '/map-3d/screen', name: 'map-3d-screen', component: MapScreen },

    // 双高院校地图案例：参考双高平台 /#/admin/board

    { path: '/map-3d/board', name: 'map-3d-board', component: MapBoard },
    // 压测同样分两种模式，路由预设 layoutMode
    { path: '/stress', redirect: '/stress/fixed' },
    { path: '/stress/fixed', name: 'stress-fixed', component: Stress, props: { layoutMode: 'fixed' } },
    { path: '/stress/list', name: 'stress-list', component: Stress, props: { layoutMode: 'list' } },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
});
