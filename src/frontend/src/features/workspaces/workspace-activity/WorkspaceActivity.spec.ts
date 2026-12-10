import {RepositoryBranchApiService} from '../../../core/repositories/repository-branch-api.service';
import {useWorkspaceBranches} from '../../../core/workspaces/workspace-branches.store';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,flushPromises} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {defineComponent} from 'vue';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import WorkspaceActivity from './WorkspaceActivity.vue';
import {useWorkspaceActivity} from '../../../core/workspaces/workspace-activity.store';
import {useExplorerStore} from '../../../core/catalog/explorer.store';
import {useExplorerPreferences} from '../../../core/preferences/explorer-preferences.store';
import {useLoadingStore} from '../../../core/loading/loading.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
import type {GitCommit} from '../../../core/repositories/models/repository-history.model';
import {WorkspaceHistoryApiService} from '../../../core/workspaces/workspace-history-api.service';
import {useExplorerAppearance} from '../../../core/preferences/explorer-appearance.store';
const repositories=[{id:1,name:'One'},{id:2,name:'Two'}];
const commit:GitCommit={sha:'a'.repeat(40),parents:[],author:'Author',email:'author@example.com',subject:'Shared SHA',message:'Body',refs:'',authoredAt:'2026-12-09T12:00:00Z'};
beforeEach(()=>{vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockResolvedValue({success:true,result:{currentBranch:'main',isDetached:false,hasCommits:true,branches:['main','feature'].map(name=>({name,sha:'a',upstream:null,isCurrent:name==='main',isCheckedOut:false}))},errors:[],messages:[]});localStorage.clear();setActivePinia(createPinia());vi.spyOn(WorkspaceHistoryApiService.prototype,'getBatches').mockResolvedValue({success:true,result:{batches:[]},errors:[],messages:[]});});afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
function setup(mode:'history'|'changes'='history'){
  const store=useWorkspaceActivity();const load=vi.spyOn(store,'load').mockResolvedValue();const read=vi.spyOn(store,'read').mockResolvedValue();const readChanges=vi.spyOn(store,'readChanges').mockResolvedValue();const move=vi.fn(),open=vi.fn();
  const page=mount(WorkspaceActivity,{props:{workspaceId:5,repositories,mode},global:{plugins:[PrimeVue],stubs:{
    WorkspaceBatchPanel:true,WorkspaceOperationHistory:{name:'WorkspaceOperationHistory',props:['workspaceId'],emits:['close'],template:'<section class="operation-history-probe" />'},CommitContextMenu:{name:'CommitContextMenu',props:['repositoryId','workspaceId','commit','x','y'],emits:['close'],template:'<div class="menu-probe" />'},
    RepositoryHistory:{name:'RepositoryHistory',props:['repositoryId','workspaceId','inspectSha'],template:'<div class="inspection-probe" />'},
    RepositoryDetails:defineComponent({name:'RepositoryDetails',props:{repositoryId:Number,workspaceId:Number,embedded:Boolean,selectedFile:Object},emits:['busy','filesChanged'],setup(){return{move,openFileMenu:open};},template:'<div class="details-probe" />'}),
    FileChangesList:{name:'FileChangesList',props:['files','selected','disabled'],emits:['select','move','context'],template:'<div class="files-probe" />'},
  }}});
  function populate(){for(const source of repositories)store.pages[source.id]={rows:[{repositoryId:source.id,name:source.name,commit}],page:1,snapshot:'one',more:true};}
  return{page,store,load,read,readChanges,move,open,populate};
}
it('keeps shared SHAs separate and opens the selected repository commit in the existing inspector',async()=>{
  const f=setup();f.populate();await flushPromises();expect(f.load).toHaveBeenCalledWith(repositories,5,'history',{branch:'',search:''},false);expect(f.page.findAll('.workspace-commit')).toHaveLength(2);
  expect(f.page.get('.history-branch-filter .p-select-label').text()).toBe(useLanguageStore().t('whAllBranches'));
  await f.page.findAll('.workspace-commit')[1]!.trigger('click');expect(f.page.getComponent({name:'RepositoryHistory'}).props()).toMatchObject({repositoryId:2,workspaceId:5,inspectSha:commit.sha});
  await f.page.findAll('.workspace-commit')[0]!.trigger('contextmenu',{clientX:10,clientY:20});const menu=f.page.getComponent({name:'CommitContextMenu'});expect(menu.props()).toMatchObject({repositoryId:1,workspaceId:5,x:10,y:20});menu.vm.$emit('close');await flushPromises();expect(f.page.find('.menu-probe').exists()).toBe(false);f.page.unmount();
});
it('opens commit actions from the keyboard and defers history refresh until the menu closes',async()=>{
  const f=setup();f.populate();await flushPromises();const row=f.page.get('.workspace-commit');await row.trigger('keydown',{key:'Enter'});expect(f.page.find('.menu-probe').exists()).toBe(false);
  await row.trigger('keydown',{key:'F10',shiftKey:true});expect(f.page.getComponent({name:'CommitContextMenu'}).props()).toMatchObject({repositoryId:1,workspaceId:5});
  useExplorerStore().localVersions[1]=1;await flushPromises();expect(f.read).not.toHaveBeenCalled();f.page.getComponent({name:'CommitContextMenu'}).vm.$emit('close');await flushPromises();expect(f.read).toHaveBeenCalledWith(repositories[0],5,{branch:'',search:''});f.page.unmount();
});
it('applies explicit branch and search filters, repository scope and pagination',async()=>{
  const f=setup();f.populate();await flushPromises();f.page.findAllComponents(Select).find(select=>select.classes().includes('history-branch-filter'))!.vm.$emit('update:modelValue','feature');f.page.getComponent(InputText).vm.$emit('update:modelValue',' fix ');await f.page.get('form').trigger('submit');await flushPromises();
  expect(f.load).toHaveBeenLastCalledWith(repositories,5,'history',{branch:'feature',search:'fix'},false);
  f.populate();await flushPromises();const more=f.page.findAll('button').find(button=>button.text()===useLanguageStore().t('historyMore'))!;await more.trigger('click');
  expect(f.load).toHaveBeenLastCalledWith(repositories,5,'history',{branch:'feature',search:'fix'},true);
  f.page.findComponent(Select).vm.$emit('update:modelValue',2);await flushPromises();expect(f.load).toHaveBeenLastCalledWith([repositories[1]!],5,'history',{branch:'feature',search:'fix'},false);f.page.unmount();
});
it('keeps repository panels collapsed and routes independent file selections, moves and menus to each embedded repository',async()=>{
  const f=setup('changes');for(const repo of repositories)f.store.changes[repo.id]={id:repo.id,name:repo.name,localPath:'C:/repo',status:{conflicted:1} as never,files:[]};await flushPromises();
  const panels=f.page.findAll('.workspace-repository-changes');expect(panels.every(panel=>!panel.element.hasAttribute('open'))).toBe(true);expect(f.page.findComponent({name:'RepositoryDetails'}).exists()).toBe(false);
  for(const panel of panels){(panel.element as HTMLDetailsElement).open=true;await panel.trigger('toggle');}await flushPromises();
  const details=f.page.findAllComponents({name:'RepositoryDetails'});expect(details).toHaveLength(2);
  const lists=f.page.findAllComponents({name:'FileChangesList'});const value={path:'file.txt',area:'working'};lists[1]!.vm.$emit('select',value);await flushPromises();expect(details[1]!.props()).toMatchObject({repositoryId:2,workspaceId:5,embedded:true,selectedFile:value});
  lists[0]!.vm.$emit('select',{path:'other.txt',area:'staged'});await flushPromises();expect(details[0]!.props('selectedFile')).toEqual({path:'other.txt',area:'staged'});expect(details[1]!.props('selectedFile')).toEqual(value);
  lists[0]!.vm.$emit('move',{operation:'stage',paths:['file.txt']});await flushPromises();expect(f.move).toHaveBeenCalledWith({operation:'stage',paths:['file.txt']});expect(details[0]!.props()).toMatchObject({repositoryId:1,workspaceId:5,embedded:true});
  const context={path:'file.txt',area:'working',paths:['file.txt'],all:['file.txt'],x:10,y:20};lists[0]!.vm.$emit('context',context);await flushPromises();expect(f.open).toHaveBeenCalledWith(context);
  useLoadingStore().begin({repositoryId:1,label:'loadingOperation',mutation:true});await flushPromises();expect(lists[0]!.props('disabled')).toBe(true);f.page.unmount();
});
it('refreshes only changed repositories and removes unavailable selections when membership changes',async()=>{
  const f=setup('changes');await flushPromises();useExplorerStore().localVersions[1]=1;await flushPromises();expect(f.readChanges).toHaveBeenCalledWith(repositories[0],5);expect(f.readChanges).toHaveBeenCalledOnce();
  await f.page.setProps({mode:'history'});useExplorerPreferences().resourceVersions[2]=1;await flushPromises();expect(f.read).toHaveBeenCalledWith(repositories[1],5,{branch:'',search:''});
  await f.page.setProps({repositories:[repositories[0]!]});expect(f.load).toHaveBeenLastCalledWith([repositories[0]!],5,'history',{branch:'',search:''},false);f.page.unmount();
});
it('shows per-repository read errors and explicit retry while preserving the workspace operations',async()=>{
  const f=setup();f.store.errors[1]='No permission';await flushPromises();expect(f.page.get('[role=alert]').text()).toContain('One: No permission');await f.page.get('[role=alert] button').trigger('click');expect(f.load).toHaveBeenCalledTimes(2);expect(f.page.find('workspace-batch-panel-stub').exists()).toBe(true);f.page.unmount();
});
it('defers background changes while an embedded operation is editing and accepts its updated file list',async()=>{
  const f=setup('changes');f.store.changes[1]={id:1,name:'One',localPath:'C:/repo',status:{} as never,files:[]};await flushPromises();const panel=f.page.get('.workspace-repository-changes');(panel.element as HTMLDetailsElement).open=true;await panel.trigger('toggle');await flushPromises();
  const details=f.page.getComponent({name:'RepositoryDetails'});details.vm.$emit('busy',true);await flushPromises();useExplorerStore().localVersions[1]=1;await flushPromises();expect(f.readChanges).not.toHaveBeenCalled();
  const updated={...f.store.changes[1]!,name:'Updated'};details.vm.$emit('filesChanged',updated);await flushPromises();expect(f.store.changes[1]!.name).toBe('Updated');
  details.vm.$emit('busy',false);await flushPromises();expect(f.readChanges).toHaveBeenCalledWith(repositories[0],5);f.page.unmount();
});
it('refreshes stash changes and provides a separate retry if persistent batch indexing fails',async()=>{
  const api=vi.spyOn(WorkspaceHistoryApiService.prototype,'getBatches').mockRejectedValueOnce(new Error('Index unavailable')).mockResolvedValue({success:true,result:{batches:[]},errors:[],messages:[]});const f=setup();await flushPromises();expect(f.page.get('[role=alert]').text()).toContain('Index unavailable');await f.page.get('[role=alert] button').trigger('click');await flushPromises();expect(f.page.find('[role=alert]').exists()).toBe(false);
  useExplorerPreferences().stashVersions[1]=1;await flushPromises();expect(f.read).toHaveBeenCalledWith(repositories[0],5,{branch:'',search:''});expect(api).toHaveBeenCalledTimes(3);f.page.unmount();
});
it('falls back to the localized index error and tolerates a missing response result',async()=>{
  const api=vi.spyOn(WorkspaceHistoryApiService.prototype,'getBatches').mockRejectedValueOnce({}).mockResolvedValue({success:true,result:null,errors:[],messages:[]});const f=setup();await flushPromises();expect(f.page.get('[role=alert]').text()).toContain(useLanguageStore().t('historyError'));await f.page.get('[role=alert] button').trigger('click');await flushPromises();expect(api).toHaveBeenCalledTimes(2);expect(f.page.find('[role=alert]').exists()).toBe(false);f.page.unmount();
});
it.each([false,true])('aborts indexing when leaving history and ignores its late completion (%s)',async reject=>{
  let resolve!:(value:never)=>void,rejectPromise!:(value:Error)=>void;const pending=new Promise<never>((done,fail)=>{resolve=done;rejectPromise=fail;});const api=vi.spyOn(WorkspaceHistoryApiService.prototype,'getBatches').mockReturnValue(pending);const f=setup();await flushPromises();const signal=api.mock.calls[0]![2]!;
  await f.page.setProps({mode:'changes'});expect(signal.aborted).toBe(true);if(reject)rejectPromise(new Error('late failure'));else resolve({success:true,result:{batches:[]},errors:[],messages:[]} as never);await flushPromises();expect(f.page.find('[role=alert]').exists()).toBe(false);f.page.unmount();
});
it('uses the active language in the real batch-index transport',async()=>{
  vi.mocked(WorkspaceHistoryApiService.prototype.getBatches).mockRestore();const fetcher=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{batches:[]},errors:[],messages:[]}),{status:200}));vi.stubGlobal('fetch',fetcher);const f=setup();await flushPromises();useLanguageStore().setLanguage('es');await flushPromises();expect(fetcher.mock.calls.at(-1)![1].headers['Accept-Language']).toBe('es');f.page.unmount();
});
it('updates repository aliases immediately in cached history and local panels without reloading commits',async()=>{
  const f=setup();f.populate();await flushPromises();const calls=f.load.mock.calls.length;useExplorerAppearance().names['repository:1']='Renamed';await flushPromises();expect(f.page.get('.workspace-commit').text()).toContain('Renamed');expect(f.load).toHaveBeenCalledTimes(calls);await f.page.setProps({mode:'changes'});expect(f.page.get('.workspace-repository-changes summary').text()).toContain('Renamed');f.page.unmount();
});
it('coalesces index invalidations without cancelling a running full-workspace index',async()=>{
  let finish!:(value:Awaited<ReturnType<WorkspaceHistoryApiService['getBatches']>>)=>void;
  const api=vi.mocked(WorkspaceHistoryApiService.prototype.getBatches).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
  const f=setup();await flushPromises();const signal=api.mock.calls[0]![2]!;
  useExplorerStore().localVersions[1]=1;useExplorerStore().localVersions[2]=1;await flushPromises();
  expect(f.load).toHaveBeenLastCalledWith(repositories,5,'history',{branch:'',search:''},false);expect(api).toHaveBeenCalledOnce();expect(signal.aborted).toBe(false);
  useExplorerPreferences().stashVersions[1]=1;await flushPromises();expect(api).toHaveBeenCalledOnce();
  finish({success:true,result:{batches:[]},errors:[],messages:[]});await flushPromises();expect(api).toHaveBeenCalledTimes(2);expect(signal.aborted).toBe(false);f.page.unmount();
});
it('defers changed repositories until initial loading finishes and clears queued sources on context changes',async()=>{
  const f=setup();await flushPromises();f.store.busy=true;useExplorerStore().localVersions[1]=1;useExplorerStore().localVersions[2]=1;await flushPromises();
  expect(f.read).not.toHaveBeenCalled();expect(f.load).toHaveBeenCalledOnce();f.store.busy=false;await flushPromises();expect(f.load).toHaveBeenCalledTimes(2);expect(f.load).toHaveBeenLastCalledWith(repositories,5,'history',{branch:'',search:''},false);
  f.store.busy=true;useExplorerStore().localVersions[2]=2;await flushPromises();await f.page.setProps({workspaceId:6,repositories:[repositories[0]!]});f.store.busy=false;await flushPromises();expect(f.read).not.toHaveBeenCalled();expect(f.load).toHaveBeenLastCalledWith([repositories[0]!],6,'history',{branch:'',search:''},false);f.page.unmount();
});

it('opens the shared operations drawer without mounting a second inline history',async()=>{
 const f=setup(),preferences=useExplorerPreferences();await flushPromises();
 expect(preferences.operationsOpen).toBe(false);
 f.page.getComponent({name:'WorkspaceBatchPanel'}).vm.$emit('history');await flushPromises();
 expect(preferences.operationsOpen).toBe(true);expect(f.page.find('.operation-history-probe').exists()).toBe(false);
 expect(f.page.getComponent({name:'WorkspaceBatchPanel'}).props('historyOpen')).toBe(true);
 await f.page.setProps({mode:'changes'});expect(preferences.operationsOpen).toBe(true);
 preferences.operationsOpen=false;await flushPromises();expect(f.page.getComponent({name:'WorkspaceBatchPanel'}).props('historyOpen')).toBe(false);
 await f.page.setProps({workspaceId:6});expect(f.page.find('.operation-history-probe').exists()).toBe(false);f.page.unmount();
});
it('offers common branch names and applies the chosen branch to workspace history queries',async()=>{
 vi.mocked(RepositoryBranchApiService.prototype.getBranches).mockImplementation(async id=>({success:true,result:{currentBranch:'main',isDetached:false,hasCommits:true,branches:(id===1?['main','develop','one']:['main','develop','two']).map(name=>({name,sha:'a',upstream:null,isCurrent:name==='main',isCheckedOut:false}))},errors:[],messages:[]}));
 const f=setup();try{await flushPromises();
 const select=f.page.findAllComponents(Select).find(item=>item.classes().includes('history-branch-filter'))!;
 expect(select.props('options')).toEqual([{label:useLanguageStore().t('whAllBranches'),value:''},{label:'develop',value:'develop'},{label:'main',value:'main'}]);
 expect(select.props('editable')).toBe(false);select.vm.$emit('update:modelValue','develop');await f.page.get('form').trigger('submit');await flushPromises();
 expect(f.load).toHaveBeenLastCalledWith(repositories,5,'history',{branch:'develop',search:''},false);
 const repoSelect=f.page.findAllComponents(Select)[0]!;repoSelect.vm.$emit('update:modelValue',1);await flushPromises();
 expect(select.props('options')!.map((item:{value:string})=>item.value)).toEqual(['','develop','main','one']);
 vi.mocked(RepositoryBranchApiService.prototype.getBranches).mockResolvedValue({success:true,result:{currentBranch:'main',isDetached:false,hasCommits:true,branches:[]},errors:[],messages:[]});
 useExplorerPreferences().resourceVersions[1]=1;await flushPromises();expect(select.props('modelValue')).toBe('');expect(f.load).toHaveBeenLastCalledWith([repositories[0]!],5,'history',{branch:'',search:''},false);
 }finally{f.page.unmount();}
});
it('shows branch read errors, retries and stops branch loading outside history',async()=>{
 vi.mocked(RepositoryBranchApiService.prototype.getBranches).mockRejectedValue(new Error('offline'));
 const f=setup();try{await flushPromises();expect(f.page.findAll('[role=alert]').some(alert=>alert.text().includes(useLanguageStore().t('historyError')))).toBe(true);
 const branches=useWorkspaceBranches(),load=vi.spyOn(branches,'load');
 await f.page.findAll('[role=alert]')[0]!.get('button').trigger('click');expect(load).toHaveBeenCalledWith(repositories,5);
 const stop=vi.spyOn(branches,'stop');await f.page.setProps({mode:'changes'});expect(stop).toHaveBeenCalled();
 }finally{f.page.unmount();}
});
