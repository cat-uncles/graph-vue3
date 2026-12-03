<template>
  <div class="rg-page-bar" :class="['rg-page-bar--' + position]" :style="barStyle">
    <div class="rg-page-bar-inner" :class="{ 'is-anchored': hasAnchors }">
      <span
        v-for="(item, index) in normalizedItems"
        :key="'item' + index"
        class="rg-page-bar-item"
        :style="hasAnchors ? itemStyle(index) : null"
      >
        <span v-if="item.icon" class="rg-page-bar-icon">{{ item.icon }}</span>
        <span v-if="item.label" class="rg-page-bar-label">{{ item.label }}</span>
        <b v-if="item.value !== ''" class="rg-page-bar-value">{{ item.value }}</b>
        <span v-if="item.unit" class="rg-page-bar-unit">{{ item.unit }}</span>
      </span>
      <i
        v-for="(x, index) in separatorAnchors"
        :key="'sep' + index"
        class="rg-page-bar-sep"
        :style="{ left: x + 'px' }"
        aria-hidden="true"
      />
    </div>
  </div>
</template>

<script>
/**
 * 页头 / 页尾横向圆角总览条（纯展示，占布局空间）。
 *
 * items 支持两种写法：
 *   '学院 12'                        —— 直接当值文本
 *   { label: '学院', value: 12, unit: '个', icon: '◎' }
 *
 * 显隐由设置面板的「页头 / 页尾」开关控制（DEFAULT_CTRL.pageHeaderVisible /
 * pageFooterVisible）；没有内容时上层 v-if 也不会渲染，隐藏时零占位。
 */
export default {
  name: 'PageBar',
  props: {
    /** 条目数组：字符串 / 数字 / { label, value, unit, icon } */
    items: {
      type: Array,
      default: () => []
    },
    /** 仅用于样式区分：header 页头 | footer 页尾 */
    position: {
      type: String,
      default: 'header'
    },
    /** 尺寸/对齐（宽度模式、自定义宽高、跟随列宽时的 left/width 由上层算好） */
    barStyle: {
      type: Object,
      default: () => ({})
    },
    /**
     * 条目锚点（相对条内容盒左缘的 px）：与可见列列头中心逐一对齐。
     * null / 长度不匹配时退回 flex 均分。
     */
    anchors: {
      type: Array,
      default: null
    }
  },
  computed: {
    /** 统一成 { label, value, unit, icon }，过滤空条目 */
    normalizedItems() {
      return (this.items || [])
        .map(item => {
          if (item == null) return null;
          if (typeof item === 'object') {
            return {
              label: item.label == null ? '' : String(item.label),
              value: item.value == null ? '' : String(item.value),
              unit: item.unit == null ? '' : String(item.unit),
              icon: item.icon == null ? '' : String(item.icon)
            };
          }
          return { label: '', value: String(item), unit: '', icon: '' };
        })
        .filter(item => item && (item.label !== '' || item.value !== '' || item.icon !== ''));
    },
    /** 锚点有效（数量与条目一致且都是数字）才启用绝对定位对齐 */
    hasAnchors() {
      return Array.isArray(this.anchors) &&
        this.anchors.length === this.normalizedItems.length &&
        this.anchors.every(x => typeof x === 'number' && isFinite(x));
    },
    /** 相邻条目锚点的中点（绝对定位模式下自己画分隔线） */
    separatorAnchors() {
      if (!this.hasAnchors) return [];
      const out = [];
      for (let i = 1; i < this.anchors.length; i += 1) {
        out.push(Math.round((this.anchors[i] + this.anchors[i - 1]) / 2));
      }
      return out;
    }
  },
  methods: {
    itemStyle(index) {
      return { left: Math.round(this.anchors[index]) + 'px' };
    }
  }
};
</script>
