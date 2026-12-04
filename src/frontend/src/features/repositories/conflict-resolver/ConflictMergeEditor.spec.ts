import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ConflictMergeEditor from './ConflictMergeEditor.vue';
const text = 'start\n<<<<<<< HEAD\nleft\n=======\nright\n>>>>>>> branch\nend\n';
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => page?.unmount());
function render(value = text) { page = mount(ConflictMergeEditor, { props: { text: value } }); return page; }
it('shows two sources and an editable result, hides Git markers and reports unresolved status', async () => {
  const view = render(); expect(view.findAll('.merge-side')).toHaveLength(2); expect(view.text()).not.toMatch(/<<<<<<<|=======|>>>>>>>/);
  expect(view.get('[role=status]').text()).toContain('0/1'); expect(view.emitted('change')![0]).toEqual(['start\nend\n', false]);
  await view.findAll('.merge-pick')[1]!.trigger('click'); expect(view.get('.merge-result').element).toHaveProperty('value', 'start\nright\nend\n');
  await view.findAll('.merge-pick')[0]!.trigger('click'); expect(view.get('.merge-result').element).toHaveProperty('value', 'start\nright\nleft\nend\n'); expect(view.get('.merge-count').classes()).toContain('complete');
  await view.get('.merge-result').setValue('manually edited'); expect(view.emitted('change')!.at(-1)).toEqual(['manually edited', true]);
});
it('selects entire sides, removes them and navigates all panes with a wrapped cursor', async () => {
  const view = render(text + text); await view.findAll('input')[0]!.setValue(true); expect(view.get('.merge-count').text()).toContain('2/2');
  await view.get('[aria-label="Próximo conflito"]').trigger('click'); expect(view.findAll('.merge-block.active')).toHaveLength(2);
  await view.get('[aria-label="Conflito anterior"]').trigger('click'); await view.get('[aria-label="Conflito anterior"]').trigger('click');
  await view.findAll('input')[0]!.setValue(false); expect(view.get('.merge-count').text()).toContain('0/2');
  await view.setProps({ text: 'already resolved' }); expect(view.get('.merge-result').element).toHaveProperty('value', 'already resolved'); expect(view.get('[aria-label="Próximo conflito"]').attributes('disabled')).toBeDefined();
});
it('rejects malformed input and prevents selections and edits while blocked', async () => {
  const view = render(); const pick = view.get('.merge-pick').element; const checkbox = view.get('input').element; const input = view.get('textarea').element;
  await view.setProps({ disabled: true }); pick.dispatchEvent(new Event('click')); checkbox.dispatchEvent(new Event('change')); input.dispatchEvent(new Event('input'));
  expect(view.emitted('change')).toHaveLength(1); await view.setProps({ text: '<<<<<<< broken' }); expect(view.find('[role=alert]').exists()).toBe(true); expect(view.emitted('change')!.at(-1)).toEqual(['', false]);
});
it('preserves CRLF on save without resolving untouched conflicts when the browser normalizes textarea text', async () => {
  const view = render((text + text).replace(/\n/g, '\r\n')); await view.get('textarea').setValue('Start\nend\nstart\nend\n');
  expect(view.get('.merge-count').text()).toContain('0/2'); expect(view.emitted('change')!.at(-1)).toEqual(['Start\r\nend\r\nstart\r\nend\r\n', false]);
  await view.findAll('input')[0]!.setValue(true); expect(view.emitted('change')!.at(-1)).toEqual(['Start\r\nleft\r\nend\r\nstart\r\nleft\r\nend\r\n', true]);
});
it('uses complete original versions and syntax colors, and ignores navigation without a conflict', async () => {
  const view = render('resolved'); await view.setProps({ ours: 'using Example;\n', theirs: 'return 42;\n', path: 'test.cs' });
  expect(view.findAll('.syntax-keyword').map(token => token.text())).toEqual(['using', 'return']);
  view.get('[aria-label="Próximo conflito"]').element.dispatchEvent(new Event('click')); expect(view.emitted('change')).toHaveLength(1);
});
it('does not touch detached panes when the editor closes during conflict navigation', () => {
  const view = render(); view.get('[aria-label="Próximo conflito"]').element.dispatchEvent(new Event('click')); view.unmount(); page = undefined;
});
