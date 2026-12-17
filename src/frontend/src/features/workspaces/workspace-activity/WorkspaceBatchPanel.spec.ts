import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import Textarea from 'primevue/textarea';
import InputText from 'primevue/inputtext';
import WorkspaceBatchPanel from './WorkspaceBatchPanel.vue';
import {useExplorerStore} from '../../../core/catalog/explorer.store';
import {WorkspaceBatchService} from '../../../core/workspaces/workspace-batch.service';
import {useOperationStore} from '../../../core/operations/operation.store';
import {useExplorerPreferences} from '../../../core/preferences/explorer-preferences.store';
import {useRepositoryOrder} from '../../../core/preferences/repository-order.store';
import {useLoadingStore} from '../../../core/loading/loading.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
import {RepositoryStashApiService} from '../../../core/repositories/repository-stash-api.service';
import {RepositoryBranchApiService} from '../../../core/repositories/repository-branch-api.service';
import {ApiError} from '../../../core/api/api-error';
import {useExplorerAppearance} from '../../../core/preferences/explorer-appearance.store';
import type {OperationSnapshot} from '../../../core/operations/operation.model';
const repositories=[{id:1,name:'One'},{id:2,name:'Two'}];
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
function setup(){
  const prepare=vi.spyOn(WorkspaceBatchService.prototype,'prepare').mockImplementation(async input=>({input:{...input},error:'',commands:['git commit'],target:'main',item:{profileId:null,commit:{token:'a'.repeat(64),request:{repositoryId:input.repositoryId,workspaceId:input.workspaceId,operation:'commit',paths:[],subject:input.message,description:'',amend:false,push:false}}}}));
  const operations=useOperationStore();const submit=vi.spyOn(operations,'submit').mockImplementation(async request=>{
    const snapshot:OperationSnapshot={id:request.id,revision:1,state:'queued',createdAt:'today',finishedAt:null,parallelism:1,items:request.items.map((item,index)=>({position:index+1,repositoryId:item.commit!.request.repositoryId,workspaceId:5,name:'Repo',operation:'commit',state:'queued',profile:'Work',code:'',startedAt:null,finishedAt:null}))};operations.merge(snapshot);return snapshot;
  });
  const page=mount(WorkspaceBatchPanel,{props:{workspaceId:5,repositories},global:{plugins:[PrimeVue]}});
  const button=(key:Parameters<ReturnType<typeof useLanguageStore>['t']>[0])=>page.findAll('button').find(button=>button.text()===useLanguageStore().t(key))!;
  return{page,prepare,operations,submit,button};
}
it('starts collapsed and provides shared and individual descriptions with a single execution control below the review',async()=>{
  const f=setup();expect(f.page.element.tagName).toBe('DETAILS');expect(f.page.element.hasAttribute('open')).toBe(false);(f.page.element as HTMLDetailsElement).open=true;await f.page.trigger('toggle');
  f.page.findAllComponents(InputText).find(input=>input.classes().includes('batch-shared-message'))!.vm.$emit('update:modelValue','Subject');
  f.page.findAllComponents(Textarea).find(input=>input.classes().includes('batch-shared-description'))!.vm.$emit('update:modelValue','Shared description');
  f.page.findAllComponents(Textarea).find(input=>input.classes().includes('batch-individual-description'))!.vm.$emit('update:modelValue','Individual description');
  useExplorerAppearance().names['repository:1']='Renamed';await flushPromises();expect(f.page.get('.batch-repository summary').text()).toContain('Renamed');
  expect(f.page.find('.batch-operation-split').exists()).toBe(false);expect(f.page.findAll('button').filter(button=>button.text()===useLanguageStore().t('wbCommit'))).toHaveLength(0);expect(f.page.findAll('button').filter(button=>button.text()===useLanguageStore().t('wbExecute'))).toHaveLength(0);await f.button('wbReview').trigger('click');await flushPromises();
  expect(f.prepare.mock.calls[0]![0]).toMatchObject({name:'Renamed',message:'Subject',description:'Individual description'});expect(f.prepare.mock.calls[1]![0].description).toBe('Shared description');
  expect(f.page.findAll('button').filter(button=>button.text()===useLanguageStore().t('wbExecute'))).toHaveLength(1);expect(f.submit).not.toHaveBeenCalled();await f.button('wbDiscard').trigger('click');expect(f.page.find('.batch-review').exists()).toBe(false);f.page.unmount();
});
it('reviews and submits shared and individual commit subjects beyond the length guide without truncation',async()=>{
 const f=setup();const shared='Shared '+ 'x'.repeat(150),individual='Individual '+ 'y'.repeat(160);
 const sharedInput=f.page.get('.batch-shared-message');expect(sharedInput.attributes('maxlength')).toBe('200');await sharedInput.setValue(shared);
 const individualInput=f.page.findAll('.batch-individual-message')[0]!;expect(individualInput.attributes('maxlength')).toBe('200');await individualInput.setValue(individual);
 await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare.mock.calls.map(call=>call[0].message)).toEqual([individual,shared]);
 await f.button('wbExecute').trigger('click');await flushPromises();expect(f.submit.mock.calls[0]![0].items.map(item=>item.commit!.request.subject)).toEqual([individual,shared]);f.page.unmount();
});

it('defaults to all repositories, keeps execution order and submits a reviewed batch only once',async()=>{
  useRepositoryOrder().save('workspace:5',[2,1]);const f=setup();
  f.page.findAllComponents(InputText).find(input=>input.classes().includes('batch-shared-message'))!.vm.$emit('update:modelValue','Shared');await flushPromises();await f.button('wbReview').trigger('click');await flushPromises();
  expect(f.prepare.mock.calls.map(call=>call[0].repositoryId)).toEqual([2,1]);expect(f.prepare.mock.calls.every(call=>call[0].workspaceId===5&&call[0].message==='Shared')).toBe(true);
  expect(f.submit).not.toHaveBeenCalled();await f.button('wbExecute').trigger('click');await flushPromises();expect(f.submit).toHaveBeenCalledOnce();
  expect(f.submit.mock.calls[0]![0].items.map(item=>item.commit!.request.repositoryId)).toEqual([2,1]);expect(useExplorerPreferences().operationsOpen).toBe(true);
  const commands=f.page.vm as unknown as {execute:()=>Promise<void>;discard:()=>void;review:()=>Promise<void>};await commands.execute();await commands.review();commands.discard();expect(f.submit).toHaveBeenCalledOnce();expect(f.button('wbDiscard').attributes('disabled')).toBeDefined();
  const current=f.operations.executions[0]!;f.operations.merge({...current,revision:2,state:'done',finishedAt:'now'});await flushPromises();await f.button('wbDiscard').trigger('click');expect(f.page.find('.batch-review').exists()).toBe(false);f.page.unmount();
});
it('shares selection with the repository list and allows choosing repositories directly in the workspace',async()=>{
  const f=setup();f.page.findAllComponents(Select)[1]!.vm.$emit('update:modelValue','selected');await flushPromises();expect(f.button('wbReview').attributes('disabled')).toBeDefined();
  await f.page.findAll('fieldset input')[1]!.setValue(true);await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare).toHaveBeenCalledOnce();expect(f.prepare.mock.calls[0]![0].repositoryId).toBe(2);f.page.unmount();
});
it('keeps individual messages and tag publication opt-in when reviewing',async()=>{
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','tag');await flushPromises();
  f.page.findAllComponents(InputText).find(input=>input.classes().includes('batch-shared-message'))!.vm.$emit('update:modelValue','Shared');f.page.findAllComponents(InputText).find(input=>input.classes().includes('batch-individual-message'))!.vm.$emit('update:modelValue','Individual');
  await f.page.findAll('.batch-repository input[type=checkbox]')[0]!.setValue(true);await f.button('wbReview').trigger('click');await flushPromises();
  expect(f.prepare.mock.calls[0]![0]).toMatchObject({message:'Individual',publish:true});expect(f.prepare.mock.calls[1]![0]).toMatchObject({message:'Shared',publish:false});f.page.unmount();
});
it('reviews individual tag names and references and exposes only the planned publication settings',async()=>{
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','tag');await flushPromises();
  const shared=f.page.get('.batch-fields').findAllComponents(InputText);shared[0]!.vm.$emit('update:modelValue','main');shared[1]!.vm.$emit('update:modelValue','shared-tag');
  const repo=f.page.findAll('.batch-repository')[0]!;repo.findComponent(Select).vm.$emit('update:modelValue','feature');repo.findAllComponents(InputText).find((input:VueWrapper)=>input.classes().includes('batch-individual-tag'))!.vm.$emit('update:modelValue','individual-tag');await repo.get('input[type=checkbox]').setValue(true);repo.findAllComponents(InputText).find((input:VueWrapper)=>input.classes().includes('batch-individual-remote'))!.vm.$emit('update:modelValue','release');
  await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare.mock.calls[0]![0]).toMatchObject({reference:'feature',tag:'individual-tag',remote:'release',publish:true});expect(f.prepare.mock.calls[1]![0]).toMatchObject({reference:'main',tag:'shared-tag',publish:false});f.page.unmount();
});
it('reviews a named stash and a per-repository merge strategy without carrying options across operations',async()=>{
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','stash');await flushPromises();f.page.findAllComponents(InputText).find(input=>input.classes().includes('batch-shared-message'))!.vm.$emit('update:modelValue','Saved work');await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare.mock.calls[0]![0]).toMatchObject({operation:'stash',message:'Saved work'});
  await f.button('wbDiscard').trigger('click');f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','merge');await flushPromises();const repo=f.page.findAll('.batch-repository')[0]!;repo.findAllComponents(Select)[1]!.vm.$emit('update:modelValue','squash');await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare.mock.calls[2]![0]).toMatchObject({operation:'merge',mergeOption:'squash'});f.page.unmount();
});
it('discovers exact stash entries and branch destinations without selecting a stash implicitly',async()=>{
  const stash=vi.spyOn(RepositoryStashApiService.prototype,'read').mockResolvedValue({success:true,result:{entries:[{reference:'stash@{1}',sha:'b'.repeat(40),message:'Named',createdAt:'today'}],hasMore:false},errors:[],messages:[]});
  const branches=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockResolvedValue({success:true,result:{currentBranch:'main',isDetached:false,hasCommits:true,branches:[{name:'main',sha:'a',upstream:null,isCurrent:true,isCheckedOut:true}]},errors:[],messages:[]});
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','stashApply');await flushPromises();const details=f.page.findAll('details.batch-repository')[0]!;
  (details.element as HTMLDetailsElement).open=true;await details.trigger('toggle');await flushPromises();expect(stash).toHaveBeenCalledWith(1,5,expect.any(AbortSignal));
  const select=details.findComponent(Select);expect(select.props('modelValue')).toBeUndefined();expect(select.props('options')).toEqual([{label:'Named · stash@{1}',value:'b'.repeat(40)}]);
  select.vm.$emit('update:modelValue','b'.repeat(40));await details.get('input[type=checkbox]').setValue(true);await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare.mock.calls[0]![0]).toMatchObject({reference:'b'.repeat(40),drop:true});
  await f.button('wbDiscard').trigger('click');f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','merge');await flushPromises();await details.trigger('toggle');await flushPromises();expect(branches).toHaveBeenCalled();expect(details.text()).toContain('main');f.page.unmount();
});
it('isolates busy and invalid repositories and permits discarding the review without submission',async()=>{
  const f=setup();useLoadingStore().begin({repositoryId:1,mutation:true,label:'loadingOperation'});f.prepare.mockRejectedValueOnce(new ApiError('Invalid branch'));await f.button('wbReview').trigger('click');await flushPromises();
  expect(f.prepare).toHaveBeenCalledOnce();expect(f.page.text()).toContain('Invalid branch');expect(f.page.findAll('[role=alert]').length).toBeGreaterThan(0);expect(f.button('wbExecute').attributes('disabled')).toBeDefined();await f.button('wbDiscard').trigger('click');expect(f.submit).not.toHaveBeenCalled();f.page.unmount();
});
it('reconciles a lost submission response without silently retrying or discarding the unknown job',async()=>{
  const f=setup();f.submit.mockRejectedValueOnce(new Error('private'));const refresh=vi.spyOn(f.operations,'refresh').mockResolvedValue();await f.button('wbReview').trigger('click');await flushPromises();await f.button('wbExecute').trigger('click');await flushPromises();
  expect(refresh).toHaveBeenCalledOnce();expect(f.page.get('[role=alert]').text()).not.toContain('private');expect(f.button('wbDiscard').attributes('disabled')).toBeDefined();expect(f.submit).toHaveBeenCalledOnce();f.page.unmount();
});
it('cancels an unfinished review on scope change and ignores its late result',async()=>{
  const f=setup();let resolve!:(value:Awaited<ReturnType<WorkspaceBatchService['prepare']>>)=>void;f.prepare.mockReturnValueOnce(new Promise(done=>{resolve=done;}));
  await f.button('wbReview').trigger('click');await f.page.setProps({workspaceId:6});resolve({input:{...f.prepare.mock.calls[0]![0]},error:'',commands:[],target:''});await flushPromises();expect(f.page.find('.batch-review').exists()).toBe(false);expect(f.submit).not.toHaveBeenCalled();f.page.unmount();
});
it('enforces the queue limit before making any preflight requests',async()=>{
  const f=setup();await f.page.setProps({repositories:Array.from({length:101},(_,index)=>({id:index+1,name:String(index)}))});await f.button('wbReview').trigger('click');
  expect(f.prepare).not.toHaveBeenCalled();expect(f.page.get('[role=alert]').text()).toBe(useLanguageStore().t('wbLimit'));f.page.unmount();
});
it('cancels review explicitly and prevents a late plan from becoming executable',async()=>{
  const f=setup();let reject!:(cause:Error)=>void;f.prepare.mockReturnValueOnce(new Promise((_done,fail)=>{reject=fail;}));
  await f.button('wbReview').trigger('click');await f.button('wbDiscard').trigger('click');reject(new Error('cancelled'));await flushPromises();expect(f.page.find('.batch-review').exists()).toBe(false);expect(f.page.find('[role=alert]').exists()).toBe(false);f.page.unmount();
});
it('presents failed discovery and missing responses without selecting a reference',async()=>{
  const f=setup();const read=vi.spyOn(RepositoryStashApiService.prototype,'read').mockResolvedValueOnce({success:true,result:null,errors:[],messages:[]}).mockRejectedValueOnce(new ApiError('Permission denied'));
  f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','stashApply');await flushPromises();const commands=f.page.vm as unknown as {discover:(repo:{id:number;name:string},event:Event)=>Promise<void>};
  const details=document.createElement('details');details.open=true;const event={target:details} as unknown as Event;
  await commands.discover(repositories[0]!,event);expect(f.page.get('[role=alert]').text()).toBe(useLanguageStore().t('branchError'));await commands.discover(repositories[0]!,event);expect(f.page.get('[role=alert]').text()).toBe('Permission denied');
  details.open=false;await commands.discover(repositories[0]!,event);expect(read).toHaveBeenCalledTimes(2);f.page.unmount();
});
it('does not display a late discovery result after switching operation type',async()=>{
  const f=setup();let resolve!:(value:Awaited<ReturnType<RepositoryStashApiService['read']>>)=>void;const read=vi.spyOn(RepositoryStashApiService.prototype,'read').mockReturnValueOnce(new Promise(done=>{resolve=done;}));
  f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','stashApply');await flushPromises();const details=document.createElement('details');details.open=true;
  const pending=(f.page.vm as unknown as {discover:(repo:{id:number;name:string},event:Event)=>Promise<void>}).discover(repositories[0]!,{target:details} as unknown as Event);
  f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','commit');await flushPromises();resolve({success:true,result:{entries:[],hasMore:false},errors:[],messages:[]});await pending;
  expect(read.mock.calls[0]![2]?.aborted).toBe(true);expect(f.page.find('[role=alert]').exists()).toBe(false);f.page.unmount();
});
it('waits for reference discovery before allowing review and preserves the untouched form',async()=>{
  const f=setup();let resolve!:(value:Awaited<ReturnType<RepositoryBranchApiService['getBranches']>>)=>void;
  vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockReturnValueOnce(new Promise(done=>{resolve=done;}));
  try{
    f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','tag');await flushPromises();
    const details=document.createElement('details');details.open=true;
    const commands=f.page.vm as unknown as {discover:(repo:{id:number;name:string},event:Event)=>Promise<void>;review:()=>Promise<void>};
    const discovery=commands.discover(repositories[1]!,{target:details} as unknown as Event);await f.page.vm.$nextTick();
    expect(f.button('wbReview').attributes('disabled')).toBeDefined();
    await commands.review();expect(f.prepare).not.toHaveBeenCalled();expect(f.page.find('.batch-review').exists()).toBe(false);expect(f.page.find('[role=alert]').exists()).toBe(false);
    resolve({success:true,result:{currentBranch:'main',isDetached:false,hasCommits:true,branches:[]},errors:[],messages:[]});await discovery;await flushPromises();
    expect(f.button('wbReview').attributes('disabled')).toBeUndefined();
    await f.button('wbReview').trigger('click');await flushPromises();expect(f.prepare).toHaveBeenCalledTimes(2);expect(f.page.findAll('.batch-review li')).toHaveLength(2);
  }finally{f.page.unmount();}
});
it('preserves a submission error message and keeps a switched workspace free of late errors',async()=>{
  const f=setup();let reject!:(cause:Error)=>void;f.submit.mockReturnValueOnce(new Promise((_done,fail)=>{reject=fail;}));vi.spyOn(f.operations,'refresh').mockResolvedValue();
  await f.button('wbReview').trigger('click');await flushPromises();await f.button('wbExecute').trigger('click');await f.page.setProps({workspaceId:6});reject(new ApiError('Old workspace error'));await flushPromises();
  expect(f.page.find('[role=alert]').exists()).toBe(false);expect(f.page.find('.batch-review').exists()).toBe(false);expect(f.button('wbReview').attributes('disabled')).toBeUndefined();f.page.unmount();
});
it('requires a new review after a definite server rejection without resubmitting the old request',async()=>{
  const f=setup();f.submit.mockRejectedValueOnce(new ApiError('Profile revoked',403));vi.spyOn(f.operations,'refresh').mockResolvedValue();
  await f.button('wbReview').trigger('click');await flushPromises();await f.button('wbExecute').trigger('click');await flushPromises();
  expect(f.page.get('[role=alert]').text()).toBe('Profile revoked');expect(f.page.find('.batch-review').exists()).toBe(false);expect(f.submit).toHaveBeenCalledOnce();expect(f.button('wbReview').attributes('disabled')).toBeUndefined();f.page.unmount();
});
it('uses the current language for real review, stash discovery and branch discovery requests',async()=>{
  const f=setup();f.prepare.mockRestore();
  const fetch=vi.fn().mockImplementation(async(url:string)=>{
    const result=url.includes('/RepositoryEdit/Prepare')?{token:'a'.repeat(64),operation:'commit',paths:[],fileCount:1,head:'b'.repeat(40),amend:false,published:false,pushDestination:null,commands:['git commit']}:
      url.includes('/RepositoryStash/')?{entries:[{reference:'stash@{0}',sha:'c'.repeat(40),message:'Named stash',createdAt:'today'}],hasMore:false}:
      {currentBranch:'main',isDetached:false,hasCommits:true,branches:[{name:'feature',sha:'b'.repeat(40),upstream:null,isCurrent:false,isCheckedOut:false}]};
    return new Response(JSON.stringify({success:true,result,errors:[],messages:[]}));
  });vi.stubGlobal('fetch',fetch);useLanguageStore().setLanguage('es');await f.page.setProps({repositories:[repositories[0]!]});
  f.page.findAllComponents(InputText).find(input=>input.classes().includes('batch-shared-message'))!.vm.$emit('update:modelValue','Subject');await f.button('wbReview').trigger('click');await flushPromises();
  expect(f.page.get('.batch-review').text()).toContain('One');expect(f.submit).not.toHaveBeenCalled();
  expect(fetch.mock.calls[0]![0]).toBe('/api/RepositoryEdit/Prepare');expect(JSON.parse(fetch.mock.calls[0]![1].body)).toMatchObject({repositoryId:1,workspaceId:5,subject:'Subject'});
  await f.button('wbDiscard').trigger('click');f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','stashApply');await flushPromises();
  const details=document.createElement('details');details.open=true;const event={target:details} as unknown as Event;const commands=f.page.vm as unknown as {discover:(repo:{id:number;name:string},event:Event)=>Promise<void>};
  await commands.discover(repositories[0]!,event);expect(f.page.findAllComponents(Select)[2]!.props('options')).toEqual([{label:'Named stash · stash@{0}',value:'c'.repeat(40)}]);
  useLanguageStore().setLanguage('en');f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','merge');await flushPromises();await commands.discover(repositories[0]!,event);expect(f.page.get('.batch-repository').text()).toContain('main');
  expect(fetch.mock.calls).toHaveLength(3);expect(new Headers(fetch.mock.calls[0]![1].headers).get('Accept-Language')).toBe('es');expect(new Headers(fetch.mock.calls[1]![1].headers).get('Accept-Language')).toBe('es');expect(new Headers(fetch.mock.calls[2]![1].headers).get('Accept-Language')).toBe('en');
  expect(fetch.mock.calls[1]![0]).toContain('workspaceId=5');expect(fetch.mock.calls[2]![0]).toContain('repositoryId=1');f.page.unmount();
});
it('submits only valid reviewed items when another preflight fails unexpectedly',async()=>{
  const f=setup();f.prepare.mockRejectedValueOnce(new Error('private details'));await f.button('wbReview').trigger('click');await flushPromises();
  expect(f.page.get('[role=alert]').text()).toBe(useLanguageStore().t('branchError'));expect(f.page.text()).not.toContain('private details');expect(f.button('wbExecute').attributes('disabled')).toBeUndefined();
  await f.button('wbExecute').trigger('click');await flushPromises();expect(f.submit).toHaveBeenCalledOnce();expect(f.submit.mock.calls[0]![0].items.map(item=>item.commit!.request.repositoryId)).toEqual([2]);f.page.unmount();
});
it.each([undefined,503])('retains an uncertain submission ID for API errors with status %s',async status=>{
  const f=setup();f.submit.mockRejectedValueOnce(new ApiError('Response unavailable',status));const refresh=vi.spyOn(f.operations,'refresh').mockResolvedValue();
  await f.button('wbReview').trigger('click');await flushPromises();await f.button('wbExecute').trigger('click');await flushPromises();
  expect(f.page.get('[role=alert]').text()).toBe('Response unavailable '+useLanguageStore().t('opsUnknown'));expect(refresh).toHaveBeenCalledOnce();expect(f.button('wbDiscard').attributes('disabled')).toBeDefined();expect(f.submit).toHaveBeenCalledOnce();f.page.unmount();
});
it('reports empty branch discovery without inventing a destination or reference',async()=>{
  const read=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockResolvedValueOnce({success:true,result:null,errors:[],messages:[]});const f=setup();
  f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','rebase');await flushPromises();const details=document.createElement('details');details.open=true;
  await(f.page.vm as unknown as {discover:(repo:{id:number;name:string},event:Event)=>Promise<void>}).discover(repositories[0]!,{target:details} as unknown as Event);
  expect(read).toHaveBeenCalledWith(1,5,expect.any(AbortSignal));expect(f.page.get('[role=alert]').text()).toBe(useLanguageStore().t('branchError'));expect(f.page.get('.batch-repository').findComponent(Select).props('options')).toEqual([]);expect(f.prepare).not.toHaveBeenCalled();f.page.unmount();
});
it.each([
  ['workspace','response'],['workspace','error'],['unmount','response'],['unmount','error'],
] as const)('aborts pending branch discovery on %s and ignores a late %s',async(action,outcome)=>{
  let resolve!:(value:Awaited<ReturnType<RepositoryBranchApiService['getBranches']>>)=>void;let reject!:(error:Error)=>void;
  const read=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockReturnValueOnce(new Promise((done,fail)=>{resolve=done;reject=fail;}));const f=setup();
  f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','rebase');await flushPromises();const details=document.createElement('details');details.open=true;
  const reading=(f.page.vm as unknown as {discover:(repo:{id:number;name:string},event:Event)=>Promise<void>}).discover(repositories[0]!,{target:details} as unknown as Event);
  if(action==='workspace')await f.page.setProps({workspaceId:6});else f.page.unmount();expect(read.mock.calls[0]![2]?.aborted).toBe(true);
  if(outcome==='response')resolve({success:true,result:{currentBranch:'old-branch',isDetached:false,hasCommits:true,branches:[]},errors:[],messages:[]});else reject(new ApiError('Cancelled old workspace'));
  await reading;expect(f.prepare).not.toHaveBeenCalled();expect(f.submit).not.toHaveBeenCalled();
  if(action==='workspace'){expect(f.page.find('[role=alert]').exists()).toBe(false);expect(f.page.text()).not.toContain('old-branch');f.page.unmount();}
});
it('shows a predicted merge conflict before any batch execution',async()=>{
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','merge');await flushPromises();
  f.prepare.mockImplementation(async input=>({input:{...input},error:'',commands:['git merge feature'],target:'main',canMerge:false,item:{profileId:null,execution:{request:{repositoryId:input.repositoryId,workspaceId:5,operation:'merge',name:'feature',newName:''},token:'a'.repeat(64)}}}));
  await f.button('wbReview').trigger('click');await flushPromises();expect(f.page.get('.batch-review').text()).toContain(useLanguageStore().t('wbConflict'));expect(f.submit).not.toHaveBeenCalled();f.page.unmount();
});
it.each([true,false])('shows published-history warnings for rebase only when the plan reports published=%s',async published=>{
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','rebase');await flushPromises();
  f.prepare.mockImplementation(async input=>({input:{...input},error:'',commands:[],target:'main',published,item:{profileId:null,execution:{request:{repositoryId:input.repositoryId,workspaceId:5,operation:'rebase',name:'feature',newName:''},token:'a'.repeat(64)}}}));
  await f.button('wbReview').trigger('click');await flushPromises();expect(f.page.find('.review-warning').exists()).toBe(published);if(published)expect(f.page.get('.review-warning').text()).toBe(useLanguageStore().t('branchPublishedWarning'));expect(f.submit).not.toHaveBeenCalled();f.page.unmount();
});
it('shows the exact stash paths separately from Git command previews',async()=>{
  const f=setup();f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','stash');await flushPromises();
  f.prepare.mockImplementation(async input=>({input:{...input},error:'',commands:[],paths:['src/one.ts','new.txt'],target:'',item:{profileId:null,stash:{repositoryId:input.repositoryId,workspaceId:5,area:'working',action:'stash',paths:['src/one.ts','new.txt'],token:'a'.repeat(64)}}}));
  await f.button('wbReview').trigger('click');await flushPromises();const row=f.page.get('.batch-review li');expect(row.get('details summary').text()).toBe(useLanguageStore().t('changesFiles'));expect(row.get('pre').text()).toBe('src/one.ts\nnew.txt');expect(row.text()).not.toContain(useLanguageStore().t('wbCommands'));expect(f.submit).not.toHaveBeenCalled();f.page.unmount();
});
it.each([false,true])('keeps clean-repository diagnostics without blocking a valid commit or submitting an errored plan (returned error=%s)',async returned=>{
 const f=setup(),message=useLanguageStore().t('changesClean'),prepare=f.prepare.getMockImplementation()!;if(returned)f.prepare.mockImplementationOnce(async(input,signal)=>({...await prepare(input,signal),error:message}));else f.prepare.mockRejectedValueOnce(new ApiError(message));
 await f.button('wbReview').trigger('click');await flushPromises();expect(f.page.findAll('.batch-review>li')).toHaveLength(2);expect(f.page.get('.batch-review [role=alert]').text()).toBe(message);expect(f.page.get('.batch-partial-review').text()).toBe(useLanguageStore().t('batchPartialReview'));expect(f.button('wbExecute').attributes('disabled')).toBeUndefined();expect(f.submit).not.toHaveBeenCalled();await f.button('wbExecute').trigger('click');await flushPromises();expect(f.submit.mock.calls[0]![0].items.map(item=>item.commit!.request.repositoryId)).toEqual([2]);f.page.unmount();
});
it('opens operation history independently from review and execution',async()=>{
 const f=setup();expect(f.page.get('.workspace-operation-history-open').attributes('aria-expanded')).toBe('false');await f.page.setProps({historyOpen:true});expect(f.page.get('.workspace-operation-history-open').attributes('aria-expanded')).toBe('true');await f.page.get('.workspace-operation-history-open').trigger('click');expect(f.page.emitted('history')).toHaveLength(1);expect(f.prepare).not.toHaveBeenCalled();expect(f.submit).not.toHaveBeenCalled();await f.button('wbReview').trigger('click');await flushPromises();expect(f.page.get('.workspace-operation-history-open').attributes('disabled')).toBeUndefined();await f.page.get('.workspace-operation-history-open').trigger('click');expect(f.page.emitted('history')).toHaveLength(2);expect(f.submit).not.toHaveBeenCalled();f.page.unmount();
});

it('reviews branch creation with shared source/name, default stash and exclusive dirty-repository options',async()=>{
 const f=setup();const select=f.page.findAllComponents(Select).find(item=>item.props('ariaLabel')===useLanguageStore().t('wbOperation'))??f.page.findAllComponents(Select)[0]!;
 select.vm.$emit('update:modelValue','create');await flushPromises();
 expect(f.page.find('.batch-shared-message').exists()).toBe(false);
 await f.page.get('.batch-new-branch-name').setValue('feature/new');
 expect(f.page.get<HTMLInputElement>('.branch-creation-options input[value=stash]').element.checked).toBe(true);
 await f.page.get('.branch-creation-options input[value=noCheckout]').setValue(true);
 await f.page.get('.batch-branch-reference').setValue('main');await f.button('wbReview').trigger('click');await flushPromises();
 expect(f.prepare.mock.calls.map(call=>call[0])).toEqual(expect.arrayContaining([expect.objectContaining({repositoryId:1,operation:'create',reference:'main',newBranch:'feature/new',checkoutAfterCreate:true,localChangesAction:'noCheckout'}),expect.objectContaining({repositoryId:2,localChangesAction:'noCheckout'})]));
 expect(f.submit).not.toHaveBeenCalled();expect(f.page.get('.batch-new-branch-name').attributes('disabled')).toBeDefined();
 await f.button('wbDiscard').trigger('click');await f.page.get('.batch-checkout-after-create').setValue(false);expect(f.page.find('.branch-creation-options').exists()).toBe(false);f.page.unmount();
});

it('shows the policy when any workspace repository is dirty and prevents an empty branch review',async()=>{
 const f=setup(),explorer=useExplorerStore();
 explorer.index={workspaces:[],repositories:repositories.map(repo=>({...repo,localPath:'C:/test',workspaceIds:[5],state:'clean' as const,status:{changedFiles:0} as never,error:null}))};
 f.page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','create');await flushPromises();
 expect(f.page.find('.branch-creation-options').exists()).toBe(false);expect(f.button('wbReview').attributes('disabled')).toBeDefined();
 await (f.page.vm as unknown as {review:()=>Promise<void>}).review();expect(f.prepare).not.toHaveBeenCalled();
 explorer.index={...explorer.index,repositories:explorer.index.repositories.map(repo=>({...repo,status:{changedFiles:repo.id===2?1:0} as never}))};await flushPromises();
 expect(f.page.find('.branch-creation-options').exists()).toBe(true);f.page.unmount();
});
