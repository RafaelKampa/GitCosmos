import { beforeEach, afterEach, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import ContextPopup from './ContextPopup.vue';
import ExplorerColorPicker from '../explorer-color-picker/ExplorerColorPicker.vue';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { view?.unmount(); view = undefined; document.body.innerHTML = ''; });
it('clamps the menu, focuses enabled actions and supports traversal, Escape and outside dismissal', async () => { view = mount(ContextPopup, { props: { x: 99999, y: 99999, label: 'Menu' }, slots: { default: '<button disabled>Disabled</button><button>First</button><button>Last</button>' }, attachTo: document.body }); await flushPromises(); const menu = document.querySelector<HTMLElement>('[role=menu]')!; expect(parseFloat(menu.style.left)).toBeLessThan(window.innerWidth); expect(document.activeElement!.textContent).toBe('First'); for (const [key, expected] of [['End', 'Last'], ['Home', 'First'], ['ArrowUp', 'Last'], ['ArrowDown', 'First']]) { document.dispatchEvent(new KeyboardEvent('keydown', { key })); expect(document.activeElement!.textContent).toBe(expected); } document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); menu.dispatchEvent(new Event('pointerdown', { bubbles: true })); expect(view.emitted('close')).toBeUndefined(); document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); window.dispatchEvent(new Event('resize')); expect(view.emitted('close')).toHaveLength(3); });
it('handles an empty menu and unmounts before nextTick without leaving listeners', async () => { view = mount(ContextPopup, { props: { x: 0, y: 0, label: 'Empty' } }); await flushPromises(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); view.unmount(); view = mount(ContextPopup, { props: { x: 0, y: 0, label: 'Early' } }); view.unmount(); view = undefined; await flushPromises(); expect(document.querySelector('[role=menu]')).toBeNull(); });
it('offers all approved colors with localized names and a reset action', async () => {
  view = mount(ExplorerColorPicker, { props: { itemKey: 'repository:1' } });
  const choices = [
    ['Vermelho', '--gc-explorer-red'], ['Laranja', '--gc-heading-h1'],
    ['Amarelo', '--gc-warning'], ['Verde', '--gc-success'],
    ['Azul', '--gc-primary'], ['Violeta', '--gc-violet'],
    ['Branco / preto conforme o tema', '--gc-explorer-neutral'],
  ] as const;
  expect(view.findAll('button')).toHaveLength(choices.length + 1);
  for (const [name, token] of choices) {
    const button = view.get('[aria-label="Cor de destaque: ' + name + '"]');
    await button.trigger('click');
    expect(button.attributes('aria-pressed')).toBe('true');
    expect(useExplorerAppearance().color('repository:1')).toBe('var(' + token + ')');
  }
  await view.get('[aria-label="Restaurar cor padrão"]').trigger('click');
  expect(useExplorerAppearance().color('repository:1')).toBeUndefined();
  expect(view.findAll('[aria-pressed="true"]')).toHaveLength(0);
});
