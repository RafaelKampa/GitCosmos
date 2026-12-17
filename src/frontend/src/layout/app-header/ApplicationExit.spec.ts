import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Exit from './ApplicationExit.vue';
import App from '../../app/App.vue';
import Header from './AppHeader.vue';
import Dialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import {ApplicationSessionApiService as Api,type ApplicationSession} from '../../core/application/application-session-api.service';
import {useApplicationSession} from '../../core/application/application-session.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import logout from '../../shared/assets/icons/actions/cosmic-violet/git-logout-cosmic-violet.svg';
import settingsIcon from '../../shared/assets/icons/actions/cosmic-violet/git-settings-cosmic-violet.svg';
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});
const session={instanceId:'instance',token:'token',canShutdown:true};let page:VueWrapper|undefined;
const dialog={props:{visible:Boolean,header:String,description:String,closable:Boolean},emits:['update:visible'],template:'<section v-if="visible"><h2>{{ header }}</h2><p>{{ description }}</p><slot/><slot name="footer"/></section>'};
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.spyOn(Api.prototype,'getSession').mockResolvedValue(ok(session));vi.spyOn(Api.prototype,'shutdown').mockResolvedValue(ok(true));});
afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
function render(){return page=mount(Exit,{global:{plugins:[PrimeVue],stubs:{CosmicDialog:dialog}}});}
function confirm(){return page!.findAll('button').find(button=>button.text()===useLanguageStore().t('appExit'))!;}
it('sends the currently selected language through the real session client when confirming shutdown',async()=>{
 vi.mocked(Api.prototype.getSession).mockRestore();vi.mocked(Api.prototype.shutdown).mockRestore();
 const fetchMock=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(ok(session)))).mockResolvedValueOnce(new Response(JSON.stringify(ok(true))));vi.stubGlobal('fetch',fetchMock);
 try{
  const view=render();useLanguageStore().setLanguage('es');await view.vm.$nextTick();await view.get('.application-exit').trigger('click');await confirm().trigger('click');await flushPromises();
  expect(fetchMock).toHaveBeenNthCalledWith(1,'/api/ApplicationSession/Get',expect.objectContaining({headers:expect.objectContaining({'Accept-Language':'es'}),signal:expect.any(AbortSignal)}));
  expect(fetchMock).toHaveBeenNthCalledWith(2,'/api/ApplicationSession/Shutdown',expect.objectContaining({method:'POST',headers:expect.objectContaining({'Accept-Language':'es'}),body:JSON.stringify({instanceId:session.instanceId,token:session.token})}));
  expect(useApplicationSession().stopped).toBe(true);
 }finally{vi.unstubAllGlobals();}
});
it.each(['pt-BR','en','es'] as const)('confirms before graceful shutdown and uses the supplied logout icon (%s)',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);const view=render();const trigger=view.get('.application-exit');expect(trigger.attributes('aria-label')).toBe(i18n.t('appExit'));expect(trigger.get('img').attributes('src')).toBe(logout);expect(Api.prototype.getSession).not.toHaveBeenCalled();
 await trigger.trigger('click');expect(view.get('h2').text()).toBe(i18n.t('appExit'));expect(view.text()).toContain(i18n.t('appExitHelp'));await view.findAll('button').find(button=>button.text()===i18n.t('cancel'))!.trigger('click');expect(view.find('h2').exists()).toBe(false);expect(Api.prototype.shutdown).not.toHaveBeenCalled();
 await trigger.trigger('click');await confirm().trigger('click');await flushPromises();expect(Api.prototype.getSession).toHaveBeenCalledWith(expect.any(AbortSignal));expect(Api.prototype.shutdown).toHaveBeenCalledWith(session,expect.any(AbortSignal));expect(useApplicationSession().stopped).toBe(true);
});
it.each([null,{...session,canShutdown:false},{...session,instanceId:4},{...session,token:4}])('rejects invalid or inactive sessions without sending a shutdown: %j',async value=>{
 vi.mocked(Api.prototype.getSession).mockResolvedValueOnce(ok(value as unknown as ApplicationSession));const view=render();await view.get('.application-exit').trigger('click');await confirm().trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toBe(useLanguageStore().t('appExitUnavailable'));expect(Api.prototype.shutdown).not.toHaveBeenCalled();expect(useApplicationSession().stopped).toBe(false);
});
it.each([new Error('offline'),'offline'])('reports errors, allows cancellation and clears the old error on reopen: %j',async cause=>{
 vi.mocked(Api.prototype.getSession).mockRejectedValueOnce(cause);const view=render();await view.get('.application-exit').trigger('click');await confirm().trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toBe(cause instanceof Error?'offline':useLanguageStore().t('appExitError'));view.getComponent(Dialog).vm.$emit('update:visible',false);await view.vm.$nextTick();await view.get('.application-exit').trigger('click');expect(view.find('[role=alert]').exists()).toBe(false);vi.mocked(Api.prototype.shutdown).mockResolvedValueOnce(ok(false));await confirm().trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).toBe(useLanguageStore().t('appExitError'));expect(useApplicationSession().stopped).toBe(false);
});
it('prevents repeated confirmations and aborts a pending session request on unmount',async()=>{
 let resolve!:(value:ReturnType<typeof ok<ApplicationSession>>)=>void;vi.mocked(Api.prototype.getSession).mockReturnValueOnce(new Promise(done=>{resolve=done;}));const view=render();await view.get('.application-exit').trigger('click');const model=view.vm as unknown as {shutdown:()=>Promise<void>};const pending=model.shutdown();await model.shutdown();expect(Api.prototype.getSession).toHaveBeenCalledTimes(1);await view.vm.$nextTick();expect(view.getComponent(Dialog).props('closable')).toBe(false);const signal=vi.mocked(Api.prototype.getSession).mock.calls[0]![0]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);resolve(ok(session));await pending;expect(Api.prototype.shutdown).not.toHaveBeenCalled();expect(useApplicationSession().stopped).toBe(false);
});
it.each([false,true])('does not claim shutdown after an aborted response (reject=%s)',async reject=>{
 let resolve!:(value:ReturnType<typeof ok<boolean>>)=>void,fail!:(cause:unknown)=>void;vi.mocked(Api.prototype.shutdown).mockReturnValueOnce(new Promise((yes,no)=>{resolve=yes;fail=no;}));const view=render();await view.get('.application-exit').trigger('click');await confirm().trigger('click');await flushPromises();const signal=vi.mocked(Api.prototype.shutdown).mock.calls[0]![1]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);if(reject)fail(new Error('late'));else resolve(ok(true));await flushPromises();expect(useApplicationSession().stopped).toBe(false);
});
it('places quit immediately beside the supplied settings icon',()=>{
 page=mount(Header,{global:{plugins:[PrimeVue],stubs:{QuickOpen:true,LanguageSwitcher:true,ThemeSwitcher:true,RouterLink:{template:'<a><slot/></a>'},CosmicDialog:dialog}}});expect(page.get('.settings-link img').attributes('src')).toBe(settingsIcon);expect(page.get('.settings-link').element.nextElementSibling!.classList.contains('application-exit')).toBe(true);
});
it.each(['pt-BR','en','es'] as const)('replaces the running application with a stopped screen (%s)',async language=>{
 useLanguageStore().setLanguage(language);page=mount(App,{global:{stubs:{RouterView:{template:'<div class="running-view"/>'},CosmicLoadingOverlay:true,CosmicOperationStatus:true,GitErrorDialog:true}}});expect(page.find('.running-view').exists()).toBe(true);useApplicationSession().stopped=true;await page.vm.$nextTick();expect(page.find('.running-view').exists()).toBe(false);expect(page.get('[role=status]').text()).toContain(useLanguageStore().t('appExitClose'));expect(page.find('cosmic-loading-overlay-stub').exists()).toBe(false);
});
