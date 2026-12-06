import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import RepositoryResourceMenu from './RepositoryResourceMenu.vue';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
import RepositoryConsoleDialog from '../repository-console/RepositoryConsoleDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { RepositoryConsoleApiService } from '../../../core/repositories/repository-console-api.service';
import { CatalogApiService } from '../../../core/catalog/catalog-api.service';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useLanguageStore, type TranslationKey } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import { cosmicActionIconUrl } from '../../../shared/components/cosmic-loading/cosmic-action-icons';

it.each(['resourceTagPush', 'resourceTagDelete'] as const)('preserves the semantic icon and spinner through a failed %s action', async key => {
  const api = mock(); const page = render(); await flushPromises(); await choose(key);
  const destructive = key === 'resourceTagDelete'; const icon = destructive ? 'delete' : 'push';
  const expected = cosmicActionIconUrl(icon, destructive ? 'color' : 'white');
  const action = page.get('.resource-submit');
  expect(action.classes().includes('danger-action')).toBe(destructive);
  expect(action.get('img').attributes('src')).toBe(expected);
  let reject!: (error: Error) => void;
  api.prepare.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  await page.get('form').trigger('submit');
  expect(action.find('img').exists()).toBe(false);
  expect(action.findAll('.cosmic-spinner-ring')).toHaveLength(1);
  expect(action.find('.cosmic-spinner--on-primary').exists()).toBe(!destructive);
  reject(new ApiError('Try again')); await flushPromises();
  expect(action.get('img').attributes('src')).toBe(expected);
  expect(action.find('.cosmic-spinner').exists()).toBe(false);
  expect(page.emitted('close')).toBeUndefined();
});
const sha = 'a'.repeat(40), path = 'C:/parent/libs/module'; const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const resources = { currentBranch: 'main', operationState: '', remotes: ['origin'], branches: [] }; const context = { sha, head: sha, currentBranch: 'main', isAncestor: true, parents: [], stashReference: null };
const plan = { token: 'token', operation: 'tagDetails' as const, name: 'v1', newName: '', sha, target: path, details: 'Tag annotation' };
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.spyOn(useExplorerStore(), 'refresh').mockResolvedValue(); useExplorerStore().index = { workspaces: [], repositories: [{ id: 3, name: 'module', localPath: path, workspaceIds: [], state: 'unknown', status: null, error: null }] }; vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } }); });
afterEach(() => { page?.unmount(); page = undefined; vi.unstubAllGlobals(); });
function mock() { return { resources: vi.spyOn(RepositoryBranchApiService.prototype, 'getResources').mockResolvedValue(ok(resources)), prepare: vi.spyOn(RepositoryBranchApiService.prototype, 'prepare').mockResolvedValue(ok(plan)), context: vi.spyOn(RepositoryBranchApiService.prototype, 'getCommitContext').mockResolvedValue(ok(context)), execute: vi.spyOn(RepositoryBranchApiService.prototype, 'execute').mockResolvedValue(ok('done')), tools: vi.spyOn(RepositoryConsoleApiService.prototype, 'tools').mockResolvedValue(ok([{ id: 'vscode' as const, name: 'Visual Studio Code' }])), open: vi.spyOn(RepositoryConsoleApiService.prototype, 'open').mockResolvedValue(ok(true)), reveal: vi.spyOn(RepositoryConsoleApiService.prototype, 'reveal').mockResolvedValue(ok(true)), add: vi.spyOn(CatalogApiService.prototype, 'addRepository').mockResolvedValue(ok({ items: [] })) }; }
function render(kind: 'tags' | 'submodules' = 'tags') { const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] }); page = mount(RepositoryResourceMenu, { props: { repositoryId: 2, workspaceId: 1, kind, item: { name: kind === 'tags' ? 'v1' : 'libs/module', sha }, x: 10, y: 10 }, global: { plugins: [router], stubs: { ContextPopup: { template: '<div role="menu"><slot /></div>' }, Dialog: { template: '<div role="dialog"><slot /></div>' }, BranchActionDialog: true, RepositoryConsoleDialog: true } } }); return page; }
async function choose(key: TranslationKey) { await page!.findAll('[role=menuitem]').find(button => button.text().startsWith(useLanguageStore().t(key)))!.trigger('click'); await flushPromises(); }
it.each([['commitCheckout', 'commitCheckout'], ['branchMerge', 'merge'], ['branchRebase', 'rebase'], ['branchInteractiveRebase', 'interactiveRebase'], ['branchCreate', 'commitCreate'], ['branchTag', 'commitTag']] as const)('routes tag action %s to its exact reference or commit', async (key, operation) => {
  mock(); const view = render(); await flushPromises(); await choose(key); const dialog = view.getComponent(BranchActionDialog); expect(dialog.props()).toMatchObject({ operation, repositoryId: 2, workspaceId: 1, branch: { name: ['merge', 'rebase', 'interactiveRebase'].includes(operation) ? 'refs/tags/v1' : sha, sha } });
  dialog.vm.$emit('busy', true); dialog.vm.$emit('close'); expect(view.emitted('close')).toBeUndefined(); dialog.vm.$emit('busy', false); dialog.vm.$emit('uncertain'); dialog.vm.$emit('changed', 'Done'); await flushPromises(); expect(view.emitted('changed')).toHaveLength(1); expect(view.emitted('close')).toHaveLength(1);
});
it('shows real tag details without a mutation and copies the name', async () => {
  const api = mock(); const view = render(); await flushPromises(); await choose('resourceTagDetails'); expect(view.get('.resource-details').text()).toBe('Tag annotation'); expect(api.execute).not.toHaveBeenCalled(); view.getComponent(Dialog).vm.$emit('update:visible', false); expect(view.emitted('close')).toHaveLength(1); view.unmount(); render(); await flushPromises(); await choose('resourceCopyTag'); expect(navigator.clipboard.writeText).toHaveBeenCalledWith('v1');
});
it.each([['resourceTagPush', 'tagPush'], ['resourceTagDelete', 'tagDelete']] as const)('executes the selected tag operation %s from one form', async (key, operation) => {
  const api = mock(); const view = render(); await flushPromises(); await choose(key); expect(api.execute).not.toHaveBeenCalled(); await view.get('form').trigger('submit'); await flushPromises(); expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({ operation, name: 'v1', remote: 'origin' }), 'token', expect.any(AbortSignal)); expect(view.emitted('changed')).toHaveLength(1);
});
it.each([['resourceUpdate', 'submoduleUpdate'], ['resourceMove', 'submoduleMove'], ['resourceDelete', 'submoduleDelete']] as const)('executes the selected submodule operation %s without affecting siblings', async (key, operation) => {
  const api = mock(); const view = render('submodules'); await flushPromises(); await choose(key); if (operation === 'submoduleMove') await view.get('.resource-destination').setValue('libs/moved'); if (operation === 'submoduleUpdate') await view.get('.resource-recursive').setValue(true);
  await view.get('form').trigger('submit'); await flushPromises(); expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({ operation, name: 'libs/module', destination: operation === 'submoduleMove' ? 'libs/moved' : '', fetchNested: operation === 'submoduleUpdate' }), 'token', expect.any(AbortSignal)); expect(view.emitted('close')).toHaveLength(1);
});
it.each(['resourceOpen', 'resourceHistory'] as const)('opens the actual child repository via %s without adding a workspace link', async key => {
  const api = mock(); const view = render('submodules'); await flushPromises(); await choose(key); expect(api.add).toHaveBeenCalledWith(path, expect.any(AbortSignal)); expect(view.vm.$router.currentRoute.value.path).toBe('/repositories/3'); expect(useExplorerPreferences().repositoryTabs[3]).toBe('history');
  if (key === 'resourceHistory') expect(useExplorerPreferences().historyFilters[3]).toEqual({ branch: '', search: '' });
});
it.each(['resourceReveal', 'resourceEditor'] as const)('launches %s only for the configured child path', async key => {
  const api = mock(); render('submodules'); await flushPromises(); await choose(key); if (key === 'resourceReveal') expect(api.reveal).toHaveBeenCalledWith(2, 1, expect.any(AbortSignal), 'libs/module'); else expect(api.open).toHaveBeenCalledWith({ repositoryId: 2, workspaceId: 1, tool: 'vscode', submodulePath: 'libs/module' }, expect.any(AbortSignal));
});
it('offers a scoped console chooser, submodule creation and both path copy variants', async () => {
  mock(); let view = render('submodules'); await flushPromises(); await choose('resourceConsole'); expect(view.getComponent(RepositoryConsoleDialog).props('submodulePath')).toBe('libs/module'); view.getComponent(RepositoryConsoleDialog).vm.$emit('close'); expect(view.emitted('close')).toHaveLength(1); view.unmount();
  view = render('submodules'); await flushPromises(); await choose('groupAddSubmodule'); expect(view.getComponent(BranchActionDialog).props()).toMatchObject({ operation: 'addSubmodule', branch: { name: 'main' } }); view.unmount();
  for (const [key, value] of [['resourceCopyPath', 'libs/module'], ['resourceCopyFullPath', path]] as const) { view = render('submodules'); await flushPromises(); await choose(key); expect(navigator.clipboard.writeText).toHaveBeenCalledWith(value); view.unmount(); page = undefined; }
});
it('keeps unavailable editors disabled and reports clipboard errors', async () => {
  const api = mock(); api.tools.mockRejectedValueOnce(new Error('not installed')); const view = render('submodules'); await flushPromises(); expect(view.findAll('[role=menuitem]').find(button => button.text() === useLanguageStore().t('resourceEditor'))!.attributes('disabled')).toBeDefined(); vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied')); await choose('resourceCopyPath'); expect(view.get('[role=alert]').text()).not.toContain('denied');
});
it.each(['resources', 'prepare', 'context'] as const)('reports discovery failure %s and permits manual retry', async target => {
  const api = mock(); api[target].mockRejectedValueOnce(new ApiError('Localized')); const view = render(); await flushPromises(); expect(view.get('[role=alert]').text()).toContain('Localized'); await view.get('[role=alert] button').trigger('click'); await flushPromises(); expect(view.find('[role=alert]').exists()).toBe(false);
});
it.each(['prepare', 'execute'] as const)('retains the selected operation after an incomplete %s response', async target => {
  const api = mock(); const view = render(); await flushPromises(); await choose('resourceTagDelete'); api[target].mockResolvedValueOnce(ok(null) as never); await view.get('form').trigger('submit'); await flushPromises(); expect(view.find('[role=alert]').exists()).toBe(true); expect(view.emitted('close')).toBeUndefined(); expect(api.execute).toHaveBeenCalledTimes(target === 'prepare' ? 0 : 1);
});
it.each(['add', 'open', 'reveal'] as const)('shows scoped desktop/catalog failures for %s without hiding other operations', async target => {
  const api = mock(); api[target].mockResolvedValueOnce(ok(null) as never); const view = render('submodules'); await flushPromises(); await choose(target === 'add' ? 'resourceOpen' : target === 'open' ? 'resourceEditor' : 'resourceReveal'); expect(view.find('[role=alert]').exists()).toBe(true); expect(view.emitted('close')).toBeUndefined();
});
it('rejects a failed import or a missing child catalog entry and never navigates to a guessed id', async () => {
  const api = mock(); api.add.mockResolvedValueOnce(ok({ items: [{ status: 'failed' as const, localPath: path, message: 'Failed' }] })); let view = render('submodules'); await flushPromises(); await choose('resourceOpen'); expect(view.find('[role=alert]').exists()).toBe(true); view.unmount(); useExplorerStore().index.repositories = []; view = render('submodules'); await flushPromises(); await choose('resourceHistory'); expect(view.find('[role=alert]').exists()).toBe(true); expect(view.vm.$router.currentRoute.value.path).not.toBe('/repositories/3');
});
it('blocks duplicate writes and closing until the explicit mutation settles', async () => {
  const api = mock(); let resolve!: (value: ReturnType<typeof ok<string>>) => void; const pending = new Promise<ReturnType<typeof ok<string>>>(done => { resolve = done; }); api.execute.mockReturnValueOnce(pending); const view = render(); await flushPromises(); await choose('resourceTagDelete'); await view.get('form').trigger('submit'); await flushPromises(); await view.get('form').trigger('submit'); view.getComponent(Dialog).vm.$emit('update:visible', false); await flushPromises(); expect(view.emitted('close')).toBeUndefined(); expect(api.execute).toHaveBeenCalledTimes(1); resolve(ok('done')); await flushPromises(); expect(view.emitted('close')).toHaveLength(1);
});
it('ignores cancelled discovery and does not execute a plan after unmount', async () => {
  const api = mock(); let resolve!: (value: ReturnType<typeof ok<typeof plan>>) => void; const pending = new Promise<ReturnType<typeof ok<typeof plan>>>(done => { resolve = done; }); const view = render(); await flushPromises(); await choose('resourceTagDelete'); api.prepare.mockReturnValueOnce(pending); await view.get('form').trigger('submit'); const signal = api.prepare.mock.calls.at(-1)![1]!; view.unmount(); page = undefined; resolve(ok(plan)); await flushPromises(); expect(signal.aborted).toBe(true); expect(api.execute).not.toHaveBeenCalled();
});
it('uses translated menu labels and the current language for resource HTTP requests', async () => {
  const api = mock(); api.resources.mockRestore(); const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok(resources)))); vi.stubGlobal('fetch', fetch); useLanguageStore().setLanguage('es'); const view = render(); await flushPromises(); expect(fetch).toHaveBeenCalledWith(expect.stringContaining('GetResources'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } })); expect(view.text()).toContain('Mostrar detalles de la tag');
});
it('discovers installed editors through the domain HTTP service with the selected child path', async () => {
  mock().tools.mockRestore(); const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok([])))); vi.stubGlobal('fetch', fetch); useLanguageStore().setLanguage('es'); const view = render('submodules'); await flushPromises();
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining('submodulePath=libs%2Fmodule&tool=editors'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } })); expect(view.findAll('[role=menuitem]').find(button => button.text() === useLanguageStore().t('resourceEditor'))!.attributes('disabled')).toBeDefined();
});
it('registers child repositories through the domain HTTP service without creating workspace links', async () => {
  mock().add.mockRestore(); const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok({ items: [] })))); vi.stubGlobal('fetch', fetch); render('submodules'); await flushPromises(); await choose('resourceOpen');
  expect(fetch).toHaveBeenCalledWith('/api/RepositoryCatalog/AddRepository', expect.objectContaining({ method: 'POST', body: JSON.stringify({ localPath: path }) }));
});
it.each(['resources', 'prepare'] as const)('does not invent metadata after an incomplete %s response', async target => {
  const api = mock(); api[target].mockResolvedValueOnce(ok(null) as never); const view = render(); await flushPromises(); expect(view.find('[role=alert]').exists()).toBe(true); expect(api.execute).not.toHaveBeenCalled();
});
it('disables commit-based tag actions when ancestry is unavailable and handles absent editor responses', async () => {
  const api = mock(); api.context.mockResolvedValueOnce(ok(null)); let view = render(); await flushPromises(); expect(view.findAll('[role=menuitem]')[0]!.attributes('disabled')).toBeDefined(); view.unmount(); api.tools.mockResolvedValueOnce(ok(null)); view = render('submodules'); await flushPromises(); expect(view.findAll('[role=menuitem]').find(button => button.text() === useLanguageStore().t('resourceEditor'))!.attributes('disabled')).toBeDefined();
});
it.each(['add', 'open', 'reveal'] as const)('renders localized %s failures and permits the user to choose another action', async target => {
  const api = mock(); api[target].mockRejectedValueOnce(new ApiError('Localized')); const view = render('submodules'); await flushPromises(); await choose(target === 'add' ? 'resourceOpen' : target === 'open' ? 'resourceEditor' : 'resourceReveal'); expect(view.get('[role=alert]').text()).toContain('Localized');
});
it.each(['resources', 'context', 'tools', 'execute', 'add', 'open', 'reveal'] as const)('ignores late failures from %s after cancellation', async target => {
  const api = mock(); let reject!: (cause: Error) => void; const pending = new Promise<never>((_, fail) => { reject = fail; }); if (['resources', 'context', 'tools'].includes(target)) api[target].mockReturnValueOnce(pending);
  const view = render(target === 'resources' || target === 'context' || target === 'execute' ? 'tags' : 'submodules'); await flushPromises();
  if (target === 'execute') { await choose('resourceTagDelete'); api.execute.mockReturnValueOnce(pending); await view.get('form').trigger('submit'); await flushPromises(); }
  else if (target === 'add' || target === 'open' || target === 'reveal') { api[target].mockReturnValueOnce(pending); await choose(target === 'add' ? 'resourceOpen' : target === 'open' ? 'resourceEditor' : 'resourceReveal'); }
  view.unmount(); page = undefined; reject(new Error('late private')); await flushPromises(); expect(view.emitted('changed')).toBeUndefined(); expect(view.emitted('close')).toBeUndefined();
});
it('does not continue navigation after a cancelled catalog refresh', async () => {
  mock(); let resolve!: () => void; vi.mocked(useExplorerStore().refresh).mockReturnValueOnce(new Promise<void>(done => { resolve = done; })); const view = render('submodules'); await flushPromises(); await choose('resourceOpen'); view.unmount(); page = undefined; resolve(); await flushPromises(); expect(view.emitted('close')).toBeUndefined();
});

it('publishes a tag only to the explicitly selected remote', async () => {
  const api = mock(); api.resources.mockResolvedValueOnce(ok({ ...resources, remotes: ['origin', 'backup'] }));
  const view = render(); await flushPromises(); await choose('resourceTagPush');
  await view.get('.resource-remote').setValue('backup'); await view.get('form').trigger('submit'); await flushPromises();
  expect(api.prepare).toHaveBeenLastCalledWith(expect.objectContaining({ operation: 'tagPush', remote: 'backup' }), expect.any(AbortSignal));
  expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({ operation: 'tagPush', remote: 'backup' }), 'token', expect.any(AbortSignal));
});
it('sends the chosen initialization, remote and recursion options for submodule updates', async () => {
  const api = mock(); const view = render('submodules'); await flushPromises(); await choose('resourceUpdate');
  const boxes = view.findAll('input[type=checkbox]'); expect(boxes).toHaveLength(3);
  await boxes[0]!.setValue(true); await boxes[1]!.setValue(false); await boxes[2]!.setValue(true);
  await view.get('form').trigger('submit'); await flushPromises();
  expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({ operation: 'submoduleUpdate', fetchNested: true, initializeSubmodules: false, submoduleRemote: true }), 'token', expect.any(AbortSignal));
});
it('does not navigate or refresh after registration finishes following unmount', async () => {
  const api = mock(); let resolve!: (value: never) => void;
  api.add.mockReturnValueOnce(new Promise<never>(done => { resolve = done; }));
  const view = render('submodules'); await flushPromises(); await choose('resourceOpen'); view.unmount(); page = undefined;
  resolve(ok({ items: [] }) as never); await flushPromises();
  expect(useExplorerStore().refresh).not.toHaveBeenCalled(); expect(view.emitted('close')).toBeUndefined();
});

it.each([false, true])('does not close or publish a late clipboard result after unmount (failure=%s)', async failure => {
  mock(); let resolve!: () => void; let reject!: (cause: Error) => void;
  const clipboard = vi.mocked(navigator.clipboard.writeText); clipboard.mockReturnValueOnce(new Promise<void>((done, fail) => { resolve = done; reject = fail; }));
  const view = render('submodules'); await flushPromises(); await choose('resourceCopyFullPath');
  expect(clipboard).toHaveBeenCalledWith(path); expect(view.get('[role="status"]').text()).toContain(useLanguageStore().t('loadingOperation'));
  view.unmount(); page = undefined; if (failure) reject(new Error('late private clipboard error')); else resolve(); await flushPromises();
  expect(clipboard).toHaveBeenCalledOnce(); expect(view.emitted('close')).toBeUndefined();
});

it('does not copy an empty resource name after its selection becomes unavailable', async () => {
  mock(); const view = render('submodules'); await flushPromises(); await view.setProps({ item: { name: '', sha } });
  await choose('resourceCopyPath'); expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  expect(view.get('[role="alert"]').text()).toContain(useLanguageStore().t('branchCopyError')); expect(view.emitted('close')).toBeUndefined();
});

it('keeps local submodule actions available without remotes or a current branch', async () => {
  const api = mock(); api.resources.mockResolvedValueOnce(ok({ ...resources, currentBranch: '', remotes: [] }));
  const view = render('submodules'); await flushPromises(); await choose('groupAddSubmodule');
  expect(view.getComponent(BranchActionDialog).props('branch')).toMatchObject({ name: 'repository', sha });
  expect(api.execute).not.toHaveBeenCalled();
});
