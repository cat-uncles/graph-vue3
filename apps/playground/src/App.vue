<template>
  <div id="app">
    <!-- key 用 path：/fixed 与 /list 复用同一组件，必须重新挂载让引擎按新模式初始化 -->
    <router-view :key="$route.path" />
    <!-- 左侧悬浮导航：首页本身已是一屏卡片导航，不再重复显示（其余页面保留） -->
    <floating-dock v-if="$route.path !== '/'" @open-api="apiOpen = true" />
    <!-- 功能 / API 面板：功能清单 + Props 参数表 + 事件表 -->
    <api-panel :visible="apiOpen" @close="apiOpen = false" />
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
  }
};
</script>
