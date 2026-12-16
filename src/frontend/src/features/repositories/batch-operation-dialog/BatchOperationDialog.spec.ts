import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import BatchOperationDialog from './BatchOperationDialog.vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { useBatchOperationStore } from '../../../core/repositories/batch-operation.store';
import { BatchOperationService } from '../../../core/repositories/batch-operation.service';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import PullOptions from '../../../shared/components/pull-options/PullOptions.vue';
import { useOperationStore } from '../../../core/operations/operation.store';
afterEach(() => vi.restoreAllMocks());
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
it('includes Pull options in the review while keeping each repository scoped to the workspace',async()=>{
 const batch=useBatchOperationStore(),review=vi.spyOn(batch,'review').mockResolvedValue();const view=mount(BatchOperationDialog,{props:{operation:'pull',workspaceId:5,repositories:[{id:1,name:'One'}],initialSelection:[1]},global:{plugins:[PrimeVue],stubs:{CosmicDialog:{template:'<section><slot/><slot name="footer"/></section>'}}}});
 try{const choices=view.getComponent(PullOptions);choices.vm.$emit('update:strategy','rebase');choices.vm.$emit('update:autoStash',true);await view.vm.$nextTick();await view.get('.batch-review').trigger('click');expect(review).toHaveBeenCalledWith([{id:1,name:'One',workspaceId:5}],'pull','',{pullStrategy:'rebase',autoStash:true});}finally{view.unmount();}
});
it.each(['pt-BR','en','es'] as const)('uses the repository count as the parallelism limit and warns only above one in %s',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);const batch=useBatchOperationStore();batch.parallelism=10;
 const repositories=Array.from({length:10},(_,index)=>({id:index+1,name:'Repo '+index}));
 const page=mount(BatchOperationDialog,{props:{operation:'fetch',workspaceId:5,repositories},global:{plugins:[PrimeVue],stubs:{CosmicDialog:{template:'<section><slot/><slot name="footer"/></section>'}}}});
 try{
  const select=page.getComponent(Select);expect(select.props('options')).toEqual([1,2,3,4,5,6,7,8,9,10]);expect(select.props('modelValue')).toBe(10);
  expect(page.get('.batch-parallelism-warning').text()).toBe(i18n.t('batchParallelismWarning'));
  await page.setProps({repositories:repositories.slice(0,2)});expect(batch.parallelism).toBe(2);expect(select.props('options')).toEqual([1,2]);
  select.vm.$emit('update:modelValue',1);await page.vm.$nextTick();expect(page.find('.batch-parallelism-warning').exists()).toBe(false);
  await page.setProps({repositories:[]});expect(select.props('options')).toEqual([1]);expect(batch.parallelism).toBe(1);
 }finally{page.unmount();}
});
it.each(['fetch','pull','push','checkout'] as const)('selects repositories for %s and never mutates before review and execution', async operation => {
  const view = mount(BatchOperationDialog, { props: { operation, repositories: [{id:1,name:'Repo',localPath:'C:/repo'}], initialSelection: [1] }, global: { plugins:[PrimeVue], stubs: { CosmicDialog: { props:['header'], template:'<section><h2>{{header}}</h2><slot/><slot name="footer"/></section>' } } } });
  expect(view.text()).toContain('sem rollback'); expect(view.get('.batch-review').attributes('disabled') !== undefined).toBe(operation === 'checkout'); expect(view.get<HTMLInputElement>('input[type=checkbox]').element.checked).toBe(true);
  await view.get('input[type=checkbox]').setValue(false); if (operation === 'checkout') await view.get('input:not([type=checkbox])').setValue('develop');
  expect(view.get('.batch-review').attributes('disabled')).toBeDefined();
  await view.findAll('button')[0]!.trigger('click'); expect(view.emitted('close')).toHaveLength(1);
  view.getComponent(CosmicDialog).vm.$emit('update:visible', false); expect(view.emitted('close')).toHaveLength(2); view.unmount();
  const empty = mount(BatchOperationDialog, { props: { operation, repositories: [] }, global: { plugins:[PrimeVue], stubs: { CosmicDialog: { template:'<section><slot/><slot name="footer"/></section>' } } } }); expect(empty.findAll('input[type=checkbox]')).toHaveLength(operation==='pull'?1:0); empty.unmount();
});

function render() { return mount(BatchOperationDialog, { props: { operation: 'fetch', workspaceId: 5, repositories: [{ id: 1, name: 'One', localPath: 'C:/one' }], initialSelection: [1] }, global: { plugins: [PrimeVue], stubs: { CosmicDialog: { props: ['header'], template: '<section><h2>{{header}}</h2><slot/><slot name="footer"/></section>' } } } }); }
it.each(['fetch', 'checkout'] as const)('shows the reviewed %s destination without inventing a remote branch', operation => {
  const batch = useBatchOperationStore(); batch.operation = operation; batch.phase = 'review'; batch.branch = 'feature';
  batch.rows = [{
    id: 1, workspaceId: 5, name: 'One', state: 'ready', message: '',
    request: { repositoryId: 1, workspaceId: 5, operation, name: operation === 'fetch' ? 'origin' : 'feature', newName: '', ...(operation === 'fetch' ? { remote: 'origin' } : {}) },
    plan: { operation, name: operation === 'fetch' ? 'origin' : 'feature', newName: '', sha: '', currentBranch: operation === 'fetch' ? '' : 'main', token: 'reviewed-token', commands: [] },
  }];
  const execute = vi.spyOn(BatchOperationService.prototype, 'execute').mockResolvedValue();
  const page = render();
  try {
    expect(page.get('.batch-results li').text()).toContain(operation === 'fetch' ? '— → origin' : 'main → feature');
    expect(page.find('details').exists()).toBe(false);
    expect(page.get('.batch-run').attributes('disabled')).toBeUndefined();
    expect(execute).not.toHaveBeenCalled();
  } finally { page.unmount(); }
});
it('shows reviewed branch, target and commands then executes explicitly and retains results after close', async () => {
  const prepare = vi.spyOn(BatchOperationService.prototype, 'prepare').mockResolvedValue({ state: 'ready', message: '', request: { repositoryId: 1, workspaceId: 5, operation: 'fetch', name: 'origin', remote: 'origin', remoteBranch: 'main', newName: '' }, plan: { operation: 'fetch', name: 'origin', newName: '', sha: '', currentBranch: 'main', token: 'token', commands: ['git fetch origin'] } });
  const operations=useOperationStore();
  const execute=vi.spyOn(operations,'submit').mockImplementation(async request=>{
    const snapshot={id:request.id,revision:2,state:'done' as const,createdAt:'2026-12-08T12:00:00Z',finishedAt:'2026-12-08T12:01:00Z',parallelism:1,items:[{position:1,repositoryId:1,workspaceId:5,name:'One',operation:'fetch',state:'success' as const,profile:'Machine',code:'',startedAt:'2026-12-08T12:00:01Z',finishedAt:'2026-12-08T12:01:00Z'}]};
    operations.merge(snapshot);return snapshot;
  });
  vi.spyOn(useRepositoryActions(), 'invalidate').mockResolvedValue();
  const page = render(); await page.get('.batch-review').trigger('click'); await flushPromises();
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(prepare).toHaveBeenCalledWith(expect.objectContaining({ id: 1, workspaceId: 5 }), 'fetch', '', expect.any(AbortSignal), undefined);
  expect(page.text()).toContain('git fetch origin'); expect(page.text()).toContain('main → origin/main'); expect(execute).not.toHaveBeenCalled();
  useLanguageStore().setLanguage('en'); await flushPromises(); expect(page.text()).toContain('Ready to execute');
  await page.get('.batch-run').trigger('click'); await flushPromises(); expect(execute).toHaveBeenCalledTimes(1); expect(page.text()).toContain('Completed');
  page.getComponent(CosmicDialog).vm.$emit('update:visible', false); expect(page.emitted('close')).toHaveLength(1); page.unmount();
  const reopened = render(); expect(reopened.text()).toContain('Completed'); await reopened.findAll('button').find(button => button.text().includes('New batch'))!.trigger('click'); expect(useBatchOperationStore().rows).toEqual([]); reopened.unmount();
});
it('discards a review and closes without executing or leaving results behind', async () => {
  const batch = useBatchOperationStore(); batch.phase = 'review'; batch.visible = true;
  batch.rows = [{ id: 1, workspaceId: 5, name: 'One', state: 'ready', message: '' }];
  const execute = vi.spyOn(BatchOperationService.prototype, 'execute').mockResolvedValue();
  const page = render();
  try {
    await page.get('.batch-discard').trigger('click');
    expect(page.emitted('close')).toHaveLength(1);
    expect(batch.rows).toEqual([]); expect(batch.phase).toBe('idle'); expect(batch.visible).toBe(false);
    expect(execute).not.toHaveBeenCalled();
  } finally { page.unmount(); }
});
it('shows in-progress, pause, errors and uncertain outcomes without allowing an automatic retry', async () => {
  const batch = useBatchOperationStore(); batch.operation = 'checkout'; batch.branch = 'feature'; batch.phase = 'running';
  batch.rows = [{ id: 1, workspaceId: 5, name: 'One', state: 'running', message: '' }, { id: 2, workspaceId: 5, name: 'Two', state: 'ready', message: '' }];
  const page = render(); expect(page.text()).toContain('feature'); expect(page.find('[data-state="running"] .cosmic-spinner').exists()).toBe(true);
  expect(page.find('.batch-discard').exists()).toBe(false);
  await page.findAll('button').find(button => button.text().includes('Parar após'))!.trigger('click'); expect(batch.stopRequested).toBe(true); expect(page.text()).toContain('Comandos concluídos');
  batch.phase = 'paused'; batch.rows[0]!.state = 'uncertain'; batch.rows[0]!.message = 'lost response'; await flushPromises();
  expect(page.text()).toContain('lost response'); expect(page.get('.batch-run').attributes('disabled')).toBeDefined();
  expect(page.find('.batch-discard').exists()).toBe(false);
  const acknowledge = vi.spyOn(batch, 'acknowledge').mockResolvedValue();
  await page.findAll('button').find(button => button.text().includes('Conferir estado'))!.trigger('click'); expect(acknowledge).toHaveBeenCalledWith(1);
  batch.rows[0]!.state = 'failed'; batch.rows[0]!.refreshing = true; await flushPromises(); expect(page.text()).toContain('Continuar pendentes'); expect(page.get('[data-state="failed"]').text()).toContain('Processando'); page.unmount();
});
it('allows execution of a valid repository while preserving a clean-repository review error',async()=>{
 const batch=useBatchOperationStore(),i18n=useLanguageStore();batch.phase='review';batch.rows=[{id:1,workspaceId:5,name:'Empty',state:'invalid',message:i18n.t('changesClean')},{id:2,workspaceId:5,name:'Ready',state:'ready',message:'',request:{repositoryId:2,workspaceId:5,operation:'fetch',name:'origin',newName:''},plan:{operation:'fetch',name:'origin',newName:'',sha:'',token:'reviewed'}}];
 const submit=vi.spyOn(useOperationStore(),'submit').mockResolvedValue({id:'queued',revision:1,state:'queued',createdAt:'now',finishedAt:null,parallelism:1,items:[]});const page=render();try{expect(page.get('[data-state=invalid]').text()).toContain(i18n.t('changesClean'));expect(page.get('.batch-partial-review').text()).toBe(i18n.t('batchPartialReview'));expect(page.get('.batch-run').attributes('disabled')).toBeUndefined();await page.get('.batch-run').trigger('click');await flushPromises();expect(submit).toHaveBeenCalledOnce();expect(submit.mock.calls[0]![0].items.map(item=>item.execution!.request.repositoryId)).toEqual([2]);}finally{page.unmount();}
});
