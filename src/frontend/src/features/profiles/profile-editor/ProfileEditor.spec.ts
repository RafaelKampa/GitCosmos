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
import ProfileEditor from './ProfileEditor.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import AccountSelect from '../account-settings/AccountSelect.vue';
function render(edit?:GitProfile){return page=mount(ProfileEditor,{props:{profile:edit},global:{stubs:{Dialog:dialog,AccountSelect:true}}});}
it('uses account metadata for HTTPS and clears the association when switching to SSH', async () => {
  const save = vi.spyOn(GitProfileApiService.prototype, 'save').mockResolvedValue(ok(profile));
  const view = render({ ...profile, authentication: 'https', gitAccountId: 2 }); const select = view.getComponent(AccountSelect);
  select.vm.$emit('update:modelValue', 3); select.vm.$emit('selected', { id: 3, serverUrl: 'https://git.example.com/team', username: 'work' }); await flushPromises();
  expect((view.get('.profile-host').element as HTMLInputElement).value).toBe('git.example.com'); expect((view.get('.profile-username').element as HTMLInputElement).value).toBe('work');
  select.vm.$emit('selected', undefined); await view.get('.profile-auth').setValue('ssh'); await view.get('form').trigger('submit'); await flushPromises();
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ gitAccountId: null, authentication: 'ssh' }), expect.any(AbortSignal));
});
it.each(['system','https','ssh'] as const)('creates a %s profile using a single form and no secret fields',async kind=>{const save=vi.spyOn(GitProfileApiService.prototype,'save').mockResolvedValue(ok({...profile,authentication:kind}));const view=render();expect(view.getComponent(Dialog).props('visible')).toBe(true);await view.get('.profile-name').setValue('Work');await view.get('.profile-author').setValue('Author');await view.get('.profile-email').setValue('a@example.com');await view.get('.profile-auth').setValue(kind);if(kind==='https'){await view.get('.profile-host').setValue('github.com');await view.get('.profile-username').setValue('user');expect(view.text()).toContain('Credential Manager');}if(kind==='ssh')await view.get('.profile-ssh').setValue('C:/keys/key');expect(view.find('input[type=password]').exists()).toBe(false);await view.get('form').trigger('submit');await flushPromises();expect(save.mock.calls[0]![0]).toMatchObject({name:'Work',authentication:kind});expect(view.emitted('saved')![0]).toEqual([{...profile,authentication:kind}]);expect(view.emitted('close')).toHaveLength(1);});
it('edits a copy and preserves its revision; idle cancellation writes nothing',async()=>{const save=vi.spyOn(GitProfileApiService.prototype,'save').mockResolvedValue(ok(profile));const view=render(profile);await view.get('.profile-name').setValue('Changed');expect(profile.name).toBe('Work');await view.get('form').trigger('submit');await flushPromises();expect(save.mock.calls[0]![0]).toMatchObject({id:7,revision:profile.revision});view.getComponent(Dialog).vm.$emit('update:visible',false);expect(view.emitted('close')).toHaveLength(2);await view.findAll('button').at(-1)!.trigger('click');expect(view.emitted('close')).toHaveLength(3);});
it.each([new ApiError('Localized'),new Error('private'),null])('preserves the form after save failure %s',async cause=>{const save=vi.spyOn(GitProfileApiService.prototype,'save');if(cause)save.mockRejectedValue(cause);else save.mockResolvedValue(ok(null));const view=render(profile);await view.get('form').trigger('submit');await flushPromises();expect(view.get('[role=alert]').text()).not.toContain('private');expect(view.emitted('saved')).toBeUndefined();expect(view.emitted('close')).toBeUndefined();});
it('prevents duplicate submission and closing during save',async()=>{const pending=deferred<ReturnType<typeof ok<GitProfile>>>();const save=vi.spyOn(GitProfileApiService.prototype,'save').mockReturnValue(pending.promise);const view=render(profile);await view.get('form').trigger('submit');await view.get('form').trigger('submit');view.getComponent(Dialog).vm.$emit('update:visible',false);expect(save).toHaveBeenCalledTimes(1);expect(view.emitted('close')).toBeUndefined();pending.resolve(ok(profile));await flushPromises();expect(view.emitted('saved')).toHaveLength(1);});
it.each([true,false])('aborts save and ignores late results (failure=%s)',async failed=>{const pending=deferred<ReturnType<typeof ok<GitProfile>>>();const save=vi.spyOn(GitProfileApiService.prototype,'save').mockReturnValue(pending.promise);const view=render(profile);await view.get('form').trigger('submit');const signal=save.mock.calls[0]![1]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);if(failed)pending.reject(new Error('late'));else pending.resolve(ok(profile));await flushPromises();expect(view.emitted('saved')).toBeUndefined();});

it.each(['pt-BR', 'es', 'en'] as const)('submits a profile using the current %s language through the real HTTP client', async language => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ok(profile))));
  vi.stubGlobal('fetch', fetchMock);
  const view = render(profile);
  useLanguageStore().setLanguage(language);
  await view.get('form').trigger('submit');
  await flushPromises();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith('/api/GitProfile/Save', expect.objectContaining({
    method: 'POST', headers: { 'Accept-Language': language, 'Content-Type': 'application/json', 'X-GitCosmos-Execution-ID': expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) },
    body: JSON.stringify(profile), signal: expect.any(AbortSignal),
  }));
  expect(view.emitted('saved')).toEqual([[profile]]);
  expect(view.emitted('close')).toHaveLength(1);
});
