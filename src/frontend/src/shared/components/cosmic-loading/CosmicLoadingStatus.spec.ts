import { expect, it } from 'vitest';
import { createPinia } from 'pinia';
import { mount } from '@vue/test-utils';
import Status from './CosmicLoadingStatus.vue';
it('uses planet status for dialog content and ring for compact regions, removing inactive indicators', async () => {
  const wrapper = mount(Status, { props: { active: true }, global: { plugins: [createPinia()] } });
  expect(wrapper.get('[role="status"]').attributes('aria-busy')).toBe('true'); expect(wrapper.find('svg').exists()).toBe(true);
  expect(wrapper.text()).toContain('Processando'); await wrapper.setProps({ compact: true, label: 'dashboardLoading' }); expect(wrapper.find('.cosmic-spinner-ring').exists()).toBe(true);
  await wrapper.setProps({ active: false }); expect(wrapper.find('[role="status"]').exists()).toBe(false); wrapper.unmount();
});
