<script setup lang="ts">
import CosmicProgressSpinner from './CosmicProgressSpinner.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import type { TranslationKey } from '../../../core/i18n/language.store';
withDefaults(defineProps<{ active: boolean; label?: TranslationKey; compact?: boolean }>(), { label: 'loadingOperation', compact: false });
const i18n = useLanguageStore();
</script>
<template><div v-if="active" :class="compact ? 'cosmic-loading-inline' : 'cosmic-loading-section'" role="status" aria-live="polite" aria-busy="true"><CosmicProgressSpinner :variant="compact ? 'ring' : 'planet'" :size="compact ? 'sm' : 'lg'" /><span>{{ i18n.t(label) }}</span></div></template>
