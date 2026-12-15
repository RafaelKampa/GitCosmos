import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Page from './StatisticsPage.vue';
import Summary from './StatisticsSummary.vue';
import Treemap from './RepositoryTreemap.vue';
import {StatisticsApiService,type StatisticsResult} from '../../core/statistics/statistics-api.service';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import {ApiError} from '../../core/api/api-error';
const data:StatisticsResult={totalCommits:1,sharedCommits:0,months:[{month:'2026-01',commits:1}],contributors:[{key:'user@example.com',name:'User',email:'user@example.com',commits:1,participation:100}],repositories:[]};
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());useExplorerStore().index={workspaces:[{id:5,name:'Team'}],repositories:[{id:2,name:'Repo',localPath:'C:/repo',workspaceIds:[5],state:'clean',status:null,error:null},{id:99,name:'Foreign',localPath:'C:/foreign',workspaceIds:[6],state:'clean',status:null,error:null}]};});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
function render(props={repositoryId:0,workspaceId:5}){return page=mount(Page,{props,global:{plugins:[PrimeVue],stubs:{RouterLink:{props:['to'],template:'<a :href="to"><slot/></a>'},StatisticsSummary:true,RepositoryTreemap:true,CosmicLoadingStatus:true}}});}
it.each(['pt-BR','en','es'] as const)('names the filters and displays all authors before selection in %s',async language=>{
 useLanguageStore().setLanguage(language);vi.spyOn(StatisticsApiService.prototype,'getStatistics').mockResolvedValue(ok(data));const view=render();await flushPromises();const i18n=useLanguageStore();
 const repositories=view.findAllComponents(Select)[0]!,authors=view.findAllComponents(Select)[1]!;
 expect(repositories.props('ariaLabel')).toBe(i18n.t('repositoriesMetric'));expect(authors.props('ariaLabel')).toBe(i18n.t('s10Author'));expect(authors.props('placeholder')).toBe(i18n.t('s10AllAuthors'));expect(authors.text()).toContain(i18n.t('s10AllAuthors'));
 authors.vm.$emit('update:modelValue','user@example.com');await flushPromises();await view.get('form').trigger('submit');await flushPromises();expect(StatisticsApiService.prototype.getStatistics).toHaveBeenLastCalledWith(expect.objectContaining({author:'user@example.com'}),expect.any(AbortSignal));
 authors.vm.$emit('update:modelValue','');await flushPromises();expect(authors.text()).toContain(i18n.t('s10AllAuthors'));await view.get('form').trigger('submit');await flushPromises();expect(StatisticsApiService.prototype.getStatistics).toHaveBeenLastCalledWith(expect.objectContaining({author:''}),expect.any(AbortSignal));
});
it.each([{repositoryId:0,workspaceId:5},{repositoryId:2,workspaceId:5},{repositoryId:2,workspaceId:0}])('queries the proper scope and links back from %s',async scope=>{
 const load=vi.spyOn(StatisticsApiService.prototype,'getStatistics').mockResolvedValue(ok(data));const view=render(scope);await flushPromises();expect(load).toHaveBeenCalledWith(expect.objectContaining({...scope,reference:'HEAD',author:''}),expect.any(AbortSignal));expect(view.getComponent(Summary).props('result')).toEqual(data);expect(view.get('a').attributes('href')).toBe(scope.repositoryId?(scope.workspaceId?'/workspaces/5/repositories/2':'/repositories/2'):'/workspaces/5');
 await view.findAll('.statistics-tabs button')[1]!.trigger('click');if(scope.repositoryId)expect(view.getComponent(Treemap).props()).toMatchObject(scope);else expect(view.find('[role=status]').exists()).toBe(true);
});
it('filters by repository, reference, dates and author and keeps treemap independent of date filters',async()=>{
 const load=vi.spyOn(StatisticsApiService.prototype,'getStatistics').mockResolvedValue(ok(data));const view=render();await flushPromises();const selects=view.findAllComponents(Select);selects[0]!.vm.$emit('update:modelValue',2);await flushPromises();expect(view.findComponent(Summary).exists()).toBe(false);view.getComponent(InputText).vm.$emit('update:modelValue','feature/test');await view.findAll('input[type=date]')[0]!.setValue('2026-01-01');await view.findAll('input[type=date]')[1]!.setValue('2026-03-31');await view.get('form').trigger('submit');await flushPromises();selects[1]!.vm.$emit('update:modelValue','user@example.com');await view.get('form').trigger('submit');await flushPromises();expect(load.mock.calls.at(-1)![0]).toMatchObject({repositoryId:2,workspaceId:5,from:'2026-01-01',to:'2026-03-31',reference:'feature/test',author:'user@example.com'});
 await view.findAll('.statistics-tabs button')[1]!.trigger('click');expect(view.getComponent(Treemap).props()).toMatchObject({repositoryId:2,reference:'feature/test'});await view.findAll('.statistics-tabs button')[0]!.trigger('click');expect(view.findComponent(Summary).exists()).toBe(true);
});
it.each([new ApiError('Denied'),new Error('private'),null])('reports invalid or failed responses and supports retry: %s',async cause=>{
 const load=vi.spyOn(StatisticsApiService.prototype,'getStatistics');if(cause)load.mockRejectedValueOnce(cause);else load.mockResolvedValueOnce(ok(null as never));load.mockResolvedValue(ok(data));const view=render();await flushPromises();expect(view.get('[role=alert]').text()).not.toContain('private');await view.get('[role=alert] button').trigger('click');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(false);expect(view.findComponent(Summary).exists()).toBe(true);
});
it('cancels pending requests, ignores late results and reloads in a new scope or language',async()=>{
 let resolve!:(value:ReturnType<typeof ok<StatisticsResult>>)=>void;const load=vi.spyOn(StatisticsApiService.prototype,'getStatistics').mockImplementationOnce(()=>new Promise(done=>{resolve=done;})).mockResolvedValue(ok(data));const view=render();await flushPromises();const signal=load.mock.calls[0]![1]!;await view.get('form button[type=button]').trigger('click');expect(signal.aborted).toBe(true);expect(view.get('[role=status]').text()).toBe(useLanguageStore().t('s10Cancelled'));resolve(ok(data));await flushPromises();expect(view.findComponent(Summary).exists()).toBe(false);
 await view.setProps({repositoryId:2});await flushPromises();expect(view.findComponent(Summary).exists()).toBe(true);useLanguageStore().setLanguage('es');await flushPromises();expect(view.get('h1').text()).toBe(useLanguageStore().t('s10Title'));expect(load.mock.calls.at(-1)![0].repositoryId).toBe(2);
});
it('aborts a pending request on unmount and does not expose a late error',async()=>{
 let fail!:(cause:Error)=>void;const load=vi.spyOn(StatisticsApiService.prototype,'getStatistics').mockImplementation(()=>new Promise((_,reject)=>{fail=reject;}));const view=render();await flushPromises();const signal=load.mock.calls[0]![1]!;view.unmount();page=undefined;expect(signal.aborted).toBe(true);fail(new Error('late'));await flushPromises();
});
