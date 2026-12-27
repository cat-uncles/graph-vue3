<script>
export default {
  name: 'ElTabPane',
  props: {
    name: { type: [String, Number], default: '' },
    label: { type: String, default: '' }
  },
  inject: ['elTabs'],
  computed: {
    active() {
      return this.elTabs ? this.elTabs.current() === this.name : false
    }
  },
  created() {
    if (this.elTabs) this.elTabs.addPane(this)
  },
  beforeUnmount() {
    if (this.elTabs) this.elTabs.removePane(this)
  }
}
</script>
<template>
  <div v-show="active" class="el-tab-pane"><slot /></div>
</template>
