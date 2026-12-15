import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import InputText from 'primevue/inputtext';
import Treemap from './RepositoryTreemap.vue';
import Insights from './TreemapFileInsights.vue';
import {StatisticsApiService,type StatisticsTree} from '../../core/statistics/statistics-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {ApiError} from '../../core/api/api-error';
const sha='a'.repeat(40);const tree:StatisticsTree={referenceSha:sha,path:'',bytes:20,files:3,items:[{path:'src',kind:'directory',bytes:20,files:1},{path:'empty.txt',kind:'file',bytes:0,files:1},{path:'module',kind:'submodule',bytes:0,files:1}]};
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
function render(){return page=mount(Treemap,{props:{repositoryId:2,workspaceId:5,reference:'HEAD'},global:{plugins:[PrimeVue],stubs:{TreemapFileInsights:true,CosmicLoadingStatus:true}}});}
it('renders the same navigable items in the map and keyboard table without opening submodules',async()=>{
 const load=vi.spyOn(StatisticsApiService.prototype,'getTree').mockResolvedValueOnce(ok(tree)).mockResolvedValueOnce(ok({...tree,path:'src',items:[{path:'src/file.txt',kind:'file',bytes:20,files:1}]})).mockResolvedValue(ok(tree));const view=render();await flushPromises();expect(view.findAll('.treemap-block')).toHaveLength(3);expect(view.findAll('.treemap-block')[2]!.attributes('disabled')).toBeDefined();await view.findAll('tbody button')[1]!.trigger('click');expect(view.getComponent(Insights).props()).toMatchObject({repositoryId:2,workspaceId:5,sha,path:'empty.txt'});
 await view.findAll('.treemap-block')[0]!.trigger('click');await flushPromises();expect(load).toHaveBeenLastCalledWith(expect.any(Object),'HEAD','src',expect.any(AbortSignal));expect(view.findComponent(Insights).exists()).toBe(false);await view.get('tbody button').trigger('click');expect(view.getComponent(Insights).props('path')).toBe('src/file.txt');await view.findAll('.treemap-controls button')[1]!.trigger('click');await flushPromises();expect(load.mock.calls.at(-1)![2]).toBe('');
});
it('ignores queued submodule activation without loading a folder or exposing file insights',async()=>{
 const load=vi.spyOn(StatisticsApiService.prototype,'getTree').mockResolvedValue(ok(tree));const view=render();await flushPromises();
 const moduleButtons=[view.get('.treemap-submodule'),view.findAll('tbody button')[2]!];
 for(const button of moduleButtons){
  expect(button.attributes('disabled')).toBeDefined();
  // A queued or synthetic activation can still reach the handler after a control becomes disabled.
  button.element.dispatchEvent(new MouseEvent('click',{bubbles:true}));await flushPromises();
 }
 expect(load).toHaveBeenCalledTimes(1);expect(view.findComponent(Insights).exists()).toBe(false);expect(view.get('code').text()).toBe(sha);
});
it('limits rendered map blocks, paginates the complete list and resets pagination when filtering',async()=>{
 vi.spyOn(StatisticsApiService.prototype,'getTree').mockResolvedValue(ok({...tree,items:Array.from({length:201},(_,id)=>({path:'file-'+id,kind:'file' as const,bytes:201-id,files:1}))}));const view=render();await flushPromises();expect(view.findAll('.treemap-block')).toHaveLength(200);expect(view.findAll('tbody tr')).toHaveLength(50);expect(view.text()).toContain(useLanguageStore().t('s10MapLimit'));await view.findAll('nav button')[1]!.trigger('click');expect(view.get('tbody').text()).toContain('file-50');await view.findAll('nav button')[0]!.trigger('click');expect(view.get('tbody').text()).toContain('file-0');view.findAllComponents(InputText)[1]!.vm.$emit('update:modelValue','file-200');await flushPromises();expect(view.findAll('tbody tr')).toHaveLength(1);expect(view.find('nav').exists()).toBe(false);
});
it.each([new ApiError('Denied'),new Error('private'),null])('supports errors, explicit folders and retry: %s',async cause=>{
 const load=vi.spyOn(StatisticsApiService.prototype,'getTree');if(cause)load.mockRejectedValueOnce(cause);else load.mockResolvedValueOnce(ok(null as never));load.mockResolvedValue(ok({...tree,items:[]}));const view=render();await flushPromises();expect(view.get('[role=alert]').text()).not.toContain('private');await view.get('[role=alert] button').trigger('click');await flushPromises();expect(view.get('[role=status]').text()).toBe(useLanguageStore().t('s10NoFiles'));view.getComponent(InputText).vm.$emit('update:modelValue','a/b');await view.get('form').trigger('submit');await flushPromises();expect(load.mock.calls.at(-1)![2]).toBe('a/b');
});
it('ignores cancelled responses and errors and aborts after unmount',async()=>{
 let done!:(value:ReturnType<typeof ok<StatisticsTree>>)=>void,fail!:(cause:Error)=>void;const load=vi.spyOn(StatisticsApiService.prototype,'getTree').mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;})).mockImplementationOnce(()=>new Promise((_,reject)=>{fail=reject;})).mockResolvedValue(ok(tree));const view=render();await flushPromises();const signal=load.mock.calls[0]![3]!;await view.findAll('.treemap-controls button')[2]!.trigger('click');expect(signal.aborted).toBe(true);done(ok(tree));await flushPromises();expect(view.find('table').exists()).toBe(false);
 await view.setProps({reference:'main'});const pending=load.mock.calls[1]![3]!;view.unmount();page=undefined;expect(pending.aborted).toBe(true);fail(new Error('late'));await flushPromises();
});
