import { afterEach, beforeEach, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { requestLoading, requestRepository } from './request-loading';
import { useLoadingStore } from './loading.store';
import type { TranslationKey } from '../i18n/language.store';
const translate = (key: TranslationKey) => key;
beforeEach(() => setActivePinia(createPinia())); afterEach(() => setActivePinia(undefined));
it.each([undefined, null, 1, 'not json', '{}', '{"repositoryId":0}', '{"file":{"path":"x"}}'])('ignores missing, malformed or nonpositive repository context: %s', value => { expect(requestRepository(value as string)).toBeUndefined(); });
it('finds nested repository context without retaining request contents', () => {
  const request = requestLoading('/api/RepositoryBranch/Execute', { method: 'POST', body: JSON.stringify({ request: { repositoryId: 2, operation: 'fetch' } }) }, translate)!;
  const store = useLoadingStore(); expect(store.repositoryBusy(2)).toBe(true); expect(request.mutation).toBe(true);
  expect(JSON.stringify(store.operations)).not.toContain('fetch'); request.uncertain(); expect(store.operations[0]?.uncertain).toBe(true);
  request.finish(); expect(store.operations).toEqual([]);
});
it('prevents conflicting executions while preserving independent repositories and queries', () => {
  const body = JSON.stringify({ repositoryId: 2 }); const first = requestLoading('/api/RepositoryBranch/Execute', { method: 'POST', body }, translate)!;
  expect(() => requestLoading('/api/RepositoryEdit/Execute', { method: 'POST', body }, translate)).toThrow('loadingConflict');
  expect(requestLoading('/api/RepositoryBranch/GetBranches?repositoryId=2', {}, translate)?.mutation).toBe(false);
  const second = requestLoading('/api/RepositoryBranch/Execute', { method: 'POST', body: '{"repositoryId":3}' }, translate)!;
  second.finish(); expect(useLoadingStore().repositoryBusy(2)).toBe(true); first.finish();
});
it('deduplicates identical mutations without repository IDs, including bodyless deletes', () => {
  requestLoading('/api/Workspace/DeleteWorkspace?id=1', { method: 'DELETE' }, translate);
  expect(() => requestLoading('/api/Workspace/DeleteWorkspace?id=1', { method: 'DELETE' }, translate)).toThrow('loadingConflict');
});
it.each(['Prepare','Preview','SelectFolder','GetFiles','TestConnection','Read'])('does not retain an aborted %s read as an uncertain mutation', action => {
  const request = requestLoading('/api/Repository/' + action, { method: 'POST', body: '{}' }, translate)!;
  expect(request.mutation).toBe(false); request.uncertain(); expect(useLoadingStore().operations).toEqual([]);
});
it('excludes idle long polling and reconciliation from request indicators', () => {
  for(const action of ['GetExplorer','GetOverview','GetStatus?repositoryId=2'])expect(requestLoading('/api/RepositoryCatalog/'+action,{},translate)).toBeUndefined();
  expect(requestLoading('/api/RepositoryWatch/GetUpdates?cursor=0', {}, translate)).toBeUndefined();
  expect(requestLoading('/api/Execution/GetStatus?id=1', {}, translate)).toBeUndefined();
  for(const action of ['List?page=1','Get?id=1','Start','Control'])expect(requestLoading('/api/Operations/'+action,{method:action.includes('?')?'GET':'POST'},translate)).toBeUndefined();
  expect(useLoadingStore().operations).toEqual([]);
  const benchmark=requestLoading('/api/Operations/Benchmark',{method:'POST',body:'{"repositoryId":2}'},translate)!;expect(benchmark.mutation).toBe(false);benchmark.uncertain();expect(useLoadingStore().operations).toEqual([]);
});
it('allows a mutation during an ordinary repository read',()=>{
  const read=requestLoading('/api/RepositoryBranch/GetBranches?repositoryId=2',{},translate)!;
  expect(useLoadingStore().repositoryBusy(2)).toBe(false);
  const write=requestLoading('/api/RepositoryBranch/Execute',{method:'POST',body:'{"repositoryId":2}'},translate)!;
  expect(useLoadingStore().repositoryBusy(2)).toBe(true);read.finish();write.finish();
});
it('works without active application state and handles clone and initialization labels', () => {
  for (const action of ['CloneRepository','Initialize']) { const request = requestLoading('/api/Repository/' + action, { method: 'POST' }, translate)!; expect(useLoadingStore().operations.at(-1)?.label).toBe(action === 'Initialize' ? 'initializeRepository' : 'cloningRepository'); request.finish(); }
  setActivePinia(undefined); const request = requestLoading('/api/Repository/Execute', { method: 'POST' }, translate)!;
  request.finish(); request.uncertain();
});
