import {beforeEach,it,expect} from 'vitest';import {mount,flushPromises} from '@vue/test-utils';import {createPinia,setActivePinia} from 'pinia';import {createMemoryHistory,createRouter} from 'vue-router';
import Tabs from './NavigationTabs.vue';import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';import {useExplorerStore} from '../../core/catalog/explorer.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it('names routes, closes only tabs and restores navigation without changing repository registrations',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/repositories/1');
 const explorer=useExplorerStore();explorer.index={repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[2],state:'clean',status:null,error:null}],workspaces:[{id:2,name:'Team'}]};const s=useNavigationTabs();for(const path of ['/','/settings','/repositories','/workspaces','/workspaces/2','/repositories/99','/workspaces/99'])s.open(path);
 const page=mount(Tabs,{global:{plugins:[router]}});try{expect(page.text()).toContain('Repo');expect(page.text()).toContain('Team');await page.findAll('span')[0]!.findAll('button')[0]!.trigger('click');await flushPromises();const current=router.currentRoute.value.path;const closed=page.findAll('button').find(button=>button.attributes('aria-label')?.includes('Repo'))!;await closed.trigger('click');await flushPromises();expect(explorer.index.repositories).toHaveLength(1);expect(s.closed.length).toBeGreaterThan(0);await page.findAll('button').at(-1)!.trigger('click');await flushPromises();expect(s.closed).toHaveLength(0);expect(router.currentRoute.value.path).not.toBe('');expect(current).toBeTruthy();}finally{page.unmount();}
});
it('closing an inactive tab preserves the route while closing the current tab navigates to its neighbor',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/settings');
 const tabs=useNavigationTabs();tabs.open('/');tabs.open('/repositories');const page=mount(Tabs,{global:{plugins:[router]}});
 try{
  const close=(path:string)=>page.findAll('.navigation-tabs > span').find(tab=>tab.find('button').text()===path)!.findAll('button')[1]!;
  await close('Todos os repositórios').trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/settings');
  await close('Configurações').trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/');
  await page.get('.navigation-tabs > button').trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/settings');
  // A restore event queued after the last closed tab was consumed is harmless.
  const staleRestore=page.get('.navigation-tabs > button');tabs.closed=[];await staleRestore.trigger('click');await flushPromises();
  expect(router.currentRoute.value.path).toBe('/settings');expect(page.find('.navigation-tabs > button').exists()).toBe(false);
 }finally{page.unmount();}
});
