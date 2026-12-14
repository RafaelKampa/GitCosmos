import {beforeEach,expect,it} from 'vitest';
import {mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import Count from './GitCommitCount.vue';
import {useLanguageStore} from '../../../core/i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it.each([undefined,null,0,-1])('hides an empty or unavailable count %s',count=>{
 const page=mount(Count,{props:{count,operation:'pull'}});expect(page.find('.git-commit-count').exists()).toBe(false);page.unmount();
});
it.each(['pt-BR','en','es'])('shows full reactive counts with accessible descriptions in %s',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);
 const page=mount(Count,{props:{count:2,operation:'pull'}});
 try{
  expect(page.text()).toBe('2');expect(page.get('small').attributes('aria-label')).toBe(i18n.t('gitPullCommitCount')+': 2');
  await page.setProps({count:1234,operation:'push'});expect(page.text()).toBe('1234');expect(page.get('small').attributes('title')).toBe(i18n.t('gitPushCommitCount')+': 1234');
  await page.setProps({count:0});expect(page.find('small').exists()).toBe(false);
 }finally{page.unmount();}
});
