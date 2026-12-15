import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import Page from './RepositoryAdvancedDialog.vue';
import {RepositoryAdvancedApiService as Api,type AdvancedInfo,type AdvancedPlan,type AdvancedResult} from '../../../core/repositories/repository-advanced-api.service';
import {useRepositoryActions} from '../../../core/repositories/repository-actions.store';
import {useLanguageStore,type TranslationKey} from '../../../core/i18n/language.store';
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import {ApiError} from '../../../core/api/api-error';
import {gitOperationErrorEvent} from '../../../core/api/git-operation-error';
const info:AdvancedInfo={flowAvailable:true,lfsAvailable:true,head:'a'.repeat(40),bisect:'git bisect start',events:'reflog event',hasMore:true};
it('reviews Pull stash explicitly and clears it when changing to another operation',async()=>{
 const f=setup();await f.choose('pull');await f.view.get('input[type=checkbox]').setValue(true);await f.button('a9_review').trigger('click');await flushPromises();expect(f.prepare.mock.calls[0]![0]).toMatchObject({operation:'pull',autoStash:true});expect(f.execute).not.toHaveBeenCalled();
 await f.button('wbDiscard').trigger('click');await f.choose('fetch');await f.button('a9_review').trigger('click');await flushPromises();expect(f.prepare.mock.calls.at(-1)![0]).toMatchObject({operation:'fetch',autoStash:false});
});
const plan:AdvancedPlan={token:'a'.repeat(64),commands:['git reviewed-command'],paths:['file.txt']};
const result:AdvancedResult={steps:[{command:'git reviewed-command',success:true,output:'done'}],success:true};
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
function setup(){
 const read=vi.spyOn(Api.prototype,'read').mockResolvedValue(ok(info));const prepare=vi.spyOn(Api.prototype,'prepare').mockResolvedValue(ok(plan));const execute=vi.spyOn(Api.prototype,'execute').mockResolvedValue(ok(result));
 const invalidate=vi.spyOn(useRepositoryActions(),'invalidate').mockResolvedValue(undefined);
 const view=mount(Page,{props:{repositoryId:2,workspaceId:3},global:{plugins:[PrimeVue],stubs:{Dialog:{props:{visible:Boolean,extended:Boolean,closable:Boolean,header:String},emits:['update:visible'],template:'<section><slot/><slot name="footer"/></section>'}}}});page=view;
 const button=(key:TranslationKey)=>view.findAll('button').find(b=>b.text()===useLanguageStore().t(key))!;
 const choose=async(operation:string)=>{view.findAllComponents(Select)[0]!.vm.$emit('update:modelValue',operation);await flushPromises();};
 return{view,read,prepare,execute,invalidate,button,choose};
}
it.each(['status','reflog','unreachable','lfsLocks'])('inspects %s without mutation and retains the repository and workspace',async operation=>{
 const f=setup();await f.choose(operation);await f.button('a9_read').trigger('click');await flushPromises();
 expect(f.read).toHaveBeenCalledWith(expect.objectContaining({operation,repositoryId:2,workspaceId:3}),expect.any(AbortSignal));expect(f.execute).not.toHaveBeenCalled();expect(f.view.text()).toContain(info.head);expect(f.view.text()).toContain(info.bisect);expect(f.view.text()).toContain(info.events);
 if(operation==='reflog'||operation==='unreachable'){await f.button('a9_next').trigger('click');await flushPromises();expect(f.read.mock.calls.at(-1)![0].page).toBe(1);await f.button('a9_previous').trigger('click');await flushPromises();expect(f.read.mock.calls.at(-1)![0].page).toBe(0);}
 f.view.getComponent(Dialog).vm.$emit('update:visible',false);expect(f.view.emitted('close')).toHaveLength(1);
});
it.each(['flowInit','lfsTrack','lfsFetch','lfsPull','lfsPrune','lfsUninstall','patch','bisectStart','bisectGood','bisectBad','bisectSkip','bisectReset','fetch','pull','checkout'])('reviews %s before execution and locks the captured options',async operation=>{
 const f=setup();await f.choose(operation);if(['lfsPrune','lfsUninstall'].includes(operation))await f.view.get('input[type=checkbox]').setValue(true);await f.button('a9_review').trigger('click');await flushPromises();
 expect(f.prepare.mock.calls[0]![0]).toMatchObject({operation,repositoryId:2,workspaceId:3});expect(f.execute).not.toHaveBeenCalled();expect(f.view.getComponent(Select).props('disabled')).toBe(true);expect(f.view.text()).toContain('file.txt');
 await f.button('a9_execute').trigger('click');await flushPromises();expect(f.execute).toHaveBeenCalledWith(f.prepare.mock.calls[0]![0],plan.token,expect.any(AbortSignal));expect(f.invalidate).toHaveBeenCalledWith(2);expect(f.view.text()).toContain('done');expect(f.view.find('.advanced-plan').exists()).toBe(false);
});
it('discards a plan and never executes it when switching operations',async()=>{
 const f=setup();await f.choose('fetch');await f.button('a9_review').trigger('click');await flushPromises();await f.button('wbDiscard').trigger('click');expect(f.view.find('.advanced-plan').exists()).toBe(false);expect(f.execute).not.toHaveBeenCalled();await f.choose('status');expect(f.view.find('.advanced-results').exists()).toBe(false);
});
it('captures patch content, file selection and Stage mode',async()=>{
 const f=setup();await f.choose('patch');const editors=f.view.findAllComponents(Textarea);editors[0]!.vm.$emit('update:modelValue','diff --git a/file.txt b/file.txt');editors[1]!.vm.$emit('update:modelValue',' file.txt\n\nother.txt ');await f.view.get('.patch-editor input[type=checkbox]').setValue(true);
 await f.button('a9_review').trigger('click');await flushPromises();expect(f.prepare.mock.calls[0]![0]).toMatchObject({patch:'diff --git a/file.txt b/file.txt',paths:['file.txt','other.txt'],staged:true});
});
it('loads a patch file, bounds its size and reports file read failures',async()=>{
 const f=setup();await f.choose('patch');const input=f.view.get('input[type=file]');Object.defineProperty(input.element,'files',{configurable:true,value:[{size:12,text:async()=>'patch text'}]});await input.trigger('change');await flushPromises();expect(f.view.getComponent(Textarea).props('modelValue')).toBe('patch text');
 Object.defineProperty(input.element,'files',{configurable:true,value:[{size:1_000_001}]});await input.trigger('change');expect(f.view.get('[role=alert]').text()).toBe(useLanguageStore().t('a9_patchSize'));
 Object.defineProperty(input.element,'files',{configurable:true,value:[{size:0,text:async()=>{throw Error('read');}}]});await input.trigger('change');await flushPromises();expect(f.view.get('[role=alert]').text()).toBe(useLanguageStore().t('branchError'));
 Object.defineProperty(input.element,'files',{configurable:true,value:[]});await input.trigger('change');
});
it('keeps Fetch options explicit and uses the context preference for submodules',async()=>{
 useApplicationSettings().set('updateSubmodulesAfterCheckout',true,{workspaceId:3});const f=setup();await f.choose('fetch');await f.view.findAll('input[type=checkbox]')[0]!.setValue(true);await f.view.findAll('input[type=checkbox]')[1]!.setValue(true);f.view.findAllComponents(Select)[1]!.vm.$emit('update:modelValue','all');await f.button('a9_review').trigger('click');await flushPromises();expect(f.prepare.mock.calls[0]![0]).toMatchObject({allRemotes:true,prune:true,tags:'all'});await f.button('wbDiscard').trigger('click');await f.choose('checkout');await f.button('a9_review').trigger('click');await flushPromises();expect(f.prepare.mock.calls.at(-1)![0].updateSubmodules).toBe(true);
});
it.each(['read','prepare','execute'] as const)('reports %s errors and requires a fresh review after a failed execution',async phase=>{
 const f=setup();f[phase].mockRejectedValue(new ApiError('failed operation'));if(phase!=='read')await f.choose('fetch');
 if(phase==='execute'){await f.button('a9_review').trigger('click');await flushPromises();await f.button('a9_execute').trigger('click');}else await f.button(phase==='read'?'a9_read':'a9_review').trigger('click');
 await flushPromises();expect(f.view.get('[role=alert]').text()).toBe('failed operation');expect(f.view.find('.advanced-plan').exists()).toBe(false);if(phase==='execute')expect(f.invalidate).toHaveBeenCalled();
});
it.each(['read','prepare','execute'] as const)('rejects an empty %s response',async phase=>{
 const f=setup();f[phase].mockResolvedValue({success:true,result:null,errors:[],messages:[]} as never);if(phase!=='read')await f.choose('fetch');if(phase==='execute'){await f.button('a9_review').trigger('click');await flushPromises();await f.button('a9_execute').trigger('click');}else await f.button(phase==='read'?'a9_read':'a9_review').trigger('click');await flushPromises();expect(f.view.find('[role=alert]').exists()).toBe(true);
});
it('displays partial completion and routes only the failed Git diagnostic to the standard error dialog',async()=>{
 const f=setup(),notice=vi.fn();window.addEventListener(gitOperationErrorEvent,notice);try{
 f.execute.mockResolvedValue(ok({success:false,steps:[result.steps[0]!,{command:'git submodule update',success:false,output:'fatal: submodule error'}]}));await f.choose('checkout');await f.button('a9_review').trigger('click');await flushPromises();await f.button('a9_execute').trigger('click');await flushPromises();expect(f.view.text()).toContain('done');expect(f.view.text()).toContain('fatal: submodule error');expect(notice.mock.calls[0]![0].detail.message).toBe('fatal: submodule error');expect(f.execute).toHaveBeenCalledOnce();
 }finally{window.removeEventListener(gitOperationErrorEvent,notice);}
});
it('cancels an active inspection and ignores its late result after unmount',async()=>{
 const f=setup();let resolve!:(value:ReturnType<typeof ok<AdvancedInfo>>)=>void;f.read.mockReturnValue(new Promise(done=>resolve=done));await f.button('a9_read').trigger('click');const signal=f.read.mock.calls[0]![1]!;expect(f.view.getComponent(Select).props('disabled')).toBe(true);await f.button('a9_cancel').trigger('click');expect(signal.aborted).toBe(true);f.view.unmount();page=undefined;resolve(ok(info));await flushPromises();expect(f.invalidate).not.toHaveBeenCalled();
});
it.each(['pt-BR','en','es'] as const)('translates all operation labels in %s',async language=>{
 useLanguageStore().setLanguage(language);const f=setup();expect(f.view.getComponent(Dialog).props('header')).toBe(useLanguageStore().t('a9_title'));expect(f.view.getComponent(Select).props('options')).toHaveLength(19);expect(f.view.getComponent(Select).props('options')!.every((option:{label:string})=>!!option.label)).toBe(true);await f.choose('flowInit');expect(f.view.findAllComponents(InputText)).toHaveLength(5);
});
it('edits all conditional operation fields using the shared PrimeVue controls',async()=>{
 const f=setup();for(const operation of ['flowInit','lfsTrack','fetch','pull','checkout','bisectStart','patch','lfsPrune']){
  await f.choose(operation);for(const input of f.view.findAllComponents(InputText))input.vm.$emit('update:modelValue','custom');
  for(const select of f.view.findAllComponents(Select).slice(1))select.vm.$emit('update:modelValue',operation==='pull'?'merge':'none');
  for(const checkbox of f.view.findAll('input[type=checkbox]'))await checkbox.setValue(true);
  for(const editor of f.view.findAllComponents(Textarea))editor.vm.$emit('update:modelValue',null);
  await flushPromises();await f.button('a9_review').trigger('click');await flushPromises();expect(f.prepare.mock.calls.at(-1)![0].operation).toBe(operation);await f.button('wbDiscard').trigger('click');
 }
});
it('shows missing dependencies and empty inspection output without inventing a bisect result',async()=>{
 const f=setup();f.read.mockResolvedValue(ok({...info,flowAvailable:false,lfsAvailable:false,head:'',bisect:'',events:'',hasMore:false}));await f.button('a9_read').trigger('click');await flushPromises();expect(f.view.text()).toContain(useLanguageStore().t('a9_missing'));expect(f.view.find('.advanced-info pre').exists()).toBe(false);
});
it('clears the previous error and maintenance consent when switching operations and keeps the remote editable after Fetch all',async()=>{
 const f=setup();await f.choose('lfsPrune');expect(f.button('a9_review').attributes('disabled')).toBeDefined();await f.view.get('input[type=checkbox]').setValue(true);await f.choose('lfsUninstall');expect(f.view.get<HTMLInputElement>('input[type=checkbox]').element.checked).toBe(false);expect(f.button('a9_review').attributes('disabled')).toBeDefined();
 await f.choose('fetch');await f.view.findAll('input[type=checkbox]')[0]!.setValue(true);f.prepare.mockRejectedValueOnce(new ApiError('previous failure'));await f.button('a9_review').trigger('click');await flushPromises();expect(f.view.text()).toContain('previous failure');await f.choose('pull');expect(f.view.find('[role=alert]').exists()).toBe(false);expect(f.view.findAllComponents(InputText).at(-1)!.props('disabled')).toBe(false);
});
it('labels the patch contents independently and renders actual line breaks in step output',async()=>{
 const f=setup();await f.choose('patch');expect(f.view.findAllComponents(Textarea)[0]!.attributes('aria-label')).toBe(useLanguageStore().t('a9_patch'));await f.button('a9_review').trigger('click');await flushPromises();await f.button('a9_execute').trigger('click');await flushPromises();expect(f.view.get('.advanced-results pre').text()).toBe('git reviewed-command\ndone');
});
it.each(['prepare','execute'] as const)('ignores a late %s response after cancel and never replays a mutation',async phase=>{
 const f=setup();await f.choose('fetch');let resolve!:(value:never)=>void;
 if(phase==='execute'){await f.button('a9_review').trigger('click');await flushPromises();}
 f[phase].mockReturnValue(new Promise<never>(done=>resolve=done));await f.button(phase==='prepare'?'a9_review':'a9_execute').trigger('click');const signal=f[phase].mock.calls[0]!.at(-1) as AbortSignal;await f.button('a9_cancel').trigger('click');expect(signal.aborted).toBe(true);resolve(ok(phase==='prepare'?plan:result) as never);await flushPromises();expect(f.view.find('.advanced-plan').exists()).toBe(false);expect(f.execute).toHaveBeenCalledTimes(phase==='execute'?1:0);
});
it.each(['pt-BR','en','es'] as const)('uses a branch label instead of a stash label for advanced transport in %s',async language=>{
 useLanguageStore().setLanguage(language);const f=setup();for(const operation of ['pull','checkout']){await f.choose(operation);expect(f.view.text()).toContain(useLanguageStore().t('a9_reference'));expect(f.view.text()).not.toContain(useLanguageStore().t('wbReference'));}
 await f.choose('bisectStart');expect(f.view.text()).toContain(useLanguageStore().t('a9_bad'));
});
