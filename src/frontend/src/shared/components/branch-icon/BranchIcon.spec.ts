import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import BranchIcon from './BranchIcon.vue';
import branchIconUrl from '../../assets/icons/actions/cosmic-violet/git-branch-cosmic-violet.svg';

it('uses the supplied SVG as a decorative icon and preserves caller classes', () => {
  const view = mount(BranchIcon, { attrs: { class: 'resource-icon' } });
  expect(view.get('img').attributes('src')).toBe(branchIconUrl);
  expect(view.attributes('alt')).toBe(''); expect(view.attributes('aria-hidden')).toBe('true'); expect(view.attributes('draggable')).toBe('false');
  expect(view.classes()).toContain('resource-icon'); view.unmount();
});
