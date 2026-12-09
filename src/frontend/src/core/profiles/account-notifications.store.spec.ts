import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { useAccountNotifications } from './account-notifications.store';
import { GitAccountApiService, type GitAccount } from './git-account-api.service';
import { requestLoading } from '../loading/request-loading';
const account: GitAccount = { id: 1, name: 'A', username: 'user', provider: 'github', serverUrl: 'https://github.com', connected: true, revision: 'r' };
let store: ReturnType<typeof useAccountNotifications> | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible'); });
afterEach(() => { store?.stop(); store = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
it('is opt-in and reports only health transitions without running Git or reloading repository state', async () => {
  const check = vi.spyOn(GitAccountApiService.prototype, 'connectionStatus').mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ success: true, result: true, errors: [], messages: [] });
  store = useAccountNotifications(); await store.checkNow(); expect(check).not.toHaveBeenCalled(); store.toggle(account, true); await nextTick();
  await store.checkNow(); expect(store.notices).toEqual([{ id: 1, name: 'A', restored: false }]); await store.checkNow(); expect(store.notices).toHaveLength(1);
  await store.checkNow(); expect(store.notices).toEqual([{ id: 1, name: 'A', restored: true }]); store.dismiss(1); expect(store.notices).toEqual([]);
  store.toggle(account, false); expect(store.enabled(1)).toBe(false); await nextTick(); expect(JSON.parse(localStorage.getItem('gitcosmos.accountNotifications')!).targets).toEqual([]);
  expect(requestLoading('/api/GitAccount/ConnectionStatus?id=1', {}, () => 'label')).toBeUndefined();
});
it('schedules sequential checks only when enabled and visible and stops on disposal', async () => {
  vi.useFakeTimers(); const check = vi.spyOn(GitAccountApiService.prototype, 'connectionStatus').mockResolvedValue({ success: true, result: true, errors: [], messages: [] });
  store = useAccountNotifications(); store.toggle(account, true); store.minutes = 5; await nextTick(); store.start();
  await vi.advanceTimersByTimeAsync(5 * 60_000); expect(check).toHaveBeenCalledTimes(1); expect(store.notices).toEqual([]);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); await vi.advanceTimersByTimeAsync(5 * 60_000); expect(check).toHaveBeenCalledTimes(1);
  store.stop(); await vi.advanceTimersByTimeAsync(60 * 60_000); expect(check).toHaveBeenCalledTimes(1);
});
it.each(['bad JSON', 'null', '{"targets":[null,{}, {"id":-1,"name":"bad"}],"minutes":1}'])('rejects corrupt browser preferences %s', saved => {
  localStorage.setItem('gitcosmos.accountNotifications', saved); store = useAccountNotifications(); expect(store.targets).toEqual([]); expect(store.minutes).toBe(15);
});
it('restores non-secret preferences and cancels stale checks when configuration changes', async () => {
  localStorage.setItem('gitcosmos.accountNotifications', JSON.stringify({ targets: [{ id: 1, name: 'A' }], minutes: 60 }));
  const check = vi.spyOn(GitAccountApiService.prototype, 'connectionStatus').mockReturnValue(new Promise(() => {})); store = useAccountNotifications(); store.start();
  void store.checkNow(); const signal = check.mock.calls[0]![1]!; await store.checkNow(); expect(check).toHaveBeenCalledTimes(1);
  store.minutes = 15; await nextTick(); expect(signal.aborted).toBe(true); expect(store.minutes).toBe(15);
});
it('keeps session choices when browser storage is unavailable', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  store = useAccountNotifications(); store.toggle(account, true); await nextTick(); expect(store.enabled(1)).toBe(true);
});
it('queries the account health through the real localized HTTP transport', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, result: true, errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch);
  store = useAccountNotifications(); store.toggle(account, true); await nextTick(); await store.checkNow();
  expect(fetch).toHaveBeenCalledWith('/api/GitAccount/ConnectionStatus?id=1', expect.objectContaining({ headers: expect.objectContaining({ 'Accept-Language': 'pt-BR' }) })); expect(store.notices).toEqual([]);
});
it('ignores checks for deselected accounts and stops before the next target on cancellation', async () => {
  let finish!: (value: Awaited<ReturnType<GitAccountApiService['connectionStatus']>>) => void;
  const check = vi.spyOn(GitAccountApiService.prototype, 'connectionStatus').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  store = useAccountNotifications(); store.toggle(account, true); store.toggle({ ...account, id: 2 }, true); await nextTick();
  let pending = store.checkNow(); store.toggle(account, false); await nextTick(); finish({ success: true, result: false, errors: [], messages: [] }); await flushPromises();
  finish({ success: true, result: true, errors: [], messages: [] }); await pending; expect(store.notices).toEqual([]);
  store.toggle(account, true); await nextTick(); pending = store.checkNow(); store.stop(); finish({ success: true, result: false, errors: [], messages: [] }); await pending; expect(check).toHaveBeenCalledTimes(3); expect(store.notices).toEqual([]);
});
