import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {flushPromises} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {useBatchOperationStore} from './batch-operation.store';
import {BatchOperationService} from './batch-operation.service';
import {useOperationStore} from '../operations/operation.store';
import {useLoadingStore} from '../loading/loading.store';
import {useRepositoryActions} from './repository-actions.store';
import {useExplorerStore} from '../catalog/explorer.store';
import {ApiError} from '../api/api-error';
import {useLanguageStore} from '../i18n/language.store';
import type {OperationSnapshot} from '../operations/operation.model';
const repos=[1,2,3].map(id=>({id,workspaceId:5,name:'Repo '+id}));
it('passes the reviewed Pull choices to every repository before submitting any operation',async()=>{
 const f=setup(),options={pullStrategy:'rebase' as const,autoStash:true};await f.store.review(repos,'pull','',options);
 expect(f.prepare).toHaveBeenCalledTimes(3);for(const [index,repo]of repos.entries())expect(f.prepare.mock.calls[index]).toEqual([expect.objectContaining({id:repo.id,workspaceId:5}),'pull','',expect.any(AbortSignal),options]);expect(f.submit).not.toHaveBeenCalled();
});
const ready={state:'ready' as const,message:'',request:{repositoryId:1,workspaceId:5,operation:'fetch' as const,name:'origin',newName:''},plan:{token:'a'.repeat(64),operation:'fetch' as const,name:'origin',newName:'',sha:''}};
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
function setup(){const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(async repo=>({...ready,request:{...ready.request,repositoryId:repo.id}}));const operations=useOperationStore();const submit=vi.spyOn(operations,'submit').mockImplementation(async request=>{const value:OperationSnapshot={id:request.id,revision:1,state:'running',createdAt:'2026-12-08T12:00:00Z',finishedAt:null,parallelism:request.parallelism,items:request.items.map((item,index)=>({position:index+1,repositoryId:item.execution!.request.repositoryId,workspaceId:5,name:'Repo',operation:'fetch',profile:'Work',code:'',state:'queued',startedAt:null,finishedAt:null}))};operations.merge(value);return value;});const control=vi.spyOn(operations,'control').mockResolvedValue();const refresh=vi.spyOn(useRepositoryActions(),'invalidate').mockResolvedValue();return{store:useBatchOperationStore(),operations,prepare,submit,control,refresh,loading:useLoadingStore()};}
it.each([1,2,3,10])('limits preflight concurrency to %i and preserves order when checks finish out of order',async limit=>{
 const f=setup(),repositories=Array.from({length:12},(_,index)=>index+1).map(id=>({id,workspaceId:5,name:'Repo '+id}));
 const pending=new Map<number,()=>void>();let active=0,peak=0;
 f.prepare.mockImplementation(async repo=>{
  active++;peak=Math.max(peak,active);
  await new Promise<void>(resolve=>pending.set(repo.id,resolve));
  active--;return {...ready,request:{...ready.request,repositoryId:repo.id}};
 });
 f.store.parallelism=limit;const reviewing=f.store.review([...repositories,repositories[0]!],'fetch','');
 expect(f.prepare).toHaveBeenCalledTimes(limit);expect(f.store.busy).toBe(true);
 while(pending.size){const id=Math.max(...pending.keys());const finish=pending.get(id)!;pending.delete(id);finish();await flushPromises();expect(active).toBeLessThanOrEqual(limit);}
 await reviewing;expect(peak).toBe(limit);expect(f.prepare).toHaveBeenCalledTimes(12);
 expect(f.store.rows.map(row=>row.id)).toEqual(repositories.map(repo=>repo.id));expect(f.store.rows.every(row=>row.state==='ready')).toBe(true);
 expect(f.store.phase).toBe('review');expect(f.submit).not.toHaveBeenCalled();expect(f.loading.operations).toHaveLength(0);
});
it('stops scheduling parallel checks while allowing active preflights to finish',async()=>{
 const f=setup(),pending:Array<()=>void>=[];f.store.parallelism=2;
 f.prepare.mockImplementation(async()=>{await new Promise<void>(resolve=>pending.push(resolve));return ready;});
 const reviewing=f.store.review(repos,'fetch','');expect(f.prepare).toHaveBeenCalledTimes(2);
 f.store.stop();pending.forEach(resolve=>resolve());await reviewing;
 expect(f.prepare).toHaveBeenCalledTimes(2);expect(f.store.rows.map(row=>row.state)).toEqual(['ready','ready','pending']);
 expect(f.store.busy).toBe(false);expect(f.submit).not.toHaveBeenCalled();expect(f.loading.operations).toHaveLength(0);
});
it('finishes an empty review without starting any preflight',async()=>{
 const f=setup();f.store.parallelism=3;await f.store.review([],'fetch','');expect(f.prepare).not.toHaveBeenCalled();expect(f.store.phase).toBe('review');expect(f.loading.operations).toHaveLength(0);
});
it('reviews every repository before handing immutable reviewed tokens and order to the backend',async()=>{const f=setup();await f.store.review([...repos,repos[0]!],'fetch',' main ');expect(f.prepare).toHaveBeenCalledTimes(3);expect(f.submit).not.toHaveBeenCalled();f.store.parallelism=2;await f.store.run();expect(f.submit).toHaveBeenCalledOnce();expect(f.submit.mock.calls[0]![0].items.map(item=>item.execution!.request.repositoryId)).toEqual([1,2,3]);expect(f.submit.mock.calls[0]![0].parallelism).toBe(2);expect(f.store.phase).toBe('running');expect(f.store.branch).toBe('main');await f.store.run();await f.store.review(repos,'push','');f.store.reset();expect(f.store.rows).toHaveLength(3);});
it('reconciles server states without executing Git again and explicitly continues only queued work',async()=>{const f=setup();await f.store.review(repos,'fetch','');await f.store.run();const current=f.operations.executions[0]!;f.operations.merge({...current,revision:2,state:'paused',items:current.items.map((item,index)=>({...item,state:index===0?'success':index===1?'failed':'queued',code:index===1?'review':'',finishedAt:index<2?'now':null}))});expect(f.store.rows.map(row=>row.state)).toEqual(['success','failed','ready']);expect(f.store.completed).toBe(2);expect(f.store.phase).toBe('paused');await f.store.run();expect(f.control).toHaveBeenCalledWith(current.id,'continue');expect(f.submit).toHaveBeenCalledOnce();f.operations.merge({...current,revision:3,state:'done',finishedAt:'now',items:current.items.map(item=>({...item,state:'success',finishedAt:'now'}))});expect(f.store.phase).toBe('done');f.store.reset();expect(f.store.phase).toBe('idle');});
it('preserves skipped and invalid preflight results and blocks busy repository reviews',async()=>{const f=setup();f.loading.begin({repositoryId:1,mutation:true,label:'loadingOperation'});f.prepare.mockResolvedValueOnce({state:'skipped',message:'no remote'}).mockRejectedValueOnce(new ApiError('missing branch'));await f.store.review(repos,'checkout','feature');expect(f.store.rows.map(row=>row.state)).toEqual(['invalid','skipped','invalid']);expect(f.store.rows[2]!.message).toBe('missing branch');await f.store.run();expect(f.submit).not.toHaveBeenCalled();});
it('requests stop after current work while preserving backend ownership across dialog closure',async()=>{const f=setup();await f.store.review(repos,'push','');await f.store.run();f.store.visible=false;f.store.stop();expect(f.store.stopRequested).toBe(true);expect(f.control).toHaveBeenCalledWith(f.store.executionId,'stop');expect(f.store.busy).toBe(true);});
it('does not resubmit when a submission response is lost and reports uncertainty',async()=>{const f=setup();f.submit.mockRejectedValueOnce(new ApiError('lost response'));const reread=vi.spyOn(f.operations,'refresh').mockResolvedValue();await f.store.review(repos,'fetch','');await f.store.run();expect(f.store.rows.every(row=>row.state==='uncertain')).toBe(true);expect(reread).toHaveBeenCalledOnce();await f.store.run();await f.store.review(repos,'fetch','');expect(f.submit).toHaveBeenCalledOnce();});
it('acknowledges uncertain results only after outstanding mutations are reconciled and refresh succeeds',async()=>{const f=setup();await f.store.review(repos,'fetch','');const row=f.store.rows[0]!;row.state='uncertain';const token=f.loading.begin({repositoryId:1,mutation:true,label:'loadingOperation'});await f.store.acknowledge(1);expect(f.refresh).not.toHaveBeenCalled();f.loading.finish(token);f.refresh.mockImplementationOnce(async()=>{useExplorerStore().error='offline';});await f.store.acknowledge(1);expect(row.state).toBe('uncertain');expect(row.message).toBe('offline');useExplorerStore().error='';await f.store.acknowledge(1);expect(row.state).toBe('failed');await f.store.acknowledge(99);await f.store.acknowledge(2);});
it('can stop a pending review and preserves localized and unexpected failures',async()=>{const f=setup();f.prepare.mockImplementationOnce(async()=>{f.store.stop();throw new Error('private');});await f.store.review(repos,'fetch','');expect(f.prepare).toHaveBeenCalledOnce();expect(f.store.rows[0]!.message).not.toContain('private');expect(f.store.rows[1]!.state).toBe('pending');f.store.reset();expect(f.store.rows).toEqual([]);});
it('describes never-started cancelled items as cancelled even for older interrupted snapshots',async()=>{const f=setup();await f.store.review(repos,'fetch','');await f.store.run();const current=f.operations.executions[0]!;f.operations.merge({...current,revision:2,state:'interrupted',finishedAt:'now',items:current.items.map(item=>({...item,state:'cancelled',code:'interrupted',finishedAt:'now'}))});expect(f.store.rows[0]!.state).toBe('cancelled');expect(f.store.rows[0]!.message).toContain('Cancelamento solicitado');expect(f.store.rows[0]!.message).not.toContain('pode ter sido aplicado');});
it.each([
  ['authentication','opsAuthentication'],['cancelled','opsCancelled'],['unexpected','opsUnknown'],
] as const)('maps server diagnostic code %s without replaying the batch',async(code,key)=>{
  const f=setup();await f.store.review(repos,'fetch','');await f.store.run();const current=f.operations.executions[0]!;
  f.operations.merge({...current,revision:2,state:'stopping',items:[{...current.items[0]!,state:'failed',code},{...current.items[1]!,repositoryId:99}]});
  expect(f.store.rows[0]!.message).toBe(useLanguageStore().t(key));expect(f.store.rows[0]!.state).toBe('failed');
  expect(f.store.rows[1]!.state).toBe('ready');expect(f.store.stopRequested).toBe(true);expect(f.submit).toHaveBeenCalledOnce();
});
it('ignores other jobs and preserves an explicit machine or account profile in the submission',async()=>{
  const f=setup();await f.store.review(repos,'fetch','');f.store.rows[0]!.profileId=0;f.store.rows[1]!.profileId=7;
  await f.store.run();const current=f.operations.executions[0]!;
  expect(f.submit.mock.calls[0]![0].items.map(item=>item.profileId)).toEqual([0,7,null]);
  f.operations.executions=[{...current,id:'another-job',state:'done',finishedAt:'now'}];
  expect(f.store.phase).toBe('running');expect(f.store.rows.every(row=>row.state==='ready')).toBe(true);
});
it('does not acknowledge uncertain outcomes while another batch item is running',async()=>{
  const f=setup();await f.store.review(repos,'fetch','');await f.store.run();f.store.rows[0]!.state='uncertain';
  await f.store.acknowledge(1);expect(f.refresh).not.toHaveBeenCalled();expect(f.store.rows[0]!.state).toBe('uncertain');
  f.store.phase='paused';await f.store.run();expect(f.control).not.toHaveBeenCalled();
});
it('keeps the running phase when a continued job is not present in the loaded history',async()=>{
  const f=setup();await f.store.review(repos,'fetch','');await f.store.run();f.store.phase='paused';
  f.control.mockImplementationOnce(async()=>{f.operations.executions=[];});await f.store.run();
  expect(f.control).toHaveBeenCalledWith(f.store.executionId,'continue');expect(f.store.phase).toBe('running');expect(f.submit).toHaveBeenCalledOnce();
});
it('rejects review for a repository already owned by an individual action',async()=>{
  const f=setup();useRepositoryActions().busy[1]=true;await f.store.review([repos[0]!],'fetch','');
  expect(f.prepare).not.toHaveBeenCalled();expect(f.store.rows[0]!.state).toBe('invalid');expect(f.store.rows[0]!.message).toBe(useLanguageStore().t('loadingConflict'));
});
it('uses the current language and workspace when reading preflight resources through the domain service',async()=>{
  const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({success:true,result:{remotes:[],operationState:''},errors:[],messages:[]})));
  vi.stubGlobal('fetch',fetch);useLanguageStore().setLanguage('es');const store=useBatchOperationStore();await store.review([repos[0]!],'fetch','');
  expect(fetch).toHaveBeenCalledOnce();expect(fetch.mock.calls[0]![0]).toContain('repositoryId=1');expect(fetch.mock.calls[0]![0]).toContain('workspaceId=5');
  expect(fetch.mock.calls[0]![1].headers['Accept-Language']).toBe('es');expect(store.rows[0]!.state).toBe('skipped');
});
it.each(['fetch','pull','push','checkout'] as const)('executes only ready %s repositories while retaining empty and invalid review entries',async operation=>{
 const f=setup(),message=useLanguageStore().t('changesClean');f.prepare.mockImplementation(async repo=>{if(repo.id===1)throw new ApiError(message);if(repo.id===2)return{state:'skipped',message};return{...ready,request:{...ready.request,operation,repositoryId:repo.id}};});
 await f.store.review(repos,operation,'feature');expect(f.store.rows.map(row=>row.state)).toEqual(['invalid','skipped','ready']);expect(f.store.rows[0]!.message).toBe(message);await f.store.run();expect(f.submit).toHaveBeenCalledOnce();expect(f.submit.mock.calls[0]![0].items.map(item=>item.execution!.request.repositoryId)).toEqual([3]);expect(f.store.rows[0]!.state).toBe('invalid');expect(f.store.rows[1]!.state).toBe('skipped');
});

it('reviews all repositories concurrently while their local reads are pending',async()=>{const f=setup();f.store.parallelism=3;repos.forEach(repo=>f.loading.begin({repositoryId:repo.id,label:'changesLoading',mutation:false}));await f.store.review(repos,'fetch','');expect(f.prepare).toHaveBeenCalledTimes(3);expect(f.store.rows.every(row=>row.state==='ready')).toBe(true);});
