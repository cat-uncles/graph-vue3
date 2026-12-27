<script setup>
import { computed } from 'vue'
import { toneOf } from '../utils/maps'

const props = defineProps({
  status: { type: [String, Number], default: '' },
  tone: { type: String, default: '' },
  text: { type: String, default: '' },
  dot: { type: Boolean, default: true }
})
const cls = computed(() => 'stag stag--' + (props.tone || toneOf(String(props.status))))
</script>
<template>
  <span :class="[cls, { 'no-dot': !dot }]">{{ text || status || '—' }}</span>
</template>
