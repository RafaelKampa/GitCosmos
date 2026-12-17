<script setup lang="ts">
import BranchCreationOptions from '../../../shared/components/branch-creation-options/BranchCreationOptions.vue';
import {useExplorerStore} from '../../../core/catalog/explorer.store';
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { gitOperationErrorEvent } from '../../../core/api/git-operation-error';
import { ApiError } from '../../../core/api/api-error';
import type { BranchItem, BranchOperation, BranchResources, RepositoryBranchPlan, RepositoryBranchRequest, RebaseStep } from '../../../core/repositories/models/repository-branch.model';
import { branchActionLabels } from './branch-action-labels';
import { branchActionIcons } from './branch-action-icons';
import PushMergeDialog from './PushMergeDialog.vue';
import OperationIdentity from '../../../shared/components/operation-identity/OperationIdentity.vue';
import BranchIcon from '../../../shared/components/branch-icon/BranchIcon.vue';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import InteractiveRebaseEditor from './InteractiveRebaseEditor.vue';
import { validRebaseSteps } from './rebase-plan';
import BranchCommandPreview from './BranchCommandPreview.vue';
import CosmicDialogInfo from '../../../shared/components/cosmic-dialog/CosmicDialogInfo.vue';
import CosmicDialogBranchFlow from '../../../shared/components/cosmic-dialog/CosmicDialogBranchFlow.vue';
import CosmicDialogCommand from '../../../shared/components/cosmic-dialog/CosmicDialogCommand.vue';
import PullOptions from '../../../shared/components/pull-options/PullOptions.vue';
import Select from 'primevue/select';
import { LocalFolderApiService } from '../../../core/file-system/local-folder-api.service';
import type { CommitActionContext } from '../../../core/repositories/models/repository-branch.model';
const props = defineProps<{ repositoryId: number; workspaceId: number; branch: BranchItem; operation: BranchOperation; resources: BranchResources; context?: CommitActionContext; checkoutPrompt?: boolean }>();
const emit = defineEmits<{ close: []; changed: [message: string]; uncertain: []; busy: [value: boolean] }>();
const loadingActionIcon = computed(() => branchActionIcons[props.operation]);
const i18n = useLanguageStore(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
const name = ref(props.operation === 'rename' ? props.branch.name : props.operation === 'checkoutRemote' ? props.branch.sourceBranch : '');
const startBranch = ref(props.branch.name); const checkoutAfterCreate = ref(true); const deleteRemoteCounterpart = ref(false); const autoStash = ref(false); const updateRefs = ref(false); const backupBranch = ref(['interactiveRebase', 'commitInteractiveRebase'].includes(props.operation)); const selectedCommit = ref('');
const creationAction=ref<'noCheckout'|'stash'|'discard'>('stash');
const creationDirty=computed(()=>{const status=useExplorerStore().index.repositories.find(repo=>repo.id===props.repositoryId)?.status;return !status||status.changedFiles>0;});
const localBranches = ref([props.branch]); const folders = new LocalFolderApiService(() => i18n.language, i18n.t);
const remote = ref(props.branch.remote || props.resources.remotes[0] || ''); const remoteBranch = ref(props.branch.sourceBranch);
const destination = ref(props.operation === 'commitReset' ? 'mixed' : props.context && props.context.parents.length > 1 ? '1' : ''); const message = ref(''); const upstream = ref(props.branch.upstream || ''); const baseBranch = ref(props.resources.currentBranch); const confirmation = ref('');
const url = ref(''); const submoduleBranch = ref(''); const initializeSubmodules = ref(true); const submoduleRemote = ref(false); const rewordLoading = ref(false); const publishedConfirmed = ref(false); const stashContext = ref(props.context);
const commitChanges = ref(true); const appendOrigin = ref(false); const fetchNested = ref(false); const publishTag = ref(false);
const dropStashAfterApply = ref(false); const localChangesAction = ref<'keep' | 'stash' | 'discard'>('keep');
const pullStrategy = ref<'ffOnly'|'merge'|'rebase'>('ffOnly');
const pullBranches = computed(()=>{
  const branches=props.resources.branches.filter(item=>item.remote===remote.value).map(item=>({value:item.branch,label:item.name}));
  if(remote.value===props.branch.remote&&!branches.some(item=>item.value===props.branch.sourceBranch))branches.push({value:props.branch.sourceBranch,label:props.branch.name});
  return branches;
});
watch(remote,()=>{if(props.operation==='pull')remoteBranch.value=pullBranches.value[0]?.value??'';});
const cherryStatus = ref<boolean | null>(null); const previewLoading = ref(false); let previewController: AbortController | undefined;
const destructive = computed(() => props.operation.toLowerCase().includes('delete') || props.operation === 'commitReset' && destination.value === 'hard');
const singleForm = computed(() => ['pull', 'remoteDelete', 'stashApply', 'stashRename', 'stashDelete', 'create', 'commitCreate', 'rename', 'delete', 'deleteRemote', 'worktree', 'tag', 'commitTag', 'setUpstream', 'unsetUpstream', 'rebase', 'interactiveRebase', 'commitCheckout', 'commitCherryPick', 'commitRevert', 'commitReset', 'commitRebase', 'commitInteractiveRebase', 'commitReword', 'commitEdit', 'commitSquash', 'commitFixup', 'commitDrop', 'addSubmodule'].includes(props.operation) || ['checkout', 'checkoutRemote'].includes(props.operation) && props.checkoutPrompt);
const tagForm = computed(() => props.operation === 'tag' || props.operation === 'commitTag');
const busy = ref(false); const error = ref(''); const plan = ref<RepositoryBranchPlan | null>(null); const steps = ref<RebaseStep[]>([]);
const needsName = computed(() => ['create', 'rename', 'tag', 'checkoutRemote', 'commitCreate', 'commitTag'].includes(props.operation) || props.operation === 'worktree');
const interactive = computed(() => props.operation === 'interactiveRebase' || props.operation === 'commitInteractiveRebase');
const needsRemote = computed(() => ['push', 'pullRequest', 'fetch'].includes(props.operation) && !props.branch.isRemote || tagForm.value && publishTag.value);
const direct = computed(() => ['fetch', 'checkout', 'checkoutRemote'].includes(props.operation) && !(['checkout', 'checkoutRemote'].includes(props.operation) && props.checkoutPrompt));

let controller: AbortController | undefined; let reviewed: RepositoryBranchRequest | undefined;
watch(busy, value => emit('busy', value));
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
function request(): RepositoryBranchRequest {
  if (['addRemote', 'addSubmodule', 'updateSubmodules', 'initSubmodules'].includes(props.operation)) return { repositoryId: props.repositoryId, workspaceId: props.workspaceId, operation: props.operation, name: props.operation === 'addRemote' ? name.value.trim() : 'repository', newName: '', url: url.value.trim(), destination: destination.value.trim(), fetchNested: fetchNested.value, ...(props.operation === 'addSubmodule' ? { submoduleBranch: submoduleBranch.value.trim() } : { initializeSubmodules: initializeSubmodules.value, submoduleRemote: submoduleRemote.value }) };
  const basic: RepositoryBranchRequest = { ...(useApplicationSettings().resolve(props).updateSubmodulesAfterCheckout && ['checkout','checkoutRemote','commitCheckout','create','commitCreate'].includes(props.operation)?{updateSubmodulesAfterCheckout:true}:{}), repositoryId: props.repositoryId, workspaceId: props.workspaceId, operation: props.operation, name: props.operation === 'worktree' ? startBranch.value : props.branch.name, newName: needsName.value ? name.value.trim() : '' };
  if(props.operation==='pull')return {...basic,name:remote.value+'/'+remoteBranch.value,isRemote:true,remote:remote.value,remoteBranch:remoteBranch.value,autoStash:autoStash.value,pullStrategy:pullStrategy.value};
  if (['checkout', 'create', 'rename', 'delete'].includes(props.operation) && !props.branch.isRemote) return { ...basic, ...(props.operation === 'checkout' && props.checkoutPrompt ? { localChangesAction: localChangesAction.value } : {}), ...(props.operation === 'create' ? { checkoutAfterCreate: checkoutAfterCreate.value,localChangesAction:creationAction.value } : props.operation === 'delete' ? { deleteRemoteCounterpart: deleteRemoteCounterpart.value } : {}) };
  return { ...basic, ...(props.checkoutPrompt && ['checkout', 'checkoutRemote'].includes(props.operation) ? { localChangesAction: localChangesAction.value } : {}), isRemote: props.operation === 'worktree' ? startBranch.value === props.branch.name && props.branch.isRemote : props.branch.isRemote, remote: remote.value, remoteBranch: remoteBranch.value, destination: destination.value, message: message.value, upstream: upstream.value, baseBranch: baseBranch.value, confirmation: props.operation === 'commitReset' ? props.branch.sha : confirmation.value, ...(['commitCherryPick', 'commitRevert'].includes(props.operation) ? { noCommit: !commitChanges.value } : {}), ...(props.operation === 'commitCherryPick' ? { appendOrigin: appendOrigin.value } : {}), ...(props.operation === 'stashApply' ? { dropStashAfterApply: dropStashAfterApply.value, expectedCurrentBranch: stashContext.value?.currentBranch ?? props.resources.currentBranch } : {}), ...(tagForm.value ? { annotatedTag: true, publishTag: publishTag.value } : {}), ...(['create','commitCreate'].includes(props.operation) ? { checkoutAfterCreate: checkoutAfterCreate.value,localChangesAction:creationAction.value } : {}), ...(['rebase', 'commitRebase'].includes(props.operation) ? { autoStash: autoStash.value } : {}), ...(interactive.value ? { updateRefs: updateRefs.value, backupBranch: backupBranch.value, steps: steps.value.map(step => ({ ...step })) } : {}) };
}
async function previewCherry() {
  previewController?.abort(); const signal = (previewController = new AbortController()).signal; previewLoading.value = true; cherryStatus.value = null;
  try { const response = await api.prepare(request(), signal); if (!signal.aborted) cherryStatus.value = response.result?.canMerge ?? null; }
  catch { /* An unavailable check must not be presented as a clean cherry-pick. */ }
  finally { if (!signal.aborted) previewLoading.value = false; }
}
async function prepare() {
  if (props.operation === 'pull' && (!remote.value || !remoteBranch.value)) return;
  if (busy.value || previewLoading.value || rewordLoading.value || interactive.value && (!validRebaseSteps(steps.value) || plan.value?.published && !publishedConfirmed.value) || plan.value && !singleForm.value) return;
  controller = new AbortController(); const signal = controller.signal; busy.value = true; error.value = ''; let executing = false;
  try {
    const previous = interactive.value ? plan.value : null; const value = request(); const response = await api.prepare(value, signal);
    if (!signal.aborted) {
      if (!response.result) throw new ApiError(i18n.t('branchError'));
      if (previous && previous.stateToken !== response.result.stateToken) { plan.value = response.result; steps.value = (response.result.commits || []).map(commit => ({ sha: commit.sha, action: 'pick' })); selectedCommit.value = steps.value[0]?.sha || ''; error.value = i18n.t('branchStale'); return; }
      reviewed = value; plan.value = response.result;
      if (!interactive.value) steps.value = (response.result.commits || []).map(commit => ({ sha: commit.sha, action: 'pick' }));
      if (direct.value || singleForm.value) {
        executing = true; const result = await api.execute(value, response.result.token, signal);
        if (signal.aborted) return; if (!result.result) throw new ApiError(i18n.t('branchError'));
        emit('changed', result.messages.join(' ')); if (props.operation !== 'stashApply') emit('close');
      }
    }
  } catch (cause: unknown) { if (!signal.aborted) { error.value = failure(cause); if (props.operation === 'stashApply' && !(cause instanceof ApiError && ['git_operation_failed', 'git_authentication', 'git_authentication_partial'].includes(cause.errorCode ?? ''))) window.dispatchEvent(new CustomEvent(gitOperationErrorEvent, { detail: { message: error.value } })); if (!interactive.value) plan.value = null; if (executing) emit('uncertain'); } }
  finally { if (!signal.aborted) { busy.value = false; if (props.operation === 'stashApply') emit('close'); } }
}
async function confirm() {
  if (busy.value || !plan.value || !reviewed) return;
  controller = new AbortController(); const signal = controller.signal; busy.value = true; error.value = ''; let executing = false;
  try {
    const value = reviewed; const token = plan.value.token;
    executing = true;
    const response = await api.execute(value, token, signal);
    if (!signal.aborted) {
      if (!response.result) throw new ApiError(i18n.t('branchError'));
      emit('changed', response.messages.join(' ')); emit('close');
    }
  } catch (cause: unknown) { if (!signal.aborted) { error.value = failure(cause); plan.value = null; if (executing) emit('uncertain'); } }
  finally { if (!signal.aborted) busy.value = false; }
}
async function loadInteractive() {
  previewController?.abort(); const signal = (previewController = new AbortController()).signal; previewLoading.value = true; error.value = '';
  try { const value = { ...request(), steps: undefined }; const response = await api.prepare(value, signal); if (!signal.aborted) { if (!response.result) throw new Error(); plan.value = response.result; steps.value = (response.result.commits || []).map(commit => ({ sha: commit.sha, action: 'pick' })); selectedCommit.value = steps.value[0]?.sha || ''; } }
  catch (cause) { if (!signal.aborted) error.value = failure(cause); }
  finally { if (!signal.aborted) previewLoading.value = false; }
}
async function selectFolder() {
  if (busy.value) return; busy.value = true; error.value = ''; controller = new AbortController(); const signal = controller.signal;
  try { const result = await folders.selectFolder({ initialPath: destination.value || null }, signal); if (!signal.aborted && result.result && !result.result.cancelled) destination.value = result.result.localPath ? result.result.localPath.replace(/[\\/]$/, '') + '/' + (name.value.trim().replace(/[\\/]/g, '-') || 'worktree') : ''; }
  catch (cause) { if (!signal.aborted) error.value = failure(cause); } finally { if (!signal.aborted) busy.value = false; }
}
async function discoverBranches() {
  const signal = (previewController = new AbortController()).signal;
  try { const response = await api.getBranches(props.repositoryId, props.workspaceId, signal); if (!signal.aborted && response.result) localBranches.value = response.result.branches.map(branch => ({ ...branch, isRemote: false, remote: '', sourceBranch: branch.name })); }
  catch (cause) { if (!signal.aborted) error.value = failure(cause); }
}
const submitLabel = computed(() => props.operation === 'commitReset' ? i18n.t('resetButton') : props.operation === 'stashApply' ? i18n.t('stashApplyButton') : props.operation === 'stashDelete' ? i18n.t('stashDeleteButton') : direct.value ? i18n.t(branchActionLabels[props.operation]) : props.operation === 'create' || props.operation === 'commitCreate' ? i18n.t(checkoutAfterCreate.value ? 'actionCreateCheckout' : 'branchCreate') : props.operation === 'worktree' ? i18n.t('actionCreate') : singleForm.value ? i18n.t(branchActionLabels[props.operation]) : i18n.t('branchReview'));
function close() { if (!busy.value) emit('close'); }
async function loadStashContext() {
  previewLoading.value = true; const signal = (previewController = new AbortController()).signal;
  try { const response = await api.getCommitContext(props.repositoryId, props.workspaceId, props.branch.sha || props.branch.name, signal); if (!signal.aborted && response.result) stashContext.value = response.result; }
  catch { /* Unknown stash origin is shown explicitly; execution still revalidates the stash. */ }
  finally { if (!signal.aborted) previewLoading.value = false; }
}
onUnmounted(() => { controller?.abort(); previewController?.abort(); });
onMounted(() => { if (direct.value) void prepare(); else if (['commitCherryPick', 'commitRevert'].includes(props.operation)) void previewCherry(); else if (interactive.value) void loadInteractive(); else if (props.operation === 'worktree') void discoverBranches(); else if (props.operation === 'stashApply') void loadStashContext(); });
watch(destination, () => { if (['commitCherryPick', 'commitRevert'].includes(props.operation) && !busy.value) void previewCherry(); });
useLoadingScope(() => rewordLoading.value || previewLoading.value || busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
<CosmicLoadingStatus v-if="direct && !error" :active="busy" compact />
  <PushMergeDialog v-if="operation === 'push' || operation === 'merge'" :repository-id="repositoryId" :workspace-id="workspaceId" :branch="branch" :operation="operation" :resources="resources" @close="emit('close')" @busy="emit('busy', $event)" @changed="emit('changed', $event)" @uncertain="emit('uncertain')" />
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" :icon="operation === 'pullRequest' ? 'pull-request' : operation === 'fetch' || operation === 'pull' ? operation : operation === 'abort' ? 'warning' : operation.toLowerCase().includes('delete') || operation === 'commitReset' ? 'warning' : interactive ? 'rebase-edit' : operation.startsWith('stash') ? (operation === 'stashDelete' ? 'warning' : 'stashes') : operation.includes('Rebase') || operation === 'rebase' ? 'rebase' : tagForm ? 'tags' : operation.includes('Remote') || operation.startsWith('remote') ? 'remotes' : operation.includes('Submodule') ? 'submodules' : operation.startsWith('commit') ? 'commit' : operation.includes('delete') ? 'warning' : 'branch'" :extended="interactive" v-else-if="!direct || error" visible modal :closable="!busy" :close-on-escape="!busy" :dismissable-mask="false" :header="tagForm ? i18n.t('tagCreate') : operation === 'stashApply' ? i18n.t('stashApplyTitle') : operation === 'stashDelete' ? i18n.t('stashDeleteTitle') : i18n.t(branchActionLabels[operation])" class="workspace-action-dialog" @update:visible="close">
<CosmicLoadingStatus :active="rewordLoading || busy" />
    <p v-if="!checkoutPrompt && !tagForm && !['commitCherryPick', 'commitRevert', 'commitReset'].includes(operation) && !['pull', 'fetch', 'continue', 'abort', 'addRemote', 'addSubmodule', 'updateSubmodules', 'stashApply', 'stashDelete', 'stashRename'].includes(operation)"><strong>{{ i18n.t('gitBranch') }}:</strong> {{ branch.name }}</p>
    <p v-if="operation === 'stashDelete'"><strong>{{ i18n.t('stashApplyTarget') }}:</strong> {{ context?.stashReference }} · {{ context?.subject }}</p>
    <p v-if="!singleForm && (plan ? plan.currentBranch : resources.currentBranch)">{{ i18n.t('branchCurrentTarget') }}: <strong>{{ plan ? plan.currentBranch : resources.currentBranch }}</strong></p>
    <p v-if="operation === 'remoteDelete'">{{ i18n.t('remoteDeleteHelp') }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <form v-if="!plan || singleForm" class="branch-action-form" @submit.prevent="prepare">
      <OperationIdentity :class="{ 'stash-rename-description': operation === 'stashRename' || operation === 'commitRevert' || operation === 'commitReset' }" :description="i18n.t(operation === 'commitReset' ? 'resetDescription' : operation === 'commitRevert' ? 'revertDescription' : tagForm ? 'tagCreateDescription' : operation === 'stashApply' ? 'stashApplyDescription' : operation === 'stashDelete' ? 'stashDeleteDescription' : operation === 'addSubmodule' ? 'submoduleCreateDescription' : operation === 'create' || operation === 'commitCreate' ? 'actionBranchFolders' : interactive || operation === 'rebase' || operation === 'commitRebase' ? 'actionRebaseDescription' : 'actionDescription')" />
      <p v-if="tagForm"><strong>{{ i18n.t('tagCreateAt') }}:</strong> <code>{{ branch.name }}</code></p>
      <template v-if="operation==='pull'"><label>{{ i18n.t('branchRemote') }}<Select v-model="remote" :options="resources.remotes" :aria-label="i18n.t('branchRemote')" :disabled="busy"/></label><label>{{ i18n.t('branchRemoteBranch') }}<Select v-model="remoteBranch" :options="pullBranches" option-label="label" option-value="value" :aria-label="i18n.t('branchRemoteBranch')" :disabled="busy"/></label><p class="revert-target">{{ i18n.t('branchCurrentTarget') }}: <BranchIcon/><strong>{{ resources.currentBranch }}</strong></p><PullOptions v-model:strategy="pullStrategy" v-model:auto-stash="autoStash" :disabled="busy"/></template>
      <p v-if="operation === 'commitCherryPick'"><code>{{ branch.sha.slice(0, 8) }}</code> {{ context?.subject }}</p>
      <template v-if="checkoutPrompt && ['checkout', 'checkoutRemote'].includes(operation)"><p class="checkout-target"><strong>{{ i18n.t('branchCheckoutTo') }}:</strong><BranchIcon /><span>{{ branch.name }}</span></p><div class="checkout-local-changes"><span class="checkout-local-label">{{ i18n.t('branchLocalChanges') }}:</span><fieldset :aria-label="i18n.t('branchLocalChanges')"><label><input v-model="localChangesAction" type="radio" value="keep" :disabled="busy" /><span>{{ i18n.t('branchCheckoutKeep') }}</span></label><label><input v-model="localChangesAction" type="radio" value="stash" :disabled="busy" /><span>{{ i18n.t('branchCheckoutStash') }}</span></label><label><input v-model="localChangesAction" type="radio" value="discard" :disabled="busy" /><span>{{ i18n.t('branchCheckoutDiscard') }}</span></label></fieldset></div><p v-if="localChangesAction === 'discard'" class="branch-warning">{{ i18n.t('branchCheckoutDiscardWarning') }}</p></template>
      <label v-if="operation === 'addRemote'">{{ i18n.t('branchRemote') }}<input v-model="name" class="group-remote-name" required maxlength="255" :disabled="busy" /></label>
      <label v-if="operation === 'addRemote' || operation === 'addSubmodule'">URL<input v-model="url" class="group-url" required maxlength="3000" :disabled="busy" /></label>
      <label v-if="operation === 'addSubmodule'">{{ i18n.t('groupSubmodulePath') }}<input v-model="destination" class="group-submodule-path" required maxlength="3000" :disabled="busy" /></label>
      <label v-if="operation === 'addSubmodule'">{{ i18n.t('gitBranch') }}<input class="submodule-branch" v-model="submoduleBranch" maxlength="255" :disabled="busy" /></label>
      <label v-if="operation === 'addSubmodule'" class="single-operation-check"><input v-model="fetchNested" class="submodule-fetch-nested" type="checkbox" :disabled="busy" />{{ i18n.t('submoduleFetchNested') }}</label>
      <template v-if="operation === 'commitCherryPick'"><label class="single-operation-check"><input v-model="commitChanges" class="cherry-commit" type="checkbox" :disabled="busy" />{{ i18n.t('cherryCommit') }}</label><label class="single-operation-check"><input v-model="appendOrigin" class="cherry-origin" type="checkbox" :disabled="busy" />{{ i18n.t('cherryAppendOrigin') }}</label><p class="cherry-status" :class="{ 'cherry-clean': cherryStatus === true }" role="status">{{ i18n.t(previewLoading ? 'mergeChecking' : cherryStatus === true ? 'cherryClean' : cherryStatus === false ? 'cherryConflicts' : 'mergeUnknown') }}</p></template>
      <label v-if="['initSubmodules','updateSubmodules'].includes(operation)" class="single-operation-check"><input class="submodule-recursive" v-model="fetchNested" type="checkbox" :disabled="busy" />{{ i18n.t(operation === 'initSubmodules' ? 'cosmicDownloadRecursive' : 'cosmicRecursive') }}</label>
      <template v-if="operation === 'updateSubmodules'"><label class="single-operation-check"><input class="submodule-init" v-model="initializeSubmodules" type="checkbox" :disabled="busy" />{{ i18n.t('cosmicInitMissing') }}</label><label class="single-operation-check"><input class="submodule-remote" v-model="submoduleRemote" type="checkbox" :disabled="busy" />{{ i18n.t('cosmicSubmoduleRemote') }}</label></template>
      <template v-if="operation === 'commitRevert'">
        <p class="revert-target"><span>{{ i18n.t('revertCommitTarget') }}</span><MaterialIcon name="commit" /><code>{{ branch.sha.slice(0, 7) }}</code><span>{{ context?.subject }}</span></p>
        <label class="single-operation-check"><input v-model="commitChanges" class="revert-commit" type="checkbox" :disabled="busy" />{{ i18n.t('revertCommit') }}</label>
        <p class="revert-status cherry-status" :class="{ 'cherry-clean': cherryStatus === true }" role="status"><MaterialIcon v-if="cherryStatus === true" name="check_circle_outline" />{{ i18n.t(previewLoading ? 'mergeChecking' : cherryStatus === true ? 'revertClean' : cherryStatus === false ? 'revertConflicts' : 'mergeUnknown') }}</p>
      </template>
      <p v-if="operation === 'updateSubmodules'">{{ i18n.t('groupUpdateNotice') }}</p>
      <p v-if="operation === 'create' || operation === 'commitCreate'"><strong>{{ i18n.t('actionStartFrom') }}:</strong> {{ branch.name }}</p>
      <label v-if="operation === 'worktree'">{{ i18n.t('actionStartFrom') }}<select v-model="startBranch" class="worktree-source" :disabled="busy"><option v-for="item in localBranches" :key="item.name" :value="item.name">{{ item.name }}</option><option v-if="branch.isRemote" :value="branch.name">{{ branch.name }}</option></select></label>
      <label v-if="needsName && !(operation === 'checkoutRemote' && checkoutPrompt)">{{ i18n.t('branchNewName') }}<input v-model="name" class="branch-new-name" required maxlength="255" :disabled="busy" /></label>
      <label v-if="operation === 'create' || operation === 'commitCreate'" class="single-operation-check"><input v-model="checkoutAfterCreate" class="branch-checkout-after" type="checkbox" :disabled="busy" />{{ i18n.t('actionCheckoutAfter') }}</label>
      <BranchCreationOptions v-if="(operation==='create'||operation==='commitCreate')&&checkoutAfterCreate&&creationDirty" v-model="creationAction" :disabled="busy" individual/>
      <label v-if="operation === 'delete'" class="single-operation-check"><input v-model="deleteRemoteCounterpart" class="branch-delete-remote" type="checkbox" :disabled="busy || !branch.upstream?.startsWith('refs/remotes/')" />{{ i18n.t('actionDeleteRemote') }}</label>
      <label v-if="operation === 'rebase' || operation === 'commitRebase'" class="single-operation-check"><input v-model="autoStash" class="rebase-autostash" type="checkbox" :disabled="busy" />{{ i18n.t('actionAutoStash') }}</label>
      <p v-if="interactive || operation === 'rebase' || operation === 'commitRebase'">{{ i18n.t('branchCurrentTarget') }}: <strong>{{ resources.currentBranch }}</strong> → <strong>{{ branch.name }}</strong></p>
      <label v-if="interactive" class="single-operation-check"><input v-model="updateRefs" class="rebase-update-refs" type="checkbox" :disabled="busy" />{{ i18n.t('actionUpdateRefs') }}</label>
      <p v-if="plan?.published" class="branch-warning">{{ i18n.t('branchPublishedWarning') }}</p>
      <p v-if="previewLoading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('branchLoading') }}</p>
      <InteractiveRebaseEditor v-if="interactive" v-model="steps" v-model:selected="selectedCommit" :commits="plan?.commits ?? []" :repository-id="repositoryId" :workspace-id="workspaceId" :disabled="busy || rewordLoading" @loading="rewordLoading = $event" />
      <p v-if="interactive && plan && steps.length && !validRebaseSteps(steps)" role="alert">{{ i18n.t('cosmicInvalidRebase') }}</p>
      <CosmicDialogCommand v-if="interactive" :command="steps.map(step => step.action + ' ' + step.sha + (step.message ? '\n# ' + step.message.replaceAll('\n', '\n# ') : '')).join('\n')" :label="i18n.t('cosmicExecutionPlan')" />
      <label v-if="interactive && plan?.published" class="single-operation-check"><input v-model="publishedConfirmed" type="checkbox" :disabled="busy" />{{ i18n.t('cosmicPublishedConfirm') }}</label>
      <label v-if="interactive" class="single-operation-check"><input v-model="backupBranch" class="rebase-backup" type="checkbox" :disabled="busy" />{{ i18n.t('actionBackupBranch') }}</label>
      <button v-if="interactive && !plan && !previewLoading" type="button" @click="loadInteractive">{{ i18n.t('diffRetry') }}</button>
      <label v-if="needsRemote">{{ i18n.t('branchRemote') }}<select v-model="remote" class="branch-remote" required :disabled="busy"><option v-for="item in resources.remotes" :key="item" :value="item">{{ item }}</option></select></label>
      <label v-if="operation === 'pullRequest' && !branch.isRemote">{{ i18n.t('branchRemoteBranch') }}<input v-model="remoteBranch" class="branch-remote-name" required maxlength="255" :disabled="busy" /></label>
      <label v-if="operation === 'pullRequest'">{{ i18n.t('branchBase') }}<input v-model="baseBranch" class="branch-base" required maxlength="255" :disabled="busy" /></label>
      <label v-if="operation === 'worktree'">{{ i18n.t('branchDestination') }}<span class="folder-destination"><input v-model="destination" class="branch-destination" required :disabled="busy" /><button type="button" :disabled="busy" @click="selectFolder">{{ i18n.t('actionBrowse') }}</button></span></label>
      <label v-if="['tag', 'commitTag', 'commitReword', 'stashRename'].includes(operation)">{{ i18n.t(operation === 'stashRename' ? 'stashRenameMessage' : operation === 'commitReword' ? 'editSubject' : 'branchTagMessage') }}<textarea v-model="message" class="commit-action-message" :class="{ 'stash-rename-message': operation === 'stashRename' }" :rows="operation === 'stashRename' ? 1 : 2" :required="operation === 'commitReword' || operation === 'stashRename'" :maxlength="operation === 'stashRename' ? 200 : 10000" :disabled="busy" /></label>
      <label v-if="tagForm" class="single-operation-check"><input v-model="publishTag" class="tag-publish" type="checkbox" :disabled="busy" />{{ i18n.git('Push') }}</label>
      <template v-if="operation === 'commitReset'">
        <p class="revert-target reset-branch"><span>{{ i18n.t('gitBranch') }}:</span><BranchIcon /><strong>{{ context?.currentBranch || resources.currentBranch }}</strong></p>
        <p class="revert-target reset-target"><span>{{ i18n.t('resetMoveTo') }}</span><MaterialIcon name="commit" /><code>{{ branch.sha.slice(0, 7) }}</code><span>{{ context?.subject }}</span></p>
        <label>{{ i18n.t('commitResetMode') }}<select v-model="destination" class="commit-reset-mode" :disabled="busy"><option value="soft">Soft — {{ i18n.t('resetSoft') }}</option><option value="mixed">Mixed — {{ i18n.t('resetMixed') }}</option><option value="hard">Hard — {{ i18n.t('resetHard') }}</option></select></label>
      </template>
      <CosmicDialogInfo v-if="operation === 'stashApply'" :items="[{ label: i18n.t('stashApplyTarget'), value: stashContext?.stashReference || branch.name }, { label: i18n.t('stashMessage'), value: context?.subject || '' }]" />
      <CosmicDialogBranchFlow v-if="operation === 'stashApply'" :source="stashContext?.sourceBranch || i18n.t('cosmicUnknown')" :target="previewLoading ? i18n.t('branchLoading') : stashContext ? stashContext.currentBranch || i18n.t('cosmicDetached') : resources.currentBranch || i18n.t('cosmicUnknown')" :source-label="i18n.t('cosmicSourceBranch')" :target-label="i18n.t('cosmicTargetBranch')" />
      <label v-if="operation === 'stashApply'" class="single-operation-check"><input v-model="dropStashAfterApply" class="stash-drop-after-apply" type="checkbox" :disabled="busy" />{{ i18n.t('stashDropAfterApply') }}</label>
      <p v-if="operation === 'stashApply' && dropStashAfterApply" class="stash-apply-note">{{ i18n.t('stashDropAfterApplyNote') }}</p>
      <label v-if="context && context.parents.length > 1 && (operation === 'commitCherryPick' || operation === 'commitRevert')">{{ i18n.t('commitMainline') }}<select v-model="destination" class="commit-mainline" :disabled="busy"><option v-for="(parent, index) in context.parents" :key="parent" :value="String(index + 1)">{{ index + 1 }} · {{ parent }}</option></select></label>
      <label v-if="operation === 'setUpstream' || operation === 'fastForward'">{{ i18n.t(operation === 'fastForward' ? 'branchTarget' : 'branchSetUpstream') }}<select v-model="upstream" class="branch-upstream" required :disabled="busy"><option v-for="item in resources.branches" :key="item.name" :value="'refs/remotes/' + item.name">{{ item.name }}</option></select></label>
      <label v-if="operation === 'deleteRemote'">{{ i18n.t('branchDeleteConfirm') }}<input v-model="confirmation" class="branch-delete-confirmation" required :placeholder="branch.name" :disabled="busy" /></label>
      <BranchCommandPreview v-if="operation !== 'pullRequest' && operation !== 'stashRename' && !direct" :request="request()" :disabled="busy || previewLoading || rewordLoading" />
      <div class="branch-dialog-controls"><button type="button" :disabled="busy" @click="close">{{ i18n.t('editCancel') }}</button><button class="branch-review" :class="{ 'danger-action': destructive }" type="submit" :disabled="busy || operation === 'pull' && (!remote || !remoteBranch) || previewLoading || needsName && !name.trim() || interactive && (!plan || !validRebaseSteps(steps) || rewordLoading || plan.published && !publishedConfirmed) || tagForm && (!name.trim() || publishTag && !remote) || operation === 'addSubmodule' && (!url.trim() || !destination.trim())" :aria-busy="busy"><CosmicActionIndicator :loading="busy" :icon="loadingActionIcon" :on-primary="!destructive" />{{ submitLabel }}</button></div>
    </form>
    <section v-else class="branch-dialog">
      <p v-if="operation === 'commitReset'">{{ i18n.t('commitResetMode') }}: <strong>{{ reviewed?.destination }}</strong><br />{{ i18n.t('commitResetWarning') }}</p>
      <p v-if="reviewed?.url"><strong>URL:</strong> {{ reviewed.url }}</p>
      <p v-if="!['continue', 'abort'].includes(operation)"><code>{{ plan.sha }}</code><span v-if="plan.newName"> → {{ plan.newName }}</span></p>
      <p v-if="plan.target && !['continue', 'abort'].includes(operation)">{{ i18n.t('branchTarget') }}: <strong>{{ plan.target }}</strong></p>
      <p v-if="operation === 'checkoutRemote' && plan.target">{{ i18n.t('branchCheckoutExisting') }}</p>
      <p v-if="reviewed?.remoteBranch && !['continue', 'abort'].includes(operation)">{{ i18n.t('branchRemoteBranch') }}: {{ reviewed.remoteBranch }}</p>
      <code v-if="plan.targetSha && !['continue', 'abort'].includes(operation)">{{ plan.targetSha }}</code><pre v-if="reviewed?.message">{{ reviewed.message }}</pre>
      <p>{{ i18n.t('branchOperationNotice') }}</p>
      <p v-if="plan.rewritesHistory" class="branch-warning">{{ i18n.t('branchRebaseWarning') }}</p>
      <p v-if="plan.published" class="branch-warning">{{ i18n.t('branchPublishedWarning') }}</p>
      <p v-if="['push', 'pull', 'fetch', 'deleteRemote'].includes(operation)" class="branch-warning">{{ i18n.t('branchNetworkWarning') }}</p>
      <p v-if="operation === 'delete' || operation === 'deleteRemote'" class="branch-warning">{{ i18n.t(operation === 'deleteRemote' ? 'branchRemoteDeleteWarning' : 'branchDeleteNotice') }}</p>
      <p v-if="operation === 'abort'" class="branch-warning">{{ i18n.t('branchAbortWarning') }}</p>
      <p v-if="operation === 'pullRequest' && plan.url">{{ i18n.t('branchPrNotice') }} <a class="branch-pr-link" :href="plan.url" target="_blank" rel="noopener noreferrer">{{ i18n.t('branchOpenPr') }}</a></p>
      <div class="branch-dialog-controls"><button type="button" :disabled="busy" @click="close">{{ i18n.t('editCancel') }}</button><button v-if="operation !== 'pullRequest'" class="branch-confirm" :class="{ 'danger-action': destructive }" type="button" :disabled="busy" @click="confirm" :aria-busy="busy"><CosmicActionIndicator :loading="busy" :icon="loadingActionIcon" :on-primary="!destructive" />{{ i18n.t('branchConfirm') }}</button></div>
    </section>
  </Dialog>
</template>
<style scoped>
.branch-action-form, label { display: grid; gap: .4rem; }
.branch-action-form { gap: .55rem; }
.revert-target, .revert-status { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
.branch-action-form .stash-rename-description { text-align: left; }
.branch-action-form .stash-rename-message { height: 2.5rem; min-height: 2.5rem; resize: none; white-space: pre; overflow: auto; }
.branch-action-form > label:not(.single-operation-check) { grid-template-columns: 8rem minmax(0, 1fr); align-items: center; }
.branch-action-form input:not([type='checkbox']):not([type='radio']), .branch-action-form select, .branch-action-form textarea { width: 100%; min-width: 0; }
.branch-action-form :deep(.p-select) { width:100%;min-width:0; }.branch-action-form :deep(.p-select-label) {min-width:0;overflow:hidden;text-overflow:ellipsis;}
@media (max-width: 560px) { .branch-action-form > label:not(.single-operation-check) { grid-template-columns: 1fr; } }
.single-operation-check { display: flex; align-items: center; gap: .5rem; }.single-operation-check input { width: 1rem; height: 1rem; margin: 0; }
.checkout-target { display: flex; align-items: center; gap: .45rem; }
.checkout-target strong { margin-right: .15rem; }
.checkout-target :deep(img) { width: 1rem; height: 1rem; flex: 0 0 auto; }
.checkout-local-changes { display: grid; grid-template-columns: 7.5rem minmax(0, 1fr); align-items: start; gap: .35rem; margin: 0; }
.checkout-local-label { padding-top: .15rem; }
.checkout-local-changes fieldset { display: grid; gap: .2rem; min-width: 0; margin: 0; padding: 0; border: 0; }
.checkout-local-changes label { display: flex; align-items: center; gap: .4rem; min-height: 1.25rem; }
.checkout-local-changes input[type='radio'] { width: 1rem; height: 1rem; flex: 0 0 1rem; margin: 0; accent-color: var(--gc-primary); }
@media (max-width: 560px) { .checkout-local-changes { grid-template-columns: 1fr; gap: .2rem; } }
.cherry-status { color: var(--gc-text-muted); }.cherry-clean { color: var(--gc-success); }
.branch-dialog-controls { display: flex; justify-content: flex-end; gap: .5rem; margin-top: 1rem; }
button { color: var(--gc-text); background: var(--gc-surface-raised); border: 1px solid var(--gc-border); border-radius: .3rem; padding: .4rem .65rem; }
.branch-warning { color: var(--gc-warning); }
.rebase-steps { max-height: 40vh; overflow-y: auto; padding-left: 1.5rem; }
.rebase-steps li { margin-block: .4rem; overflow-wrap: anywhere; }
.rebase-steps select { margin-inline: .4rem; }
.branch-dialog code { overflow-wrap: anywhere; }
.interactive-editor { display: grid; gap: .75rem; min-height: 25rem; }
.interactive-editor .rebase-steps { max-height: 30vh; overflow: auto; }
.selected { background: var(--gc-surface-raised); }
.folder-destination { display: flex; gap: .5rem; }
.folder-destination input { flex: 1; min-width: 0; }
</style>
