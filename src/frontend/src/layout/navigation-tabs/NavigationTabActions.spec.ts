import {beforeEach,expect,it} from 'vitest';
import {flushPromises,mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {createMemoryHistory,createRouter} from 'vue-router';
import Actions from './NavigationTabActions.vue';
import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';
import {useLanguageStore} from '../../core/i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it.each(['left','right','others','all'] as const)('closes %s tabs while preserving the active page when it remains open',async action=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/settings');
 const tabs=useNavigationTabs();for(const path of ['/','/settings','/repositories'])tabs.open(path);
 const page=mount(Actions,{props:{path:'/settings'},global:{plugins:[router]}});
 try{await page.get('[data-tab-action='+action+']').trigger('click');await flushPromises();expect(page.emitted('close')).toHaveLength(1);expect(router.currentRoute.value.path).toBe('/settings');expect(tabs.paths.includes('/settings')).toBe(action!=='all');}finally{page.unmount();}
});
it('disables unavailable directions, rejects stale clicks and navigates to a surviving tab when needed',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/repositories');const tabs=useNavigationTabs();tabs.open('/settings');tabs.open('/repositories');
 const page=mount(Actions,{props:{path:'/settings'},global:{plugins:[router]}});
 try{
  expect(page.get('[data-tab-action=left]').attributes('disabled')).toBeDefined();await page.get('[data-tab-action=left]').trigger('click');expect(page.emitted('close')).toBeUndefined();
  await page.get('[data-tab-action=right]').trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/settings');expect(page.get('[data-tab-action=others]').attributes('disabled')).toBeDefined();
  expect(page.get('[data-tab-action=right]').attributes('disabled')).toBeDefined();
  const stale=page.get('[data-tab-action=all]');tabs.paths=[];await stale.trigger('click');expect(page.emitted('close')).toHaveLength(1);await page.vm.$nextTick();expect(page.findAll('button').every(button=>button.attributes('disabled')!==undefined)).toBe(true);
 }finally{page.unmount();}
});
it.each(['pt-BR','en','es'])('translates the common tab section in %s',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/');useNavigationTabs().open('/');
 const page=mount(Actions,{props:{path:'/'},global:{plugins:[router]}});try{expect(page.text()).toContain(i18n.t('tabsActions'));expect(page.get('[data-tab-action=all]').text()).toBe(i18n.t('tabsCloseAll'));}finally{page.unmount();}
});
