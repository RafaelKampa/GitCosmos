<script setup lang="ts">
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicDialogFooter from '../../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import BranchCommandPreview from './BranchCommandPreview.vue';
import OperationIdentity from '../../../shared/components/operation-identity/OperationIdentity.vue';
import BranchIcon from '../../../shared/components/branch-icon/BranchIcon.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import type { BranchItem, BranchResources, LocalGitBranch, RepositoryBranchRequest } from '../../../core/repositories/models/repository-branch.model';
const props = defineProps<{ repositoryId: number; workspaceId: number; branch: BranchItem; operation: 'push' | 'merge'; resources: BranchResources }>();
const emit = defineEmits<{ close: []; changed: [message: string]; uncertain: []; busy: [value: boolean] }>();
const i18n = useLanguageStore(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
const branches = ref<LocalGitBranch[]>([props.branch]); const selected = ref(props.resources.currentBranch || props.branch.name); const destination = ref('');
const pushAllTags = ref(false); const forcePush = ref(false); const mergeOption = ref<'default' | 'noFastForward' | 'fastForwardOnly' | 'squash'>(useApplicationSettings().resolve(props).noFastForward ? 'noFastForward' : 'default');
const busy = ref(false); const loading = ref(false); const error = ref(''); const canMerge = ref<boolean | null>(null);
let controller: AbortController | undefined; let discovery: AbortController | undefined;
const active = computed(() => busy.value || loading.value); watch(active, value => emit('busy', value));
const current = computed(() => branches.value.find(branch => branch.name === selected.value) ?? props.branch);
const targets = computed(() => {
  const defaults = props.resources.remotes.map(remote => { const prefix = 'refs/remotes/' + remote + '/'; const branch = current.value.upstream?.startsWith(prefix) ? current.value.upstream.slice(prefix.length) : current.value.name; return { remote, branch, value: JSON.stringify([remote, branch]), label: i18n.t('operationDefault') + ' (' + remote + '/' + branch + ')' }; });
  for (const branch of props.resources.branches) { const value = JSON.stringify([branch.remote, branch.branch]); if (!defaults.some(item => item.value === value)) defaults.push({ remote: branch.remote, branch: branch.branch, value, label: branch.name }); }
  return defaults;
});
function selectDefault() {
  const upstream = current.value.upstream ?? ''; const remote = [...props.resources.remotes].sort((a, b) => b.length - a.length).find(remote => upstream.startsWith('refs/remotes/' + remote + '/'));
  destination.value = remote ? JSON.stringify([remote, upstream.slice(('refs/remotes/' + remote + '/').length)]) : targets.value[0]?.value ?? '';
}
watch(selected, selectDefault);
function request(): RepositoryBranchRequest {
  const value: RepositoryBranchRequest = { repositoryId: props.repositoryId, workspaceId: props.workspaceId, operation: props.operation, name: props.operation === 'push' ? selected.value : props.branch.name, newName: '' };
  if (props.operation === 'merge') return { ...value, isRemote: props.branch.isRemote, remote: props.branch.remote, mergeOption: mergeOption.value };
  const [remote, remoteBranch] = JSON.parse(destination.value) as [string, string]; return { ...value, remote, remoteBranch, pushAllTags: pushAllTags.value, forcePush: forcePush.value };
}
async function load() {
  discovery?.abort(); const signal = (discovery = new AbortController()).signal; loading.value = true; canMerge.value = null;
  try {
    if (props.operation === 'push') { const response = await api.getBranches(props.repositoryId, props.workspaceId, signal); if (signal.aborted) return; if (!response.result) throw new Error(); branches.value = response.result.branches; selected.value = branches.value.find(branch => branch.isCurrent)?.name ?? branches.value.find(branch => branch.name === props.resources.currentBranch)?.name ?? props.branch.name; selectDefault(); }
    else { const response = await api.prepare(request(), signal); if (!signal.aborted) canMerge.value = response.result?.canMerge ?? null; }
  } catch (cause) { if (!signal.aborted && props.operation === 'push') error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
  finally { if (!signal.aborted) loading.value = false; }
}
async function submit() {
  if (active.value) return; busy.value = true; error.value = ''; const signal = (controller = new AbortController()).signal; let executing = false; let closeOnFailure = false;
  try {
    const value = request(); const response = await api.prepare(value, signal); if (signal.aborted) return; if (!response.result) throw new Error();
    executing = true; const result = await api.execute(value, response.result.token, signal); if (signal.aborted) return; if (!result.result) throw new Error();
    emit('changed', result.messages.join(' ')); emit('close');
  } catch (cause) { if (!signal.aborted) { error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); if (executing) { canMerge.value = null; emit('uncertain'); closeOnFailure = props.operation === 'merge' && cause instanceof ApiError && cause.errorCode === 'git_operation_failed'; } } }
  finally { if (!signal.aborted) { busy.value = false; if (closeOnFailure) emit('close'); } }
}
function close() { if (!busy.value) emit('close'); }
function reset() { controller?.abort(); discovery?.abort(); busy.value = false; error.value = ''; selected.value = props.resources.currentBranch || props.branch.name; branches.value = [props.branch]; forcePush.value = false; pushAllTags.value = false; mergeOption.value = useApplicationSettings().resolve(props).noFastForward?'noFastForward':'default'; selectDefault(); void load(); }
watch([() => props.repositoryId, () => props.workspaceId, () => props.branch.name, () => props.operation], reset);
onMounted(() => { selectDefault(); void load(); }); onUnmounted(() => { controller?.abort(); discovery?.abort(); emit('busy', false); });
useLoadingScope(() => busy.value || loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" :icon="operation === 'push' ? 'push' : 'merge'" visible modal :header="i18n.git(operation === 'push' ? 'Push' : 'Merge')" :closable="!busy" :close-on-escape="!busy" :dismissable-mask="false" class="workspace-action-dialog" @update:visible="close">
<CosmicLoadingStatus :active="busy || loading" />
    <form class="push-merge-form" :aria-busy="active" @submit.prevent="submit">
      <OperationIdentity class="merge-description" :description="i18n.t(operation === 'push' ? 'pushDescription' : 'mergeDescription')" />
      <template v-if="operation === 'push'">
        <label>{{ i18n.t('gitBranch') }}<select v-model="selected" class="push-source" :disabled="active" required><option v-for="branch in branches" :key="branch.name" :value="branch.name">{{ branch.name }}</option></select></label>
        <label>{{ i18n.t('operationTo') }}<select v-model="destination" class="push-target" :disabled="active" required><option v-for="target in targets" :key="target.value" :value="target.value">{{ target.label }}</option></select></label>
        <label class="operation-check"><input v-model="pushAllTags" class="push-tags" type="checkbox" :disabled="active" />{{ i18n.t('pushAllTags') }}</label>
        <label class="operation-check"><input v-model="forcePush" class="push-force" type="checkbox" :disabled="active" />{{ i18n.t('pushForce') }}</label><small v-if="forcePush" class="operation-warning">{{ i18n.t('pushForceHint') }}</small>
      </template>
      <template v-else>
        <div class="merge-endpoint"><span>{{ i18n.t('mergeSource') }}</span><strong><BranchIcon />{{ branch.name }}</strong></div>
        <div class="merge-endpoint"><span>{{ i18n.t('operationTo') }}</span><strong><BranchIcon />{{ resources.currentBranch }}</strong></div>
        <label>{{ i18n.t('mergeOption') }}<select v-model="mergeOption" class="merge-option" :disabled="active"><option value="default">{{ i18n.t('mergeDefault') }}</option><option value="noFastForward">{{ i18n.t('mergeNoFastForward') }}</option><option value="fastForwardOnly">{{ i18n.t('mergeFastForwardOnly') }}</option><option value="squash">Squash</option></select></label>
        <p class="merge-status" :class="{ clean: canMerge === true, conflicts: canMerge === false }" role="status"><MaterialIcon :name="canMerge === true ? 'check_circle' : canMerge === false ? 'warning' : 'info'" />{{ i18n.t(loading ? 'mergeChecking' : canMerge === true ? 'mergeClean' : canMerge === false ? 'mergeConflicts' : 'mergeUnknown') }}</p>
      </template>
      <p v-if="loading && operation === 'push'" role="status"> {{ i18n.t('branchLoading') }}</p><p v-if="error" role="alert">{{ error }}</p>
      <BranchCommandPreview v-if="operation === 'merge' || destination" :request="request()" :disabled="active" />
      <CosmicDialogFooter><button type="button" class="operation-cancel" :disabled="busy" @click="close">{{ i18n.t('editCancel') }}</button><button class="primary operation-submit" type="submit" :disabled="active || operation === 'push' && (!selected || !destination)" :aria-busy="busy"><CosmicActionIndicator :loading="busy" :icon="operation === 'push' ? 'push' : 'merge'" on-primary />{{ i18n.git(operation === 'push' ? 'Push' : 'Merge') }}</button></CosmicDialogFooter>
    </form>
  </Dialog>
</template>
<style scoped>
.merge-description { text-align: left; }
.push-merge-form { display: grid; gap: .8rem; }
.operation-intro { display: flex; align-items: center; gap: .9rem; }
.operation-intro :deep(.git-icon) { width: 2.5rem; height: 2.5rem; }
.operation-intro p { margin: 0; }
label, .merge-endpoint { display: grid; grid-template-columns: 7rem minmax(0, 1fr); align-items: center; gap: .75rem; }
select { min-width: 0; width: 100%; }
.operation-check { display: flex; padding-left: 7.75rem; gap: .5rem; }
.operation-check input { width: 1rem; height: 1rem; margin: 0; }
.merge-endpoint strong { display: flex; align-items: center; gap: .5rem; overflow-wrap: anywhere; }
.merge-status { display: flex; align-items: center; gap: .4rem; margin: .3rem 0; color: var(--gc-text-muted); }
.clean { color: var(--gc-success); }.conflicts, .operation-warning { color: var(--gc-warning); }
footer { display: flex; justify-content: flex-end; gap: .5rem; }
button { border: 1px solid var(--gc-border); border-radius: .3rem; background: var(--gc-surface-raised); color: var(--gc-text); padding: .4rem .8rem; }
[role='alert'] { color: var(--gc-danger); }
</style>
