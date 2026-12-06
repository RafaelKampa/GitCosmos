import { expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { flushPromises } from '@vue/test-utils';
import { installLoadingNavigation } from './loading-navigation';
import { useLoadingStore } from './loading.store';
it('covers lazy navigation, releases failed navigations, and removes guards and owned tokens on disposal', async () => {
  setActivePinia(createPinia()); const store = useLoadingStore();
  let resolve!: (value: { template: string }) => void;
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }, { path: '/slow', component: () => new Promise(done => { resolve = done; }) }, { path: '/failed', component: () => Promise.reject(new Error('chunk failed')) }] });
  const dispose = installLoadingNavigation(router); await router.push('/'); await flushPromises(); expect(store.blocking).toBe(false);
  const pending = router.push('/slow'); await flushPromises(); expect(store.blocking).toBe(true);
  resolve({ template: '<div />' }); await pending; await flushPromises(); expect(store.blocking).toBe(false);
  await router.push('/failed').catch(() => undefined); await flushPromises(); expect(store.blocking).toBe(false);
  dispose(); await router.push('/'); expect(store.operations).toEqual([]);
});

it('releases pending navigation on app disposal without clearing another owner or recreating its finished token', async () => {
  setActivePinia(createPinia()); const store = useLoadingStore();
  let resolve!: (value: { template: string }) => void;
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/slow', component: () => new Promise(done => { resolve = done; }) },
  ] });
  const dispose = installLoadingNavigation(router); await router.push('/'); await flushPromises();
  const other = store.begin({ label: 'changesLoading', blocking: true });
  const stop = router.afterEach(to => { if (to.path === '/slow') dispose(); });
  const pending = router.push('/slow'); await flushPromises();
  expect(store.blockers).toHaveLength(2);
  resolve({ template: '<div />' }); await pending; await flushPromises();
  expect(store.operations.map(item => item.id)).toEqual([other]); expect(store.blocking).toBe(true);
  await router.push('/'); await flushPromises(); expect(store.operations.map(item => item.id)).toEqual([other]);
  stop(); store.finish(other);
});
