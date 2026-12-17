import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import Dialog from 'primevue/dialog';
import CosmicDialog from './CosmicDialog.vue';
import CosmicDialogHeader from './CosmicDialogHeader.vue';
import CosmicDialogCommand from './CosmicDialogCommand.vue';
import CosmicDialogInfo from './CosmicDialogInfo.vue';
import CosmicDialogBranchFlow from './CosmicDialogBranchFlow.vue';
import CosmicDialogFooter from './CosmicDialogFooter.vue';
import CosmicDialogWarning from './CosmicDialogWarning.vue';
import CosmicRepositoryList from './CosmicRepositoryList.vue';
import { cosmicIconUrl, type CosmicIcon } from './cosmic-icons';
import advancedIcon from '../../assets/icons/actions/cosmic-violet/git-advanced-actions-cosmic-violet.svg';
import branchIcon from '../../assets/icons/actions/cosmic-violet/git-branch-cosmic-violet.svg?url';
import stashIcon from '../../assets/icons/actions/cosmic-violet/git-stashes-cosmic-violet.svg?url';
import errorIcon from '../../assets/icons/actions/cosmic-violet/git-error-cosmic-violet.svg?url';
import { gitCommand, redactCommand } from './git-command-preview';
import { useLanguageStore } from '../../../core/i18n/language.store';

vi.mock('primevue/dialog', async () => { const { defineComponent, h } = await import('vue'); return { default: defineComponent({ props: { visible: Boolean, header: String, closable: Boolean, closeOnEscape: Boolean, modal: Boolean, draggable: Boolean, dismissableMask: Boolean }, emits: ['update:visible'], setup(props, { slots, emit }) { return () => props.visible ? h('section', { role: 'dialog' }, [slots.header?.(), slots.default?.(), slots.footer?.(), h('button', { class: 'dismiss', onClick: () => emit('update:visible', false) })]) : null; } }) }; });
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('shares the PrimeVue modal lifecycle, accessible header, sizes and footer', async () => {
  const view = mount(CosmicDialog, { props: { visible: true, header: 'Apply stash', icon: 'stashes', breadcrumb: 'Git / Stash', description: 'Restore selected stash' }, slots: { default: '<input aria-label="Name" />', footer: '<button>Apply</button>' } });
  expect(view.get('h2').attributes('id')).toBe(view.attributes('aria-labelledby'));
  expect(view.text()).toContain('Git / Stash'); expect(view.text()).toContain('Restore selected stash');
  expect(view.findComponent(Dialog).props()).toMatchObject({ modal: true, draggable: false, dismissableMask: false, closable: true, closeOnEscape: true });
  expect(view.attributes('style')).toContain('520px'); expect(view.get('img').attributes('src')).toBe(stashIcon);
  await view.setProps({ extended: true, closable: false }); expect(view.classes()).toContain('cosmic-dialog-extended'); expect(view.attributes('style')).toContain('1120px'); expect(view.findComponent(Dialog).props('closeOnEscape')).toBe(false);
  await view.setProps({ closeOnEscape: true }); expect(view.findComponent(Dialog).props('closeOnEscape')).toBe(true);
  await view.get('.dismiss').trigger('click'); expect(view.emitted('update:visible')).toEqual([[false]]);
  await view.setProps({ visible: false }); expect(view.find('[role=dialog]').exists()).toBe(false); view.unmount();
  const simple = mount(CosmicDialog, { props: { visible: true, header: 'Confirm', size: 400, closeOnEscape: false } }); expect(simple.attributes('style')).toContain('400px'); expect(simple.findComponent(Dialog).props('closeOnEscape')).toBe(false); simple.unmount();
});

it('uses the provided contextual assets and a theme-driven error mask', async () => {
  const icons: CosmicIcon[] = ['branch','commit','console','error','fetch','help','merge','orbit','orbit-planet','pull','pull-request','push','rebase','rebase-edit','remotes','search','settings','stashes','submodules','tags','warning'];
  for (const icon of icons) expect(cosmicIconUrl(icon)).toBeTruthy();
  expect(cosmicIconUrl('advanced')).toBe(advancedIcon);
  expect(cosmicIconUrl('branch')).toBe(branchIcon); expect(cosmicIconUrl('stashes')).toBe(stashIcon); expect(cosmicIconUrl('error')).toBe(errorIcon);
  const view = mount(CosmicDialogHeader, { props: { titleId: 'test', title: 'Git error', icon: 'error', breadcrumb: 'Git', description: '', compact: false } });
  expect(view.find('img').exists()).toBe(false); expect(view.get<HTMLElement>('.cosmic-error-symbol').element.style.maskImage).toContain(errorIcon);
  expect(view.get('.cosmic-dialog-orbit').classes()).toContain('error');
  await view.setProps({ compact: true, icon: 'help', description: 'Help text' }); expect(view.classes()).toContain('compact'); expect(view.text()).toContain('Help text'); view.unmount();
});

it('renders contextual information and shares action and warning slots', () => {
  const info = mount(CosmicDialogInfo, { props: { items: [{ label: 'Stash', value: 'stash@{0}' }, { label: 'Files', value: 2 }] } }); expect(info.findAll('dt')).toHaveLength(2); expect(info.text()).toContain('stash@{0}'); info.unmount();
  const flow = mount(CosmicDialogBranchFlow, { props: { source: 'main', target: 'develop', sourceLabel: 'From', targetLabel: 'To' } }); expect(flow.findAll('code').map(item => item.text())).toEqual(['main','develop']); flow.unmount();
  for (const component of [CosmicDialogFooter, CosmicDialogWarning]) { const view = mount(component, { slots: { default: '<button>Confirm</button>' } }); expect(view.get('button').text()).toBe('Confirm'); view.unmount(); }
});

it('selects and unselects repositories without mutating incoming selections', async () => {
  const ids = [2]; const view = mount(CosmicRepositoryList, { props: { items: [{ id: 1, name: 'One', localPath: 'C:/one' }, { id: 2, name: 'Two' }], modelValue: ids, label: 'Repositories' } });
  expect(view.get('legend').text()).toBe('Repositories'); expect(view.get('small').text()).toBe('C:/one');
  await view.findAll('input')[0]!.setValue(true); expect(view.emitted('update:modelValue')?.[0]).toEqual([[2,1]]); expect(ids).toEqual([2]);
  await view.findAll('input')[1]!.setValue(false); expect(view.emitted('update:modelValue')?.[1]).toEqual([[]]);
  await view.setProps({ disabled: true }); expect(view.get('fieldset').attributes('disabled')).toBeDefined(); view.unmount();
});

it('quotes PowerShell previews, removes secrets, copies only sanitized text and resets feedback', async () => {
  expect(gitCommand(['commit','-m', "it's a commit", 'main'])).toBe("git commit -m 'it''s a commit' main");
  expect(redactCommand('git clone https://me:secret@host/repo token=secret Authorization: Bearer value')).not.toContain('secret');
  expect(redactCommand('password="two words" secret=hidden')).not.toContain('two words'); expect(redactCommand('ssh://git:private@host/repo')).not.toContain('private');
  const writeText = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { clipboard: { writeText } });
  const view = mount(CosmicDialogCommand, { props: { command: 'git fetch https://user:pass@host/repo', expanded: false } });
  expect(view.get('details').attributes('open')).toBeUndefined(); await view.get('details').trigger('toggle'); expect(view.emitted('toggle')).toBeTruthy();
  await view.get('button').trigger('click'); await flushPromises(); expect(writeText).toHaveBeenCalledWith('git fetch https://[redacted]@host/repo'); expect(view.get('[role=status]').text()).toBe('Copiado.');
  await view.setProps({ command: 'git stash apply --index abc' }); expect(view.get('[role=status]').text()).toBe('');
  writeText.mockRejectedValueOnce(new Error()); useLanguageStore().setLanguage('en'); await view.get('button').trigger('click'); await flushPromises(); expect(view.get('[role=status]').text()).toContain('Ctrl+C');
  await view.setProps({ command: '' }); expect(view.find('details').exists()).toBe(false); await view.setProps({ available: true, expanded: true }); expect(view.find('details').exists()).toBe(true); expect(view.find('button').exists()).toBe(false); view.unmount();
});
