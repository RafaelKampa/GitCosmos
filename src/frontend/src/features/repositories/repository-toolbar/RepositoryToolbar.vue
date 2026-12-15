<script setup lang="ts">
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { computed, onUnmounted, ref, watch } from 'vue';
import GitIcon from '../../../shared/components/git-icon/GitIcon.vue';
import RepositoryAdvancedDialog from '../repository-advanced/RepositoryAdvancedDialog.vue';
import FetchOptions from '../../../shared/components/fetch-options/FetchOptions.vue';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import type { BranchItem, BranchResources } from '../../../core/repositories/models/repository-branch.model';
import { ApiError } from '../../../core/api/api-error';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
import RepositoryConsoleDialog from '../repository-console/RepositoryConsoleDialog.vue';
import RepositoryStashMenu from './RepositoryStashMenu.vue';
import GitCommitCount from '../../../shared/components/git-commit-count/GitCommitCount.vue';
const props = defineProps<{ repositoryId: number; workspaceId: number; disabled: boolean; ahead?:number|null; behind?:number|null }>();
const emit = defineEmits<{ busy: [value: boolean] }>();
const i18n = useLanguageStore(); const actions = useRepositoryActions(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
const pendingAction = ref<'pull' | 'push' | null>(null);
const loading = ref(false); const consoleOpen = ref(false); const error = ref(''); const operationBusy = ref(false);
const stashBusy = ref(false); const advancedOpen = ref(false);
const dialog = ref<{ branch: BranchItem; operation: 'pull' | 'push'; resources: BranchResources } | null>(null);
let controller: AbortController | undefined;
const busy = computed(() => loading.value || advancedOpen.value || consoleOpen.value || dialog.value !== null || stashBusy.value || !!actions.busy[props.repositoryId]);
watch(busy, value => emit('busy', value));
async function choose(operation: 'pull' | 'push') {
  if (props.disabled || busy.value) return;
  controller?.abort(); const current = new AbortController(); controller = current; loading.value = true; pendingAction.value = operation; error.value = '';
  try {
    const [resources, branches] = await Promise.all([api.getResources(props.repositoryId, props.workspaceId, current.signal), api.getBranches(props.repositoryId, props.workspaceId, current.signal)]);
    if (current.signal.aborted) return; if (!resources.result || !branches.result) throw new Error();
    const branch = branches.result.branches.find(item => item.isCurrent); if (!branch) throw new Error();
    const remote = [...resources.result.remotes].sort((a, b) => b.length - a.length).find(name => branch.upstream?.startsWith('refs/remotes/' + name + '/')) ?? '';
    const sourceBranch = remote ? branch.upstream!.slice(('refs/remotes/' + remote + '/').length) : branch.name;
    if (operation === 'pull' && !remote) throw new ApiError(i18n.t('upstreamRequired'));
    const target: BranchItem = { ...branch, name: operation === 'pull' ? remote + '/' + sourceBranch : branch.name, isRemote: operation === 'pull', remote, sourceBranch };
    dialog.value = { branch: target, operation, resources: resources.result };
  } catch (cause) { if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
  finally { if (!current.signal.aborted) { loading.value = false; pendingAction.value = null; } }
}
function close() { if (!operationBusy.value) dialog.value = null; }
function completed() { dialog.value = null; operationBusy.value = false; void actions.invalidate(props.repositoryId); }
function reset() { controller?.abort(); loading.value = false; dialog.value = null; consoleOpen.value = false; advancedOpen.value = false; error.value = ''; operationBusy.value = false; }
watch([() => props.repositoryId, () => props.workspaceId, () => i18n.language], reset);
onUnmounted(() => { controller?.abort(); emit('busy', false); });
useLoadingScope(() => loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <div class="repository-toolbar" :aria-label="i18n.t('repositoryActions')">
    <div class="repository-git-actions">
      <div class="fetch-split"><button class="git-action fetch-action" :disabled="disabled || busy" :title="i18n.t('fetchAndRefresh')" @click="actions.fetch(repositoryId, workspaceId)" :aria-busy="actions.busy[repositoryId]"><CosmicProgressSpinner v-if="actions.busy[repositoryId]" variant="ring" size="sm" /><GitIcon v-else kind="fetch" /><span>{{ i18n.git('Fetch') }}</span></button><FetchOptions :disabled="disabled || busy" @local="actions.refreshLocal(repositoryId)" /></div>
      <button class="git-action pull-action" :disabled="disabled || busy" @click="choose('pull')" :aria-busy="loading && pendingAction === 'pull'"><CosmicProgressSpinner v-if="loading && pendingAction === 'pull'" variant="ring" size="sm" /><GitIcon v-else kind="pull" /><span>{{ i18n.git('Pull') }}</span><GitCommitCount :count="behind" operation="pull" /></button>
      <button class="git-action push-action" :disabled="disabled || busy" @click="choose('push')" :aria-busy="loading && pendingAction === 'push'"><CosmicProgressSpinner v-if="loading && pendingAction === 'push'" variant="ring" size="sm" /><GitIcon v-else kind="push" /><span>{{ i18n.git('Push') }}</span><GitCommitCount :count="ahead" operation="push" /></button>
      <button class="git-action advanced-action" :title="i18n.t('a9_title')" :disabled="disabled || busy" @click="advancedOpen = true"><GitIcon kind="advanced" /><span>{{ i18n.t('a9_toolbar') }}</span></button><RepositoryStashMenu :repository-id="repositoryId" :workspace-id="workspaceId" :disabled="disabled || busy" @busy="stashBusy = $event" @changed="completed" />
      <button class="git-action console-action" :disabled="disabled || busy" @click="consoleOpen = true"><GitIcon kind="console" /><span>{{ i18n.t('repositoryConsole') }}</span></button>
    </div>
    <p v-if="error || actions.errors[repositoryId]" role="alert">{{ error || actions.errors[repositoryId] }}</p>
    <BranchActionDialog v-if="dialog" :repository-id="repositoryId" :workspace-id="workspaceId" :branch="dialog.branch" :operation="dialog.operation" :resources="dialog.resources" @busy="operationBusy = $event" @close="close" @changed="completed" @uncertain="actions.invalidate(repositoryId)" />
    <RepositoryAdvancedDialog v-if="advancedOpen" :repository-id="repositoryId" :workspace-id="workspaceId" @close="advancedOpen = false" /><RepositoryConsoleDialog v-if="consoleOpen" :repository-id="repositoryId" :workspace-id="workspaceId" @close="consoleOpen = false" />
  </div>
</template>
<style scoped>
.repository-git-actions { display: flex; flex-wrap: wrap; gap: .45rem; }
.fetch-split { display: flex; align-items: stretch; gap: .1rem; }
.git-action { position:relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .35rem; width: 4.5rem; height: 4.5rem; padding: .4rem; border: 1px solid var(--gc-border); border-radius: .4rem; background: var(--gc-surface); color: var(--gc-text); font-size: .78rem; }
.git-action :deep(.git-icon) { width: 1.8rem; height: 1.8rem; }
.git-action:hover:not(:disabled) { background: var(--gc-surface-raised); }
[role='alert'] { max-width: 24rem; color: var(--gc-danger); font-size: .8rem; }
</style>
