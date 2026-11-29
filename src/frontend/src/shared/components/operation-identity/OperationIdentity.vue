<script setup lang="ts">
defineProps<{ description: string }>();
// Public assets use a browser URL, not a template-generated module import.
const symbolUrl = import.meta.env.BASE_URL + 'GitCosmos-favicon.svg';
</script>
<template><div class="operation-identity"><img :src="symbolUrl" alt="GitCosmos" width="56" height="56" /><p>{{ description }}</p></div></template>
<style scoped>
.operation-identity { display: flex; align-items: center; gap: 1rem; }
img { width: 3.5rem; height: 3.5rem; object-fit: contain; flex: 0 0 auto; background: transparent; }
p { margin: 0; color: var(--gc-text-muted); }
</style>
