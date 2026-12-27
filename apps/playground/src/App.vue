<template>
  <div id="app">
    <!-- key 用 path：/fixed 与 /list 复用同一组件，必须重新挂载让引擎按新模式初始化 -->
    <router-view v-slot="{ Component }">
      <component :is="Component" ref="page" :key="$route.path" />
    </router-view>
    <!-- 左侧悬浮导航：首页本身已是一屏卡片导航，不再重复显示（其余页面保留） -->
    <floating-dock v-if="$route.path !== '/'" @open-api="openModuleApi" />
    <!-- 径向关系图谱模块的功能 / API 面板：3D 地图模块由 MapDemo 自己的功能 / API 弹窗承接 -->
    <api-panel v-if="!isMapModule" :visible="apiOpen" @close="apiOpen = false" />
  </div>
</template>

<script>
import FloatingDock from './components/FloatingDock.vue';
import ApiPanel from './components/ApiPanel.vue';

export default {
  name: 'App',
  components: { FloatingDock, ApiPanel },
  data() {
    return { apiOpen: false };
  },
  computed: {
    isMapModule() {
      const p = this.$route.path || '';
      return p.startsWith('/map-3d') || p.startsWith('/org-graph');
    }
  },
  watch: {
    '$route.path'() {
      this.apiOpen = false;
    }
  },
  methods: {
    // 悬浮导航的「功能 / API」按钮按当前模块打开对应面板
    openModuleApi() {
      if (this.isMapModule) {
        let page = this.$refs.page;
        if (Array.isArray(page)) page = page[0];
        if (page && typeof page.openApi === 'function') page.openApi();
        else if (typeof window !== 'undefined') window.dispatchEvent(new Event('module-open-api'));
      } else {
        this.apiOpen = true;
      }
    }
  }
};
</script>
