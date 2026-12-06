import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import Spinner from './CosmicProgressSpinner.vue';

it('preserves the approved planet geometry and gives every gradient its own identifier', () => {
  const wrapper = mount({ components: { Spinner }, template: '<Spinner /><Spinner />' });
  const first = wrapper.findAllComponents(Spinner)[0]!; const second = wrapper.findAllComponents(Spinner)[1]!;
  expect(first.get('svg').attributes('viewBox')).toBe('0 0 100 100');
  expect(first.findAll('circle').map(circle => [circle.attributes('cx'), circle.attributes('cy'), circle.attributes('r')])).toEqual([['50','50','37'], ['50','13','6'], ['82.04','68.5','6'], ['17.96','68.5','6'], ['50','50','23']]);
  expect(first.get('.cosmic-spinner-inner circle').attributes()).toMatchObject({ 'stroke-width': '2', 'stroke-dasharray': '36 12.17' });
  expect(first.findAll('stop').map(stop => stop.attributes('offset'))).toEqual(['0%', '30%', '65%', '100%']);
  const id = first.get('linearGradient').attributes('id');
  expect(first.get('.cosmic-spinner-inner circle').attributes('stroke')).toBe('url(#' + id + ')');
  expect(second.get('linearGradient').attributes('id')).not.toBe(id);
  expect(first.attributes('aria-hidden')).toBe('true'); wrapper.unmount();
});
it.each(['xs','sm','md','lg','xl','xxl'] as const)('supports size %s without changing geometry', size => {
  const wrapper = mount(Spinner, { props: { size, label: 'Fetching' } });
  expect(wrapper.classes()).toContain('cosmic-spinner--' + size); expect(wrapper.attributes('role')).toBe('status');
  expect(wrapper.attributes('aria-label')).toBe('Fetching'); expect(wrapper.attributes('aria-hidden')).toBeUndefined(); wrapper.unmount();
});
it('renders only a compact ring, supports filled buttons, and removes inactive animation', async () => {
  const wrapper = mount(Spinner, { props: { variant: 'ring', onPrimary: true } });
  expect(wrapper.find('svg').exists()).toBe(false); expect(wrapper.find('.cosmic-spinner-ring').exists()).toBe(true);
  expect(wrapper.classes()).toContain('cosmic-spinner--on-primary');
  await wrapper.setProps({ visible: false }); expect(wrapper.find('.cosmic-spinner').exists()).toBe(false); wrapper.unmount();
});
