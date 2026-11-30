<script setup lang="ts">defineProps<{ source: string; target: string; sourceLabel: string; targetLabel: string }>();</script>
<template><div class="cosmic-branch-flow"><div><small>{{ sourceLabel }}</small><code>{{ source }}</code></div><span aria-hidden="true">→</span><div><small>{{ targetLabel }}</small><code>{{ target }}</code></div></div></template>
