<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import GitIcon from '../../../shared/components/git-icon/GitIcon.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useGitGroups } from '../../../core/preferences/git-groups.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import type { SidebarResources } from '../../../core/repositories/models/repository-branch.model';
import { ApiError } from '../../../core/api/api-error';
import { sameSnapshot } from '../../../shared/utils/same-snapshot';
import RepositoryResourceMenu from './RepositoryResourceMenu.vue';
const props = defineProps<{ repositoryId: number; workspaceId: number; kind: 'tags' | 'submodules'; search: string }>();
const i18n = useLanguageStore(); const groups = useGitGroups(); const preferences = useExplorerPreferences(); const explorer = useExplorerStore(); const router = useRouter();
const api = new RepositoryBranchApiService(() => i18n.language, i18n.t); const data = ref<SidebarResources | null>(null); const loading = ref(false); const error = ref(''); let controller: AbortController | undefined;
const context = ref<{ item: { name: string; sha: string }; x: number; y: number } | null>(null);
function openMenu(event: MouseEvent, item: { name: string; sha: string }) { event.preventDefault(); event.stopPropagation(); context.value = { item, x: event.clientX, y: event.clientY }; }
function menuKey(event: KeyboardEvent, item: { name: string; sha: string }) { if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); const box = (event.currentTarget as HTMLElement).getBoundingClientRect(); context.value = { item, x: box.left, y: box.bottom }; }
function menuChanged() { context.value = null; void load(); }
const items = computed(() => {
  const entries = props.kind === 'tags' ? (data.value?.references ?? []).filter(item => item.reference.startsWith('refs/tags/')).map(item => ({ name: item.reference.slice(10), reference: item.reference, sha: item.sha })) : (data.value?.submodules ?? []).map(name => ({ name, reference: name, sha: '' }));
  return groups.order(entries.filter(item => (item.name + ' ' + item.sha).toLocaleLowerCase().includes(props.search.trim().toLocaleLowerCase())), props.repositoryId, props.kind, item => item.name, item => item.reference, i18n.language);
});
async function load(background = false) { if (background && (loading.value || context.value)) return; controller?.abort(); const current = new AbortController(); controller = current; if (!background) { loading.value = true; data.value = null; } error.value = ''; try { const result = await api.getSidebar(props.repositoryId, props.workspaceId, current.signal); if (current.signal.aborted) return; if (!result.result) throw new Error(); if (!sameSnapshot(data.value, result.result)) data.value = result.result; } catch (cause) { if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); } finally { if (!current.signal.aborted) loading.value = false; } }
function select(item: { reference: string; sha: string }) { groups.markUsed(props.repositoryId, item.reference); preferences.repositoryTabs[props.repositoryId] = 'history'; preferences.historyNavigation[props.repositoryId] = { branch: '', sha: item.sha, revision: (preferences.historyNavigation[props.repositoryId]?.revision ?? 0) + 1 }; void router.push(props.workspaceId ? `/workspaces/${props.workspaceId}/repositories/${props.repositoryId}` : `/repositories/${props.repositoryId}`); }
watch([() => props.repositoryId, () => props.workspaceId, () => i18n.language, () => preferences.resourceVersions[props.repositoryId]], () => load(), { immediate: true });
watch(() => explorer.localVersions[props.repositoryId], () => load(true)); onUnmounted(() => controller?.abort());
watch([() => props.repositoryId, () => props.workspaceId, () => props.kind], () => { context.value = null; });
useLoadingScope(() => loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template><section class="repository-resources"><p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('branchLoading') }}</p><template v-else><p v-if="error" role="alert">{{ error }} <button @click="load()">{{ i18n.t('diffRetry') }}</button></p><ul v-if="data"><li v-for="item in items" :key="item.reference"><button v-if="kind === 'tags'" :title="item.name + '\n' + item.sha" @click="select(item)" @contextmenu="openMenu($event, item)" @keydown="menuKey($event, item)"><GitIcon kind="tag" />{{ item.name }}</button><span v-else tabindex="0" :title="item.name" @contextmenu="openMenu($event, item)" @keydown="menuKey($event, item)"><GitIcon kind="submodule" />{{ item.name }}</span></li></ul><p v-if="!error && !items.length">{{ i18n.t('groupEmpty') }}</p></template></section><RepositoryResourceMenu v-if="context" :key="repositoryId + '/' + workspaceId + '/' + context.item.name" :repository-id="repositoryId" :workspace-id="workspaceId" :kind="kind" :item="context.item" :x="context.x" :y="context.y" @close="context = null" @changed="menuChanged" /></template>
<style scoped>.repository-resources ul { list-style: none; padding-left: .65rem; }.repository-resources li { min-width: 0; margin-block: .2rem; }.repository-resources button,.repository-resources span { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; background: transparent; color: var(--gc-text); font-size: .8rem; }.repository-resources p { color: var(--gc-text-muted); font-size: .75rem; }</style>
