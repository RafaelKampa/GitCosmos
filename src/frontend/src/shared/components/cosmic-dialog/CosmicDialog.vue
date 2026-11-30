<script setup lang="ts">
import { useId } from 'vue';
import Dialog from 'primevue/dialog';
import CosmicDialogHeader from './CosmicDialogHeader.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import type { CosmicIcon } from './cosmic-icons';
defineOptions({ inheritAttrs: false });
withDefaults(defineProps<{ visible: boolean; header: string; icon?: CosmicIcon; breadcrumb?: string; description?: string; extended?: boolean; size?: 400 | 520 | 640 | 720 | 840 | 1120; closable?: boolean; closeOnEscape?: boolean }>(), { icon: 'help', breadcrumb: 'GitCosmos', description: '', extended: false, size: 520, closable: true, closeOnEscape: undefined });
const emit = defineEmits<{ 'update:visible': [value: boolean] }>();
const titleId = useId(); const i18n = useLanguageStore();
</script>
<template>
  <Dialog v-bind="$attrs" :visible="visible" :header="header" modal :close-button-props="{ rounded: false, text: true, severity: 'secondary', 'aria-label': i18n.t('gitErrorClose') }" :draggable="false" :dismissable-mask="false" :closable="closable" :close-on-escape="closeOnEscape ?? closable" :aria-labelledby="titleId" class="cosmic-dialog" :class="{ 'cosmic-dialog-extended': extended }" :style="{ width: (extended ? 1120 : size) + 'px' }" @update:visible="emit('update:visible', $event)">
    <template #header><CosmicDialogHeader :title-id="titleId" :title="header" :icon="icon" :breadcrumb="breadcrumb" :description="description" :compact="extended" /></template>
    <slot />
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Dialog>
</template>
