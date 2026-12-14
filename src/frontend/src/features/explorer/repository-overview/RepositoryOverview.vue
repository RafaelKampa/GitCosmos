<script setup lang="ts">
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { computed, ref, watch, TransitionGroup } from 'vue';
import Select from 'primevue/select';
import BatchOperationDialog from '../../repositories/batch-operation-dialog/BatchOperationDialog.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import { useBatchOperationStore } from '../../../core/repositories/batch-operation.store';
import type { BatchOperation } from '../../../core/repositories/batch-operation.service';
import { RouterLink } from 'vue-router';
import type { CatalogRepository } from '../../../core/catalog/catalog.model';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import SummaryMetrics from '../../../shared/components/summary-metrics/SummaryMetrics.vue';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import { movedRepositoryIds, useRepositoryOrder } from '../../../core/preferences/repository-order.store';
import { useCardDragPreview } from '../../../shared/composables/use-card-drag-preview';

const props = withDefaults(defineProps<{ repositories: readonly CatalogRepository[]; scopeKey: string; workspaceId?: number; loading: boolean; batchActions?: boolean }>(), { batchActions: true });
const i18n = useLanguageStore(); const preferences = useExplorerPreferences();
const appearance = useExplorerAppearance();
const loadingState = useLoadingStore(); const actions = useRepositoryActions();
const filters = computed(() => preferences.scope(props.scopeKey));
const order = useRepositoryOrder();
const dragOrder = ref<number[] | null>(null); let dragBase: number[] = []; let dragVisibleBase: number[] = [];
const baseRepositories = computed(() => {
  const alphabetical = [...props.repositories].sort((a, b) => appearance.name(a.id, a.name).localeCompare(appearance.name(b.id, b.name), i18n.language));
  if (filters.value.sort === 'name') return alphabetical;
  if (filters.value.sort === 'descending') return alphabetical.reverse();
  const byId = new Map(alphabetical.map(repo => [repo.id, repo]));
  return order.ordered(props.scopeKey, alphabetical.map(repo => repo.id)).map(id => byId.get(id)!);
});
const orderedRepositories = computed(() => {
  if (!dragOrder.value) return baseRepositories.value;
  const byId = new Map(baseRepositories.value.map(repo => [repo.id, repo]));
  return dragOrder.value.filter(id => byId.has(id)).map(id => byId.get(id)!);
});
const positions = computed(() => new Map(orderedRepositories.value.map((repo, index) => [repo.id, index + 1])));
const visible = computed(() => orderedRepositories.value.filter(repo =>
  (appearance.name(repo.id, repo.name) + ' ' + repo.localPath + ' ' + (repo.status?.branch ?? '')).toLocaleLowerCase().includes(filters.value.search.toLocaleLowerCase())
  && (filters.value.status === 'all' || repo.state === filters.value.status)
  && (!filters.value.favoritesOnly || preferences.favorites.includes(repo.id))));
const selectedIds = computed(() => preferences.selected[props.scopeKey] ?? []);
const selectedCount = computed(() => props.repositories.filter(repo => selectedIds.value.includes(repo.id)).length);
const batch = useBatchOperationStore(); const batchOpen = ref(false); const batchKind = ref<BatchOperation>('fetch'); const batchSelection = ref<number[]>([]); const batchScope = ref('all');
const batchScopes = computed(() => [{ value: 'selected', label: i18n.t('selectionScope') }, { value: 'all', label: i18n.t('batchAll') }]);
function openBatch(operation: BatchOperation, all = false) {
  batchKind.value = operation; batchSelection.value = orderedRepositories.value.filter(repo => all || selectedIds.value.includes(repo.id)).map(repo => repo.id); batchOpen.value = true;
}
const reorderBlocked = computed(() => props.loading || batch.busy);
const dragging = ref<number | null>(null); const dropTarget = ref<number | null>(null);
const dragPreview = useCardDragPreview();
function reorder(source: number, target: number | undefined) {
  if (!reorderBlocked.value && target !== undefined && order.move(props.scopeKey, orderedRepositories.value.map(repo => repo.id), visible.value.map(repo => repo.id), source, target)) filters.value.sort = 'manual';
}
function endDrag() { dragging.value = null; dropTarget.value = null; dragOrder.value = null; dragBase = []; dragVisibleBase = []; dragPreview.stop(); }
watch([() => preferences.view, () => props.scopeKey, () => props.repositories.map(repo => repo.id).join(','), () => filters.value.search, () => filters.value.status, () => filters.value.favoritesOnly, () => filters.value.sort, reorderBlocked], endDrag);
function startDrag(id: number, event: DragEvent) {
  if (preferences.view !== 'cards' || reorderBlocked.value) { event.preventDefault(); return; }
  dragging.value = id; dragBase = baseRepositories.value.map(repo => repo.id); dragVisibleBase = visible.value.map(repo => repo.id); dragOrder.value = [...dragBase];
  if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(id)); }
  dragPreview.start(event);
}
function overCard(event: DragEvent) {
  if (dragging.value === null || preferences.view !== 'cards' || reorderBlocked.value) return;
  const id = dragPreview.target(event); if (id === undefined) return;
  event.preventDefault(); dropTarget.value = id;
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  // Always derive the preview from the original slots, never from a card that
  // is moving beneath the pointer during the FLIP animation.
  dragOrder.value = movedRepositoryIds(dragBase, dragVisibleBase, dragging.value, id) ?? [...dragBase];
}
function dropCard(event: DragEvent) {
  event.preventDefault();
  if (preferences.view === 'cards' && !reorderBlocked.value && dragging.value !== null && dropTarget.value !== null && dragOrder.value!.some((value, index) => value !== dragBase[index])) {
    order.save(props.scopeKey, dragOrder.value!); filters.value.sort = 'manual';
  }
  endDrag();
}
defineExpose({ openBatch });
const allVisible = computed(() => visible.value.length > 0 && visible.value.every(repo => selectedIds.value.includes(repo.id)));
const labels = { clean: 'gitClean', modified: 'gitModified', conflicted: 'gitConflicted', unavailable: 'gitUnavailable', unknown: 'statusUnknown' } as const;
const statusOptions = computed(() => [{ value: 'all', label: i18n.t('allStates') }, ...Object.entries(labels).map(([value, label]) => ({ value, label: i18n.t(label) }))]);
const sortOptions = computed(() => [{ value: 'manual', label: i18n.t('repositoryExecutionOrder') }, { value: 'name', label: 'A → Z' }, { value: 'descending', label: 'Z → A' }]);
function clear() { Object.assign(filters.value, { search: '', status: 'all', favoritesOnly: false }); }
function repositoryUrl(id: number) { return props.workspaceId ? '/workspaces/' + props.workspaceId + '/repositories/' + id : '/repositories/' + id; }
function context(repo: CatalogRepository, event: MouseEvent | KeyboardEvent) { if (event instanceof KeyboardEvent && event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); preferences.openRepositoryContext({ repositoryId: repo.id, workspaceId: props.workspaceId ?? 0, name: repo.name, x: event instanceof MouseEvent ? event.clientX : rect.left, y: event instanceof MouseEvent ? event.clientY : rect.bottom }); }
</script>
<template>
  <SummaryMetrics :repositories="repositories" :loading="loading && repositories.length === 0" />
  <slot name="between" />
  <section class="repository-overview" :aria-label="i18n.t('repositoriesMetric')">
    <div class="section-heading"><h2>{{ i18n.t('repositoriesMetric') }}</h2><span class="muted">{{ visible.length }} / {{ repositories.length }}</span></div>
    <div class="repository-filters">
      <input v-model="filters.search" type="search" :aria-label="i18n.t('searchRepositories')" :placeholder="i18n.t('searchRepositories')" />
      <Select v-model="filters.status" class="repository-status-filter" :options="statusOptions" option-label="label" option-value="value" :aria-label="i18n.t('filterStatus')" />
      <Select v-model="filters.sort" class="repository-sort-filter" :options="sortOptions" option-label="label" option-value="value" :aria-label="i18n.t('sortRepositories')" />
      <button type="button" class="icon-action" :aria-pressed="filters.favoritesOnly" :aria-label="i18n.t('favoritesOnly')" @click="filters.favoritesOnly = !filters.favoritesOnly"><MaterialIcon name="star_border" /></button>
      <div class="view-toggle" role="group" :aria-label="i18n.t('repositoryView')">
        <button type="button" :aria-pressed="preferences.view === 'list'" @click="preferences.view = 'list'">☷ {{ i18n.t('listView') }}</button>
        <button type="button" :aria-pressed="preferences.view === 'cards'" @click="preferences.view = 'cards'">▦ {{ i18n.t('cardsView') }}</button>
      </div>
    </div>
    <div class="bulk-toolbar">
      <label><input type="checkbox" :checked="allVisible" :disabled="loading || visible.length === 0" @change="preferences.selectVisible(scopeKey, visible.map(repo => repo.id), !allVisible)" />{{ i18n.t('selectVisible') }}</label>
      <div v-if="batchActions" class="bulk-actions">
        <div class="batch-selection-card" role="status" aria-live="polite"><strong>{{ selectedCount }}</strong><span>{{ i18n.t('selectedRepositories') }}</span></div>
        <Select v-model="batchScope" class="batch-scope" :options="batchScopes" option-label="label" option-value="value" :aria-label="i18n.t('batchScope')" :disabled="loading" />
        <CosmicButton v-for="kind in (['fetch', 'pull', 'push', 'checkout'] as const)" :key="kind" severity="secondary" :cosmic-icon="kind === 'checkout' ? 'branch' : kind" :disabled="loading || (batchScope === 'all' ? !repositories.length : !selectedCount)" :label="i18n.git(kind === 'checkout' ? 'Checkout' : kind[0]!.toUpperCase() + kind.slice(1)) + ' ' + i18n.t(batchScope === 'all' ? 'batchAll' : 'selectionScope')" @click="openBatch(kind, batchScope === 'all')" />
        <CosmicButton v-if="batch.rows.length" severity="secondary" cosmic-icon="orbit" :label="i18n.t('batchResults') + (batch.busy ? ' · ' + i18n.t('loadingOperation') : '')" @click="batchOpen = true" />
      </div>
    </div>
    <p v-if="loading && repositories.length === 0" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('dashboardLoading') }}</p>
    <div v-else-if="visible.length === 0" class="empty-panel"><p>{{ i18n.t('noMatchingRepositories') }}</p><button type="button" class="text-action" @click="clear">{{ i18n.t('clearFilters') }}</button></div>
    <TransitionGroup v-else tag="ul" name="repository-reorder" class="repository-collection" :class="preferences.view" @dragover="overCard($event)" @drop="dropCard($event)">
      <li v-for="(repo, index) in visible" :key="repo.id" class="repository-entry" :data-repository-id="repo.id" :draggable="preferences.view === 'cards' && !reorderBlocked" :tabindex="preferences.view === 'cards' ? 0 : undefined" :aria-description="preferences.view === 'cards' ? i18n.t('repositoryDragOrder') : undefined" :class="{ 'is-dragging': dragging === repo.id, 'is-drop-target': dropTarget === repo.id && dragging !== repo.id }" @dragstart="startDrag(repo.id, $event)" @dragend="endDrag" @keydown.alt.up.prevent="reorder(repo.id, visible[index - 1]?.id)" @keydown.alt.down.prevent="reorder(repo.id, visible[index + 1]?.id)">
        <span class="repository-position" :aria-label="i18n.t('repositoryExecutionPosition') + ': ' + positions.get(repo.id)">{{ positions.get(repo.id) }}</span>
        <input type="checkbox" :aria-label="i18n.t('selectRepository') + ': ' + repo.name" :checked="selectedIds.includes(repo.id)" @change="preferences.toggleSelection(scopeKey, repo.id)" />
        <RouterLink class="repository-open-link" :to="repositoryUrl(repo.id)" :draggable="false" @contextmenu="context(repo, $event)" @keydown="context(repo, $event)" @click="preferences.repositoryTabs[repo.id] = 'history'"><strong :class="{ 'has-local-changes': !!repo.status && repo.status.changedFiles > 0 }" :style="appearance.style('repository:' + repo.id)"><span v-if="repo.status && repo.status.changedFiles > 0" class="local-changes-dot" aria-hidden="true" />{{ appearance.name(repo.id, repo.name) }}</strong><small>{{ repo.localPath }}</small></RouterLink>
        <span class="repository-branch" :title="repo.status?.branch">{{ repo.status ? (repo.status.isDetached ? i18n.t('gitDetached') : repo.status.branch) : '—' }}</span>
        <span class="repository-state" :class="repo.state" :title="repo.error ?? undefined" :aria-busy="!!actions.busy[repo.id] || loadingState.repositoryBusy(repo.id)"><template v-if="actions.busy[repo.id] || loadingState.repositoryBusy(repo.id)"><CosmicProgressSpinner v-if="!loadingState.operations.some(item => item.repositoryId === repo.id && item.uncertain)" variant="ring" size="xs" />{{ i18n.t(loadingState.operations.some(item => item.repositoryId === repo.id && item.uncertain) ? 'loadingUncertainShort' : 'loadingOperation') }}</template><template v-else>{{ i18n.t(labels[repo.state]) }}</template></span>
        <span class="repository-divergence" :title="i18n.t('localTracking')">↓ {{ repo.status?.behind ?? '—' }} · ↑ {{ repo.status?.ahead ?? '—' }}</span>
        <button type="button" class="favorite-action" :aria-label="i18n.t('favoriteRepository') + ': ' + repo.name" :aria-pressed="preferences.favorites.includes(repo.id)" @click="preferences.toggleFavorite(repo.id)"><MaterialIcon :name="preferences.favorites.includes(repo.id) ? 'star' : 'star_border'" /></button>
        <div v-if="preferences.view === 'list'" class="repository-order-controls" role="group" :aria-label="i18n.t('repositoryExecutionOrder') + ': ' + repo.name">
          <CosmicButton class="repository-move-up" cosmic-icon="chevron-down" severity="secondary" :aria-label="i18n.t('repositoryMoveUp') + ': ' + repo.name" :title="i18n.t('repositoryMoveUp')" :disabled="reorderBlocked || index === 0" @click="reorder(repo.id, visible[index - 1]?.id)" />
          <CosmicButton class="repository-move-down" cosmic-icon="chevron-down" severity="secondary" :aria-label="i18n.t('repositoryMoveDown') + ': ' + repo.name" :title="i18n.t('repositoryMoveDown')" :disabled="reorderBlocked || index === visible.length - 1" @click="reorder(repo.id, visible[index + 1]?.id)" />
        </div>
        <p v-if="repo.error" class="repository-row-error" role="alert">{{ repo.error }}</p>
      </li>
    </TransitionGroup>
    <small class="muted">{{ i18n.t('localTracking') }}</small>
    <BatchOperationDialog v-if="batchActions && batchOpen" :operation="batchKind" :repositories="orderedRepositories" :workspace-id="workspaceId ?? 0" :initial-selection="batchSelection" @close="batchOpen = false" />
  </section>
</template>
<style scoped>
.repository-status-filter, .repository-sort-filter { font-size:.85rem; min-width:10rem; }
.bulk-toolbar { display:grid; grid-template-columns:minmax(0, 1fr); gap:.65rem; }
.bulk-toolbar > label { width:100%; }
.bulk-actions { display:flex; flex-wrap:wrap; align-items:stretch; width:100%; margin-left:0; gap:.5rem; }
.bulk-actions > * { flex:1 1 8rem; min-width:0; }
.batch-selection-card { display:flex; align-items:center; justify-content:center; gap:.5rem; padding:.5rem .7rem; border:1px solid var(--gc-border); border-radius:.45rem; background:var(--gc-surface); }
.batch-selection-card strong { color:var(--gc-violet); font-size:1.2rem; }
.batch-selection-card span { font-size:.75rem; }
.batch-scope { align-items:center; }
</style>
