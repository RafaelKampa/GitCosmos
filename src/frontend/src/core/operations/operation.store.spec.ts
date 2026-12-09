import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {flushPromises} from '@vue/test-utils';
const transport=vi.hoisted(()=>({changed:undefined as undefined|(()=>void),connection:undefined as undefined|((value:boolean)=>void),start:vi.fn(),stop:vi.fn()}));
vi.mock('./operation-events',()=>({operationEvents:(changed:()=>void,connection:(value:boolean)=>void)=>{transport.changed=changed;transport.connection=connection;return{start:transport.start,stop:transport.stop};}}));
import {OperationApiService} from './operation-api.service';
import {useOperationStore} from './operation.store';
import {useLoadingStore} from '../loading/loading.store';
import {useRepositoryActions} from '../repositories/repository-actions.store';
import {ApiError} from '../api/api-error';
import type {OperationSnapshot} from './operation.model';
import {gitOperationErrorEvent} from '../api/git-operation-error';
const ok=<T>(result:T|null)=>({success:true,result,messages:[],errors:[]});
const snapshot=(revision=1,state='running'):OperationSnapshot=>({id:'job',revision,state:state as OperationSnapshot['state'],createdAt:'2026-12-08T12:00:00Z',finishedAt:state==='done'?'2026-12-08T12:01:00Z':null,parallelism:1,items:[{position:1,repositoryId:1,workspaceId:2,name:'Repo',operation:'fetch',profile:'Work',state:state==='done'?'success':'running',code:'',startedAt:'2026-12-08T12:00:01Z',finishedAt:state==='done'?'2026-12-08T12:01:00Z':null}]});
beforeEach(()=>{vi.useFakeTimers();localStorage.clear();setActivePinia(createPinia());transport.start.mockResolvedValue(undefined);transport.stop.mockResolvedValue(undefined);vi.spyOn(OperationApiService.prototype,'list').mockResolvedValue(ok([]));vi.spyOn(OperationApiService.prototype,'detail').mockResolvedValue(ok(snapshot()));vi.spyOn(useRepositoryActions(),'invalidate').mockResolvedValue();});
afterEach(()=>{useOperationStore().stop();vi.useRealTimers();vi.restoreAllMocks();vi.clearAllMocks();});
it('merges increasing revisions and preserves confirmed state on stale events without refreshing historical results',async()=>{
  const store=useOperationStore(),loading=useLoadingStore(),refresh=vi.spyOn(useRepositoryActions(),'invalidate');store.merge(snapshot());expect(loading.repositoryBusy(1)).toBe(true);store.merge(snapshot());expect(loading.operations).toHaveLength(1);store.merge(snapshot(2,'done'));await flushPromises();expect(loading.repositoryBusy(1)).toBe(false);expect(refresh).toHaveBeenCalledOnce();store.merge(snapshot(1));expect(store.executions[0]!.state).toBe('done');store.merge({...snapshot(1,'done'),id:'old'});expect(refresh).toHaveBeenCalledOnce();
});
it('follows SignalR invalidations and reconciles read-only pages after reconnect',async()=>{
  const list=vi.spyOn(OperationApiService.prototype,'list').mockResolvedValue(ok([snapshot()]));const detail=vi.spyOn(OperationApiService.prototype,'detail');const store=useOperationStore();await store.start();await store.start();expect(transport.start).toHaveBeenCalledOnce();expect(store.active).toHaveLength(1);transport.connection!(true);expect(store.connected).toBe(true);transport.changed!();await flushPromises();expect(list).toHaveBeenCalledTimes(2);expect(detail).toHaveBeenCalledWith('job',expect.any(AbortSignal));await store.more();expect(list).toHaveBeenLastCalledWith(2,expect.any(AbortSignal));await vi.advanceTimersByTimeAsync(30000);expect(list.mock.calls.length).toBeGreaterThan(2);store.stop();expect(store.connected).toBe(false);
});
it('falls back to read-only polling without resubmitting mutations and retries the transport',async()=>{
  transport.start.mockRejectedValueOnce(new Error('offline'));const store=useOperationStore();const start=vi.spyOn(OperationApiService.prototype,'start');await store.start();expect(store.connected).toBe(false);await vi.advanceTimersByTimeAsync(5000);expect(transport.start).toHaveBeenCalledTimes(2);expect(start).not.toHaveBeenCalled();
});
it('submits explicit IDs and controls canonical jobs, surfacing failures',async()=>{
  const store=useOperationStore();const start=vi.spyOn(OperationApiService.prototype,'start').mockResolvedValue(ok(snapshot()));const control=vi.spyOn(OperationApiService.prototype,'control').mockResolvedValue(ok(snapshot(2,'done')));await store.submit({id:'job',items:[],parallelism:1});expect(start).toHaveBeenCalledOnce();await store.control('job','cancel');expect(store.executions[0]!.state).toBe('done');control.mockRejectedValueOnce(new ApiError('Offline'));await store.control('job','continue');expect(store.error).toBe('Offline');control.mockResolvedValueOnce(ok(null));await store.control('job','stop');expect(store.error).toBeTruthy();start.mockRejectedValueOnce(new ApiError('lost response'));await expect(store.submit({id:'same',items:[],parallelism:1})).rejects.toThrow('lost response');expect(start).toHaveBeenCalledTimes(2);start.mockResolvedValueOnce(ok(null));await expect(store.submit({id:'same',items:[],parallelism:1})).rejects.toThrow();
});
it('reports malformed reads and refresh failures without converting success into retryable work',async()=>{
  const store=useOperationStore();vi.spyOn(OperationApiService.prototype,'list').mockResolvedValueOnce(ok(null));await store.refresh();expect(store.error).toBeTruthy();vi.spyOn(OperationApiService.prototype,'list').mockRejectedValueOnce(new ApiError('Read failed'));await store.refresh();expect(store.error).toBe('Read failed');vi.spyOn(useRepositoryActions(),'invalidate').mockRejectedValueOnce(new Error('refresh'));store.merge(snapshot());store.merge(snapshot(2,'done'));await flushPromises();expect(store.executions[0]!.state).toBe('done');expect(store.error).toContain('atualização');
});
it('aborts startup reads and ignores late data after leaving',async()=>{
  let resolve!:(value:ReturnType<typeof ok<OperationSnapshot[]>>)=>void;vi.spyOn(OperationApiService.prototype,'list').mockReturnValueOnce(new Promise(done=>{resolve=done;}));const store=useOperationStore();const starting=store.start();store.stop();resolve(ok([snapshot()]));await starting;expect(store.executions).toEqual([]);expect(transport.start).not.toHaveBeenCalled();
});
it('stops an in-flight transport start and ignores late connection callbacks',async()=>{
  let resolve!:()=>void;transport.start.mockImplementationOnce(()=>new Promise<void>(done=>{resolve=done;}));const store=useOperationStore();const starting=store.start();await flushPromises();store.stop();transport.connection!(true);resolve();await starting;expect(store.connected).toBe(false);expect(transport.stop).toHaveBeenCalled();
});
it('coalesces event bursts while reading and still discovers new jobs after loading an older page',async()=>{
  const store=useOperationStore();await store.start();let resolve!:(value:ReturnType<typeof ok<OperationSnapshot[]>>)=>void;
  const list=vi.spyOn(OperationApiService.prototype,'list').mockReturnValueOnce(new Promise(done=>{resolve=done;}));const first=store.refresh();void store.refresh();void store.refresh();resolve(ok([]));await first;await flushPromises();expect(list).toHaveBeenCalledTimes(3);
  await store.more();expect(list.mock.calls.slice(-2).map(call=>call[0])).toEqual([1,2]);
});
it('shows the shared Git error dialog for a new failure and allows explicit viewing without replay',()=>{
  const store=useOperationStore();const dispatched=vi.spyOn(window,'dispatchEvent');const current=snapshot();store.merge(current);
  const failed={...snapshot(2,'done'),state:'failed' as const,items:[{...current.items[0]!,state:'failed' as const,code:'review',finishedAt:'now',diagnostic:'could not restore untracked files'}]};
  store.merge(failed);const notices=()=>dispatched.mock.calls.filter(call=>call[0].type===gitOperationErrorEvent);expect(notices()).toHaveLength(1);expect((notices()[0]![0] as CustomEvent).detail).toMatchObject({message:'could not restore untracked files',repository:'Repo',operation:'fetch'});
  store.merge(failed);expect(notices()).toHaveLength(1);store.showDiagnostic(failed.items[0]!);expect(notices()).toHaveLength(2);store.showDiagnostic(current.items[0]!);expect(notices()).toHaveLength(2);
});
it('reports invalid older pages and merges valid history without creating active loading tokens',async()=>{
  const store=useOperationStore();const list=vi.spyOn(OperationApiService.prototype,'list');
  list.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok(null));
  await store.more();expect(store.page).toBe(2);expect(store.error).toBeTruthy();
  list.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok([snapshot(1,'done')]));
  await store.refresh();expect(store.error).toBe('');expect(store.executions.map(item=>item.id)).toEqual(['job']);expect(store.active).toEqual([]);
  expect(useLoadingStore().operations).toEqual([]);expect(useRepositoryActions().invalidate).not.toHaveBeenCalled();
});
it('ignores an older page arriving after stop and releases outstanding mutation indicators',async()=>{
  const store=useOperationStore();await store.start();store.merge(snapshot());
  let resolve!:(value:ReturnType<typeof ok<OperationSnapshot[]>>)=>void;
  vi.spyOn(OperationApiService.prototype,'list').mockResolvedValueOnce(ok([])).mockReturnValueOnce(new Promise(done=>{resolve=done;}));
  const reading=store.more();await flushPromises();store.stop();resolve(ok([{...snapshot(1,'done'),id:'late'}]));await reading;
  expect(store.executions.map(item=>item.id)).toEqual(['job']);expect(useLoadingStore().operations).toEqual([]);expect(store.reading).toBe(false);
  transport.changed!();expect(store.reading).toBe(false);
});
it('continues read-only reconciliation when disconnect cleanup rejects',async()=>{
  const store=useOperationStore();await store.start();transport.stop.mockRejectedValue(new Error('already disconnected'));
  await vi.advanceTimersByTimeAsync(5000);expect(transport.start).toHaveBeenCalledTimes(2);expect(store.error).toBe('');
  store.stop();await flushPromises();expect(store.connected).toBe(false);expect(vi.getTimerCount()).toBe(0);
});
it('handles rejected connection startup and cleanup after the monitor has stopped',async()=>{
  let reject!:(cause:Error)=>void;transport.start.mockImplementationOnce(()=>new Promise<void>((_done,fail)=>{reject=fail;}));
  const store=useOperationStore();const starting=store.start();await flushPromises();transport.stop.mockRejectedValue(new Error('closed'));
  store.stop();reject(new Error('late connection failure'));await starting;await flushPromises();
  expect(store.connected).toBe(false);expect(store.error).toBe('');expect(transport.stop).toHaveBeenCalledTimes(2);expect(vi.getTimerCount()).toBe(0);
});
it('does not reconnect when the monitor stops during pending disconnect cleanup',async()=>{
  const store=useOperationStore();await store.start();let resolve!:()=>void;
  transport.stop.mockImplementationOnce(()=>new Promise<void>(done=>{resolve=done;}));
  await vi.advanceTimersByTimeAsync(5000);store.stop();resolve();await flushPromises();
  expect(transport.start).toHaveBeenCalledOnce();expect(vi.getTimerCount()).toBe(0);
});
