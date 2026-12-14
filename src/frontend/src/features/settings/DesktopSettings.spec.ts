import {beforeEach,afterEach,it,expect,vi} from 'vitest';import {mount,flushPromises} from '@vue/test-utils';import {createPinia,setActivePinia} from 'pinia';import PrimeVue from 'primevue/config';import InputText from 'primevue/inputtext';
import Settings from './DesktopSettings.vue';import {ApplicationSettingsApiService} from '../../core/settings/application-settings-api.service';
import type {DesktopSettings} from '../../core/settings/application-settings-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';
beforeEach(()=>{setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
const response={success:true,result:{identity:{name:'User',email:'user@example.com'},tools:{diff:{path:'C:/tool.exe',arguments:['{left}','{right}']},merge:null,shell:null}},errors:[],messages:[]};
it('controls navigation tabs independently of Git settings and disables restore preference when tabs are hidden',async()=>{
 vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValue(response);
 const save=vi.spyOn(ApplicationSettingsApiService.prototype,'saveIdentity');const tabs=useNavigationTabs();tabs.showTabs=true;tabs.showRestore=false;
 const page=mount(Settings,{global:{plugins:[PrimeVue]}});
 try{
  await flushPromises();await page.get('[data-testid="show-restore-tab"]').setValue(true);expect(tabs.showRestore).toBe(true);
  await page.get('[data-testid="show-navigation-tabs"]').setValue(false);expect(tabs.showTabs).toBe(false);expect(page.get('[data-testid="show-restore-tab"]').attributes('disabled')).toBeDefined();
  await page.get('[data-testid="show-navigation-tabs"]').setValue(true);expect(tabs.showRestore).toBe(true);expect(page.get('[data-testid="show-restore-tab"]').attributes('disabled')).toBeUndefined();expect(save).not.toHaveBeenCalled();
 }finally{page.unmount();}
});
it('loads global identity and tools, saves explicitly and rejects invalid argument JSON',async()=>{
 vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValue(response);const identity=vi.spyOn(ApplicationSettingsApiService.prototype,'saveIdentity').mockResolvedValue({success:true,result:true,messages:[],errors:[]}),tools=vi.spyOn(ApplicationSettingsApiService.prototype,'saveTools').mockResolvedValue({success:true,result:true,messages:[],errors:[]});const page=mount(Settings,{global:{plugins:[PrimeVue]}});
 try{await flushPromises();expect(page.getComponent(InputText).props('modelValue')).toBe('User');await page.findAll('form')[0]!.trigger('submit');await flushPromises();expect(identity).toHaveBeenCalledWith(response.result.identity,expect.any(AbortSignal));await page.findAll('form')[1]!.trigger('submit');await flushPromises();expect(tools).toHaveBeenCalledWith(response.result.tools,expect.any(AbortSignal));expect(page.find('[role=status]').exists()).toBe(true);
 page.findAllComponents(InputText)[3]!.vm.$emit('update:modelValue','[1]');await page.findAll('form')[1]!.trigger('submit');await flushPromises();expect(page.find('[role=alert]').exists()).toBe(true);expect(tools).toHaveBeenCalledTimes(1);
 identity.mockRejectedValue(new Error('denied'));await page.findAll('form')[0]!.trigger('submit');await flushPromises();expect(page.get('[role=alert]').text()).toContain('denied');
 }finally{page.unmount();}
});
it('reports missing settings and retries after a failed load',async()=>{
 const load=vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValueOnce({...response,result:null as never}).mockRejectedValueOnce('offline').mockResolvedValue(response);const page=mount(Settings,{global:{plugins:[PrimeVue]}});try{await flushPromises();expect(page.find('[role=alert]').exists()).toBe(true);await page.get('[role=alert] button').trigger('click');await flushPromises();await page.get('[role=alert] button').trigger('click');await flushPromises();expect(load).toHaveBeenCalledTimes(3);expect(page.find('[role=alert]').exists()).toBe(false);}finally{page.unmount();}
});
it.each([
 ['catalog response',{workspaces:[],repositories:[]}],
 ['missing identity',{tools:{}}],
 ['missing name',{identity:{email:'user@example.com'},tools:{}}],
 ['missing email',{identity:{name:'User'},tools:{}}],
 ['missing tools',{identity:{name:'User',email:'user@example.com'}}],
 ['non-object tools',{identity:{name:'User',email:'user@example.com'},tools:true}],
 ['array tools',{identity:{name:'User',email:'user@example.com'},tools:[]}],
 ['invalid executable',{identity:{name:'User',email:'user@example.com'},tools:{diff:{arguments:[]}}}],
 ['invalid argument collection',{identity:{name:'User',email:'user@example.com'},tools:{diff:{path:'C:/diff.exe',arguments:'--diff'}}}],
 ['invalid argument item',{identity:{name:'User',email:'user@example.com'},tools:{diff:{path:'C:/diff.exe',arguments:[1]}}}],
] as const)('rejects %s without corrupting the form and allows a successful retry',async(_,result)=>{
 const load=vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValueOnce({...response,result:result as unknown as DesktopSettings}).mockResolvedValue(response);
 const page=mount(Settings,{global:{plugins:[PrimeVue]}});
 try{
  await flushPromises();expect(page.get('[role=alert]').text()).toContain(useLanguageStore().t('m8Error'));
  expect(page.getComponent(InputText).props('modelValue')).toBe('');
  expect(page.findAllComponents(InputText).map(input=>input.props('modelValue'))).not.toContain(undefined);
  expect(page.findAll('button[type=submit]').every(button=>button.attributes('disabled')!==undefined)).toBe(true);
  await page.get('[role=alert] button').trigger('click');await flushPromises();
  expect(load).toHaveBeenCalledTimes(2);expect(page.find('[role=alert]').exists()).toBe(false);
  expect(page.getComponent(InputText).props('modelValue')).toBe('User');
  expect(page.findAll('button[type=submit]').every(button=>button.attributes('disabled')===undefined)).toBe(true);
 }finally{page.unmount();}
});
it('ignores a response received after the settings component is unmounted',async()=>{
 let complete!:(value:typeof response)=>void;
 const load=vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
 const page=mount(Settings,{global:{plugins:[PrimeVue]}});const signal=load.mock.calls[0]![0]!;
 page.unmount();expect(signal.aborted).toBe(true);complete(response);await flushPromises();
});
it('handles a cancelled load rejection without reporting it after unmount',async()=>{
 let reject!:(reason:Error)=>void;
 vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockImplementation(()=>new Promise((_,fail)=>{reject=fail;}));
 const page=mount(Settings,{global:{plugins:[PrimeVue]}});page.unmount();reject(new Error('cancelled'));await flushPromises();
});
it('keeps the latest settings when overlapping retries finish out of order',async()=>{
 let first!:(value:typeof response)=>void,second!:(value:typeof response)=>void;
 const load=vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValueOnce({...response,result:null as never})
  .mockImplementationOnce(()=>new Promise(resolve=>{first=resolve;}))
  .mockImplementationOnce(()=>new Promise(resolve=>{second=resolve;}));
 const page=mount(Settings,{global:{plugins:[PrimeVue]}});
 try{
  await flushPromises();const retry=page.get('[role=alert] button');
  await Promise.all([retry.trigger('click'),retry.trigger('click')]);
  expect(load).toHaveBeenCalledTimes(3);expect(load.mock.calls[1]![0]!.aborted).toBe(true);
  second({...response,result:{...response.result,identity:{name:'Latest',email:'latest@example.com'}}});await flushPromises();
  first(response);await flushPromises();
  expect(page.getComponent(InputText).props('modelValue')).toBe('Latest');expect(page.find('[role=alert]').exists()).toBe(false);
 }finally{page.unmount();}
});
it('saves edited identity and tool executable fields rather than their original values',async()=>{
 vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValue(response);
 const identity=vi.spyOn(ApplicationSettingsApiService.prototype,'saveIdentity').mockResolvedValue({success:true,result:true,errors:[],messages:[]});
 const tools=vi.spyOn(ApplicationSettingsApiService.prototype,'saveTools').mockResolvedValue({success:true,result:true,errors:[],messages:[]});
 const page=mount(Settings,{global:{plugins:[PrimeVue]}});
 try{
  await flushPromises();const inputs=page.findAllComponents(InputText);
  inputs[0]!.vm.$emit('update:modelValue','Edited User');inputs[1]!.vm.$emit('update:modelValue','edited@example.com');
  inputs[2]!.vm.$emit('update:modelValue','C:/edited.exe');await page.vm.$nextTick();
  await page.findAll('form')[0]!.trigger('submit');await flushPromises();
  expect(identity).toHaveBeenCalledWith({name:'Edited User',email:'edited@example.com'},expect.any(AbortSignal));
  await page.findAll('form')[1]!.trigger('submit');await flushPromises();
  expect(tools).toHaveBeenCalledWith({diff:{path:'C:/edited.exe',arguments:['{left}','{right}']},merge:null,shell:null},expect.any(AbortSignal));
 }finally{page.unmount();}
});
it.each(['pt-BR','en','es'])('reports malformed tool JSON in %s without sending a settings request',async language=>{
 useLanguageStore().setLanguage(language);vi.spyOn(ApplicationSettingsApiService.prototype,'getSettings').mockResolvedValue(response);
 const save=vi.spyOn(ApplicationSettingsApiService.prototype,'saveTools');const page=mount(Settings,{global:{plugins:[PrimeVue]}});
 try{
  await flushPromises();page.findAllComponents(InputText)[3]!.vm.$emit('update:modelValue','not-json');await page.vm.$nextTick();
  await page.findAll('form')[1]!.trigger('submit');await flushPromises();
  expect(page.get('[role=alert]').text()).toBe(useLanguageStore().t('m8Error'));expect(save).not.toHaveBeenCalled();
 }finally{page.unmount();}
});
