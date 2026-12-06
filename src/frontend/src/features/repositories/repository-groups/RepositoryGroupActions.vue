<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useGitGroups, type GitGroup, type GitSort } from '../../../core/preferences/git-groups.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import type { BranchItem, BranchOperation, BranchResources, LocalGitBranches, SidebarResources } from '../../../core/repositories/models/repository-branch.model';
import { ApiError } from '../../../core/api/api-error';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
const props = defineProps<{ repositoryId: number; workspaceId: number; group: GitGroup; x: number; y: number }>();
const emit = defineEmits<{ close: [] }>(); const i18n = useLanguageStore(); const groups = useGitGroups(); const preferences = useExplorerPreferences(); const actions = useRepositoryActions();
const api = new RepositoryBranchApiService(() => i18n.language, i18n.t); const controller = new AbortController();
const menu = ref<HTMLElement>(); const shown = ref(true); const loading = ref(false); const error = ref(''); const operationBusy = ref(false); const stale = ref(false); const days = ref(90);
const resources = ref<BranchResources>({ currentBranch: '', operationState: '', remotes: [], branches: [] }); const branches = ref<LocalGitBranches | null>(null); const sidebar = ref<SidebarResources | null>(null);
const dialog = ref<{ branch: BranchItem; operation: BranchOperation } | null>(null);
const positions = computed(() => ({ left: Math.max(8, Math.min(props.x, window.innerWidth - 288)) + 'px', top: Math.max(8, Math.min(props.y, window.innerHeight - 260)) + 'px' }));
const candidates = computed(() => {
  const limit = Date.now() / 1000 - Math.max(1, days.value) * 86400;
  return branches.value?.branches.filter(branch => !branch.isCurrent && !branch.isCheckedOut && sidebar.value?.references.some(ref => ref.reference === 'refs/heads/' + branch.name && ref.updatedAt > 0 && ref.updatedAt < limit)) ?? [];
});
function close() { if (!operationBusy.value) emit('close'); }
function sort(value: GitSort) { groups.sorts[props.repositoryId + ':' + props.group] = value; close(); }
async function choose(operation: BranchOperation | 'stale') {
  if (loading.value) return; shown.value = false; loading.value = true; error.value = ''; stale.value = operation === 'stale';
  try {
    const [refs, local, available] = await Promise.all([api.getSidebar(props.repositoryId, props.workspaceId, controller.signal), api.getBranches(props.repositoryId, props.workspaceId, controller.signal), api.getResources(props.repositoryId, props.workspaceId, controller.signal)]);
    if (controller.signal.aborted) return;
    if (!refs.result || !local.result || !available.result) throw new Error();
    sidebar.value = refs.result; branches.value = local.result; resources.value = available.result;
    if (operation === 'stale') return;
    if ((operation === 'create' || operation === 'tag') && local.result.isDetached) {
      const sha = refs.result.head; if (!sha) throw new ApiError(i18n.t('gitDetached'));
      dialog.value = { operation: operation === 'create' ? 'commitCreate' : 'commitTag', branch: { name: sha, sha, upstream: null, isCurrent: false, isCheckedOut: false, isRemote: false, remote: '', sourceBranch: '' } }; return;
    }
    const source = local.result.branches.find(item => item.isCurrent) ?? local.result.branches[0];
    if ((operation === 'create' || operation === 'tag') && !source) throw new ApiError(i18n.t('branchNoCommits'));
    if (['updateSubmodules','initSubmodules'].includes(operation) && !refs.result.submodules.length) throw new ApiError(i18n.t('groupEmpty'));
    dialog.value = { operation, branch: { name: source?.name ?? 'repository', sha: source?.sha ?? '', upstream: source?.upstream ?? null, isCurrent: !!source?.isCurrent, isCheckedOut: !!source?.isCheckedOut, isRemote: false, remote: '', sourceBranch: source?.name ?? '' } };
  } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
  finally { if (!controller.signal.aborted) loading.value = false; }
}
function selectStale() { groups.stale[props.repositoryId] = candidates.value.map(item => item.name); close(); }
function changed() { actions.invalidate(props.repositoryId); void actions.refreshLocal(props.repositoryId); emit('close'); }
function outside(event: Event) { if (shown.value && (!(event.target instanceof Node) || !menu.value?.contains(event.target))) close(); }
function keydown(event: KeyboardEvent) {
  if (!shown.value) return;
  if (event.key === 'Escape') { close(); return; }
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return; event.preventDefault();
  const items = [...menu.value!.querySelectorAll<HTMLButtonElement>('button')]; const index = items.indexOf(document.activeElement as HTMLButtonElement);
  items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]?.focus();
}
onMounted(async () => { await nextTick(); if (!menu.value) return; menu.value.querySelector<HTMLButtonElement>('button')?.focus(); document.addEventListener('pointerdown', outside); document.addEventListener('keydown', keydown); window.addEventListener('scroll', outside, true); window.addEventListener('resize', outside); });
onUnmounted(() => { controller.abort(); document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', keydown); window.removeEventListener('scroll', outside, true); window.removeEventListener('resize', outside); });
useLoadingScope(() => loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <Teleport to="body"><div v-if="shown" ref="menu" class="resource-context-menu" role="menu" :style="positions" :aria-label="i18n.t('repositoryActions')">
    <template v-if="group === 'branches'"><button role="menuitem" @click="choose('create')">{{ i18n.t('branchCreate') }}</button><button role="menuitem" @click="choose('stale')">{{ i18n.t('groupSelectStale') }}</button></template>
    <button v-else-if="group === 'remotes'" role="menuitem" @click="choose('addRemote')">{{ i18n.t('groupAddRemote') }}</button>
    <button v-else-if="group === 'tags'" role="menuitem" @click="choose('tag')">{{ i18n.t('branchTag') }}</button>
    <template v-else><button role="menuitem" @click="choose('addSubmodule')">{{ i18n.t('groupAddSubmodule') }}</button><button role="menuitem" @click="choose('initSubmodules')">{{ i18n.t('cosmicInitSubmodules') }}</button><button role="menuitem" @click="choose('updateSubmodules')">{{ i18n.t('groupUpdateSubmodules') }}</button></template>
    <template v-if="group !== 'submodules'"><hr /><p class="resource-menu-caption">{{ i18n.t(group === 'tags' ? 'groupSortTags' : 'groupSortBranches') }}</p><button v-for="(label, value) in { alphabetical: 'groupAlphabetical', reverse: 'groupReverse', recent: 'groupRecent' } as const" :key="value" role="menuitemradio" :aria-checked="groups.sort(repositoryId, group) === value" @click="sort(value)"><span class="resource-menu-check">{{ groups.sort(repositoryId, group) === value ? '✓' : '' }}</span>{{ i18n.t(label) }}</button></template>
  </div></Teleport>
  <BranchActionDialog v-if="dialog" :repository-id="repositoryId" :workspace-id="workspaceId" :branch="dialog.branch" :operation="dialog.operation" :resources="resources" @busy="operationBusy = $event" @changed="changed" @uncertain="actions.invalidate(repositoryId)" @close="close" />
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" :icon="group === 'branches' ? 'branch' : group === 'tags' ? 'tags' : group === 'remotes' ? 'remotes' : 'submodules'" v-else-if="!shown" visible modal :header="i18n.t(stale ? 'groupSelectStale' : 'repositoryActions')" class="workspace-action-dialog" @update:visible="close">
    <p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('branchLoading') }}</p><p v-if="error" role="alert">{{ error }}</p>
    <template v-if="stale && !loading && !error"><label>{{ i18n.t('groupStaleDays') }}<input v-model.number="days" class="stale-days" type="number" min="1" max="36500" /></label><p>{{ i18n.t('groupStaleNotice') }}</p><ul><li v-for="item in candidates" :key="item.name">{{ item.name }}</li></ul><p v-if="!candidates.length">{{ i18n.t('groupEmpty') }}</p><button class="select-stale" :disabled="!candidates.length || !Number.isFinite(days) || days < 1" @click="selectStale">{{ i18n.t('groupSelect') }}</button></template>
    <button @click="close">{{ i18n.t('editCancel') }}</button>
  </Dialog>
</template>
