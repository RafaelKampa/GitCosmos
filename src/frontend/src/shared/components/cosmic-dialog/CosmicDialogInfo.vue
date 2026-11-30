<script setup lang="ts">defineProps<{ items: readonly { label: string; value: string | number }[] }>();</script>
<template><dl class="cosmic-dialog-info"><div v-for="(item, index) in items" :key="index"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div></dl></template>
