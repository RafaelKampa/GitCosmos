import {beforeEach,it,expect} from 'vitest';
import {mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import Options from './BranchCreationOptions.vue';
import {useLanguageStore} from '../../../core/i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it.each(['pt-BR','en','es'] as const)('offers exclusive radio policies and an explicit discard warning in %s',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);
 const page=mount(Options,{props:{modelValue:'stash'}});
 try{
  expect(page.findAll('input[type=checkbox]')).toHaveLength(0);
  expect(page.findAll('input[type=radio]')).toHaveLength(3);
  expect(page.get<HTMLInputElement>('input[value=stash]').element.checked).toBe(true);
  expect(page.get('legend').text()).toBe(i18n.t('branchCreateDirtyTitle'));
  await page.setProps({individual:true});expect(page.get('legend').text()).toBe(i18n.t('branchLocalChanges'));
  await page.setProps({individual:false});expect(page.get('legend').text()).toBe(i18n.t('branchCreateDirtyTitle'));
  expect(page.text()).toContain(i18n.t('branchCreateStash'));expect(page.text().toLowerCase()).toContain('stash');
  for(const value of ['noCheckout','discard','stash'] as const){
   await page.get(`input[value=${value}]`).setValue(true);
   expect(page.emitted('update:modelValue')!.at(-1)).toEqual([value]);await page.setProps({modelValue:value});
   expect(page.findAll<HTMLInputElement>('input').filter(input=>input.element.checked)).toHaveLength(1);
   expect(page.find('[role=alert]').exists()).toBe(value==='discard');
  }
  i18n.setTranslateGitTerms(true);await page.vm.$nextTick();expect(page.text()).toContain(i18n.t('branchCreateStash'));
  await page.setProps({disabled:true});expect(page.get('fieldset').attributes('disabled')).toBeDefined();
 }finally{page.unmount();}
});
