import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {nextTick} from 'vue';
import {createPinia,setActivePinia} from 'pinia';
import {createMemoryHistory,createRouter} from 'vue-router';
import Monitor from './AutoFetchMonitor.vue';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useApplicationSettings} from '../../core/preferences/application-settings.store';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
import {useOperationStore} from '../../core/operations/operation.store';
import {BatchOperationService,type BatchRow} from '../../core/repositories/batch-operation.service';
import {useBatchOperationStore} from '../../core/repositories/batch-operation.store';
import {useLoadingStore} from '../../core/loading/loading.store';
import type {OperationSnapshot} from '../../core/operations/operation.model';
import {useLanguageStore} from '../../core/i18n/language.store';
let page:VueWrapper|undefined;
const snapshot=(id:string):OperationSnapshot=>({id,revision:1,state:'queued',createdAt:'now',finishedAt:null,parallelism:1,items:[]});
const ready:Partial<BatchRow>={state:'ready',profileId:7,request:{repositoryId:1,workspaceId:5,operation:'fetch',name:'origin',newName:''},plan:{token:'token',operation:'fetch',name:'origin',newName:'',sha:''}};
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.useFakeTimers();vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');});
afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();vi.useRealTimers();});
async function render(path='/workspaces/5'){
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/workspaces/:id',component:{template:'<div />'}},{path:'/repositories/:repositoryId',component:{template:'<div />'}}]});await router.push(path);
 useExplorerStore().index={workspaces:[{id:5,name:'Team'}],repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[5],state:'clean',status:null,error:null},{id:2,name:'Other',localPath:'C:/other',workspaceIds:[6],state:'clean',status:null,error:null}]};
 page=mount(Monitor,{global:{plugins:[router]}});return router;
}
async function start(){useUserPreferences().loaded=true;await nextTick();await flushPromises();}
it('defaults to no automatic fetch and ignores legacy periodic settings',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare');useApplicationSettings().set('autoFetchMinutes',1);
 await render();await start();expect(prepare).not.toHaveBeenCalled();
 useApplicationSettings().set('fetchOnStartup',true);await vi.advanceTimersByTimeAsync(3600000);
 expect(prepare).not.toHaveBeenCalled();
});
it('waits for saved preferences and the initial catalog, fetches once and never repeats on timers or navigation',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue(ready);
 const submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue(snapshot('queued'));
 useExplorerStore().loading=true;const router=await render();useApplicationSettings().set('fetchOnStartup',true,{workspaceId:5});
 await start();expect(prepare).not.toHaveBeenCalled();useExplorerStore().loading=false;await flushPromises();
 expect(prepare).toHaveBeenCalledTimes(1);expect(prepare.mock.calls[0]![0]).toMatchObject({id:1,workspaceId:5});
 expect(submit).toHaveBeenCalledWith(expect.objectContaining({parallelism:1,items:[{execution:{request:ready.request,token:'token'},profileId:7}]}));
 await router.push('/workspaces/6');useExplorerStore().loading=true;await nextTick();useExplorerStore().loading=false;
 await vi.advanceTimersByTimeAsync(3600000);await flushPromises();expect(prepare).toHaveBeenCalledTimes(1);expect(submit).toHaveBeenCalledTimes(1);
});
it('uses unique workspace membership or repository context for a startup outside workspaces',async()=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue({...ready,profileId:undefined});
 const submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue(snapshot('queued'));
 useApplicationSettings().set('fetchOnStartup',true);await render('/repositories/1');
 const explorer=useExplorerStore();explorer.index.repositories[0]!.workspaceIds=[5,6];
 await start();expect(prepare.mock.calls.map(call=>call[0].workspaceId)).toEqual([0,6]);expect(submit.mock.calls[0]![0].items[0]!.profileId).toBeNull();
});
it.each(['hidden','busy','mutation','active'] as const)('does not start when %s and does not retry later',async(reason)=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare');useApplicationSettings().set('fetchOnStartup',true);await render();
 if(reason==='hidden')vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
 if(reason==='busy')useBatchOperationStore().phase='reviewing';
 if(reason==='mutation')useLoadingStore().begin({label:'loadingOperation',mutation:true});
 if(reason==='active')useOperationStore().executions=[snapshot('user')];
 await start();expect(prepare).not.toHaveBeenCalled();useBatchOperationStore().phase='idle';useLoadingStore().operations=[];useOperationStore().executions=[];
 vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');await vi.advanceTimersByTimeAsync(600000);expect(prepare).not.toHaveBeenCalled();
});
it.each(['hidden','busy','mutation','active','disposed'] as const)('rechecks %s after asynchronous preparation without submitting',async(reason)=>{
 let complete!:(value:Partial<BatchRow>)=>void;
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
 const submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue(snapshot('queued'));useApplicationSettings().set('fetchOnStartup',true);await render();await start();
 if(reason==='hidden')vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
 if(reason==='busy')useBatchOperationStore().phase='reviewing';
 if(reason==='mutation')useLoadingStore().begin({label:'loadingOperation',mutation:true});
 if(reason==='active')useOperationStore().executions=[snapshot('user')];
 if(reason==='disposed'){page!.unmount();page=undefined;expect(prepare.mock.calls[0]![3].aborted).toBe(true);}
 complete(ready);await flushPromises();expect(submit).not.toHaveBeenCalled();
});
it.each([{state:'skipped'},{state:'ready',plan:ready.plan},{state:'ready',request:ready.request}] as Partial<BatchRow>[])('ignores incomplete or skipped review %j',async(review)=>{
 vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue(review);const submit=vi.spyOn(useOperationStore(),'submit');useApplicationSettings().set('fetchOnStartup',true);await render();await start();expect(submit).not.toHaveBeenCalled();
});
it.each(['prepare','submit'] as const)('reports %s failures without repeating automatically',async(stage)=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue(ready),submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue(snapshot('queued'));
 (stage==='prepare'?prepare:submit).mockRejectedValue(new Error('offline'));useApplicationSettings().set('fetchOnStartup',true,{workspaceId:5});await render();await start();
 expect(useOperationStore().error).toBe('offline');await vi.advanceTimersByTimeAsync(600000);expect(prepare).toHaveBeenCalledTimes(1);
});
it.each(['prepare','submit'] as const)('localizes non-Error %s failures',async(stage)=>{
 const prepare=vi.spyOn(BatchOperationService.prototype,'prepare').mockResolvedValue(ready),submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue(snapshot('queued'));
 (stage==='prepare'?prepare:submit).mockRejectedValue('private');useApplicationSettings().set('fetchOnStartup',true,{workspaceId:5});await render();await start();expect(useOperationStore().error).toBe(useLanguageStore().t('m8Error'));
});
it('ignores a late rejected preparation after unmount',async()=>{
 let reject!:(reason:Error)=>void;vi.spyOn(BatchOperationService.prototype,'prepare').mockImplementation(()=>new Promise((_resolve,fail)=>{reject=fail;}));
 useApplicationSettings().set('fetchOnStartup',true);await render();await start();page!.unmount();page=undefined;reject(new Error('late'));await flushPromises();expect(useOperationStore().error).toBe('');
});
it.each(['pt-BR','en','es'])('uses the current %s language for startup preflight',async(language)=>{
 const fetch=vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(JSON.stringify({success:true,result:{remotes:[],currentBranch:'main',operationState:null},errors:[],messages:[]}),{status:200,headers:{'Content-Type':'application/json'}}));
 useApplicationSettings().set('fetchOnStartup',true,{workspaceId:5});await render();useLanguageStore().setLanguage(language);await start();
 expect(fetch).toHaveBeenCalledWith('/api/RepositoryBranch/GetResources?repositoryId=1&workspaceId=5',expect.objectContaining({headers:expect.objectContaining({'Accept-Language':language}),signal:expect.any(AbortSignal)}));
});
