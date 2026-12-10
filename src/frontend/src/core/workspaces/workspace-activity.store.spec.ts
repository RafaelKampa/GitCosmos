import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {useWorkspaceActivity} from './workspace-activity.store';
import {RepositoryHistoryApiService} from '../repositories/repository-history-api.service';
import {RepositoryChangesApiService} from '../repositories/repository-changes-api.service';
import {ApiError} from '../api/api-error';
import {flushPromises} from '@vue/test-utils';
import {useLanguageStore} from '../i18n/language.store';
import type {HistoryPage} from '../repositories/models/repository-history.model';
const ok=<T>(result:T)=>({success:true,result,messages:[],errors:[]});
const page=(snapshot='one',hasMore=false,date='2026-12-09T10:00:00Z'):HistoryPage=>({snapshot,hasMore,commits:[{sha:snapshot,parents:[],author:'Author',email:'a@example.com',authoredAt:date,subject:'Subject',message:'Subject',refs:''}]});
const sources=[{id:1,name:'One'},{id:2,name:'Two'}];
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('combines independent histories without deduplicating identical SHAs across repositories',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValue(ok(page()));const store=useWorkspaceActivity();
  await store.load(sources,5,'history');expect(store.rows.map(row=>row.repositoryId)).toEqual([1,2]);expect(store.rows.map(row=>row.name)).toEqual(['One','Two']);
  expect(api).toHaveBeenCalledWith(5,1,0,null,expect.any(AbortSignal),{branch:'',search:''});expect(store.more).toBe(false);expect(store.busy).toBe(false);
});
it('paginates each source independently and retains loaded pages when its snapshot is unchanged',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValueOnce(ok(page('first',true))).mockResolvedValueOnce(ok(page('second')));
  const store=useWorkspaceActivity();await store.load([sources[0]!],5,'history',{branch:'main',search:'fix'});await store.load([sources[0]!],5,'history',{branch:'main',search:'fix'},true);
  expect(api.mock.calls[1]!.slice(0,4)).toEqual([5,1,1,'first']);expect(store.rows).toHaveLength(2);const previous=store.pages[1];
  api.mockResolvedValueOnce(ok(page('second',false)));await store.read(sources[0]!,5,{branch:'main',search:'fix'});expect(store.pages[1]).toBe(previous);
  await store.load([sources[0]!],5,'history',undefined,true);expect(api).toHaveBeenCalledTimes(3);
});
it('reconciles changed snapshots across loaded pages in chronological order',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValueOnce(ok(page('old',true))).mockResolvedValueOnce(ok(page('old-tail')));
  const store=useWorkspaceActivity();await store.load([sources[0]!],5,'history');await store.load([sources[0]!],5,'history',undefined,true);
  api.mockResolvedValueOnce(ok(page('new',true,'2026-12-09T12:00:00Z'))).mockResolvedValueOnce(ok(page('new-tail',false,'2026-12-08T12:00:00Z')));
  await store.read(sources[0]!,5,{branch:'',search:''});expect(store.rows.map(row=>row.commit.sha)).toEqual(['new','new-tail']);expect(store.pages[1]!.page).toBe(2);
});
it('isolates failed repositories and preserves known history when a refresh or older page fails',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockRejectedValueOnce(new ApiError('No permission')).mockResolvedValueOnce(ok(page('good')));
  const store=useWorkspaceActivity();await store.load(sources,5,'history');expect(store.errors[1]).toBe('No permission');expect(store.rows[0]!.repositoryId).toBe(2);
  api.mockResolvedValueOnce(ok(null));await store.read(sources[1]!,5,{branch:'',search:''});expect(store.rows).toHaveLength(1);expect(store.errors[2]).toBeTruthy();
  api.mockRejectedValueOnce(new Error('private'));await store.read(sources[1]!,5,{branch:'',search:''});expect(store.errors[2]).not.toContain('private');
});
it('keeps the prior complete history when the second refresh page is malformed',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValueOnce(ok(page('old',true))).mockResolvedValueOnce(ok(page('tail')));
  const store=useWorkspaceActivity();await store.load([sources[0]!],5,'history');await store.load([sources[0]!],5,'history',undefined,true);const previous=store.pages[1];
  api.mockResolvedValueOnce(ok(page('new',true))).mockResolvedValueOnce(ok(null));await store.read(sources[0]!,5,{branch:'',search:''});expect(store.pages[1]).toBe(previous);expect(store.errors[1]).toBeTruthy();
});
it('bounds large workspace reads to three workers and ignores concurrent load requests',async()=>{
  let active=0,maximum=0;vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockImplementation(async()=>{active++;maximum=Math.max(active,maximum);await Promise.resolve();active--;return ok(page());});
  const store=useWorkspaceActivity();const work=store.load(Array.from({length:12},(_,id)=>({id:id+1,name:String(id)})),5,'history');await store.load(sources,5,'history');await work;
  expect(maximum).toBe(3);expect(store.rows).toHaveLength(12);await store.load([],5,'history');expect(store.busy).toBe(false);
});
it('preserves changes identity on identical reads and handles missing and failed responses',async()=>{
  const value={id:1,name:'One',localPath:'C:/one',status:{} as never,files:[]};const api=vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockResolvedValue(ok(value));const store=useWorkspaceActivity();
  await store.load([sources[0]!],5,'changes');const previous=store.changes[1];await store.readChanges(sources[0]!,5);expect(store.changes[1]).toBe(previous);
  api.mockResolvedValueOnce(ok(null));await store.readChanges(sources[0]!,5);expect(store.errors[1]).toBeTruthy();expect(store.changes[1]).toBe(previous);
  api.mockRejectedValueOnce(new ApiError('Read failed'));await store.readChanges(sources[0]!,5);expect(store.errors[1]).toBe('Read failed');
  api.mockRejectedValueOnce(new Error('private'));await store.readChanges(sources[0]!,5);expect(store.errors[1]).not.toContain('private');
});
it('aborts late history responses on reset and never starts the remaining sources',async()=>{
  let resolve!:(value:ReturnType<typeof ok<HistoryPage>>)=>void;
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockImplementation(()=>new Promise(done=>{resolve=done;}));const store=useWorkspaceActivity();
  const work=store.load([sources[0]!],5,'history');store.reset();resolve(ok(page()));await work;expect(store.rows).toEqual([]);expect(api.mock.calls[0]![4]?.aborted).toBe(true);expect(store.busy).toBe(false);
});
it('ignores a replaced changes read and cancellation errors without discarding the latest result',async()=>{
  let resolve!:(value:Awaited<ReturnType<RepositoryChangesApiService['getChanges']>>)=>void;
  const api=vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockReturnValueOnce(new Promise(done=>{resolve=done;})).mockResolvedValueOnce(ok({id:1,name:'Latest',localPath:'C:/one',status:{} as never,files:[]}));
  const store=useWorkspaceActivity();const first=store.readChanges(sources[0]!,5);await store.readChanges(sources[0]!,5);resolve(ok(null));await first;expect(store.changes[1]!.name).toBe('Latest');expect(store.errors[1]).toBeUndefined();
  api.mockImplementationOnce(async(_w,_r,signal)=>{store.stop();throw new ApiError(signal!.aborted?'cancelled':'unexpected');});await store.readChanges(sources[0]!,5);expect(store.errors[1]).toBeUndefined();
});
it('uses the current language and workspace in real history and changes requests',async()=>{
  const changes={id:1,name:'One',localPath:'C:/one',status:{} as never,files:[]};
  const fetch=vi.fn().mockImplementation(async(url:string)=>new Response(JSON.stringify(ok(url.includes('/RepositoryHistory/')?page():changes))));vi.stubGlobal('fetch',fetch);
  const store=useWorkspaceActivity();useLanguageStore().setLanguage('es');await store.load([sources[0]!],5,'history');
  useLanguageStore().setLanguage('en');await store.load([sources[0]!],5,'changes');
  expect(fetch.mock.calls[0]![0]).toContain('/api/RepositoryHistory/GetHistory?');expect(fetch.mock.calls[1]![0]).toContain('GetChanges?');
  for(const call of fetch.mock.calls){expect(call[0]).toContain('workspaceId=5');expect(call[0]).toContain('repositoryId=1');}
  expect(new Headers(fetch.mock.calls[0]![1].headers).get('Accept-Language')).toBe('es');expect(new Headers(fetch.mock.calls[1]![1].headers).get('Accept-Language')).toBe('en');
  expect(store.rows[0]!.repositoryId).toBe(1);expect(store.changes[1]!.name).toBe('One');expect(store.errors).toEqual({});
});
it('starts a paginated read from page zero when the source has no cached history',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValue(ok(page('first',true)));const store=useWorkspaceActivity();
  await store.read(sources[0]!,5,{branch:'main',search:''},true);
  expect(api).toHaveBeenCalledWith(5,1,0,null,expect.any(AbortSignal),{branch:'main',search:''});expect(store.pages[1]!.page).toBe(1);expect(store.rows.map(row=>row.commit.sha)).toEqual(['first']);expect(store.more).toBe(true);
});
it('keeps loaded history when a later refresh page arrives after cancellation',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValueOnce(ok(page('old',true))).mockResolvedValueOnce(ok(page('tail')));
  const store=useWorkspaceActivity();await store.load([sources[0]!],5,'history');await store.load([sources[0]!],5,'history',undefined,true);const previous=store.pages[1];
  let resolve!:(value:Awaited<ReturnType<RepositoryHistoryApiService['getHistory']>>)=>void;
  api.mockResolvedValueOnce(ok(page('new',true))).mockReturnValueOnce(new Promise(done=>{resolve=done;}));
  const reading=store.read(sources[0]!,5,{branch:'',search:''});await flushPromises();expect(api).toHaveBeenCalledTimes(4);store.stop();resolve(ok(page('late')));await reading;
  expect(api.mock.calls[3]![4]?.aborted).toBe(true);expect(store.pages[1]).toBe(previous);expect(store.rows.map(row=>row.commit.sha)).not.toContain('new');expect(store.errors[1]).toBeUndefined();
});
it('does not report cancellation as a history failure or replace the known snapshot',async()=>{
  const api=vi.spyOn(RepositoryHistoryApiService.prototype,'getHistory').mockResolvedValueOnce(ok(page()));const store=useWorkspaceActivity();await store.load([sources[0]!],5,'history');const previous=store.pages[1];
  api.mockImplementationOnce(async(_workspace,_repository,_page,_snapshot,signal)=>{store.stop();expect(signal?.aborted).toBe(true);throw new DOMException('cancelled','AbortError');});
  await store.read(sources[0]!,5,{branch:'',search:''});expect(store.pages[1]).toBe(previous);expect(store.errors[1]).toBeUndefined();
});
