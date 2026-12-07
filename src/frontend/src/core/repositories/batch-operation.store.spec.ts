import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { useBatchOperationStore } from './batch-operation.store';
import { BatchOperationService } from './batch-operation.service';
import { useRepositoryActions } from './repository-actions.store';
import { useLoadingStore } from '../loading/loading.store';
import { ApiError } from '../api/api-error';
import { useExplorerStore } from '../catalog/explorer.store';
const repos = [1, 2, 3].map(id => ({ id, workspaceId: 5, name: 'Repo ' + id }));
const ready = { state: 'ready' as const, message: '', request: { repositoryId: 1, workspaceId: 5, operation: 'fetch' as const, name: 'origin', newName: '' }, plan: { token: 'reviewed', operation: 'fetch' as const, name: 'origin', newName: '', sha: '' } };
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => vi.restoreAllMocks());
function setup() {
  const prepare = vi.spyOn(BatchOperationService.prototype, 'prepare').mockImplementation(async repo => ({ ...ready, request: { ...ready.request, repositoryId: repo.id } }));
  const execute = vi.spyOn(BatchOperationService.prototype, 'execute').mockResolvedValue();
  const refresh = vi.spyOn(useRepositoryActions(), 'invalidate').mockResolvedValue();
  return { store: useBatchOperationStore(), prepare, execute, refresh, loading: useLoadingStore() };
}
it('reviews all before execution, deduplicates repository ids and runs sequentially with final refresh', async () => {
  const f = setup(); await f.store.review([...repos, repos[0]!], 'fetch', ' main ');
  expect(f.prepare).toHaveBeenCalledTimes(3); expect(f.execute).not.toHaveBeenCalled(); expect(f.store.branch).toBe('main');
  let release!: () => void; f.execute.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
  const run = f.store.run(); await flushPromises(); expect(f.execute).toHaveBeenCalledTimes(1); expect(f.loading.repositoryBusy(1)).toBe(true);
  await f.store.run(); await f.store.review(repos, 'push', ''); f.store.reset(); expect(f.store.rows).toHaveLength(3);
  release(); await run; expect(f.execute.mock.calls.map(call => call[0].id)).toEqual([1, 2, 3]);
  expect(f.refresh.mock.calls.map(call => call[0])).toEqual([1, 2, 3]); expect(f.store.completed).toBe(3); expect(f.store.phase).toBe('done'); expect(f.loading.operations).toEqual([]);
});
it('records preflight errors and skips without executing blocked repositories', async () => {
  const f = setup(); f.prepare.mockResolvedValueOnce({ state: 'skipped', message: 'no remote' }).mockRejectedValueOnce(new ApiError('missing branch'));
  await f.store.review(repos, 'checkout', 'feature'); expect(f.store.rows.map(row => row.state)).toEqual(['skipped', 'invalid', 'ready']);
  expect(f.store.rows[1]!.message).toBe('missing branch'); await f.store.run(); expect(f.execute).toHaveBeenCalledTimes(1); expect(f.execute.mock.calls[0]![0].id).toBe(3);
});
it('stops on a partial failure and continues only pending rows on an explicit request', async () => {
  const f = setup(); await f.store.review(repos, 'pull', ''); f.execute.mockResolvedValueOnce().mockRejectedValueOnce(new ApiError('ff rejected'));
  await f.store.run(); expect(f.store.rows.map(row => row.state)).toEqual(['success', 'failed', 'ready']); expect(f.store.phase).toBe('paused');
  await f.store.run(); expect(f.execute.mock.calls.map(call => call[0].id)).toEqual([1, 2, 3]); expect(f.store.rows[1]!.message).toBe('ff rejected');
});
it('stops after the current operation without aborting or replaying completed mutations', async () => {
  const f = setup(); await f.store.review(repos, 'push', ''); let release!: () => void;
  f.execute.mockReturnValueOnce(new Promise(resolve => { release = resolve; })); const run = f.store.run();
  await flushPromises(); f.store.stop(); expect(f.store.busy).toBe(true); release(); await run;
  expect(f.execute).toHaveBeenCalledTimes(1); expect(f.store.rows.map(row => row.state)).toEqual(['success', 'ready', 'ready']);
  await f.store.run(); expect(f.store.rows.every(row => row.state === 'success')).toBe(true);
});
it('preserves successful execution on refresh failure and pauses before the next repository', async () => {
  const f = setup(); await f.store.review(repos, 'fetch', ''); f.refresh.mockRejectedValueOnce(new ApiError('offline'));
  await f.store.run(); expect(f.store.rows[0]).toMatchObject({ state: 'success', refreshed: false }); expect(f.store.rows[0]!.message).toContain('offline'); expect(f.execute).toHaveBeenCalledTimes(1);
});
it('detects catalog refresh failures reported through shared state instead of a rejected promise', async () => {
  const f = setup(); await f.store.review(repos, 'fetch', '');
  f.refresh.mockImplementationOnce(async () => { useExplorerStore().error = 'catalog offline'; });
  await f.store.run(); expect(f.store.rows[0]).toMatchObject({ state: 'success', refreshed: false }); expect(f.store.rows[0]!.message).toContain('catalog offline'); expect(f.execute).toHaveBeenCalledTimes(1);
});
it('keeps the per-repository indicator active through the final UI refresh', async () => {
  const f = setup(); await f.store.review(repos.slice(0, 1), 'fetch', ''); let release!: () => void;
  f.refresh.mockReturnValueOnce(new Promise<void>(resolve => { release = resolve; }));
  const run = f.store.run(); await flushPromises(); expect(f.store.rows[0]).toMatchObject({ state: 'success', refreshing: true }); expect(f.store.busy).toBe(true); expect(f.loading.repositoryBusy(1)).toBe(true);
  release(); await run; expect(f.store.rows[0]).toMatchObject({ refreshed: true, refreshing: false }); expect(f.loading.operations).toEqual([]);
});
it('blocks busy repositories at review and execution without clearing another operation token', async () => {
  const f = setup(); const token = f.loading.begin({ repositoryId: 1, label: 'loadingOperation' });
  await f.store.review(repos, 'fetch', ''); expect(f.store.rows[0]!.state).toBe('invalid'); expect(f.prepare).toHaveBeenCalledTimes(2);
  const other = f.loading.begin({ repositoryId: 2, label: 'loadingOperation' }); await f.store.run(); expect(f.store.rows[1]!.state).toBe('failed'); expect(f.execute).not.toHaveBeenCalled();
  expect(f.loading.operations.map(item => item.id)).toEqual([token, other]);
});
it('keeps uncertain mutations blocked until reconciled and acknowledged, without retry', async () => {
  const f = setup(); await f.store.review(repos, 'fetch', ''); let id = '';
  f.execute.mockImplementationOnce(async () => { id = f.loading.begin({ repositoryId: 1, mutation: true, uncertain: true, label: 'loadingOperation' }); throw new ApiError('lost response'); });
  await f.store.run(); expect(f.store.rows[0]!.state).toBe('uncertain'); await f.store.run(); await f.store.review(repos, 'push', ''); await f.store.acknowledge(1);
  expect(f.execute).toHaveBeenCalledTimes(1); expect(f.store.rows[0]!.state).toBe('uncertain'); f.loading.finish(id);
  f.store.phase = 'running'; await f.store.acknowledge(1); expect(f.store.rows[0]!.state).toBe('uncertain'); f.store.phase = 'paused';
  f.refresh.mockRejectedValueOnce(new Error('private')); await f.store.acknowledge(1); expect(f.store.rows[0]!.state).toBe('uncertain');
  await f.store.acknowledge(1); expect(f.store.rows[0]!.state).toBe('failed'); await f.store.acknowledge(999); await f.store.acknowledge(1);
  expect(f.execute).toHaveBeenCalledTimes(1); f.store.reset(); expect(f.store.phase).toBe('idle'); expect(f.store.rows).toEqual([]);
});
it('stops review after its current read, handles unexpected errors and ignores an empty run', async () => {
  const f = setup(); await f.store.run(); let release!: () => void;
  f.prepare.mockImplementationOnce(async () => { await new Promise<void>(resolve => { release = resolve; }); throw new Error('private'); });
  const pending = f.store.review(repos, 'fetch', ''); await flushPromises(); f.store.stop(); release(); await pending;
  expect(f.store.rows.map(row => row.state)).toEqual(['invalid', 'pending', 'pending']); expect(f.store.rows[0]!.message).not.toContain('private');
  expect(f.loading.operations).toEqual([]); f.store.reset(); await f.store.review([], 'fetch', ''); expect(f.store.ready).toEqual([]);
});
