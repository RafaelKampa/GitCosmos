import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import Settings from './GitInstallationSettings.vue';
import {GitInstallationApiService as Api,type GitInstallationSettings} from '../../core/settings/git-installation-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useSnackbar} from '../../core/notifications/snackbar.store';
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});
const installed={path:'C:/Git/cmd/git.exe',version:'git version 2.50.0',available:true};
const settings=():GitInstallationSettings=>({selectedPath:'',active:installed,installations:[installed,{path:'C:/old/git.exe',version:'2.20',available:false}],restartRequired:false});
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.spyOn(Api.prototype,'getSettings').mockResolvedValue(ok(settings()));vi.spyOn(Api.prototype,'validate').mockResolvedValue(ok(installed));vi.spyOn(Api.prototype,'save').mockResolvedValue(ok(true));});
afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
function render(){return page=mount(Settings,{global:{plugins:[PrimeVue]}});}
function action(key:'m11Validate'|'m11SaveGit'|'settingsDiscard'|'diffRetry'){return page!.findAll('button').find(button=>button.text()===useLanguageStore().t(key))!;}
it('notifies successful installation saves, discarded drafts and save failures',async()=>{
 const view=render(),notices=useSnackbar();await flushPromises();await action('settingsDiscard').trigger('click');expect(notices.notice?.tone).toBe('info');await action('m11Validate').trigger('click');await flushPromises();await action('m11SaveGit').trigger('click');await flushPromises();expect(notices.notice).toMatchObject({tone:'success',text:useLanguageStore().t('m11Restart')});await action('m11Validate').trigger('click');await flushPromises();vi.mocked(Api.prototype.save).mockRejectedValueOnce(new Error('denied'));await action('m11SaveGit').trigger('click');await flushPromises();expect(notices.notice).toMatchObject({tone:'error',text:'denied'});expect(view.get('[role=alert]').text()).toContain('denied');
});
it('does not display a late save notification after leaving during the reload',async()=>{
 const view=render();await flushPromises();await action('m11Validate').trigger('click');await flushPromises();let resolve!:(value:ReturnType<typeof ok<GitInstallationSettings>>)=>void;vi.mocked(Api.prototype.getSettings).mockReturnValueOnce(new Promise(done=>{resolve=done;}));await action('m11SaveGit').trigger('click');await flushPromises();view.unmount();page=undefined;resolve(ok(settings()));await flushPromises();expect(useSnackbar().notice).toBeUndefined();
});
it('ignores an unvalidated save and permits clearing a draft before data is ready',async()=>{
 let resolve!:(value:ReturnType<typeof ok<GitInstallationSettings>>)=>void;vi.mocked(Api.prototype.getSettings).mockReturnValueOnce(new Promise(done=>{resolve=done;}));const view=render();const model=view.vm as unknown as {save:()=>unknown;discard:()=>void;options:unknown[]};expect(model.options).toHaveLength(1);model.discard();model.save();expect(Api.prototype.save).not.toHaveBeenCalled();resolve(ok(settings()));await flushPromises();expect((view.get('input').element as HTMLInputElement).value).toBe('');
});
it.each(['pt-BR','en','es'] as const)('loads installations and requires a validated current choice before saving (%s)',async language=>{
 useLanguageStore().setLanguage(language);const view=render();await flushPromises();expect(view.text()).toContain(installed.path);expect(action('m11SaveGit').attributes('disabled')).toBeDefined();
 const select=view.getComponent(Select);expect(select.props('options')).toHaveLength(3);select.vm.$emit('update:modelValue',installed.path);await view.vm.$nextTick();await action('m11Validate').trigger('click');await flushPromises();expect(Api.prototype.validate).toHaveBeenCalledWith(installed.path,expect.any(AbortSignal));expect(view.get('[role=status]').text()).toContain('2.50');expect(action('m11SaveGit').attributes('disabled')).toBeUndefined();
 await view.get('input').setValue('C:/different/git.exe');expect(action('m11SaveGit').attributes('disabled')).toBeDefined();await action('settingsDiscard').trigger('click');expect((view.get('input').element as HTMLInputElement).value).toBe('');
 await action('m11Validate').trigger('click');await flushPromises();await action('m11SaveGit').trigger('click');await flushPromises();expect(Api.prototype.save).toHaveBeenCalledWith('',expect.any(AbortSignal));expect(view.get('[role=status]').text()).toBe(useLanguageStore().t('m11Restart'));expect(Api.prototype.getSettings).toHaveBeenCalledTimes(2);
});
it('shows a missing active installation, incompatible validation and restart state',async()=>{
 vi.mocked(Api.prototype.getSettings).mockResolvedValue(ok({...settings(),active:{path:'',version:'',available:false},restartRequired:true}));vi.mocked(Api.prototype.validate).mockResolvedValue(ok({...installed,available:false}));const view=render();await flushPromises();expect(view.text()).toContain(useLanguageStore().t('m11Unavailable'));await action('m11Validate').trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toBe(useLanguageStore().t('m11Invalid'));expect(action('m11SaveGit').attributes('disabled')).toBeDefined();await action('settingsDiscard').trigger('click');expect(view.find('[role=alert]').exists()).toBe(false);
});
it.each([null,{selectedPath:3},{selectedPath:'',active:null},{selectedPath:'',active:installed,installations:null}])('rejects malformed settings without rendering broken controls: %j',async value=>{
 vi.mocked(Api.prototype.getSettings).mockResolvedValueOnce(ok(value as unknown as GitInstallationSettings));const view=render();await flushPromises();expect(view.get('[role=alert]').text()).toContain(useLanguageStore().t('m11Error'));await action('diffRetry').trigger('click');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(false);expect(view.findComponent(Select).exists()).toBe(true);
});
it.each([new Error('offline'),'offline'])('reports load failures with retry and validation/save errors: %j',async cause=>{
 vi.mocked(Api.prototype.getSettings).mockRejectedValueOnce(cause);const view=render();await flushPromises();expect(view.get('[role=alert]').text()).toContain(cause instanceof Error?'offline':useLanguageStore().t('m11Error'));await action('diffRetry').trigger('click');await flushPromises();vi.mocked(Api.prototype.validate).mockResolvedValueOnce(ok(null!));await action('m11Validate').trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toContain(useLanguageStore().t('m11Error'));await action('m11Validate').trigger('click');await flushPromises();vi.mocked(Api.prototype.save).mockRejectedValueOnce(new Error('cannot save'));await action('m11SaveGit').trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toContain('cannot save');
});
it.each([false,true])('aborts stale loads without replacing newer data (reject=%s)',async reject=>{
 let resolve!:(value:ReturnType<typeof ok<GitInstallationSettings>>)=>void,fail!:(value:unknown)=>void;const pending=new Promise<ReturnType<typeof ok<GitInstallationSettings>>>((yes,no)=>{resolve=yes;fail=no;});vi.mocked(Api.prototype.getSettings).mockRejectedValueOnce(new Error('retry')).mockReturnValueOnce(pending);const view=render();await flushPromises();const retry=action('diffRetry').element as HTMLButtonElement;retry.click();retry.click();await flushPromises();expect(vi.mocked(Api.prototype.getSettings).mock.calls[1]![0]!.aborted).toBe(true);if(reject)fail(new Error('stale'));else resolve(ok({...settings(),selectedPath:'old'}));await flushPromises();expect((view.get('input').element as HTMLInputElement).value).toBe('');expect(view.find('[role=alert]').exists()).toBe(false);
});
it('aborts pending validation and save on unmount without displaying stale state',async()=>{
 const view=render();await flushPromises();let resolve!:(value:ReturnType<typeof ok<typeof installed>>)=>void;vi.mocked(Api.prototype.validate).mockReturnValueOnce(new Promise(done=>{resolve=done;}));await action('m11Validate').trigger('click');const signal=vi.mocked(Api.prototype.validate).mock.calls[0]![1]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);resolve(ok(installed));await flushPromises();
 const second=render();await flushPromises();await action('m11Validate').trigger('click');await flushPromises();let complete!:(value:ReturnType<typeof ok<boolean>>)=>void;vi.mocked(Api.prototype.save).mockReturnValueOnce(new Promise(done=>{complete=done;}));await action('m11SaveGit').trigger('click');const savedSignal=vi.mocked(Api.prototype.save).mock.calls[0]![1]!;second.unmount();page=undefined;expect(savedSignal.aborted).toBe(true);complete(ok(true));await flushPromises();
});
