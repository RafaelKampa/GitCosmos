<script setup lang="ts">
import NavigationTabActions from '../navigation-tabs/NavigationTabActions.vue';
import CosmicProgressSpinner from '../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import CosmicLoadingStatus from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../shared/composables/use-loading-scope';
import { onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import ContextPopup from '../../shared/components/context-popup/ContextPopup.vue';
import ExplorerColorPicker from '../../shared/components/explorer-color-picker/ExplorerColorPicker.vue';
import WorkspaceActionDialog from '../../features/workspaces/workspace-action-dialog/WorkspaceActionDialog.vue';
import { WorkspaceApiService } from '../../core/workspaces/workspace-api.service';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../core/i18n/language.store';
import { ApiError } from '../../core/api/api-error';
const props = defineProps<{ workspaceId: number; name: string; x: number; y: number; tabPath?:string }>(); const emit = defineEmits<{ close: []; expand: [open: boolean] }>(); const explorer = useExplorerStore(); const preferences = useExplorerPreferences(); const i18n = useLanguageStore(); const router = useRouter();
const api = new WorkspaceApiService(() => i18n.language, i18n.t); const rename = ref(false); const busy = ref(false); const error = ref(''); const controller = new AbortController();
function expand(open: boolean) { for (const item of explorer.index.repositories.filter(repo => repo.workspaceIds.includes(props.workspaceId))) preferences.expandedRepositories[`/workspaces/${props.workspaceId}/repositories/${item.id}`] = open; emit('expand', open); emit('close'); }
function open() { void router.push('/workspaces/' + props.workspaceId); emit('close'); }
function close() { if (!busy.value) emit('close'); }
async function save(name: string) { if (busy.value) return; busy.value = true; error.value = ''; try { const result = await api.updateWorkspace({ id: props.workspaceId, name }, controller.signal); if (controller.signal.aborted) return; if (!result.result) throw new Error(); await explorer.refresh(); if (!controller.signal.aborted) emit('close'); } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerActionError'); } finally { if (!controller.signal.aborted) busy.value = false; } }
onUnmounted(() => controller.abort());
useLoadingScope(() => busy.value, { label: 'loadingOperation' });
</script>
<template><ContextPopup v-if="!rename" :x="x" :y="y" :label="name" @close="close">
<CosmicLoadingStatus :active="busy" compact /><button role="menuitem" @click="open">{{ i18n.t('workspaceOpen') }}</button><button role="menuitem" @click="rename = true">{{ i18n.t('renameWorkspace') }}</button><hr /><button role="menuitem" @click="expand(true)">{{ i18n.t('workspaceExpandAll') }}</button><button role="menuitem" @click="expand(false)">{{ i18n.t('workspaceCollapseAll') }}</button><hr /><ExplorerColorPicker :item-key="'workspace:' + workspaceId" /><NavigationTabActions v-if="tabPath" :path="tabPath" @close="close" /></ContextPopup><WorkspaceActionDialog v-else :workspace="{ id: workspaceId, name, createdAt: '', repositoryCount: 0 }" mode="rename" :busy="busy" :error="error" @rename="save" @cancel="close" /></template>
