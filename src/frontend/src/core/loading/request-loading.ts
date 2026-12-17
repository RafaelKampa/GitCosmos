import { getActivePinia } from 'pinia';
import { useLoadingStore } from './loading.store';
import type { TranslationKey } from '../i18n/language.store';
import { ApiError } from '../api/api-error';

export function requestRepository(body?: BodyInit | null): number | undefined {
  if (typeof body !== 'string') return undefined;
  function find(value: unknown): number | undefined {
    if (!value || typeof value !== 'object') return undefined;
    const object = value as Record<string, unknown>;
    if (typeof object.repositoryId === 'number' && object.repositoryId > 0) return object.repositoryId;
    for (const child of Object.values(object)) { const id = find(child); if (id) return id; }
    return undefined;
  }
  try { return find(JSON.parse(body)); } catch { return undefined; }
}
export function requestLoading(path: string, init: RequestInit, translate: (key: TranslationKey) => string) {
  if (/^\/api\/RepositoryCatalog\/(GetExplorer|GetOverview|GetStatus)(?:\?|$)/.test(path)) return undefined;
  if (/\/RepositoryWatch\/GetUpdates|\/Execution\/GetStatus|\/GitAccount\/ConnectionStatus|^\/api\/Operations\/(List|Get|Start|Control)(?:\?|$)|^\/api\/GitHubLogin\/(Begin|Poll|Cancel)$/.test(path)) return undefined;
  const id = crypto.randomUUID(); const pinia = getActivePinia(); const store = pinia ? useLoadingStore(pinia) : undefined;
  const action = path.split('/').pop()?.split('?')[0] ?? '';
  const mutation = !!init.method && init.method !== 'GET' && !/^(Prepare|Preview|SelectFolder|Get|Test|Read|Benchmark)/i.test(action);
  const labels: Record<string, TranslationKey> = { CloneRepository: 'cloningRepository', Initialize: 'initializeRepository' };
  const queryId = Number(new URL(path, window.location.origin).searchParams.get('repositoryId'));
  const repositoryId = requestRepository(init.body) ?? (queryId > 0 ? queryId : undefined);
  // Keep only a fingerprint, never request bodies/paths/credentials in shared state.
  const fingerprint = Array.from(path + (typeof init.body === 'string' ? init.body : '')).reduce((value, char) => (Math.imul(value, 31) + char.charCodeAt(0)) | 0, 0);
  const requestKey = path.split('?')[0] + ':' + fingerprint;
  if (mutation && store?.operations.some(item => item.mutation && (repositoryId !== undefined && item.repositoryId === repositoryId || item.requestKey === requestKey))) throw new ApiError(translate('loadingConflict'));
  store?.begin({ label: labels[action] ?? 'loadingOperation', repositoryId, mutation, requestKey }, id);
  return { id, mutation, finish: () => store?.finish(id), uncertain: () => mutation ? store?.uncertain(id) : store?.finish(id) };
}
