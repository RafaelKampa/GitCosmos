import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import AppHeader from './app-header/AppHeader.vue';
import ExplorerSidebar from './explorer-sidebar/ExplorerSidebar.vue';
import OperationsDrawer from './operations-drawer/OperationsDrawer.vue';
import ApplicationLayout from './application-layout/ApplicationLayout.vue';
import SettingsPage from '../features/settings/SettingsPage.vue';
import PrimeVue from 'primevue/config';
import { useExplorerStore } from '../core/catalog/explorer.store';
import { useExplorerPreferences } from '../core/preferences/explorer-preferences.store';
import { CatalogApiService } from '../core/catalog/catalog-api.service';
import { useExplorerAppearance } from '../core/preferences/explorer-appearance.store';
import { useLanguageStore } from '../core/i18n/language.store';
import nexusIcon from '../shared/assets/icons/actions/cosmic-violet/git-workspace-cosmic-violet.svg';
import repositoriesIcon from '../shared/assets/icons/actions/cosmic-violet/git-all-repositories-cosmic-violet.svg';
let wrapper: VueWrapper | undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>wrapper?.unmount());
const links={RouterLink:{props:['to'],template:'<a :href="to"><slot /></a>'}};
it('keeps the existing transparent logo and allows collapsing Explorer',async()=>{
  wrapper=mount(AppHeader,{global:{plugins:[PrimeVue],stubs:links}});expect(wrapper.get('img').attributes('src')).toContain('Logo_GitCosmos.png');await wrapper.get('.explorer-toggle').trigger('click');expect(useExplorerPreferences().collapsed).toBe(true);expect(wrapper.get('.settings-link').attributes('href')).toBe('/settings');expect(wrapper.find('.header-controls .language-switcher').exists()).toBe(false);
});
it('expands workspaces, shows ungrouped repositories and offers retry and operations',async()=>{
  const store=useExplorerStore();store.index={workspaces:[{id:1,name:'Team'}],repositories:[{id:2,name:'Repo',localPath:'C:/repo',workspaceIds:[1],state:'unknown',status:null,error:null},{id:3,name:'Solo',localPath:'C:/solo',workspaceIds:[],state:'unknown',status:null,error:null}]};
  const refresh=vi.spyOn(store,'refresh').mockResolvedValue();wrapper=mount(ExplorerSidebar,{global:{stubs:links}});
  expect(wrapper.get('a[href="/repositories/3"]').text()).toContain('Solo');await wrapper.get('.tree-toggle').trigger('click');expect(wrapper.find('a[href="/workspaces/1/repositories/2"]').exists()).toBe(false);await wrapper.get('.tree-toggle').trigger('click');expect(wrapper.get('a[href="/workspaces/1/repositories/2"]').text()).toBe('Repo');
  await wrapper.get('.operations-toggle').trigger('click');expect(useExplorerPreferences().operationsOpen).toBe(true);
  store.loading=true;store.error='Offline';await flushPromises();expect(wrapper.text()).toContain('Carregando catálogo');await wrapper.get('.explorer-feedback button').trigger('click');expect(refresh).toHaveBeenCalled();
  store.loading=false;store.error='';store.index={workspaces:[],repositories:[]};useExplorerPreferences().collapsed=true;await flushPromises();expect(wrapper.text()).not.toContain('Nenhum workspace cadastrado');expect(wrapper.text()).not.toContain('Sem workspace');expect(wrapper.get('.explorer-section-label').text()).toBe('Repositórios');expect(wrapper.find('.explorer-heading').exists()).toBe(false);
});
it('does not fabricate operation results and can close the route-independent drawer',async()=>{
  const preferences=useExplorerPreferences();wrapper=mount(OperationsDrawer,{global:{plugins:[PrimeVue]}});expect(wrapper.find('section').exists()).toBe(false);preferences.operationsOpen=true;await flushPromises();expect(wrapper.text()).toContain('Nenhuma operação em lote');await wrapper.get('.operation-history-close').trigger('click');expect(preferences.operationsOpen).toBe(false);
});
it('keeps settings focused on accounts and profiles without duplicate appearance controls',async()=>{
  useExplorerPreferences().sidebarWidth=320;
  wrapper=mount(SettingsPage,{global:{stubs:{...links,GitInstallationSettings:true,UserPreferenceSettings:true,ProfileSettings:true,AccountSettings:true,SshKeySettings:true,WorkspaceHistorySettings:true,PreferenceSettings:true,DesktopSettings:true}}});
  for(const section of ['user-preference-settings','account-settings','ssh-key-settings','profile-settings','workspace-history-settings','preference-settings','desktop-settings'])expect(wrapper.find(`${section}-stub`).exists()).toBe(true);
  expect(wrapper.find('.appearance-controls').exists()).toBe(false);expect(wrapper.find('.theme-switcher').exists()).toBe(false);expect(wrapper.find('.language-switcher').exists()).toBe(false);
  expect(wrapper.find('input[type="range"]').exists()).toBe(false);expect(wrapper.find('a[href="/connection"]').exists()).toBe(false);expect(useExplorerPreferences().sidebarWidth).toBe(320);
});
it('resolves breadcrumbs from actual catalog data and preserves shell state across routes',async()=>{
  const index={workspaces:[{id:1,name:'Team'}],repositories:[{id:2,name:'Repo',localPath:'C:/repo',workspaceIds:[1],state:'unknown' as const,status:null,error:null}]};
  vi.spyOn(CatalogApiService.prototype,'getExplorer').mockResolvedValue({success:true,result:index,errors:[],messages:[]});
  const blank={emits:['catalog-changed'],template:'<button class="catalog-change-probe" @click="$emit(\'catalog-changed\')">change</button>'};const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:blank},{path:'/repositories',component:blank},{path:'/repositories/:repositoryId',component:blank},{path:'/workspaces',component:blank},{path:'/workspaces/:id',component:blank},{path:'/workspaces/:workspaceId/statistics',component:blank},{path:'/workspaces/:workspaceId/repositories/:repositoryId/statistics',component:blank},{path:'/workspaces/:workspaceId/repositories/:repositoryId',component:blank},{path:'/settings',component:blank},{path:'/connection',component:blank}]});
  await router.push('/');await router.isReady();wrapper=mount(ApplicationLayout,{global:{plugins:[router,PrimeVue],stubs:{OperationMonitor:true}}});await flushPromises();expect(wrapper.get('.breadcrumbs').text()).toContain('Nexus');
  useExplorerPreferences().collapsed = false; await flushPromises();
  await wrapper.get('.sidebar-resize').trigger('keydown', { key: 'ArrowRight' });
  expect(useExplorerPreferences().sidebarWidth).toBe(276);
  await wrapper.get('.catalog-change-probe').trigger('click'); await flushPromises();
  for(const [path,label]of[['/repositories','Todos os repositórios'],['/repositories/2','Repo'],['/repositories/999','Repositório'],['/workspaces','Gerenciar workspaces'],['/workspaces/1','Team'],['/workspaces/1/statistics','Team'],['/workspaces/1/repositories/2/statistics','Repo'],['/workspaces/1/repositories/2','Repo'],['/workspaces/999','Workspaces'],['/settings','Configurações'],['/connection','Conexão']]){await router.push(path!);await flushPromises();expect(wrapper.get('.breadcrumbs').text()).toContain(label!);}
  const store=useExplorerStore();store.loading=true;await flushPromises();expect(wrapper.get('footer').text()).toContain('Consultando');store.loading=false;store.error='Offline';await flushPromises();expect(wrapper.get('footer').text()).toContain('Indisponível');
  useExplorerAppearance().names['repository:2']='Renamed Repo';
  await router.push('/workspaces/1/repositories/2');await flushPromises();
  expect(wrapper.get('.breadcrumbs').text().replace(/\s/g,'')).toBe('Nexus/Team/RenamedRepo');
  expect(wrapper.get('.breadcrumbs a[href="/workspaces/1"]').text()).toBe('Team');
  await router.push('/repositories/2');await flushPromises();
  expect(wrapper.get('.breadcrumbs').text()).toContain('Team');
  store.index={...store.index,repositories:[{...store.index.repositories[0]!,workspaceIds:[1,2]}]};await flushPromises();
  expect(wrapper.find('.breadcrumbs a[href="/workspaces/1"]').exists()).toBe(false);
  store.index={...store.index,repositories:[{...store.index.repositories[0]!,workspaceIds:[]}]};await flushPromises();
  expect(wrapper.get('.breadcrumbs').text()).toContain('Renamed Repo');
  await router.push('/');await flushPromises();expect(wrapper.get('.breadcrumbs').text()).toBe('Nexus');
});

it.each(['pt-BR','en','es'])('uses Nexus and the supplied navigation icons without workspace headings in %s',async language=>{
  useLanguageStore().setLanguage(language);const store=useExplorerStore();
  store.index={workspaces:[],repositories:[{id:3,name:'Solo',localPath:'C:/solo',workspaceIds:[],state:'unknown',status:null,error:null}]};
  wrapper=mount(ExplorerSidebar,{global:{stubs:links}});
  expect(wrapper.get('a[href="/"]').text()).toBe('Nexus');
  expect(wrapper.get('a[href="/"] img').attributes('src')).toBe(nexusIcon);
  expect(wrapper.get('a[href="/repositories"] img').attributes('src')).toBe(repositoriesIcon);
  expect(wrapper.get('.explorer-section-label').text()).toBe(useLanguageStore().t('repositoriesMetric'));
  expect(wrapper.find('a[href="/workspaces"]').exists()).toBe(false);
  expect(wrapper.find('a[href="/repositories/3"]').exists()).toBe(true);
  store.index={...store.index,workspaces:[{id:1,name:'Team'}]};await flushPromises();
  expect(wrapper.find('a[href="/workspaces"]').exists()).toBe(true);
  expect(wrapper.findAll('.explorer-section-label').map(node=>node.text())).toContain(useLanguageStore().t('ungrouped'));
});
