<script setup lang="ts">
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import ContextPopup from '../../../shared/components/context-popup/ContextPopup.vue';
import BranchCommandPreview from '../repository-branches/BranchCommandPreview.vue';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
import RepositoryConsoleDialog from '../repository-console/RepositoryConsoleDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { RepositoryConsoleApiService } from '../../../core/repositories/repository-console-api.service';
import { CatalogApiService } from '../../../core/catalog/catalog-api.service';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import type { BranchOperation, BranchItem, BranchResources, CommitActionContext, RepositoryBranchPlan, RepositoryBranchRequest } from '../../../core/repositories/models/repository-branch.model';
const props = defineProps<{ repositoryId: number; workspaceId: number; kind: 'tags' | 'submodules'; item: { name: string; sha: string }; x: number; y: number }>();
const emit = defineEmits<{ close: []; changed: [] }>(); const i18n = useLanguageStore(); const router = useRouter(); const explorer = useExplorerStore(); const preferences = useExplorerPreferences(); const actions = useRepositoryActions();
const api = new RepositoryBranchApiService(() => i18n.language, i18n.t); const desktop = new RepositoryConsoleApiService(() => i18n.language, i18n.t); const catalog = new CatalogApiService(() => i18n.language, i18n.t); const controller = new AbortController();
const loading = ref(true); const busy = ref(false); const error = ref(''); const mode = ref(''); const destination = ref(''); const recursive = ref(false); const initialize = ref(true); const fromRemote = ref(false); const remote = ref(''); const editorAvailable = ref(false);
const info = ref<RepositoryBranchPlan | null>(null); const context = ref<CommitActionContext>(); const resources = ref<BranchResources>({ currentBranch: '', operationState: '', remotes: [], branches: [] });
const branchDialog = ref<{ operation: BranchOperation; branch: BranchItem } | null>(null);
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('resourceError'); }
function close() { if (!busy.value) emit('close'); }
function target(name = props.item.sha): BranchItem { return { name, sha: props.item.sha, upstream: null, isCurrent: false, isCheckedOut: false, isRemote: false, remote: '', sourceBranch: '' }; }
const request = computed<RepositoryBranchRequest>(() => ({ repositoryId: props.repositoryId, workspaceId: props.workspaceId, name: props.item.name, newName: '', operation: mode.value as BranchOperation, remote: remote.value, destination: destination.value.trim(), fetchNested: mode.value === 'submoduleUpdate' && recursive.value, ...(mode.value === 'submoduleUpdate' ? { initializeSubmodules: initialize.value, submoduleRemote: fromRemote.value } : {}) }));
async function load() {
  loading.value = true; error.value = '';
  try {
    const [available, details] = await Promise.all([api.getResources(props.repositoryId, props.workspaceId, controller.signal), api.prepare({ repositoryId: props.repositoryId, workspaceId: props.workspaceId, name: props.item.name, newName: '', operation: props.kind === 'tags' ? 'tagDetails' : 'submoduleDetails' }, controller.signal)]);
    if (controller.signal.aborted) return; if (!available.result || !details.result) throw new Error(); resources.value = available.result; info.value = details.result; remote.value = available.result.remotes[0] ?? '';
    if (props.kind === 'tags') { const result = await api.getCommitContext(props.repositoryId, props.workspaceId, props.item.sha, controller.signal); if (!controller.signal.aborted) context.value = result.result ?? undefined; }
    else { try { const tools = await desktop.tools(props.repositoryId, props.workspaceId, controller.signal, props.item.name, true); if (!controller.signal.aborted) editorAvailable.value = tools.result?.some(tool => tool.id === 'vscode') ?? false; } catch { /* Show installed editor availability without hiding other actions. */ } }
  } catch (cause) { if (!controller.signal.aborted) error.value = failure(cause); }
  finally { if (!controller.signal.aborted) loading.value = false; }
}
function choose(operation: BranchOperation) {
  if (loading.value || busy.value) return;
  if (['tagPush', 'tagDelete', 'submoduleUpdate', 'submoduleMove', 'submoduleDelete'].includes(operation)) { mode.value = operation; return; }
  branchDialog.value = { operation, branch: ['merge', 'rebase', 'interactiveRebase'].includes(operation) ? target('refs/tags/' + props.item.name) : operation === 'addSubmodule' ? target(resources.value.currentBranch || 'repository') : target() };
}
function changed() { actions.invalidate(props.repositoryId); emit('changed'); emit('close'); }
async function execute() {
  if (busy.value) return; busy.value = true; error.value = ''; let executing = false;
  try { const value = { ...request.value }; const plan = await api.prepare(value, controller.signal); if (controller.signal.aborted) return; if (!plan.result) throw new Error(); executing = true; const result = await api.execute(value, plan.result.token, controller.signal); if (!controller.signal.aborted) { if (!result.result) throw new Error(); changed(); } }
  catch (cause) { if (!controller.signal.aborted) { error.value = failure(cause); if (executing) actions.invalidate(props.repositoryId); } }
  finally { if (!controller.signal.aborted) busy.value = false; }
}
async function copy(full: boolean) { if (busy.value) return; busy.value = true; try {  const value = full ? info.value?.target : props.item.name; if (!value) throw new Error(); await navigator.clipboard.writeText(value); busy.value = false; if (!controller.signal.aborted) close(); } catch { if (!controller.signal.aborted) error.value = i18n.t('branchCopyError'); } finally { busy.value = false; } }
async function openChild(history = false) {
  if (busy.value || !info.value?.target) return; busy.value = true; error.value = '';
  try {
    const path = info.value.target; const added = await catalog.addRepository(path, controller.signal); if (controller.signal.aborted) return; if (!added.result || added.result.items.some(item => item.status === 'failed')) throw new Error();
    await explorer.refresh(); if (controller.signal.aborted) return; const normalize = (path: string) => path.replace(/\\/g, '/').replace(/\/$/, '').toLocaleLowerCase();
    const child = explorer.index.repositories.find(item => normalize(item.localPath) === normalize(path)); if (!child) throw new Error(); preferences.repositoryTabs[child.id] = 'history';
    if (history) preferences.historyFilters[child.id] = { branch: '', search: '' }; await router.push('/repositories/' + child.id); emit('close');
  } catch (cause) { if (!controller.signal.aborted) error.value = failure(cause); }
  finally { if (!controller.signal.aborted) busy.value = false; }
}
async function launch(editor: boolean) {
  if (busy.value) return; busy.value = true; error.value = '';
  try { const result = editor ? await desktop.open({ repositoryId: props.repositoryId, workspaceId: props.workspaceId, tool: 'vscode', submodulePath: props.item.name }, controller.signal) : await desktop.reveal(props.repositoryId, props.workspaceId, controller.signal, props.item.name); if (!controller.signal.aborted) { if (result.result !== true) throw new Error(); emit('close'); } }
  catch (cause) { if (!controller.signal.aborted) error.value = failure(cause); }
  finally { if (!controller.signal.aborted) busy.value = false; }
}
onMounted(load); onUnmounted(() => controller.abort());
useLoadingScope(() => loading.value || busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <ContextPopup v-if="!mode && !branchDialog" :x="x" :y="y" :label="item.name" @close="close">
<CosmicLoadingStatus :active="busy && !mode" compact />
    <p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('branchLoading') }}</p>
    <template v-if="kind === 'tags'">
      <button role="menuitem" :disabled="loading || busy || !context" @click="choose('commitCheckout')">{{ i18n.t('commitCheckout') }}</button>
      <button role="menuitem" :disabled="loading || busy || !info" @click="mode = 'details'">{{ i18n.t('resourceTagDetails') }}</button>
      <button role="menuitem" :disabled="loading || busy || !resources.remotes.length" @click="choose('tagPush')">{{ i18n.t('resourceTagPush') }}…</button><hr />
      <button role="menuitem" :disabled="loading || busy || !resources.currentBranch" @click="choose('merge')">{{ i18n.t('branchMerge') }} · {{ resources.currentBranch }}</button>
      <button role="menuitem" :disabled="loading || busy || !resources.currentBranch" @click="choose('rebase')">{{ i18n.t('branchRebase') }} · {{ resources.currentBranch }}</button>
      <button role="menuitem" :disabled="loading || busy || !resources.currentBranch" @click="choose('interactiveRebase')">{{ i18n.t('branchInteractiveRebase') }} · {{ resources.currentBranch }}</button><hr />
      <button role="menuitem" :disabled="loading || busy || !context" @click="choose('commitCreate')">{{ i18n.t('branchCreate') }}</button>
      <button role="menuitem" :disabled="loading || busy || !context" @click="choose('commitTag')">{{ i18n.t('branchTag') }}</button><hr />
      <button role="menuitem" :disabled="loading || busy" @click="choose('tagDelete')">{{ i18n.t('resourceTagDelete') }}…</button>
      <button role="menuitem" :disabled="busy" @click="copy(false)">{{ i18n.t('resourceCopyTag') }}</button>
    </template>
    <template v-else>
      <button role="menuitem" :disabled="loading || busy || !info" @click="openChild()">{{ i18n.t('resourceOpen') }} '{{ item.name }}'…</button>
      <button role="menuitem" :disabled="loading || busy || !info" @click="mode = 'console'">{{ i18n.t('resourceConsole') }}</button>
      <button role="menuitem" :disabled="loading || busy || !info" @click="launch(false)">{{ i18n.t('resourceReveal') }}</button>
      <button role="menuitem" :disabled="loading || busy || !editorAvailable" @click="launch(true)">{{ i18n.t('resourceEditor') }}</button>
      <button role="menuitem" :disabled="loading || busy || !info" @click="openChild(true)">{{ i18n.t('resourceHistory') }}…</button><hr />
      <button role="menuitem" :disabled="loading || busy" @click="choose('submoduleUpdate')">{{ i18n.t('resourceUpdate') }} '{{ item.name }}'…</button>
      <button role="menuitem" :disabled="loading || busy" @click="choose('submoduleMove')">{{ i18n.t('resourceMove') }} '{{ item.name }}'…</button>
      <button role="menuitem" :disabled="loading || busy" @click="choose('submoduleDelete')">{{ i18n.t('resourceDelete') }} '{{ item.name }}'…</button><hr />
      <button role="menuitem" :disabled="loading || busy" @click="choose('addSubmodule')">{{ i18n.t('groupAddSubmodule') }}</button><hr />
      <button role="menuitem" :disabled="busy" @click="copy(false)">{{ i18n.t('resourceCopyPath') }}</button><button role="menuitem" :disabled="loading || busy || !info?.target" @click="copy(true)">{{ i18n.t('resourceCopyFullPath') }}</button>
    </template>
    <p v-if="error" role="alert">{{ error }} <button @click="load">{{ i18n.t('diffRetry') }}</button></p>
  </ContextPopup>
  <BranchActionDialog v-if="branchDialog" :repository-id="repositoryId" :workspace-id="workspaceId" :operation="branchDialog.operation" :branch="branchDialog.branch" :context="context" :resources="resources" @busy="busy = $event" @close="close" @changed="changed" @uncertain="actions.invalidate(repositoryId)" />
  <RepositoryConsoleDialog v-if="mode === 'console'" :repository-id="repositoryId" :workspace-id="workspaceId" :submodule-path="item.name" @close="close" />
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" :icon="mode.toLowerCase().includes('delete') ? 'warning' : kind === 'tags' ? 'tags' : 'submodules'" v-else-if="mode && !branchDialog" visible modal :header="item.name" :closable="!busy" :close-on-escape="!busy" class="workspace-action-dialog" @update:visible="close">
<CosmicLoadingStatus :active="busy" />
    <pre v-if="mode === 'details'" class="resource-details">{{ info?.details }}</pre>
    <form v-else @submit.prevent="execute">
      <label v-if="mode === 'tagPush'">{{ i18n.t('branchRemote') }}<select v-model="remote" class="resource-remote" :disabled="busy" required><option v-for="name in resources.remotes" :key="name" :value="name">{{ name }}</option></select></label>
      <label v-if="mode === 'submoduleMove'">{{ i18n.t('resourceDestination') }}<input v-model="destination" class="resource-destination" required :disabled="busy" /></label>
      <label v-if="mode === 'submoduleUpdate'"><input v-model="recursive" class="resource-recursive" type="checkbox" :disabled="busy" />{{ i18n.t('submoduleFetchNested') }}</label>
      <template v-if="mode === 'submoduleUpdate'"><label><input v-model="initialize" type="checkbox" :disabled="busy" />{{ i18n.t('cosmicInitMissing') }}</label><label><input v-model="fromRemote" type="checkbox" :disabled="busy" />{{ i18n.t('cosmicSubmoduleRemote') }}</label></template>
      <BranchCommandPreview :request="request" :disabled="busy" />
      <p v-if="mode === 'tagDelete'">{{ i18n.t('resourceTagDeleteHint') }}</p><p v-if="mode === 'submoduleDelete'">{{ i18n.t('resourceSubmoduleDeleteHint') }}</p>
      <button class="resource-submit" :class="{ 'danger-action': mode === 'tagDelete' || mode === 'submoduleDelete' }" type="submit" :disabled="busy || mode === 'tagPush' && !remote" :aria-busy="busy"><CosmicActionIndicator :loading="busy" :icon="mode === 'tagPush' ? 'push' : mode === 'submoduleUpdate' ? 'submodules' : mode === 'submoduleMove' ? 'move' : 'delete'" :on-primary="!['tagDelete', 'submoduleDelete'].includes(mode)" />{{ i18n.t(mode === 'tagPush' ? 'branchPush' : mode === 'tagDelete' ? 'resourceTagDelete' : mode === 'submoduleDelete' ? 'resourceDelete' : mode === 'submoduleMove' ? 'resourceMove' : 'resourceUpdate') }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p><button type="button" :disabled="busy" @click="close">{{ i18n.t('editCancel') }}</button>
  </Dialog>
</template>
<style scoped>
.resource-details { white-space: pre-wrap; overflow: auto; max-height: 60vh; }
form, label { display: grid; gap: .5rem; }
button { color: var(--gc-text); background: var(--gc-surface-raised); border: 1px solid var(--gc-border); border-radius: .3rem; padding: .4rem .6rem; }
[role='alert'] { color: var(--gc-danger); }
</style>
