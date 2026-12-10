import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import InputText from 'primevue/inputtext';
import Card from './ContextRenameCard.vue';
import {useExplorerAppearance} from '../../../core/preferences/explorer-appearance.store';
import {useExplorerStore} from '../../../core/catalog/explorer.store';
import {WorkspaceApiService} from '../../../core/workspaces/workspace-api.service';
import {ApiError} from '../../../core/api/api-error';
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());vi.spyOn(useExplorerStore(),'refresh').mockResolvedValue();});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
function render(kind:'workspace'|'repository'='repository'){return page=mount(Card,{props:{kind,repositoryId:8,workspaceId:3,contextName:'Original'},global:{plugins:[PrimeVue]}});}
it('initializes an unbound repository context and picks up its alias when the repository becomes available',async()=>{
  const view=page=mount(Card,{props:{kind:'repository',contextName:'Pending repository'},global:{plugins:[PrimeVue]}});
  expect(view.getComponent(InputText).props('modelValue')).toBe('Pending repository');
  useExplorerAppearance().names['repository:8']='Bound repository';
  await view.setProps({repositoryId:8,contextName:'Original'});
  expect(view.getComponent(InputText).props('modelValue')).toBe('Bound repository');
});
it('does not announce a completed rename after closing while the explorer is refreshing',async()=>{
  vi.spyOn(WorkspaceApiService.prototype,'updateWorkspace').mockResolvedValue(ok({id:3,name:'New',createdAt:'',repositoryCount:2}));
  let finishRefresh!:()=>void;
  vi.mocked(useExplorerStore().refresh).mockImplementation(()=>new Promise<void>(resolve=>{finishRefresh=resolve;}));
  const view=render('workspace');
  await view.get('form').trigger('submit');await flushPromises();
  expect(useExplorerStore().refresh).toHaveBeenCalledOnce();
  expect(view.emitted('changed')).toBeUndefined();
  view.unmount();page=undefined;finishRefresh();await flushPromises();
  expect(view.emitted('changed')).toBeUndefined();
});
it('uses the same local repository alias as the sidebar and validates names before saving',async()=>{
  useExplorerAppearance().names['repository:8']='Alias';const view=render();expect(view.getComponent(InputText).props('modelValue')).toBe('Alias');
  for(const value of [' ', 'x'.repeat(101)]){view.getComponent(InputText).vm.$emit('update:modelValue',value);await view.get('form').trigger('submit');expect(view.emitted('changed')).toBeUndefined();}
  view.getComponent(InputText).vm.$emit('update:modelValue',' Renamed ');await view.get('form').trigger('submit');expect(useExplorerAppearance().name(8,'Original')).toBe('Renamed');expect(view.emitted('changed')).toEqual([[]]);expect(view.get('[role=status]').text()).toContain('Nome atualizado');await view.setProps({contextName:'Updated'});expect(view.find('[role=status]').exists()).toBe(false);
});
it('persists a workspace name through the existing API and refreshes the explorer',async()=>{
  const api=vi.spyOn(WorkspaceApiService.prototype,'updateWorkspace').mockResolvedValue(ok({id:3,name:'New',createdAt:'',repositoryCount:2}));const view=render('workspace');view.getComponent(InputText).vm.$emit('update:modelValue',' New ');await view.get('form').trigger('submit');await flushPromises();expect(api).toHaveBeenCalledWith({id:3,name:'New'},expect.any(AbortSignal));expect(useExplorerStore().refresh).toHaveBeenCalledOnce();expect(view.emitted('changed')).toEqual([[]]);
});
it.each([new ApiError('Duplicate name'),new Error('internal'),null])('preserves the form on workspace rename failure (%s)',async cause=>{
  const api=vi.spyOn(WorkspaceApiService.prototype,'updateWorkspace');if(cause)api.mockRejectedValue(cause);else api.mockResolvedValue(ok(null) as never);const view=render('workspace');await view.get('form').trigger('submit');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(true);expect(view.text()).not.toContain('internal');expect(view.emitted('changed')).toBeUndefined();
});
it.each([false,true])('cancels pending rename and ignores late completion (%s)',async failure=>{
  let resolve!:(value:any)=>void,reject!:(value:Error)=>void;const promise=new Promise<any>((done,fail)=>{resolve=done;reject=fail;});const api=vi.spyOn(WorkspaceApiService.prototype,'updateWorkspace').mockReturnValue(promise);const view=render('workspace');await view.get('form').trigger('submit');await view.get('form').trigger('submit');expect(api).toHaveBeenCalledOnce();const signal=api.mock.calls[0]![1]!;view.unmount();page=undefined;if(failure)reject(new Error('late'));else resolve(ok({id:3,name:'New'}));await flushPromises();expect(signal.aborted).toBe(true);expect(view.emitted('changed')).toBeUndefined();
});
it('uses the current language with the real workspace rename transport',async()=>{
  const fetcher=vi.fn().mockImplementation(async()=>new Response(JSON.stringify(ok({id:3,name:'Updated',createdAt:'',repositoryCount:0})),{status:200}));vi.stubGlobal('fetch',fetcher);const view=render('workspace');await view.get('form').trigger('submit');await flushPromises();expect(fetcher.mock.calls[0]![1].headers['Accept-Language']).toBe('pt-BR');expect(view.emitted('changed')).toEqual([[]]);
});
