import {beforeEach,it,expect} from 'vitest';import {mount,flushPromises} from '@vue/test-utils';import {createPinia,setActivePinia} from 'pinia';import {createMemoryHistory,createRouter} from 'vue-router';
import Tabs from './NavigationTabs.vue';import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useExplorerPreferences} from '../../core/preferences/explorer-preferences.store';
import {useExplorerAppearance} from '../../core/preferences/explorer-appearance.store';
import NavigationTabActions from './NavigationTabActions.vue';
import ContextPopup from '../../shared/components/context-popup/ContextPopup.vue';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it.each(['/repositories/1/statistics','/workspaces/2/statistics','/workspaces/2/repositories/1/statistics'])('keeps statistics tabs named, colored and scoped to their entity: %s',async path=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push(path);
 useExplorerStore().index={repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[2],state:'clean',status:null,error:null}],workspaces:[{id:2,name:'Team'}]};const repository=path.includes('repositories');useExplorerAppearance().setColor(repository?'repository:1':'workspace:2','green');
 const page=mount(Tabs,{global:{plugins:[router]}});try{const button=page.get('[aria-current=page]');expect(button.text()).toBe((repository?'Repo':'Team')+' · Estatísticas');expect(button.attributes('style')).toContain('var(--gc-success)');expect(useNavigationTabs().paths).toContain(path);await button.trigger('contextmenu');if(repository)expect(useExplorerPreferences().repositoryContext).toMatchObject({repositoryId:1,workspaceId:path.startsWith('/workspaces')?2:0,tabPath:path});else expect(useExplorerPreferences().workspaceContext).toMatchObject({workspaceId:2,tabPath:path});}finally{page.unmount();}
});
it.each([
 ['/repositories/1','repository:1'],
 ['/workspaces/2/repositories/1','repository:1'],
 ['/workspaces/2','workspace:2'],
] as const)('uses the sidebar color reactively on active and inactive tabs for %s',async(path,itemKey)=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push(path);
 const appearance=useExplorerAppearance();appearance.setColor(itemKey,'green');
 const page=mount(Tabs,{global:{plugins:[router]}});
 try{
  const tab=page.get('[aria-current=page]');expect(tab.attributes('style')).toContain('color: var(--gc-success)');
  appearance.setColor(itemKey,'orange');await page.vm.$nextTick();expect(tab.attributes('style')).toContain('color: var(--gc-heading-h1)');
  await router.push('/settings');await flushPromises();expect(tab.attributes('aria-current')).toBeUndefined();expect(tab.attributes('style')).toContain('var(--gc-heading-h1)');
  expect(page.get('[aria-current=page]').attributes('style')??'').not.toContain('color:');
  appearance.setColor(itemKey,'');await page.vm.$nextTick();expect(tab.attributes('style')??'').not.toContain('color:');
 }finally{page.unmount();}
});
it.each([
 ['/repositories/1','contextmenu',undefined,false,0],
 ['/workspaces/2/repositories/1','contextmenu',undefined,false,2],
 ['/workspaces/2','contextmenu',undefined,false,2],
 ['/repositories/1','keydown','ContextMenu',false,0],
 ['/workspaces/2','keydown','F10',true,2],
] as const)('opens the sidebar context for %s using %s %s',async(path,event,key,shiftKey,workspaceId)=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push(path);
 useExplorerStore().index={repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[2],state:'clean',status:null,error:null}],workspaces:[{id:2,name:'Team'}]};
 const preferences=useExplorerPreferences();const page=mount(Tabs,{global:{plugins:[router]}});
 try{
  const button=page.get('[aria-current=page]');
  await button.trigger(event,{key,shiftKey,clientX:80,clientY:90});
  expect(preferences.repositoryContext??preferences.workspaceContext).toMatchObject(event==='contextmenu'?{x:80,y:90}:{x:0,y:0});
  if(path.includes('repositories')){
   expect(preferences.repositoryContext).toMatchObject({repositoryId:1,workspaceId,name:'Repo'});expect(preferences.workspaceContext).toBeNull();
   useExplorerAppearance().names['repository:1']='Alias';await button.trigger(event,{key,shiftKey});expect(preferences.repositoryContext?.name).toBe('Alias');
  }else{expect(preferences.workspaceContext).toMatchObject({workspaceId:2,name:'Team'});expect(preferences.repositoryContext).toBeNull();}
  expect(router.currentRoute.value.path).toBe(path);
 }finally{page.unmount();}
});
it.each(['/settings','/repositories/99','/workspaces/99'])('offers common tab actions without stale sidebar targets for %s',async path=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push(path);
 const page=mount(Tabs,{global:{plugins:[router]}});try{
  await page.get('[aria-current=page]').trigger('contextmenu');const preferences=useExplorerPreferences();expect(preferences.repositoryContext).toBeNull();expect(preferences.workspaceContext).toBeNull();
  expect(page.getComponent(NavigationTabActions).props('path')).toBe(path);page.getComponent(NavigationTabActions).vm.$emit('close');await flushPromises();expect(page.findComponent(NavigationTabActions).exists()).toBe(false);
  await page.get('[aria-current=page]').trigger('contextmenu');page.getComponent(ContextPopup).vm.$emit('close');await flushPromises();expect(page.findComponent(ContextPopup).exists()).toBe(false);
 }finally{page.unmount();}
});
it.each([{key:'Enter'},{key:'F10',shiftKey:false}])('does not intercept normal tab key events %s',async event=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/repositories/1');
 const page=mount(Tabs,{global:{plugins:[router]}});try{await page.get('[aria-current=page]').trigger('keydown',event);expect(useExplorerPreferences().repositoryContext).toBeNull();}finally{page.unmount();}
});
it('names routes and closes tabs without offering restore or changing repository registrations',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/repositories/1');
 const explorer=useExplorerStore();explorer.index={repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[2],state:'clean',status:null,error:null}],workspaces:[{id:2,name:'Team'}]};const s=useNavigationTabs();for(const path of ['/','/settings','/repositories','/workspaces','/workspaces/2','/repositories/99','/workspaces/99'])s.open(path);
 const page=mount(Tabs,{global:{plugins:[router]}});try{expect(page.text()).toContain('Repo');expect(page.text()).toContain('Team');await page.findAll('span')[0]!.findAll('button')[0]!.trigger('click');await flushPromises();const current=router.currentRoute.value.path;const closed=page.findAll('button').find(button=>button.attributes('aria-label')==='Fechar aba: Repo')!;await closed.trigger('click');await flushPromises();expect(explorer.index.repositories).toHaveLength(1);expect(s.paths).not.toContain('/repositories/1');expect(page.find('.navigation-tabs > button').exists()).toBe(false);expect(page.text()).not.toContain('Restaurar aba fechada');expect(router.currentRoute.value.path).toBe(current);}finally{page.unmount();}
});
it('hides the tab bar on request and restores closed tabs only when enabled',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/settings');
 const tabs=useNavigationTabs();tabs.open('/');const page=mount(Tabs,{global:{plugins:[router]}});
 try{
  tabs.showTabs=false;await page.vm.$nextTick();expect(page.find('nav').exists()).toBe(false);
  tabs.showTabs=true;tabs.showRestore=true;await page.vm.$nextTick();expect(page.find('.navigation-tabs > button').exists()).toBe(false);
  await page.get('[aria-label="Fechar aba: Configurações"]').trigger('click');await flushPromises();
  const restore=page.get('.navigation-tabs > button');expect(restore.text()).toBe('Restaurar aba fechada');await restore.trigger('click');await flushPromises();
  expect(router.currentRoute.value.path).toBe('/settings');expect(page.find('.navigation-tabs > button').exists()).toBe(false);
  tabs.closed=['/'];await page.vm.$nextTick();const stale=page.get('.navigation-tabs > button');tabs.closed=[];await stale.trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/settings');
 }finally{page.unmount();}
});
it('closing an inactive tab preserves the route while closing the current tab navigates to its neighbor',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/settings');
 const tabs=useNavigationTabs();tabs.open('/');tabs.open('/repositories');const page=mount(Tabs,{global:{plugins:[router]}});
 try{
  const close=(path:string)=>page.findAll('.navigation-tabs > span').find(tab=>tab.find('button').text()===path)!.findAll('button')[1]!;
  await close('Todos os repositórios').trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/settings');
  await close('Configurações').trigger('click');await flushPromises();expect(router.currentRoute.value.path).toBe('/');
  expect(page.find('.navigation-tabs > button').exists()).toBe(false);
  await router.push('/settings');await flushPromises();expect(tabs.paths).toContain('/settings');
  expect(page.get('[aria-current="page"]').text()).toBe('Configurações');
 }finally{page.unmount();}
});
