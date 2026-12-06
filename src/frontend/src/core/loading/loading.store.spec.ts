import { beforeEach, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useLoadingStore } from './loading.store';
beforeEach(() => setActivePinia(createPinia()));
it('isolates overlapping page blockers and repository operations', () => {
  const store = useLoadingStore(); const first = store.begin({ label: 'loadingStartup', blocking: true });
  const second = store.begin({ label: 'dashboardLoading', blocking: true });
  const local = store.begin({ label: 'loadingOperation', repositoryId: 2 });
  expect(store.blocking).toBe(true); expect(store.repositoryBusy(2)).toBe(true); expect(store.repositoryBusy(3)).toBe(false);
  store.finish(first); expect(store.blocking).toBe(true); store.finish(second); expect(store.blocking).toBe(false);
  expect(store.repositoryBusy(2)).toBe(true); store.finish(local); expect(store.operations).toEqual([]);
});
it('keeps a lost execution visible without leaving a page blocked', () => {
  const store = useLoadingStore(); const id = store.begin({ label: 'loadingOperation', blocking: true, repositoryId: 4 }, 'receipt');
  store.begin({ label: 'changesLoading' }, id); expect(store.operations).toHaveLength(1);
  store.uncertain(id); store.uncertain('absent'); expect(store.blocking).toBe(false); expect(store.repositoryBusy(4)).toBe(true);
  store.finish('absent'); store.finish(id); expect(store.operations).toEqual([]);
});
