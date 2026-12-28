<template>
  <float-panel storage-key="rg-demo-dock" side="left" :title="currentModule.title">
    <div v-for="sec in currentModule.sections" :key="sec.cap" class="dock-sec">
      <div class="dock-cap">{{ sec.cap }}</div>
      <router-link
        v-for="it in sec.items"
        :key="currentModule.kind + it.to"
        :to="it.to"
        class="dock-item"
        exact-active-class="on"
      >{{ it.label }}</router-link>
    </div>
    <div class="dock-sec">
      <div class="dock-cap">导航</div>
      <router-link to="/" class="dock-item" exact-active-class="on">返回首页</router-link>
    </div>
    <button type="button" class="dock-api" @click="$emit('open-api')">功能 / API</button>
  </float-panel>
</template>

<script>
import FloatPanel from './FloatPanel.vue';

export default {
  name: 'FloatingDock',
  components: { FloatPanel },
  data() {
    return {
      DEMO_ITEMS: [
        { label: '固定高度', to: '/fixed' },
        { label: '固定高度 · 圆心', to: '/fixed-core' },
        { label: '全量展开', to: '/list' }
      ],
      SKIN_ITEMS: [
        { label: '异形节点 · 固定', to: '/skin-graph/fixed' },
        { label: '异形节点 · 全量', to: '/skin-graph/list' },
        { label: '异形卡片', to: '/skins' },
        { label: '外框画册', to: '/skins-framed' }
      ],
      ORG_ITEMS: [
        { label: '全省 20 所', to: '/org-graph' },
        { label: '单校图谱', to: '/org-graph/school' },
        { label: '性能压测 · 100万', to: '/org-graph/stress' }
      ],
      MAP_ITEMS: [
        { label: '广东地图', to: '/map-3d' },
        { label: '中国地图', to: '/map-3d/china' },
        { label: '大数据测试', to: '/map-3d/bigdata' },
        { label: '数据大屏', to: '/map-3d/screen' },
        { label: '双高地图', to: '/map-3d/board' }
      ],
      STRESS_ITEMS: [
        { label: '固定高度', to: '/stress/fixed' },
        { label: '全量展开', to: '/stress/list' }
      ]
    };
  },
  computed: {
    // 按模块区分菜单（与首页卡片一致）：径向关系图谱 / 3D 区域地图，只显示当前模块的入口
    currentModule() {
      const p = this.$route.path || '';
      if (p.startsWith('/org-graph')) {
        return {
          kind: 'org',
          title: '组织架构图谱',
          sections: [{ cap: '演示', items: this.ORG_ITEMS }]
        };
      }
      if (p.startsWith('/map-3d')) {
        return {
          kind: 'map3d',
          title: '3D 区域地图',
          sections: [{ cap: '演示', items: this.MAP_ITEMS }]
        };
      }
      // 径向关系图谱模块：常规演示 + 异形节点 + 压测
      return {
        kind: 'radial',
        title: '径向关系图谱',
        sections: [
          { cap: '演示', items: this.DEMO_ITEMS },
          { cap: '异形节点', items: this.SKIN_ITEMS },
          { cap: '压测', items: this.STRESS_ITEMS }
        ]
      };
    }
  }
};
</script>

<style scoped>
.dock-sec {
  padding: 6px 0;
}

.dock-sec + .dock-sec {
  border-top: 1px dashed #e5edf9;
}

.dock-cap {
  padding: 2px 8px 6px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  color: #95a6bf;
}

.dock-item {
  display: block;
  padding: 7px 10px;
  border-radius: 8px;
  color: #3f5170;
  font-weight: 600;
  font-size: 12.5px;
  text-decoration: none;
  transition: background 0.15s ease, color 0.15s ease;
}

.dock-item:hover {
  background: rgba(75, 129, 255, 0.08);
  color: #2f6fe4;
}

.dock-item.on {
  background: linear-gradient(180deg, #7aa3ff, #3a6fe6);
  color: #fff;
  box-shadow: 0 6px 16px rgba(58, 111, 230, 0.26);
}

.dock-api {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 8px 10px;
  border: 1px dashed rgba(75, 129, 255, 0.35);
  border-radius: 9px;
  background: #f3f7ff;
  color: #2f6fe4;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition: 0.15s;
}

.dock-api:hover {
  background: #e6efff;
  border-color: rgba(75, 129, 255, 0.6);
}
</style>
