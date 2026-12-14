import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Slider from 'primevue/slider';
import Settings from './WorkspaceHistorySettings.vue';
import {WorkspaceHistoryApiService} from '../../core/workspaces/workspace-history-api.service';
import {ref} from 'vue';
import {settingsSessionKey,type SettingsParticipant} from './settings-session';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.spyOn(WorkspaceHistoryApiService.prototype,'getPreferences').mockResolvedValue(ok({minutes:5,similarityPercent:80}));});
afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
function render(){page=mount(Settings,{global:{plugins:[PrimeVue]}});return page;}
it('saves and discards history inference preferences through the global session',async()=>{
 let participant!:SettingsParticipant;const unregister=vi.fn(),save=vi.spyOn(WorkspaceHistoryApiService.prototype,'savePreferences').mockResolvedValue(ok({minutes:10,similarityPercent:80}));
 page=mount(Settings,{global:{plugins:[PrimeVue],provide:{[settingsSessionKey as symbol]:{busy:ref(false),draft:ref(useUserPreferences().snapshot()),register:(value:SettingsParticipant)=>{participant=value;return unregister;}}}}});
 expect(participant.ready()).toBe(false);await flushPromises();expect(participant.ready()).toBe(true);expect(page.find('button[type=submit]').exists()).toBe(false);participant.validate();await participant.save(new AbortController().signal);expect(save).not.toHaveBeenCalled();
 page.getComponent(Slider).vm.$emit('update:modelValue',10);await page.vm.$nextTick();participant.discard();await page.vm.$nextTick();expect(page.getComponent(Slider).props('modelValue')).toBe(5);
 page.getComponent(Slider).vm.$emit('update:modelValue',10);await page.vm.$nextTick();participant.validate();await participant.save(new AbortController().signal);expect(save).toHaveBeenCalledTimes(1);
 page.getComponent(Slider).vm.$emit('update:modelValue',11);await page.vm.$nextTick();save.mockRejectedValueOnce(new Error('offline'));await expect(participant.save(new AbortController().signal)).rejects.toThrow('offline');
 page.getComponent(Slider).vm.$emit('update:modelValue',61);await page.vm.$nextTick();expect(()=>participant.validate()).toThrow();page.getComponent(Slider).vm.$emit('update:modelValue',-1);await page.vm.$nextTick();expect(()=>participant.validate()).toThrow();page.getComponent(Slider).vm.$emit('update:modelValue',10);page.findAllComponents(Slider)[1]!.vm.$emit('update:modelValue',101);await page.vm.$nextTick();expect(()=>participant.validate()).toThrow();page.findAllComponents(Slider)[1]!.vm.$emit('update:modelValue',-1);await page.vm.$nextTick();expect(()=>participant.validate()).toThrow();
 page.unmount();page=undefined;expect(unregister).toHaveBeenCalledOnce();
});
function deferredPreferences(){
  let resolve!:(value:ReturnType<typeof ok<{minutes:number;similarityPercent:number}>>)=>void;
  let reject!:(cause:Error)=>void;
  const promise=new Promise<ReturnType<typeof ok<{minutes:number;similarityPercent:number}>>>((done,fail)=>{resolve=done;reject=fail;});
  return{promise,resolve,reject};
}
it.each([false,true])('keeps a newer preferences load busy when a superseded retry finishes (reject=%s)',async reject=>{
  const older=deferredPreferences(),latest=deferredPreferences();
  const read=vi.spyOn(WorkspaceHistoryApiService.prototype,'getPreferences').mockRejectedValueOnce(new Error('initial failure')).mockReturnValueOnce(older.promise).mockReturnValueOnce(latest.promise);
  const view=render();await flushPromises();const retry=view.findAll('button').find(button=>button.text()==='Tentar novamente')!.element as HTMLButtonElement;
  // Both clicks occur before Vue updates the disabled attribute.
  retry.click();retry.click();await flushPromises();expect(read).toHaveBeenCalledTimes(3);expect(read.mock.calls[1]![0]!.aborted).toBe(true);
  if(reject)older.reject(new Error('stale failure'));else older.resolve(ok({minutes:1,similarityPercent:10}));await flushPromises();
  expect(view.attributes('aria-busy')).toBe('true');expect(view.findAllComponents(Slider).every(slider=>slider.props('disabled'))).toBe(true);expect(view.find('[role=alert]').exists()).toBe(false);
  latest.resolve(ok({minutes:12,similarityPercent:90}));await flushPromises();
  expect(view.attributes('aria-busy')).toBe('false');expect(view.findAllComponents(Slider).map(slider=>slider.props('modelValue'))).toEqual([12,90]);
});
it.each([false,true])('keeps a newer save busy when an older submission finishes (reject=%s)',async reject=>{
  const older=deferredPreferences(),latest=deferredPreferences();const save=vi.spyOn(WorkspaceHistoryApiService.prototype,'savePreferences').mockReturnValueOnce(older.promise).mockReturnValueOnce(latest.promise);
  const view=render();await flushPromises();const form=view.get('form');await form.trigger('submit');await form.trigger('submit');expect(save).toHaveBeenCalledTimes(2);expect(save.mock.calls[0]![1]!.aborted).toBe(true);
  if(reject)older.reject(new Error('stale failure'));else older.resolve(ok({minutes:1,similarityPercent:10}));await flushPromises();
  expect(view.attributes('aria-busy')).toBe('true');expect(view.find('[role=status]').exists()).toBe(false);expect(view.find('[role=alert]').exists()).toBe(false);
  latest.resolve(ok({minutes:5,similarityPercent:80}));await flushPromises();
  expect(view.attributes('aria-busy')).toBe('false');expect(view.get('[role=status]').text()).toContain('salva');
});
it('loads both bounded sliders and saves the chosen values without changing commits',async()=>{
  const save=vi.spyOn(WorkspaceHistoryApiService.prototype,'savePreferences').mockResolvedValue(ok({minutes:60,similarityPercent:0}));const view=render();await flushPromises();const sliders=view.findAllComponents(Slider);
  expect(sliders.map(slider=>[slider.props('min'),slider.props('max'),slider.props('modelValue')])).toEqual([[0,60,5],[0,100,80]]);
  sliders[0]!.vm.$emit('update:modelValue',60);sliders[1]!.vm.$emit('update:modelValue',0);await view.get('form').trigger('submit');await flushPromises();
  expect(save).toHaveBeenCalledWith({minutes:60,similarityPercent:0},expect.any(AbortSignal));expect(view.get('[role=status]').text()).toContain('salva');
});
it.each([new Error('cannot load'),{},null])('offers a retry when preferences cannot be loaded (%s)',async cause=>{
  const read=vi.spyOn(WorkspaceHistoryApiService.prototype,'getPreferences');if(cause===null)read.mockResolvedValueOnce(ok(null as never));else read.mockRejectedValueOnce(cause);
  const view=render();await flushPromises();expect(view.find('[role=alert]').exists()).toBe(true);expect(view.findAllComponents(Slider).every(slider=>slider.props('disabled'))).toBe(true);
  await view.findAll('button').find(button=>button.text()==='Tentar novamente')!.trigger('click');await flushPromises();expect(read).toHaveBeenCalledTimes(2);expect(view.find('[role=alert]').exists()).toBe(false);
});
it.each([new Error('save rejected'),{}])('keeps the selected values when saving fails (%s)',async cause=>{
  vi.spyOn(WorkspaceHistoryApiService.prototype,'savePreferences').mockRejectedValue(cause);const view=render();await flushPromises();view.findAllComponents(Slider)[0]!.vm.$emit('update:modelValue',10);await view.get('form').trigger('submit');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(true);expect(view.findAllComponents(Slider)[0]!.props('modelValue')).toBe(10);
});
it.each(['load','save'] as const)('aborts %s on unmount and ignores its late result or failure',async operation=>{
  let resolve!:(value:ReturnType<typeof ok<{minutes:number;similarityPercent:number}>>)=>void;const deferred=new Promise<ReturnType<typeof ok<{minutes:number;similarityPercent:number}>>>(done=>resolve=done);
  const method=operation==='load'?'getPreferences':'savePreferences';const spy=vi.spyOn(WorkspaceHistoryApiService.prototype,method).mockReturnValue(deferred);const view=render();
  if(operation==='save'){await flushPromises();await view.get('form').trigger('submit');}const args=spy.mock.calls[0]!;const signal=args[args.length-1] as AbortSignal;view.unmount();page=undefined;expect(signal.aborted).toBe(true);resolve(ok({minutes:1,similarityPercent:20}));await flushPromises();
});
it.each(['load','save'] as const)('ignores late rejected %s requests after unmount',async operation=>{
  let reject!:(cause:Error)=>void;const deferred=new Promise<never>((_,fail)=>reject=fail);const method=operation==='load'?'getPreferences':'savePreferences';vi.spyOn(WorkspaceHistoryApiService.prototype,method).mockReturnValue(deferred);const view=render();if(operation==='save'){await flushPromises();await view.get('form').trigger('submit');}view.unmount();page=undefined;reject(new Error('cancelled'));await flushPromises();
});
it('uses the selected language with the real preferences transport',async()=>{
  vi.mocked(WorkspaceHistoryApiService.prototype.getPreferences).mockRestore();const fetcher=vi.fn().mockImplementation(async()=>new Response(JSON.stringify(ok({minutes:5,similarityPercent:80})),{status:200}));vi.stubGlobal('fetch',fetcher);const view=render();await flushPromises();expect(fetcher.mock.calls[0]![1].headers['Accept-Language']).toBe('pt-BR');await view.get('form').trigger('submit');await flushPromises();expect(fetcher.mock.calls[1]![0]).toBe('/api/WorkspaceHistory/SavePreferences');
});
