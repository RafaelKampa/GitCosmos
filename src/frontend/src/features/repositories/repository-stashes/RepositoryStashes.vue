<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import GitIcon from '../../../shared/components/git-icon/GitIcon.vue';
import { RepositoryStashApiService } from '../../../core/repositories/repository-stash-api.service';
import type { GitStash, GitStashList } from '../../../core/repositories/models/repository-stash.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { ApiError } from '../../../core/api/api-error';
import CommitContextMenu from '../commit-context-menu/CommitContextMenu.vue';
import type { GitCommit } from '../../../core/repositories/models/repository-history.model';
import { sameSnapshot } from '../../../shared/utils/same-snapshot';
const props = withDefaults(defineProps<{ repositoryId: number; workspaceId: number; search?: string }>(), { search: '' });
const i18n = useLanguageStore(); const preferences = useExplorerPreferences(); const router = useRouter(); const api = new RepositoryStashApiService(() => i18n.language, i18n.t);
const list = ref<GitStashList | null>(null); const loading = ref(false); const error = ref('');
const menu = ref<{ commit: GitCommit; x: number; y: number; apply: boolean; key: number } | null>(null); let menuKey = 0;
function context(entry: GitStash, event: MouseEvent | KeyboardEvent, apply = false) { if (event instanceof KeyboardEvent && event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return; event.preventDefault(); event.stopPropagation(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); menu.value = { commit: { sha: entry.sha, subject: entry.message, message: entry.message, author: '', email: '', authoredAt: entry.createdAt, parents: [], refs: entry.reference, stashReference: entry.reference }, x: event instanceof MouseEvent ? event.clientX : rect.left, y: event instanceof MouseEvent ? event.clientY : rect.bottom, apply, key: ++menuKey }; }
watch(() => useExplorerStore().localVersions[props.repositoryId], () => load(true));
const formatter = computed(() => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'medium' }));
const entries = computed(() => list.value?.entries.filter(entry => (entry.message + ' ' + entry.reference + ' ' + entry.sha).toLocaleLowerCase().includes(props.search.trim().toLocaleLowerCase())) ?? []);
let request: AbortController | undefined;
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('stashReadError'); }
async function load(background = false) {
  if (background && loading.value) return;
  request?.abort(); const current = new AbortController(); request = current; if (!background) { loading.value = true; list.value = null; } error.value = '';
  try { const response = await api.read(props.repositoryId, props.workspaceId, current.signal); if (!current.signal.aborted) { if (!response.result) throw new Error(); if (!sameSnapshot(list.value, response.result)) list.value = response.result; } }
  catch (cause) { if (!current.signal.aborted) error.value = failure(cause); }
  finally { if (!current.signal.aborted) loading.value = false; }
}
function open(entry: GitStash) {
  preferences.historyNavigation[props.repositoryId] = { branch: '', sha: entry.sha, revision: (preferences.historyNavigation[props.repositoryId]?.revision ?? 0) + 1, stash: true };
  preferences.repositoryTabs[props.repositoryId] = 'history';
  void router.push(props.workspaceId ? `/workspaces/${props.workspaceId}/repositories/${props.repositoryId}` : `/repositories/${props.repositoryId}`);
}
watch([() => props.repositoryId, () => props.workspaceId, () => i18n.language, () => preferences.stashVersions[props.repositoryId], () => preferences.repositoryVersions[props.repositoryId], () => preferences.resourceVersions[props.repositoryId]], () => load(), { immediate: true });
onUnmounted(() => { request?.abort(); });
useLoadingScope(() => loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <section class="repository-stashes" :aria-label="i18n.t('repositoryStashes')" :aria-busy="loading">
    <p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('stashLoading') }}</p><div v-if="error"><p role="alert">{{ error }}</p><button class="stash-retry" @click="load()">{{ i18n.t('diffRetry') }}</button></div>
    <ul v-if="list"><li v-for="entry in entries" :key="entry.reference"><button class="stash-entry" :aria-pressed="preferences.historyNavigation[repositoryId]?.sha === entry.sha && preferences.historyNavigation[repositoryId]?.stash === true" :title="entry.message + '\n' + entry.reference + '\n' + entry.sha + '\n' + formatter.format(new Date(entry.createdAt))" @click="open(entry)" @contextmenu="context(entry, $event)" @keydown="context(entry, $event)" @dblclick="context(entry, $event, true)"><GitIcon kind="stash" /><span>{{ entry.message }}</span><small>{{ entry.reference }}</small></button></li></ul>
    <p v-if="list && !entries.length">{{ i18n.t(search.trim() ? 'searchNoResults' : 'stashEmpty') }}</p><p v-if="list?.hasMore">{{ i18n.t('stashListLimit') }}</p>
    <CommitContextMenu v-if="menu" v-bind="menu" :repository-id="repositoryId" :workspace-id="workspaceId" @close="menu = null" />
  </section>
</template>
<style scoped>
.repository-stashes { padding: .3rem .2rem .5rem var(--gc-tree-indent); font-size: .75rem; }
ul { padding: .2rem 0 .2rem .4rem; margin: 0; list-style: none; }
.stash-entry { display: grid; width: 100%; min-width: 0; grid-template-columns: auto minmax(0, 1fr); gap: .25rem; margin-top: .3rem; }
.stash-entry > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stash-entry small { grid-column: 2; color: var(--gc-text-muted); }
button { color: var(--gc-text); background: var(--gc-surface); border: 1px solid var(--gc-border); border-radius: .3rem; padding: .35rem .45rem; text-align: left; }
.stash-entry:hover, .stash-entry[aria-pressed='true'] { background: var(--gc-selection-bg); }
[role='alert'] { color: var(--gc-danger); }
</style>
