<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { onUnmounted, ref, watch } from 'vue';
import { RepositoryHistoryApiService } from '../../../core/repositories/repository-history-api.service';
import type { CommitDetails } from '../../../core/repositories/models/repository-history.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import AuthorAvatar from '../../../shared/components/author-avatar/AuthorAvatar.vue';
import CommitFileBrowser from '../commit-file-browser/CommitFileBrowser.vue';
const props = defineProps<{ repositoryId: number; workspaceId: number; sha: string }>();
const i18n = useLanguageStore(); const api = new RepositoryHistoryApiService(() => i18n.language, i18n.t);
const details = ref<CommitDetails>(); const loading = ref(false); const error = ref(''); const tab = ref<'commit' | 'changes' | 'tree'>('commit'); const focus = ref(''); let controller: AbortController | undefined;
async function load() { controller?.abort(); const signal = (controller = new AbortController()).signal; loading.value = true; details.value = undefined; error.value = ''; try { const result = await api.getCommit(props.workspaceId, props.repositoryId, props.sha, signal); if (!signal.aborted) { if (!result.result) throw new Error(); details.value = result.result; } } catch(cause) { if (!signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('branchError'); } finally { if (!signal.aborted) loading.value = false; } }
watch(() => [props.repositoryId, props.workspaceId, props.sha], load, { immediate: true }); onUnmounted(() => controller?.abort());
useLoadingScope(() => loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template><section class="rebase-preview"><nav><button v-for="item in (['commit','changes','tree'] as const)" :key="item" type="button" :aria-pressed="tab === item" @click="tab = item">{{ i18n.t(item === 'commit' ? 'commitTab' : item === 'changes' ? 'commitChangesTab' : 'commitTreeTab') }}</button></nav><p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('historyLoading') }}</p><p v-if="error" role="alert">{{ error }} <button type="button" @click="load">{{ i18n.t('diffRetry') }}</button></p><template v-if="details"><div v-if="tab === 'commit'" class="rebase-author"><AuthorAvatar :name="details.commit.author" :email="details.commit.email" /><div><strong>{{ details.commit.author }}</strong><p>{{ details.commit.email }} · {{ details.commit.authoredAt }}</p><code>{{ details.commit.sha }}</code><pre>{{ details.commit.message }}</pre></div></div><CommitFileBrowser v-else :repository-id="repositoryId" :workspace-id="workspaceId" :details="details" :mode="tab === 'changes' ? 'changes' : 'tree'" :focus-path="focus" @show-tree="focus = $event; tab = 'tree'" /></template></section></template>
<style scoped>
.rebase-preview { min-height: 15rem; max-height: 48vh; overflow: auto; border-top: 1px solid var(--gc-border); }
nav, .rebase-author { display: flex; gap: 1rem; padding: .75rem; }
pre { white-space: pre-wrap; } button { color: var(--gc-text); background: var(--gc-surface); border: 1px solid var(--gc-border); padding: .4rem; } [aria-pressed='true'] { border-bottom-color: var(--gc-primary); }
</style>
