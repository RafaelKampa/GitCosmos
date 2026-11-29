import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import FetchOptions from './FetchOptions.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { view?.unmount(); document.body.innerHTML = ''; vi.restoreAllMocks(); });
function render(disabled = false) { view = mount(FetchOptions, { props: { disabled }, attachTo: document.body }); return view; }
async function open() { await view!.get('button').trigger('click'); await flushPromises(); }
it('rejects programmatic activation while disabled and allows opening after being enabled', async () => {
  const page = render(true); const button = page.get<HTMLButtonElement>('button').element;
  expect(button.disabled).toBe(true);
  // Vue Test Utils skips trigger() for disabled controls; dispatch the event to exercise the handler's guard.
  button.dispatchEvent(new MouseEvent('click', { bubbles: true })); await flushPromises();
  expect(page.get('button').attributes('aria-expanded')).toBe('false'); expect(document.querySelector('[role=menu]')).toBeNull(); expect(page.emitted('local')).toBeUndefined();
  await page.setProps({ disabled: false }); await open(); expect(document.querySelector('[role=menuitem]')).not.toBeNull();
});
it('can unmount while opening without retaining global listeners or a floating menu', async () => { render(); const pending = view!.get('button').trigger('click'); view!.unmount(); view = undefined; await pending; await flushPromises(); expect(document.querySelector('[role=menu]')).toBeNull(); });
it('offers only local refresh, focuses the menu item and emits once when selected', async () => {
  const page = render(); await open(); const item = document.querySelector<HTMLButtonElement>('[role=menuitem]')!;
  expect(item.textContent).toBe('Atualizar somente estado local'); expect(document.activeElement).toBe(item);
  item.click(); await flushPromises(); expect(page.emitted('local')).toEqual([[]]); expect(document.querySelector('[role=menu]')).toBeNull(); expect(document.activeElement).toBe(page.get('button').element);
});
it('opens by keyboard, closes by Escape and toggles without triggering the primary Fetch', async () => {
  render(); await view!.get('button').trigger('keydown', { key: 'ArrowDown' }); await flushPromises(); expect(view!.get('button').attributes('aria-expanded')).toBe('true');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); expect(document.querySelector('[role=menu]')).not.toBeNull();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await flushPromises(); expect(document.querySelector('[role=menu]')).toBeNull();
  await open(); await open(); expect(document.querySelector('[role=menu]')).toBeNull(); expect(view!.emitted('local')).toBeUndefined();
});
it('closes on outside interaction, resize, scroll or disabling and leaves internal pointer events alone', async () => {
  render(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await open();
  view!.get('button').element.dispatchEvent(new Event('pointerdown', { bubbles: true })); document.querySelector('[role=menuitem]')!.dispatchEvent(new Event('pointerdown', { bubbles: true })); await flushPromises(); expect(document.querySelector('[role=menu]')).not.toBeNull();
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await flushPromises(); expect(document.querySelector('[role=menu]')).toBeNull();
  for (const name of ['resize', 'scroll']) { await open(); window.dispatchEvent(new Event(name)); await flushPromises(); expect(document.querySelector('[role=menu]')).toBeNull(); }
  await open(); await view!.setProps({ disabled: true }); expect(document.querySelector('[role=menu]')).toBeNull(); await view!.get('button').trigger('keydown', { key: 'ArrowDown' }); expect(view!.get('button').attributes('aria-expanded')).toBe('false');
  await view!.setProps({ disabled: false }); useLanguageStore().setLanguage('en'); await open(); expect(document.querySelector('[role=menuitem]')!.textContent).toBe('Refresh local state only');
});
