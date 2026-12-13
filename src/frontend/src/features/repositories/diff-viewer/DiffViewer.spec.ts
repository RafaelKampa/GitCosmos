import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import DiffViewer from './DiffViewer.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import type { FileDiff } from '../../../core/repositories/models/repository-changes.model';

let wrapper: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => wrapper?.unmount());

it('renders additions and deletions as escaped text with line numbers', async () => {
  wrapper = mount(DiffViewer, { props: { diff: { path: 'file', area: 'working', kind: 'text', patch: '@@ -1 +1 @@\n-old\n+<img src=x onerror=alert(1)>\n' } } });
  expect(wrapper.findAll('.diff-line')).toHaveLength(2);
  expect(wrapper.get('.addition code').text()).toContain('<img src=x');
  expect(wrapper.get('.addition code').text()).not.toMatch(/^\+/);
  expect(wrapper.find('img').exists()).toBe(false);
  expect(wrapper.get('.deletion .line-number').text()).toBe('1');
  expect(wrapper.get('.diff-viewer').attributes('tabindex')).toBe('0');
  await wrapper.setProps({ diff: { path: 'other', area: 'staged', kind: 'text', patch: '+updated' } });
  expect(wrapper.text()).toContain('updated'); expect(wrapper.text()).not.toContain('+updated');
});

it('hides patch metadata and hunk headers while preserving file code and original line numbers', () => {
  wrapper = mount(DiffViewer, { props: { diff: { path: 'file.cs', area: 'working', kind: 'text', patch: 'diff --git a/file.cs b/file.cs\nindex abc..def 100644\n--- a/file.cs\n+++ b/file.cs\n@@ -10,2 +20,2 @@ method\n context\n--- code removed\n+++ code added\n\\ No newline at end of file\n' } } });
  expect(wrapper.findAll('.diff-line')).toHaveLength(3);
  expect(wrapper.text()).not.toContain('diff --git'); expect(wrapper.text()).not.toContain('index abc');
  expect(wrapper.text()).not.toContain('a/file.cs'); expect(wrapper.text()).not.toContain('b/file.cs');
  expect(wrapper.text()).not.toContain('@@'); expect(wrapper.text()).not.toContain('No newline');
  expect(wrapper.get('.context code').text()).toBe('context');
  expect(wrapper.get('.deletion code').text()).toBe('-- code removed');
  expect(wrapper.get('.addition code').text()).toBe('++ code added');
  expect(wrapper.get('.context .line-number').text()).toBe('10');
  expect(wrapper.get('.addition .line-number:last-of-type').text()).toBe('21');
});

it('removes diff markers, keeps added and removed row backgrounds, and highlights code syntax', () => {
  wrapper = mount(DiffViewer, { props: { diff: { path: 'Example.cs', area: 'working', kind: 'text', patch: '@@ -1 +1 @@\n-public class Legacy { }\n+public class Cosmic { return "ready"; }' } } });
  const removed = wrapper.get('.deletion'); const added = wrapper.get('.addition');
  expect(removed.classes()).toContain('deletion'); expect(added.classes()).toContain('addition');
  expect(removed.get('code').text()).toBe('public class Legacy { }');
  expect(added.get('code').text()).toBe('public class Cosmic { return "ready"; }');
  expect(added.find('.syntax-keyword').text()).toBe('public');
  expect(added.find('.syntax-type').text()).toBe('Cosmic');
  expect(added.find('.syntax-string').text()).toBe('"ready"');
});

it('explains commits that only change file metadata without showing technical headers', () => {
  wrapper = mount(DiffViewer, { props: { diff: { path: 'renamed', area: 'working', kind: 'text', patch: 'diff --git a/old b/new\nsimilarity index 100%\nrename from old\nrename to new\n' } } });
  expect(wrapper.find('.diff-line').exists()).toBe(false);
  expect(wrapper.get('[role="status"]').text().length).toBeGreaterThan(10);
  expect(wrapper.text()).not.toContain('rename from');
});

it.each(['binary', 'tooLarge', 'submodule', 'conflict', 'empty'] as const)('shows a translated explanation for %s', async kind => {
  const diff: FileDiff = { path: 'file', area: 'working', kind, patch: '' };
  wrapper = mount(DiffViewer, { props: { diff } });
  const portuguese = wrapper.get('[role="status"]').text();
  expect(portuguese.length).toBeGreaterThan(10); expect(wrapper.find('.diff-line').exists()).toBe(false);
  useLanguageStore().setLanguage('es'); await wrapper.vm.$nextTick();
  expect(wrapper.get('[role="status"]').text()).not.toBe(portuguese);
});

it('offers hover actions for a whole hunk and only Unstage in the staged area', async () => {
  const diff: FileDiff = { path: 'file', area: 'working', kind: 'text', patch: '@@ -1 +1,2 @@\n-old\n+new\n+extra\n' };
  wrapper = mount(DiffViewer, { props: { diff, selectable: true } });
  expect(wrapper.find('input').exists()).toBe(false); expect(wrapper.find('.hunk-actions').exists()).toBe(false);
  await wrapper.get('.diff-line').trigger('mouseenter'); await wrapper.get('.hunk-move').trigger('click');
  expect(wrapper.emitted('action')!.at(-1)).toEqual(['move', [1, 2, 3]]);
  await wrapper.get('.hunk-discard').trigger('click'); expect(wrapper.emitted('action')!.at(-1)).toEqual(['discard', [1, 2, 3]]);
  await wrapper.setProps({ selected: [2] }); await wrapper.get('.hunk-move').trigger('click'); expect(wrapper.emitted('action')!.at(-1)).toEqual(['move', [2]]);
  await wrapper.setProps({ diff: { ...diff, area: 'staged' } }); await wrapper.get('.diff-hunk').trigger('focus');
  expect(wrapper.find('.hunk-discard').exists()).toBe(false); expect(wrapper.get('.hunk-move').text()).toContain('Unstage');
  await wrapper.setProps({ disabled: true }); const count = wrapper.emitted('action')!.length; wrapper.get('.hunk-move').element.dispatchEvent(new MouseEvent('click', { bubbles: true })); expect(wrapper.emitted('action')!).toHaveLength(count);
  await wrapper.get('.diff-hunk').trigger('mouseleave'); expect(wrapper.find('.hunk-actions').exists()).toBe(false);
});
it('offers selected line actions while hovering a context-only hunk', async () => {
  const diff: FileDiff = { path: 'file', area: 'working', kind: 'text', patch: '@@ -1 +1 @@\n context\n@@ -5 +5 @@\n-old\n+new' };
  wrapper = mount(DiffViewer, { props: { diff, selectable: true, selected: [4] } });
  const contextHunk = wrapper.findAll('.diff-hunk')[0]!;
  await contextHunk.trigger('focus');
  expect(contextHunk.find('.hunk-actions').exists()).toBe(true);
  await wrapper.setProps({ selected: [] });
  expect(contextHunk.find('.hunk-actions').exists()).toBe(false);
});
it('maps native text selection to changed line IDs and preserves the selected text in the context menu', async () => {
  const diff: FileDiff = { path: 'file', area: 'working', kind: 'text', patch: '@@ -1,2 +1,3 @@\n context\n-old\n+new\n+extra\n' };
  wrapper = mount(DiffViewer, { props: { diff, selectable: true }, attachTo: document.body });
  const codes = wrapper.findAll('code'); const range = document.createRange(); range.setStart(codes[1]!.element.querySelector('span')!.firstChild!, 0); range.setEnd(codes[2]!.element.querySelector('span')!.firstChild!, 3);
  const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange')); await wrapper.vm.$nextTick(); expect(wrapper.emitted('selection')!.at(-1)).toEqual([[2, 3]]);
  await wrapper.setProps({ selected: [2, 3] }); await wrapper.get('.diff-line').trigger('mouseenter'); expect(wrapper.find('.hunk-actions').exists()).toBe(true);
  await wrapper.get('.diff-viewer').trigger('contextmenu', { clientX: 120, clientY: 70 });
  expect(wrapper.emitted('context')!.at(-1)).toEqual([expect.objectContaining({ ids: [2, 3], start: 2, end: 2, x: 120, y: 70, text: expect.stringContaining('new') })]);
  selection.removeAllRanges(); document.dispatchEvent(new Event('selectionchange')); await wrapper.vm.$nextTick(); expect(wrapper.emitted('selection')!.at(-1)).toEqual([[]]);
  const count = wrapper.emitted('context')!.length; await wrapper.get('.diff-viewer').trigger('contextmenu'); expect(wrapper.emitted('context')!).toHaveLength(count);
  range.setStart(codes[0]!.element.querySelector('span')!.firstChild!, 0); range.setEnd(codes[0]!.element.querySelector('span')!.firstChild!, 3); selection.addRange(range);
  await wrapper.get('.diff-viewer').trigger('mouseup'); expect(wrapper.emitted('selection')!.at(-1)).toEqual([[]]);
  await wrapper.setProps({ disabled: true }); const previous = wrapper.emitted('selection')!.length; document.dispatchEvent(new Event('selectionchange')); await wrapper.get('.diff-viewer').trigger('contextmenu'); expect(wrapper.emitted('selection')!).toHaveLength(previous);
  await wrapper.setProps({ selectable: false, disabled: false }); document.dispatchEvent(new Event('selectionchange')); await wrapper.get('.diff-viewer').trigger('contextmenu'); expect(wrapper.emitted('context')!).toHaveLength(count);
  selection.removeAllRanges();
});

it('ignores text selections made only in the non-code line number columns', async () => {
  wrapper = mount(DiffViewer, { props: { diff: { path: 'file.cs', area: 'working', kind: 'text', patch: '@@ -1 +1 @@\n-old\n+new' }, selectable: true }, attachTo: document.body });
  const number = wrapper.get('.line-number').element; const range = document.createRange(); range.selectNodeContents(number);
  const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange')); await wrapper.vm.$nextTick();
  expect(wrapper.emitted('selection')!.at(-1)).toEqual([[]]);
  await wrapper.get('.diff-viewer').trigger('contextmenu');
  expect(wrapper.emitted('context')).toBeUndefined();
  selection.removeAllRanges();
});

it('applies font, tab, syntax and optional diff signs without changing patch line selection',async()=>{
 const settings=useApplicationSettings();settings.set('diffSigns',true);settings.set('syntax',false);settings.set('diffFont','Courier New');settings.set('diffSize',16);settings.set('tabWidth',8);
 wrapper=mount(DiffViewer,{props:{diff:{path:'file.cs',area:'working',kind:'text',patch:'@@ -1,2 +1,2 @@\n context\n-old\n+new\n'}}});
 expect(wrapper.findAll('.diff-sign').map(sign=>sign.text())).toEqual(['','−','+']);expect(wrapper.get('.diff-viewer').attributes('style')).toContain('16px');expect(wrapper.find('.syntax-keyword').exists()).toBe(false);
 settings.set('diffSigns',false);await wrapper.vm.$nextTick();expect(wrapper.find('.diff-sign').exists()).toBe(false);
});