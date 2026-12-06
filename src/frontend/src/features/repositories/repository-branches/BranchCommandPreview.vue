<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { onUnmounted, ref, watch } from 'vue';
import CosmicDialogCommand from '../../../shared/components/cosmic-dialog/CosmicDialogCommand.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import type { RepositoryBranchRequest } from '../../../core/repositories/models/repository-branch.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const props = defineProps<{ request: RepositoryBranchRequest; disabled?: boolean; plan?: string }>();
const i18n = useLanguageStore(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
const open = ref(false); const command = ref(''); const loading = ref(false); const error = ref(''); let controller: AbortController | undefined;
async function load() {
  controller?.abort(); command.value = ''; error.value = '';
  if (!open.value || props.disabled) { loading.value = false; return; }
  const signal = (controller = new AbortController()).signal; loading.value = true;
  try { const result = await api.prepare(props.request, signal); if (!signal.aborted) { if (!result.result) throw new Error(); command.value = [...(result.result.commands ?? []), ...(props.plan ? [props.plan] : [])].join('\n'); } }
  catch (cause) { if (!signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
  finally { if (!signal.aborted) loading.value = false; }
}
function toggle(value: boolean) { if (open.value === value) return; open.value = value; void load(); }
watch(() => [JSON.stringify(props.request), props.disabled, i18n.language], load);
onUnmounted(() => controller?.abort());
useLoadingScope(() => loading.value, { label: 'loadingOperation' });
</script>
<template><CosmicDialogCommand :command="command" available :expanded="open" :busy="disabled" @toggle="toggle"><p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('cosmicPlanLoading') }}</p><p v-else-if="error" role="alert">{{ error }}</p><p v-else-if="open && !command">{{ i18n.t('cosmicPlanEmpty') }}</p></CosmicDialogCommand></template>
