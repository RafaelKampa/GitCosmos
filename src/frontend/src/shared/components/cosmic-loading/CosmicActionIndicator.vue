<script setup lang="ts">
import CosmicActionIcon from './CosmicActionIcon.vue';
import CosmicProgressSpinner from './CosmicProgressSpinner.vue';
import type { CosmicActionIcon as ActionIcon } from './cosmic-action-icons';
defineProps<{ loading: boolean; icon?: ActionIcon; onPrimary?: boolean }>();
</script>
<template><span v-if="icon || loading" class="cosmic-action-indicator" aria-hidden="true"><CosmicProgressSpinner v-if="loading" variant="ring" size="sm" :on-primary="onPrimary" /><CosmicActionIcon v-else-if="icon" :icon="icon" :tone="onPrimary ? 'white' : 'color'" /></span></template>
