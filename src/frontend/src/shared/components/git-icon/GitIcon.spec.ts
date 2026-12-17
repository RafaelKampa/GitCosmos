import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import GitIcon from './GitIcon.vue';
import branch from '../../assets/icons/actions/cosmic-violet/git-branch-cosmic-violet.svg';
import advanced from '../../assets/icons/actions/cosmic-violet/git-advanced-actions-cosmic-violet.svg';
import remote from '../../assets/icons/actions/cosmic-violet/git-remotes-cosmic-violet.svg';
import tag from '../../assets/icons/actions/cosmic-violet/git-tags-cosmic-violet.svg';
import stash from '../../assets/icons/actions/cosmic-violet/git-stashes-cosmic-violet.svg';
import submodule from '../../assets/icons/actions/cosmic-violet/git-submodules-cosmic-violet.svg';
import fetch from '../../assets/icons/actions/cosmic-violet/git-fetch-cosmic-violet.svg';
import pull from '../../assets/icons/actions/cosmic-violet/git-pull-cosmic-violet.svg';
import push from '../../assets/icons/actions/cosmic-violet/git-push-cosmic-violet.svg';
import console from '../../assets/icons/actions/cosmic-violet/git-console-cosmic-violet.svg';

it.each([
  { kind: 'advanced', src: advanced },
  { kind: 'branch', src: branch }, { kind: 'remote', src: remote }, { kind: 'tag', src: tag },
  { kind: 'stash', src: stash }, { kind: 'submodule', src: submodule },
  { kind: 'fetch', src: fetch }, { kind: 'pull', src: pull }, { kind: 'push', src: push }, { kind: 'console', src: console },
] as const)('uses the supplied $kind asset without assuming a filename URL', ({ kind, src }) => {
  const view = mount(GitIcon, { props: { kind }, attrs: { class: 'resource-icon' } });
  expect(view.attributes('src')).toBe(src); expect(view.attributes('data-git-icon')).toBe(kind);
  expect(view.classes()).toContain(kind + '-icon'); expect(view.classes()).toContain('resource-icon');
  expect(view.attributes('alt')).toBe(''); expect(view.attributes('aria-hidden')).toBe('true'); expect(view.attributes('draggable')).toBe('false');
  view.unmount();
});

it('updates the image when the resource changes', async () => {
  const view = mount(GitIcon, { props: { kind: 'branch' } });
  await view.setProps({ kind: 'tag' }); expect(view.attributes('src')).toBe(tag); expect(view.classes()).not.toContain('branch-icon');
  view.unmount();
});
