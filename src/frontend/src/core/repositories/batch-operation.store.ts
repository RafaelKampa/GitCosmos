import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { BatchOperationService, type BatchOperation, type BatchRepository, type BatchRow } from './batch-operation.service';
import { RepositoryBranchApiService } from './repository-branch-api.service';
import { useLanguageStore } from '../i18n/language.store';
import { useLoadingStore } from '../loading/loading.store';
import { useRepositoryActions } from './repository-actions.store';
import { ApiError } from '../api/api-error';
import { useExplorerStore } from '../catalog/explorer.store';

export const useBatchOperationStore = defineStore('batch-operations', () => {
  const i18n = useLanguageStore(); const loading = useLoadingStore(); const actions = useRepositoryActions();
  const explorer = useExplorerStore();
  const service = new BatchOperationService(new RepositoryBranchApiService(() => i18n.language, i18n.t), i18n.t);
  const rows = ref<BatchRow[]>([]); const operation = ref<BatchOperation>('fetch'); const branch = ref('');
  const phase = ref<'idle' | 'reviewing' | 'review' | 'running' | 'paused' | 'done'>('idle');
  const visible = ref(false); const stopRequested = ref(false);
  const busy = computed(() => phase.value === 'reviewing' || phase.value === 'running');
  const ready = computed(() => rows.value.filter(row => row.state === 'ready'));
  const completed = computed(() => rows.value.filter(row => ['success', 'skipped', 'failed', 'invalid', 'uncertain'].includes(row.state)).length);
  function message(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('branchError'); }
  function blocked(row: BatchRepository) { return actions.busy[row.id] || loading.repositoryBusy(row.id); }
  async function refresh(id: number) {
    await actions.invalidate(id);
    // Catalog refresh reports read failures in its store instead of rejecting.
    if (explorer.error) throw new ApiError(explorer.error);
  }
  async function review(repositories: readonly BatchRepository[], kind: BatchOperation, target: string) {
    if (busy.value || rows.value.some(row => row.state === 'uncertain')) return;
    const ids = new Set<number>();
    rows.value = repositories.filter(repo => { if (ids.has(repo.id)) return false; ids.add(repo.id); return true; }).map(repo => ({ ...repo, state: 'pending', message: '' }));
    operation.value = kind; branch.value = target.trim(); visible.value = true; stopRequested.value = false; phase.value = 'reviewing';
    const token = loading.begin({ label: 'batchReviewing' });
    try {
      for (const row of rows.value) {
        if (stopRequested.value) break;
        row.state = 'reviewing';
        try {
          if (blocked(row)) throw new ApiError(i18n.t('loadingConflict'));
          Object.assign(row, await service.prepare(row, kind, branch.value, new AbortController().signal));
        } catch (cause) { row.state = 'invalid'; row.message = message(cause); }
      }
    } finally { phase.value = 'review'; loading.finish(token); }
  }
  // The store owns the sequence, so navigation/unmount never silently restarts it.
  async function run() {
    if (busy.value || !ready.value.length || rows.value.some(row => row.state === 'uncertain')) return;
    phase.value = 'running'; stopRequested.value = false;
    try {
      for (const row of rows.value) {
        if (row.state !== 'ready') continue;
        if (blocked(row)) { row.state = 'failed'; row.message = i18n.t('loadingConflict'); break; }
        row.state = 'running'; row.message = '';
        const token = loading.begin({ repositoryId: row.id, label: 'loadingOperation' });
        try {
          await service.execute(row, new AbortController().signal);
          row.state = 'success';
        } catch (cause) {
          row.state = loading.operations.some(item => item.repositoryId === row.id && item.mutation && item.uncertain) ? 'uncertain' : 'failed';
          row.message = message(cause); stopRequested.value = true;
        } finally {
          // Keep the indicator through reconciliation; never replace a confirmed
          // mutation result with a refresh failure or rerun it automatically.
          row.refreshing = true;
          try { await refresh(row.id); row.refreshed = true; }
          catch (cause) { row.refreshed = false; row.message = [row.message, i18n.t('batchRefreshFailed'), message(cause)].filter(Boolean).join(' '); stopRequested.value = true; }
          row.refreshing = false; loading.finish(token);
        }
        if (stopRequested.value) break;
      }
    } finally { phase.value = ready.value.length ? 'paused' : 'done'; }
  }
  function stop() { stopRequested.value = true; }
  function hasUnconfirmed(id: number) { return loading.operations.some(item => item.repositoryId === id && item.mutation); }
  async function acknowledge(id: number) {
    const row = rows.value.find(item => item.id === id);
    if (!row || row.state !== 'uncertain' || hasUnconfirmed(id) || busy.value) return;
    const token = loading.begin({ repositoryId: id, label: 'loadingOperation' });
    try { await refresh(id); row.state = 'failed'; row.message = i18n.t('loadingUnknown'); }
    catch (cause) { row.message = message(cause); }
    finally { loading.finish(token); }
  }
  function reset() { if (busy.value) return; rows.value = []; phase.value = 'idle'; visible.value = false; }
  return { rows, operation, branch, phase, visible, busy, ready, completed, stopRequested, review, run, stop, reset, acknowledge, hasUnconfirmed };
});
