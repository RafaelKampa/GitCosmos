import { beforeEach, afterEach, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { useAccountNotifications } from '../../../core/profiles/account-notifications.store';
import AccountConnectionMonitor from './AccountConnectionMonitor.vue';
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => page?.unmount());
it('renders connection failure and restoration notices without opening a blocking dialog', async () => {
  const store = useAccountNotifications(); page = mount(AccountConnectionMonitor, { global: { stubs: { CosmicButton: { props: ['label'], emits: ['click'], template: '<button @click="$emit(\'click\')">{{ label }}</button>' } } } });
  expect(page.find('aside').exists()).toBe(false); store.notices.push({ id: 1, name: 'Work', restored: false }); await page.vm.$nextTick(); expect(page.get('[role=status]').text()).toContain('Não foi possível validar');
  store.notices[0]!.restored = true; await page.vm.$nextTick(); expect(page.get('[role=status]').text()).toContain('restabelecida'); await page.get('button').trigger('click'); expect(store.notices).toEqual([]);
});
