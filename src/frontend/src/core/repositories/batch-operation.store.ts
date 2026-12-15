import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { BatchOperationService, type BatchOperation, type BatchRepository, type BatchRow, type BatchPullOptions } from './batch-operation.service';
import { RepositoryBranchApiService } from './repository-branch-api.service';
import { useLanguageStore } from '../i18n/language.store';
import { useLoadingStore } from '../loading/loading.store';
import { useRepositoryActions } from './repository-actions.store';
import { ApiError } from '../api/api-error';
import { useOperationStore } from '../operations/operation.store';
import { useExplorerPreferences } from '../preferences/explorer-preferences.store';
import { useExplorerStore } from '../catalog/explorer.store';

export const useBatchOperationStore = defineStore('batch-operations', () => {
  const i18n = useLanguageStore(); const loading = useLoadingStore(); const actions = useRepositoryActions();
  const explorer = useExplorerStore(); const operations=useOperationStore();const preferences=useExplorerPreferences();const executionId=ref('');const parallelism=ref(1);
  const service = new BatchOperationService(new RepositoryBranchApiService(() => i18n.language, i18n.t), i18n.t);
  const rows = ref<BatchRow[]>([]); const operation = ref<BatchOperation>('fetch'); const branch = ref('');
  const phase = ref<'idle' | 'reviewing' | 'review' | 'running' | 'paused' | 'done'>('idle');
  const visible = ref(false); const stopRequested = ref(false);
  const busy = computed(() => phase.value === 'reviewing' || phase.value === 'running');
  const ready = computed(() => rows.value.filter(row => row.state === 'ready'));
  const completed = computed(() => rows.value.filter(row => ['success', 'skipped', 'failed', 'invalid', 'uncertain','cancelled'].includes(row.state)).length);
  function message(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
  function blocked(row: BatchRepository) { return actions.busy[row.id] || loading.repositoryBusy(row.id); }
  async function refresh(id: number) {
    await actions.invalidate(id);
    // Catalog refresh reports read failures in its store instead of rejecting.
    if (explorer.error) throw new ApiError(explorer.error);
  }
  async function review(repositories: readonly BatchRepository[], kind: BatchOperation, target: string, pullOptions?:BatchPullOptions) {
    if (busy.value || rows.value.some(row => row.state === 'uncertain')) return;
    const ids = new Set<number>();
    executionId.value='';rows.value = repositories.filter(repo => { if (ids.has(repo.id)) return false; ids.add(repo.id); return true; }).map(repo => ({ ...repo, state: 'pending', message: '' }));
    operation.value = kind; branch.value = target.trim(); visible.value = true; stopRequested.value = false; phase.value = 'reviewing';
    const token = loading.begin({ label: 'batchReviewing' });
    const pending = rows.value;
    let next = 0;
    async function reviewNext() {
      while (next < pending.length && !stopRequested.value) {
        const row = pending[next++]!;
        row.state = 'reviewing';
        try {
          if (blocked(row)) throw new ApiError(i18n.t('loadingConflict'));
          Object.assign(row, await service.prepare(row, kind, branch.value, new AbortController().signal, pullOptions));
        } catch (cause) { row.state = 'invalid'; row.message = message(cause); }
      }
    }
    try {
      await Promise.all(Array.from({length:Math.min(parallelism.value,pending.length)},reviewNext));
    } finally { phase.value = 'review'; loading.finish(token); }
  }
  watch(()=>operations.executions,()=>{
    const current=operations.executions.find(item=>item.id===executionId.value);if(!current)return;
    for(const item of current.items){const row=rows.value.find(value=>value.id===item.repositoryId);if(!row)continue;row.state=item.state==='queued'?'ready':item.state;row.message=item.state==='cancelled'?i18n.t('opsCancelled'):item.code?i18n.t(item.code==='authentication'?'opsAuthentication':item.code==='review'?'opsReview':item.code==='cancelled'?'opsCancelled':'opsUnknown'):'';}
    stopRequested.value=current.state==='stopping';phase.value=current.state==='paused'?'paused':current.finishedAt?'done':'running';
  },{flush:'sync'});
  async function run() {
    if(busy.value||!ready.value.length||rows.value.some(row=>row.state==='uncertain'))return;
    phase.value='running';stopRequested.value=false;preferences.operationsOpen=true;
    if(executionId.value){await operations.control(executionId.value,'continue');const current=operations.executions.find(item=>item.id===executionId.value);if(current?.state==='paused')phase.value='paused';return;}
    executionId.value=crypto.randomUUID();
    try{
      await operations.submit({id:executionId.value,parallelism:parallelism.value,items:ready.value.map(row=>({execution:{request:row.request!,token:row.plan!.token},profileId:row.profileId??null}))});
    }catch(cause){
      for(const row of ready.value){row.state='uncertain';row.message=message(cause)+' '+i18n.t('opsUnknown');}
      phase.value='done';
      await operations.refresh();
    }
  }
  function stop() {stopRequested.value=true;if(executionId.value)void operations.control(executionId.value,'stop');}
  function hasUnconfirmed(id: number) { return loading.operations.some(item => item.repositoryId === id && item.mutation); }
  async function acknowledge(id: number) {
    const row = rows.value.find(item => item.id === id);
    if (!row || row.state !== 'uncertain' || hasUnconfirmed(id) || busy.value) return;
    const token = loading.begin({ repositoryId: id, label: 'loadingOperation' });
    try { await refresh(id); row.state = 'failed'; row.message = i18n.t('loadingUnknown'); }
    catch (cause) { row.message = message(cause); }
    finally { loading.finish(token); }
  }
  function reset() { if (busy.value) return; executionId.value='';rows.value = []; phase.value = 'idle'; visible.value = false; }
  return { rows, operation, branch, executionId,parallelism, phase, visible, busy, ready, completed, stopRequested, review, run, stop, reset, acknowledge, hasUnconfirmed };
});
