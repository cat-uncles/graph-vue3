<script>
import AppIcon from './AppIcon.vue'
import ElIcon from './ui/ElIcon.vue'
import { Close } from './ui/icons.js'

/**
 * 全局共享抽屉（Vue 3 版）：右侧滑出、玻璃头 + 圆角，用法与原平台 SgDrawer 一致：
 * v-model + size + bare（裸内容模式，用于自带完整头部与布局的抽屉）。
 */
export default {
  name: 'SgDrawer',
  components: { AppIcon, ElIcon, Close },
  inheritAttrs: false,
  props: {
    modelValue: { type: Boolean, default: false },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    icon: { type: String, default: '' },
    decor: { type: String, default: 'decor-cube' },
    size: { type: [String, Number], default: '820px' },
    appendToBody: { type: Boolean, default: true },
    destroyOnClose: { type: Boolean, default: false },
    bare: { type: Boolean, default: false }
  },
  computed: {
    panelStyle() {
      return { width: typeof this.size === 'number' ? this.size + 'px' : this.size }
    },
  },
  methods: {
    close() {
      this.$emit('update:modelValue', false)
      this.$emit('close')
      this.$nextTick(() => this.$emit('closed'))
    }
  }
}
</script>
<template>
  <div v-if="modelValue" class="og-overlay og-drawer-mask" @mousedown.self="close">
    <aside v-bind="$attrs" class="el-drawer sg-drawer sg-shared-drawer" :style="panelStyle">
      <div class="el-drawer__body">
        <div v-if="bare" class="sg-dr-bare"><slot /></div>
        <div v-else class="sg-dr">
          <AppIcon class="sg-drawer-decor" :name="decor" :size="240" />
          <header v-if="title || subtitle || $slots.header" class="sg-dh sg-dh--drawer">
            <div class="sg-dh__tx">
              <slot name="header">
                <div class="sg-dh__title">{{ title }}</div>
                <div v-if="subtitle" class="sg-dh__sub">{{ subtitle }}</div>
              </slot>
            </div>
            <button type="button" class="sg-dh__close" aria-label="关闭" @click="close"><el-icon><Close /></el-icon></button>
          </header>
          <div class="sg-dr-body"><slot /></div>
          <footer v-if="$slots.footer" class="sg-dr-foot"><slot name="footer" /></footer>
        </div>
      </div>
    </aside>
  </div>
</template>
