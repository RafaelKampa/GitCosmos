import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { CatalogApiService } from './catalog-api.service';
import { useExplorerStore } from './explorer.store';
import { ApiError } from '../api/api-error';
import type { CatalogRepository, RepositoryUpdates, CatalogSnapshot } from './catalog.model';
const ok = <T,>(result: T | null) => ({ success: true, result, messages: [], errors: [] });
const repo: CatalogRepository = { id: 2, name: 'Repo', localPath: 'C:/repo', workspaceIds: [1, 3], state: 'clean', error: null, status: { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 0, added: 0, modified: 0, deleted: 0, renamed: 0, untracked: 0, conflicted: 0, staged: 0, unstaged: 0 } };
const dirty: CatalogRepository = { ...repo, workspaceIds: [], state: 'modified', status: { ...repo.status!, changedFiles: 1 } };
const snapshot: CatalogSnapshot = { workspaces: [{ id: 1, name: 'Team' }], repositories: [repo] };
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (cause: Error) => void; const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; }); return { promise, resolve, reject }; }
it('keeps catalog identity across unchanged safety checks and local notifications', async () => {
  vi.mocked(CatalogApiService.prototype.getStatus).mockResolvedValue(ok(repo)); const store = useExplorerStore(); const initial = store.index; const item = store.index.repositories[0]; await store.refreshStatus(); expect(store.index).toBe(initial); await store.refreshRepository(2); expect(store.index).toBe(initial); expect(store.index.repositories[0]).toBe(item); store.startAutoRefresh(); await flushPromises(); await vi.advanceTimersByTimeAsync(120000); expect(store.index).toBe(initial); expect(store.index.repositories[0]).toBe(item);
});
it('changes only the affected catalog entry when a real status change is found', async () => { const store = useExplorerStore(); store.index = { ...snapshot, repositories: [repo, { ...repo, id: 3 }] }; const unaffected = store.index.repositories[1]; await store.refreshRepository(2); expect(store.index.repositories[0]!.state).toBe('modified'); expect(store.index.repositories[1]).toBe(unaffected); });
beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); setActivePinia(createPinia()); vi.spyOn(CatalogApiService.prototype, 'getOverview').mockResolvedValue(ok(snapshot)); vi.spyOn(CatalogApiService.prototype, 'getUpdates').mockReturnValue(new Promise(() => {})); vi.spyOn(CatalogApiService.prototype, 'getStatus').mockResolvedValue(ok(dirty)); useExplorerStore().index = snapshot; });
afterEach(() => { useExplorerStore().cancel(); vi.useRealTimers(); vi.restoreAllMocks(); });
it('refreshes only changed repository IDs, deduplicates a batch and reconnects with its cursor', async () => {
  const updates = vi.mocked(CatalogApiService.prototype.getUpdates).mockResolvedValueOnce(ok({ session: 'server-one', cursor: 12, repositoryIds: [2, 2] }));
  const store = useExplorerStore(); store.startAutoRefresh(); await flushPromises();
  expect(CatalogApiService.prototype.getStatus).toHaveBeenCalledTimes(1); expect(store.index.repositories[0]!.workspaceIds).toEqual([1, 3]); expect(store.changedWorkspaceIds).toEqual([1, 3]); expect(store.localVersions[2]).toBe(1);
  await vi.advanceTimersByTimeAsync(50); expect(updates).toHaveBeenLastCalledWith('server-one', 12, expect.any(AbortSignal)); expect(CatalogApiService.prototype.getOverview).toHaveBeenCalledTimes(1);
});
it.each([null, { session: 's', cursor: 1, repositoryIds: null }, { session: null, cursor: 1, repositoryIds: [] }, { session: 's', cursor: 1.5, repositoryIds: [] }, new Error('offline')])('backs off a broken update feed and keeps the local fallback: %s', async result => {
  const updates = vi.mocked(CatalogApiService.prototype.getUpdates); if (result instanceof Error) updates.mockRejectedValueOnce(result); else updates.mockResolvedValueOnce(ok(result as RepositoryUpdates));
  const store = useExplorerStore(); store.startAutoRefresh(); await flushPromises(); await vi.advanceTimersByTimeAsync(4999); expect(updates).toHaveBeenCalledTimes(1); await vi.advanceTimersByTimeAsync(1); expect(updates).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(55000); expect(CatalogApiService.prototype.getOverview).toHaveBeenCalledTimes(2); expect(store.localVersions[2]).toBeUndefined();
});
it.each([true, false])('ignores a cancelled feed completion and never schedules its next request (failure=%s)', async failed => {
  const pending = deferred<ReturnType<typeof ok<RepositoryUpdates>>>(); vi.mocked(CatalogApiService.prototype.getUpdates).mockReturnValueOnce(pending.promise);
  const store = useExplorerStore(); store.startAutoRefresh(); store.cancel(); if (failed) pending.reject(new Error('late')); else pending.resolve(ok({ session: 'old', cursor: 10, repositoryIds: [2] })); await flushPromises(); await vi.advanceTimersByTimeAsync(65000); expect(CatalogApiService.prototype.getStatus).not.toHaveBeenCalled(); expect(CatalogApiService.prototype.getUpdates).toHaveBeenCalledTimes(1);
});
it.each([true, false])('cancels a feed while reading an affected repository (remaining batch=%s)', async remaining => {
  const pending = deferred<ReturnType<typeof ok<CatalogRepository>>>(); vi.mocked(CatalogApiService.prototype.getUpdates).mockResolvedValueOnce(ok({ session: 's', cursor: 2, repositoryIds: remaining ? [2, 3] : [2] })); vi.mocked(CatalogApiService.prototype.getStatus).mockReturnValueOnce(pending.promise);
  const store = useExplorerStore(); store.startAutoRefresh(); await flushPromises(); store.cancel(); pending.resolve(ok(dirty)); await flushPromises(); await vi.advanceTimersByTimeAsync(100); expect(CatalogApiService.prototype.getStatus).toHaveBeenCalledTimes(1); expect(store.localVersions[2]).toBeUndefined();
});
it('reconnects an idle notification feed without reading Git and repeats the safety refresh once a minute without invalidating unchanged repositories', async () => {
  const updates = vi.mocked(CatalogApiService.prototype.getUpdates).mockResolvedValueOnce(ok({ session: 's', cursor: 0, repositoryIds: [] })); const store = useExplorerStore(); store.startAutoRefresh(); await flushPromises(); await vi.advanceTimersByTimeAsync(50); expect(updates).toHaveBeenCalledTimes(2); expect(CatalogApiService.prototype.getStatus).not.toHaveBeenCalled(); await vi.advanceTimersByTimeAsync(119950); expect(CatalogApiService.prototype.getOverview).toHaveBeenCalledTimes(3); expect(store.localVersions[2]).toBeUndefined();
});
it.each([new ApiError('Localized'), new Error('private'), null, { ...dirty, id: 9 }, { ...dirty, status: null }])('preserves known state on scoped status failures: %s', async result => {
  const api = vi.mocked(CatalogApiService.prototype.getStatus); if (result instanceof Error) api.mockRejectedValueOnce(result); else api.mockResolvedValueOnce(ok(result)); const store = useExplorerStore(); await store.refreshRepository(2); expect(store.index.repositories[0]).toEqual(repo); expect(store.localVersions[2]).toBeUndefined(); expect(store.error).not.toBe(''); expect(store.error).not.toContain('private'); await store.refreshRepository(2); expect(store.error).toBe('');
});
it('does not transfer state to a different registered path and updates only matching IDs', async () => {
  const store = useExplorerStore(); store.index = { ...snapshot, repositories: [repo, { ...repo, id: 3 }] }; vi.mocked(CatalogApiService.prototype.getStatus).mockResolvedValueOnce(ok({ ...dirty, localPath: 'C:/moved' })); await store.refreshRepository(2); expect(store.index.repositories).toEqual([repo, { ...repo, id: 3 }]); expect(store.localVersions[2]).toBeUndefined();
  store.index = { workspaces: [], repositories: [] }; await store.refreshRepository(2); expect(store.index.repositories).toEqual([]); expect(store.localVersions[2]).toBe(1);
});
it.each([true, false])('deduplicates scoped reads and ignores cancelled results (failure=%s)', async failed => {
  const pending = deferred<ReturnType<typeof ok<CatalogRepository>>>(); const api = vi.mocked(CatalogApiService.prototype.getStatus).mockReturnValueOnce(pending.promise); const store = useExplorerStore(); const first = store.refreshRepository(2); const second = store.refreshRepository(2); expect(api).toHaveBeenCalledTimes(1); store.cancel(); if (failed) pending.reject(new Error('late')); else pending.resolve(ok(dirty)); await Promise.all([first, second]); expect(store.localVersions[2]).toBeUndefined(); expect(store.error).toBe('');
});
it('forces a fresh local read and prevents an older read from overwriting it', async () => {
  const pending = deferred<ReturnType<typeof ok<CatalogRepository>>>(); const api = vi.mocked(CatalogApiService.prototype.getStatus).mockReturnValueOnce(pending.promise); const store = useExplorerStore(); const first = store.refreshRepository(2); await store.refreshRepository(2, true); expect(api.mock.calls[0]![1]!.aborted).toBe(true); pending.resolve(ok(repo)); await first; expect(store.index.repositories[0]!.state).toBe('modified');
});
it('keeps a newer scoped state when an older full overview completes', async () => {
  const pending = deferred<ReturnType<typeof ok<CatalogSnapshot>>>(); vi.mocked(CatalogApiService.prototype.getOverview).mockReturnValueOnce(pending.promise); const store = useExplorerStore(); const first = store.refreshStatus(); await store.refreshRepository(2); pending.resolve(ok(snapshot)); await first; expect(store.index.repositories[0]!.state).toBe('modified');
});
it('a manual full refresh cancels outstanding scoped reads before reading post-fetch state', async () => {
  const pending = deferred<ReturnType<typeof ok<CatalogRepository>>>(); const api = vi.mocked(CatalogApiService.prototype.getStatus).mockReturnValueOnce(pending.promise); const store = useExplorerStore(); const first = store.refreshRepository(2); await store.refreshStatus(true); expect(api.mock.calls[0]![1]!.aborted).toBe(true); pending.resolve(ok(dirty)); await first; expect(store.index.repositories[0]!.state).toBe('clean');
});
it('skips an overlapping fallback and does not invalidate after cancellation during a fallback', async () => {
  const pending = deferred<ReturnType<typeof ok<CatalogSnapshot>>>(); const api = vi.mocked(CatalogApiService.prototype.getOverview).mockReturnValueOnce(pending.promise); const store = useExplorerStore(); store.startAutoRefresh(); await vi.advanceTimersByTimeAsync(60000); expect(api).toHaveBeenCalledTimes(1); pending.resolve(ok(snapshot)); await flushPromises();
  const next = deferred<ReturnType<typeof ok<CatalogSnapshot>>>(); api.mockReturnValueOnce(next.promise); await vi.advanceTimersByTimeAsync(60000); store.cancel(); next.resolve(ok(snapshot)); await flushPromises(); expect(store.localVersions[2]).toBeUndefined();
});
