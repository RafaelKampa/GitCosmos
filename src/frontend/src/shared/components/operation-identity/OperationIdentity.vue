<script setup lang="ts">
defineProps<{ description: string }>();
</script>
<template><p class="operation-identity">{{ description }}</p></template>
<style scoped>
p { margin: 0 0 1rem; color: var(--gc-text-muted); }
</style>
