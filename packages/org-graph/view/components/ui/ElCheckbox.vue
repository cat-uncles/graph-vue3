<script>
export default {
  name: 'ElCheckbox',
  props: {
    modelValue: { type: Boolean, default: undefined },
    value: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false }
  },
  computed: {
    checked() {
      return this.modelValue !== undefined ? this.modelValue : this.value
    }
  },
  methods: {
    onRootClick(e) {
      // 与 Element Plus 中 @click.stop 的用法保持一致：点击复选框不冒泡到父级行
      e.stopPropagation()
      if (this.disabled) return
      const next = !this.checked
      this.$emit('update:modelValue', next)
      this.$emit('change', next)
    }
  }
}
</script>
<template>
  <span class="el-checkbox" :class="{ 'is-checked': checked, 'is-disabled': disabled }" @click="onRootClick">
    <span class="el-checkbox__inner" :class="{ 'is-checked': checked }">
      <svg v-if="checked" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </span>
  </span>
</template>
