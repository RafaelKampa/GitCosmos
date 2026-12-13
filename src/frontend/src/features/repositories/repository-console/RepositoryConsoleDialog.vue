<script setup lang="ts">
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { onUnmounted, ref, watch } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { RepositoryConsoleApiService } from '../../../core/repositories/repository-console-api.service';
import type { RepositoryConsoleTool } from '../../../core/repositories/models/repository-console.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const props = defineProps<{ repositoryId: number; workspaceId: number; submodulePath?: string }>();
const emit = defineEmits<{ close: [] }>();
const i18n = useLanguageStore(); const api = new RepositoryConsoleApiService(() => i18n.language, i18n.t);
const tools = ref<RepositoryConsoleTool[]>([]); const selected = ref(''); const loading = ref(false); const opening = ref(false); const error = ref('');
let controller: AbortController | undefined;
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('consoleError'); }
async function load() {
  controller?.abort(); const current = new AbortController(); controller = current; tools.value = []; selected.value = ''; loading.value = true; opening.value = false; error.value = '';
  try { const response = await (props.submodulePath ? api.tools(props.repositoryId, props.workspaceId, current.signal, props.submodulePath) : api.tools(props.repositoryId, props.workspaceId, current.signal)); if (!current.signal.aborted) { if (!response.result) throw new Error(); tools.value = response.result; selected.value = response.result.find(tool=>tool.id===useApplicationSettings().resolve(props).defaultShell)?.id??response.result[0]?.id??''; } }
  catch (cause) { if (!current.signal.aborted) error.value = failure(cause); }
  finally { if (!current.signal.aborted) loading.value = false; }
}
async function open() {
  if (loading.value || opening.value || !tools.value.some(tool => tool.id === selected.value)) return;
  controller?.abort(); const current = new AbortController(); controller = current; opening.value = true; error.value = '';
  try { const response = await api.open({ repositoryId: props.repositoryId, workspaceId: props.workspaceId, tool: selected.value, ...(props.submodulePath ? { submodulePath: props.submodulePath } : {}) }, current.signal); if (!current.signal.aborted) { if (response.result !== true) throw new Error(); emit('close'); } }
  catch (cause) { if (!current.signal.aborted) error.value = failure(cause); }
  finally { if (!current.signal.aborted) opening.value = false; }
}
function close() { if (!opening.value) emit('close'); }
watch([() => props.repositoryId, () => props.workspaceId, () => props.submodulePath], load, { immediate: true });
watch(() => i18n.language, () => { if (!opening.value) void load(); });
onUnmounted(() => controller?.abort());
useLoadingScope(() => loading.value || opening.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" icon="console" visible modal class="workspace-action-dialog" :header="i18n.t('repositoryConsole')" :closable="!opening" :close-on-escape="!opening" @update:visible="close">
<CosmicLoadingStatus :active="opening" />
    <p>{{ i18n.t('consoleSelect') }}</p><p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('explorerLoading') }}</p>
    <p v-if="!loading && !error && !tools.length">{{ i18n.t('consoleEmpty') }}</p><p v-if="error" role="alert">{{ error }}</p>
    <form @submit.prevent="open"><select v-model="selected" :aria-label="i18n.t('repositoryConsole')" :disabled="loading || opening || !tools.length"><option v-for="tool in tools" :key="tool.id" :value="tool.id">{{ tool.name }}</option></select>
      <button v-if="error" type="button" class="console-retry" :disabled="opening" @click="load">{{ i18n.t('diffRetry') }}</button>
      <footer><button type="button" :disabled="opening" @click="close">{{ i18n.t('editCancel') }}</button><button class="console-open" type="submit" :disabled="loading || opening || !selected" :aria-busy="opening"><CosmicActionIndicator :loading="opening" icon="console" on-primary />{{ i18n.t('consoleOpen') }}</button></footer>
    </form>
  </Dialog>
</template>
<style scoped>
footer { display: flex; justify-content: flex-end; gap: .5rem; margin-top: .8rem; }
button { padding: .4rem .65rem; border: 1px solid var(--gc-border); border-radius: .3rem; background: var(--gc-surface-raised); color: var(--gc-text); }
[role='alert'] { color: var(--gc-danger); }
</style>
