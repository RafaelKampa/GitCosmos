import { expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { useLoadingStore } from '../../core/loading/loading.store';
import { useLoadingScope } from './use-loading-scope';
it('transfers a scope between repositories and releases only its own token on unmount', () => {
  const pinia = createPinia(); setActivePinia(pinia); const store = useLoadingStore();
  const active = ref(false); const repositoryId = ref(1);
  const wrapper = mount(defineComponent({ setup() { useLoadingScope(() => active.value, { label: 'loadingOperation', mutation:true, repositoryId: () => repositoryId.value }); return () => null; } }), { global: { plugins: [pinia] } });
  const other = store.begin({ label: 'loadingOperation' }); active.value = true; expect(store.repositoryBusy(1)).toBe(true);
  repositoryId.value = 2; expect(store.repositoryBusy(1)).toBe(false); expect(store.repositoryBusy(2)).toBe(true);
  active.value = false; expect(store.operations.map(item => item.id)).toEqual([other]);
  active.value = true; wrapper.unmount(); expect(store.operations.map(item => item.id)).toEqual([other]);
});
it('supports an initially active global scope without a repository', () => {
  const pinia = createPinia(); setActivePinia(pinia); const store = useLoadingStore();
  const wrapper = mount(defineComponent({ setup() { useLoadingScope(() => true, { label: 'loadingStartup', blocking: true }); return () => null; } }), { global: { plugins: [pinia] } });
  expect(store.blocking).toBe(true); wrapper.unmount(); expect(store.blocking).toBe(false);
});
