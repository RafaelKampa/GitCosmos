import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import Status from './CosmicOperationStatus.vue';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { ExecutionApiService, type ExecutionStatus } from '../../../core/loading/execution-api.service';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
let wrapper: VueWrapper | undefined;
const ok = <T,>(result: T) => ({ success: true, result, errors: [], messages: [] });
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.useFakeTimers(); });
afterEach(() => { wrapper?.unmount(); wrapper = undefined; document.body.replaceChildren(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function setup(state: ExecutionStatus['state'] | null = 'running', repositoryId: number | null = 2) {
  const store = useLoadingStore(); const explorer = useExplorerStore();
  const get = vi.spyOn(ExecutionApiService.prototype, 'getStatus').mockImplementation(async id => ok(state ? { id, state } : null));
  const refresh = vi.spyOn(explorer, 'refreshRepository').mockResolvedValue(); const global = vi.spyOn(explorer, 'refresh').mockResolvedValue();
  wrapper = mount(Status, { attachTo: document.body }); const id = store.begin({ label: 'loadingOperation', repositoryId: repositoryId ?? undefined, mutation: true }); store.uncertain(id);
  return { store, explorer, get, refresh, global, id };
}
it.each(['completed','failed','cancelled'] as const)('keeps %s feedback through reconciliation and refreshes before releasing the receipt', async state => {
  const context = setup(state); let finish!: () => void; context.refresh.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
  await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(true); expect(document.body.textContent).toContain('interrompida');
  const calls = context.get.mock.calls.length; window.dispatchEvent(new Event('focus')); await flushPromises(); expect(context.get).toHaveBeenCalledTimes(calls);
  finish(); await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(false); expect(context.refresh).toHaveBeenCalledWith(2, true); expect(useExplorerPreferences().resourceVersions[2]).toBe(1);
  await vi.advanceTimersByTimeAsync(5000); expect(context.get).toHaveBeenCalledTimes(calls);
});
it('keeps actual running and disconnected operations for the next snapshot without retrying Git', async () => {
  const context = setup(); await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(true); expect(context.refresh).not.toHaveBeenCalled();
  context.get.mockRejectedValueOnce(new Error('offline')); window.dispatchEvent(new Event('online')); await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(true);
  context.get.mockImplementation(async id => ok({ id, state: 'completed' }));
  await vi.advanceTimersByTimeAsync(5000); await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(false);
});
it('revalidates an unknown receipt, releases loading and leaves an explicit dismissible notice', async () => {
  const context = setup(null, null); await flushPromises(); expect(context.global).toHaveBeenCalledOnce(); expect(context.store.operations).toEqual([]);
  expect(document.body.textContent).toContain('Não foi possível confirmar'); document.querySelector<HTMLButtonElement>('.cosmic-operation-status button')!.click(); await flushPromises(); expect(document.querySelector('.cosmic-operation-status')).toBeNull();
});
it('does not release loading after a failed repository refresh or a malformed status', async () => {
  const context = setup('completed'); context.explorer.error = 'Read failed'; await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(true);
  context.explorer.error = ''; context.get.mockResolvedValueOnce(ok({ id: 'wrong execution', state: 'completed' }));
  document.querySelector<HTMLButtonElement>('.cosmic-operation-status button')!.click(); await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(true);
  await vi.advanceTimersByTimeAsync(5000); await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(false);
});
it('preserves an unknown receipt when the global catalog cannot be reconciled', async () => {
  const context = setup(null, null); context.explorer.error = 'Offline'; await flushPromises(); expect(context.store.operations).toHaveLength(1);
  context.explorer.error = ''; window.dispatchEvent(new Event('focus')); await flushPromises(); expect(context.store.operations).toEqual([]);
});
it('cancels outstanding snapshot queries and removes event listeners on unmount', async () => {
  const context = setup(); let finish!: (value: ReturnType<typeof ok<ExecutionStatus | null>>) => void;
  context.get.mockReturnValue(new Promise(resolve => { finish = resolve; })); await flushPromises();
  const signal = context.get.mock.calls.at(-1)![1]!; wrapper!.unmount(); wrapper = undefined; expect(signal.aborted).toBe(true);
  finish(ok({ id: context.id, state: 'completed' })); await flushPromises(); expect(context.refresh).not.toHaveBeenCalled();
  const calls = context.get.mock.calls.length; window.dispatchEvent(new Event('online')); expect(context.get).toHaveBeenCalledTimes(calls);
});
it('resumes reconciliation when mounted with an existing uncertain receipt', async () => {
  const store = useLoadingStore(); const id = store.begin({ label: 'loadingOperation' }); store.uncertain(id);
  const get = vi.spyOn(ExecutionApiService.prototype, 'getStatus').mockResolvedValue(ok({ id, state: 'running' }));
  wrapper = mount(Status, { attachTo: document.body }); await flushPromises(); expect(get).toHaveBeenCalledOnce(); expect(store.operations).toHaveLength(1);
});
it('isolates reconciliation failures between simultaneous repository executions', async () => {
  const context = setup('completed');
  context.get.mockImplementation(async id => {
    if (id === context.id) throw new Error('first status failed');
    return ok({ id, state: 'completed' as const });
  });
  const other = context.store.begin({ label: 'loadingOperation', repositoryId: 3 }); context.store.uncertain(other);
  await flushPromises(); expect(context.store.repositoryBusy(2)).toBe(true); expect(context.store.repositoryBusy(3)).toBe(false); expect(context.refresh).toHaveBeenCalledWith(3, true);
});

it('queries actual execution HTTP status using the current language without replaying the mutation', async () => {
  const store = useLoadingStore(); const id = store.begin({ label: 'loadingOperation', repositoryId: 2 }); store.uncertain(id);
  const i18n = useLanguageStore(); i18n.setLanguage('es');
  const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ok({ id, state: 'running' })))); vi.stubGlobal('fetch', fetch);
  wrapper = mount(Status, { attachTo: document.body }); await flushPromises();
  expect(fetch).toHaveBeenCalledOnce(); expect(fetch).toHaveBeenLastCalledWith('/api/Execution/GetStatus?id=' + id, expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  expect(store.repositoryBusy(2)).toBe(true);
  i18n.setLanguage('en'); window.dispatchEvent(new Event('focus')); await flushPromises();
  expect(fetch).toHaveBeenCalledTimes(2); expect(fetch).toHaveBeenLastCalledWith('/api/Execution/GetStatus?id=' + id, expect.objectContaining({ headers: { 'Accept-Language': 'en' } }));
  expect(fetch.mock.calls.every(call => !call[1].method || call[1].method === 'GET')).toBe(true);
});
