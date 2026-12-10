import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { useLanguageStore } from '../i18n/language.store';
import { CatalogApiService } from './catalog-api.service';
import type { CatalogSnapshot } from './catalog.model';
import { ApiError } from '../api/api-error';
import { sameSnapshot } from '../../shared/utils/same-snapshot';

export const useExplorerStore = defineStore('explorer', () => {
  const i18n = useLanguageStore();
  const api = new CatalogApiService(() => i18n.language, i18n.t);
  const index = ref<CatalogSnapshot>({ workspaces: [], repositories: [] });
  const loading = ref(false); const error = ref('');
  let request: AbortController | undefined;
  let statusRequest: AbortController | undefined; let timer: ReturnType<typeof setInterval> | undefined;
  const refreshingStatus = ref(false);
  const localVersions = ref<Record<number, number>>({});
  const localRequests = new Map<number, Promise<void>>();
  const localControllers = new Map<number, AbortController>();
  let feed: AbortController | undefined; let retry: ReturnType<typeof setTimeout> | undefined;
  let session = ''; let cursor = 0;
  const changedRepositoryIds = computed(() => index.value.repositories.filter(repo => repo.status !== null && repo.status.changedFiles > 0).map(repo => repo.id));
  const changedWorkspaceIds = computed(() => [...new Set(index.value.repositories.filter(repo => changedRepositoryIds.value.includes(repo.id)).flatMap(repo => repo.workspaceIds))]);
  async function refresh() {
    request?.abort(); const current = new AbortController(); request = current;
    loading.value = true; error.value = '';
    try {
      const response = await api.getExplorer(current.signal);
      if (!current.signal.aborted) {
        if (!response.result || !Array.isArray(response.result.workspaces) || !Array.isArray(response.result.repositories)) throw new ApiError(i18n.t('explorerError'));
        index.value = { ...response.result, repositories: response.result.repositories.map(repo => {
          const previous = index.value.repositories.find(item => item.id === repo.id && item.localPath === repo.localPath);
          return previous && repo.state === 'unknown' ? { ...repo, status: previous.status, state: previous.state, error: previous.error } : repo;
        }) };
      }
    } catch (cause: unknown) { if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerError'); }
    finally { if (!current.signal.aborted) loading.value = false; }
  }
  async function refreshStatus(force = false) {
    if (refreshingStatus.value && !force) return;
    if (force) { statusRequest?.abort(); for (const current of localControllers.values()) current.abort(); localControllers.clear(); localRequests.clear(); }
    const current = new AbortController(); statusRequest = current; refreshingStatus.value = true;
    const versions = { ...localVersions.value };
    try {
      const response = await api.getOverview(current.signal);
      if (!current.signal.aborted) {
        if (!response.result || !Array.isArray(response.result.workspaces) || !Array.isArray(response.result.repositories)) throw new ApiError(i18n.t('explorerError'));
        const next = { ...response.result, repositories: response.result.repositories.map(item => {
          const newer = index.value.repositories.find(known => known.id === item.id && known.localPath === item.localPath);
          return newer && (versions[item.id] !== localVersions.value[item.id] || sameSnapshot(newer, item)) ? newer : item;
        }) };
        const changed = next.repositories.filter(item => {
          const previous = index.value.repositories.find(known => known.id === item.id && known.localPath === item.localPath);
          return previous?.status && !sameSnapshot(previous.status, item.status);
        });
        if (!sameSnapshot(index.value, next)) index.value = next;
        for (const item of changed) localVersions.value[item.id] = (localVersions.value[item.id] ?? 0) + 1;
        error.value = '';
      }
    } catch (cause: unknown) { if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerError'); }
    finally { if (statusRequest === current) refreshingStatus.value = false; }
  }
  function refreshRepository(repositoryId: number, force = false): Promise<void> {
    if (force) { localControllers.get(repositoryId)?.abort(); localControllers.delete(repositoryId); localRequests.delete(repositoryId); }
    const pending = localRequests.get(repositoryId); if (pending) return pending;
    const previous = index.value.repositories.find(item => item.id === repositoryId);
    const current = new AbortController(); localControllers.set(repositoryId, current);
    const pendingRead = (async () => {
      try {
        const response = await api.getStatus(repositoryId, current.signal);
        if (current.signal.aborted) return;
        if (!response.result || response.result.id !== repositoryId || !response.result.status) throw new ApiError(i18n.t('explorerError'));
        const updated = response.result;
        const next = { ...index.value, repositories: index.value.repositories.map(item => item.id === repositoryId && item.localPath === updated.localPath
          ? { ...item, state: updated.state, status: updated.status, error: updated.error } : item) };
        if (!sameSnapshot(index.value, next)) index.value = next;
        if (!previous || previous.localPath === updated.localPath) localVersions.value[repositoryId] = (localVersions.value[repositoryId] ?? 0) + 1;
        error.value = '';
      } catch (cause) { if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('explorerError'); }
      finally { if (localControllers.get(repositoryId) === current) { localRequests.delete(repositoryId); localControllers.delete(repositoryId); } }
    })();
    localRequests.set(repositoryId, pendingRead); return pendingRead;
  }
  async function listen(current: AbortController) {
    try {
      const response = await api.getUpdates(session, cursor, current.signal);
      if (current.signal.aborted) return;
      if (!response.result || !Array.isArray(response.result.repositoryIds) || typeof response.result.session !== 'string' || !Number.isSafeInteger(response.result.cursor)) throw new Error();
      session = response.result.session; cursor = response.result.cursor;
      // Sequential reads keep Git process concurrency bounded even after a large build.
      for (const id of new Set(response.result.repositoryIds)) { if (current.signal.aborted) return; await refreshRepository(id); }
      if (!current.signal.aborted) retry = setTimeout(() => void listen(current), 50);
    } catch { if (!current.signal.aborted) retry = setTimeout(() => void listen(current), 5_000); }
  }
  function startAutoRefresh() {
    if (timer !== undefined) return;
    const current = new AbortController(); feed = current;
    void refreshStatus(); timer = setInterval(async () => {
      if (refreshingStatus.value) return;
      await refreshStatus();
    }, 60_000);
    void listen(current);
  }
  function cancel() {
    request?.abort(); statusRequest?.abort(); refreshingStatus.value = false;
    feed?.abort(); for (const current of localControllers.values()) current.abort(); localControllers.clear(); localRequests.clear();
    clearTimeout(retry); retry = undefined;
    if (timer !== undefined) { clearInterval(timer); timer = undefined; }
  }
  return { index, loading, error, refreshingStatus, localVersions, changedRepositoryIds, changedWorkspaceIds, refresh, refreshStatus, refreshRepository, startAutoRefresh, cancel };
});
