import { createRouter, createWebHashHistory } from 'vue-router';
import Home from './pages/Home.vue';
import GraphDemo from './pages/GraphDemo.vue';
import Stress from './pages/Stress.vue';
import SkinGallery from './pages/SkinGallery.vue';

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
    // 压测同样分两种模式，路由预设 layoutMode
    { path: '/stress', redirect: '/stress/fixed' },
    { path: '/stress/fixed', name: 'stress-fixed', component: Stress, props: { layoutMode: 'fixed' } },
    { path: '/stress/list', name: 'stress-list', component: Stress, props: { layoutMode: 'list' } },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
});
