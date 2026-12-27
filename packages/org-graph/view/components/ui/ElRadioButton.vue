<script>
export default {
  name: 'ElRadioButton',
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
  <button type="button" class="el-radio-button" :class="{ 'is-active': checked }" @click="select"><slot /></button>
</template>
