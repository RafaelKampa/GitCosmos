import {beforeEach,afterEach,it,expect,vi} from 'vitest';import {mount,type VueWrapper} from '@vue/test-utils';import {createPinia,setActivePinia} from 'pinia';import {createMemoryHistory,createRouter} from 'vue-router';
import Monitor from './AutoFetchMonitor.vue';import {useExplorerStore} from '../../core/catalog/explorer.store';import {useApplicationSettings} from '../../core/preferences/application-settings.store';import {useOperationStore} from '../../core/operations/operation.store';import {BatchOperationService} from '../../core/repositories/batch-operation.service';import {useBatchOperationStore} from '../../core/repositories/batch-operation.store';
import {useLoadingStore} from '../../core/loading/loading.store';
import type {OperationSnapshot} from '../../core/operations/operation.model';
import type {BatchRow} from '../../core/repositories/batch-operation.service';
import {useLanguageStore} from '../../core/i18n/language.store';
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.useFakeTimers();vi.setSystemTime(0);vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');});afterEach(()=>{page?.unmount();vi.restoreAllMocks();vi.useRealTimers();});
async function render(){const router=createRouter({history:createMemoryHistory(),routes:[{path:'/workspaces/:id',component:{template:'<div />'}}]});await router.push('/workspaces/5');useExplorerStore().index={workspaces:[{id:5,name:'Team'}],repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[5],state:'clean',status:null,error:null},{id:2,name:'Other',localPath:'C:/other',workspaceIds:[6],state:'clean',status:null,error:null}]};page=mount(Monitor,{global:{plugins:[router]}});return page.vm as unknown as {tick:()=>Promise<void>};}
it('runs only a reviewed fetch after the configured interval and suppresses failed attempts',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockRejectedValue(new Error('offline')),vm=await render();await vm.tick();expect(prepare).not.toHaveBeenCalled();useApplicationSettings().set('autoFetchMinutes',1,{workspaceId:5});await vm.tick();vi.setSystemTime(60001);await vm.tick();expect(prepare).toHaveBeenCalledTimes(1);expect(prepare.mock.calls[0]![0].id).toBe(1);vi.setSystemTime(300000);await vm.tick();expect(prepare).toHaveBeenCalledTimes(1);
});
it.each(['pt-BR','en','es'])('uses the current %s language in automatic preflight HTTP requests',async(language)=>{
 const fetch=vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(JSON.stringify({success:true,result:{remotes:[],currentBranch:'main',operationState:null},errors:[],messages:[]}),{status:200,headers:{'Content-Type':'application/json'}}));
 const submit=vi.spyOn(useOperationStore(),'submit');
 const vm=await render();useApplicationSettings().set('autoFetchMinutes',1);await vm.tick();expect(fetch).not.toHaveBeenCalled();
 // Change the language after the API service was constructed.
 useLanguageStore().setLanguage(language);vi.setSystemTime(60001);await vm.tick();
 expect(fetch).toHaveBeenCalledTimes(1);
 expect(fetch).toHaveBeenCalledWith('/api/RepositoryBranch/GetResources?repositoryId=1&workspaceId=5',expect.objectContaining({headers:expect.objectContaining({'Accept-Language':language}),signal:expect.any(AbortSignal)}));
 expect(submit).not.toHaveBeenCalled();expect(useOperationStore().error).toBe('');
});
const ready:Partial<BatchRow>={state:'ready',profileId:7,request:{repositoryId:1,workspaceId:5,operation:'fetch',name:'origin',newName:''},plan:{token:'token',operation:'fetch',name:'origin',newName:'',sha:''}};
const snapshot=(id:string):OperationSnapshot=>({id,revision:1,state:'queued',createdAt:'now',finishedAt:null,parallelism:1,items:[]});
async function due(){const vm=await render();useApplicationSettings().set('autoFetchMinutes',1);await vm.tick();vi.setSystemTime(60001);return vm;}
it('uses the scheduled timer, waits for active executions and local mutations, and ignores concurrent ticks',async()=>{
 let complete!:(value:Partial<BatchRow>)=>void;
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
 const vm=await due(),store=useOperationStore();store.executions=[snapshot('user-job')];await vm.tick();expect(prepare).not.toHaveBeenCalled();store.executions=[];
 const loading=useLoadingStore(),token=loading.begin({label:'loadingOperation',mutation:true});await vm.tick();expect(prepare).not.toHaveBeenCalled();loading.finish(token);
 const pending=vm.tick();await vm.tick();expect(prepare).toHaveBeenCalledTimes(1);complete({state:'skipped'});await pending;
 await vi.advanceTimersByTimeAsync(30000);expect(prepare).toHaveBeenCalledTimes(1);
});
it.each(['hidden','busy','mutation','active','route','disposed'] as const)('rechecks %s after preflight without submitting a stale fetch',async(reason)=>{
 let complete!:(value:Partial<BatchRow>)=>void;
 vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
 const store=useOperationStore(),submit=vi.spyOn(store,'submit').mockResolvedValue(snapshot('queued')),vm=await due();const pending=vm.tick();
 if(reason==='hidden')vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
 if(reason==='busy')useBatchOperationStore().phase='reviewing';
 if(reason==='mutation')useLoadingStore().begin({label:'loadingOperation',mutation:true});
 if(reason==='active')store.executions=[snapshot('other')];
 if(reason==='route')await (page!.vm.$router).push('/workspaces/6');
 if(reason==='disposed'){page!.unmount();page=undefined;}
 complete(ready);await pending;expect(submit).not.toHaveBeenCalled();
 if(reason==='disposed')await vm.tick();
});
it.each([{state:'skipped'}, {state:'ready',plan:ready.plan}, {state:'ready',request:ready.request}] as Partial<BatchRow>[])('does not queue an incomplete or skipped review (%j)',async(review)=>{
 vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue(review);const submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue(snapshot('queued'));const vm=await due();await vm.tick();expect(submit).not.toHaveBeenCalled();
});
it('keeps failed completed automatic jobs suppressed and observes unfinished and unknown jobs safely',async()=>{
 vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue(ready);const store=useOperationStore(),submit=vi.spyOn(store,'submit').mockResolvedValue(snapshot('queued'));const vm=await due();await vm.tick();
 const request=submit.mock.calls[0]![0];expect(request.items[0]!.profileId).toBe(7);
 store.executions=[];await vm.tick();store.executions=[snapshot(request.id)];await vm.tick();
 store.executions=[{...snapshot(request.id),state:'failed',finishedAt:'done',items:[{position:1,repositoryId:1,workspaceId:5,name:'Repo',operation:'fetch',state:'failed',profile:'',code:'denied',startedAt:'now',finishedAt:'done'}]}];
 await vm.tick();vi.setSystemTime(600000);await vm.tick();expect(submit).toHaveBeenCalledTimes(1);
});
it('reports non-Error failures without retrying and checks visibility between repositories',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(async()=>{vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');throw 'offline';});
 const vm=await due();const explorer=useExplorerStore();explorer.index={...explorer.index,repositories:[...explorer.index.repositories,{...explorer.index.repositories[0]!,id:3}]};
 // Initialize the additional repository before the due tick.
 vi.setSystemTime(0);await vm.tick();vi.setSystemTime(60001);await vm.tick();expect(prepare).toHaveBeenCalledTimes(1);expect(useOperationStore().error).toBeTruthy();
});
it('applies repository preferences outside a workspace and aborts pending preparation on unmount',async()=>{
 const vm=await render();await page!.vm.$router.push('/workspaces/0');useApplicationSettings().set('autoFetchMinutes',1);
 let complete!:(value:Partial<BatchRow>)=>void;
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
 await vm.tick();vi.setSystemTime(60001);const pending=vm.tick();expect(prepare.mock.calls[0]![0].workspaceId).toBe(0);
 const signal=prepare.mock.calls[0]![3];page!.unmount();page=undefined;expect(signal.aborted).toBe(true);complete({state:'skipped'});await pending;
});
it('does not fetch while hidden or while a reviewed user operation is busy',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare'),vm=await render();useApplicationSettings().set('autoFetchMinutes',1);vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');await vm.tick();expect(prepare).not.toHaveBeenCalled();vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');useBatchOperationStore().phase='reviewing';await vm.tick();expect(prepare).not.toHaveBeenCalled();
});
it('submits reviewed fetch tokens and permits the next interval only after a successful result',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue({state:'ready',request:{repositoryId:1,workspaceId:5,operation:'fetch',name:'origin',newName:''},plan:{token:'token',operation:'fetch',name:'origin',newName:'',sha:''}}),store=useOperationStore();const submit=vi.spyOn(store,'submit').mockResolvedValue({id:'ignored',revision:1,state:'queued',createdAt:'now',finishedAt:null,parallelism:1,items:[]});const vm=await render();useApplicationSettings().set('autoFetchMinutes',1);await vm.tick();vi.setSystemTime(60001);await vm.tick();expect(submit).toHaveBeenCalledTimes(1);const request=submit.mock.calls[0]![0];expect(request.items[0]!.execution!.request.operation).toBe('fetch');
 store.executions=[{id:request.id,revision:2,state:'done',createdAt:'now',finishedAt:'now',parallelism:1,items:[{position:1,repositoryId:1,workspaceId:5,name:'Repo',operation:'fetch',state:'success',profile:'',code:'',startedAt:'now',finishedAt:'now'}]}];await vm.tick();vi.setSystemTime(120002);await vm.tick();expect(prepare).toHaveBeenCalledTimes(2);
});
