<script>
import AppIcon from './AppIcon.vue'
import ElIcon from './ui/ElIcon.vue'
import { Close } from './ui/icons.js'

/**
 * 全局共享弹窗（Vue 3 版）：统一头部（品牌竖条 + 粗体标题 + 副标题 + 关闭）、右下角 3D 图标水印背景。
 * 与原平台的 SgDialog 视觉/用法一致：v-model + title + width + #footer 插槽。
 */
export default {
  name: 'SgDialog',
  components: { AppIcon, ElIcon, Close },
  inheritAttrs: false,
  props: {
    modelValue: { type: Boolean, default: false },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    icon: { type: String, default: '' },
    decor: { type: String, default: 'decor-crystal' },
    width: { type: [String, Number], default: '580px' },
    top: { type: String, default: '8vh' },
    minHeight: { type: [String, Number], default: '480px' },
    appendToBody: { type: Boolean, default: true },
    destroyOnClose: { type: Boolean, default: true },
    closeOnClickModal: { type: Boolean, default: false }
  },
  computed: {
    panelStyle() {
      return {
        width: typeof this.width === 'number' ? this.width + 'px' : this.width,
        minHeight: typeof this.minHeight === 'number' ? this.minHeight + 'px' : this.minHeight,
        marginTop: this.top
      }
    }
  },
  methods: {
    close() {
      this.$emit('update:modelValue', false)
      this.$emit('close')
      this.$nextTick(() => this.$emit('closed'))
    },
    onMask() {
      if (this.closeOnClickModal) this.close()
    }
  }
}
</script>
<template>
  <div v-if="modelValue" class="og-overlay og-dialog-mask" @mousedown.self="onMask">
    <div class="el-dialog sg-shared-dialog" :style="panelStyle" role="dialog" aria-modal="true">
      <div class="el-dialog__header">
        <slot name="header" :close="close">
          <div class="sg-dh">
            <div class="sg-dh__tx">
              <div class="sg-dh__title">{{ title }}</div>
              <div v-if="subtitle" class="sg-dh__sub">{{ subtitle }}</div>
            </div>
            <button type="button" class="sg-dh__close" aria-label="关闭" @click="close"><el-icon><Close /></el-icon></button>
          </div>
        </slot>
      </div>
      <AppIcon class="sg-dialog-decor" :name="decor" :size="230" />
      <div class="el-dialog__body">
        <div class="sg-dlg-body"><slot /></div>
      </div>
      <div v-if="$slots.footer" class="el-dialog__footer">
        <div class="sg-dlg-foot"><slot name="footer" /></div>
      </div>
    </div>
  </div>
</template>
