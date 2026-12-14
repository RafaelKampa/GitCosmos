<script setup lang="ts">
import NavigationTabActions from '../navigation-tabs/NavigationTabActions.vue';
import CosmicActionIndicator from '../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../shared/composables/use-loading-scope';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import Dialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import ContextPopup from '../../shared/components/context-popup/ContextPopup.vue';
import ExplorerColorPicker from '../../shared/components/explorer-color-picker/ExplorerColorPicker.vue';
import RepositoryConsoleDialog from '../../features/repositories/repository-console/RepositoryConsoleDialog.vue';
import RepositoryRemoveDialog from '../../features/repositories/repository-remove-dialog/RepositoryRemoveDialog.vue';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useExplorerAppearance } from '../../core/preferences/explorer-appearance.store';
import { useLanguageStore } from '../../core/i18n/language.store';
import { WorkspaceRepositoryApiService } from '../../core/workspaces/workspace-repository-api.service';
import { RepositoryConsoleApiService } from '../../core/repositories/repository-console-api.service';
import { ApiError } from '../../core/api/api-error';
const props = defineProps<{ repositoryId: number; workspaceId: number; name: string; x: number; y: number; tabPath?:string }>(); const emit = defineEmits<{ close: [] }>();
const explorer = useExplorerStore(); const appearance = useExplorerAppearance(); const i18n = useLanguageStore(); const router = useRouter(); const route = useRoute();
const api = new WorkspaceRepositoryApiService(() => i18n.language, i18n.t); const desktop = new RepositoryConsoleApiService(() => i18n.language, i18n.t); const controller = new AbortController();
const mode = ref<'' | 'rename' | 'move' | 'remove' | 'all' | 'others' | 'console' | 'reveal' | 'unregister'>(''); const busy = ref(false); const error = ref(''); const name = ref(appearance.name(props.repositoryId, props.name)); const target = ref<number | null>(null);
const destinations = computed(() => explorer.index.workspaces.filter(item => item.id !== props.workspaceId));
const removed = ref<{ id: number; name: string }[]>([]);
watch(mode, value => {
  if (!['remove', 'all', 'others'].includes(value)) return;
  removed.value = explorer.index.repositories.filter(item => item.workspaceIds.includes(props.workspaceId) && (value === 'remove' ? item.id === props.repositoryId : value !== 'others' || item.id !== props.repositoryId)).map(item => ({ id: item.id, name: item.name }));
});
function close() { if (!busy.value) emit('close'); }
async function reveal() { mode.value = 'reveal'; busy.value = true; try { const result = await desktop.reveal(props.repositoryId, props.workspaceId, controller.signal); if (controller.signal.aborted) return; if (!result.result) throw new Error(); emit('close'); } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerActionError'); } finally { if (!controller.signal.aborted) busy.value = false; } }
async function confirm() {
  if (busy.value) return; error.value = '';
  if (mode.value === 'rename') { const value = name.value.trim(); if (!value || value.length > 100) return; appearance.names['repository:' + props.repositoryId] = value; close(); return; }
  busy.value = true;
  try {
    if (mode.value === 'move') {
      const repository = explorer.index.repositories.find(item => item.id === props.repositoryId); if (!repository || target.value === null || !destinations.value.some(item => item.id === target.value)) throw new Error();
      if (!repository.workspaceIds.includes(target.value)) { const added = await api.addRepository({ workspaceId: target.value, localPath: repository.localPath }, controller.signal); if (controller.signal.aborted) return; if (!added.result) throw new Error(); }
      if (props.workspaceId) { const result = await api.removeRepository(props.workspaceId, props.repositoryId, controller.signal); if (!result.result) throw new Error(); }
    } else { if (!props.workspaceId || !removed.value.length) throw new Error(); for (const item of removed.value) { if (controller.signal.aborted) return; const result = await api.removeRepository(props.workspaceId, item.id, controller.signal); if (!result.result) throw new Error(); } }
    if (controller.signal.aborted) return;
    if (props.workspaceId && (mode.value === 'move' ? route.path === `/workspaces/${props.workspaceId}/repositories/${props.repositoryId}` : removed.value.some(item => route.path === `/workspaces/${props.workspaceId}/repositories/${item.id}`))) void router.push('/workspaces/' + props.workspaceId);
    await explorer.refresh(); if (!controller.signal.aborted) emit('close');
  } catch (cause) { if (!controller.signal.aborted) { error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerActionError'); await explorer.refresh(); } }
  finally { if (!controller.signal.aborted) busy.value = false; }
}
onUnmounted(() => controller.abort());
useLoadingScope(() => busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <ContextPopup v-if="!mode" :x="x" :y="y" :label="name" @close="close">
<CosmicLoadingStatus :active="busy" compact />
    <button role="menuitem" :disabled="!workspaceId" @click="mode = 'remove'">{{ i18n.t('repositoryUnlink') }}</button><button role="menuitem" :disabled="!workspaceId" @click="mode = 'all'">{{ i18n.t('repositoryUnlinkAll') }}</button><button role="menuitem" :disabled="!workspaceId || explorer.index.repositories.filter(item => item.workspaceIds.includes(workspaceId)).length < 2" @click="mode = 'others'">{{ i18n.t('repositoryUnlinkOthers') }}</button><hr />
    <button role="menuitem" @click="mode = 'console'">{{ i18n.t('repositoryOpenConsole') }}</button><button role="menuitem" @click="reveal">{{ i18n.t('repositoryReveal') }}</button><button role="menuitem" @click="mode = 'rename'">{{ i18n.t('repositoryRename') }}</button><hr /><button role="menuitem" :disabled="!destinations.length" @click="mode = 'move'; target = destinations[0]!.id">{{ i18n.t('repositoryMove') }}</button><hr /><ExplorerColorPicker :item-key="'repository:' + repositoryId" />
    <hr /><button role="menuitem" @click="mode = 'unregister'">{{ i18n.t('repositoryRemoveSystem') }}</button>
  <NavigationTabActions v-if="tabPath" :path="tabPath" @close="close" /></ContextPopup>
  <RepositoryConsoleDialog v-else-if="mode === 'console'" :repository-id="repositoryId" :workspace-id="workspaceId" @close="close" />
  <RepositoryRemoveDialog v-else-if="mode === 'unregister'" :repository-id="repositoryId" :workspace-id="workspaceId" :name="name" @close="close" @removed="emit('close')" />
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" :icon="mode === 'rename' || mode === 'move' ? 'branch' : 'warning'" v-else visible modal :closable="!busy" :close-on-escape="!busy" :dismissable-mask="false" :header="i18n.t(mode === 'rename' ? 'repositoryRename' : mode === 'move' ? 'repositoryMove' : mode === 'reveal' ? 'repositoryReveal' : 'repositoryUnlink')" class="workspace-action-dialog" @update:visible="close">
    <form @submit.prevent="confirm"><strong>{{ name }}</strong><p v-if="error" role="alert">{{ error }}</p>
      <label v-if="mode === 'rename'">{{ i18n.t('repositoryDisplayName') }}<input v-model="name" class="repository-alias-input" required maxlength="100" :disabled="busy" /></label>
      <label v-else-if="mode === 'move'">{{ i18n.t('workspaces') }}<select v-model="target" class="repository-workspace-target" required :disabled="busy"><option v-for="workspace in destinations" :key="workspace.id" :value="workspace.id">{{ workspace.name }}</option></select></label>
      <template v-else-if="mode !== 'reveal'"><p>{{ i18n.t('repositoryUnlinkConfirm') }}</p><ul><li v-for="item in removed" :key="item.id">{{ appearance.name(item.id, item.name) }}</li></ul><p>{{ i18n.t('repositoryUnlinkHint') }}</p></template>
      <div class="workspace-dialog-actions"><button type="button" :disabled="busy" @click="close">{{ i18n.t('editCancel') }}</button><button v-if="mode !== 'reveal'" type="submit" class="repository-action-confirm" :class="{ 'danger-action': ['remove', 'all', 'others'].includes(mode) }" :disabled="busy" :aria-busy="busy"><CosmicActionIndicator :loading="busy" :icon="mode === 'rename' ? 'rename' : mode === 'move' ? 'move' : 'delete'" on-primary />{{ i18n.t(mode === 'rename' ? 'saveWorkspace' : 'branchConfirm') }}</button></div>
    </form>
  </Dialog>
</template>
