<script setup lang="ts">
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, onUnmounted, ref, watch } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicDialogCommand from '../../../shared/components/cosmic-dialog/CosmicDialogCommand.vue';
import { gitCommand } from '../../../shared/components/cosmic-dialog/git-command-preview';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import FileStatusBadge from '../../../shared/components/file-status-badge/FileStatusBadge.vue';
import { RepositoryChangesApiService } from '../../../core/repositories/repository-changes-api.service';
import { LocalFilesApiService } from '../../../core/repositories/local-files-api.service';
import type { GitFileChange, DiffArea } from '../../../core/repositories/models/repository-changes.model';
import type { LocalFilesRequest } from '../../../core/repositories/models/local-files.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { ApiError } from '../../../core/api/api-error';
const props = defineProps<{ repositoryId: number; workspaceId: number; initialPaths: readonly string[]; area: DiffArea; snapshot?: boolean }>();
const emit = defineEmits<{ close: []; busy: [value: boolean]; saved: []; uncertain: [] }>();
const i18n = useLanguageStore(); const preferences = useExplorerPreferences();
const changes = new RepositoryChangesApiService(() => i18n.language, i18n.t); const api = new LocalFilesApiService(() => i18n.language, i18n.t);
const files = ref<GitFileChange[]>([]); const selected = ref<string[]>([]); const message = ref(''); const loading = ref(false); const saving = ref(false); const error = ref(''); const uncertain = ref(false); const hasCommits = ref(false); const conflicted = ref(false); const statusKnown = ref(false);
let controller: AbortController | undefined; let loaded = false;
const includeUntracked = ref(false);
const paths = computed(() => props.snapshot ? files.value.filter(file => !file.isUntracked || includeUntracked.value).map(file => file.path) : selected.value);
const validMessage = computed(() => message.value.length <= 200 && !/[\u0000-\u001f\u007f-\u009f]/.test(message.value));
const canSave = computed(() => !loading.value && !saving.value && !uncertain.value && hasCommits.value && !conflicted.value && !files.value.some(file => file.isSubmodule || file.isConflicted) && paths.value.length > 0 && paths.value.length <= 500 && validMessage.value);
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('stashSaveError'); }
function invalidate() { preferences.stashVersions[props.repositoryId] = (preferences.stashVersions[props.repositoryId] ?? 0) + 1; }
async function load() {
  if (saving.value) return;
  controller?.abort(); const current = new AbortController(); controller = current; const selection = loaded ? [...selected.value] : [...props.initialPaths];
  loading.value = true; error.value = ''; uncertain.value = false; files.value = []; selected.value = selection; hasCommits.value = false; conflicted.value = false; statusKnown.value = false;
  try {
    const response = await changes.getChanges(props.workspaceId, props.repositoryId, current.signal);
    if (!current.signal.aborted) {
      if (!response.result) throw new Error();
      files.value = props.snapshot ? [...response.result.files] : response.result.files.filter(file => !file.isConflicted && !file.isSubmodule && !file.originalPath);
      selected.value = selection.filter(path => files.value.some(file => file.path === path)); hasCommits.value = response.result.status.hasCommits; conflicted.value = response.result.status.conflicted > 0; statusKnown.value = true; loaded = true;
    }
  } catch (cause) { if (!current.signal.aborted) error.value = failure(cause); }
  finally { if (!current.signal.aborted) loading.value = false; }
}
async function save() {
  if (!canSave.value) return;
  controller?.abort(); const current = new AbortController(); controller = current; saving.value = true; error.value = ''; emit('busy', true); let executing = false;
  const request: LocalFilesRequest = { repositoryId: props.repositoryId, workspaceId: props.workspaceId, paths: [...paths.value], area: props.area, action: props.snapshot ? 'snapshot' : 'stash', stashMessage: message.value.trim(), ...(props.snapshot ? { includeUntracked: includeUntracked.value } : {}) };
  try {
    const response = await api.prepare(request, current.signal); if (current.signal.aborted) return; if (!response.result) throw new Error();
    executing = true; const result = await api.execute({ ...request, token: response.result.token }, current.signal);
    if (!current.signal.aborted) { if (result.result !== true) throw new Error(); invalidate(); emit('saved'); }
  } catch (cause) {
    if (!current.signal.aborted) { error.value = failure(cause); if (executing) { uncertain.value = true; invalidate(); emit('uncertain'); } }
  } finally { if (!current.signal.aborted) { saving.value = false; emit('busy', false); } }
}
function close() { if (!saving.value) emit('close'); }
watch([() => props.repositoryId, () => props.workspaceId], () => { controller?.abort(); loaded = false; message.value = ''; includeUntracked.value = false; saving.value = false; emit('busy', false); void load(); });
watch(() => i18n.language, () => { if (!saving.value) void load(); });
void load();
onUnmounted(() => { controller?.abort(); emit('busy', false); });
useLoadingScope(() => loading.value || saving.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" icon="stashes" :size="640" visible modal :header="i18n.t(snapshot ? 'snapshotSave' : 'stashSaveTitle')" :closable="!saving" :close-on-escape="!saving" :dismissable-mask="false" class="workspace-action-dialog stash-save-dialog" @update:visible="close">
<CosmicLoadingStatus :active="saving" />
    <form class="stash-save-form" :aria-busy="loading || saving" @submit.prevent="save">
      <p>{{ i18n.t(snapshot ? 'snapshotDescription' : 'localStashWarning') }}</p>
      <div v-if="!snapshot" class="stash-selection-toolbar"><span>{{ selected.length }} / {{ files.length }}</span><button class="stash-select-all" type="button" :disabled="loading || saving || uncertain" @click="selected = files.map(file => file.path)">{{ i18n.t('linesAll') }}</button><button class="stash-clear" type="button" :disabled="loading || saving || uncertain" @click="selected = []">{{ i18n.t('linesClear') }}</button><button class="stash-refresh" type="button" :disabled="loading || saving" @click="load">{{ i18n.t('dashboardRefresh') }}</button></div>
      <p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('changesLoading') }}</p>
      <ul v-if="!snapshot" class="stash-candidate-files"><li v-for="file in files" :key="file.path"><label><input v-model="selected" type="checkbox" :value="file.path" :aria-label="file.path" :disabled="loading || saving || uncertain" /><FileStatusBadge :status="file.indexStatus !== '.' ? file.indexStatus : file.workTreeStatus" /><MaterialIcon name="description" /><span class="stash-file-path" :title="file.path">{{ file.path }}</span></label></li></ul>
      <p v-if="statusKnown && !files.length">{{ i18n.t('changesClean') }}</p><p v-if="statusKnown && !hasCommits">{{ i18n.t('stashNeedsCommit') }}</p><p v-if="conflicted || files.some(file => file.isConflicted || file.isSubmodule)">{{ i18n.t(snapshot ? 'snapshotUnsupported' : 'stashConflicts') }}</p><p v-if="paths.length > 500">{{ i18n.t('stashSelectionLimit') }}</p>
      <label class="stash-message-label">{{ i18n.t('stashMessage') }}<input v-model="message" class="stash-message" maxlength="200" :placeholder="i18n.t('stashMessage')" :disabled="saving || uncertain" autocomplete="off" /></label><p v-if="!validMessage" role="alert">{{ i18n.t('stashMessageInvalid') }}</p>
      <template v-if="snapshot"><label class="snapshot-include-label"><input v-model="includeUntracked" class="snapshot-include" type="checkbox" :disabled="loading || saving || uncertain" />{{ i18n.t('snapshotIncludeNew') }}</label><small>{{ i18n.t('snapshotIncludeHint') }}</small><button v-if="error || uncertain" class="snapshot-reload" type="button" :disabled="saving" @click="load">{{ i18n.t('dashboardRefresh') }}</button></template>
      <p v-if="error" role="alert">{{ error }}</p><p v-if="uncertain" role="alert">{{ i18n.t('linesUncertain') }}</p>
      <CosmicDialogCommand v-if="!snapshot && paths.length" :command="gitCommand(['--literal-pathspecs', 'stash', 'push', '--include-untracked', ...(message.trim() ? ['--message', message.trim()] : []), '--', ...paths])" />
      <footer><button type="submit" class="stash-save" :disabled="!canSave" :aria-busy="saving"><CosmicActionIndicator :loading="saving" icon="stashes" on-primary />{{ i18n.t(snapshot ? 'snapshotSave' : 'stashSaveTitle') }}</button><button type="button" class="stash-cancel" :disabled="saving" @click="close">{{ i18n.t('editCancel') }}</button></footer>
    </form>
  </Dialog>
</template>
<style scoped>
.stash-save-form { display: grid; gap: .65rem; }
.snapshot-include-label { display: flex; align-items: center; gap: .5rem; }
.snapshot-include { width: 1rem; height: 1rem; margin: 0; }
small { color: var(--gc-text-muted); }
.stash-selection-toolbar, footer { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
.stash-selection-toolbar > span { margin-right: auto; color: var(--gc-text-muted); }
.stash-candidate-files { margin: 0; padding: .4rem; list-style: none; min-width: 0; min-height: 10rem; max-height: 35vh; overflow-y: auto; overflow-x: hidden; border: 1px solid var(--gc-border); background: var(--gc-bg); color: var(--gc-text); }
.stash-candidate-files label { display: grid; grid-template-columns: 1rem max-content max-content minmax(0, 1fr); align-items: center; gap: .4rem; min-width: 0; min-height: 1.8rem; cursor: pointer; }
.stash-candidate-files input[type='checkbox'] { width: 1rem; height: 1rem; margin: 0; }
.stash-file-path { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: .85rem; }
.stash-message-label { display: grid; gap: .3rem; }
.stash-message { width: 100%; }
button { color: var(--gc-text); background: var(--gc-surface-raised); border: 1px solid var(--gc-border); padding: .4rem .65rem; border-radius: .3rem; }
footer { justify-content: flex-end; }
[role='alert'] { color: var(--gc-danger); }
</style>
