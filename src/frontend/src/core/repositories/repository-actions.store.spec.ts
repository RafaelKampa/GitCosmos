import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useRepositoryActions } from './repository-actions.store';
import { RepositoryBranchApiService } from './repository-branch-api.service';
import { useExplorerStore } from '../catalog/explorer.store';
import { useExplorerPreferences } from '../preferences/explorer-preferences.store';
import { useLanguageStore } from '../i18n/language.store';
import { ApiError } from '../api/api-error';
import { useLoadingStore } from '../loading/loading.store';
import { flushPromises } from '@vue/test-utils';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const resources = { currentBranch: 'main', operationState: '', remotes: ['origin', 'backup'], branches: [] };
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { useRepositoryActions().cancel(); vi.unstubAllGlobals(); });
function mock() { return { resources: vi.spyOn(RepositoryBranchApiService.prototype, 'getResources').mockResolvedValue(ok(resources)), prepare: vi.spyOn(RepositoryBranchApiService.prototype, 'prepare').mockImplementation(async request => ok({ ...request, sha: '', token: request.remote + '-review' })), execute: vi.spyOn(RepositoryBranchApiService.prototype, 'execute').mockResolvedValue(ok('done')), refresh: vi.spyOn(useExplorerStore(), 'refreshStatus').mockResolvedValue(), local: vi.spyOn(useExplorerStore(), 'refreshRepository').mockResolvedValue() }; }
it('allows fetch while a local refresh is pending and keeps independent ownership',async()=>{
 const api=mock();let complete!:()=>void;
 api.local.mockReturnValueOnce(new Promise<void>(resolve=>{complete=resolve;}));
 const actions=useRepositoryActions(),read=actions.refreshLocal(2);
 expect(actions.refreshingLocal[2]).toBe(true);await actions.fetch(2,1);
 expect(api.execute).toHaveBeenCalledTimes(2);expect(actions.refreshingLocal[2]).toBe(true);
 complete();await read;expect(actions.refreshingLocal[2]).toBe(false);
});
it('refreshes local state without discovering remotes or preparing any network operation', async () => {
  const api = mock(); const explorer = useExplorerStore(); const local = vi.spyOn(explorer, 'refreshRepository').mockResolvedValue(); const store = useRepositoryActions(); await store.refreshLocal(2); expect(local).toHaveBeenCalledWith(2, true); expect(api.resources).not.toHaveBeenCalled(); expect(api.prepare).not.toHaveBeenCalled(); expect(api.execute).not.toHaveBeenCalled(); expect(api.refresh).not.toHaveBeenCalled(); expect(useExplorerPreferences().resourceVersions[2]).toBe(1); expect(store.busy[2]).not.toBe(true);
});
it('deduplicates local reads without blocking Git and ignores cancelled completions', async () => {
  const api = mock(); const explorer = useExplorerStore(); let resolve!: () => void; vi.spyOn(explorer, 'refreshRepository').mockReturnValueOnce(new Promise<void>(done => { resolve = done; })).mockResolvedValue(); const store = useRepositoryActions(); const pending = store.refreshLocal(2); await store.refreshLocal(2); expect(store.refreshingLocal[2]).toBe(true); expect(store.busy[2]).not.toBe(true); store.cancel(); resolve(); await pending; expect(useExplorerPreferences().resourceVersions[2]).toBeUndefined(); explorer.error = 'Local read failed'; await store.refreshLocal(2); expect(store.errors[2]).toBe('Local read failed'); expect(store.busy[2]).not.toBe(true);
});
it('fetches each remote sequentially and refreshes status and resource views without resetting commit drafts', async () => {
  const api = mock(); const store = useRepositoryActions(); await store.fetch(2, 1);
  expect(api.prepare.mock.calls.map(call => call[0].remote)).toEqual(['origin', 'backup']); expect(api.execute).toHaveBeenNthCalledWith(1, { repositoryId: 2, workspaceId: 1, operation: 'fetch', name: 'origin', newName: '', remote: 'origin' }, 'origin-review', expect.any(AbortSignal)); expect(api.execute).toHaveBeenNthCalledWith(2, expect.objectContaining({ remote: 'backup' }), 'backup-review', expect.any(AbortSignal));
  expect(api.execute.mock.invocationCallOrder[0]).toBeLessThan(api.prepare.mock.invocationCallOrder[1]!); expect(api.local).toHaveBeenCalledTimes(1); expect(useExplorerPreferences().resourceVersions[2]).toBe(1); expect(useExplorerPreferences().repositoryVersions[2]).toBeUndefined(); expect(store.busy[2]).not.toBe(true);
});
it('deduplicates the same repository across workspaces while allowing another repository', async () => {
  const api = mock(); let resolve!: (value: never) => void; api.resources.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const store = useRepositoryActions(); const first = store.fetch(2, 1); await store.fetch(2, 3); await store.fetch(4, 1); expect(api.resources).toHaveBeenCalledTimes(2); expect(store.busy[2]).toBe(true); resolve(ok(resources) as never); await first; expect(store.busy[2]).not.toBe(true);
});
it('still refreshes local state when no remote is configured', async () => { const api = mock(); api.resources.mockResolvedValueOnce(ok({ ...resources, remotes: [] })); await useRepositoryActions().fetch(2, 0); expect(api.prepare).not.toHaveBeenCalled(); expect(api.local).toHaveBeenCalledTimes(1); });
it.each(['resources', 'prepare', 'execute'] as const)('handles localized and incomplete %s failures without retrying a network operation', async stage => {
  const api = mock(); const store = useRepositoryActions(); api[stage].mockRejectedValueOnce(new ApiError('Localized failure')); await store.fetch(2, 1); expect(store.errors[2]).toBe('Localized failure'); expect(api[stage]).toHaveBeenCalledTimes(1);
  api[stage].mockResolvedValueOnce(ok(null) as never); await store.fetch(2, 1); expect(store.errors[2]).not.toBe(''); expect(api.local).toHaveBeenCalledTimes(2);
  api[stage].mockRejectedValueOnce(new Error('private')); await store.fetch(2, 1); expect(store.errors[2]).not.toContain('private'); await store.fetch(2, 1); expect(store.errors[2]).toBe('');
});
it('keeps partial remote failures visible and refreshes instead of automatically repeating fetch', async () => {
  const api = mock(); api.execute.mockResolvedValueOnce(ok('done')).mockRejectedValueOnce(new ApiError('Backup failed')); const store = useRepositoryActions(); await store.fetch(2, 1); expect(api.execute).toHaveBeenCalledTimes(2); expect(store.errors[2]).toBe('Backup failed'); expect(api.local).toHaveBeenCalledTimes(1);
});
it.each(['resources', 'prepare', 'execute'] as const)('cancels %s and ignores late success and errors', async stage => {
  const api = mock(); const store = useRepositoryActions();
  for (const failed of [false, true]) {
    let resolve!: (value: never) => void; let reject!: (cause: Error) => void; api[stage].mockReturnValueOnce(new Promise<never>((done, fail) => { resolve = done; reject = fail; })); const pending = store.fetch(2, 1); await Promise.resolve(); await Promise.resolve();
    const signal = api[stage].mock.calls.at(-1)!.at(-1) as AbortSignal; store.cancel(); expect(signal.aborted).toBe(true); if (failed) reject(new Error('private')); else resolve(ok(stage === 'resources' ? resources : stage === 'prepare' ? { token: 'review' } : 'done') as never); await pending; expect(useExplorerPreferences().resourceVersions[2]).toBeUndefined(); expect(store.errors[2]).toBe('');
  }
  expect(api.refresh).not.toHaveBeenCalled();
});
it('uses the current HTTP language for resource discovery', async () => {
  mock().resources.mockRestore(); const fetch = vi.fn(async () => new Response(JSON.stringify(ok({ ...resources, remotes: [] })))); vi.stubGlobal('fetch', fetch); useLanguageStore().setLanguage('es'); await useRepositoryActions().fetch(2, 0); expect(fetch).toHaveBeenCalledWith(expect.stringContaining('GetResources?repositoryId=2&workspaceId=0'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
});

it('transfers loading ownership to the store until reconciliation and view invalidation finish', async () => {
  const explorer = useExplorerStore(); let done!: () => void;
  vi.spyOn(explorer, 'refreshRepository').mockReturnValue(new Promise<void>(resolve => { done = resolve; }));
  const actions = useRepositoryActions(); const loading = useLoadingStore(); const other = loading.begin({ label: 'loadingOperation', repositoryId: 3, mutation: true });
  const pending = actions.invalidate(2); expect(loading.repositoryBusy(2)).toBe(false); expect(useExplorerPreferences().resourceVersions[2]).toBe(1);
  done(); await pending; expect(loading.repositoryBusy(2)).toBe(false); expect(loading.repositoryBusy(3)).toBe(true); loading.finish(other);
});
it('releases its refresh token even if reconciliation throws', async () => {
  vi.spyOn(useExplorerStore(), 'refreshRepository').mockRejectedValue(new Error('read failed'));
  await expect(useRepositoryActions().invalidate(2)).rejects.toThrow('read failed'); expect(useLoadingStore().repositoryBusy(2)).toBe(false);
});

it('always re-enables fetch when the final status refresh unexpectedly fails', async () => {
  const api = mock(); api.local.mockRejectedValueOnce(new ApiError('Refresh failed'));
  const store = useRepositoryActions(); await store.fetch(2, 0); expect(store.busy[2]).not.toBe(true); expect(store.errors[2]).toBe('Refresh failed'); expect(useLoadingStore().operations).toEqual([]);
});

it('localizes an unexpected final refresh failure and releases its loading state', async () => {
  const api = mock(); api.local.mockRejectedValueOnce(new Error('private technical detail'));
  useLanguageStore().setLanguage('es'); const store = useRepositoryActions();
  await store.fetch(2, 0);
  expect(store.errors[2]).toBe(useLanguageStore().t('branchError')); expect(store.errors[2]).not.toContain('private');
  expect(store.busy[2]).not.toBe(true); expect(useLoadingStore().operations).toEqual([]);
});

it('does not let a cancelled final refresh overwrite the error or loading state of a new operation', async () => {
  const api = mock(); let rejectOld!: (cause: Error) => void; let finishNew!: () => void;
  api.local.mockReturnValueOnce(new Promise<void>((_done, reject) => { rejectOld = reject; }))
    .mockReturnValueOnce(new Promise<void>(resolve => { finishNew = resolve; }));
  const store = useRepositoryActions(); const loading = useLoadingStore();
  const previous = store.fetch(2, 1); await flushPromises(); expect(store.busy[2]).toBe(true);
  store.cancel(); const replacement = store.fetch(2, 3); await flushPromises();
  rejectOld(new ApiError('Obsolete failure')); await previous;
  expect(store.busy[2]).toBe(true); expect(loading.repositoryBusy(2)).toBe(false); expect(store.errors[2]).toBe('');
  finishNew(); await replacement; expect(store.busy[2]).not.toBe(true); expect(loading.repositoryBusy(2)).toBe(false);
});

it('does not let a late local refresh clear a newer Git failure',async()=>{const api=mock();let done!:()=>void;api.local.mockReturnValueOnce(new Promise<void>(resolve=>{done=resolve;}));api.resources.mockRejectedValueOnce(new ApiError('Fetch rejected'));const store=useRepositoryActions(),pending=store.refreshLocal(2);await store.fetch(2,1);done();await pending;expect(store.errors[2]).toBe('Fetch rejected');});
