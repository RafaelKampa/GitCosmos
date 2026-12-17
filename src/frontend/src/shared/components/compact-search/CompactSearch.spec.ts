import { beforeEach, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CompactSearch from './CompactSearch.vue';
import searchIcon from '../../assets/icons/actions/cosmic-violet/git-search-cosmic-violet.svg';
import { useLanguageStore } from '../../../core/i18n/language.store';
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
it('offers a compact search icon and translated placeholder without a visible label', async () => {
  const view = mount(CompactSearch, { props: { modelValue: '', context: 'Workspace One' } });
  expect(view.get('img').attributes('src')).toBe(searchIcon); expect(view.find('label').exists()).toBe(false); expect(view.get('input').attributes('placeholder')).toBe('Buscar'); expect(view.get('input').attributes('aria-label')).toBe('Buscar: Workspace One');
  await view.get('input').setValue('feature'); expect(view.emitted('update:modelValue')!.at(-1)).toEqual(['feature']);
  await view.setProps({ modelValue: 'saved' }); expect((view.get('input').element as HTMLInputElement).value).toBe('saved'); useLanguageStore().setLanguage('en'); await view.vm.$nextTick(); expect(view.get('input').attributes('placeholder')).toBe('Search'); view.unmount();
});
