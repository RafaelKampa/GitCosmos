<script setup lang="ts">
import Button from 'primevue/button';
import { computed } from 'vue';
import CosmicProgressSpinner from './CosmicProgressSpinner.vue';
import CosmicActionIcon from './CosmicActionIcon.vue';
import type { CosmicActionIcon as ActionIcon } from './cosmic-action-icons';
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ loading?: boolean; severity?: string; icon?: string; cosmicIcon?: ActionIcon; text?: boolean; outlined?: boolean; link?: boolean; variant?: 'text' | 'outlined' | 'link' }>(), { loading: false, severity: undefined, icon: undefined, cosmicIcon: undefined, text: false, outlined: false, link: false, variant: undefined });
const filled = computed(() => !props.text && !props.outlined && !props.link && !props.variant);
const primary = computed(() => filled.value && (!props.severity || props.severity === 'primary'));
const whiteContent = computed(() => primary.value || filled.value && props.severity === 'danger');
</script>
<template>
  <Button v-bind="$attrs" class="cosmic-button" :class="{ 'cosmic-button--primary': primary }" :loading="loading" :severity="severity" :icon="icon" :text="text" :outlined="outlined" :link="link" :variant="variant" :aria-busy="loading">
    <template #loadingicon><CosmicProgressSpinner variant="ring" size="sm" :on-primary="whiteContent" /></template>
    <template v-if="cosmicIcon || icon" #icon><CosmicActionIcon v-if="cosmicIcon" :icon="cosmicIcon" :tone="whiteContent ? 'white' : 'color'" /><span v-else class="cosmic-button-icon" :class="icon" aria-hidden="true" /></template>
    <template v-if="$slots.default" #default><span v-if="cosmicIcon || icon || loading" class="cosmic-button-icon"><CosmicProgressSpinner v-if="loading" variant="ring" size="sm" :on-primary="whiteContent" /><CosmicActionIcon v-else-if="cosmicIcon" :icon="cosmicIcon" :tone="whiteContent ? 'white' : 'color'" /><span v-else :class="icon" aria-hidden="true" /></span><slot /></template>
  </Button>
</template>
<style scoped>
.cosmic-button-icon { display: inline-flex; width: var(--gc-action-icon-size, 20px); height: var(--gc-action-icon-size, 20px); flex: 0 0 var(--gc-action-icon-size, 20px); align-items: center; justify-content: center; }
.cosmic-button[aria-busy='true'] { opacity: 1; cursor: wait; }
</style>
