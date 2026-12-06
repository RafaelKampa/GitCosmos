<script setup lang="ts">
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { onMounted, onUnmounted, ref } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import ContextPopup from '../../../shared/components/context-popup/ContextPopup.vue';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
import CommitComparison from './CommitComparison.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import type { BranchOperation, CommitActionContext, BranchItem } from '../../../core/repositories/models/repository-branch.model';
import type { GitCommit } from '../../../core/repositories/models/repository-history.model';
import { ApiError } from '../../../core/api/api-error';
import { branchActionLabels } from '../repository-branches/branch-action-labels';
const props = defineProps<{ repositoryId: number; workspaceId: number; commit: GitCommit; x: number; y: number; apply?: boolean }>(); const emit = defineEmits<{ close: [] }>(); const i18n = useLanguageStore(); const actions = useRepositoryActions(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t); const controller = new AbortController();
const stashReference = props.commit.stashReference?.split(',')[0]?.trim() || null;
const context = ref<CommitActionContext | null>(stashReference ? { sha: props.commit.sha, head: '', currentBranch: '', isAncestor: false, parents: [], stashReference, subject: props.commit.subject } : null); const loading = ref(!stashReference); const error = ref(''); const operation = ref<BranchOperation | null>(props.apply && stashReference ? 'stashApply' : null); const busy = ref(false); const comparison = ref(false); const status = ref('');
const target: BranchItem = { name: props.commit.sha, sha: props.commit.sha, upstream: stashReference, isCurrent: false, isCheckedOut: false, isRemote: false, remote: '', sourceBranch: '' };
let contextRequest: Promise<void> | undefined;
async function load() { if (stashReference || contextRequest) return contextRequest; contextRequest = (async () => { loading.value = true; error.value = ''; try { const result = await api.getCommitContext(props.repositoryId, props.workspaceId, props.commit.sha, controller.signal); if (controller.signal.aborted) return; if (!result.result) throw new Error(); context.value = { ...result.result, subject: props.commit.subject }; } catch (cause) { if (!controller.signal.aborted) { error.value = cause instanceof ApiError ? cause.message : i18n.t('historyError'); contextRequest = undefined; } } finally { if (!controller.signal.aborted) loading.value = false; } })(); return contextRequest; }
function close() { if (!busy.value) emit('close'); }
function closeAction() { busy.value = false; emit('close'); }
async function choose(value: BranchOperation) { if (busy.value) return; await load(); if (!controller.signal.aborted && context.value) operation.value = value; }
async function copy(info: boolean) { if (busy.value) return; busy.value = true; try {  await navigator.clipboard.writeText(info ? [props.commit.sha, props.commit.subject, props.commit.author + ' <' + props.commit.email + '>', props.commit.authoredAt, props.commit.message].join('\n') : props.commit.sha); busy.value = false; if (!controller.signal.aborted) close(); } catch { if (!controller.signal.aborted) error.value = i18n.t('branchCopyError'); } finally { busy.value = false; } }
async function patch() { if (busy.value) return; busy.value = true; error.value = ''; let url: string | undefined; try { const result = await api.getPatch(props.repositoryId, props.workspaceId, props.commit.sha, false, '', controller.signal); if (controller.signal.aborted) return; if (typeof result.result !== 'string') throw new Error(); url = URL.createObjectURL(new Blob([result.result], { type: 'text/x-patch;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = props.commit.sha.slice(0, 12) + '.patch'; document.body.appendChild(link); link.click(); link.remove(); emit('close'); } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('historyError'); } finally { if (url) URL.revokeObjectURL(url); if (!controller.signal.aborted) busy.value = false; } }
function changed(message: string) { status.value = message; actions.invalidate(props.repositoryId); void actions.refreshLocal(props.repositoryId); emit('close'); }
onMounted(load); onUnmounted(() => controller.abort());
useLoadingScope(() => busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
<CosmicLoadingStatus :active="busy" compact />
  <BranchActionDialog v-if="operation && context" :repository-id="repositoryId" :workspace-id="workspaceId" :branch="target" :operation="operation" :context="context" :resources="{ currentBranch: context.currentBranch, operationState: '', remotes: [], branches: [] }" @busy="busy = $event" @changed="changed" @uncertain="actions.invalidate(repositoryId)" @close="closeAction" />
  <CommitComparison v-else-if="comparison" :repository-id="repositoryId" :workspace-id="workspaceId" :sha="commit.sha" @close="close" />
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" icon="stashes" v-else-if="apply" visible modal :header="i18n.t('stashApplyTitle')" class="workspace-action-dialog" @update:visible="close"><p v-if="error" role="alert">{{ error }}</p><p v-else>{{ i18n.t('branchLoading') }}</p><button @click="close">{{ i18n.t('editCancel') }}</button></Dialog>
  <ContextPopup v-else :x="x" :y="y" :label="commit.subject" @close="close"><p v-if="loading" class="context-loading" role="status"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('branchLoading') }}</p><p v-if="error" role="alert">{{ error }} <button @click="load">{{ i18n.t('diffRetry') }}</button></p>
    <template v-if="commit.stashReference || context?.stashReference"><button role="menuitem" :disabled="busy" @click="choose('stashApply')">{{ i18n.t('stashApply') }}</button><button role="menuitem" :disabled="busy" @click="choose('stashRename')">{{ i18n.t('repositoryRename') }}</button><button role="menuitem" :disabled="busy" @click="patch">{{ i18n.t('commitSavePatch') }}</button><hr /><button role="menuitem" :disabled="busy" @click="choose('stashDelete')">{{ i18n.t('stashDelete') }}</button></template>
    <template v-else><button v-for="value in ['commitCreate', 'commitTag'] as const" :key="value" role="menuitem" :disabled="busy" @click="choose(value)">{{ i18n.t(branchActionLabels[value]) }}</button><hr />
      <details v-if="context?.isAncestor" class="commit-rebase-submenu"><summary>{{ i18n.t('commitInteractiveRebase') }}</summary><button v-for="value in ['commitInteractiveRebase', 'commitReword', 'commitEdit', 'commitSquash', 'commitFixup', 'commitDrop'] as const" :key="value" role="menuitem" :disabled="busy || value === 'commitSquash' && !context.parents.length || value === 'commitFixup' && !context.parents.length" @click="choose(value)">{{ i18n.t(branchActionLabels[value]) }}</button></details>
      <template v-else><button v-for="value in ['commitRebase', 'commitInteractiveRebase'] as const" :key="value" role="menuitem" :disabled="busy || !!context && !context.currentBranch" @click="choose(value)">{{ i18n.t(branchActionLabels[value]) }}</button></template>
      <button v-for="value in ['commitReset', 'commitCheckout', 'commitCherryPick', 'commitRevert'] as const" :key="value" role="menuitem" :disabled="busy" @click="choose(value)">{{ i18n.t(branchActionLabels[value]) }}</button><button role="menuitem" :disabled="busy" @click="patch">{{ i18n.t('commitSavePatch') }}</button><hr /><button role="menuitem" :disabled="busy" @click="comparison = true">{{ i18n.t('commitCompare') }}</button><hr /><button role="menuitem" @click="copy(false)">{{ i18n.t('commitCopySha') }}</button><button role="menuitem" @click="copy(true)">{{ i18n.t('commitCopyInfo') }}</button>
    </template>
  </ContextPopup>
</template>
<style scoped>.commit-rebase-submenu summary { padding: .45rem .6rem; cursor: pointer; }.commit-rebase-submenu button { display: block; width: 100%; padding: .45rem .7rem .45rem 1.2rem; border: 0; background: transparent; color: var(--gc-text); text-align: left; }.commit-rebase-submenu button:hover { background: var(--gc-selection-bg); }</style>
