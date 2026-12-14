import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import RepositoryContextMenu from './RepositoryContextMenu.vue';
import RepositoryRemoveDialog from '../../features/repositories/repository-remove-dialog/RepositoryRemoveDialog.vue';
import WorkspaceContextMenu from './WorkspaceContextMenu.vue';
import WorkspaceActionDialog from '../../features/workspaces/workspace-action-dialog/WorkspaceActionDialog.vue';
import RepositoryConsoleDialog from '../../features/repositories/repository-console/RepositoryConsoleDialog.vue';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useExplorerAppearance } from '../../core/preferences/explorer-appearance.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import { WorkspaceRepositoryApiService } from '../../core/workspaces/workspace-repository-api.service';
import { WorkspaceApiService } from '../../core/workspaces/workspace-api.service';
import { RepositoryConsoleApiService } from '../../core/repositories/repository-console-api.service';
import { ApiError } from '../../core/api/api-error';
import Dialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import ContextPopup from '../../shared/components/context-popup/ContextPopup.vue';
import { useLanguageStore } from '../../core/i18n/language.store';
import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); useExplorerStore().index = { workspaces: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }], repositories: [10, 11].map(id => ({ id, name: 'Repo' + id, localPath: 'C:/repo' + id, workspaceIds: [1], state: 'unknown', status: null, error: null })) }; vi.spyOn(useExplorerStore(), 'refresh').mockResolvedValue(); }); afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function render(workspace = false, scope = 1) { const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] }); view = workspace ? mount(WorkspaceContextMenu, { props: { workspaceId: 1, name: 'One', x: 0, y: 0 }, global: { plugins: [router], stubs: { ContextPopup: { template: '<div role="menu"><slot /></div>' }, WorkspaceActionDialog: true } } }) : mount(RepositoryContextMenu, { props: { repositoryId: 10, workspaceId: scope, name: 'Repo10', x: 0, y: 0 }, global: { plugins: [router], stubs: { ContextPopup: { template: '<div role="menu"><slot /></div>' }, Dialog: { template: '<div role="dialog"><slot /></div>' }, RepositoryConsoleDialog: true, RepositoryRemoveDialog: true } } }); return view; }
async function choose(label: string) { await view!.findAll('button').find(item => item.text().includes(label))!.trigger('click'); await flushPromises(); }
it.each([false,true])('appends common tab actions after the unchanged sidebar options for workspace=%s',async workspace=>{
 const page=render(workspace);const original=page.findAll('[role=menuitem]').map(button=>button.text());
 const path=workspace?'/workspaces/1':'/workspaces/1/repositories/10';const tabs=useNavigationTabs();tabs.open('/settings');tabs.open(path);
 const catalog=JSON.stringify(useExplorerStore().index);await page.setProps({tabPath:path});
 const labels=page.findAll('[role=menuitem]').map(button=>button.text());expect(labels.slice(0,original.length)).toEqual(original);
 expect(labels.slice(-4)).toEqual(['Fechar todas as abas à esquerda','Fechar todas as abas à direita','Fechar todas as abas menos esta','Fechar todas as abas']);
 await page.get('[data-tab-action=all]').trigger('click');await flushPromises();expect(tabs.paths).toEqual([]);expect(page.emitted('close')).toHaveLength(1);expect(JSON.stringify(useExplorerStore().index)).toBe(catalog);
});
it.each([0, 1])('offers registration removal independently of workspace unlinking: scope=%s', async scope => {
  const page = render(false, scope); await choose('Remover repositório do GitCosmos');
  const dialog = page.getComponent(RepositoryRemoveDialog);
  expect(dialog.props()).toMatchObject({ repositoryId: 10, workspaceId: scope, name: 'Repo10' });
  dialog.vm.$emit('close'); expect(page.emitted('close')).toHaveLength(1);
  dialog.vm.$emit('removed'); expect(page.emitted('close')).toHaveLength(2);
});
function mock() { return { add: vi.spyOn(WorkspaceRepositoryApiService.prototype, 'addRepository').mockResolvedValue(ok({ id: 10, name: 'Repo10', localPath: 'C:/repo10', workspaceId: 2 })), remove: vi.spyOn(WorkspaceRepositoryApiService.prototype, 'removeRepository').mockResolvedValue(ok(1)), reveal: vi.spyOn(RepositoryConsoleApiService.prototype, 'reveal').mockResolvedValue(ok(true)), rename: vi.spyOn(WorkspaceApiService.prototype, 'updateWorkspace').mockResolvedValue(ok({ id: 1, name: 'Renamed', createdAt: '', repositoryCount: 2 })) }; }
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (cause: Error) => void; const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; }); return { promise, resolve, reject }; }

it.each(['remove', 'move'] as const)('returns to the workspace when %s removes the currently viewed repository link', async operation => {
  const api = mock(); const page = render(); await page.vm.$router.push('/workspaces/1/repositories/10');
  await choose(operation === 'move' ? 'Mover' : 'Remover repositório'); await page.get('form').trigger('submit'); await flushPromises();
  expect(api.remove).toHaveBeenCalledWith(1, 10, expect.any(AbortSignal)); expect(page.vm.$route.path).toBe('/workspaces/1');
});
it('keeps the current repository page when removing only other links', async () => {
  const api = mock(); const page = render(); await page.vm.$router.push('/workspaces/1/repositories/10'); await choose('Remover os outros');
  await page.get('form').trigger('submit'); await flushPromises(); expect(api.remove).toHaveBeenCalledWith(1, 11, expect.any(AbortSignal)); expect(page.vm.$route.path).toBe('/workspaces/1/repositories/10');
});
it.each(['missingRepository', 'missingDestination', 'emptyRemoval'] as const)('rejects a catalog that changed before confirmation: %s', async state => {
  const api = mock(); const explorer = useExplorerStore(); const page = render();
  if (state === 'emptyRemoval') explorer.index.repositories = [];
  await choose(state === 'emptyRemoval' ? 'Remover repositório' : 'Mover');
  if (state === 'missingRepository') explorer.index.repositories = [];
  if (state === 'missingDestination') explorer.index.workspaces = [{ id: 1, name: 'One' }];
  await page.get('form').trigger('submit'); await flushPromises(); expect(page.get('[role=alert]').text()).not.toBe(''); expect(api.add).not.toHaveBeenCalled(); expect(api.remove).not.toHaveBeenCalled();
});
it.each(['add', 'remove'] as const)('does not report a successful move if the %s response has no result', async step => {
  const api = mock(); if (step === 'add') api.add.mockResolvedValueOnce(ok(null)); else api.remove.mockResolvedValueOnce(ok(null));
  const page = render(); await choose('Mover'); await page.get('form').trigger('submit'); await flushPromises();
  expect(page.get('[role=alert]').text()).not.toBe(''); expect(page.emitted('close')).toBeUndefined(); expect(api.remove).toHaveBeenCalledTimes(step === 'add' ? 0 : 1);
});
it.each([true, false])('ignores a desktop reveal completed after unmount (failure=%s)', async failed => {
  const api = mock(); const pending = deferred<Awaited<ReturnType<typeof api.reveal>>>(); api.reveal.mockReturnValueOnce(pending.promise);
  const page = render(); await choose('Explorador'); page.getComponent(Dialog).vm.$emit('update:visible', false); expect(page.emitted('close')).toBeUndefined();
  page.unmount(); view = undefined; if (failed) pending.reject(new ApiError('Late desktop error')); else pending.resolve(ok(true)); await flushPromises();
  expect(api.reveal.mock.calls[0]![2]!.aborted).toBe(true); expect(page.emitted('close')).toBeUndefined();
});
it('does not unlink the source if the pending destination attachment completes after unmount', async () => {
  const api = mock(); const pending = deferred<Awaited<ReturnType<typeof api.add>>>(); api.add.mockReturnValueOnce(pending.promise);
  const page = render(); await choose('Mover'); await page.get('form').trigger('submit'); page.unmount(); view = undefined;
  pending.resolve(ok({ id: 10, name: 'Repo10', localPath: 'C:/repo10', workspaceId: 2 })); await flushPromises();
  expect(api.add.mock.calls[0]![1]!.aborted).toBe(true); expect(api.remove).not.toHaveBeenCalled(); expect(page.emitted('close')).toBeUndefined();
});
it('stops batch unlinking when the menu is unmounted during the first removal', async () => {
  const api = mock(); const pending = deferred<Awaited<ReturnType<typeof api.remove>>>(); api.remove.mockReturnValueOnce(pending.promise);
  const page = render(); await choose('Remover todos'); await page.get('form').trigger('submit'); page.unmount(); view = undefined;
  pending.resolve(ok(1)); await flushPromises(); expect(api.remove).toHaveBeenCalledTimes(1); expect(page.emitted('close')).toBeUndefined();
});
it('does not emit close when a completed removal is still refreshing and the menu unmounts', async () => {
  mock(); const pending = deferred<void>(); vi.mocked(useExplorerStore().refresh).mockReturnValueOnce(pending.promise);
  const page = render(); await choose('Remover repositório'); await page.get('form').trigger('submit'); await flushPromises(); expect(useExplorerStore().refresh).toHaveBeenCalledTimes(1);
  page.unmount(); view = undefined; pending.resolve(); await flushPromises(); expect(page.emitted('close')).toBeUndefined();
});
it.each(['move', 'reveal'] as const)('propagates the current language and translates transport failures for %s', async operation => {
  const fetchMock = vi.fn().mockRejectedValue(new TypeError('private transport details')); vi.stubGlobal('fetch', fetchMock);
  const page = render(); const revealButton = page.findAll('button').find(button => button.text().includes('Explorador'))!;
  if (operation === 'move') await choose('Mover'); useLanguageStore().setLanguage('es'); await flushPromises();
  if (operation === 'move') await page.get('form').trigger('submit'); else await revealButton.trigger('click');
  await flushPromises(); expect(fetchMock).toHaveBeenCalledTimes(1); expect(fetchMock).toHaveBeenCalledWith(operation === 'move' ? '/api/WorkspaceRepository/AddRepository' : '/api/RepositoryConsole/Reveal', expect.objectContaining({ headers: { 'Accept-Language': 'es', 'Content-Type': 'application/json', 'X-GitCosmos-Execution-ID': expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) } }));
  expect(page.get('[role=alert]').text()).toBe(useLanguageStore().t('networkError')); expect(page.emitted('close')).toBeUndefined();
});

it('closes a workspace menu on dismissal or rename cancellation without changing it', async () => {
  const api = mock(); const page = render(true); page.getComponent(ContextPopup).vm.$emit('close'); expect(page.emitted('close')).toEqual([[]]);
  await choose('Renomear'); page.getComponent(WorkspaceActionDialog).vm.$emit('cancel'); expect(page.emitted('close')).toEqual([[], []]); expect(api.rename).not.toHaveBeenCalled();
});
it.each([true, false])('ignores workspace rename completion after unmount (failure=%s)', async failed => {
  const api = mock(); const pending = deferred<Awaited<ReturnType<typeof api.rename>>>(); api.rename.mockReturnValueOnce(pending.promise);
  const page = render(true); await choose('Renomear'); const dialog = page.getComponent(WorkspaceActionDialog);
  dialog.vm.$emit('rename', 'New'); await flushPromises(); expect(dialog.props('busy')).toBe(true);
  dialog.vm.$emit('rename', 'Duplicate'); dialog.vm.$emit('cancel'); expect(api.rename).toHaveBeenCalledTimes(1); expect(page.emitted('close')).toBeUndefined();
  page.unmount(); view = undefined; if (failed) pending.reject(new ApiError('Late workspace error')); else pending.resolve(ok({ id: 1, name: 'New', createdAt: '', repositoryCount: 2 }));
  await flushPromises(); expect(api.rename.mock.calls[0]![1]!.aborted).toBe(true); expect(useExplorerStore().refresh).not.toHaveBeenCalled(); expect(page.emitted('close')).toBeUndefined();
});
it('preserves rename controls while busy and allows cancellation after successful refresh', async () => {
  const api = mock(); const pending = deferred<void>(); vi.mocked(useExplorerStore().refresh).mockReturnValueOnce(pending.promise);
  const page = render(true); await choose('Renomear'); const dialog = page.getComponent(WorkspaceActionDialog); dialog.vm.$emit('rename', 'New'); await flushPromises();
  dialog.vm.$emit('cancel'); expect(page.emitted('close')).toBeUndefined(); expect(api.rename).toHaveBeenCalledTimes(1);
  pending.resolve(); await flushPromises(); expect(dialog.props('busy')).toBe(false); expect(page.emitted('close')).toEqual([[]]); dialog.vm.$emit('cancel'); expect(page.emitted('close')).toHaveLength(2);
});
it('ignores workspace refresh completion after unmount', async () => {
  mock(); const pending = deferred<void>(); vi.mocked(useExplorerStore().refresh).mockReturnValueOnce(pending.promise);
  const page = render(true); await choose('Renomear'); page.getComponent(WorkspaceActionDialog).vm.$emit('rename', 'New'); await flushPromises(); expect(useExplorerStore().refresh).toHaveBeenCalledTimes(1);
  page.unmount(); view = undefined; pending.resolve(); await flushPromises(); expect(page.emitted('close')).toBeUndefined();
});
it('sends workspace renames with the selected language and displays a localized transport error', async () => {
  const fetchMock = vi.fn().mockRejectedValue(new TypeError('private transport details')); vi.stubGlobal('fetch', fetchMock);
  const page = render(true); await choose('Renomear'); useLanguageStore().setLanguage('es'); page.getComponent(WorkspaceActionDialog).vm.$emit('rename', 'New'); await flushPromises();
  expect(fetchMock).toHaveBeenCalledWith('/api/Workspace/UpdateWorkspace', expect.objectContaining({ method: 'PUT', headers: { 'Accept-Language': 'es', 'Content-Type': 'application/json', 'X-GitCosmos-Execution-ID': expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) }, body: JSON.stringify({ id: 1, name: 'New' }) }));
  expect(page.getComponent(WorkspaceActionDialog).props('error')).toBe(useLanguageStore().t('networkError')); expect(page.getComponent(WorkspaceActionDialog).props('busy')).toBe(false); expect(page.emitted('close')).toBeUndefined();
});
it.each(['Remover repositório', 'Remover todos', 'Remover os outros'])('requires confirmation before %s and removes only the reviewed links', async label => { const api = mock(); const page = render(); await choose(label); expect(api.remove).not.toHaveBeenCalled(); expect(page.text()).toContain('As pastas e o histórico Git serão preservados'); await page.get('form').trigger('submit'); await flushPromises(); expect(api.remove.mock.calls.map(call => call.slice(0, 2))).toEqual(label.includes('todos') ? [[1, 10], [1, 11]] : [[1, label.includes('outros') ? 11 : 10]]); expect(page.emitted('close')).toBeDefined(); });
it('canceling removal preserves every link and standalone repositories have no workspace unlink action', async () => {
  const api = mock(); const page = render(); await choose('Remover repositório'); await choose('Cancelar');
  expect(api.remove).not.toHaveBeenCalled(); page.unmount(); const standalone = render(false, 0);
  const unlinkActions = standalone.findAll('button').filter(button => button.text().startsWith('Remover') && button.text().includes('do workspace'));
  expect(unlinkActions).toHaveLength(3);
  expect(unlinkActions.every(button => button.attributes('disabled') !== undefined)).toBe(true);
  const unregister = standalone.findAll('button').find(button => button.text() === useLanguageStore().t('repositoryRemoveSystem'))!;
  expect(unregister.attributes('disabled')).toBeUndefined();
});
it('removes only the repositories listed when the confirmation opened, even if the catalog changes', async () => { const api = mock(); const page = render(); await choose('Remover todos'); const explorer = useExplorerStore(); explorer.index = { ...explorer.index, repositories: [...explorer.index.repositories, { ...explorer.index.repositories[0]!, id: 99, name: 'Added later' }] }; await flushPromises(); expect(page.text()).not.toContain('Added later'); await page.get('form').trigger('submit'); await flushPromises(); expect(api.remove.mock.calls.map(call => call[1])).toEqual([10, 11]); });
it('renames only the browser display alias and allows changing and resetting its color', async () => { const api = mock(); const page = render(); await page.get('[aria-label="Cor de destaque: Azul"]').trigger('click'); expect(useExplorerAppearance().color('repository:10')).toBe('var(--gc-primary)'); await page.get('[aria-label="Restaurar cor padrão"]').trigger('click'); expect(useExplorerAppearance().color('repository:10')).toBeUndefined(); await choose('Renomear'); await page.get('input').setValue(''); await page.get('form').trigger('submit'); expect(page.emitted('close')).toBeUndefined(); await page.get('input').setValue(' Alias '); await page.get('form').trigger('submit'); expect(useExplorerAppearance().name(10, 'Original')).toBe('Alias'); expect(api.remove).not.toHaveBeenCalled(); });
it.each([true, false])('moves or attaches a repository to a workspace (already linked=%s)', async linked => { const api = mock(); if (linked) useExplorerStore().index.repositories[0]!.workspaceIds = [1, 2]; const page = render(); await choose('Mover'); await page.get('form').trigger('submit'); await flushPromises(); expect(api.add).toHaveBeenCalledTimes(linked ? 0 : 1); expect(api.remove).toHaveBeenCalledWith(1, 10, expect.any(AbortSignal)); expect(page.emitted('close')).toBeDefined(); });
it('attaches an ungrouped repository without removing any workspace link', async () => { const api = mock(); useExplorerStore().index.repositories[0]!.workspaceIds = []; const page = render(false, 0); await choose('Mover'); await page.get('form').trigger('submit'); await flushPromises(); expect(api.add).toHaveBeenCalled(); expect(api.remove).not.toHaveBeenCalled(); });
it('rejects invalid move targets and displays safe errors while refreshing partial changes', async () => { const api = mock(); const page = render(); await choose('Mover'); await page.get('select').setValue(''); await page.get('form').trigger('submit'); await flushPromises(); expect(page.get('[role=alert]').text()).not.toBe(''); expect(api.remove).not.toHaveBeenCalled(); });
it.each([new ApiError('Localized'), new Error('private'), null])('reports unlink failures without automatic retry: %s', async cause => { const api = mock(); if (cause) api.remove.mockRejectedValueOnce(cause); else api.remove.mockResolvedValueOnce(ok(null)); const page = render(); await choose('Remover repositório'); await page.get('form').trigger('submit'); await flushPromises(); expect(page.get('[role=alert]').text()).not.toContain('private'); expect(api.remove).toHaveBeenCalledTimes(1); });
it('preserves both workspace links if adding succeeded but unlinking the source failed', async () => { const api = mock(); api.remove.mockRejectedValueOnce(new ApiError('Source changed')); const page = render(); await choose('Mover'); await page.get('form').trigger('submit'); await flushPromises(); expect(api.add).toHaveBeenCalledTimes(1); expect(page.get('[role=alert]').text()).toBe('Source changed'); expect(useExplorerStore().refresh).toHaveBeenCalledTimes(1); });
it('opens a scoped console chooser and reveals the exact repository through the API', async () => { const api = mock(); const page = render(); await choose('Abrir no console'); expect(page.getComponent(RepositoryConsoleDialog).props()).toMatchObject({ repositoryId: 10, workspaceId: 1 }); page.getComponent(RepositoryConsoleDialog).vm.$emit('close'); expect(page.emitted('close')).toBeDefined(); page.unmount(); render(); await choose('Explorador'); expect(api.reveal).toHaveBeenCalledWith(10, 1, expect.any(AbortSignal)); expect(view!.emitted('close')).toBeDefined(); });
it.each([new ApiError('Desktop failed'), new Error('private'), null])('handles desktop launch failure %s', async cause => { const api = mock(); if (cause) api.reveal.mockRejectedValueOnce(cause); else api.reveal.mockResolvedValueOnce(ok(null)); const page = render(); await choose('Explorador'); expect(page.get('[role=alert]').text()).not.toContain('private'); });
it.each([true, false])('aborts an outstanding removal and ignores its completion (failure=%s)', async failed => { const api = mock(); let resolve!: (value: never) => void; let reject!: (error: Error) => void; api.remove.mockReturnValueOnce(new Promise<never>((done, fail) => { resolve = done; reject = fail; })); const page = render(); await choose('Remover repositório'); await page.get('form').trigger('submit'); await page.get('form').trigger('submit'); await choose('Cancelar'); expect(page.emitted('close')).toBeUndefined(); page.unmount(); view = undefined; if (failed) reject(new Error('late')); else resolve(ok(1) as never); await flushPromises(); expect(api.remove).toHaveBeenCalledTimes(1); expect(page.emitted('close')).toBeUndefined(); });
it('workspace controls never offer workspace removal and expand/collapse only their own repositories', async () => { mock(); const page = render(true); expect(page.text()).not.toMatch(/Excluir|Remover/); await choose('Expandir'); expect(useExplorerPreferences().expandedRepositories['/workspaces/1/repositories/10']).toBe(true); expect(page.emitted('expand')).toEqual([[true]]); page.unmount(); render(true); await choose('Recolher'); expect(useExplorerPreferences().expandedRepositories['/workspaces/1/repositories/10']).toBe(false); });
it('opens and renames workspaces with the existing API', async () => { const api = mock(); const page = render(true); await choose('Abrir workspace'); expect(page.emitted('close')).toBeDefined(); page.unmount(); render(true); await choose('Renomear'); view!.getComponent(WorkspaceActionDialog).vm.$emit('rename', 'Renamed'); await flushPromises(); expect(api.rename).toHaveBeenCalledWith({ id: 1, name: 'Renamed' }, expect.any(AbortSignal)); expect(view!.emitted('close')).toBeDefined(); });
it.each([new ApiError('Localized'), new Error('private'), null])('handles workspace rename error %s', async cause => { const api = mock(); if (cause) api.rename.mockRejectedValueOnce(cause); else api.rename.mockResolvedValueOnce(ok(null)); const page = render(true); await choose('Renomear'); page.getComponent(WorkspaceActionDialog).vm.$emit('rename', 'New'); await flushPromises(); expect(page.getComponent(WorkspaceActionDialog).props('error')).not.toContain('private'); expect(page.getComponent(WorkspaceActionDialog).props('error')).not.toBe(''); });
