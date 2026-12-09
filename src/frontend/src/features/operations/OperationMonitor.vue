<script setup lang="ts">
import { onMounted,onUnmounted } from 'vue';
import { useOperationStore } from '../../core/operations/operation.store';
const operations=useOperationStore();onMounted(()=>void operations.start());onUnmounted(operations.stop);
</script>
<template><span hidden aria-hidden="true"></span></template>
