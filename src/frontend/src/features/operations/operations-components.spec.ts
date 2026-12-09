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
  await flushPromises();expect(page.findAll('article')).toHaveLength(5);expect(page.get('[role=alert]').text()).toBe('read failed');expect(page.findAll('progress')[4]!.attributes('value')).toBe('1');expect(control).not.toHaveBeenCalled();
  for(const label of [t('opsStop'),t('opsCancel'),t('batchContinue'),t('workspaceRefresh'),t('opsMore')]){
    await page.findAll('button').find(button=>button.text()===label)!.trigger('click');
  }
  expect(control.mock.calls).toEqual([['0','stop'],['0','cancel'],['2','continue']]);expect(refresh).toHaveBeenCalledOnce();expect(more).toHaveBeenCalledOnce();page.unmount();
});
it('measures local reads and copies a sanitized report with diagnostic level',async()=>{
  const report={repositoryId:1,level:'detailed',measuredAt:'2026-12-08',measurements:[{name:'status',milliseconds:2}]};const api=vi.spyOn(OperationApiService.prototype,'benchmark').mockResolvedValue({success:true,result:report,errors:[],messages:[]});
  const copy=vi.fn().mockResolvedValue(undefined);vi.stubGlobal('navigator',{clipboard:{writeText:copy}});
  const page=mount(RepositoryBenchmark,{global});const selects=page.findAllComponents(Select);selects[0]!.vm.$emit('update:modelValue',1);selects[1]!.vm.$emit('update:modelValue','detailed');await flushPromises();
  await page.get('button').trigger('click');await flushPromises();expect(api).toHaveBeenCalledWith(1,0,'detailed',expect.any(AbortSignal));expect(page.get('pre').text()).toContain('milliseconds');
  await page.findAll('button')[1]!.trigger('click');await flushPromises();expect(copy).toHaveBeenCalledWith(JSON.stringify(report,null,2));expect(page.get('[role=status]').text()).toBe(useLanguageStore().t('accountCopied'));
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
