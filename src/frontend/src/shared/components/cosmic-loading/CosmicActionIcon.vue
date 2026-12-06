<script setup lang="ts">
import { cosmicActionIconUrl, type CosmicActionIcon, type CosmicIconTone } from './cosmic-action-icons';
withDefaults(defineProps<{ icon: CosmicActionIcon; tone?: CosmicIconTone }>(), { tone: 'color' });
</script>
<template><img class="cosmic-action-icon" :data-cosmic-icon="icon" :data-cosmic-tone="tone" :src="cosmicActionIconUrl(icon, tone)" alt="" aria-hidden="true" draggable="false" /></template>
<style scoped>.cosmic-action-icon { display: inline-block; width: var(--gc-action-icon-size, 20px); height: var(--gc-action-icon-size, 20px); flex: 0 0 var(--gc-action-icon-size, 20px); object-fit: contain; vertical-align: middle; }</style>
