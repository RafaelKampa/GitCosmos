import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import Settings from './SettingsPage.vue';
import {ApplicationSettingsApiService} from '../../core/settings/application-settings-api.service';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
import {settingsSessionKey,type SettingsParticipant} from './settings-session';
import {inject,defineComponent,onUnmounted} from 'vue';
import {useSnackbar} from '../../core/notifications/snackbar.store';
import {useLanguageStore} from '../../core/i18n/language.store';
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.spyOn(ApplicationSettingsApiService.prototype,'getPreferences').mockResolvedValue(ok(null));});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
const stubs={CosmicButton:{props:['label','disabled'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')">{{ label }}</button>'},AccountSettings:true,DesktopSettings:true,ProfileSettings:true,SshKeySettings:true,WorkspaceHistorySettings:true,PreferenceSettings:true,GitInstallationSettings:true,UserPreferenceSettings:true};
function render(participant?:SettingsParticipant){const Desktop=participant?defineComponent({setup(){const session=inject(settingsSessionKey)!;onUnmounted(session.register(participant));return{};},template:'<div class="desktop-probe"/>'}):true;return page=mount(Settings,{global:{stubs:{...stubs,DesktopSettings:Desktop}}});}
it('orders sections and shares the same save and discard behavior at both ends of the page',async()=>{
 const save=vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockResolvedValue(ok(true));const view=render();await flushPromises();
 const elements=[...view.get('.settings-content').element.children];expect(elements[0]!.tagName.toLowerCase()).toBe('user-preference-settings-stub');expect(elements[1]!.tagName.toLowerCase()).toBe('account-settings-stub');expect(elements[2]!.getAttribute('section')).toBe('identity');
 expect(view.findComponent({name:'UserPreferenceSettings'}).exists()).toBe(true);
 await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(save).toHaveBeenCalledTimes(1);expect(view.find('[role=status]').exists()).toBe(true);
 await view.findAll('.global-settings-actions button')[2]!.trigger('click');expect(view.find('[role=status]').exists()).toBe(false);
 await view.findAll('.global-settings-actions button')[3]!.trigger('click');await flushPromises();expect(save).toHaveBeenCalledTimes(2);
});
it.each(['pt-BR','en','es'] as const)('notifies save, discard and failure with translated snackbars (%s)',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);const notices=useSnackbar(),save=vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockResolvedValue(ok(true));const view=render();await flushPromises();
 await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(notices.notice).toMatchObject({tone:'success',text:i18n.t('settingsSavedNotice')});
 await view.findAll('.global-settings-actions button')[2]!.trigger('click');expect(notices.notice).toMatchObject({tone:'info',text:i18n.t('settingsDiscardedNotice')});
 save.mockRejectedValueOnce(new Error('offline'));await view.findAll('.global-settings-actions button')[3]!.trigger('click');await flushPromises();expect(notices.notice).toMatchObject({tone:'error',text:i18n.t('settingsSaveFailed')});expect(view.get('[role=alert]').text()).toContain('offline');
});
it('validates participants before writing and retains changes on failure',async()=>{
 const validate=vi.fn().mockImplementation(()=>{throw new Error('Invalid tools');}),save=vi.fn(),discard=vi.fn();const api=vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockResolvedValue(ok(true));const view=render({ready:()=>true,validate,save,discard});await flushPromises();
 await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toContain('Invalid tools');expect(save).not.toHaveBeenCalled();expect(api).not.toHaveBeenCalled();
 validate.mockImplementation(()=>{});await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(save).toHaveBeenCalledTimes(2);
 await view.findAll('.global-settings-actions button')[0]!.trigger('click');expect(discard).toHaveBeenCalledTimes(2);
});
it('requires all sections to be ready, then reports persistence failures and permits retry',async()=>{
 let ready=false;const view=render({ready:()=>ready,validate:()=>{},save:async()=>{},discard:()=>{}});await flushPromises();await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(true);ready=true;
 vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ok(true));await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toContain('offline');await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(view.find('[role=status]').exists()).toBe(true);
});
it('discards the page draft without resetting sections that have not finished loading',async()=>{
 let ready=false;const discard=vi.fn();const view=render({ready:()=>ready,validate:()=>{},save:async()=>{},discard});await flushPromises();
 await view.findAll('.global-settings-actions button')[0]!.trigger('click');expect(discard).not.toHaveBeenCalled();
 ready=true;await view.findAll('.global-settings-actions button')[2]!.trigger('click');expect(discard).toHaveBeenCalledTimes(2);
});
it('ignores repeated participant removal and preserves other sections in global saving',async()=>{
 const save=vi.fn();vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockResolvedValue(ok(true));
 const Participant=defineComponent({props:{section:String},setup(props){const session=inject(settingsSessionKey)!;const unregister=session.register({ready:()=>true,validate:()=>{},save:async()=>{save(props.section);},discard:()=>{}});onUnmounted(unregister);return{unregister};},template:'<button class="unregister-section" @click="unregister">detach</button>'});
 page=mount(Settings,{global:{stubs:{...stubs,DesktopSettings:Participant}}});await flushPromises();
 const remove=page.findAll('.unregister-section')[0]!;await remove.trigger('click');await remove.trigger('click');
 await page.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(save).toHaveBeenCalledTimes(1);expect(save).toHaveBeenCalledWith('tools');expect(page.find('[role=status]').exists()).toBe(true);
});
it('shows load errors and retries instead of overwriting stored preferences',async()=>{
 vi.spyOn(ApplicationSettingsApiService.prototype,'getPreferences').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ok(null));const view=render();await flushPromises();expect(view.find('[role=alert]').exists()).toBe(true);await view.get('[role=alert] button').trigger('click');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(false);expect(useUserPreferences().loaded).toBe(true);
});
it('ignores a completed settings load after leaving the page',async()=>{
 let finish!:()=>void;const store=useUserPreferences(),snapshots=vi.spyOn(store,'snapshot');vi.spyOn(store,'load').mockImplementation(()=>new Promise<void>(resolve=>{finish=resolve;}));const view=render();expect(view.findAll('.global-settings-actions button').every(button=>button.attributes('disabled')!==undefined)).toBe(true);const calls=snapshots.mock.calls.length;view.unmount();page=undefined;finish();await flushPromises();expect(snapshots).toHaveBeenCalledTimes(calls);
});
it('blocks duplicate saves and discard while a save is pending, and cancels on leaving',async()=>{
 let reject!:(cause:unknown)=>void;const save=vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockImplementation(()=>new Promise((_,fail)=>{reject=fail;}));const view=render();await flushPromises();
 const actions=view.findAll('.global-settings-actions button');await Promise.all([actions[1]!.trigger('click'),actions[1]!.trigger('click'),actions[0]!.trigger('click')]);await flushPromises();expect(save).toHaveBeenCalledTimes(1);
 const signal=save.mock.calls[0]![1]!;expect(signal.aborted).toBe(false);view.unmount();page=undefined;expect(signal.aborted).toBe(true);reject(new Error('cancelled'));await flushPromises();
});
it('provides a localized fallback when a save fails without an Error object',async()=>{
 vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockRejectedValue('private');const view=render();await flushPromises();await view.findAll('.global-settings-actions button')[1]!.trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).not.toContain('private');
});
it('does not start another persistence step after leaving during a participant save',async()=>{
 let finish!:()=>void;const api=vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences');const view=render({ready:()=>true,validate:()=>{},save:()=>new Promise<void>(resolve=>{finish=resolve;}),discard:()=>{}});await flushPromises();await view.findAll('.global-settings-actions button')[1]!.trigger('click');view.unmount();page=undefined;finish();await flushPromises();expect(api).not.toHaveBeenCalled();
});
it('ignores the page success state if a completed database save arrives after navigation',async()=>{
 const snapshots=vi.spyOn(useUserPreferences(),'snapshot');let finish!:(response:ReturnType<typeof ok<boolean>>)=>void;vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const view=render();await flushPromises();await view.findAll('.global-settings-actions button')[1]!.trigger('click');const calls=snapshots.mock.calls.length;view.unmount();page=undefined;finish(ok(true));await flushPromises();expect(snapshots).toHaveBeenCalledTimes(calls);
});
