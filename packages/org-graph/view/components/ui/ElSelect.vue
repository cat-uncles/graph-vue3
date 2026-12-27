<script>
/**
 * 轻量下拉选择（替代 Element Plus 的 el-select / el-option）。
 * 支持：单选 / 多选、clearable、placeholder、collapse-tags、自定义宽度（由父级 style 控制）。
 */
const same = (a, b) => a === b || (a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b))

export default {
  name: 'ElSelect',
  props: {
    modelValue: { type: [String, Number, Array], default: '' },
    multiple: { type: Boolean, default: false },
    placeholder: { type: String, default: '请选择' },
    clearable: { type: Boolean, default: false },
    collapseTags: { type: Boolean, default: false },
    collapseTagsTooltip: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false }
  },
  data() {
    return { open: false, options: [] }
  },
  provide() {
    return {
      elSelect: {
        addOption: (opt) => this.addOption(opt),
        removeOption: (opt) => this.removeOption(opt)
      }
    }
  },
  computed: {
    values() {
      if (this.multiple) return Array.isArray(this.modelValue) ? this.modelValue : []
      return this.modelValue === null || this.modelValue === undefined || this.modelValue === '' ? [] : [this.modelValue]
    },
    selected() {
      return this.values.map((v) => this.options.find((o) => same(o.value, v)) || { value: v, label: String(v) })
    },
    hasSelection() {
      return this.selected.length > 0
    },
    singleLabel() {
      return this.selected.length ? this.selected[0].label : ''
    },
    shownTags() {
      if (!this.multiple) return []
      return this.collapseTags ? this.selected.slice(0, 1) : this.selected
    },
    hiddenCount() {
      if (!this.multiple || !this.collapseTags) return 0
      return Math.max(0, this.selected.length - 1)
    }
  },
  mounted() {
    document.addEventListener('mousedown', this.onDocDown, true)
  },
  beforeUnmount() {
    document.removeEventListener('mousedown', this.onDocDown, true)
  },
  methods: {
    addOption(opt) {
      this.options.push(opt)
    },
    removeOption(opt) {
      const i = this.options.indexOf(opt)
      if (i >= 0) this.options.splice(i, 1)
    },
    isSelected(v) {
      return this.values.some((x) => same(x, v))
    },
    toggle() {
      if (this.disabled) return
      this.open = !this.open
    },
    close() {
      this.open = false
    },
    choose(opt) {
      if (this.disabled) return
      if (this.multiple) {
        const next = this.values.slice()
        const i = next.findIndex((x) => same(x, opt.value))
        if (i >= 0) next.splice(i, 1)
        else next.push(opt.value)
        this.$emit('update:modelValue', next)
        this.$emit('change', next)
      } else {
        this.$emit('update:modelValue', opt.value)
        this.$emit('change', opt.value)
        this.open = false
      }
    },
    removeValue(v) {
      if (this.disabled) return
      const next = this.values.filter((x) => !same(x, v))
      this.$emit('update:modelValue', next)
      this.$emit('change', next)
    },
    clear() {
      if (this.disabled) return
      const v = this.multiple ? [] : ''
      this.$emit('update:modelValue', v)
      this.$emit('change', v)
      this.open = false
    },
    onDocDown(e) {
      if (!this.open) return
      const root = this.$el
      if (root && !root.contains(e.target)) this.close()
    }
  }
}
</script>
<template>
  <div class="el-select" :class="{ 'is-multiple': multiple, 'is-open': open, 'is-disabled': disabled }">
    <!-- el-option 子组件只负责注册选项，这里需要实例化默认插槽 -->
    <div class="el-select__options" style="display: none"><slot /></div>
    <div class="el-select__wrapper" :class="{ 'is-focused': open, 'is-empty': !hasSelection }" @click="toggle">
      <div class="el-select__selection">
        <template v-if="multiple">
          <template v-if="selected.length">
            <span v-for="o in shownTags" :key="String(o.value)" class="el-tag">
              <span class="el-tag__text">{{ o.label }}</span>
              <i class="el-tag__close" @click.stop="removeValue(o.value)">×</i>
            </span>
            <span v-if="hiddenCount" class="el-tag el-tag--more">+{{ hiddenCount }}</span>
          </template>
          <span v-else class="el-select__placeholder">{{ placeholder }}</span>
        </template>
        <template v-else>
          <span v-if="singleLabel" class="el-select__selected">{{ singleLabel }}</span>
          <span v-else class="el-select__placeholder">{{ placeholder }}</span>
        </template>
      </div>
      <button
        v-if="clearable && hasSelection"
        type="button"
        class="el-select__clear"
        aria-label="清空"
        @click.stop="clear"
      >×</button>
      <span class="el-select__caret" :class="{ 'is-reverse': open }" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </span>
    </div>
    <div v-if="open" class="el-select__popper">
      <div
        v-for="o in options"
        :key="String(o.value)"
        class="el-select-dropdown__item"
        :class="{ 'is-selected': isSelected(o.value) }"
        @click="choose(o)"
      >{{ o.label }}</div>
      <div v-if="!options.length" class="el-select-dropdown__empty">暂无数据</div>
    </div>
  </div>
</template>
