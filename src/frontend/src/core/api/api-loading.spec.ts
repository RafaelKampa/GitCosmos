import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ApiBaseService } from './api-base-service';
import { useLoadingStore } from '../loading/loading.store';
const api = new ApiBaseService(() => 'en', key => key);
beforeEach(() => setActivePinia(createPinia())); afterEach(() => { vi.unstubAllGlobals(); setActivePinia(undefined); });
it('keeps execution feedback during the request and passes the receipt ID to the backend', async () => {
  let resolve!: (value: Response) => void; const fetch = vi.fn().mockReturnValue(new Promise<Response>(done => { resolve = done; })); vi.stubGlobal('fetch', fetch);
  const pending = api.post('/api/RepositoryBranch/Execute', { repositoryId: 2 }); const store = useLoadingStore();
  expect(store.repositoryBusy(2)).toBe(true); expect(fetch.mock.calls[0]![1].headers['X-GitCosmos-Execution-ID']).toBe(store.operations[0]!.id);
  resolve(new Response(JSON.stringify({ success: true, result: 'done' }))); await pending; expect(store.operations).toEqual([]);
});
it('keeps a lost mutation receipt while releasing failed reads, without repeating any request', async () => {
  const fetch = vi.fn().mockRejectedValue(new TypeError('offline')); vi.stubGlobal('fetch', fetch);
  await expect(api.post('/api/RepositoryBranch/Execute', { repositoryId: 2 })).rejects.toThrow('networkError');
  const store = useLoadingStore(); expect(store.operations).toHaveLength(1); expect(store.operations[0]?.uncertain).toBe(true);
  await expect(api.get('/api/RepositoryBranch/GetBranches?repositoryId=2')).rejects.toThrow('networkError');
  expect(store.operations).toHaveLength(1); expect(fetch).toHaveBeenCalledTimes(2);
});
it('releases the exact failed execution after the existing Git error handler receives its original diagnostic', async () => {
  const diagnostic = 'fatal: original technical output'; const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, errorCode: 'git_operation_failed', errors: [diagnostic] }), { status: 500 })); vi.stubGlobal('fetch', fetch);
  await expect(api.post('/api/RepositoryBranch/Execute', { repositoryId: 2 })).rejects.toThrow(diagnostic); expect(useLoadingStore().operations).toEqual([]);
});
it('retains a cancelled mutation until the server confirms its terminal state', async () => {
  const controller = new AbortController(); vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => { controller.abort(); throw new DOMException('Abort', 'AbortError'); }));
  await expect(api.post('/api/RepositoryBranch/Execute', { repositoryId: 2 }, controller.signal)).rejects.toThrow('cancelled');
  expect(useLoadingStore().operations[0]).toMatchObject({ repositoryId: 2, uncertain: true });
});
it('does not create an execution or send a request when cancellation happened before submission', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const controller = new AbortController(); controller.abort();
  await expect(api.post('/api/RepositoryBranch/Execute', { repositoryId: 2 }, controller.signal)).rejects.toThrow('cancelled');
  expect(fetch).not.toHaveBeenCalled(); expect(useLoadingStore().operations).toEqual([]);
});
