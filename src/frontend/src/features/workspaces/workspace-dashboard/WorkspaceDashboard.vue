<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { WorkspaceDashboardApiService } from '../../../core/workspaces/workspace-dashboard-api.service';
import type { WorkspaceDashboardResponse } from '../../../core/workspaces/models/responses/workspace-dashboard-response.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import RepositoryOverview from '../../explorer/repository-overview/RepositoryOverview.vue';
import WorkspaceRepositoriesDialog from '../workspace-repositories-dialog/WorkspaceRepositoriesDialog.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import FetchOptions from '../../../shared/components/fetch-options/FetchOptions.vue';
import GitContextSettingsDialog from '../../profiles/profile-context-settings/GitContextSettingsDialog.vue';
import fetchIcon from '../../../shared/assets/icons/git/git-fetch-cosmic-violet.svg';
import settingsIcon from '../../../shared/assets/icons/actions/git-settings-cosmic-violet.svg';
import orbitIcon from '../../../shared/assets/icons/git/git-orbit-planet-cosmic-violet.svg';
const WorkspaceActivity=defineAsyncComponent(()=>import('../workspace-activity/WorkspaceActivity.vue'));

const props = defineProps<{ workspaceId: number }>();
const emit = defineEmits<{ catalogChanged: [] }>();
const i18n = useLanguageStore();
const explorer = useExplorerStore();
const appearance = useExplorerAppearance();
const api = new WorkspaceDashboardApiService(() => i18n.language, i18n.t);
const dashboard = ref<WorkspaceDashboardResponse | null>(null);
const loading = ref(true);
const error = ref('');
const managing = ref(false);
const settingsOpen = ref(false);
const tab = ref<'history'|'changes'|'repositories'>('history');
const overview = ref<InstanceType<typeof RepositoryOverview> | null>(null);
const repositories = computed(() => dashboard.value?.repositories.map(repo => ({ ...repo, name:appearance.name(repo.id,repo.name), workspaceIds: [props.workspaceId] })) ?? []);
let request: AbortController | undefined;
async function load(preserveDashboard = false) {
  request?.abort();
  const current = new AbortController();
  request = current;
  if (dashboard.value?.workspaceId !== props.workspaceId) dashboard.value = null;
  loading.value = true; error.value = '';
  try {
    const response = await api.getDashboard(props.workspaceId, current.signal);
    if (!current.signal.aborted) {
      if (!response.result) throw new ApiError(i18n.t('dashboardError'));
      dashboard.value = response.result;
    }
  } catch (cause: unknown) {
    if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('dashboardError');
  } finally { if (!current.signal.aborted) loading.value = false; }
}
onMounted(load);
watch(() => explorer.index, snapshot => {
  if (!dashboard.value) return;
  const membership = snapshot.workspaces.some(item => item.id === props.workspaceId);
  dashboard.value = { ...dashboard.value, name:snapshot.workspaces.find(item=>item.id===props.workspaceId)?.name??dashboard.value.name, repositories: dashboard.value.repositories.filter(repo => !membership || snapshot.repositories.some(item => item.id === repo.id && item.workspaceIds.includes(props.workspaceId))).map(repo => {
    const current = snapshot.repositories.find(item => item.id === repo.id && item.localPath === repo.localPath);
    return current && current.state !== 'unknown' ? { ...repo, status: current.status, state: current.state, error: current.error } : repo;
  }) };
});
watch([() => props.workspaceId, () => i18n.language], () => load());
onUnmounted(() => request?.abort());
useLoadingScope(() => loading.value, { blocking: true, label: 'dashboardLoading' });
</script>
<template>
  <section class="workspace-dashboard" :aria-busy="loading">
    <div class="workspace-page-top"><RouterLink class="overview-back" to="/">{{ i18n.t('missionControl') }}</RouterLink><button type="button" class="context-settings-trigger" :title="i18n.t('workspaceSettings')" :aria-label="i18n.t('workspaceSettings')" :disabled="loading || !dashboard" @click="settingsOpen = true"><img :src="settingsIcon" alt="" aria-hidden="true" /></button></div>
    <div class="page-heading">
<div>
<h1><span v-if="explorer.changedWorkspaceIds.includes(workspaceId)" class="local-changes-dot" aria-hidden="true" />{{ dashboard ? dashboard.name : i18n.t('dashboardTitle') }}</h1>
<p class="page-description">{{ i18n.t('workspaceOverview') }}</p>
</div>
<div class="page-actions">
<div class="workspace-fetch-actions"><button class="workspace-git-action" type="button" :disabled="loading || !repositories.length" @click="overview?.openBatch('fetch', true)"><img :src="fetchIcon" alt="" aria-hidden="true" /><span>{{ i18n.t('workspaceFetchAll') }}</span></button><FetchOptions :disabled="loading" @local="load(true)" /></div>
<button class="workspace-git-action" type="button" :disabled="!dashboard || loading" @click="managing = true"><img :src="orbitIcon" alt="" aria-hidden="true" /><span>{{ i18n.t('workspaceRepositoriesButton') }}</span></button>
</div>
</div>
    <p v-if="error" role="alert">{{ error }}</p>
    <nav class="workspace-tabs" :aria-label="i18n.t('repositorySections')"><button v-for="item in (['history','changes','repositories'] as const)" :key="item" :aria-pressed="tab===item" @click="tab=item">{{ i18n.t(item==='history'?'repositoryHistoryTab':item==='changes'?'repositoryChangesTab':'workspaceRepositoriesButton') }}</button></nav>
    <div v-if="!error" v-show="tab==='repositories'" class="workspace-repositories-overview"><RepositoryOverview ref="overview" :repositories="repositories" :workspace-id="workspaceId" :scope-key="'workspace:' + workspaceId" :loading="loading" /></div>
    <div v-if="dashboard&&!loading&&!error" v-show="tab!=='repositories'" class="workspace-activity-container"><WorkspaceActivity :workspace-id="workspaceId" :repositories="repositories" :mode="tab==='changes'?'changes':'history'" /></div>
    <p v-if="dashboard && !loading && !error && repositories.length === 0" class="muted">{{ i18n.t('dashboardEmpty') }}</p>
    <WorkspaceRepositoriesDialog v-if="managing && dashboard && !loading && !error" :workspace="{ id: workspaceId, name: dashboard.name }" @close="managing = false" @changed="load(); emit('catalogChanged')" />
    <GitContextSettingsDialog v-if="settingsOpen && dashboard" :visible="settingsOpen" kind="workspace" :workspace-id="workspaceId" :context-name="dashboard.name" @close="settingsOpen = false" />
  </section>
</template>
<style scoped>
.workspace-tabs{display:flex;gap:.5rem;margin-block:1rem}.workspace-tabs button{flex:1;padding:.65rem;background:var(--gc-surface);color:var(--gc-text);border:1px solid var(--gc-border);border-radius:.4rem}.workspace-tabs button[aria-pressed=true]{background:var(--gc-selection-bg);border-color:var(--gc-violet)}
.workspace-page-top { display:flex; justify-content:space-between; align-items:center; }
.context-settings-trigger { display:inline-flex; align-items:center; justify-content:center; width:2.5rem; height:2.5rem; border:1px solid var(--gc-border); border-radius:.45rem; background:var(--gc-surface); cursor:pointer; }
.context-settings-trigger img { width:1.5rem; height:1.5rem; }
.context-settings-trigger:hover:not(:disabled) { background:var(--gc-surface-raised); }
.workspace-fetch-actions { display:flex; align-items:stretch; gap:.1rem; }
.workspace-git-action { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:.35rem; min-width:4.5rem; height:4.5rem; padding:.4rem .65rem; border:1px solid var(--gc-border); border-radius:.4rem; background:var(--gc-surface); color:var(--gc-text); font-size:.78rem; }
.workspace-git-action img { width:1.8rem; height:1.8rem; object-fit:contain; }
.workspace-git-action:hover:not(:disabled) { background:var(--gc-surface-raised); cursor:pointer; }
.workspace-git-action:disabled { opacity:.58; cursor:not-allowed; }
</style>
