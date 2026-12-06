import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CosmicActionIndicator from './CosmicActionIndicator.vue';
import { cosmicActionIconUrl } from './cosmic-action-icons';
import type { CosmicActionIcon } from './cosmic-action-icons';

it.each(['commit', 'fetch', 'pull', 'push', 'merge', 'rebase', 'rebase-edit', 'branch', 'tags', 'remotes', 'submodules', 'stashes', 'console', 'search', 'orbit-planet'] as CosmicActionIcon[])(
  'replaces the approved %s artwork with one spinner and restores it in the same slot', async icon => {
    const wrapper = mount(CosmicActionIndicator, { props: { loading: false, icon } });
    expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl(icon));
    expect(wrapper.get('img').attributes()).toMatchObject({ alt: '', 'aria-hidden': 'true', draggable: 'false' });
    expect(wrapper.find('.cosmic-spinner').exists()).toBe(false); const slot = wrapper.element;
    await wrapper.setProps({ loading: true, onPrimary: true });
    expect(wrapper.element).toBe(slot); expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.findAll('.cosmic-spinner-ring')).toHaveLength(1); expect(wrapper.find('.cosmic-spinner--on-primary').exists()).toBe(true);
    await wrapper.setProps({ loading: false }); expect(wrapper.element).toBe(slot); expect(wrapper.get('img').attributes('src')).toBe(cosmicActionIconUrl(icon, 'white'));
    expect(wrapper.find('.cosmic-spinner').exists()).toBe(false); wrapper.unmount();
  });

it('does not reserve an empty space or substitute unrelated artwork when the action icon is unavailable', async () => {
  const wrapper = mount(CosmicActionIndicator, { props: { loading: false } });
  expect(wrapper.find('.cosmic-action-indicator').exists()).toBe(false);
  await wrapper.setProps({ loading: true }); expect(wrapper.findAll('.cosmic-spinner-ring')).toHaveLength(1); expect(wrapper.find('img').exists()).toBe(false);
  await wrapper.setProps({ loading: false }); expect(wrapper.find('.cosmic-action-indicator').exists()).toBe(false); wrapper.unmount();
});
