import { onScopeDispose, watch } from 'vue';
import { useLoadingStore, type LoadingOperation } from '../../core/loading/loading.store';

// A scope owns only its token. Completing another request can never clear it.
export function useLoadingScope(active: () => boolean, options: Omit<LoadingOperation, 'id' | 'repositoryId'> & { repositoryId?: () => number }) {
  const loading = useLoadingStore(); let token: string | undefined;
  const stop = watch([active, () => options.repositoryId?.()], ([busy, repositoryId]) => {
    if (token) { loading.finish(token); token = undefined; }
    if (busy) token = loading.begin({ ...options, repositoryId });
  }, { immediate: true, flush: 'sync' });
  onScopeDispose(() => { stop(); if (token) loading.finish(token); });
}
