import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import WorkspaceDashboard from './WorkspaceDashboard.vue';
import statisticsIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-statistics-cosmic-violet.svg';
import RepositoryOverview from '../../explorer/repository-overview/RepositoryOverview.vue';
import BatchOperationDialog from '../../repositories/batch-operation-dialog/BatchOperationDialog.vue';
import WorkspaceRepositoriesDialog from '../workspace-repositories-dialog/WorkspaceRepositoriesDialog.vue';
import GitContextSettingsDialog from '../../profiles/profile-context-settings/GitContextSettingsDialog.vue';
import { WorkspaceDashboardApiService } from '../../../core/workspaces/workspace-dashboard-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useRepositoryOrder } from '../../../core/preferences/repository-order.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import type { CustomResponse } from '../../../shared/models/custom-response.model';
import type { WorkspaceDashboardResponse } from '../../../core/workspaces/models/responses/workspace-dashboard-response.model';

type Response = CustomResponse<WorkspaceDashboardResponse>;
const empty: Response = { success: true, errors: [], messages: [], result: { workspaceId: 1, name: 'Team', checkedAt: '2026-11-22T12:00:00Z', repositories: [] } };
const populated: Response = { ...empty, result: { ...empty.result!, repositories: [{ id: 1, name: 'repo', localPath: 'C:/repo', state: 'clean', error: null, status: {
  branch: 'main', isDetached: false, hasCommits: true, changedFiles: 0, modified: 0, added: 0, deleted: 0, renamed: 0, untracked: 0, conflicted: 0, staged: 0, unstaged: 0,
} }, { id: 2, name: 'missing', localPath: 'C:/missing', state: 'unavailable', error: 'Pasta indisponível', status: null }] } };
function deferred() {
  let resolve!: (value: Response) => void; let reject!: (reason: Error) => void;
  const promise = new Promise<Response>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

async function refreshLocal(page:VueWrapper){await page.get('[data-operation=fetch] .batch-selected-toggle').trigger('click');await flushPromises();const local=[...document.body.querySelectorAll<HTMLAnchorElement>('[role=menuitem] a')].find(link=>link.textContent?.trim()===useLanguageStore().t('refreshLocalOnly'));expect(local).toBeDefined();local!.click();await flushPromises();}

describe('workspace dashboard', () => {
  let wrapper: VueWrapper | undefined;
  let mountTarget: HTMLDivElement | undefined;
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
  afterEach(() => { wrapper?.unmount(); wrapper = undefined; mountTarget?.remove(); mountTarget = undefined; vi.unstubAllGlobals(); });
  function render() {
    // jsdom invalidates computed-style caches only for attached elements. Keep
    // v-show visibility checks in the document, as they are in the application.
    mountTarget = document.createElement('div');
    document.body.appendChild(mountTarget);
    wrapper = mount(WorkspaceDashboard, { attachTo: mountTarget, props: { workspaceId: 1 }, global: { plugins: [PrimeVue], stubs: { WorkspaceActivity: { props: ['workspaceId','repositories','mode'], template:'<div class="workspace-activity-probe" :data-mode="mode" />' }, GitContextSettingsDialog: { props: ['visible', 'kind', 'workspaceId'], emits: ['close'], template: '<div class="settings-dialog-probe" />' },
      RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
      Button: { props: ['label', 'disabled'], template: '<button :disabled="disabled">{{ label }}</button>' },
      WorkspaceRepositoriesDialog: { props: ['workspace'], emits: ['close', 'changed'], template: '<div class="repositories-dialog-probe" />' },
    } } });
    return wrapper;
  }

  it('shows loading, the workspace name, independent repository states and refresh', async () => {
    const pending = deferred();
    const api = vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockReturnValueOnce(pending.promise).mockResolvedValue(empty);
    const page = render();
    expect(page.get('.repository-overview .cosmic-loading-section[role="status"]').text()).toContain('Consultando');
    expect(page.get('button').attributes('disabled')).toBeDefined();
    expect(page.find('.overview-back').exists()).toBe(false);expect(page.get('.statistics-link').attributes('href')).toBe('/workspaces/1/statistics');
    pending.resolve(populated); await flushPromises();
    expect(page.get('h1').text()).toContain('Team');
    const statistics=page.get('.context-page-actions .statistics-link');
    expect(statistics.attributes('href')).toBe('/workspaces/1/statistics');
    expect(statistics.attributes('aria-label')).toBe('Estatísticas e exploração');
    expect(statistics.attributes('title')).toBe('Estatísticas e exploração');
    expect(statistics.text()).toBe('');expect(statistics.get('img').attributes('src')).toBe(statisticsIcon);
    expect(page.find('.context-page-actions .context-settings-trigger').exists()).toBe(true);
    expect(page.find('.repository-overview .cosmic-loading-section').exists()).toBe(false);
    expect(page.findComponent(GitContextSettingsDialog).exists()).toBe(false);
    await page.get('.context-settings-trigger').trigger('click'); await flushPromises();
    expect(page.getComponent(GitContextSettingsDialog).props()).toMatchObject({ kind: 'workspace', workspaceId: 1, visible: true });
    page.getComponent(GitContextSettingsDialog).vm.$emit('close'); await flushPromises();
    expect(page.findComponent(GitContextSettingsDialog).exists()).toBe(false);
    expect(page.getComponent(RepositoryOverview).props('repositories')).toHaveLength(2);
    const repositoryLinks = Object.fromEntries(page.findAll('.repository-open-link').map(link => [link.get('strong').text(), link.attributes('href')]));
    expect(repositoryLinks).toEqual({ repo: '/workspaces/1/repositories/1', missing: '/workspaces/1/repositories/2' });
    expect(page.text()).toContain('Pasta indisponível');
    expect(page.text()).toContain('Ahead/behind');
    await refreshLocal(page);
    expect(api).toHaveBeenCalledTimes(2);
    expect(page.getComponent(RepositoryOverview).props('repositories')).toHaveLength(0);
    expect(page.text()).toContain('ainda não possui repositórios');
  });
  it('opens unified history by default and switches between changes and the repository overview',async()=>{
    vi.spyOn(WorkspaceDashboardApiService.prototype,'getDashboard').mockResolvedValue(populated);
    const page=render();await flushPromises();
    const overview=page.get('.workspace-repositories-overview');
    const activity=page.get('.workspace-activity-container');
    expect(page.element.isConnected).toBe(true);
    expect(page.get('.workspace-activity-probe').attributes('data-mode')).toBe('history');
    expect(page.get('.workspace-tabs button[aria-pressed=true]').text()).toBe('Histórico');
    expect(activity.isVisible()).toBe(true);
    expect(overview.isVisible()).toBe(false);
    expect(getComputedStyle(overview.element).display).toBe('none');
    expect(page.findAll('.summary-metrics').filter(metrics=>metrics.isVisible())).toHaveLength(1);
    expect(page.get('.workspace-dashboard > .summary-metrics .total dd').text()).toBe('2');

    await page.findAll('.workspace-tabs button')[1]!.trigger('click');await flushPromises();
    expect(page.get('.workspace-activity-probe').attributes('data-mode')).toBe('changes');
    expect(page.findAll('.summary-metrics').filter(metrics=>metrics.isVisible())).toHaveLength(1);
    expect(activity.isVisible()).toBe(true);
    expect(overview.isVisible()).toBe(false);

    await page.findAll('.workspace-tabs button')[2]!.trigger('click');await flushPromises();
    expect(page.get('.workspace-tabs button[aria-pressed=true]').text()).toBe('Repositórios');
    expect((overview.element as HTMLElement).style.display).not.toBe('none');
    expect(getComputedStyle(overview.element).display).not.toBe('none');
    expect(overview.isVisible()).toBe(true);
    expect(page.get('.repository-overview').isVisible()).toBe(true);
    expect(activity.isVisible()).toBe(false);
    expect(page.get('.workspace-activity-probe').isVisible()).toBe(false);

    await page.findAll('.workspace-tabs button')[0]!.trigger('click');await flushPromises();
    expect(overview.isVisible()).toBe(false);
    expect(activity.isVisible()).toBe(true);
    expect(page.get('.workspace-activity-probe').isVisible()).toBe(true);
  });
  it('keeps all four header actions available in each tab and shares selection with the repository list',async()=>{
    vi.spyOn(WorkspaceDashboardApiService.prototype,'getDashboard').mockResolvedValue(populated);const page=render();await flushPromises();expect(page.find('.workspace-refresh-local').exists()).toBe(false);expect(page.find('.workspace-repositories-overview .bulk-actions').exists()).toBe(false);expect(page.getComponent(RepositoryOverview).props('batchActions')).toBe(false);useExplorerPreferences().selected['workspace:1']=[1];await flushPromises();
    for(const index of [0,1,2]){await page.findAll('.workspace-tabs button')[index]!.trigger('click');await flushPromises();expect(page.findAll('.workspace-batch-toolbar .batch-all-action')).toHaveLength(4);expect(page.findAll('.workspace-batch-toolbar .batch-selected-toggle')).toHaveLength(4);expect(page.get('.workspace-batch-toolbar').isVisible()).toBe(true);await page.get('[data-operation="pull"] .batch-all-action').trigger('click');expect(page.getComponent(BatchOperationDialog).props()).toMatchObject({operation:'pull',workspaceId:1,initialSelection:[2,1]});page.getComponent(BatchOperationDialog).vm.$emit('close');await flushPromises();}
  });
  it('uses renamed repository labels and live workspace names throughout workspace contexts',async()=>{
    const api=vi.spyOn(WorkspaceDashboardApiService.prototype,'getDashboard').mockResolvedValue(populated);const page=render();await flushPromises();useExplorerAppearance().names['repository:1']='Alias';await flushPromises();expect(page.getComponent(RepositoryOverview).props('repositories')[0]!.name).toBe('Alias');useExplorerStore().index={workspaces:[{id:1,name:'Renamed workspace'}],repositories:[]};await flushPromises();expect(page.get('h1').text()).toContain('Renamed workspace');expect(api).toHaveBeenCalledOnce();
  });
  it('applies shared status updates without resetting the dashboard or reading unknown status as clean', async () => {
    const pending = deferred(); vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockReturnValueOnce(pending.promise);
    const page = render(); const store = useExplorerStore(); store.index = { workspaces: [], repositories: [] }; await flushPromises();
    pending.resolve(populated); await flushPromises();
    const repo = populated.result!.repositories[0]!;
    store.index = { workspaces: [], repositories: [{ ...repo, workspaceIds: [1], state: 'modified', status: { ...repo.status!, changedFiles: 1 } }] };
    await flushPromises(); expect(page.findAll('.local-changes-dot')).toHaveLength(2);
    store.index = { ...store.index, repositories: [{ ...repo, workspaceIds: [1], state: 'unknown', status: null }] }; await flushPromises();
    expect(page.getComponent(RepositoryOverview).props('repositories')[0]!.status!.changedFiles).toBe(1);
    store.index = { workspaces: [], repositories: [] }; await flushPromises(); expect(page.getComponent(RepositoryOverview).props('repositories')).toHaveLength(2);
  });

  it.each([new ApiError('Workspace não encontrado'), new Error('private'), null])('shows API, network and incomplete response errors and supports retry: %s', async cause => {
    const api = vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard');
    if (cause) api.mockRejectedValueOnce(cause); else api.mockResolvedValueOnce({ ...empty, result: null });
    api.mockResolvedValue(empty);
    const page = render(); await flushPromises();
    expect(page.get('[role="alert"]').text()).toBe(cause instanceof ApiError ? cause.message : 'Não foi possível carregar o dashboard do workspace.');
    expect(page.text()).not.toContain('ainda não possui repositórios');
    await refreshLocal(page);
    expect(page.find('[role="alert"]').exists()).toBe(false);
  });

  it('manages repositories, reloads after changes and notifies the catalog', async () => {
    const pending = deferred();
    const api = vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard')
      .mockResolvedValueOnce(populated).mockReturnValueOnce(pending.promise);
    const page = render();
    expect(page.find('.workspace-git-action:not(:disabled)').exists()).toBe(false);
    await flushPromises();
    await page.get('.workspace-manage-repositories').trigger('click');
    let dialog = page.getComponent(WorkspaceRepositoriesDialog);
    expect(dialog.props('workspace')).toEqual({ id: 1, name: 'Team' });
    dialog.vm.$emit('changed'); await flushPromises();
    expect(api).toHaveBeenCalledTimes(2);
    expect(page.emitted('catalogChanged')).toHaveLength(1);
    expect(page.findComponent(WorkspaceRepositoriesDialog).exists()).toBe(false);
    expect(page.get('h1').text()).toBe('Team');
    expect(useLoadingStore().blocking).toBe(true);
    expect(page.get('.workspace-manage-repositories').attributes('disabled')).toBeDefined();
    pending.resolve({ ...empty, result: { ...empty.result!, name: 'Updated team' } });
    await flushPromises();
    dialog = page.getComponent(WorkspaceRepositoriesDialog);
    expect(dialog.props('workspace')).toEqual({ id: 1, name: 'Updated team' });
    dialog.vm.$emit('close'); await flushPromises();
    expect(page.findComponent(WorkspaceRepositoriesDialog).exists()).toBe(false);
    expect(page.get('h1').text()).toBe('Updated team');
    expect(useLoadingStore().blocking).toBe(false);
  });

  it('keeps the previous dashboard after refresh failure, releases loading and reopens the manager only after a successful retry', async () => {
    vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockResolvedValueOnce(populated)
      .mockRejectedValueOnce(new ApiError('Refresh failed')).mockResolvedValue(empty);
    const page = render(); await flushPromises(); await page.get('.workspace-manage-repositories').trigger('click');
    page.getComponent(WorkspaceRepositoriesDialog).vm.$emit('changed'); await flushPromises();
    expect(page.findComponent(WorkspaceRepositoriesDialog).exists()).toBe(false); expect(page.get('[role="alert"]').text()).toBe('Refresh failed');
    expect(page.get('h1').text()).toBe('Team'); expect(useLoadingStore().blocking).toBe(false);
    await refreshLocal(page);
    expect(page.find('[role="alert"]').exists()).toBe(false); expect(page.getComponent(WorkspaceRepositoriesDialog).props('workspace')).toEqual({ id: 1, name: 'Team' });
  });

  it('does not display a previous workspace while loading a different context', async () => {
    const pending = deferred(); vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockResolvedValueOnce(populated).mockReturnValueOnce(pending.promise);
    const page = render(); await flushPromises(); expect(page.get('h1').text()).toBe('Team');
    await page.setProps({ workspaceId: 2 }); expect(page.get('h1').text()).not.toBe('Team'); expect(useLoadingStore().blocking).toBe(true);
    pending.resolve({ ...empty, result: { ...empty.result!, workspaceId: 2, name: 'Second team' } }); await flushPromises();
    expect(page.get('h1').text()).toBe('Second team'); expect(useLoadingStore().blocking).toBe(false);
  });

  it('uses the selected language in real HTTP requests', async () => {
    useLanguageStore().setLanguage('es');
    const fetchMock = vi.fn().mockImplementation(async () => new globalThis.Response(JSON.stringify(empty)));
    vi.stubGlobal('fetch', fetchMock);
    const page = render(); await flushPromises();
    expect(page.get('.workspace-manage-repositories').text()).toBe('Repositorios');
    expect(fetchMock).toHaveBeenCalledWith('/api/WorkspaceDashboard/GetDashboard?workspaceId=1', expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
    expect(page.get('h1').text()).toBe('Team');
    useLanguageStore().setLanguage('en'); await flushPromises();
    expect(page.get('.workspace-manage-repositories').text()).toBe('Repositories');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/WorkspaceDashboard/GetDashboard?workspaceId=1', expect.objectContaining({ headers: { 'Accept-Language': 'en' } }));
    useLanguageStore().setLanguage('pt-BR'); await flushPromises();
    expect(page.get('.workspace-manage-repositories').text()).toBe('Repositórios');
  });

  it('aborts stale requests after a workspace change and ignores their results', async () => {
    const stale = deferred();
    const api = vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockReturnValueOnce(stale.promise).mockResolvedValue(empty);
    const page = render();
    await page.setProps({ workspaceId: 2 }); await flushPromises();
    expect(api.mock.calls[0]![1]!.aborted).toBe(true);
    expect(api).toHaveBeenLastCalledWith(2, expect.any(AbortSignal));
    stale.resolve(populated); await flushPromises();
    expect(page.getComponent(RepositoryOverview).props('repositories')).toHaveLength(0);
  });

  it.each([true, false])('aborts on unmount and ignores late completion: success=%s', async success => {
    const pending = deferred();
    const api = vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockReturnValue(pending.promise);
    const page = render(); page.unmount(); wrapper = undefined;
    expect(api.mock.calls[0]![1]!.aborted).toBe(true);
    if (success) pending.resolve(empty); else pending.reject(new Error('cancelled'));
    await flushPromises();
  });
  it('opens Fetch All with every repository and the workspace profile context', async () => {
    vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockResolvedValue(populated);
    const page = render(); await flushPromises();
    const fetch = page.findAll('.workspace-git-action')[0]!; expect(fetch.attributes('disabled')).toBeUndefined();
    await fetch.trigger('click');
    const dialog = page.getComponent(BatchOperationDialog);
    // Initial execution order is alphabetical (missing, repo), not the API array.
    expect(dialog.props()).toMatchObject({ operation: 'fetch', workspaceId: 1, initialSelection: [2, 1] });
    dialog.vm.$emit('close'); await flushPromises(); expect(page.findComponent(BatchOperationDialog).exists()).toBe(false);
    useRepositoryOrder().move('workspace:1', [2, 1], [2, 1], 1, 2); await flushPromises();
    await fetch.trigger('click');
    expect(page.getComponent(BatchOperationDialog).props()).toMatchObject({ operation: 'fetch', workspaceId: 1, initialSelection: [1, 2] });
  });
  it('removes forgotten repositories from the visible workspace when the catalog confirms membership', async () => {
    vi.spyOn(WorkspaceDashboardApiService.prototype, 'getDashboard').mockResolvedValue(populated);
    const page = render(); await flushPromises();
    const repo = populated.result!.repositories[0]!;
    useExplorerStore().index = { workspaces: [{ id: 1, name: 'Team' }], repositories: [{ ...repo, workspaceIds: [1] }] };
    await flushPromises(); expect(page.getComponent(RepositoryOverview).props('repositories').map((item: {id: number}) => item.id)).toEqual([repo.id]);
    useExplorerStore().index = { workspaces: [{ id: 1, name: 'Team' }], repositories: [] };
    await flushPromises(); expect(page.getComponent(RepositoryOverview).props('repositories')).toEqual([]);
  });
});
