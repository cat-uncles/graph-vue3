<script>
export default {
  name: 'ElOption',
  props: {
    value: { type: [String, Number, Boolean], default: '' },
    label: { type: [String, Number], default: '' }
  },
  inject: ['elSelect'],
  created() {
    if (this.elSelect) this.elSelect.addOption(this)
  },
  beforeUnmount() {
    if (this.elSelect) this.elSelect.removeOption(this)
  },
  render() {
    return null
  }
}
</script>
