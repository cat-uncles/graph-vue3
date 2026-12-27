<script>
export default {
  name: 'ElRadio',
  props: {
    value: { type: [String, Number, Boolean], default: '' },
    label: { type: [String, Number, Boolean], default: '' }
  },
  inject: { elRadioGroup: { default: null } },
  computed: {
    radioValue() {
      return this.value !== '' ? this.value : this.label
    },
    checked() {
      return this.elRadioGroup ? this.elRadioGroup.getValue() === this.radioValue : false
    }
  },
  methods: {
    select() {
      if (this.elRadioGroup) this.elRadioGroup.setValue(this.radioValue)
    }
  }
}
</script>
<template>
  <label class="el-radio" :class="{ 'is-checked': checked }" @click="select">
    <span class="el-radio__input"><span class="el-radio__inner" /></span>
    <span class="el-radio__label"><slot /></span>
  </label>
</template>
