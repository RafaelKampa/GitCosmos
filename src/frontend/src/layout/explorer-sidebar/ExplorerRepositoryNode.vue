<script setup lang="ts">
import MaterialIcon from '../../shared/components/material-icon/MaterialIcon.vue';
import CosmicProgressSpinner from '../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { useLoadingStore } from '../../core/loading/loading.store';
import GitIcon from '../../shared/components/git-icon/GitIcon.vue';
import { computed, ref, useId,watch } from 'vue';
import { RouterLink } from 'vue-router';
import { useLanguageStore } from '../../core/i18n/language.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import RepositoryBranches from '../../features/repositories/repository-branches/RepositoryBranches.vue';
import RepositoryStashes from '../../features/repositories/repository-stashes/RepositoryStashes.vue';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import CompactSearch from '../../shared/components/compact-search/CompactSearch.vue';
import { useRepositoryActions } from '../../core/repositories/repository-actions.store';
import RepositoryGroupActions from '../../features/repositories/repository-groups/RepositoryGroupActions.vue';
import RepositoryResources from '../../features/repositories/repository-groups/RepositoryResources.vue';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
const userPreferences=useUserPreferences();
function initialGroups(){return Object.fromEntries(userPreferences.autoExpandGroups.map(group=>[group,true]));}
import type { GitGroup } from '../../core/preferences/git-groups.store';
import { useExplorerAppearance } from '../../core/preferences/explorer-appearance.store';
const props = withDefaults(defineProps<{ repositoryId: number; workspaceId?: number; name: string; to: string; active: boolean }>(), { workspaceId: 0 });
const appearance = useExplorerAppearance(); const displayName = computed(() => appearance.name(props.repositoryId, props.name));
function openRepository(event: MouseEvent | KeyboardEvent) { if (event instanceof KeyboardEvent && event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); event.stopPropagation(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); preferences.openRepositoryContext({ repositoryId: props.repositoryId, workspaceId: props.workspaceId, name: props.name, x: event instanceof MouseEvent ? event.clientX : rect.left, y: event instanceof MouseEvent ? event.clientY : rect.bottom }); }
const resourceOpen = ref<Record<string, boolean>>(initialGroups());
const loadingState = useLoadingStore();
const groupMenu = ref<{ group: GitGroup; x: number; y: number; key: number } | null>(null); let menuKey = 0;
function openGroup(group: string, event: MouseEvent | KeyboardEvent) { if (group === 'stashes') return; if (event instanceof KeyboardEvent && event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); event.stopPropagation(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); groupMenu.value = { group: group as GitGroup, x: event instanceof MouseEvent ? event.clientX : rect.left, y: event instanceof MouseEvent ? event.clientY : rect.bottom, key: ++menuKey }; resourceOpen.value[group] = true; }
const search = ref(''); const actions = useRepositoryActions();
const i18n = useLanguageStore(); const preferences = useExplorerPreferences(); const id = useId();
const expanded = computed(() => preferences.expandedRepositories[props.to] === true);
watch(expanded,value=>{if(value)resourceOpen.value=initialGroups();});
const explorer = useExplorerStore();
const sections = [
  { key: 'branches', label: 'repositoryBranchesTab', icon: 'branch' },
  { key: 'remotes', label: 'repositoryRemotesTab', icon: 'remote' },
  { key: 'tags', label: 'repositoryTags', icon: 'tag' },
  { key: 'stashes', label: 'repositoryStashes', icon: 'stash' },
  { key: 'submodules', label: 'repositorySubmodules', icon: 'submodule' },
] as const;
</script>

<template>
  <li class="explorer-repository">
    <div class="repository-tree-heading" :class="{ 'explorer-active': active }">
      <button type="button" class="tree-toggle repository-toggle" :aria-expanded="expanded" :aria-controls="id" :aria-label="i18n.t('toggleRepository') + ': ' + name" @click="preferences.expandedRepositories[to] = !expanded; resourceOpen = initialGroups()"><MaterialIcon :name="expanded ? 'expand_more' : 'chevron_right'" /></button>
      <RouterLink class="repository-tree-link" :class="{ 'has-local-changes': explorer.changedRepositoryIds.includes(repositoryId) }" :style="appearance.style('repository:' + repositoryId)" :to="to" :title="displayName" :aria-current="active ? 'page' : undefined" @contextmenu="openRepository" @keydown="openRepository" @click="preferences.repositoryTabs[repositoryId] = 'history'"><span v-if="explorer.changedRepositoryIds.includes(repositoryId)" class="local-changes-dot" aria-hidden="true" />{{ displayName }}</RouterLink>
      <button type="button" class="repository-fetch" :disabled="actions.busy[repositoryId] || loadingState.repositoryBusy(repositoryId)" :title="i18n.t('fetchAndRefresh')" :aria-label="i18n.t('fetchAndRefresh') + ': ' + name" @click="actions.fetch(repositoryId, workspaceId)" :aria-busy="actions.busy[repositoryId] || loadingState.operations.some(item => item.repositoryId === repositoryId && item.mutation && !item.uncertain)"><CosmicProgressSpinner v-if="actions.busy[repositoryId] || loadingState.operations.some(item => item.repositoryId === repositoryId && item.mutation && !item.uncertain)" variant="ring" size="sm" /><GitIcon v-else kind="fetch" /></button>
    </div>
    <p v-if="actions.errors[repositoryId]" class="repository-fetch-error" role="alert">{{ actions.errors[repositoryId] }}</p>
    <ul v-if="expanded" :id="id" class="repository-tree-sections">
      <li><CompactSearch v-model="search" :context="name" /></li>
      <li><RouterLink class="repository-section-link" :to="to" @click="preferences.repositoryTabs[repositoryId] = 'changes'">{{ i18n.t('repositoryChangesTab') }}</RouterLink></li>
      <li><RouterLink class="repository-section-link" :to="to" @click="preferences.repositoryTabs[repositoryId] = 'history'">{{ i18n.t('repositoryHistoryTab') }}</RouterLink></li>
      <li v-for="section in sections" :key="section.key">
        <details class="repository-resource-group" :open="!!search.trim() || resourceOpen[section.key]" @toggle="!search.trim() && (resourceOpen[section.key] = ($event.target as HTMLDetailsElement).open)">
          <summary @contextmenu="openGroup(section.key, $event)" @keydown="openGroup(section.key, $event)"><GitIcon class="resource-icon" :kind="section.icon" />{{ i18n.t(section.label) }}</summary>
          <template v-if="section.key === 'branches' || section.key === 'remotes'"><RepositoryBranches v-if="resourceOpen[section.key] || search.trim()" :repository-id="repositoryId" :workspace-id="workspaceId" :remote-mode="section.key === 'remotes'" :search="search" /></template>
          <template v-else-if="section.key === 'stashes'"><RepositoryStashes v-if="resourceOpen[section.key] || search.trim()" :repository-id="repositoryId" :workspace-id="workspaceId" :search="search" /></template>
          <RepositoryResources v-else-if="resourceOpen[section.key] || search.trim()" :kind="section.key" :repository-id="repositoryId" :workspace-id="workspaceId" :search="search" />
        </details>
      </li>
    </ul>
    <RepositoryGroupActions v-if="groupMenu" v-bind="groupMenu" :repository-id="repositoryId" :workspace-id="workspaceId" @close="groupMenu = null" />
  </li>
</template>

<style scoped>
.repository-tree-heading { display: flex; align-items: center; min-width: 0; border-radius: .3rem; }
.repository-fetch { flex-shrink: 0; padding: .25rem; border: 0; border-radius: .25rem; background: transparent; cursor: pointer; }
.repository-fetch:hover { background: var(--gc-surface-raised); }
.repository-fetch-error { margin: .3rem; color: var(--gc-danger); font-size: .75rem; overflow-wrap: anywhere; }
.repository-toggle { flex: 0 0 1.6rem; min-height: 1.75rem; cursor: pointer; }
.repository-tree-link { display: block; flex: 1; min-width: 0; padding: .35rem .25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--gc-text); font-size: .85rem; }
.explorer-repository > .repository-tree-sections { list-style: none; margin: 0 0 .4rem .7rem; padding: .2rem 0 .2rem var(--gc-tree-indent); border-left: 1px solid var(--gc-divider); }
.repository-section-link { display: block; padding: .3rem .4rem; font-size: .8rem; color: var(--gc-text-muted); }
summary { padding: .35rem .2rem; cursor: pointer; color: var(--gc-text); font-size: .8rem; }
summary:focus-visible { outline: 2px solid var(--gc-violet); outline-offset: -2px; }
.resource-icon { display: inline-block; width: 1.2rem; color: var(--gc-text-muted); }
.repository-resource-notice { margin: .2rem .4rem .5rem; padding-left: .5rem; color: var(--gc-text-muted); font-size: .75rem; line-height: 1.4; }
</style>
