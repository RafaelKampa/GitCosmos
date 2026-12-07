<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicDialogFooter from '../../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { CatalogApiService } from '../../../core/catalog/catalog-api.service';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { ApiError } from '../../../core/api/api-error';

const props = withDefaults(defineProps<{ repositoryId: number; workspaceId?: number; name: string }>(), { workspaceId: 0 });
const emit = defineEmits<{ close: []; removed: [] }>();
const i18n = useLanguageStore(); const explorer = useExplorerStore(); const loading = useLoadingStore();
const route = useRoute(); const router = useRouter(); const controller = new AbortController();
const api = new CatalogApiService(() => i18n.language, i18n.t);
const busy = ref(false); const error = ref('');
const affectedWorkspaces = computed(() => {
  const repository = explorer.index.repositories.find(item => item.id === props.repositoryId);
  return explorer.index.workspaces.filter(workspace => repository?.workspaceIds.includes(workspace.id));
});
const blocked = computed(() => !busy.value && loading.repositoryBusy(props.repositoryId));
function close() { if (!busy.value) emit('close'); }
async function remove() {
  if (busy.value || blocked.value) return;
  busy.value = true; error.value = '';
  try {
    const response = await api.removeRepository(props.repositoryId, controller.signal);
    if (controller.signal.aborted) return;
    if (response.result !== props.repositoryId) throw new ApiError(i18n.t('explorerActionError'));
    explorer.index = { ...explorer.index, repositories: explorer.index.repositories.filter(item => item.id !== props.repositoryId) };
    await explorer.refresh();
    if (controller.signal.aborted) return;
    const redirect = Number(route.params.repositoryId) === props.repositoryId;
    const destination = props.workspaceId ? '/workspaces/' + props.workspaceId : '/repositories';
    emit('removed');
    if (redirect) void router.push(destination);
  } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerActionError'); }
  finally { if (!controller.signal.aborted) busy.value = false; }
}
onUnmounted(() => controller.abort());
useLoadingScope(() => busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <CosmicDialog visible icon="warning" :header="i18n.t('repositoryRemoveSystem')" :closable="!busy" :close-on-escape="!busy" @update:visible="close">
    <strong class="repository-remove-name">{{ name }}</strong>
    <p>{{ i18n.t('repositoryRemoveSystemConfirm') }}</p>
    <section v-if="affectedWorkspaces.length" class="repository-remove-workspaces" :aria-label="i18n.t('repositoryAffectedWorkspaces')">
      <h3>{{ i18n.t('repositoryAffectedWorkspaces') }}</h3>
      <ul><li v-for="workspace in affectedWorkspaces" :key="workspace.id">{{ workspace.name }}</li></ul>
    </section>
    <p v-if="blocked" role="status">{{ i18n.t('loadingConflict') }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template #footer><CosmicDialogFooter>
      <CosmicButton severity="secondary" cosmic-icon="close" :label="i18n.t('editCancel')" :disabled="busy" @click="close" />
      <CosmicButton class="repository-remove-confirm" severity="danger" cosmic-icon="delete" :label="i18n.t('repositoryRemoveSystemAction')" :disabled="busy || blocked" :loading="busy" @click="remove" />
    </CosmicDialogFooter></template>
  </CosmicDialog>
</template>
<style scoped>
.repository-remove-name { overflow-wrap:anywhere; }
.repository-remove-workspaces { margin-block:.75rem; padding:.75rem; border:1px solid var(--gc-border); border-radius:.65rem; background:var(--gc-surface); }
.repository-remove-workspaces h3 { margin:0 0 .4rem; font-size:.95rem; }
.repository-remove-workspaces ul { margin:0; padding-left:1.25rem; max-height:12rem; overflow-y:auto; }
.repository-remove-workspaces li { overflow-wrap:anywhere; }
</style>
