import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { gitOperationErrorEvent } from '../../../core/api/git-operation-error';
import { useLanguageStore } from '../../../core/i18n/language.store';
import GitErrorDialog from './GitErrorDialog.vue';
import errorIcon from '../../assets/icons/dialogs/git-error-cosmic-violet.svg?url';

vi.mock('primevue/dialog', async () => {
  const { defineComponent, h } = await import('vue');
  return { default: defineComponent({
    props: { visible: Boolean, header: String },
    emits: ['update:visible'],
    setup(props, { slots, emit }) {
      return () => h('div', [
        props.visible ? h('section', { role: 'dialog', 'aria-label': props.header }, [h('h2', props.header), slots.header?.(), slots.default?.(), slots.footer?.()]) : null,
        h('button', { type: 'button', 'aria-label': 'show', onClick: () => emit('update:visible', true) }, 'show'),
        props.visible ? h('button', { type: 'button', 'aria-label': 'dismiss', onClick: () => emit('update:visible', false) }, 'x') : null,
      ]);
    },
  }) };
});

let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { page?.unmount(); page = undefined; document.body.innerHTML = ''; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function render() { page = mount(GitErrorDialog, { attachTo: document.body }); return page; }
function report(message?: string) { window.dispatchEvent(new CustomEvent(gitOperationErrorEvent, { detail: message === undefined ? undefined : { message } })); }

it('shows the exact Git output in the standard dialog and closes it', async () => {
  const view = render(); report(); await flushPromises(); expect(document.querySelector('[role="dialog"]')).toBeNull();
  const message = 'Already up to date.\nOn branch main\n\nerror: could not restore untracked files from stash';
  report(message); await flushPromises();
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  expect(dialog?.getAttribute('aria-label')).toBe('Erro do Git');
  expect(dialog?.querySelector('h2')?.textContent).toBe('Erro do Git');
  expect((dialog?.querySelector('textarea') as HTMLTextAreaElement).value).toBe(message);
  expect(dialog?.querySelector<HTMLElement>('.cosmic-error-symbol')?.style.maskImage).toContain(errorIcon);
  (dialog?.querySelector('.git-error-close') as HTMLButtonElement).click(); await flushPromises();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  view.unmount(); page = undefined;
});

it('updates a visible error, handles PrimeVue close events, and follows the selected language', async () => {
  const view = render(); useLanguageStore().setLanguage('en'); report('first diagnostic'); await flushPromises();
  expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Git Error');
  report('latest diagnostic'); await flushPromises(); expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('latest diagnostic');
  await view.get('[aria-label="dismiss"]').trigger('click'); await flushPromises(); expect(document.querySelector('[role="dialog"]')).toBeNull();
  await view.get('[aria-label="show"]').trigger('click'); await flushPromises(); expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  report('again'); await flushPromises(); expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  view.unmount(); page = undefined; expect(document.querySelector('[role="dialog"]')).toBeNull();
  report('after unmount'); expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it('copies sanitized diagnostics, handles clipboard denial and shows known context only', async () => {
  const writeText=vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator',{clipboard:{writeText}}); const view=render();
  window.dispatchEvent(new CustomEvent(gitOperationErrorEvent,{detail:{message:'https://user:secret@host/repo token=private',operation:'stashApply',repository:'Repo',branch:'main',exitCode:1}})); await flushPromises();
  expect(view.text()).toContain('Repo'); expect(view.text()).toContain('main');
  await view.get('.git-error-copy').trigger('click'); await flushPromises(); expect(writeText.mock.calls[0]![0]).not.toContain('private'); expect(writeText.mock.calls[0]![0]).not.toContain('secret'); expect(view.text()).toContain('Copiado.');
  writeText.mockRejectedValueOnce(new Error()); await view.get('.git-error-copy').trigger('click'); await flushPromises(); expect(view.text()).toContain('Ctrl+C');
  report('plain diagnostic'); await flushPromises(); expect(view.text()).not.toContain('Repo');
});
