import { afterEach, beforeEach, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import ExplorerColorPicker from './ExplorerColorPicker.vue';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';

let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { page?.unmount(); page = undefined; });

it.each(['repository:1', 'workspace:1'])('selects and persists vivid red and theme-adaptive neutral independently for %s', async itemKey => {
  const appearance = useExplorerAppearance(); appearance.setColor('repository:2', 'blue');
  page = mount(ExplorerColorPicker, { props: { itemKey } }); expect(page.findAll('button')).toHaveLength(8);
  const red = page.get('[aria-label="Cor de destaque: Vermelho"]');
  expect(red.attributes('style')).toContain('--gc-explorer-red'); await red.trigger('click');
  expect(red.attributes('aria-pressed')).toBe('true'); expect(appearance.color(itemKey)).toBe('var(--gc-explorer-red)');
  const neutral = page.get('[aria-label="Cor de destaque: Branco / preto conforme o tema"]');
  expect(neutral.attributes('style')).toContain('--gc-explorer-neutral'); await neutral.trigger('click');
  expect(neutral.attributes('aria-pressed')).toBe('true'); expect(red.attributes('aria-pressed')).toBe('false');
  expect(appearance.color(itemKey)).toBe('var(--gc-explorer-neutral)'); await nextTick();
  setActivePinia(createPinia()); expect(useExplorerAppearance().color(itemKey)).toBe('var(--gc-explorer-neutral)');
  await page.get('[aria-label="Restaurar cor padrão"]').trigger('click');
  expect(appearance.color(itemKey)).toBeUndefined(); expect(appearance.color('repository:2')).toBe('var(--gc-primary)');
});
