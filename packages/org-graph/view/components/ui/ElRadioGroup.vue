<script>
export default {
  name: 'ElRadioGroup',
  props: {
    modelValue: { type: [String, Number, Boolean], default: '' }
  },
  provide() {
    return {
      elRadioGroup: {
        getValue: () => this.modelValue,
        setValue: (v) => {
          this.$emit('update:modelValue', v)
          this.$emit('change', v)
        }
      }
    }
  }
}
</script>
<template>
  <div class="el-radio-group" role="radiogroup"><slot /></div>
</template>
