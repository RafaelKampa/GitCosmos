import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import FileChangesList from './FileChangesList.vue';
import type { GitFileChange } from '../../../core/repositories/models/repository-changes.model';
import {useWorkspaceLayout} from '../../../core/preferences/workspace-layout.store';

let wrapper: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => wrapper?.unmount());
const file: GitFileChange = { path: 'folder/file.txt', originalPath: null, indexStatus: 'M', workTreeStatus: 'M', isUntracked: false, isConflicted: false, isSubmodule: false };
it('keeps Staged/Unstaged resizing scoped to the workspace repository panel',async()=>{
  wrapper=mount(FileChangesList,{props:{files:[file],selected:null,layoutKey:'workspace:5:repository:1'}});await wrapper.get('[role=separator]').trigger('keydown',{key:'Home'});expect(wrapper.attributes('style')).toContain('15%');expect(useWorkspaceLayout().get('workspace:5:repository:2:unstaged',50,15,85)).toBe(50);await wrapper.get('[role=separator]').trigger('keydown',{key:'End'});expect(wrapper.attributes('style')).toContain('85%');
});

it('separates both sides of a changed file, renames, untracked files and conflicts', async () => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: [file,
    { ...file, path: 'renamed', originalPath: 'original', indexStatus: 'R', workTreeStatus: '.' },
    { ...file, path: 'new', indexStatus: '.', workTreeStatus: '?', isUntracked: true },
    { ...file, path: 'conflict', indexStatus: 'U', workTreeStatus: 'U', isConflicted: true },
  ] } });
  const groups = wrapper.findAll('section');
  await wrapper.get('[role="separator"]').trigger('keydown', { key: 'ArrowDown' });
  expect(wrapper.attributes('style')).toContain('52%');
  expect(groups[0]!.get('.folder-icon').attributes('data-icon')).toBe('folder_open');
  expect(groups[0]!.get('.file-icon').attributes('data-icon')).toBe('description');
  expect(groups[0]!.findAll('.file-change')).toHaveLength(3);
  expect(groups[1]!.findAll('.file-change')).toHaveLength(2);
  expect(wrapper.text()).toContain('← original');
  await groups[1]!.get('.file-change').trigger('click');
  expect(wrapper.emitted('select')![0]).toEqual([{ path: file.path, area: 'staged' }]);
  await wrapper.setProps({ selected: { path: file.path, area: 'staged' } });
  expect(groups[1]!.get('.file-change').attributes('aria-pressed')).toBe('true');
  expect(groups[0]!.get('.file-change').attributes('aria-pressed')).toBe('false');
  await groups[0]!.get('.file-change').trigger('click');
  expect(wrapper.emitted('select')![1]).toEqual([{ path: file.path, area: 'working' }]);
  await wrapper.setProps({ selected: { path: 'other', area: 'working' } });
  expect(wrapper.findAll('button[aria-pressed="true"]')).toHaveLength(0);
});

it('explains empty groups', () => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: [] } });
  expect(wrapper.findAll('.empty-files')).toHaveLength(2);
  expect(wrapper.find('.file-change').exists()).toBe(false);
  expect(wrapper.findAll('.move-files').every(button => button.attributes('disabled') !== undefined)).toBe(true);
});

it.each(['AA', 'DD', 'AU', 'UA', 'DU', 'UD', 'UU'])('prioritizes the conflict badge for unmerged status %s', async status => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: [
    { ...file, indexStatus: status[0]!, workTreeStatus: status[1]!, isConflicted: true },
  ] } });
  const groups = wrapper.findAll('section');
  const badge = groups[0]!.get('.file-status');
  expect(badge.text()).toBe('U');
  expect(badge.attributes('aria-label')).toBe('Com conflitos');
  expect(badge.classes()).toContain('deleted');
  expect(groups[1]!.find('.file-change').exists()).toBe(false);
  expect(groups[0]!.get('.move-files').attributes('disabled')).toBeDefined();
  await groups[0]!.get('.file-change').trigger('click');
  expect(wrapper.emitted('select')![0]).toEqual([{ path: file.path, area: 'working' }]);
});

it('moves the selected file or the eligible group and allows collapsing folders', async () => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: [file, { ...file, path: 'folder/new.txt', indexStatus: '.', workTreeStatus: '?' }] } });
  const groups = wrapper.findAll('section');
  await groups[0]!.get('.move-files').trigger('click');
  expect(wrapper.emitted('move')![0]).toEqual([{ operation: 'stage', paths: ['folder/file.txt', 'folder/new.txt'] }]);
  await wrapper.setProps({ selected: { path: file.path, area: 'working' } });
  await groups[0]!.get('.move-files').trigger('click');
  expect(wrapper.emitted('move')![1]).toEqual([{ operation: 'stage', paths: [file.path] }]);
  await groups[1]!.get('.move-files').trigger('click');
  expect(wrapper.emitted('move')![2]).toEqual([{ operation: 'unstage', paths: [file.path] }]);
  await groups[0]!.get('.folder-toggle').trigger('click'); expect(groups[0]!.find('.file-change').exists()).toBe(false);
  expect(groups[0]!.get('.folder-icon').attributes('data-icon')).toBe('folder');
  await groups[0]!.get('.folder-toggle').trigger('click'); expect(groups[0]!.findAll('.file-change')).toHaveLength(2);
  await wrapper.setProps({ disabled: true }); expect(groups[0]!.get('.move-files').attributes('disabled')).toBeDefined();
});

it('distinguishes added, removed and modified files with semantic badges', () => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: [
    { ...file, path: 'added', indexStatus: 'A', workTreeStatus: '.' },
    { ...file, path: 'removed', indexStatus: '.', workTreeStatus: 'D' }, file,
  ] } });
  expect(wrapper.get('.file-status.added').text()).toBe('+');
  expect(wrapper.get('.file-status.deleted').text()).toBe('−');
  expect(wrapper.get('.file-status.modified').text()).toBe('M');
});

it('selects visible intervals with Shift, toggles individual files with Ctrl and expands only via the arrow', async () => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: ['folder/a', 'folder/b', 'folder/c', 'z'].map(path => ({ ...file, path })) } });
  const group = wrapper.findAll('section')[0]!;
  const files = () => group.findAll('.file-change');
  await files()[0]!.trigger('click'); await files()[2]!.trigger('click', { shiftKey: true }); await group.get('.move-files').trigger('click');
  expect(wrapper.emitted('move')!.at(-1)).toEqual([{ operation: 'stage', paths: ['folder/a', 'folder/b', 'folder/c'] }]);
  await files()[1]!.trigger('click', { ctrlKey: true }); await group.get('.move-files').trigger('click'); expect(wrapper.emitted('move')!.at(-1)).toEqual([{ operation: 'stage', paths: ['folder/a', 'folder/c'] }]);
  await group.get('.folder-select').trigger('click'); expect(files()).toHaveLength(4); await group.get('.move-files').trigger('click'); expect(wrapper.emitted('move')!.at(-1)).toEqual([{ operation: 'stage', paths: ['folder/a', 'folder/b', 'folder/c'] }]);
  await files()[1]!.trigger('click', { ctrlKey: true }); await group.get('.move-files').trigger('click'); expect(wrapper.emitted('move')!.at(-1)).toEqual([{ operation: 'stage', paths: ['folder/a', 'folder/c'] }]);
  await group.get('.folder-select').trigger('click'); await group.get('.folder-select').trigger('click', { ctrlKey: true }); expect(group.get('.move-files').attributes('disabled')).toBeDefined();
  await group.get('.folder-toggle').trigger('click'); expect(files()).toHaveLength(1); await group.get('.folder-toggle').trigger('click'); expect(files()).toHaveLength(4);
});

it('keeps a multi-selection on right click, selects an outside file and exposes keyboard menu and stage', async () => {
  wrapper = mount(FileChangesList, { props: { selected: null, files: ['a', 'b', 'c'].map(path => ({ ...file, path })) } }); const group = wrapper.findAll('section')[0]!; const files = group.findAll('.file-change');
  await files[0]!.trigger('click'); await files[1]!.trigger('click', { ctrlKey: true }); await files[0]!.trigger('contextmenu', { clientX: 30, clientY: 40 }); expect(wrapper.emitted('context')!.at(-1)).toEqual([expect.objectContaining({ paths: ['a', 'b'], x: 30, y: 40 })]);
  await files[2]!.trigger('contextmenu'); expect(wrapper.emitted('context')!.at(-1)).toEqual([expect.objectContaining({ paths: ['c'] })]);
  await files[2]!.trigger('keydown', { key: 'Enter' }); expect(wrapper.emitted('move')!.at(-1)).toEqual([{ operation: 'stage', paths: ['c'] }]);
  await files[2]!.trigger('keydown', { key: 'F10', shiftKey: true }); await files[2]!.trigger('keydown', { key: 'ContextMenu' }); await files[2]!.trigger('keydown', { key: 'x' });
  const count = wrapper.emitted('context')!.length; await wrapper.setProps({ disabled: true }); files[0]!.element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); files[0]!.element.dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(wrapper.emitted('context')!).toHaveLength(count);
});
