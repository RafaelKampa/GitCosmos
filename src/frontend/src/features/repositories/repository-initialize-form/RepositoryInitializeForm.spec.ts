import { useLanguageStore } from '../../../core/i18n/language.store';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import RepositoryInitializeForm from './RepositoryInitializeForm.vue';
import FolderPathField from '../../../shared/components/folder-path-field/FolderPathField.vue';
import ProfileScopePanel from '../../profiles/profile-scope-panel/ProfileScopePanel.vue';
import {RepositoryInitializationApiService} from '../../../core/repositories/repository-initialization-api.service';
import {ApiError} from '../../../core/api/api-error';
let page:VueWrapper|undefined;beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const ok=(result:number|null)=>({success:true,result,errors:[],messages:[]});
function render(){return page=mount(RepositoryInitializeForm,{props:{workspaceId:2},global:{stubs:{ProfileScopePanel:true,FolderPathField:{props:['modelValue','disabled'],emits:['update:modelValue','busy','error'],template:'<input class="path" :disabled="disabled" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)"/>'}}}});}
async function fill(view:VueWrapper){await view.get('.path').setValue(' C:/new ');await view.get('.init-branch').setValue(' feature/start ');}
it('initializes and registers in the explicit workspace with a single submission',async()=>{const initialize=vi.spyOn(RepositoryInitializationApiService.prototype,'initialize').mockResolvedValue(ok(7));const view=render();await view.get('form').trigger('submit');expect(initialize).not.toHaveBeenCalled();expect(view.get('.init-submit').attributes('disabled')).toBeDefined();await fill(view);await view.get('form').trigger('submit');await flushPromises();expect(initialize).toHaveBeenCalledWith({localPath:'C:/new',branch:'feature/start',workspaceId:2},expect.any(AbortSignal));expect(view.emitted('changed')).toHaveLength(1);expect(view.emitted('busy')).toEqual([[true],[false]]);expect(view.find('[role=status]').exists()).toBe(true);await view.get('form').trigger('submit');expect(initialize).toHaveBeenCalledTimes(1);});
it.each([new ApiError('Localized'),new Error('private'),null])('keeps values after initialization fails %s',async cause=>{const initialize=vi.spyOn(RepositoryInitializationApiService.prototype,'initialize');if(cause)initialize.mockRejectedValueOnce(cause);else initialize.mockResolvedValueOnce(ok(null));const view=render();await fill(view);await view.get('form').trigger('submit');await flushPromises();expect(view.get('[role=alert]').text()).not.toContain('private');expect(view.emitted('changed')).toBeUndefined();});
it('prevents initialization during folder selection, external locks and duplicate submissions',async()=>{let resolve!:(v:ReturnType<typeof ok>)=>void;const initialize=vi.spyOn(RepositoryInitializationApiService.prototype,'initialize').mockReturnValue(new Promise(r=>resolve=r));const view=render();await fill(view);view.getComponent(FolderPathField).vm.$emit('busy',true);await view.get('form').trigger('submit');expect(initialize).not.toHaveBeenCalled();view.getComponent(FolderPathField).vm.$emit('error','Folder unavailable');view.getComponent(FolderPathField).vm.$emit('busy',false);await view.setProps({disabled:true});await view.get('form').trigger('submit');expect(initialize).not.toHaveBeenCalled();await view.setProps({disabled:false});await view.get('form').trigger('submit');await view.get('form').trigger('submit');expect(initialize).toHaveBeenCalledTimes(1);expect(view.getComponent(ProfileScopePanel).props('disabled')).toBe(true);resolve(ok(7));await flushPromises();});
it.each([false,true])('aborts initialization and ignores late result %s',async failed=>{let resolve!:(v:ReturnType<typeof ok>)=>void;let reject!:(e:Error)=>void;const initialize=vi.spyOn(RepositoryInitializationApiService.prototype,'initialize').mockReturnValue(new Promise((a,b)=>{resolve=a;reject=b;}));const view=render();await fill(view);await view.get('form').trigger('submit');const signal=initialize.mock.calls[0]![1]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);if(failed)reject(new Error('late'));else resolve(ok(7));await flushPromises();expect(view.emitted('changed')).toBeUndefined();});

it.each(['pt-BR', 'es', 'en'] as const)('initializes using the current %s language and explicit workspace through the real HTTP client', async language => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ok(7))));
  vi.stubGlobal('fetch', fetchMock);
  const view = render();
  await fill(view);
  useLanguageStore().setLanguage(language);
  await view.get('form').trigger('submit');
  await flushPromises();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith('/api/RepositoryInitialization/Initialize', expect.objectContaining({
    method: 'POST', headers: { 'Accept-Language': language, 'Content-Type': 'application/json', 'X-GitCosmos-Execution-ID': expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) },
    body: JSON.stringify({ localPath: 'C:/new', branch: 'feature/start', workspaceId: 2 }),
    signal: expect.any(AbortSignal),
  }));
  expect(view.emitted('changed')).toHaveLength(1);
  expect(view.emitted('busy')).toEqual([[true], [false]]);
  expect(view.get('[role=status]').text()).toContain(useLanguageStore().t('initSuccess'));
});
