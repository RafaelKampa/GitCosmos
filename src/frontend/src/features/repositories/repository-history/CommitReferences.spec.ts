import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import { beforeEach, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CommitReferences from './CommitReferences.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import branchIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-branch-cosmic-violet.svg';
import remoteIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-remotes-cosmic-violet.svg';
import tagIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-tags-cosmic-violet.svg';
import stashIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-stashes-cosmic-violet.svg';
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });

it('renders a stash pill with its native ordinal and stash icon', () => {
  const view = mount(CommitReferences, { props: { value: 'stash@{1}' } });
  expect(view.get('.reference-pill.stash').text()).toBe('stash@{1}'); expect(view.get('.stash .stash-icon').attributes('src')).toBe(stashIcon); view.unmount();
});

it('renders typed pills and current-branch markers with the complete reference in their tooltip', async () => {
  const view = mount(CommitReferences, { props: { value: 'HEAD -> refs/heads/main, refs/remotes/origin/main, tag: refs/tags/v1, HEAD' } });
  expect(view.findAll('.reference-pill')).toHaveLength(4);
  expect(view.get('.branch.current').text()).toBe('main');
  expect(view.get('.branch.current .branch-icon').attributes('src')).toBe(branchIcon);
  expect(view.get('.branch.current .current-mark').attributes('data-icon')).toBe('check');
  expect(view.get('.remote .remote-icon').attributes('src')).toBe(remoteIcon);
  expect(view.get('.tag .tag-icon').attributes('src')).toBe(tagIcon);
  expect(view.get('.remote').text()).toBe('origin/main');
  expect(view.get('.tag').text()).toBe('v1');
  expect(view.get('.head').text()).toBe('HEAD');
  expect(view.find('.head .branch-icon').exists()).toBe(true);
  expect(view.get('.remote').attributes('title')).toBe('Branch remota: refs/remotes/origin/main');
  useLanguageStore().setLanguage('en'); await view.vm.$nextTick();
  expect(view.get('.remote').attributes('title')).toBe('Remote branch: refs/remotes/origin/main');
  await view.setProps({ value: '' }); expect(view.find('.reference-pill').exists()).toBe(false);
  view.unmount();
});

it('supports compact labels and display-only spaces while hiding tags explicitly',async()=>{
 const settings=useApplicationSettings();settings.set('compactRefs',true);settings.set('branchSpaces',true);const view=mount(CommitReferences,{props:{value:'refs/heads/feature_one, tag: refs/tags/v1',hideTags:true}});
 try{expect(view.get('.commit-refs').classes()).toContain('compact');expect(view.get('.reference-pill').text()).toBe('feature one');expect(view.find('.tag').exists()).toBe(false);await view.setProps({hideTags:false});expect(view.find('.tag').exists()).toBe(true);}finally{view.unmount();}
});