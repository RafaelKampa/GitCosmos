import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import RepositoryOverview from './RepositoryOverview.vue';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import type { CatalogRepository } from '../../../core/catalog/catalog.model';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
let wrapper: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => wrapper?.unmount());
const repositories: CatalogRepository[] = [
  { id: 1, name: 'Alpha', localPath: 'C:/Alpha', workspaceIds: [1], state: 'clean', error: null, status: { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 0, modified: 0, added: 0, deleted: 0, renamed: 0, untracked: 0, conflicted: 0, staged: 0, unstaged: 0, ahead: 2, behind: 0 } },
  { id: 2, name: 'Beta', localPath: 'C:/Beta', workspaceIds: [], state: 'modified', error: null, status: null },
  { id: 3, name: 'Gone', localPath: 'C:/Gone', workspaceIds: [], state: 'unavailable', error: 'Pasta movida', status: null },
];
function render() { wrapper = mount(RepositoryOverview, { props: { repositories, scopeKey: 'all', loading: false }, global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } }); return wrapper; }
it('keeps independent repository execution, completion and uncertain feedback in both list and card views', async () => {
  const page = render(); const loading = useLoadingStore(); const actions = useRepositoryActions();
  const first = loading.begin({ label: 'loadingOperation', repositoryId: 1 }); await page.vm.$nextTick();
  expect(page.findAll('.repository-entry')[0]!.find('.cosmic-spinner-ring').exists()).toBe(true); expect(page.findAll('.repository-entry')[1]!.find('.cosmic-spinner-ring').exists()).toBe(false);
  const second = loading.begin({ label: 'loadingOperation', repositoryId: 2 }); loading.finish(first); await page.vm.$nextTick();
  expect(page.findAll('.repository-entry')[0]!.find('.cosmic-spinner-ring').exists()).toBe(false); expect(page.findAll('.repository-entry')[1]!.find('.cosmic-spinner-ring').exists()).toBe(true);
  loading.uncertain(second); actions.busy[3] = true; useExplorerPreferences().view = 'cards'; await page.vm.$nextTick();
  expect(page.findAll('.repository-entry')[1]!.text()).toContain('Estado não confirmado'); expect(page.findAll('.repository-entry')[1]!.find('.cosmic-spinner-ring').exists()).toBe(false); expect(page.findAll('.repository-entry')[2]!.find('.cosmic-spinner-ring').exists()).toBe(true);
  loading.finish(second); actions.busy[3] = false; await page.vm.$nextTick(); expect(page.findAll('.cosmic-spinner-ring')).toHaveLength(0);
});
it('opens repository controls with the correct workspace scope and uses the saved alias and color', async () => {
  const page = render(); const appearance = useExplorerAppearance(); appearance.names['repository:1'] = 'Custom name'; appearance.setColor('repository:1', 'green'); await page.vm.$nextTick();
  const repository = page.get('.repository-open-link[href="/repositories/1"]');
  expect(repository.text()).toContain('Custom name'); expect(repository.get('strong').attributes('style')).toContain('--gc-success');
  expect(page.findAll('.repository-open-link strong').map(item => item.text())).toEqual(['Beta', 'Custom name', 'Gone']);
  const preferences = useExplorerPreferences(); await repository.trigger('keydown', { key: 'Enter' }); expect(preferences.repositoryContext).toBeNull(); await repository.trigger('contextmenu', { clientX: 10, clientY: 20 }); expect(preferences.repositoryContext).toMatchObject({ repositoryId: 1, workspaceId: 0, name: 'Alpha', x: 10, y: 20 });
  await page.setProps({ workspaceId: 5 }); await page.get('.repository-open-link[href="/workspaces/5/repositories/1"]').trigger('keydown', { key: 'F10', shiftKey: true }); expect(preferences.repositoryContext?.workspaceId).toBe(5); await page.get('input[type=search]').setValue('custom name'); expect(page.findAll('.repository-entry')).toHaveLength(1);
});
it.each([undefined, 5])('always opens a repository in history from lists or cards (workspace=%s)', async workspaceId => {
  const page = render(); await page.setProps({ workspaceId }); const preferences = useExplorerPreferences();
  for (const mode of ['list', 'cards'] as const) {
    preferences.view = mode; preferences.repositoryTabs[1] = 'changes'; await page.vm.$nextTick(); await page.get('.repository-open-link').trigger('click');
    expect(preferences.repositoryTabs[1]).toBe('history'); expect(page.get('.repository-open-link').attributes('href')).toBe(workspaceId ? '/workspaces/5/repositories/1' : '/repositories/1');
  }
});
it('marks names with local changes and removes the dot when the repository is clean', async () => {
  const page = render(); expect(page.findAll('.local-changes-dot')).toHaveLength(0);
  await page.setProps({ repositories: [{ ...repositories[0]!, state: 'conflicted', status: { ...repositories[0]!.status!, changedFiles: 2, conflicted: 1 } }] });
  expect(page.get('.repository-open-link strong').classes()).toContain('has-local-changes'); expect(page.findAll('.local-changes-dot')).toHaveLength(1);
  await page.setProps({ repositories }); expect(page.findAll('.local-changes-dot')).toHaveLength(0);
});
it('keeps selection independent from navigation and applies select-all only to visible rows', async () => {
  const page = render(); const preferences = useExplorerPreferences();
  expect(page.get('.repository-open-link').attributes('href')).toBe('/repositories/1');
  await page.get('.repository-entry input').setValue(true); expect(preferences.selected.all).toEqual([1]);
  await page.get('input[type="search"]').setValue('Beta'); await page.get('.bulk-toolbar input').setValue(true);
  expect(preferences.selected.all).toEqual([1, 2]); await page.get('.bulk-toolbar input').setValue(false); expect(preferences.selected.all).toEqual([1]);
  await page.get('input[type="search"]').setValue(''); expect(page.findAll('.repository-entry')).toHaveLength(3);
  await page.setProps({ workspaceId: 5 }); expect(page.get('.repository-open-link').attributes('href')).toBe('/workspaces/5/repositories/1');
});
it('combines search, status, favorites and sorting across list/cards without losing selection', async () => {
  const page = render(); const preferences = useExplorerPreferences();
  await page.get('.favorite-action').trigger('click'); await page.get('.repository-filters > .icon-action').trigger('click');
  expect(page.findAll('.repository-entry')).toHaveLength(1);
  await page.get('.favorite-action').trigger('click'); expect(page.text()).toContain('Nenhum repositório corresponde');
  await page.get('.empty-panel button').trigger('click'); expect(page.findAll('.repository-entry')).toHaveLength(3);
  await page.get('select[aria-label="Filtrar por estado"]').setValue('modified'); expect(page.findAll('.repository-entry')).toHaveLength(1);
  await page.get('select[aria-label="Filtrar por estado"]').setValue('all'); await page.get('select[aria-label="Ordenar por nome"]').setValue('descending');
  expect(page.get('.repository-open-link strong').text()).toBe('Gone');
  await page.get('.view-toggle button:last-child').trigger('click'); expect(preferences.view).toBe('cards');
  await page.get('.view-toggle button:first-child').trigger('click'); expect(preferences.view).toBe('list');
  expect(page.text()).toContain('Pasta movida');
});
it('renders unknown, detached, conflicting, tracking and loading states honestly', async () => {
  const page = render();
  const previousMetrics = page.findAll('.metric-tile dd').map(item => item.text());
  await page.setProps({ loading: true }); expect(page.findAll('.metric-tile dd').map(item => item.text())).toEqual(previousMetrics);
  expect(page.findAll('.repository-entry')).toHaveLength(repositories.length);
  await page.setProps({ repositories: [] }); expect(page.get('.metric-tile dd').text()).toBe('—');
  expect(page.get('[role="status"]').text()).toContain('Consultando');
  await page.setProps({ loading: false, repositories: [ { ...repositories[0]!, state: 'conflicted', status: { ...repositories[0]!.status!, isDetached: true, behind: 3 } }, { ...repositories[1]!, state: 'unknown' } ] });
  expect(page.text()).toContain('HEAD destacado'); expect(page.text()).toContain('Não consultado');
  expect(page.findAll('.metric-tile dd').map(item => item.text())).toEqual(['2','1','1','1']);
});
