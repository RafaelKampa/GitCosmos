<script setup lang="ts">
import nexusIcon from '../../shared/assets/icons/actions/cosmic-violet/git-workspace-cosmic-violet.svg';
import repositoriesIcon from '../../shared/assets/icons/actions/cosmic-violet/git-all-repositories-cosmic-violet.svg';
import MaterialIcon from '../../shared/components/material-icon/MaterialIcon.vue';
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useLanguageStore } from '../../core/i18n/language.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import ExplorerRepositoryNode from './ExplorerRepositoryNode.vue';
import CompactSearch from '../../shared/components/compact-search/CompactSearch.vue';
import WorkspaceContextMenu from './WorkspaceContextMenu.vue';
import RepositoryContextMenu from './RepositoryContextMenu.vue';
import { useExplorerAppearance } from '../../core/preferences/explorer-appearance.store';
const i18n = useLanguageStore(); const explorer = useExplorerStore(); const preferences = useExplorerPreferences();
const closed = ref<number[]>([]);
const appearance = useExplorerAppearance(); const menu = computed({ get: () => preferences.workspaceContext, set: value => { preferences.workspaceContext = value; } });
function openWorkspace(workspace: { id: number; name: string }, event: MouseEvent | KeyboardEvent) { if (event instanceof KeyboardEvent && event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); preferences.openWorkspaceContext({ workspaceId: workspace.id, name: workspace.name, x: event instanceof MouseEvent ? event.clientX : rect.left, y: event instanceof MouseEvent ? event.clientY : rect.bottom }); }
const workspaceSearch = ref<Record<number, string>>({});
function repositoriesFor(workspaceId: number) { const query = (workspaceSearch.value[workspaceId] ?? '').trim().toLocaleLowerCase(); return explorer.index.repositories.filter(repo => repo.workspaceIds.includes(workspaceId) && (appearance.name(repo.id, repo.name).toLocaleLowerCase().includes(query) || repo.localPath.toLocaleLowerCase().includes(query))); }
defineProps<{ activeRepositoryId?: number }>();
const ungrouped = computed(() => explorer.index.repositories.filter(repo => repo.workspaceIds.length === 0));
function toggle(id: number) { closed.value = closed.value.includes(id) ? closed.value.filter(value => value !== id) : [...closed.value, id]; }
</script>
<template>
<aside id="explorer-sidebar" class="explorer-sidebar" :inert="preferences.collapsed ? true : undefined" :aria-label="i18n.t('explorer')">

<nav :aria-label="i18n.t('navigation')">
  <RouterLink to="/" class="explorer-root">
<img class="sidebar-action-icon" :src="nexusIcon" alt="" aria-hidden="true" />{{ i18n.t('missionControl') }}</RouterLink>
<RouterLink to="/repositories" class="explorer-root">
<img class="sidebar-action-icon" :src="repositoriesIcon" alt="" aria-hidden="true" />{{ i18n.t('allRepositories') }}</RouterLink>
  <div v-if="explorer.index.workspaces.length" class="explorer-section-label">
<span>{{ i18n.t('workspaces') }}</span>
<RouterLink to="/workspaces" :aria-label="i18n.t('manageWorkspaces')"><MaterialIcon name="add" /></RouterLink>
</div>
  <p v-if="explorer.loading" class="explorer-feedback">{{ i18n.t('explorerLoading') }}</p>
<div v-if="explorer.error" class="explorer-feedback">
<p role="alert">{{ explorer.error }}</p>
<button class="text-action" @click="explorer.refresh">{{ i18n.t('diffRetry') }}</button>
</div>
  <div v-for="workspace in explorer.index.workspaces" :key="workspace.id" class="explorer-workspace">
<div class="explorer-workspace-heading">
<button class="tree-toggle" type="button" :aria-label="i18n.t('toggleWorkspace') + ': ' + workspace.name" :aria-expanded="!closed.includes(workspace.id)" @click="toggle(workspace.id)"><MaterialIcon :name="closed.includes(workspace.id) ? 'chevron_right' : 'expand_more'" /></button>
<RouterLink :to="'/workspaces/' + workspace.id" :class="{ 'has-local-changes': explorer.changedWorkspaceIds.includes(workspace.id) }" :style="appearance.style('workspace:' + workspace.id)" @contextmenu="openWorkspace(workspace, $event)" @keydown="openWorkspace(workspace, $event)"><span v-if="explorer.changedWorkspaceIds.includes(workspace.id)" class="local-changes-dot" aria-hidden="true" />{{ workspace.name }}</RouterLink>
</div>
<CompactSearch v-if="!closed.includes(workspace.id)" class="workspace-search" :model-value="workspaceSearch[workspace.id] || ''" :context="workspace.name" @update:model-value="workspaceSearch[workspace.id] = $event" />
<ul v-if="!closed.includes(workspace.id)">
<ExplorerRepositoryNode v-for="repo in repositoriesFor(workspace.id)" :key="repo.id" :repository-id="repo.id" :workspace-id="workspace.id" :name="repo.name" :active="activeRepositoryId === repo.id" :to="'/workspaces/' + workspace.id + '/repositories/' + repo.id" />
</ul>
</div>
<div class="explorer-section-label">{{ i18n.t(explorer.index.workspaces.length ? 'ungrouped' : 'repositoriesMetric') }}</div>
<ul class="explorer-ungrouped">
<ExplorerRepositoryNode v-for="repo in ungrouped" :key="repo.id" :repository-id="repo.id" :name="repo.name" :active="activeRepositoryId === repo.id" :to="'/repositories/' + repo.id" />
</ul>
<p v-if="!explorer.loading && !explorer.error && explorer.index.workspaces.length > 0 && ungrouped.length === 0" class="explorer-feedback">{{ i18n.t('ungroupedEmpty') }}</p>
  <button type="button" class="explorer-root operations-toggle" :aria-expanded="preferences.operationsOpen" aria-controls="operations-drawer" @click="preferences.operationsOpen = !preferences.operationsOpen">
<MaterialIcon name="history" />{{ i18n.t('operations') }}</button>
</nav>
<WorkspaceContextMenu v-if="menu" v-bind="menu" @close="menu = null" @expand="value => closed = value ? closed.filter(id => id !== menu!.workspaceId) : [...new Set([...closed, menu!.workspaceId])]" />
<RepositoryContextMenu v-if="preferences.repositoryContext" v-bind="preferences.repositoryContext" @close="preferences.repositoryContext = null" />
</aside>
</template>
<style scoped>
.sidebar-action-icon{width:1.25rem;height:1.25rem;flex-shrink:0}
.workspace-search { margin: .3rem .6rem .4rem 1.8rem; }
</style>
