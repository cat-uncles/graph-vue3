<script setup>
import { computed } from 'vue'

const props = defineProps({
  value: { type: Number, default: 0 },
  showText: { type: Boolean, default: true },
  tone: { type: String, default: 'auto' }
})
const pct = computed(() => Math.max(0, Math.min(100, Math.round(Number(props.value) || 0))))
const cls = computed(() => {
  if (props.tone !== 'auto') return props.tone
  return pct.value >= 90 ? 'is-ok' : pct.value >= 65 ? '' : pct.value >= 50 ? 'is-warn' : 'is-bad'
})
</script>
<template>
  <div class="pbar">
    <div class="pbar-track"><div class="pbar-fill" :class="cls" :style="{ width: pct + '%' }" /></div>
    <span v-if="showText" class="pbar-val mono">{{ pct }}%</span>
  </div>
</template>
