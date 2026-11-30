<script setup lang="ts">
import { computed, ref } from 'vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicDialogFooter from '../../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import CosmicDialogWarning from '../../../shared/components/cosmic-dialog/CosmicDialogWarning.vue';
import CosmicRepositoryList from '../../../shared/components/cosmic-dialog/CosmicRepositoryList.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
const props = defineProps<{ operation: 'fetch' | 'pull' | 'push' | 'checkout'; repositories: readonly { id: number; name: string; localPath?: string }[]; initialSelection?: readonly number[] }>();
const emit = defineEmits<{ close: [] }>();
const i18n = useLanguageStore(); const selected = ref([...(props.initialSelection ?? [])]); const branch = ref('');
const titles = { fetch: 'cosmicBatchFetch', pull: 'cosmicBatchPull', push: 'cosmicBatchPush', checkout: 'cosmicBatchCheckout' } as const;
const title = computed(() => i18n.t(titles[props.operation]));
// Presentation prepared for milestone 6. No mutation service is called here.
</script>
<template><CosmicDialog visible :header="title" :icon="operation === 'checkout' ? 'branch' : operation" :size="840" @update:visible="emit('close')"><CosmicRepositoryList v-model="selected" :items="repositories" :label="i18n.t('cosmicBatchRepositories')" /><label v-if="operation === 'checkout'">{{ i18n.t('cosmicTargetBranch') }}<input v-model="branch" maxlength="255" /></label><p v-if="operation === 'pull'">Fast-forward only</p><CosmicDialogWarning>{{ i18n.t('cosmicBatchUnavailable') }}</CosmicDialogWarning><template #footer><CosmicDialogFooter><button type="button" @click="emit('close')">{{ i18n.t('editCancel') }}</button><button type="button" class="primary" disabled :title="i18n.t('cosmicBatchUnavailable')">{{ title }}</button></CosmicDialogFooter></template></CosmicDialog></template>
