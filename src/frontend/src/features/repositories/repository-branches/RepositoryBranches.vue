<script setup lang="ts">
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import ContextPopup from '../../../shared/components/context-popup/ContextPopup.vue';
import RemoteEditDialog from './RemoteEditDialog.vue';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import BranchIcon from '../../../shared/components/branch-icon/BranchIcon.vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { ApiError } from '../../../core/api/api-error';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { RepositoryChangesApiService } from '../../../core/repositories/repository-changes-api.service';
import type { BranchOperation, BranchItem, BranchResources, LocalGitBranches } from '../../../core/repositories/models/repository-branch.model';
import BranchContextMenu from './BranchContextMenu.vue';
import BranchActionDialog from './BranchActionDialog.vue';
import { useGitGroups } from '../../../core/preferences/git-groups.store';
import { sameSnapshot } from '../../../shared/utils/same-snapshot';
const props = withDefaults(defineProps<{ repositoryId: number; workspaceId: number; remoteMode?: boolean; search?: string }>(), { remoteMode: false, search: '' });
const i18n = useLanguageStore(); const preferences = useExplorerPreferences(); const router = useRouter();
const groupPreferences = useGitGroups();
const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
const changesApi = new RepositoryChangesApiService(() => i18n.language, i18n.t);
const snapshot = ref<LocalGitBranches | null>(null); const resources = ref<BranchResources>({ currentBranch: '', operationState: '', remotes: [], branches: [] });
const loading = ref(true); const busy = ref(false); const error = ref(''); const success = ref(''); const selected = ref('');
const remoteContext = ref<{name: string; x: number; y: number} | null>(null); const editingRemote = ref('');
function remoteMenu(event: MouseEvent | KeyboardEvent, name: string) { if (busy.value) return; if (event instanceof KeyboardEvent && event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); event.stopPropagation(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); remoteContext.value = { name, x: event instanceof MouseEvent ? event.clientX : rect.left, y: event instanceof MouseEvent ? event.clientY : rect.bottom }; }
function editRemote(name: string) { remoteContext.value = null; editingRemote.value = name; }
const action = ref<{ branch: BranchItem; operation: BranchOperation; checkoutPrompt?: boolean } | null>(null);
let branchClickTimer: ReturnType<typeof setTimeout> | undefined;
let readController: AbortController | undefined; let resourceController: AbortController | undefined;
let navigationController: AbortController | undefined;
const currentBranch = computed(() => snapshot.value && !snapshot.value.isDetached ? snapshot.value.currentBranch : resources.value.currentBranch || snapshot.value?.currentBranch || '');
const items = computed<BranchItem[]>(() => props.remoteMode ? resources.value.branches.map(branch => ({ name: branch.name, sha: branch.sha, upstream: null, isCurrent: false, isCheckedOut: false, isRemote: true, remote: branch.remote, sourceBranch: branch.branch }))
  : (snapshot.value?.branches || []).map(branch => {
    const tracking = [...resources.value.remotes].sort((a, b) => b.length - a.length).find(name => branch.upstream?.startsWith('refs/remotes/' + name + '/'));
    return { ...branch, isRemote: false, remote: tracking || '', sourceBranch: tracking ? branch.upstream!.slice(('refs/remotes/' + tracking + '/').length) : branch.name };
  }));
const visible = computed(() => groupPreferences.order(items.value.filter(branch => (branch.name + ' ' + branch.sha + ' ' + (branch.upstream ?? '')).toLocaleLowerCase().includes(props.search.trim().toLocaleLowerCase())), props.repositoryId, props.remoteMode ? 'remotes' : 'branches', branch => branch.name, branch => (props.remoteMode ? 'refs/remotes/' : 'refs/heads/') + branch.name, i18n.language));
const groups = computed(() => props.remoteMode ? groupPreferences.order(resources.value.remotes.filter(name => !props.search.trim() || name.toLocaleLowerCase().includes(props.search.trim().toLocaleLowerCase()) || visible.value.some(branch => branch.remote === name)), props.repositoryId, 'remotes', name => name, name => 'remote:' + name, i18n.language) : ['']);
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
async function loadResources() {
  resourceController?.abort(); const current = new AbortController(); resourceController = current;
  error.value = '';
  try {
    const response = await api.getResources(props.repositoryId, props.workspaceId, current.signal);
    if (current.signal.aborted) return false;
    if (!response.result) throw new ApiError(i18n.t('branchError'));
    if (!sameSnapshot(resources.value, response.result)) resources.value = response.result; return true;
  } catch (cause: unknown) { if (!current.signal.aborted) error.value = failure(cause); return false; }
}
async function load(background = false) {
  if (background && loading.value) return;
  readController?.abort(); const current = new AbortController(); readController = current; if (!background) loading.value = true; error.value = '';
  try {
    if (props.remoteMode) await loadResources();
    else {
      const response = await api.getBranches(props.repositoryId, props.workspaceId, current.signal);
      if (!current.signal.aborted) { if (!response.result) throw new ApiError(i18n.t('branchError')); if (!sameSnapshot(snapshot.value, response.result)) snapshot.value = response.result; }
    }
  } catch (cause: unknown) { if (!current.signal.aborted) { error.value = failure(cause); if (!background) snapshot.value = null; } }
  finally { if (!current.signal.aborted) loading.value = false; }
}
function openHistory(branch: BranchItem) {
  if (!branch.isRemote) groupPreferences.stale[props.repositoryId] = [];
  groupPreferences.markUsed(props.repositoryId, (branch.isRemote ? 'refs/remotes/' : 'refs/heads/') + branch.name); if (branch.isRemote) groupPreferences.markUsed(props.repositoryId, 'remote:' + branch.remote);
  selected.value = branch.name;
  preferences.historyNavigation[props.repositoryId] = { branch: branch.name, sha: branch.sha, revision: (preferences.historyNavigation[props.repositoryId]?.revision || 0) + 1 };
  preferences.repositoryTabs[props.repositoryId] = 'history';
  void router.push(props.workspaceId ? `/workspaces/${props.workspaceId}/repositories/${props.repositoryId}` : `/repositories/${props.repositoryId}`);
}
function scheduleHistory(branch: BranchItem) { if (branchClickTimer) clearTimeout(branchClickTimer); branchClickTimer = setTimeout(() => { branchClickTimer = undefined; openHistory(branch); }, 240); }
async function checkoutBranch(branch: BranchItem) {
  if (branchClickTimer) clearTimeout(branchClickTimer); branchClickTimer = undefined;
  if (busy.value || branch.isCurrent || branch.isCheckedOut) return;
  const operation: BranchOperation = branch.isRemote ? 'checkoutRemote' : 'checkout';
  const current = new AbortController(); navigationController?.abort(); navigationController = current;
  try {
    const response = await changesApi.getChanges(props.workspaceId, props.repositoryId, current.signal);
    if (current.signal.aborted) return;
    if (!response.result) throw new ApiError(i18n.t('changesError'));
    if (response.result.status.changedFiles > 0) action.value = { branch, operation, checkoutPrompt: true };
    else await choose(branch, operation);
  } catch (cause) { if (!current.signal.aborted) error.value = failure(cause); }
}
async function choose(branch: BranchItem, operation: BranchOperation | 'copy') {
  if (busy.value) return;
  navigationController?.abort();
  if (operation === 'remoteEdit') { editRemote(branch.remote); return; }
  if (operation === 'copy') {
    const current = new AbortController(); navigationController = current; busy.value = true;
    try { await navigator.clipboard.writeText(branch.name); if (!current.signal.aborted) success.value = i18n.t('branchCopied'); }
    catch { if (!current.signal.aborted) error.value = i18n.t('branchCopyError'); }
    finally { if (navigationController === current) busy.value = false; }
    return;
  }
  if (!await loadResources()) return;
  action.value = { branch: items.value.find(item => item.name === branch.name && item.isRemote === branch.isRemote) || branch, operation };
}
function invalidate() { preferences.repositoryVersions[props.repositoryId] = (preferences.repositoryVersions[props.repositoryId] || 0) + 1; void loadResources(); }
async function changed(message: string) {
  const completed = action.value; navigationController?.abort();
  success.value = message; action.value = null; busy.value = false; invalidate();
  if (!completed || !['checkout', 'checkoutRemote'].includes(completed.operation)) return;
  const current = new AbortController(); navigationController = current;
  try {
    const response = await changesApi.getChanges(props.workspaceId, props.repositoryId, current.signal);
    if (!current.signal.aborted) { if (!response.result) throw new ApiError(i18n.t('changesError')); if (response.result.status.changedFiles === 0) openHistory(completed.branch); }
  } catch (cause) { if (!current.signal.aborted) error.value = failure(cause); }
}
function close() { action.value = null; busy.value = false; }
function repositoryAction(operation: BranchOperation) {
  const fallback = { name: currentBranch.value || resources.value.remotes[0] || 'repository', sha: '', upstream: null, isCurrent: false, isCheckedOut: false, isRemote: false, remote: resources.value.remotes[0] || '', sourceBranch: '' };
  const branch = items.value.find(item => !item.isRemote && item.name === currentBranch.value) || items.value[0] || fallback;
  void choose(branch, operation);
}
function reset() { navigationController?.abort(); resourceController?.abort(); action.value = null; busy.value = false; selected.value = ''; success.value = ''; snapshot.value = null; resources.value = { currentBranch: '', operationState: '', remotes: [], branches: [] }; void load(); }
onMounted(() => load());
watch([() => props.repositoryId, () => props.workspaceId, () => props.remoteMode, () => i18n.language], reset);
watch([() => props.repositoryId, () => props.workspaceId, () => props.remoteMode], () => { remoteContext.value = null; editingRemote.value = ''; });
watch(() => preferences.repositoryVersions[props.repositoryId], () => { void load(); if (!props.remoteMode) void loadResources(); });
watch(() => preferences.resourceVersions[props.repositoryId], () => { void load(); if (!props.remoteMode) void loadResources(); });
watch(() => useExplorerStore().localVersions[props.repositoryId], () => load(true));
onUnmounted(() => { readController?.abort(); resourceController?.abort(); navigationController?.abort(); if (branchClickTimer) clearTimeout(branchClickTimer); });
useLoadingScope(() => loading.value || busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <section class="local-branches" :aria-label="i18n.t(remoteMode ? 'repositoryRemotesTab' : 'repositoryBranchesTab')" :aria-busy="loading || busy">
<CosmicLoadingStatus :active="busy" compact />
    <p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('branchLoading') }}</p><div v-if="error"><p role="alert">{{ error }}</p><button class="branch-retry" @click="load()">{{ i18n.t('diffRetry') }}</button></div><p v-if="success" role="status">{{ success }}</p>
    <template v-if="!loading">
      <p v-if="snapshot && !snapshot.hasCommits">{{ i18n.t('branchNoCommits') }}: {{ snapshot.currentBranch }}</p>
      <p v-if="snapshot?.isDetached">{{ i18n.t('gitDetached') }}</p>
      <div v-for="group in groups" :key="group" class="remote-branch-group"><h4 v-if="group" tabindex="0" aria-haspopup="menu" @contextmenu="remoteMenu($event, group)" @keydown="remoteMenu($event, group)">{{ group }}</h4><ul class="local-branch-list">
        <li v-for="branch in visible.filter(item => !remoteMode || item.remote === group)" :key="branch.name" :class="{ 'stale-branch-selected': !remoteMode && groupPreferences.stale[repositoryId]?.includes(branch.name) }">
          <BranchContextMenu v-slot="{ opened, menuId }" :branch="branch" :current-branch="currentBranch" :disabled="busy" @open="loadResources" @select="choose(branch, $event)">
            <div class="branch-row"><button class="branch-select" :class="{ current: branch.isCurrent }" :title="branch.name + '\n' + branch.sha" :disabled="busy" :aria-pressed="selected === branch.name || !!(!remoteMode && groupPreferences.stale[repositoryId]?.includes(branch.name))" aria-haspopup="menu" :aria-expanded="opened" :aria-controls="opened ? menuId : undefined" aria-keyshortcuts="Shift+F10" @click="scheduleHistory(branch)" @dblclick.prevent="checkoutBranch(branch)"><BranchIcon /><span class="branch-name"><MaterialIcon v-if="branch.isCurrent" class="current-mark" name="check" />{{ branch.isRemote ? branch.sourceBranch : branch.name }}</span><span v-if="branch.ahead || branch.behind" class="branch-tracking"><span v-if="branch.ahead" :title="i18n.t('aheadMetric')"><MaterialIcon name="arrow_upward" />{{ branch.ahead }}</span><span v-if="branch.behind" :title="i18n.t('behindMetric')"><MaterialIcon name="arrow_downward" />{{ branch.behind }}</span></span><span v-if="branch.isCurrent" class="branch-meta">({{ i18n.t('branchCurrent') }})</span></button></div>
            <small v-if="branch.upstream" class="branch-meta" :title="branch.upstream"><MaterialIcon name="subdirectory_arrow_right" /> {{ branch.upstream.replace(/^refs\/remotes\//, '') }}</small><small v-if="branch.isCheckedOut && !branch.isCurrent" class="branch-meta">{{ i18n.t('branchOtherWorktree') }}</small>
          </BranchContextMenu>
        </li>
      </ul></div>
      <p v-if="!visible.length">{{ i18n.t('branchNoResults') }}</p>
      <div v-if="['merge', 'rebase', 'cherry-pick', 'revert'].includes(resources.operationState)" class="branch-recovery"><p>{{ i18n.t('branchPending') }}: {{ resources.operationState }}</p><button type="button" :disabled="busy" @click="repositoryAction('continue')">{{ i18n.t('branchContinue') }}</button><button type="button" :disabled="busy" @click="repositoryAction('abort')">{{ i18n.t('branchAbort') }}</button></div>
    </template>
    <ContextPopup v-if="remoteContext" :x="remoteContext.x" :y="remoteContext.y" :label="remoteContext.name" @close="remoteContext = null"><button role="menuitem" @click="editRemote(remoteContext.name)">{{ i18n.t('remoteEdit') }}</button><button role="menuitem" @click="action = { operation: 'remoteDelete', branch: { name: remoteContext.name, sha: '', upstream: null, isCurrent: false, isCheckedOut: false, isRemote: false, remote: remoteContext.name, sourceBranch: '' } }; remoteContext = null">{{ i18n.t('remoteDelete') }}</button></ContextPopup>
    <RemoteEditDialog v-if="editingRemote" :key="repositoryId + '/' + workspaceId + '/' + editingRemote" :repository-id="repositoryId" :workspace-id="workspaceId" :remote="editingRemote" @busy="busy = $event" @close="editingRemote = ''; busy = false" @changed="success = $event; invalidate()" @uncertain="invalidate" />
    <BranchActionDialog v-if="action" :repository-id="repositoryId" :workspace-id="workspaceId" :branch="action.branch" :operation="action.operation" :resources="resources" :checkout-prompt="action.checkoutPrompt" @busy="busy = $event" @close="close" @changed="changed" @uncertain="invalidate" />
  </section>
</template>
<style scoped>
.local-branches { padding: .3rem .2rem .5rem var(--gc-tree-indent); font-size: .75rem; overflow-wrap: anywhere; }
.local-branches .local-branch-list { list-style: none; padding-left: var(--gc-tree-indent); margin: .4rem 0; border-left: 1px solid var(--gc-divider); }
.local-branch-list li { margin-bottom: .3rem; }
.branch-row { display: flex; min-width: 0; align-items: center; }
button { background: var(--gc-surface); color: var(--gc-text); border: 1px solid var(--gc-border); border-radius: .3rem; padding: .3rem .4rem; text-align: left; }
.branch-select { flex: 1; min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; column-gap: .3rem; border-color: transparent; background: transparent; }
.branch-tracking { display: inline-flex; align-items: center; gap: .3rem; white-space: nowrap; color: var(--gc-text-muted); }.branch-tracking > span { display: inline-flex; align-items: center; gap: .1rem; }
.branch-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.current-mark { color: var(--gc-primary); margin-right: .2rem; }
.branch-select > .branch-meta { grid-column: 2; padding-left: 0; }
.branch-select[aria-pressed='true'] { background: var(--gc-selection-bg); border-color: var(--gc-violet); }
.current { font-weight: 650; }
.branch-meta { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: .5rem; color: var(--gc-text-muted); }
.branch-recovery { display: flex; flex-wrap: wrap; gap: .3rem; }
.branch-recovery p { flex-basis: 100%; }
.remote-branch-group h4 { margin: .7rem 0 .2rem; color: var(--gc-text-muted); }
</style>
