import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import CosmicButton from './CosmicButton.vue';
import { cosmicActionIconUrl } from './cosmic-action-icons';
it('replaces the native PrimeVue spinner, disables the action and restores its label and icon', async () => {
  const wrapper = mount(CosmicButton, { props: { loading: true }, attrs: { label: 'Save', icon: 'test-icon' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.get('button').attributes('disabled')).toBeDefined(); expect(wrapper.findAll('.cosmic-spinner-ring')).toHaveLength(1);
  expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(true); expect(wrapper.find('[data-pc-section="loadingicon"] svg').exists()).toBe(false);
  expect(wrapper.text()).toBe('Save'); await wrapper.setProps({ loading: false }); expect(wrapper.find('.cosmic-spinner').exists()).toBe(false); expect(wrapper.find('.test-icon').exists()).toBe(true); wrapper.unmount();
});
it('keeps secondary contrast and forwards content and attributes', () => {
  const wrapper = mount(CosmicButton, { props: { loading: true, severity: 'secondary' }, attrs: { 'aria-label': 'Refresh' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(false); expect(wrapper.attributes('aria-label')).toBe('Refresh'); wrapper.unmount();
  const content = mount(CosmicButton, { slots: { default: 'Custom action' }, global: { plugins: [PrimeVue] } }); expect(content.text()).toBe('Custom action'); content.unmount();
});
it.each(['primary', 'danger', 'secondary', 'success'])('preserves readable loading content on %s actions', severity => {
  const wrapper = mount(CosmicButton, { props: { loading: true, severity }, slots: { default: 'Action' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.findAll('.cosmic-spinner-ring')).toHaveLength(1); expect(wrapper.attributes('aria-busy')).toBe('true');
  expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(severity === 'primary' || severity === 'danger'); wrapper.unmount();
});

it.each([false, true])('restores the custom Cosmic artwork after loading (custom content=%s)', async customContent => {
  const wrapper = mount(CosmicButton, { props: { cosmicIcon: 'pull', loading: false }, attrs: { label: 'Clone' },
    ...(customContent ? { slots: { default: 'Clone' } } : {}), global: { plugins: [PrimeVue] } });
  expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('pull', 'white')); expect(wrapper.find('.cosmic-spinner').exists()).toBe(false);
  await wrapper.setProps({ loading: true }); expect(wrapper.find('img').exists()).toBe(false); expect(wrapper.findAll('.cosmic-spinner-ring')).toHaveLength(1);
  expect(wrapper.get('button').attributes('disabled')).toBeDefined();
  await wrapper.setProps({ loading: false }); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('pull', 'white')); expect(wrapper.find('.cosmic-spinner').exists()).toBe(false); expect(wrapper.text()).toBe('Clone'); wrapper.unmount();
});

it.each([false, true])('leaves no empty icon area when artwork is not supplied (custom content=%s)', customContent => {
  const wrapper = mount(CosmicButton, { attrs: { label: 'Action' }, ...(customContent ? { slots: { default: 'Action' } } : {}), global: { plugins: [PrimeVue] } });
  expect(wrapper.find('.cosmic-button-icon').exists()).toBe(false); expect(wrapper.find('img').exists()).toBe(false); expect(wrapper.text()).toBe('Action'); wrapper.unmount();
});

it('preserves an existing icon class in custom content', () => {
  const wrapper = mount(CosmicButton, { props: { icon: 'legacy-icon' }, slots: { default: 'Action' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.find('.legacy-icon').exists()).toBe(true); expect(wrapper.find('.cosmic-spinner').exists()).toBe(false); wrapper.unmount();
});

it.each(['secondary', 'success', 'info', 'warn', 'contrast'])('keeps %s semantic/neutral actions outside Nebula and uses the original colored artwork', async severity => {
  const wrapper = mount(CosmicButton, { props: { cosmicIcon: 'save', severity }, attrs: { label: 'Save' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.classes()).not.toContain('cosmic-button--primary'); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('save'));
  await wrapper.setProps({ loading: true }); expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(false); wrapper.unmount();
});

it.each(['text', 'outlined', 'link'] as const)('preserves the %s button variant without applying Nebula or white-on-neutral icons', async variant => {
  const wrapper = mount(CosmicButton, { props: { cosmicIcon: 'fetch', [variant]: true }, attrs: { label: 'Fetch' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.classes()).not.toContain('cosmic-button--primary'); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('fetch'));
  await wrapper.setProps({ loading: true }); expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(false);
  await wrapper.setProps({ loading: false, severity: 'danger' }); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('fetch')); wrapper.unmount();
});

it.each([undefined, 'primary', 'danger'])('uses white supplied artwork on filled %s actions and restores it after loading', async severity => {
  const wrapper = mount(CosmicButton, { props: { cosmicIcon: 'delete', severity }, attrs: { label: 'Action' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.classes().includes('cosmic-button--primary')).toBe(severity !== 'danger'); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('delete', 'white'));
  await wrapper.setProps({ loading: true }); expect(wrapper.find('img').exists()).toBe(false); expect(wrapper.findAll('.cosmic-spinner--on-primary')).toHaveLength(1);
  await wrapper.setProps({ loading: false }); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('delete', 'white')); wrapper.unmount();
});

it.each(['text', 'outlined', 'link'] as const)('supports the PrimeVue variant=%s API with neutral artwork', async variant => {
  const wrapper = mount(CosmicButton, { props: { variant, cosmicIcon: 'fetch' }, attrs: { label: 'Fetch' }, global: { plugins: [PrimeVue] } });
  expect(wrapper.classes()).not.toContain('cosmic-button--primary');
  expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl('fetch'));
  await wrapper.setProps({ loading: true }); expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(false);
  wrapper.unmount();
});
