<script>
import AppIcon from './AppIcon.vue'

export default {
  name: 'EmptyState',
  components: { AppIcon },
  props: {
    icon: { type: String, default: 'document-search' },
    title: { type: String, default: '暂无数据' },
    desc: { type: String, default: '' }
  }
}
</script>
<template>
  <div class="empty-box">
    <AppIcon v-if="icon" :name="icon" :size="76" />
    <div class="et">{{ title }}</div>
    <div v-if="desc" class="ed">{{ desc }}</div>
    <div v-if="$slots.action" class="ea"><slot name="action" /></div>
  </div>
</template>
