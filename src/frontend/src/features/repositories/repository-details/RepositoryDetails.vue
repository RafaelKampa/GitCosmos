<script setup lang="ts">
import {providePreferenceContext} from '../../../shared/composables/use-context-preferences';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import { RepositoryChangesApiService } from '../../../core/repositories/repository-changes-api.service';
import type { RepositoryChanges, DiffSelection, FileDiff } from '../../../core/repositories/models/repository-changes.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import FileChangesList from '../file-changes-list/FileChangesList.vue';
import LineStaging from '../line-staging/LineStaging.vue';
import LocalFileMenu from '../local-file-menu/LocalFileMenu.vue';
import type { LocalFileContext } from '../../../core/repositories/models/local-files.model';
import RepositoryHistory from '../repository-history/RepositoryHistory.vue';
import RepositoryToolbar from '../repository-toolbar/RepositoryToolbar.vue';
import ConflictResolver from '../conflict-resolver/ConflictResolver.vue';
import RepositoryRecovery from '../repository-recovery/RepositoryRecovery.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import RepositoryCommitForm from '../repository-commit-form/RepositoryCommitForm.vue';
import ResizeHandle from '../../../shared/components/resize-handle/ResizeHandle.vue';
import { useWorkspaceLayout } from '../../../core/preferences/workspace-layout.store';
import { usePanelLayout } from '../../../core/preferences/panel-layout.store';
import type { MoveFilesRequest, RepositoryEditResult } from '../../../core/repositories/models/repository-edit.model';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import { sameSnapshot } from '../../../shared/utils/same-snapshot';
import GitContextSettingsDialog from '../../profiles/profile-context-settings/GitContextSettingsDialog.vue';
import settingsIcon from '../../../shared/assets/icons/actions/git-settings-cosmic-violet.svg';
import statisticsIcon from '../../../shared/assets/icons/actions/git-statistics-cosmic-violet.svg';

const props = defineProps<{ workspaceId: number; repositoryId: number; embedded?: boolean; selectedFile?: DiffSelection }>();
providePreferenceContext(props);
const emit = defineEmits<{ busy: [value: boolean]; filesChanged: [value: RepositoryChanges] }>();
const appearance = useExplorerAppearance();
const i18n = useLanguageStore();
const api = new RepositoryChangesApiService(() => i18n.language, i18n.t);
const repository = ref<RepositoryChanges | null>(null);
const selection = ref<DiffSelection | null>(null);
const diff = ref<FileDiff | null>(null);
const preferences = useExplorerPreferences();
const layout = usePanelLayout();
const workspaceLayout=useWorkspaceLayout();
const changesHeight=computed({get:()=>props.embedded?workspaceLayout.get(`workspace:${props.workspaceId}:repository:${props.repositoryId}:diff`,60,20,85):layout.sizes.changesHeight,set:value=>{if(props.embedded)workspaceLayout.set(`workspace:${props.workspaceId}:repository:${props.repositoryId}:diff`,value,20,85);else layout.sizes.changesHeight=value;}});
const explorer = useExplorerStore();
const conflictedSelection = computed(() => repository.value?.files.some(file => file.path === selection.value?.path && file.isConflicted) || false);
const tab = computed({ get: () => props.embedded || preferences.repositoryTabs[props.repositoryId] === 'changes' ? 'changes' : 'history', set: (value: string) => { preferences.repositoryTabs[props.repositoryId] = value; } });
const tabs = { history: 'repositoryHistoryTab', changes: 'repositoryChangesTab' } as const;
const loading = ref(true); const diffLoading = ref(false);
const toolbarBusy = ref(false); const operationBusy = ref(false); const lineBusy = ref(false); const menuBusy = ref(false); const fileContext = ref<LocalFileContext | null>(null); const menuRevision = ref(0); const refreshingEdit = ref(false); const editing = computed(() => toolbarBusy.value || operationBusy.value || lineBusy.value || menuBusy.value || refreshingEdit.value);
watch([editing,fileContext], ([busy,menu]) => emit('busy',busy||!!menu));
function openFileMenu(value: LocalFileContext) { fileContext.value = value; menuRevision.value++; }
const editMessage = ref(''); const editWarning = ref(''); const savedCommit = ref('');
const commitForm = ref<InstanceType<typeof RepositoryCommitForm>>();
const error = ref(''); const diffError = ref('');
const settingsOpen = ref(false);
let listRequest: AbortController | undefined;
let diffRequest: AbortController | undefined;
let loadedContext = '';
function message(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('changesError'); }
const pendingMove = ref<MoveFilesRequest>();
function move(value: MoveFilesRequest) { if(commitForm.value)void commitForm.value.move(value);else pendingMove.value=value; }
watch(commitForm,form=>{if(form&&pendingMove.value){const value=pendingMove.value;pendingMove.value=undefined;void form.move(value);}});
defineExpose({move,openFileMenu});
async function resolvedConflict() {
  await edited({ operation: 'stage', head: '', committed: false, pushAttempted: false, pushSucceeded: false, warning: null }, i18n.t('conflictResolved'));
  void explorer.refreshStatus();
}
async function stagedLines() {
  await edited({ operation: 'stage', head: '', committed: false, pushAttempted: false, pushSucceeded: false, warning: null }, i18n.t('localCompleted'));
  void explorer.refreshStatus();
}
async function edited(result: RepositoryEditResult, text: string) {
  if (result.committed) savedCommit.value = result.head;
  editMessage.value = text; editWarning.value = result.warning ?? ''; refreshingEdit.value = true;
  listRequest?.abort(); diffRequest?.abort(); selection.value = null; diff.value = null; diffError.value = ''; diffLoading.value = false;
  const current = new AbortController(); listRequest = current;
  try {
    const response = await api.getChanges(props.workspaceId, props.repositoryId, current.signal);
    if (!current.signal.aborted) {
      if (!response.result) throw new ApiError(i18n.t('changesError'));
      repository.value = response.result;
      emit('filesChanged',response.result);
    }
  } catch (cause: unknown) { if (!current.signal.aborted) editWarning.value = message(cause); }
  finally { if (listRequest === current) refreshingEdit.value = false; }
}
async function load() {
  pendingLocalRefresh = false;
  operationBusy.value = false; lineBusy.value = false; menuBusy.value = false; fileContext.value = null; refreshingEdit.value = false;
  editMessage.value = ''; editWarning.value = ''; savedCommit.value = '';
  listRequest?.abort(); diffRequest?.abort();
  const current = new AbortController(); listRequest = current;
  loading.value = true; diffLoading.value = false; error.value = ''; diffError.value = '';
  const context = props.workspaceId + ':' + props.repositoryId;
  if (loadedContext !== context) { repository.value = null; loadedContext = context; }
  selection.value = null; diff.value = null;
  try {
    const response = await api.getChanges(props.workspaceId, props.repositoryId, current.signal);
    if (!current.signal.aborted) {
      if (!response.result) throw new ApiError(i18n.t('changesError'));
      repository.value = response.result;
    }
    if (!current.signal.aborted && props.embedded && props.selectedFile) void select(props.selectedFile);
  } catch (cause: unknown) { if (!current.signal.aborted) error.value = message(cause); }
  finally { if (!current.signal.aborted) loading.value = false; }
}
async function select(value: DiffSelection) {
  diffRequest?.abort();
  const current = new AbortController(); diffRequest = current;
  selection.value = value; diff.value = null; diffError.value = ''; diffLoading.value = true;
  if (conflictedSelection.value) { diffLoading.value = false; return; }
  try {
    const response = await api.getDiff(props.workspaceId, props.repositoryId, value, current.signal);
    if (!current.signal.aborted) {
      if (!response.result) throw new ApiError(i18n.t('changesError'));
      diff.value = response.result;
    }
  } catch (cause: unknown) { if (!current.signal.aborted) diffError.value = message(cause); }
  finally { if (!current.signal.aborted) diffLoading.value = false; }
}
onMounted(load);
watch(() => props.selectedFile, value => { if (value && repository.value) void select(value); });
let pendingLocalRefresh = false;
async function refreshLocalView() {
  if (editing.value || loading.value || fileContext.value || !repository.value) { pendingLocalRefresh = true; return; }
  pendingLocalRefresh = false; listRequest?.abort(); const current = new AbortController(); listRequest = current;
  let expectedSelection: DiffSelection | undefined;
  try {
    const response = await api.getChanges(props.workspaceId, props.repositoryId, current.signal);
    if (current.signal.aborted) return;
    if (!response.result) throw new ApiError(i18n.t('changesError'));
    if (editing.value || fileContext.value) { pendingLocalRefresh = true; return; }
    if (!sameSnapshot(repository.value, response.result)) repository.value = response.result;
    if (selection.value && !response.result.files.some(file => file.path === selection.value!.path)) { diffRequest?.abort(); selection.value = null; diff.value = null; diffLoading.value = false; }
    const selected = selection.value;
    if (selected && diff.value && !conflictedSelection.value && !diffLoading.value) {
      expectedSelection = selected;
      const result = await api.getDiff(props.workspaceId, props.repositoryId, selected, current.signal);
      if (current.signal.aborted || selection.value !== selected) return;
      if (editing.value || fileContext.value) { pendingLocalRefresh = true; return; }
      if (!result.result) throw new ApiError(i18n.t('changesError'));
      if (!sameSnapshot(diff.value, result.result)) diff.value = result.result;
    }
  } catch (cause) { if (!current.signal.aborted && (!expectedSelection || selection.value === expectedSelection)) editWarning.value = message(cause); }
}
watch(() => explorer.localVersions[props.repositoryId], refreshLocalView);
watch([editing, loading, fileContext], ([busy, fetching, menu]) => { if (!busy && !fetching && !menu && pendingLocalRefresh) void refreshLocalView(); });
watch([() => props.workspaceId, () => props.repositoryId, () => i18n.language], load);
watch(() => preferences.repositoryVersions[props.repositoryId], load);
watch(() => preferences.resourceVersions[props.repositoryId], () => { if (loading.value || !repository.value) void load(); else void edited({ operation: 'stage', head: '', committed: false, pushAttempted: false, pushSucceeded: false, warning: null }, ''); });
onUnmounted(() => { listRequest?.abort(); diffRequest?.abort(); emit('busy',false); });
useLoadingScope(() => loading.value, { blocking: true, label: 'changesLoading' });
useLoadingScope(() => diffLoading.value || refreshingEdit.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>

<template>
  <section class="repository-details" :class="{ 'repository-details--embedded': embedded }" :aria-busy="loading">
<CosmicLoadingStatus :active="refreshingEdit" compact />
    <div class="repository-page-top"><RouterLink :to="workspaceId ? '/workspaces/' + workspaceId : '/repositories'">{{ i18n.t('changesBack') }}</RouterLink><div class="context-page-actions"><RouterLink class="statistics-link" :to="workspaceId ? `/workspaces/${workspaceId}/repositories/${repositoryId}/statistics` : `/repositories/${repositoryId}/statistics`" :title="i18n.t('s10Title')" :aria-label="i18n.t('s10Title')"><img :src="statisticsIcon" alt="" aria-hidden="true" /></RouterLink><button type="button" class="context-settings-trigger" :title="i18n.t('repositorySettings')" :aria-label="i18n.t('repositorySettings')" :disabled="loading || !repository" @click="settingsOpen = true"><img :src="settingsIcon" alt="" aria-hidden="true" /></button></div></div>
    <div class="repository-heading">
      <div>
        <h1>{{ repository ? appearance.name(repositoryId, repository.name) : i18n.t('changesTitle') }}</h1>
        <template v-if="repository">
          <code class="repository-path">{{ repository.localPath }}</code>
          <p>{{ i18n.t('gitBranch') }}: <strong>{{ repository.status.isDetached ? i18n.t('gitDetached') : repository.status.branch }}</strong>
            <span v-if="!repository.status.hasCommits"> · {{ i18n.t('gitNoCommits') }}</span></p>
        </template>
      </div>
<RepositoryToolbar :ahead="repository?.status.ahead" :behind="repository?.status.behind" v-if="!embedded" :repository-id="repositoryId" :workspace-id="workspaceId" :disabled="loading || !repository || editing" @busy="toolbarBusy = $event" />
    </div>
    <p v-if="editWarning" class="edit-warning" role="alert">{{ editWarning }}</p><p v-else-if="editMessage" role="status">{{ editMessage }}</p>
    <p v-if="savedCommit" class="saved-commit" role="status">{{ i18n.t('a9_savedCommit') }} <code>{{ savedCommit }}</code></p>
    <p v-if="loading && !repository" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('changesLoading') }}</p>
    <div v-else-if="error"><p role="alert">{{ error }}</p><button class="page-error-retry" @click="load">{{ i18n.t('diffRetry') }}</button></div>
    <template v-else-if="repository">
      <dl class="repository-metrics"><div class="metric-tile ahead"><dt>{{ i18n.t('gitChangedFiles') }}</dt><dd>{{ repository.status.changedFiles }}</dd></div><div class="metric-tile ahead"><dt>{{ i18n.t('aheadMetric') }}</dt><dd>{{ repository.status.ahead ?? '—' }}</dd></div><div class="metric-tile behind"><dt>{{ i18n.t('behindMetric') }}</dt><dd>{{ repository.status.behind ?? '—' }}</dd></div></dl>
      <nav class="repository-tabs" :aria-label="i18n.t('repositorySections')"><button v-for="(label, key) in tabs" :key="key" type="button" :disabled="editing" :aria-pressed="tab === key" @click="tab = key">{{ i18n.t(label) }}</button></nav>
      <RepositoryHistory v-if="tab === 'history'" :workspace-id="workspaceId" :repository-id="repositoryId" />
      <template v-else>
      <RepositoryRecovery :repository-id="repositoryId" :workspace-id="workspaceId" :conflict-count="repository.status.conflicted" :disabled="editing" @busy="operationBusy = $event" @changed="load" />
      <div class="repository-workbench" :style="{ '--changes-width': layout.sizes.changesWidth + '%', '--changes-height': layout.sizes.changesHeight ? layout.sizes.changesHeight + 'px' : '100dvh', '--embedded-diff-height': changesHeight+'%' }">
        <FileChangesList :files="repository.files" :selected="selection" :disabled="editing" @select="select" @move="move" @context="openFileMenu" />
        <ResizeHandle v-model="layout.sizes.changesWidth" class="changes-width-resize" axis="x" percent :min="20" :max="70" :label="i18n.t('resizeChangesWidth')" />
        <section class="file-diff-panel" :aria-busy="diffLoading" :aria-label="i18n.t('changesDiff')">
          <div v-if="selection" class="file-diff-heading">
            <h2>{{ selection.path }}</h2>
            <span>{{ i18n.t(selection.area === 'staged' ? 'changesStaged' : 'changesWorking') }}</span>
          </div>
          <ConflictResolver v-if="conflictedSelection && selection" :repository-id="repositoryId" :workspace-id="workspaceId" :path="selection.path" @busy="operationBusy = $event" @resolved="resolvedConflict" />
          <p v-else-if="diffLoading" class="diff-feedback cosmic-loading-section" role="status"><CosmicProgressSpinner variant="planet" size="md" />{{ i18n.t('diffLoading') }}</p>
          <div v-else-if="diffError" class="diff-feedback">
            <p role="alert">{{ diffError }}</p>
            <Button cosmic-icon="fetch" :label="i18n.t('diffRetry')" @click="select(selection!)" />
          </div>
          <LineStaging v-else-if="diff" :disabled="operationBusy || menuBusy || refreshingEdit" :repository-id="repositoryId" :workspace-id="workspaceId" :diff="diff" @busy="lineBusy = $event" @changed="stagedLines" />
          <p v-else-if="repository.files.length === 0" class="repository-clean" role="status">{{ i18n.t('changesClean') }}</p>
          <p v-else class="diff-feedback">{{ i18n.t('diffSelectFile') }}</p>
        </section>
        <ResizeHandle v-model="changesHeight" class="changes-height-resize" axis="y" :percent="embedded" :min="embedded?20:200" :max="embedded?85:2400" :label="i18n.t('resizeChangesHeight')" />
        <div class="repository-commit-panel">
          <RepositoryCommitForm ref="commitForm" :disabled="editing" :repository-id="repositoryId" :workspace-id="workspaceId" :files="repository.files" :has-commits="repository.status.hasCommits" @busy="operationBusy = $event" @changed="edited" />
        </div>
      </div>
      </template>
    </template>
    <LocalFileMenu v-if="fileContext" :key="menuRevision" :repository-id="repositoryId" :workspace-id="workspaceId" :context="fileContext" :untracked="fileContext.paths.every(path => repository?.files.some(file => file.path === path && file.isUntracked))" @close="fileContext = null" @busy="menuBusy = $event" @move="move" @changed="stagedLines" />
    <GitContextSettingsDialog v-if="settingsOpen && repository" :visible="settingsOpen" kind="repository" :repository-id="repositoryId" :workspace-id="workspaceId" :context-name="appearance.name(repositoryId,repository.name)" @close="settingsOpen = false" />
  </section>
</template>

<style scoped>
.repository-details--embedded > .repository-page-top, .repository-details--embedded > .repository-heading, .repository-details--embedded > .repository-metrics, .repository-details--embedded > .repository-tabs { display:none; }
.repository-details--embedded { display:flex; flex-direction:column; height:100%; min-height:0; overflow:hidden; }
.repository-details--embedded .repository-workbench { display:flex; flex-direction:column; flex:1; min-height:0; gap:.5rem; }
.repository-details--embedded .repository-workbench > .file-changes-list, .repository-details--embedded .repository-workbench > .changes-width-resize { display:none; }
.repository-details--embedded .file-diff-panel { flex:0 0 var(--embedded-diff-height); min-height:0; max-height:none; }
.repository-details--embedded .repository-commit-panel { flex:1; min-height:0; overflow:auto; }
.repository-heading { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-block: 1rem; }
.repository-page-top { display:flex; justify-content:space-between; align-items:center; gap:1rem; padding-bottom:1rem; }.context-page-actions { display:flex; align-items:center; gap:.5rem; margin-left:auto; flex-shrink:0; }
.context-settings-trigger, .statistics-link { display:inline-flex; align-items:center; justify-content:center; width:2.5rem; height:2.5rem; border:1px solid var(--gc-border); border-radius:.45rem; background:var(--gc-surface); cursor:pointer; }
.context-settings-trigger img, .statistics-link img { width:1.5rem; height:1.5rem; }
.context-settings-trigger:hover:not(:disabled), .statistics-link:hover { background:var(--gc-surface-raised); }
.context-settings-trigger:disabled { opacity:.55; cursor:default; }
.repository-heading h1 { margin: .5rem 0; overflow-wrap: anywhere; font-size: clamp(1.5rem, 2vw, 2rem); line-height: 1.2; }
.repository-path { color: var(--gc-text-muted); overflow-wrap: anywhere; }
.saved-commit code { overflow-wrap: anywhere; }
.repository-workbench { display: grid; grid-template-columns: minmax(0, var(--changes-width)) 8px minmax(0, 1fr); grid-template-rows: var(--changes-height) 8px auto; }
.changes-height-resize { grid-column: 1 / -1; }
.repository-commit-panel { grid-column: 1 / -1; min-width: 0; border: 1px solid var(--gc-border); border-radius: .5rem; }
.repository-commit-panel :deep(.repository-commit-form) { border-top: 0; }
.file-diff-panel :deep(.diff-viewer) { flex: 1; min-height: 0; max-height: none; }
.edit-warning { color: var(--gc-warning); }
.file-diff-panel { min-width: 0; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--gc-border); border-radius: .5rem; overflow: auto; background: var(--gc-surface); }
.file-diff-heading { flex-shrink: 0; padding: 1rem; border-bottom: 1px solid var(--gc-border); }
.file-diff-heading h2 { font-size: 1rem; overflow-wrap: anywhere; margin-bottom: .5rem; }
.file-diff-heading span { color: var(--gc-text-muted); font-size: .85rem; }
.diff-feedback { padding: 1rem; }
.repository-clean { padding: 1rem; color: var(--gc-success); background: var(--gc-success-bg); border-radius: .5rem; }
@media (max-width: 800px) { .repository-workbench { grid-template-columns: minmax(0, 1fr); grid-template-rows: var(--changes-height) var(--changes-height) 8px auto; } .changes-width-resize { display: none; } }
.statistics-link:focus-visible { outline:2px solid var(--gc-violet); outline-offset:2px; }</style>
