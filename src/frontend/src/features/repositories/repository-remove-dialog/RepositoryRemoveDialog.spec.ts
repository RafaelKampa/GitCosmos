import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import PrimeVue from 'primevue/config';
import RepositoryRemoveDialog from './RepositoryRemoveDialog.vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import { CatalogApiService } from '../../../core/catalog/catalog-api.service';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { ApiError } from '../../../core/api/api-error';
import { useLanguageStore } from '../../../core/i18n/language.store';

const ok = (result: number | null) => ({ success: true, result, messages: [], errors: [] });
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.spyOn(useExplorerStore(), 'refresh').mockResolvedValue(); });
afterEach(() => { page?.unmount(); page = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function render(path = '/repositories', workspaceId = 0) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/repositories/:repositoryId', component: { template: '<div/>' } },
    { path: '/workspaces/:workspaceId/repositories/:repositoryId', component: { template: '<div/>' } },
    { path: '/:pathMatch(.*)*', component: { template: '<div/>' } },
  ] });
  await router.push(path);
  page = mount(RepositoryRemoveDialog, { props: { repositoryId: 7, workspaceId, name: 'Repo' }, global: { plugins: [router, PrimeVue], stubs: { CosmicDialog: { props: ['header', 'closable'], emits: ['update:visible'], template: '<section><h2>{{header}}</h2><slot/><slot name="footer"/></section>' } } } });
  return { view: page, router };
}
it('requires confirmation and cancels without removing anything', async () => {
  const remove = vi.spyOn(CatalogApiService.prototype, 'removeRepository').mockResolvedValue(ok(7));
  const { view } = await render(); expect(view.text()).toContain('pasta .git'); expect(remove).not.toHaveBeenCalled();
  await view.findAll('button')[0]!.trigger('click'); expect(view.emitted('close')).toHaveLength(1);
  view.getComponent(CosmicDialog).vm.$emit('update:visible', false); expect(view.emitted('close')).toHaveLength(2);
});
it('uses the currently selected language in the actual removal API client without repeating the request', async () => {
  const request = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ok(7))));
  vi.stubGlobal('fetch', request);
  const { view } = await render();
  useLanguageStore().setLanguage('es'); await flushPromises();
  expect(view.get('.repository-remove-confirm').text()).toBe('Quitar');
  await view.get('.repository-remove-confirm').trigger('click'); await flushPromises();
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith('/api/RepositoryCatalog/RemoveRepository?repositoryId=7', expect.objectContaining({
    method: 'DELETE', headers: expect.objectContaining({ 'Accept-Language': 'es' }), signal: expect.any(AbortSignal),
  }));
  expect(view.emitted('removed')).toHaveLength(1);
});
it.each([{ workspaceIds: [] }, { workspaceIds: [2] }, { workspaceIds: [2, 3] }])('lists only workspaces linked to this repository before confirmation: %j', async ({ workspaceIds }) => {
  const remove = vi.spyOn(CatalogApiService.prototype, 'removeRepository').mockResolvedValue(ok(7));
  const explorer = useExplorerStore();
  explorer.index = { workspaces: [{ id: 2, name: 'Team A' }, { id: 3, name: 'Team B' }, { id: 4, name: 'Unrelated' }], repositories: [
    { id: 7, name: 'Repo', localPath: 'C:/Repo', workspaceIds, state: 'unknown', status: null, error: null },
    { id: 8, name: 'Other', localPath: 'C:/Other', workspaceIds: [4], state: 'unknown', status: null, error: null },
  ] };
  const { view } = await render();
  expect(view.find('.repository-remove-workspaces').exists()).toBe(workspaceIds.length > 0);
  expect(view.findAll('.repository-remove-workspaces li').map(item => item.text())).toEqual(workspaceIds.map(id => id === 2 ? 'Team A' : 'Team B'));
  expect(view.text()).not.toContain('Unrelated'); expect(remove).not.toHaveBeenCalled();
  explorer.index = { ...explorer.index, repositories: [] }; await flushPromises();
  expect(view.find('.repository-remove-workspaces').exists()).toBe(false);
});
it.each([
  ['/repositories/7', 0, '/repositories'],
  ['/workspaces/2/repositories/7', 2, '/workspaces/2'],
  ['/repositories/8', 0, '/repositories/8'],
] as const)('removes registration, refreshes the catalog and redirects only the removed page: %s', async (path, scope, destination) => {
  const remove = vi.spyOn(CatalogApiService.prototype, 'removeRepository').mockResolvedValue(ok(7));
  const explorer = useExplorerStore(); explorer.index.repositories = [7, 8].map(id => ({ id, name: 'Repo', localPath: 'C:/repo' + id, workspaceIds: [2, 3], status: null, state: 'unknown', error: null }));
  const { view, router } = await render(path, scope);
  await view.get('.repository-remove-confirm').trigger('click'); await flushPromises();
  expect(remove).toHaveBeenCalledWith(7, expect.any(AbortSignal)); expect(explorer.index.repositories.map(repo => repo.id)).toEqual([8]);
  expect(explorer.refresh).toHaveBeenCalledTimes(1); expect(view.emitted('removed')).toHaveLength(1); expect(router.currentRoute.value.path).toBe(destination);
});
it.each(['api', 'unexpected', 'missingResult'] as const)('keeps the dialog and registry on removal failure: %s', async failure => {
  const remove = vi.spyOn(CatalogApiService.prototype, 'removeRepository');
  if (failure === 'missingResult') remove.mockResolvedValue(ok(null));
  else remove.mockRejectedValue(failure === 'api' ? new ApiError('Registro indisponível') : new Error('private'));
  const { view } = await render(); await view.get('.repository-remove-confirm').trigger('click'); await flushPromises();
  expect(view.get('[role="alert"]').text()).not.toContain('private');
  if (failure === 'api') expect(view.get('[role="alert"]').text()).toBe('Registro indisponível');
  expect(view.emitted('removed')).toBeUndefined(); expect(view.get('.repository-remove-confirm').attributes('disabled')).toBeUndefined();
});
it('blocks removal while another repository operation is in progress', async () => {
  const loading = useLoadingStore(); const token = loading.begin({ repositoryId: 7, mutation: true, label: 'loadingOperation' });
  const remove = vi.spyOn(CatalogApiService.prototype, 'removeRepository').mockResolvedValue(ok(7));
  const { view } = await render(); expect(view.get('.repository-remove-confirm').attributes('disabled')).toBeDefined();
  await view.get('.repository-remove-confirm').trigger('click'); expect(remove).not.toHaveBeenCalled();
  view.findAllComponents(CosmicButton).at(-1)!.vm.$emit('click'); await flushPromises(); expect(remove).not.toHaveBeenCalled();
  expect(view.get('[role="status"]').text()).toContain('Aguarde'); loading.finish(token);
});
it.each([true, false])('prevents duplicate requests and ignores late completion after unmount: success=%s', async success => {
  let resolve!: (value: ReturnType<typeof ok>) => void; let reject!: (cause: Error) => void;
  const remove = vi.spyOn(CatalogApiService.prototype, 'removeRepository').mockReturnValue(new Promise((done, fail) => { resolve = done; reject = fail; }));
  const { view } = await render(); await view.get('.repository-remove-confirm').trigger('click');
  expect(view.getComponent(CosmicDialog).props('closable')).toBe(false);
  view.getComponent(CosmicDialog).vm.$emit('update:visible', false); expect(view.emitted('close')).toBeUndefined();
  await view.get('.repository-remove-confirm').trigger('click'); expect(remove).toHaveBeenCalledTimes(1);
  view.findAllComponents(CosmicButton).at(-1)!.vm.$emit('click'); await flushPromises(); expect(remove).toHaveBeenCalledTimes(1);
  view.unmount(); page = undefined; expect(remove.mock.calls[0]![1]!.aborted).toBe(true);
  if (success) resolve(ok(7)); else reject(new Error('aborted'));
  await flushPromises(); expect(view.emitted('removed')).toBeUndefined(); expect(useExplorerStore().refresh).not.toHaveBeenCalled();
});
it('does not navigate or emit success after unmounting during catalog refresh', async () => {
  vi.spyOn(CatalogApiService.prototype, 'removeRepository').mockResolvedValue(ok(7));
  let finish!: () => void;
  vi.mocked(useExplorerStore().refresh).mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
  const { view, router } = await render('/repositories/7');
  await view.get('.repository-remove-confirm').trigger('click'); await flushPromises();
  expect(useExplorerStore().refresh).toHaveBeenCalledTimes(1);
  expect(router.currentRoute.value.path).toBe('/repositories/7');
  const navigate = vi.spyOn(router, 'push');
  view.unmount(); page = undefined; finish(); await flushPromises();
  expect(view.emitted('removed')).toBeUndefined(); expect(navigate).not.toHaveBeenCalled();
});
