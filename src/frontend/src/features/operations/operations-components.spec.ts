import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {flushPromises,mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import OperationHistoryList from './OperationHistoryList.vue';
import RepositoryBenchmark from './RepositoryBenchmark.vue';
import OperationMonitor from './OperationMonitor.vue';
import {useOperationStore} from '../../core/operations/operation.store';
import {OperationApiService} from '../../core/operations/operation-api.service';
import {ApiError} from '../../core/api/api-error';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useExplorerAppearance} from '../../core/preferences/explorer-appearance.store';
import type {OperationSnapshot} from '../../core/operations/operation.model';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const global={plugins:[PrimeVue]};
it('owns the event subscription for the application lifetime',()=>{
  const store=useOperationStore();const start=vi.spyOn(store,'start').mockResolvedValue();const stop=vi.spyOn(store,'stop').mockImplementation(()=>{});
  const page=mount(OperationMonitor);expect(start).toHaveBeenCalledOnce();page.unmount();expect(stop).toHaveBeenCalledOnce();
});
it('shows durable outcomes, progress and explicit controls without executing a job on mount',async()=>{
  const store=useOperationStore();const refresh=vi.spyOn(store,'refresh').mockResolvedValue();const more=vi.spyOn(store,'more').mockResolvedValue();const control=vi.spyOn(store,'control').mockResolvedValue();
  const page=mount(OperationHistoryList,{global});const t=useLanguageStore().t;expect(page.text()).toContain(t('noOperations'));
  store.error='read failed';store.connected=true;
  store.executions=(['queued','running','paused','interrupted','done'] as const).map((state,index)=>({id:String(index),revision:1,state,createdAt:'2026-12-08',parallelism:2,finishedAt:state==='interrupted'||state==='done'?'2026-12-08':null,items:[{position:1,repositoryId:1,workspaceId:index,name:'Repo',operation:'fetch',state:state==='done'?'success':state==='interrupted'?'uncertain':'running',profile:'Work',code:index===0?'authentication':index===1?'review':index===2?'cancelled':index===3?'unknown':'',startedAt:index?'2026-12-08':null,finishedAt:state==='done'?'2026-12-08':null}]} satisfies OperationSnapshot));
  store.executions[4]!.items[0]!.operation='create';await flushPromises();expect(page.text()).toContain(t('wbCreateBranch'));expect(page.findAll('article')).toHaveLength(5);expect(page.get('[role=alert]').text()).toBe('read failed');expect(page.findAll('progress')[4]!.attributes('value')).toBe('1');expect(control).not.toHaveBeenCalled();
  useExplorerAppearance().names['repository:1']='Renamed';await flushPromises();expect(page.findAll('article')[0]!.text()).toContain('Renamed');expect(refresh).not.toHaveBeenCalled();
  for(const label of [t('opsStop'),t('opsCancel'),t('batchContinue'),t('workspaceRefresh'),t('opsMore')]){
    await page.findAll('button').find(button=>button.text()===label)!.trigger('click');
  }
  expect(control.mock.calls).toEqual([['0','stop'],['0','cancel'],['2','continue']]);expect(refresh).toHaveBeenCalledOnce();expect(more).toHaveBeenCalledOnce();page.unmount();
});
it('offers the shared Git error dialog for a retained transient diagnostic',async()=>{
  const store=useOperationStore();const show=vi.spyOn(store,'showDiagnostic').mockImplementation(()=>{});
  const item={position:1,repositoryId:1,workspaceId:2,name:'Repo',operation:'fetch',state:'failed' as const,profile:'Work',code:'review',startedAt:null,finishedAt:'now',diagnostic:'could not restore untracked files'};
  store.executions=[{id:'job',revision:2,state:'failed',createdAt:'today',finishedAt:'now',parallelism:1,items:[item,{...item,position:2,name:'Other',state:'cancelled',code:'interrupted',diagnostic:undefined}]}];
  const page=mount(OperationHistoryList,{global});
  await page.findAll('button').find(button=>button.text()===useLanguageStore().t('gitErrorDetails'))!.trigger('click');expect(show).toHaveBeenCalledWith(item);expect(page.text()).toContain(useLanguageStore().t('opsCancelledState'));expect(page.text()).not.toContain(useLanguageStore().t('opsUnknown'));page.unmount();
});
it('filters workspace operation history and retains each confirmed commit SHA',async()=>{
  const store=useOperationStore();const item={position:1,repositoryId:1,workspaceId:5,name:'Workspace repo',operation:'commit',state:'success' as const,profile:'Work',code:'',startedAt:'today',finishedAt:'now',resultSha:'b'.repeat(40)};
  store.executions=[{id:'workspace',revision:2,state:'done',createdAt:'today',finishedAt:'now',parallelism:1,items:[item]},{id:'other',revision:2,state:'done',createdAt:'today',finishedAt:'now',parallelism:1,items:[{...item,name:'Other workspace',workspaceId:6}]}];
  const page=mount(OperationHistoryList,{props:{workspaceId:5},global});expect(page.findAll('article')).toHaveLength(1);expect(page.get('.operation-result-sha').text()).toBe('b'.repeat(40));expect(page.text()).not.toContain('Other workspace');
  await page.setProps({workspaceId:7});expect(page.findAll('article')).toHaveLength(0);expect(page.text()).toContain(useLanguageStore().t('noOperations'));page.unmount();
});
it('measures local reads and copies a sanitized report with diagnostic level',async()=>{
  const report={repositoryId:1,level:'detailed',measuredAt:'2026-12-08',measurements:[{name:'status',milliseconds:2}]};const api=vi.spyOn(OperationApiService.prototype,'benchmark').mockResolvedValue({success:true,result:report,errors:[],messages:[]});
  const copy=vi.fn().mockResolvedValue(undefined);vi.stubGlobal('navigator',{clipboard:{writeText:copy}});
  const page=mount(RepositoryBenchmark,{global});const selects=page.findAllComponents(Select);selects[0]!.vm.$emit('update:modelValue',1);selects[1]!.vm.$emit('update:modelValue','detailed');await flushPromises();
  await page.get('button').trigger('click');await flushPromises();expect(api).toHaveBeenCalledWith(1,0,'detailed',expect.any(AbortSignal));expect(page.get('pre').text()).toContain('milliseconds');
  await page.findAll('button')[1]!.trigger('click');await flushPromises();expect(copy).toHaveBeenCalledWith(JSON.stringify(report,null,2));expect(page.get('[role=status]').text()).toBe(useLanguageStore().t('opsReportCopied'));
  copy.mockRejectedValueOnce(new Error('clipboard'));await page.findAll('button')[1]!.trigger('click');await flushPromises();expect(page.find('[role=alert]').exists()).toBe(true);page.unmount();
});
it('handles failed or empty measurements and cancels a read without presenting a late report',async()=>{
  const api=vi.spyOn(OperationApiService.prototype,'benchmark').mockRejectedValueOnce(new ApiError('unavailable')).mockResolvedValueOnce({success:true,result:null,errors:[],messages:[]});
  const page=mount(RepositoryBenchmark,{global});page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue',1);await flushPromises();await page.get('button').trigger('click');await flushPromises();expect(page.get('[role=alert]').text()).toBe('unavailable');
  await page.get('button').trigger('click');await flushPromises();expect(page.get('[role=alert]').text()).toBe(useLanguageStore().t('networkError'));
  let resolve!:(value:Awaited<ReturnType<OperationApiService['benchmark']>>)=>void;api.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));await page.get('button').trigger('click');
  expect(page.get('button').attributes('disabled')).toBeDefined();await page.findAll('button')[1]!.trigger('click');expect(api.mock.calls[2]![3]?.aborted).toBe(true);
  resolve({success:true,result:{repositoryId:1,level:'summary',measuredAt:'today',measurements:[]},errors:[],messages:[]});await flushPromises();expect(page.find('pre').exists()).toBe(false);
  api.mockImplementationOnce(async(_r,_w,_l,signal)=>{await new Promise((_resolve,reject)=>signal?.addEventListener('abort',()=>reject(new DOMException('cancelled','AbortError'))));throw new Error();});await page.get('button').trigger('click');page.unmount();expect(api.mock.calls[3]![3]?.aborted).toBe(true);await flushPromises();
});
it('ignores duplicate measurement and stale copy commands while a read is pending',async()=>{
  const api=vi.spyOn(OperationApiService.prototype,'benchmark');const clipboard=vi.fn();vi.stubGlobal('navigator',{clipboard:{writeText:clipboard}});
  const page=mount(RepositoryBenchmark,{global});
  // Exercise late handlers as well as the disabled controls: neither may start work.
  const commands=page.vm as unknown as {measure:()=>Promise<void>;copy:()=>Promise<void>};
  await commands.measure();await commands.copy();expect(api).not.toHaveBeenCalled();expect(clipboard).not.toHaveBeenCalled();
  let resolve!:(value:Awaited<ReturnType<OperationApiService['benchmark']>>)=>void;
  api.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue',1);await flushPromises();
  await page.get('button').trigger('click');await commands.measure();await commands.copy();expect(api).toHaveBeenCalledOnce();expect(clipboard).not.toHaveBeenCalled();
  resolve({success:true,result:{repositoryId:1,level:'summary',measuredAt:'today',measurements:[]},errors:[],messages:[]});await flushPromises();
  expect(page.find('pre').exists()).toBe(true);expect(page.get('button').attributes('disabled')).toBeUndefined();page.unmount();
});
it('sends the selected repository and current language through the real benchmark domain service',async()=>{
  const report={repositoryId:2,level:'summary',measuredAt:'today',measurements:[{name:'status',milliseconds:1}]};
  const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:report,errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);
  const page=mount(RepositoryBenchmark,{global});page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue',2);useLanguageStore().setLanguage('en');await flushPromises();
  await page.get('button').trigger('click');await flushPromises();expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0]![0]).toBe('/api/Operations/Benchmark');expect(fetch.mock.calls[0]![1].headers['Accept-Language']).toBe('en');
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({repositoryId:2,workspaceId:0,level:'summary'});expect(page.get('pre').text()).toContain('milliseconds');page.unmount();
});
