<template>
  <div class="modal node-add-modal" :class="{ show: visible }" @click.self="$emit('close')">
    <div class="box">
      <div class="mh">
        <span>{{ add.title }}</span>
        <button type="button" aria-label="关闭" @click="$emit('close')">✕</button>
      </div>
      <p class="sub">{{ add.forNodePrefix }}{{ nodeName }}{{ add.forNodeSuffix }}</p>
      <div class="node-add-options">
        <button
          v-for="opt in options"
          :key="opt.value"
          type="button"
          class="node-add-option"
          :class="{ on: position === opt.value, disabled: opt.disabled }"
          :disabled="opt.disabled"
          :title="opt.disabled ? add.childDisabledTip : opt.tip"
          @click="position = opt.value"
        >
          <b>{{ opt.label }}</b>
          <span>{{ opt.disabled ? add.childDisabledTip : opt.tip }}</span>
        </button>
      </div>
      <div class="node-modal-actions">
        <button class="btn" type="button" @click="$emit('close')">{{ add.cancel }}</button>
        <button class="btn on" type="button" @click="submit">{{ add.confirm }}</button>
      </div>
    </div>
  </div>
</template>

<script>
/**
 * 节点「新增」弹窗：在选择节点旁边新增 ——
 *   向下新增同级（默认）/ 向上新增同级 / 向右新增下级。
 * 末级列（`node.isLast`）不能新增下级，对应选项禁用。
 * 本组件只收集「新增位置」，真正打开新增表单 / 调接口由页面层处理（emit node-add）。
 */
import { DISPLAY_TEXTS } from '@graph/radial-graph/core/config/displayTexts';

export default {
  name: 'NodeAddModal',
  props: {
    visible: {
      type: Boolean,
      default: false
    },
    /** 点击的节点：{ key, ci, item, column, isLast } */
    node: {
      type: Object,
      default: null
    }
  },
  data() {
    return {
      /** 默认「向下新增同级」 */
      position: 'below',
      add: DISPLAY_TEXTS.nodeAdd
    };
  },
  computed: {
    isLast() {
      return !!(this.node && this.node.isLast);
    },
    nodeName() {
      const item = (this.node && this.node.item) || {};
      return item.fullName || item.name || DISPLAY_TEXTS.nodeModal.currentNodeFallback;
    },
    /** 三个选择项；末级节点的「向右新增下级」禁用 */
    options() {
      return [
        { value: 'below', label: this.add.below, tip: this.add.belowTip, disabled: false },
        { value: 'above', label: this.add.above, tip: this.add.aboveTip, disabled: false },
        { value: 'child', label: this.add.child, tip: this.add.childTip, disabled: this.isLast }
      ];
    }
  },
  watch: {
    visible() {
      this.reset();
    },
    node() {
      this.reset();
    }
  },
  methods: {
    reset() {
      this.position = 'below'; // 每次打开都回到默认项
    },
    submit() {
      if (this.isLast && this.position === 'child') return;
      this.$emit('confirm-add', { position: this.position });
    }
  }
};
</script>

<style scoped>
.node-add-modal {
  background: rgba(15, 32, 58, 0.58);
}
.node-add-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 4px 0 12px;
}
.node-add-option {
  display: flex;
  flex-direction: column;
  gap: 3px;
  text-align: left;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.72);
  color: var(--txt);
  font-family: inherit;
  cursor: pointer;
  transition: 0.16s;
}
.node-add-option b {
  font-size: 13.5px;
}
.node-add-option span {
  font-size: 11.5px;
  color: var(--txt2);
}
.node-add-option:hover {
  border-color: var(--blue2);
}
.node-add-option.on {
  border-color: var(--blue2);
  background: rgba(75, 129, 255, 0.1);
  box-shadow: inset 0 0 0 1px rgba(75, 129, 255, 0.35);
}
.node-add-option.on b {
  color: var(--blue);
}
.node-add-option.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.node-add-option.disabled:hover {
  border-color: var(--line);
}
.node-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
</style>
