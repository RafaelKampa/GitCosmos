<script setup lang="ts">
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import MaterialIcon from '../../../shared/components/material-icon/MaterialIcon.vue';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { CatalogRepository } from '../../../core/catalog/catalog.model';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import SummaryMetrics from '../../../shared/components/summary-metrics/SummaryMetrics.vue';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';

const props = defineProps<{ repositories: readonly CatalogRepository[]; scopeKey: string; workspaceId?: number; loading: boolean }>();
const i18n = useLanguageStore(); const preferences = useExplorerPreferences();
const appearance = useExplorerAppearance();
const loadingState = useLoadingStore(); const actions = useRepositoryActions();
const filters = computed(() => preferences.scope(props.scopeKey));
const visible = computed(() => props.repositories.filter(repo =>
  (appearance.name(repo.id, repo.name) + ' ' + repo.localPath + ' ' + (repo.status?.branch ?? '')).toLocaleLowerCase().includes(filters.value.search.toLocaleLowerCase())
  && (filters.value.status === 'all' || repo.state === filters.value.status)
  && (!filters.value.favoritesOnly || preferences.favorites.includes(repo.id)))
  .sort((a, b) => appearance.name(a.id, a.name).localeCompare(appearance.name(b.id, b.name), i18n.language) * (filters.value.sort === 'descending' ? -1 : 1)));
const selectedIds = computed(() => preferences.selected[props.scopeKey] ?? []);
const selectedCount = computed(() => props.repositories.filter(repo => selectedIds.value.includes(repo.id)).length);
const allVisible = computed(() => visible.value.length > 0 && visible.value.every(repo => selectedIds.value.includes(repo.id)));
const labels = { clean: 'gitClean', modified: 'gitModified', conflicted: 'gitConflicted', unavailable: 'gitUnavailable', unknown: 'statusUnknown' } as const;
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
      <select v-model="filters.status" :aria-label="i18n.t('filterStatus')">
        <option value="all">{{ i18n.t('allStates') }}</option>
        <option v-for="(label, state) in labels" :key="state" :value="state">{{ i18n.t(label) }}</option>
      </select>
      <select v-model="filters.sort" :aria-label="i18n.t('sortRepositories')"><option value="name">A → Z</option><option value="descending">Z → A</option></select>
      <button type="button" class="icon-action" :aria-pressed="filters.favoritesOnly" :aria-label="i18n.t('favoritesOnly')" @click="filters.favoritesOnly = !filters.favoritesOnly"><MaterialIcon name="star_border" /></button>
      <div class="view-toggle" role="group" :aria-label="i18n.t('repositoryView')">
        <button type="button" :aria-pressed="preferences.view === 'list'" @click="preferences.view = 'list'">☷ {{ i18n.t('listView') }}</button>
        <button type="button" :aria-pressed="preferences.view === 'cards'" @click="preferences.view = 'cards'">▦ {{ i18n.t('cardsView') }}</button>
      </div>
    </div>
    <div class="bulk-toolbar">
      <label><input type="checkbox" :checked="allVisible" :disabled="loading || visible.length === 0" @change="preferences.selectVisible(scopeKey, visible.map(repo => repo.id), !allVisible)" />{{ i18n.t('selectVisible') }}</label>
      <span>{{ selectedCount }} {{ i18n.t('selectedRepositories') }}</span>
      <div class="bulk-actions" :title="i18n.t('operationsUpcoming')"><button disabled>Fetch {{ i18n.t('selectionScope') }}</button><button disabled>Pull {{ i18n.t('selectionScope') }}</button><button disabled>Push {{ i18n.t('selectionScope') }}</button></div>
    </div>
    <p v-if="loading && repositories.length === 0" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('dashboardLoading') }}</p>
    <div v-else-if="visible.length === 0" class="empty-panel"><p>{{ i18n.t('noMatchingRepositories') }}</p><button type="button" class="text-action" @click="clear">{{ i18n.t('clearFilters') }}</button></div>
    <ul v-else class="repository-collection" :class="preferences.view">
      <li v-for="repo in visible" :key="repo.id" class="repository-entry">
        <input type="checkbox" :aria-label="i18n.t('selectRepository') + ': ' + repo.name" :checked="selectedIds.includes(repo.id)" @change="preferences.toggleSelection(scopeKey, repo.id)" />
        <RouterLink class="repository-open-link" :to="repositoryUrl(repo.id)" @contextmenu="context(repo, $event)" @keydown="context(repo, $event)" @click="preferences.repositoryTabs[repo.id] = 'history'"><strong :class="{ 'has-local-changes': !!repo.status && repo.status.changedFiles > 0 }" :style="appearance.style('repository:' + repo.id)"><span v-if="repo.status && repo.status.changedFiles > 0" class="local-changes-dot" aria-hidden="true" />{{ appearance.name(repo.id, repo.name) }}</strong><small>{{ repo.localPath }}</small></RouterLink>
        <span class="repository-branch" :title="repo.status?.branch">{{ repo.status ? (repo.status.isDetached ? i18n.t('gitDetached') : repo.status.branch) : '—' }}</span>
        <span class="repository-state" :class="repo.state" :title="repo.error ?? undefined" :aria-busy="!!actions.busy[repo.id] || loadingState.repositoryBusy(repo.id)"><template v-if="actions.busy[repo.id] || loadingState.repositoryBusy(repo.id)"><CosmicProgressSpinner v-if="!loadingState.operations.some(item => item.repositoryId === repo.id && item.uncertain)" variant="ring" size="xs" />{{ i18n.t(loadingState.operations.some(item => item.repositoryId === repo.id && item.uncertain) ? 'loadingUncertainShort' : 'loadingOperation') }}</template><template v-else>{{ i18n.t(labels[repo.state]) }}</template></span>
        <span class="repository-divergence" :title="i18n.t('localTracking')">↓ {{ repo.status?.behind ?? '—' }} · ↑ {{ repo.status?.ahead ?? '—' }}</span>
        <button type="button" class="favorite-action" :aria-label="i18n.t('favoriteRepository') + ': ' + repo.name" :aria-pressed="preferences.favorites.includes(repo.id)" @click="preferences.toggleFavorite(repo.id)"><MaterialIcon :name="preferences.favorites.includes(repo.id) ? 'star' : 'star_border'" /></button>
        <p v-if="repo.error" class="repository-row-error" role="alert">{{ repo.error }}</p>
      </li>
    </ul>
    <small class="muted">{{ i18n.t('localTracking') }} · {{ i18n.t('operationsUpcoming') }}</small>
  </section>
</template>
