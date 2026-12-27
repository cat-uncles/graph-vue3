<script>
import { ICONS } from './icons.js'
import ElIcon from './ElIcon.vue'

export default {
  name: 'ElInput',
  components: { ElIcon },
  props: {
    modelValue: { type: [String, Number], default: '' },
    placeholder: { type: String, default: '' },
    clearable: { type: Boolean, default: false },
    prefixIcon: { type: [String, Object, Function], default: '' },
    maxlength: { type: [String, Number], default: undefined }
  },
  data() {
    return { focused: false }
  },
  computed: {
    iconComp() {
      if (!this.prefixIcon) return null
      if (typeof this.prefixIcon === 'string') return ICONS[this.prefixIcon] || null
      return this.prefixIcon
    },
    hasValue() {
      return this.modelValue !== '' && this.modelValue !== null && this.modelValue !== undefined
    }
  },
  methods: {
    onInput(e) {
      this.$emit('update:modelValue', e.target.value)
    },
    onKeyup(e) {
      this.$emit('keyup', e)
      if (e.key === 'Enter') this.$emit('enter', e)
    },
    onBlur(e) {
      this.focused = false
      this.$emit('blur', e)
    },
    onClear() {
      this.$emit('update:modelValue', '')
      this.$emit('clear')
    }
  }
}
</script>
<template>
  <div class="el-input" :class="{ 'el-input--prefix': !!iconComp, 'is-focus': focused }">
    <span v-if="iconComp" class="el-input__prefix"><el-icon><component :is="iconComp" /></el-icon></span>
    <input
      class="el-input__inner"
      :value="modelValue"
      :placeholder="placeholder"
      :maxlength="maxlength"
      @input="onInput"
      @keyup="onKeyup"
      @focus="focused = true"
      @blur="onBlur"
    />
    <button
      v-if="clearable && hasValue"
      type="button"
      class="el-input__clear"
      aria-label="清空"
      @mousedown.prevent
      @click="onClear"
    >×</button>
  </div>
</template>
