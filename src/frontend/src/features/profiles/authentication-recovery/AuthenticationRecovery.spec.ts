import { useLanguageStore } from '../../../core/i18n/language.store';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {GitProfileApiService} from '../../../core/profiles/git-profile-api.service';
import {ApiError} from '../../../core/api/api-error';
import type {GitProfile} from '../../../core/profiles/git-profile.model';
const profile:GitProfile={id:7,name:'Work',authorName:'Author',authorEmail:'a@example.com',authentication:'system',host:'',username:'',sshKeyPath:'',revision:'a'.repeat(32)};
const ok=<T,>(result:T|null)=>({success:true,result,errors:[],messages:[]});
function deferred<T>(){let resolve!:(value:T)=>void;let reject!:(error:Error)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
let page:VueWrapper|undefined;beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const dialog={props:{visible:Boolean,closable:Boolean},emits:['update:visible'],template:'<div v-if="visible"><slot/></div>'};
import AuthenticationRecovery from './AuthenticationRecovery.vue';
import ProfileEditor from '../profile-editor/ProfileEditor.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import {authenticationEvent,profileHeaders,clearAlternative} from '../../../core/profiles/profile-transport';
const scope={repositoryId:4,workspaceId:2};const body=JSON.stringify({...scope,operation:'push'});
const notice={...scope,profileName:'Work',message:'Permission denied',partial:false,operations:['RepositoryBranch:push']};
function render(){return page=mount(AuthenticationRecovery,{global:{stubs:{Dialog:dialog,ProfileEditor:true}}});}
function receive(detail:unknown=notice){window.dispatchEvent(new CustomEvent(authenticationEvent,{detail}));}
it('selects an alternative only for the failed context and action without retrying',async()=>{const api=vi.spyOn(GitProfileApiService.prototype,'getAll').mockResolvedValue(ok([profile]));const view=render();expect(view.findComponent(Dialog).exists()).toBe(false);receive(null);receive();await flushPromises();expect(view.getComponent(Dialog).props('visible')).toBe(true);expect(view.text()).toContain('Work');expect(view.text()).toContain('Permission denied');await view.get('.profile-recovery-choice').setValue('7');await view.get('.profile-recovery-choose').trigger('click');await flushPromises();expect(profileHeaders('/api/RepositoryBranch/Execute',body)).toEqual({'X-GitCosmos-Profile':'7'});expect(profileHeaders('/api/RepositoryBranch/Execute',JSON.stringify({...scope,operation:'merge'}))).toEqual({});expect(api).toHaveBeenCalledTimes(1);expect(view.findComponent(Dialog).exists()).toBe(false);clearAlternative(scope);});
it('queues failures and offers profile creation while warning about a completed commit',async()=>{vi.spyOn(GitProfileApiService.prototype,'getAll').mockResolvedValue(ok([profile]));const view=render();receive({...notice,profileName:'machine',partial:true});receive({...notice,message:'Second error'});await flushPromises();expect(view.find('.profile-partial').exists()).toBe(true);await view.get('.profile-recovery-create').trigger('click');view.getComponent(Dialog).vm.$emit('update:visible',false);await flushPromises();expect(view.findComponent(ProfileEditor).exists()).toBe(true);view.getComponent(ProfileEditor).vm.$emit('close');await flushPromises();await view.get('.profile-recovery-create').trigger('click');view.getComponent(ProfileEditor).vm.$emit('saved',profile);await flushPromises();expect((view.get('select').element as HTMLSelectElement).value).toBe('7');view.getComponent(Dialog).vm.$emit('update:visible',false);await flushPromises();expect(view.text()).toContain('Second error');view.getComponent(Dialog).vm.$emit('update:visible',false);await flushPromises();expect(view.findComponent(Dialog).exists()).toBe(false);});
it.each([new ApiError('Localized'),new Error('private'),null])('reports loading errors and allows retry %s',async cause=>{const api=vi.spyOn(GitProfileApiService.prototype,'getAll').mockResolvedValue(ok([profile]));if(cause)api.mockRejectedValueOnce(cause);else api.mockResolvedValueOnce(ok(null));const view=render();receive();await flushPromises();expect(view.text()).not.toContain('private');const retry=view.findAll('p[role=alert] button')[0]!;await retry.trigger('click');await flushPromises();expect(view.findAll('[role=alert]')).toHaveLength(1);});
it('hides recovery while editing a new profile and restores the failed action without retrying', async () => {
  const api = vi.spyOn(GitProfileApiService.prototype, 'getAll').mockResolvedValue(ok([profile]));
  const view = render(); receive(); await flushPromises();
  await view.get('.profile-recovery-create').trigger('click');
  expect(view.getComponent(Dialog).props('visible')).toBe(false);
  expect(view.find('.profile-recovery-choice').exists()).toBe(false);
  expect(view.findComponent(ProfileEditor).exists()).toBe(true);
  view.getComponent(ProfileEditor).vm.$emit('close'); await flushPromises();
  expect(view.getComponent(Dialog).props('visible')).toBe(true);
  expect(view.text()).toContain(notice.message);
  expect(api).toHaveBeenCalledTimes(1);
  await view.get('.profile-recovery-create').trigger('click');
  view.getComponent(ProfileEditor).vm.$emit('saved', profile); await flushPromises();
  expect(view.getComponent(Dialog).props('visible')).toBe(true);
  expect(view.findComponent(ProfileEditor).exists()).toBe(false);
  expect((view.get('select').element as HTMLSelectElement).value).toBe('7');
  expect(api).toHaveBeenCalledTimes(2);
  expect(profileHeaders('/api/RepositoryBranch/Execute', body)).toEqual({});
});
it.each([false,true])('cancels loading and ignores late responses (failure=%s)',async failed=>{const pending=deferred<any>();const api=vi.spyOn(GitProfileApiService.prototype,'getAll').mockReturnValue(pending.promise);const view=render();receive();await flushPromises();const signal=api.mock.calls[0]![0]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);if(failed)pending.reject(new Error('late'));else pending.resolve(ok([profile]));await flushPromises();receive();expect(api).toHaveBeenCalledTimes(1);});

it.each(['pt-BR', 'es', 'en'] as const)('loads recovery choices using the current %s language without retrying a Git operation', async language => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ok([profile]))));
  vi.stubGlobal('fetch', fetchMock);
  const view = render();
  useLanguageStore().setLanguage(language);
  receive();
  await flushPromises();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith('/api/GitProfile/GetAll', expect.objectContaining({
    headers: { 'Accept-Language': language }, signal: expect.any(AbortSignal),
  }));
  expect(view.get('.profile-recovery-choice').text()).toContain(profile.name);
  expect(view.text()).toContain(notice.message);
  await view.findAll('.profile-controls button').at(-1)!.trigger('click');
  expect(view.findComponent(Dialog).exists()).toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
