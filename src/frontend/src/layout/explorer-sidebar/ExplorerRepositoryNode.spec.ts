import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import ExplorerRepositoryNode from './ExplorerRepositoryNode.vue';
import ExplorerSidebar from './ExplorerSidebar.vue';
import RepositoryGroupActions from '../../features/repositories/repository-groups/RepositoryGroupActions.vue';
import RepositoryContextMenu from './RepositoryContextMenu.vue';
import WorkspaceContextMenu from './WorkspaceContextMenu.vue';

import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useRepositoryActions } from '../../core/repositories/repository-actions.store';
import {useLoadingStore} from '../../core/loading/loading.store';
import { useLanguageStore } from '../../core/i18n/language.store';
import RepositoryBranches from '../../features/repositories/repository-branches/RepositoryBranches.vue';
import RepositoryStashes from '../../features/repositories/repository-stashes/RepositoryStashes.vue';
import branchIcon from '../../shared/assets/icons/actions/cosmic-violet/git-branch-cosmic-violet.svg';
import remoteIcon from '../../shared/assets/icons/actions/cosmic-violet/git-remotes-cosmic-violet.svg';
import tagIcon from '../../shared/assets/icons/actions/cosmic-violet/git-tags-cosmic-violet.svg';
import stashIcon from '../../shared/assets/icons/actions/cosmic-violet/git-stashes-cosmic-violet.svg';
import submoduleIcon from '../../shared/assets/icons/actions/cosmic-violet/git-submodules-cosmic-violet.svg';
let view: VueWrapper | undefined;
it('keeps fetch idle and available during background reads but blocks actual and uncertain mutations',async()=>{
 localStorage.clear();setActivePinia(createPinia());const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});
 view=mount(ExplorerRepositoryNode,{props:{repositoryId:2,workspaceId:1,name:'Repo',to:'/workspaces/1/repositories/2',active:false},global:{plugins:[router]}});
 const loading=useLoadingStore(),read=loading.begin({repositoryId:2,label:'changesLoading',mutation:false});await flushPromises();
 expect(view.get('.repository-fetch').attributes('disabled')).toBeUndefined();expect(view.findComponent({name:'CosmicProgressSpinner'}).exists()).toBe(false);
 const write=loading.begin({repositoryId:2,label:'loadingOperation',mutation:true});await flushPromises();expect(view.get('.repository-fetch').attributes('disabled')).toBeDefined();expect(view.get('.repository-fetch').attributes('aria-busy')).toBe('true');
 loading.uncertain(write);await flushPromises();expect(view.get('.repository-fetch').attributes('disabled')).toBeDefined();expect(view.findComponent({name:'CosmicProgressSpinner'}).exists()).toBe(false);
 loading.finish(write);loading.finish(read);await flushPromises();expect(view.get('.repository-fetch').attributes('disabled')).toBeUndefined();
});
it('expands only configured submenus on each opening while permitting manual collapse',async()=>{
 localStorage.clear();setActivePinia(createPinia());const settings=useUserPreferences();settings.autoExpandGroups=['tags','remotes'];const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});
 view=mount(ExplorerRepositoryNode,{props:{repositoryId:2,workspaceId:1,name:'Repo',to:'/workspaces/1/repositories/2',active:false},global:{plugins:[router],stubs:{RepositoryBranches:true,RepositoryStashes:true,RepositoryResources:true,RepositoryGroupActions:true}}});
 await view.get('.repository-toggle').trigger('click');await flushPromises();let groups=view.findAll('details');expect(groups.map(group=>(group.element as HTMLDetailsElement).open)).toEqual([false,true,true,false,false]);
 const tags=groups[2]!.element as HTMLDetailsElement;tags.open=false;await groups[2]!.trigger('toggle');await flushPromises();expect((view.findAll('details')[2]!.element as HTMLDetailsElement).open).toBe(false);
 await view.get('.repository-toggle').trigger('click');settings.autoExpandGroups=['stashes','submodules'];await view.get('.repository-toggle').trigger('click');await flushPromises();groups=view.findAll('details');expect(groups.map(group=>(group.element as HTMLDetailsElement).open)).toEqual([false,false,false,true,true]);
});
it('opens each Git resource header menu with right click or keyboard and keeps the sidebar fetch button single', async () => {
  localStorage.clear(); setActivePinia(createPinia()); const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] }); view = mount(ExplorerRepositoryNode, { props: { repositoryId: 2, workspaceId: 1, name: 'Repo', to: '/workspaces/1/repositories/2', active: false }, global: { plugins: [router], stubs: { RepositoryBranches: true, RepositoryStashes: true, RepositoryResources: true, RepositoryGroupActions: true, RepositoryContextMenu: true } } }); await view.get('.repository-toggle').trigger('click');
  for (const [index, group] of [[0, 'branches'], [1, 'remotes'], [2, 'tags'], [4, 'submodules']] as const) { await view.findAll('summary')[index]!.trigger('contextmenu', { clientX: 123, clientY: 234 }); expect(view.getComponent(RepositoryGroupActions).props()).toMatchObject({ repositoryId: 2, workspaceId: 1, group, x: 123, y: 234 }); view.getComponent(RepositoryGroupActions).vm.$emit('close'); await flushPromises(); }
  await view.get('summary').trigger('keydown', { key: 'Enter' }); expect(view.findComponent(RepositoryGroupActions).exists()).toBe(false); await view.get('summary').trigger('keydown', { key: 'F10', shiftKey: true }); expect(view.findComponent(RepositoryGroupActions).exists()).toBe(true); view.getComponent(RepositoryGroupActions).vm.$emit('close'); await flushPromises(); await view.findAll('summary')[3]!.trigger('contextmenu'); expect(view.findComponent(RepositoryGroupActions).exists()).toBe(false);
  await view.get('.repository-tree-link').trigger('keydown', { key: 'Enter' }); expect(useExplorerPreferences().repositoryContext).toBeNull(); await view.get('.repository-tree-link').trigger('contextmenu', { clientX: 12, clientY: 34 }); expect(useExplorerPreferences().repositoryContext).toMatchObject({ repositoryId: 2, workspaceId: 1, name: 'Repo', x: 12, y: 34 }); const firstKey = useExplorerPreferences().repositoryContext!.key; await view.get('.repository-tree-link').trigger('keydown', { key: 'ContextMenu' }); expect(useExplorerPreferences().repositoryContext!.key).toBeGreaterThan(firstKey); expect(view.find('.fetch-options').exists()).toBe(false);
});
it('opens workspace controls by mouse and keyboard and applies expansion changes without deleting a workspace', async () => {
  localStorage.clear(); setActivePinia(createPinia()); useExplorerStore().index = { workspaces: [{ id: 1, name: 'One' }], repositories: [] }; view = mount(ExplorerSidebar, { global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, WorkspaceContextMenu: true } } }); const link = view.get('.explorer-workspace-heading a'); await link.trigger('keydown', { key: 'Enter' }); expect(view.findComponent(WorkspaceContextMenu).exists()).toBe(false); await link.trigger('contextmenu', { clientX: 1, clientY: 2 }); expect(view.getComponent(WorkspaceContextMenu).props()).toMatchObject({ workspaceId: 1, name: 'One', x: 1, y: 2 }); view.getComponent(WorkspaceContextMenu).vm.$emit('expand', false); await flushPromises(); expect(view.find('.workspace-search').exists()).toBe(false); view.getComponent(WorkspaceContextMenu).vm.$emit('expand', true); await flushPromises(); expect(view.find('.workspace-search').exists()).toBe(true); view.getComponent(WorkspaceContextMenu).vm.$emit('close'); await flushPromises(); await link.trigger('keydown', { key: 'F10', shiftKey: true }); expect(view.findComponent(WorkspaceContextMenu).exists()).toBe(true);
});
it('keeps the repository action dialog mounted through explorer updates until the operation closes it', async () => { localStorage.clear(); setActivePinia(createPinia()); const preferences = useExplorerPreferences(); view = mount(ExplorerSidebar, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, RepositoryContextMenu: true } } }); preferences.openRepositoryContext({ repositoryId: 10, workspaceId: 1, name: 'Repo', x: 1, y: 2 }); await flushPromises(); const menu = view.getComponent(RepositoryContextMenu); useExplorerStore().index = { workspaces: [], repositories: [] }; await flushPromises(); expect(view.getComponent(RepositoryContextMenu).vm).toBe(menu.vm); menu.vm.$emit('close'); await flushPromises(); expect(preferences.repositoryContext).toBeNull(); });
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
it('opens Branches with the repository, allows collapsing it and reopens it on the next repository expansion',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});view=mount(ExplorerRepositoryNode,{props:{repositoryId:2,workspaceId:1,name:'Repo',to:'/workspaces/1/repositories/2',active:false},global:{plugins:[router],stubs:{RepositoryBranches:true,RepositoryStashes:true,RepositoryResources:true}}});await view.get('.repository-toggle').trigger('click');expect((view.get('details').element as HTMLDetailsElement).open).toBe(true);expect(view.findComponent(RepositoryBranches).exists()).toBe(true);const branches=view.get('details');(branches.element as HTMLDetailsElement).open=false;await branches.trigger('toggle');expect(view.findComponent(RepositoryBranches).exists()).toBe(false);await view.get('.repository-toggle').trigger('click');await view.get('.repository-toggle').trigger('click');expect((view.get('details').element as HTMLDetailsElement).open).toBe(true);expect(view.findAllComponents(RepositoryBranches)).toHaveLength(1);
});
afterEach(() => view?.unmount());

it('places one search above local changes and forwards it to all repository resources', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] });
  view = mount(ExplorerRepositoryNode, { props: { repositoryId: 2, workspaceId: 1, name: 'Repo', to: '/workspaces/1/repositories/2', active: false }, global: { plugins: [router], stubs: { RepositoryBranches: true, RepositoryStashes: true } } });
  await view.get('.repository-toggle').trigger('click'); expect(view.findAll('input[type="search"]')).toHaveLength(1); expect(view.get('.repository-tree-sections > li:first-child input').attributes('placeholder')).toBe('Buscar'); await view.get('input').setValue(' Feature '); await flushPromises();
  expect(view.findAllComponents(RepositoryBranches)).toHaveLength(2); expect(view.getComponent(RepositoryStashes).props()).toMatchObject({ search: ' Feature ' }); for (const component of view.findAllComponents(RepositoryBranches)) expect(component.props()).toMatchObject({ search: ' Feature ' });
  const actions = useRepositoryActions(); actions.errors[2] = 'Fetch failed'; await flushPromises(); expect(view.get('[role=alert]').text()).toBe('Fetch failed');
});

it('filters repository names or paths independently inside each workspace', async () => {
  const explorer = useExplorerStore(); explorer.index = { workspaces: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }], repositories: [
    { id: 3, name: 'Shared', localPath: 'C:/shared', workspaceIds: [1, 2], status: null, state: 'unknown', error: null },
    { id: 4, name: 'Side', localPath: 'C:/special', workspaceIds: [1], status: null, state: 'unknown', error: null },
    { id: 5, name: 'Solo', localPath: 'C:/solo', workspaceIds: [], status: null, state: 'unknown', error: null },
  ] };
  view = mount(ExplorerSidebar, { global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } });
  const workspaces = view.findAll('.explorer-workspace'); await workspaces[0]!.get('input').setValue(' SPECIAL '); expect(workspaces[0]!.findAllComponents(ExplorerRepositoryNode).map((component: VueWrapper) => component.props())).toEqual([expect.objectContaining({ name: 'Side' })]); expect(workspaces[1]!.findAllComponents(ExplorerRepositoryNode)).toHaveLength(1);
  await workspaces[1]!.get('input').setValue('missing'); expect(workspaces[1]!.findAllComponents(ExplorerRepositoryNode)).toHaveLength(0); expect(view.find('.explorer-ungrouped').text()).toContain('Solo'); await workspaces[0]!.get('input').setValue(''); expect(workspaces[0]!.findAllComponents(ExplorerRepositoryNode)).toHaveLength(2);
});

it('expands without navigating, offers resource groups and preserves contextual navigation', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }, { path: '/workspaces/1/repositories/2', component: { template: '<div />' } }] });
  await router.push('/'); await router.isReady();
  view = mount(ExplorerRepositoryNode, { props: { repositoryId: 2, workspaceId: 1, name: 'Repo', to: '/workspaces/1/repositories/2', active: false }, global: { plugins: [router], stubs: { RepositoryBranches: true, RepositoryStashes: true } } });
  expect(view.find('.repository-tree-sections').exists()).toBe(false);
  await view.get('.repository-toggle').trigger('click');
  expect(router.currentRoute.value.path).toBe('/');
  expect(view.get('.repository-toggle').attributes('aria-expanded')).toBe('true');
  expect(view.get('.repository-toggle').attributes('aria-controls')).toBe(view.get('.repository-tree-sections').attributes('id'));
  expect(view.findAll('summary').map(item => item.text())).toEqual(['Branches', 'Remotes', 'Tags', 'Stashes', 'Submódulos']);
  expect(view.findAll('summary .branch-icon')).toHaveLength(1);
  expect(view.get('summary .branch-icon').attributes('src')).toBe(branchIcon);
  expect(view.findAll('summary .git-icon').map(icon => icon.attributes('src'))).toEqual([branchIcon, remoteIcon, tagIcon, stashIcon, submoduleIcon]);
  expect(view.findAll('summary .material-icon')).toHaveLength(0);
  expect(view.get('.repository-toggle .material-icon').attributes('data-icon')).toBe('expand_more');
  expect(view.findAll('details')).toHaveLength(5);
  const stashes = view.findAll('details')[3]!; (stashes.element as HTMLDetailsElement).open = true; await stashes.trigger('toggle'); expect(view.getComponent(RepositoryStashes).props()).toMatchObject({ repositoryId: 2, workspaceId: 1 }); (stashes.element as HTMLDetailsElement).open = false; await stashes.trigger('toggle'); expect(view.findComponent(RepositoryStashes).exists()).toBe(false);
  expect(view.getComponent(RepositoryBranches).props('remoteMode')).toBe(false);
  const group = view.get('details'); (group.element as HTMLDetailsElement).open = true; await group.trigger('toggle');
  expect(view.getComponent(RepositoryBranches).props()).toMatchObject({ repositoryId: 2, workspaceId: 1, remoteMode: false });
  (group.element as HTMLDetailsElement).open = false; await group.trigger('toggle');
  expect(view.findComponent(RepositoryBranches).exists()).toBe(false);
  const remotes = view.findAll('details')[1]!; (remotes.element as HTMLDetailsElement).open = true; await remotes.trigger('toggle');
  expect(view.getComponent(RepositoryBranches).props()).toMatchObject({ repositoryId: 2, workspaceId: 1, remoteMode: true });
  (remotes.element as HTMLDetailsElement).open = false; await remotes.trigger('toggle');
  expect(view.text()).not.toContain('próximos incrementos');
  await view.findAll('.repository-section-link')[1]!.trigger('click'); await flushPromises();
  expect(useExplorerPreferences().repositoryTabs[2]).toBe('history'); expect(router.currentRoute.value.path).toBe('/workspaces/1/repositories/2');
  await view.findAll('.repository-section-link')[0]!.trigger('click'); await flushPromises();
  expect(useExplorerPreferences().repositoryTabs[2]).toBe('changes');
  await view.get('.repository-tree-link').trigger('click'); await flushPromises(); expect(useExplorerPreferences().repositoryTabs[2]).toBe('history');
  await view.setProps({ active: true }); expect(view.get('.repository-tree-link').attributes('aria-current')).toBe('page');
  expect(view.get('.repository-tree-heading').classes()).toContain('explorer-active');
  useLanguageStore().setLanguage('en'); await flushPromises(); expect(view.text()).toContain('Local changes'); expect(view.text()).toContain('Submodules');
  await view.get('.repository-toggle').trigger('click'); expect(view.find('.repository-tree-sections').exists()).toBe(false);
  expect(view.get('.repository-tree-link').attributes('href')).toBe('/workspaces/1/repositories/2');
});

it('keeps independent repository expansion in each workspace and for ungrouped entries', async () => {
  const explorer = useExplorerStore();
  explorer.index = { workspaces: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }], repositories: [
    { id: 3, name: 'Shared', localPath: 'C:/repo', workspaceIds: [1, 2], status: null, state: 'unknown', error: null },
    { id: 4, name: 'Solo', localPath: 'C:/solo', workspaceIds: [], status: null, state: 'unknown', error: null },
  ] };
  const refresh = vi.spyOn(explorer, 'refresh');
  view = mount(ExplorerSidebar, { props: { activeRepositoryId: 4 }, global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } });
  const nodes = view.findAllComponents(ExplorerRepositoryNode);
  expect(nodes[0]!.props('workspaceId')).toBe(1); expect(nodes[2]!.props('workspaceId')).toBe(0);
  await nodes[0]!.get('.repository-toggle').trigger('click');
  expect(nodes[1]!.find('.repository-tree-sections').exists()).toBe(false);
  await nodes[2]!.get('.repository-toggle').trigger('click');
  expect(nodes[2]!.get('.repository-tree-link').attributes('href')).toBe('/repositories/4');
  expect(nodes[2]!.get('.repository-tree-link').attributes('aria-current')).toBe('page');
  const workspace = view.get('.explorer-workspace');
  await workspace.get('.tree-toggle').trigger('click'); await workspace.get('.tree-toggle').trigger('click');
  expect(view.findAllComponents(ExplorerRepositoryNode)[0]!.get('.repository-toggle').attributes('aria-expanded')).toBe('true');
  expect(refresh).not.toHaveBeenCalled();
});
it('marks every workspace containing local changes and clears all indicators after a clean snapshot', async () => {
  const explorer = useExplorerStore();
  const status = { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 1, modified: 0, added: 0, deleted: 0, renamed: 0, untracked: 1, conflicted: 0, staged: 0, unstaged: 1 };
  explorer.index = { workspaces: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }], repositories: [
    { id: 3, name: 'Shared', localPath: 'C:/repo', workspaceIds: [1, 2], status, state: 'modified', error: null },
    { id: 4, name: 'Solo', localPath: 'C:/solo', workspaceIds: [], status, state: 'modified', error: null },
  ] };
  const actions = useRepositoryActions(); const refresh = vi.spyOn(actions, 'fetch').mockResolvedValue();
  view = mount(ExplorerSidebar, { global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } });
  expect(view.findAll('.repository-tree-link.has-local-changes')).toHaveLength(3);
  expect(view.findAll('.explorer-workspace-heading .local-changes-dot')).toHaveLength(2);
  await view.get('.tree-toggle').trigger('click'); expect(view.findAll('.explorer-workspace-heading .local-changes-dot')).toHaveLength(2);
  await view.get('.repository-fetch').trigger('click'); expect(refresh).toHaveBeenCalledWith(3, 2);
  expect(view.find('.fetch-options').exists()).toBe(false);
  actions.busy[3] = true; await flushPromises(); expect(view.get('.repository-fetch').attributes('disabled')).toBeDefined();
  explorer.index = { ...explorer.index, repositories: explorer.index.repositories.map(repo => ({ ...repo, status: { ...status, changedFiles: 0 }, state: 'clean' })) };
  await flushPromises(); expect(view.findAll('.local-changes-dot')).toHaveLength(0); expect(view.findAll('.has-local-changes')).toHaveLength(0);
});
