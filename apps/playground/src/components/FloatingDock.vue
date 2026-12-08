<template>
  <float-panel storage-key="rg-demo-dock" side="left" title="图谱演示">
    <div class="dock-sec">
      <div class="dock-cap">演示</div>
      <router-link
        v-for="it in DEMO_ITEMS"
        :key="it.to"
        :to="it.to"
        class="dock-item"
        exact-active-class="on"
      >{{ it.label }}</router-link>
    </div>
    <div class="dock-sec">
      <div class="dock-cap">异形节点</div>
      <router-link
        v-for="it in SKIN_ITEMS"
        :key="it.to"
        :to="it.to"
        class="dock-item"
        exact-active-class="on"
      >{{ it.label }}</router-link>
    </div>
    <div class="dock-sec">
      <div class="dock-cap">压测</div>
      <router-link
        v-for="it in STRESS_ITEMS"
        :key="it.to"
        :to="it.to"
        class="dock-item"
        exact-active-class="on"
      >{{ it.label }}</router-link>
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
        { label: '首页', to: '/' },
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
      STRESS_ITEMS: [
        { label: '固定高度', to: '/stress/fixed' },
        { label: '全量展开', to: '/stress/list' }
      ]
    };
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
