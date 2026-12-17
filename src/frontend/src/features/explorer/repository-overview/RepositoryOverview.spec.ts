import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import BatchOperationDialog from '../../repositories/batch-operation-dialog/BatchOperationDialog.vue';
import { useBatchOperationStore } from '../../../core/repositories/batch-operation.store';
import { createPinia, setActivePinia } from 'pinia';
import RepositoryOverview from './RepositoryOverview.vue';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import type { CatalogRepository } from '../../../core/catalog/catalog.model';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { BatchOperationService } from '../../../core/repositories/batch-operation.service';
import { OperationApiService } from '../../../core/operations/operation-api.service';
import { useRepositoryOrder } from '../../../core/preferences/repository-order.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import chevronDown from '../../../shared/assets/icons/actions/cosmic-violet/git-chevron-down.svg';
let wrapper: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { wrapper?.unmount(); vi.restoreAllMocks(); });
const repositories: CatalogRepository[] = [
  { id: 1, name: 'Alpha', localPath: 'C:/Alpha', workspaceIds: [1], state: 'clean', error: null, status: { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 0, modified: 0, added: 0, deleted: 0, renamed: 0, untracked: 0, conflicted: 0, staged: 0, unstaged: 0, ahead: 2, behind: 0 } },
  { id: 2, name: 'Beta', localPath: 'C:/Beta', workspaceIds: [], state: 'modified', error: null, status: null },
  { id: 3, name: 'Gone', localPath: 'C:/Gone', workspaceIds: [], state: 'unavailable', error: 'Pasta movida', status: null },
];
function render() { wrapper = mount(RepositoryOverview, { props: { repositories, scopeKey: 'all', loading: false }, global: { plugins: [PrimeVue], stubs: { teleport: true, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } }); return wrapper; }
function selectComponent(page: VueWrapper, selector: string) { return page.findAllComponents(Select).find(component => component.element.matches(selector))!; }
async function chooseFilter(page: VueWrapper, selector: string, value: string) { selectComponent(page, selector).vm.$emit('update:modelValue', value); await page.vm.$nextTick(); }
it.each([
  ['pt-BR','Ordenação manual','Todos os estados'],['en','Manual order','All statuses'],['es','Orden manual','Todos los estados'],
] as const)('uses translated PrimeVue filters and retains the saved manual order in %s',async(language,manualLabel,allLabel)=>{
  const page=render();await page.setProps({workspaceId:5});const i18n=useLanguageStore();i18n.setLanguage(language);await page.vm.$nextTick();
  const status=selectComponent(page,'.repository-status-filter'),sort=selectComponent(page,'.repository-sort-filter');
  expect(page.findAllComponents(Select)).toHaveLength(3);expect(page.find('.repository-filters select').exists()).toBe(false);
  expect(status.props('ariaLabel')).toBe(i18n.t('filterStatus'));expect(sort.props('ariaLabel')).toBe(i18n.t('sortRepositories'));
  expect(status.props('options')).toEqual([{value:'all',label:allLabel},...(['clean','modified','conflicted','unavailable','unknown'] as const).map(value=>({value,label:i18n.t(({clean:'gitClean',modified:'gitModified',conflicted:'gitConflicted',unavailable:'gitUnavailable',unknown:'statusUnknown'} as const)[value])}))]);
  expect(sort.props('options')).toEqual([{value:'manual',label:manualLabel},{value:'name',label:'A → Z'},{value:'descending',label:'Z → A'}]);
  await page.get('.repository-entry input').setValue(true);useRepositoryOrder().save('all',[3,1,2]);await page.vm.$nextTick();expect(page.findAll('.repository-entry').map(row=>row.attributes('data-repository-id'))).toEqual(['3','1','2']);
  await chooseFilter(page,'.repository-status-filter','modified');expect(page.findAll('.repository-entry')).toHaveLength(1);expect(page.get('.repository-entry').attributes('data-repository-id')).toBe('2');
  await chooseFilter(page,'.repository-status-filter','all');await chooseFilter(page,'.repository-sort-filter','name');expect(page.findAll('.repository-entry').map(row=>row.attributes('data-repository-id'))).toEqual(['1','2','3']);
  await chooseFilter(page,'.repository-sort-filter','manual');expect(page.findAll('.repository-entry').map(row=>row.attributes('data-repository-id'))).toEqual(['3','1','2']);expect(useExplorerPreferences().selected.all).toEqual([1]);
});
it('opens all four batch actions with selected or all repositories and keeps the workspace scope', async () => {
  const page = render(); await page.setProps({ workspaceId: 5 });
  expect(page.get('.bulk-toolbar > label').text()).toBe('Selecionar todos os repositórios visíveis');
  expect(page.get('.bulk-actions .batch-selection-card').text()).toContain('0');
  expect(selectComponent(page,'.batch-scope').props('options')).toEqual([{ value: 'selected', label: 'Selecionados' }, { value: 'all', label: 'Todos' }]);
  expect(selectComponent(page,'.batch-scope').props('modelValue')).toBe('all');
  expect(page.get('.bulk-actions button').attributes('disabled')).toBeUndefined();
  await page.get('.bulk-actions button').trigger('click');
  expect(page.getComponent(BatchOperationDialog).props('initialSelection')).toEqual([1, 2, 3]);
  page.getComponent(BatchOperationDialog).vm.$emit('close'); await page.vm.$nextTick();
  await chooseFilter(page, '.batch-scope', 'selected');
  expect(page.get('.bulk-actions button').attributes('disabled')).toBeDefined();
  await page.get('.repository-entry input').setValue(true);
  expect(useExplorerPreferences().selected.all).toEqual([1]);
  expect(page.get('.bulk-actions .batch-selection-card strong').text()).toBe('1');
  for (const [index, kind] of ['fetch', 'pull', 'push', 'checkout'].entries()) {
    const action = page.findAll('.bulk-actions button')[index]!;
    expect(action.attributes('disabled')).toBeUndefined();
    await action.trigger('click');
    const dialog = page.getComponent(BatchOperationDialog); expect(dialog.props()).toMatchObject({ operation: kind, workspaceId: 5, initialSelection: [1] });
    dialog.vm.$emit('close'); await page.vm.$nextTick();
  }
  await chooseFilter(page, '.batch-scope', 'all'); await page.findAll('.bulk-actions button')[0]!.trigger('click');
  expect(page.getComponent(BatchOperationDialog).props('initialSelection')).toEqual([1, 2, 3]);
  page.getComponent(BatchOperationDialog).vm.$emit('close'); await page.vm.$nextTick();
  const batch = useBatchOperationStore(); batch.rows = [{ id: 1, workspaceId: 5, name: 'Repo', state: 'running', message: '' }]; batch.phase = 'running';
  await page.vm.$nextTick(); const results = page.findAll('.bulk-actions button').at(-1)!; expect(results.attributes('disabled')).toBeUndefined();
  await results.trigger('click'); expect(page.findComponent(BatchOperationDialog).exists()).toBe(true);
});
it('keeps independent repository execution, completion and uncertain feedback in both list and card views', async () => {
  const page = render(); const loading = useLoadingStore(); const actions = useRepositoryActions();
  const first = loading.begin({ label: 'loadingOperation', repositoryId: 1, mutation: true }); await page.vm.$nextTick();
  expect(page.findAll('.repository-entry')[0]!.find('.cosmic-spinner-ring').exists()).toBe(true); expect(page.findAll('.repository-entry')[1]!.find('.cosmic-spinner-ring').exists()).toBe(false);
  const second = loading.begin({ label: 'loadingOperation', repositoryId: 2, mutation: true }); loading.finish(first); await page.vm.$nextTick();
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
  await chooseFilter(page, '.repository-status-filter', 'modified'); expect(page.findAll('.repository-entry')).toHaveLength(1);
  await chooseFilter(page, '.repository-status-filter', 'all'); await chooseFilter(page, '.repository-sort-filter', 'descending');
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
  expect(page.get('.cosmic-loading-section[role="status"]').text()).toContain('Consultando');
  expect(page.get('.batch-selection-card[role="status"] strong').text()).toBe('0');
  await page.setProps({ loading: false, repositories: [ { ...repositories[0]!, state: 'conflicted', status: { ...repositories[0]!.status!, isDetached: true, behind: 3 } }, { ...repositories[1]!, state: 'unknown' } ] });
  expect(page.text()).toContain('HEAD destacado'); expect(page.text()).toContain('Não consultado');
  expect(page.find('.cosmic-loading-section').exists()).toBe(false);
  expect(page.findAll('.metric-tile dd').map(item => item.text())).toEqual(['2','1','1','1']);
});

function rowIds(page: VueWrapper) { return page.findAll('.repository-entry').map(row => Number(row.attributes('data-repository-id'))); }
function row(page: VueWrapper, id: number) { return page.get('.repository-entry[data-repository-id="' + id + '"]'); }
function mockCardGeometry(page: VueWrapper) {
  vi.spyOn(page.get('.repository-collection').element, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 220, height: 220 } as DOMRect);
  for (const item of page.findAll('.repository-entry')) vi.spyOn(item.element, 'getBoundingClientRect').mockImplementation(() => {
    const index = page.findAll('.repository-entry').findIndex(node => node.element === item.element);
    return { left: index % 2 * 110, top: Math.floor(index / 2) * 110, width: 100, height: 100 } as DOMRect;
  });
}
async function hoverCard(page: VueWrapper, id: number, dataTransfer?: unknown) {
  const bounds = row(page, id).element.getBoundingClientRect();
  await row(page, id).trigger('dragover', { clientX: bounds.left + 50, clientY: bounds.top + 50, dataTransfer });
}
it('does not oscillate when repeated drag events hit a card moving beneath a stationary pointer', async () => {
  const page = render(); useExplorerPreferences().view = 'cards'; await page.vm.$nextTick(); mockCardGeometry(page);
  await row(page, 1).trigger('dragstart', { clientX: 50, clientY: 50 });
  for (let frame = 0; frame < 10; frame++) {
    await row(page, frame % 2 ? 1 : 2).trigger('dragover', { clientX: 160, clientY: 50 });
    expect(rowIds(page)).toEqual([2, 1, 3]);
  }
  await page.get('.repository-collection').trigger('dragover', { clientX: 50, clientY: 50 }); expect(rowIds(page)).toEqual([1, 2, 3]);
  await page.get('.repository-collection').trigger('dragover', { clientX: 109, clientY: 50 }); expect(rowIds(page)).toEqual([2, 1, 3]);
  await page.get('.repository-collection').trigger('drop');
  expect(useRepositoryOrder().ordered('all', [1, 2, 3])).toEqual([2, 1, 3]);
});
it('numbers list rows and moves adjacent repositories without changing selection, navigation or alphabetical sorting', async () => {
  const page = render(); const preferences = useExplorerPreferences();
  expect(page.findAll('.repository-position').map(position => position.text())).toEqual(['1', '2', '3']);
  expect(row(page, 1).get('.repository-move-up').attributes('disabled')).toBeDefined();
  expect(row(page, 1).get('.repository-move-up img[data-cosmic-icon="chevron-down"]').attributes('src')).toBe(chevronDown);
  expect(row(page, 1).get('.repository-move-down img').attributes('data-cosmic-tone')).toBe('color');
  expect(row(page, 3).get('.repository-move-down').attributes('disabled')).toBeDefined();
  await row(page, 1).get('input').setValue(true);
  await row(page, 2).get('.repository-move-up').trigger('click');
  expect(rowIds(page)).toEqual([2, 1, 3]); expect(preferences.selected.all).toEqual([1]);
  expect(preferences.repositoryTabs[1]).toBeUndefined();
  expect(page.findAll('.repository-position').map(position => position.text())).toEqual(['1', '2', '3']);
  await row(page, 2).get('.repository-move-down').trigger('click'); expect(rowIds(page)).toEqual([1, 2, 3]);
  await chooseFilter(page, '.repository-sort-filter', 'descending'); expect(rowIds(page)).toEqual([3, 2, 1]);
  await chooseFilter(page, '.repository-sort-filter', 'name'); expect(rowIds(page)).toEqual([1, 2, 3]);
  await row(page, 3).get('.repository-move-up').trigger('click'); expect(rowIds(page)).toEqual([1, 3, 2]);
  expect(selectComponent(page,'.repository-sort-filter').props('modelValue')).toBe('manual');
  await page.get('.view-toggle button:last-child').trigger('click'); expect(page.find('.repository-order-controls').exists()).toBe(false);
  expect(rowIds(page)).toEqual([1, 3, 2]); expect(row(page, 3).get('.repository-position').text()).toBe('2');
});
it('drags cards from their contents, retains the same order in list view and cancels drags without moving anything', async () => {
  const page = render(); useExplorerPreferences().view = 'cards'; await page.vm.$nextTick();
  mockCardGeometry(page);
  const transfer = { effectAllowed: 'none', dropEffect: 'none', setData: vi.fn() };
  expect(row(page, 1).attributes('draggable')).toBe('true');
  expect(row(page, 1).get('.repository-open-link').attributes('draggable')).toBe('false');
  await row(page, 1).get('.repository-open-link').trigger('dragstart', { dataTransfer: transfer });
  expect(transfer.effectAllowed).toBe('move'); expect(transfer.setData).toHaveBeenCalledWith('text/plain', '1');
  expect(row(page, 1).classes()).toContain('is-dragging');
  await hoverCard(page, 3, transfer);
  expect(row(page, 3).classes()).toContain('is-drop-target'); expect(transfer.dropEffect).toBe('move');
  expect(rowIds(page)).toEqual([2, 3, 1]);
  expect(page.findAll('.repository-position').map(position => position.text())).toEqual(['1', '2', '3']);
  expect(localStorage.getItem('gitcosmos.repositoryOrder')).toBeNull();
  expect(useRepositoryOrder().ordered('all', [1, 2, 3])).toEqual([1, 2, 3]);
  await row(page, 3).trigger('drop'); expect(rowIds(page)).toEqual([2, 3, 1]);
  expect(page.find('.is-dragging').exists()).toBe(false); expect(page.find('.is-drop-target').exists()).toBe(false);
  await row(page, 2).trigger('dragstart'); await hoverCard(page, 1);
  expect(rowIds(page)).toEqual([3, 1, 2]);
  await row(page, 2).trigger('dragend');
  expect(rowIds(page)).toEqual([2, 3, 1]); expect(page.find('.is-drop-target').exists()).toBe(false);
  await row(page, 2).trigger('drop'); expect(rowIds(page)).toEqual([2, 3, 1]);
  await row(page, 2).trigger('dragstart'); await hoverCard(page, 2); await row(page, 2).trigger('drop');
  expect(rowIds(page)).toEqual([2, 3, 1]);
  await row(page, 2).trigger('dragstart'); await row(page, 3).trigger('drop'); expect(rowIds(page)).toEqual([2, 3, 1]);
  await page.get('.view-toggle button:first-child').trigger('click'); expect(rowIds(page)).toEqual([2, 3, 1]);
  expect(row(page, 1).get('.repository-position').text()).toBe('3');
});
it('previews only visible slots and restores the saved sequence when filters change before a drop', async () => {
  const page = render(); const preferences = useExplorerPreferences(); preferences.view = 'cards'; preferences.favorites = [1, 3]; preferences.scope('all').favoritesOnly = true;
  await page.vm.$nextTick();
  mockCardGeometry(page);
  await row(page, 3).trigger('dragstart'); await hoverCard(page, 1);
  expect(rowIds(page)).toEqual([3, 1]); expect(page.findAll('.repository-position').map(position => position.text())).toEqual(['1', '3']);
  expect(localStorage.getItem('gitcosmos.repositoryOrder')).toBeNull();
  preferences.scope('all').favoritesOnly = false; await page.vm.$nextTick();
  expect(rowIds(page)).toEqual([1, 2, 3]); expect(document.querySelector('.repository-drag-preview')).toBeNull();
  mockCardGeometry(page);
  await row(page, 1).trigger('dragstart'); await hoverCard(page, 3);
  await page.setProps({ repositories: repositories.slice(0, 2) });
  expect(rowIds(page)).toEqual([1, 2]); expect(document.querySelector('.repository-drag-preview')).toBeNull();
});
it('keeps hidden repository slots and sends selected/all batches in the displayed execution order with workspace scope', async () => {
  const prepare = vi.spyOn(BatchOperationService.prototype, 'prepare').mockImplementation(async (repo, operation) => ({
    state: 'ready', message: '',
    request: { repositoryId: repo.id, workspaceId: repo.workspaceId, operation, name: 'origin', newName: '', remote: 'origin' },
    plan: { operation, name: 'origin', newName: '', sha: 'a'.repeat(40), currentBranch: 'main', token: String(repo.id).repeat(64) },
  }));
  const execute = vi.spyOn(BatchOperationService.prototype, 'execute').mockResolvedValue();
  const submit = vi.spyOn(OperationApiService.prototype, 'start').mockImplementation(async request => ({
    success: true, errors: [], messages: [],
    result: {
      id: request.id, revision: 1, state: 'queued', createdAt: '2026-12-09T12:00:00Z', finishedAt: null, parallelism: request.parallelism,
      items: request.items.map((item, index) => ({
        position: index + 1, repositoryId: item.execution!.request.repositoryId, workspaceId: item.execution!.request.workspaceId,
        name: repositories.find(repo => repo.id === item.execution!.request.repositoryId)!.name,
        operation: item.execution!.request.operation, state: 'queued', profile: 'Work', code: '', startedAt: null, finishedAt: null,
      })),
    },
  }));
  vi.spyOn(useRepositoryActions(), 'invalidate').mockResolvedValue();
  const page = render(); await page.setProps({ workspaceId: 5 }); const preferences = useExplorerPreferences();
  preferences.favorites = [1, 3]; preferences.scope('all').favoritesOnly = true; await page.vm.$nextTick();
  await row(page, 3).get('.repository-move-up').trigger('click');
  expect(rowIds(page)).toEqual([3, 1]); expect(page.findAll('.repository-position').map(position => position.text())).toEqual(['1', '3']);
  await page.get('.bulk-actions button').trigger('click');
  expect(page.getComponent(BatchOperationDialog).props('initialSelection')).toEqual([3, 2, 1]);
  expect((page.getComponent(BatchOperationDialog).props('repositories') as CatalogRepository[]).map(repo => repo.id)).toEqual([3, 2, 1]);
  page.getComponent(BatchOperationDialog).vm.$emit('close'); await page.vm.$nextTick();
  preferences.selected.all = [1, 3]; await chooseFilter(page, '.batch-scope', 'selected');
  await page.get('.bulk-actions button').trigger('click'); expect(page.getComponent(BatchOperationDialog).props('initialSelection')).toEqual([3, 1]);
  await flushPromises();
  await page.getComponent(BatchOperationDialog).get('.batch-review').trigger('click'); await flushPromises();
  expect(prepare.mock.calls.map(call => [call[0].id, call[0].workspaceId])).toEqual([[3, 5], [1, 5]]);
  expect(submit).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
  await page.getComponent(BatchOperationDialog).get('.batch-run').trigger('click'); await flushPromises();
  expect(submit).toHaveBeenCalledOnce();
  expect(submit.mock.calls[0]![0]).toEqual({
    id: useBatchOperationStore().executionId, parallelism: 1,
    items: [3, 1].map(id => ({
      execution: { request: { repositoryId: id, workspaceId: 5, operation: 'fetch', name: 'origin', newName: '', remote: 'origin' }, token: String(id).repeat(64) },
      profileId: null,
    })),
  });
  expect(useBatchOperationStore().rows.map(item => item.id)).toEqual([3, 1]);
  expect(useBatchOperationStore().phase).toBe('running');
  expect(execute).not.toHaveBeenCalled();
});
it('uses the saved order for the exposed workspace Fetch All action even when repositories are filtered', async () => {
  const page = render(); await page.setProps({ workspaceId: 5 });
  await row(page, 3).get('.repository-move-up').trigger('click');
  await page.get('input[type=search]').setValue('Alpha');
  (page.vm as unknown as { openBatch: (kind: 'fetch', all: boolean) => void }).openBatch('fetch', true); await page.vm.$nextTick();
  expect(page.getComponent(BatchOperationDialog).props('initialSelection')).toEqual([1, 3, 2]);
});
it('rejects external, list-mode and busy drags and supports bounded keyboard movement in cards', async () => {
  const page = render(); const preferences = useExplorerPreferences();
  const external = new Event('dragover', { bubbles: true, cancelable: true }); row(page, 1).element.dispatchEvent(external);
  expect(external.defaultPrevented).toBe(false); await row(page, 1).trigger('drop');
  const listDrag = new Event('dragstart', { bubbles: true, cancelable: true }); row(page, 1).element.dispatchEvent(listDrag);
  expect(listDrag.defaultPrevented).toBe(true);
  preferences.view = 'cards'; await page.vm.$nextTick();
  await row(page, 1).trigger('keydown', { key: 'ArrowUp', altKey: true }); expect(rowIds(page)).toEqual([1, 2, 3]);
  await row(page, 1).trigger('keydown', { key: 'ArrowDown', altKey: true }); expect(rowIds(page)).toEqual([2, 1, 3]);
  await row(page, 3).trigger('dragstart'); preferences.view = 'list'; await page.vm.$nextTick();
  await row(page, 1).trigger('dragover'); await row(page, 1).trigger('drop'); expect(rowIds(page)).toEqual([2, 1, 3]);
  const batch = useBatchOperationStore(); batch.phase = 'running'; await page.vm.$nextTick();
  expect(row(page, 1).get('.repository-move-up').attributes('disabled')).toBeDefined();
  await row(page, 1).trigger('keydown', { key: 'ArrowUp', altKey: true }); expect(rowIds(page)).toEqual([2, 1, 3]);
  preferences.view = 'cards'; await page.vm.$nextTick();
  await row(page, 1).trigger('dragstart'); expect(page.find('.is-dragging').exists()).toBe(false);
  batch.phase = 'idle'; await page.vm.$nextTick(); await row(page, 1).trigger('dragstart');
  batch.phase = 'running'; await page.vm.$nextTick();
  const busyOver = new Event('dragover', { bubbles: true, cancelable: true }); row(page, 3).element.dispatchEvent(busyOver);
  expect(busyOver.defaultPrevented).toBe(false); await row(page, 3).trigger('drop'); expect(rowIds(page)).toEqual([2, 1, 3]);
  batch.phase = 'idle'; await page.setProps({ loading: true }); expect(row(page, 1).attributes('draggable')).toBe('false');
  await page.setProps({ loading: false }); expect(row(page, 1).attributes('draggable')).toBe('true');
  expect(useRepositoryOrder().ordered('workspace:other', [1, 2, 3])).toEqual([1, 2, 3]);
});
it('keeps only visible-row selection when batch actions are supplied by the workspace header',async()=>{
 const page=render();await page.setProps({workspaceId:5,scopeKey:'workspace:5',batchActions:false});expect(page.find('.bulk-actions').exists()).toBe(false);expect(page.find('.batch-selection-card').exists()).toBe(false);expect(page.find('.batch-scope').exists()).toBe(false);expect(page.findAllComponents(Select)).toHaveLength(2);await page.get('input[type=search]').setValue('Beta');await page.get('.bulk-toolbar input').setValue(true);expect(useExplorerPreferences().selected['workspace:5']).toEqual([2]);expect(page.findAll('.bulk-toolbar input')).toHaveLength(1);
});
