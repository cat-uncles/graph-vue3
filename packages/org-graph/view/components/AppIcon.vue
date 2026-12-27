<script>
// 主题化 3D 素材（与原平台一致：默认青绿主题 jade，可切换 data-brand="danxia"）
const jadeMods = import.meta.glob('../assets/theme/jade/*.png', { eager: true, import: 'default' })
const danxiaMods = import.meta.glob('../assets/theme/danxia/*.png', { eager: true, import: 'default' })
const toMap = (mods) => {
  const m = {}
  for (const [p, u] of Object.entries(mods)) m[p.split('/').pop().replace('.png', '')] = u
  return m
}
const JADE = toMap(jadeMods)
const DANXIA = toMap(danxiaMods)

export default {
  name: 'AppIcon',
  props: {
    name: { type: String, required: true },
    size: { type: [Number, String], default: 28 }
  },
  computed: {
    src() {
      const brand = (typeof document !== 'undefined' && document.documentElement.dataset.brand) || 'jade'
      return (brand === 'danxia' ? DANXIA[this.name] : JADE[this.name]) || JADE[this.name] || ''
    },
    style() {
      const s = typeof this.size === 'number' ? this.size + 'px' : this.size
      return { width: s, height: s, objectFit: 'contain' }
    }
  }
}
</script>
<template>
  <img v-if="src" :src="src" :alt="name" class="app-icon" :style="style" draggable="false" />
</template>
