import { defineStore } from 'pinia';
import { nextTick, ref } from 'vue';
import { useLoadingStore } from '../loading/loading.store';
import { RepositoryBranchApiService } from './repository-branch-api.service';
import type { RepositoryBranchRequest } from './models/repository-branch.model';
import { useLanguageStore } from '../i18n/language.store';
import { useExplorerPreferences } from '../preferences/explorer-preferences.store';
import { useExplorerStore } from '../catalog/explorer.store';
import { ApiError } from '../api/api-error';

export const useRepositoryActions = defineStore('repository-actions', () => {
  const i18n = useLanguageStore(); const preferences = useExplorerPreferences(); const explorer = useExplorerStore();
  const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
  const busy = ref<Record<number, boolean>>({}); const errors = ref<Record<number, string>>({}); const requests = new Map<number, AbortController>();
  const refreshingLocal = ref<Record<number, boolean>>({}); const localRequests = new Map<number, AbortController>();
  const loading = useLoadingStore();
  function invalidate(repositoryId: number, refresh = true) {
    const id = loading.begin({ repositoryId, label: 'loadingOperation' });
    preferences.resourceVersions[repositoryId] = (preferences.resourceVersions[repositoryId] ?? 0) + 1;
    // Ownership is transferred before a dialog can disappear. Watchers start their
    // own scoped reads during nextTick; this token also covers catalog reconciliation.
    return (async () => {
      try { if (refresh) await explorer.refreshRepository(repositoryId, true); await nextTick(); }
      finally { loading.finish(id); }
    })();
  }
  async function refreshLocal(repositoryId: number) {
    if (busy.value[repositoryId] || refreshingLocal.value[repositoryId]) return;
    const current = new AbortController(); localRequests.set(repositoryId, current);
    refreshingLocal.value[repositoryId] = true; errors.value[repositoryId] = '';
    try { await explorer.refreshRepository(repositoryId, true); if (!current.signal.aborted) { errors.value[repositoryId] = explorer.error; await invalidate(repositoryId, false); } }
    finally { if (localRequests.get(repositoryId) === current) { refreshingLocal.value[repositoryId] = false; localRequests.delete(repositoryId); } }
  }
  async function fetch(repositoryId: number, workspaceId: number) {
    if (busy.value[repositoryId]) return;
    // A superseded local read may finish, but cannot overwrite this Git result.
    localRequests.get(repositoryId)?.abort();
    const current = new AbortController(); requests.set(repositoryId, current); busy.value[repositoryId] = true; errors.value[repositoryId] = '';
    try {
      const response = await api.getResources(repositoryId, workspaceId, current.signal); if (current.signal.aborted) return; if (!response.result) throw new Error();
      for (const remote of response.result.remotes) {
        const request: RepositoryBranchRequest = { repositoryId, workspaceId, operation: 'fetch', name: remote, newName: '', remote };
        const plan = await api.prepare(request, current.signal); if (current.signal.aborted) return; if (!plan.result) throw new Error();
        const result = await api.execute(request, plan.result.token, current.signal); if (current.signal.aborted) return; if (typeof result.result !== 'string') throw new Error();
      }
    } catch (cause) { if (!current.signal.aborted) errors.value[repositoryId] = cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
    finally {
      try { if (!current.signal.aborted) await invalidate(repositoryId); }
      catch (cause) { if (!current.signal.aborted) errors.value[repositoryId] = cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
      finally { if (requests.get(repositoryId) === current) { busy.value[repositoryId] = false; requests.delete(repositoryId); } }
    }
  }
  function cancel() { for (const current of [...requests.values(), ...localRequests.values()]) current.abort(); requests.clear(); localRequests.clear(); busy.value = {}; refreshingLocal.value = {}; }
  return { busy, refreshingLocal, errors, fetch, refreshLocal, invalidate, cancel };
});
