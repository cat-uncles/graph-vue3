<script>
import { ICONS } from './icons.js'
import ElIcon from './ElIcon.vue'

export default {
  name: 'ElButton',
  components: { ElIcon },
  props: {
    type: { type: String, default: '' },
    size: { type: String, default: '' },
    icon: { type: [String, Object, Function], default: '' },
    plain: { type: Boolean, default: false },
    link: { type: Boolean, default: false },
    text: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false }
  },
  computed: {
    iconComp() {
      if (!this.icon) return null
      if (typeof this.icon === 'string') return ICONS[this.icon] || null
      return this.icon
    }
  },
  methods: {
    onClick(e) {
      if (this.disabled) return
      this.$emit('click', e)
    }
  }
}
</script>
<template>
  <button
    type="button"
    class="el-button"
    :class="[
      type ? 'el-button--' + type : '',
      size ? 'el-button--' + size : '',
      { 'is-plain': plain, 'is-link': link, 'is-text': text, 'is-disabled': disabled }
    ]"
    @click="onClick"
  >
    <el-icon v-if="iconComp"><component :is="iconComp" /></el-icon>
    <span v-if="$slots.default" class="el-button__text"><slot /></span>
  </button>
</template>
