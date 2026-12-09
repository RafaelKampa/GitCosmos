import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import LanguageSwitcher from './LanguageSwitcher.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
afterEach(()=>{page?.unmount();localStorage.clear();});
it.each(['pt-BR','es','en'] as const)('uses PrimeVue with an accessible name and persists %s',async language=>{
  page=mount(LanguageSwitcher,{global:{plugins:[PrimeVue]}});const store=useLanguageStore();const select=page.getComponent(Select);
  expect(page.find('select').exists()).toBe(false);expect(page.find('label').exists()).toBe(false);
  expect(select.props('options')).toEqual([{label:'Português (BR)',value:'pt-BR'},{label:'Español',value:'es'},{label:'English',value:'en'}]);
  select.vm.$emit('update:modelValue',language);await page.vm.$nextTick();
  expect(store.language).toBe(language);expect(localStorage.getItem('gitcosmos.language')).toBe(language);expect(document.documentElement.lang).toBe(language);
  expect(select.get('[role="combobox"]').attributes('aria-label')).toBe(store.t('language'));expect(select.props('modelValue')).toBe(language);
});
