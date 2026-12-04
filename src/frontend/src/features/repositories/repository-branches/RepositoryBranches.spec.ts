import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import RepositoryBranches from './RepositoryBranches.vue';
import RemoteEditDialog from './RemoteEditDialog.vue';
import BranchContextMenu from './BranchContextMenu.vue';
import BranchActionDialog from './BranchActionDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { RepositoryChangesApiService } from '../../../core/repositories/repository-changes-api.service';
import type { RepositoryChanges } from '../../../core/repositories/models/repository-changes.model';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useGitGroups } from '../../../core/preferences/git-groups.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import type { LocalGitBranches, BranchResources } from '../../../core/repositories/models/repository-branch.model';
import type { CustomResponse } from '../../../shared/models/custom-response.model';
const data: LocalGitBranches = { currentBranch: 'main', isDetached: false, hasCommits: true, branches: [
  { name: 'main', sha: 'a'.repeat(40), upstream: 'refs/remotes/origin/main', isCurrent: true, isCheckedOut: true },
  { name: 'feature/other', sha: 'b'.repeat(40), upstream: null, isCurrent: false, isCheckedOut: false },
] };
const resources: BranchResources = { currentBranch: 'main', operationState: '', remotes: ['origin'], branches: [{ name: 'origin/feature', remote: 'origin', branch: 'feature', sha: 'b'.repeat(40) }] };
const ok = <T,>(result: T | null): CustomResponse<T> => ({ success: true, result, messages: [], errors: [] });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; }); return { promise, resolve, reject }; }
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); useGitGroups().sorts['2:branches'] = 'recent'; useGitGroups().used['2:refs/heads/main'] = 1; });
afterEach(() => { view?.unmount(); view = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });
function mock() { return { list: vi.spyOn(RepositoryBranchApiService.prototype, 'getBranches').mockResolvedValue(ok(data)), resources: vi.spyOn(RepositoryBranchApiService.prototype, 'getResources').mockResolvedValue(ok(resources)) }; }
it.each([false, true])('checks branches silently without unmounting rows or an open context menu (remote=%s)', async remote => {
  const api = mock(); const page = render(remote); await flushPromises(); const row = page.get('.branch-row').element; await page.get('.branch-select').trigger('contextmenu'); await flushPromises(); expect(page.find('[role=menu]').exists()).toBe(true); let resolve!: (value: never) => void; const read = remote ? api.resources : api.list; read.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.get('.branch-row').element).toBe(row); expect(page.text()).not.toContain('Consultando branches'); expect(page.find('[role=menu]').exists()).toBe(true); resolve(ok(remote ? resources : data) as never); await flushPromises(); expect(page.get('.branch-row').element).toBe(row);
});
it('updates a changed branch SHA in place and keeps known branches after a background error', async () => { const api = mock(); const page = render(); await flushPromises(); const row = page.get('.branch-row').element; api.list.mockResolvedValueOnce(ok({ ...data, branches: data.branches.map(branch => branch.name === 'main' ? { ...branch, sha: 'c'.repeat(40) } : branch) })); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.get('.branch-row').element).toBe(row); expect(page.get('.branch-select').attributes('title')).toContain('c'.repeat(40)); api.list.mockRejectedValueOnce(new ApiError('Background unavailable')); useExplorerStore().localVersions[2] = 2; await flushPromises(); expect(page.findAll('.branch-row')).toHaveLength(2); expect(page.get('[role=alert]').text()).toBe('Background unavailable'); });
it('does not restart an initial branch read when a notification arrives', async () => { const api = mock(); const pending = deferred<CustomResponse<LocalGitBranches>>(); api.list.mockReturnValueOnce(pending.promise); const page = render(); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api.list).toHaveBeenCalledTimes(1); pending.resolve(ok(data)); await flushPromises(); expect(page.findAll('.branch-row')).toHaveLength(2); });
async function refreshResources() { const prefs = useExplorerPreferences(); prefs.resourceVersions[2] = (prefs.resourceVersions[2] ?? 0) + 1; await flushPromises(); }
it('reloads branch references after a local filesystem notification', async () => { const api = mock(); render(); await flushPromises(); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api.list).toHaveBeenCalledTimes(2); });
it('sorts branch names from the group preference and exposes stale selection without changing Git', async () => { mock(); const page = render(); await flushPromises(); const groups = useGitGroups(); groups.sorts['2:branches'] = 'alphabetical'; groups.stale[2] = ['feature/other']; await flushPromises(); expect(page.findAll('.branch-select').map(button => button.attributes('title')!.split('\n')[0])).toEqual(['feature/other', 'main']); expect(page.get('.stale-branch-selected .branch-select').attributes('aria-pressed')).toBe('true'); groups.sorts['2:branches'] = 'reverse'; await flushPromises(); expect(page.findAll('.branch-select')[0]!.text()).toContain('main'); vi.useFakeTimers(); await page.findAll('.branch-select')[0]!.trigger('click'); await vi.advanceTimersByTimeAsync(250); vi.useRealTimers(); await flushPromises(); expect(groups.stale[2]).toEqual([]); });
function render(remoteMode = false) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] });
  view = mount(RepositoryBranches, { props: { repositoryId: 2, workspaceId: 1, remoteMode }, global: { plugins: [router], stubs: { Teleport: true, BranchActionDialog: true, RemoteEditDialog: true } } }); return view;
}

it.each([0, 1])('opens history after checkout only when the resulting working tree is clean (changed=%s)', async count => {
  mock(); const status = { changedFiles: count } as RepositoryChanges['status']; const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(ok({ id: 2, name: 'Repo', localPath: 'C:/repo', status, files: [] }));
  const page = render(); await flushPromises(); const prefs = useExplorerPreferences(); prefs.repositoryTabs[2] = 'changes';
  page.findAllComponents(BranchContextMenu).find(item => item.props('branch').name === 'feature/other')!.vm.$emit('select', 'checkout'); await flushPromises(); page.getComponent(BranchActionDialog).vm.$emit('changed', 'Completed'); await flushPromises();
  expect(read).toHaveBeenCalledWith(1, 2, expect.any(AbortSignal)); expect(prefs.repositoryTabs[2]).toBe(count === 0 ? 'history' : 'changes'); if (!count) expect(prefs.historyNavigation[2]).toMatchObject({ branch: 'feature/other', sha: 'b'.repeat(40) }); else expect(prefs.historyNavigation[2]).toBeUndefined();
});
it('checks out a branch on double-click and opens history after a clean checkout', async () => {
  const api = mock(); const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(ok({ id: 2, name: 'Repo', localPath: 'C:/repo', status: { changedFiles: 0 } as RepositoryChanges['status'], files: [] }));
  const page = render(); await flushPromises(); await page.findAll('.branch-select').find(button => button.text().includes('feature/other'))!.trigger('dblclick'); await flushPromises();
  expect(api.resources).toHaveBeenCalled(); expect(read).toHaveBeenCalled(); expect(useExplorerPreferences().repositoryTabs[2]).toBeUndefined(); page.getComponent(BranchActionDialog).vm.$emit('changed', 'Completed'); await flushPromises(); expect(useExplorerPreferences().repositoryTabs[2]).toBe('history'); expect(useExplorerPreferences().historyNavigation[2]).toMatchObject({ branch: 'feature/other', sha: 'b'.repeat(40) });
});
it('opens one checkout dialog with explicit choices when double-clicking with local changes', async () => {
  mock(); vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(ok({ id: 2, name: 'Repo', localPath: 'C:/repo', status: { changedFiles: 2 } as RepositoryChanges['status'], files: [] }));
  const page = render(); await flushPromises(); await page.findAll('.branch-select').find(button => button.text().includes('feature/other'))!.trigger('dblclick'); await flushPromises();
  expect(page.getComponent(BranchActionDialog).props()).toMatchObject({ operation: 'checkout', checkoutPrompt: true, branch: { name: 'feature/other' } }); expect(page.getComponent(BranchActionDialog).props('checkoutPrompt')).toBe(true);
});
it('opens explicit dirty-worktree choices when double-clicking a remote branch', async () => {
  mock(); vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(ok({ id: 2, name: 'Repo', localPath: 'C:/repo', status: { changedFiles: 1 } as RepositoryChanges['status'], files: [] }));
  const page = render(true); await flushPromises(); await page.get('.branch-select').trigger('dblclick'); await flushPromises();
  expect(page.getComponent(BranchActionDialog).props()).toMatchObject({ operation: 'checkoutRemote', checkoutPrompt: true, branch: { name: 'origin/feature', isRemote: true } });
});
it.each(['localized', 'private', 'incomplete'] as const)('reports %s checkout status failures without navigating', async failure => {
  mock(); const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges'); if (failure === 'incomplete') read.mockResolvedValueOnce(ok<RepositoryChanges>(null)); else read.mockRejectedValueOnce(failure === 'localized' ? new ApiError('Status failed') : new Error('private'));
  const page = render(); await flushPromises(); page.findAllComponents(BranchContextMenu).find(item => item.props('branch').name === 'feature/other')!.vm.$emit('select', 'checkout'); await flushPromises(); page.getComponent(BranchActionDialog).vm.$emit('changed', 'Completed'); await flushPromises(); expect(useExplorerPreferences().historyNavigation[2]).toBeUndefined(); expect(page.find('[role=alert]').exists()).toBe(true); expect(page.text()).not.toContain('private');
});
it('opens history after a clean remote checkout and uses the current language for status discovery', async () => {
  mock(); const fetch = vi.fn(async () => new Response(JSON.stringify(ok({ id: 2, name: 'Repo', localPath: 'C:/repo', status: { changedFiles: 0 }, files: [] })))); vi.stubGlobal('fetch', fetch);
  const page = render(true); await flushPromises(); page.getComponent(BranchContextMenu).vm.$emit('select', 'checkoutRemote'); await flushPromises(); page.getComponent(BranchActionDialog).vm.$emit('changed', 'Completed'); await flushPromises();
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/RepositoryChanges/GetChanges?'), expect.objectContaining({ headers: { 'Accept-Language': 'pt-BR' } })); expect(useExplorerPreferences().repositoryTabs[2]).toBe('history'); expect(useExplorerPreferences().historyNavigation[2]).toMatchObject({ branch: 'origin/feature', sha: 'b'.repeat(40) });
});
it.each([true, false])('ignores late checkout status after leaving its scope (error=%s)', async failed => {
  mock(); const pending = deferred<CustomResponse<RepositoryChanges>>(); const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockReturnValueOnce(pending.promise);
  const page = render(); await flushPromises(); page.findAllComponents(BranchContextMenu).find(item => item.props('branch').name === 'feature/other')!.vm.$emit('select', 'checkout'); await flushPromises(); page.getComponent(BranchActionDialog).vm.$emit('changed', 'Completed'); await flushPromises(); const signal = read.mock.calls[0]![2]!; await page.setProps({ repositoryId: 3 }); await flushPromises(); expect(signal.aborted).toBe(true);
  if (failed) pending.reject(new Error('private')); else pending.resolve(ok({ status: { changedFiles: 0 } } as RepositoryChanges)); await flushPromises(); expect(useExplorerPreferences().historyNavigation[3]).toBeUndefined(); expect(page.text()).not.toContain('private');
});
it('searches names and navigates to a branch SHA without changing filters or checking out', async () => {
  const api = mock(); const page = render(); await flushPromises();
  expect(page.find('form').exists()).toBe(false); expect(page.find('.branch-actions-toggle').exists()).toBe(false);
  expect(page.findAll('.branch-select .branch-icon')).toHaveLength(2);
  expect(page.findAll('.branch-select .material-icon').map(icon => icon.attributes('data-icon'))).toEqual(['check']);
  expect(page.get('.branch-meta .material-icon').attributes('data-icon')).toBe('subdirectory_arrow_right');
  useExplorerPreferences().historyFilters[2] = { branch: 'main', search: 'saved' };
  expect(page.find('input[type="search"]').exists()).toBe(false);
  await page.setProps({ search: ' OTHER ' }); expect(page.findAll('.branch-select')).toHaveLength(1);
  vi.useFakeTimers(); await page.get('.branch-select').trigger('click'); await vi.advanceTimersByTimeAsync(250); vi.useRealTimers(); await flushPromises();
  expect(page.vm.$router.currentRoute.value.path).toBe('/workspaces/1/repositories/2');
  expect(useExplorerPreferences().historyNavigation[2]).toEqual({ branch: 'feature/other', sha: 'b'.repeat(40), revision: 1 });
  expect(useExplorerPreferences().historyFilters[2]).toEqual({ branch: 'main', search: 'saved' });
  vi.useFakeTimers(); await page.get('.branch-select').trigger('click'); await vi.advanceTimersByTimeAsync(250); vi.useRealTimers(); await flushPromises(); expect(useExplorerPreferences().historyNavigation[2]!.revision).toBe(2);
  await page.setProps({ search: 'missing' }); expect(page.text()).toContain('Nenhuma branch');
  await page.setProps({ search: '' }); expect(page.findAll('.branch-select')).toHaveLength(2);
  await page.setProps({ workspaceId: 0 }); await flushPromises(); vi.useFakeTimers(); await page.get('.branch-select').trigger('click'); await vi.advanceTimersByTimeAsync(250); vi.useRealTimers(); await flushPromises(); expect(page.vm.$router.currentRoute.value.path).toBe('/repositories/2');
  expect(api.resources).not.toHaveBeenCalled();
});
it('opens the contextual action for its own branch, handles busy/close and refreshes after changes or uncertain results', async () => {
  const api = mock(); const page = render(); await flushPromises();
  await page.findAll('.branch-select')[1]!.trigger('contextmenu', { clientX: 120, clientY: 80 }); await flushPromises();
  expect(page.findAll('.branch-select').map(button => button.text())).toEqual([expect.stringContaining('main'), expect.stringContaining('feature/other')]);
  await page.get('[data-operation="rename"]').trigger('click'); await flushPromises();
  const dialog = page.getComponent(BranchActionDialog); expect(dialog.props()).toMatchObject({ branch: { name: 'feature/other' }, operation: 'rename', resources });
  dialog.vm.$emit('busy', true); await flushPromises(); expect(page.get('.branch-select').attributes('disabled')).toBeDefined();
  const calls = api.resources.mock.calls.length; page.getComponent(BranchContextMenu).vm.$emit('select', 'copy'); await flushPromises(); expect(api.resources).toHaveBeenCalledTimes(calls);
  dialog.vm.$emit('close'); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false);
  page.findAllComponents(BranchContextMenu).find(item => item.props('branch').name === 'feature/other')!.vm.$emit('select', 'merge'); await flushPromises();
  page.getComponent(BranchActionDialog).vm.$emit('uncertain'); await flushPromises(); expect(useExplorerPreferences().repositoryVersions[2]).toBe(1);
  page.getComponent(BranchActionDialog).vm.$emit('changed', 'Completed'); await flushPromises(); expect(page.text()).toContain('Completed'); expect(useExplorerPreferences().repositoryVersions[2]).toBe(2);
  expect(api.list.mock.calls.length).toBeGreaterThan(1);
});
it('keeps tracked local branches visible after loading resources and refreshing the list', async () => {
  const api = mock(); const page = render(); await flushPromises();
  page.getComponent(BranchContextMenu).vm.$emit('select', 'push'); await flushPromises();
  expect(page.findAllComponents(BranchContextMenu).map(menu => menu.props('branch').name)).toEqual(['main', 'feature/other']);
  expect(page.getComponent(BranchActionDialog).props('branch')).toMatchObject({ name: 'main', remote: 'origin', sourceBranch: 'main' });
  page.getComponent(BranchActionDialog).vm.$emit('close'); await flushPromises();
  await refreshResources();
  expect(api.list).toHaveBeenCalledTimes(2);
  expect(page.findAll('.branch-select')).toHaveLength(2);
  await page.setProps({ search: 'main' });
  expect(page.get('.branch-select').text()).toContain('main');
});
it.each([false, true])('opens the branch menu with right click or keyboard while preserving history navigation (remote=%s)', async remote => {
  const api = mock(); const page = render(remote); await flushPromises(); const preferences = useExplorerPreferences(); preferences.historyFilters[2] = { branch: 'main', search: 'saved' };
  const target = page.findAll('.branch-select')[remote ? 0 : 1]!;
  expect(page.find('.branch-options').exists()).toBe(false); await target.trigger('contextmenu', { clientX: 50, clientY: 70 }); await flushPromises();
  expect(page.find('[role="menu"]').exists()).toBe(true); expect(target.attributes('aria-expanded')).toBe('true'); expect(preferences.historyNavigation[2]).toBeUndefined(); expect(api.resources).toHaveBeenCalledTimes(remote ? 2 : 1);
  await page.get('[role="menu"]').trigger('keydown', { key: 'Escape' }); await target.trigger('keydown', { key: 'F10', shiftKey: true }); await flushPromises(); expect(page.find('[role="menu"]').exists()).toBe(true);
  const calls = api.resources.mock.calls.length; vi.useFakeTimers(); await target.trigger('click'); await vi.advanceTimersByTimeAsync(250); vi.useRealTimers(); await flushPromises(); expect(page.find('[role="menu"]').exists()).toBe(false); expect(api.resources).toHaveBeenCalledTimes(calls);
  expect(preferences.historyNavigation[2]).toMatchObject({ branch: remote ? 'origin/feature' : 'feature/other', sha: 'b'.repeat(40) }); expect(preferences.historyFilters[2]).toEqual({ branch: 'main', search: 'saved' });
});
it('opens the same branch menu when its upstream metadata is right-clicked', async () => {
  mock(); const page = render(); await flushPromises(); await page.get('small[title="refs/remotes/origin/main"]').trigger('contextmenu'); await flushPromises(); expect(page.get('[role="menu"]').attributes('aria-label')).toContain('main');
  expect(page.get('[data-operation="checkout"]').attributes('disabled')).toBeDefined(); expect(useExplorerPreferences().historyNavigation[2]).toBeUndefined();
});
it.each([false, true])('keeps full branch names and tip hashes in tooltips while using a truncatable label (remote=%s)', async remote => {
  const api = mock(); const name = 'feature/a-very-long-branch-name-for-a-narrow-sidebar';
  api.list.mockResolvedValue(ok({ ...data, branches: [{ ...data.branches[1]!, name }] }));
  api.resources.mockResolvedValue(ok({ ...resources, branches: [{ ...resources.branches[0]!, name: 'origin/' + name, branch: name }] }));
  const page = render(remote); await flushPromises();
  expect(page.get('.branch-name').text()).toBe(name);
  expect(page.get('.branch-select').attributes('title')).toBe((remote ? 'origin/' : '') + name + '\n' + 'b'.repeat(40));
  expect(page.find('.branch-options').exists()).toBe(false);
  expect(page.get('.branch-select').attributes('aria-haspopup')).toBe('menu');
});
it.each([false, true])('copies the chosen name or reports clipboard errors (failure=%s)', async failure => {
  mock(); const writeText = failure ? vi.fn().mockRejectedValue(new Error('denied')) : vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText }, userAgent: '' });
  const page = render(); await flushPromises(); page.findAllComponents(BranchContextMenu).find(item => item.props('branch').name === 'feature/other')!.vm.$emit('select', 'copy'); await flushPromises();
  expect(writeText).toHaveBeenCalledWith('feature/other'); expect(page.text()).toContain(useLanguageStore().t(failure ? 'branchCopyError' : 'branchCopied'));
});
it('uses the selected local branch tracking remote and server branch as push defaults', async () => {
  const api = mock(); api.list.mockResolvedValue(ok({ ...data, branches: [{ ...data.branches[1]!, upstream: 'refs/remotes/origin/server-feature' }] }));
  api.resources.mockResolvedValue(ok({ ...resources, remotes: ['backup', 'origin'] }));
  const page = render(); await flushPromises(); page.getComponent(BranchContextMenu).vm.$emit('select', 'push'); await flushPromises();
  expect(page.getComponent(BranchActionDialog).props('branch')).toMatchObject({ name: 'feature/other', remote: 'origin', sourceBranch: 'server-feature' });
});
it('propagates language through the real HTTP service for branch and remote resource lookups', async () => {
  const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(ok(url.includes('/GetResources') ? resources : data))));
  vi.stubGlobal('fetch', fetchMock); useLanguageStore().setLanguage('es');
  const page = render(); await flushPromises();
  expect(fetchMock).toHaveBeenLastCalledWith('/api/RepositoryBranch/GetBranches?repositoryId=2&workspaceId=1', expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  page.findAllComponents(BranchContextMenu).find(item => item.props('branch').name === 'feature/other')!.vm.$emit('select', 'push'); await flushPromises();
  expect(fetchMock).toHaveBeenLastCalledWith('/api/RepositoryBranch/GetResources?repositoryId=2&workspaceId=1', expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  expect(page.getComponent(BranchActionDialog).props('operation')).toBe('push');
  useLanguageStore().setLanguage('en'); await flushPromises();
  expect(fetchMock).toHaveBeenLastCalledWith('/api/RepositoryBranch/GetBranches?repositoryId=2&workspaceId=1', expect.objectContaining({ headers: { 'Accept-Language': 'en' } }));
});
it('groups remote branches without nested fetch or search controls and preserves recovery', async () => {
  const api = mock(); api.resources.mockResolvedValue(ok({ ...resources, operationState: 'rebase', remotes: ['origin', 'backup'], branches: [...resources.branches, { name: 'backup/main', remote: 'backup', branch: 'main', sha: 'c'.repeat(40) }] }));
  const page = render(true); await flushPromises(); expect(api.list).not.toHaveBeenCalled();
  const groups = page.findAll('.remote-branch-group');
  expect(page.findAll('.branch-select .branch-icon')).toHaveLength(2);
  expect(groups.map(group => group.get('h4').text())).toEqual(['backup', 'origin']);
  expect(groups.find(group => group.get('h4').text() === 'origin')!.findAll('.branch-select').map(button => button.text())).toEqual([expect.stringContaining('feature')]);
  expect(groups.find(group => group.get('h4').text() === 'backup')!.findAll('.branch-select').map(button => button.text())).toEqual([expect.stringContaining('main')]);
  expect(page.find('.branch-fetch').exists()).toBe(false); expect(page.find('.branch-refresh').exists()).toBe(false);
  await page.findAll('.branch-recovery button')[0]!.trigger('click'); await flushPromises(); expect(page.getComponent(BranchActionDialog).props('operation')).toBe('continue');
  page.getComponent(BranchActionDialog).vm.$emit('close'); await flushPromises();
  await page.findAll('.branch-recovery button')[1]!.trigger('click'); await flushPromises(); expect(page.getComponent(BranchActionDialog).props('operation')).toBe('abort');
  page.getComponent(BranchActionDialog).vm.$emit('close'); await flushPromises();
  api.resources.mockResolvedValue(ok({ ...resources, operationState: 'rebase', branches: [], currentBranch: '' })); await refreshResources();
  await page.findAll('.branch-recovery button')[0]!.trigger('click'); await flushPromises(); expect(page.getComponent(BranchActionDialog).props('branch')).toMatchObject({ name: 'origin', remote: 'origin' });
});
it.each([new ApiError('Localized'), new Error('private'), null])('shows read and resource failures without opening an action: %s', async failure => {
  const api = mock(); if (failure) api.list.mockRejectedValueOnce(failure); else api.list.mockResolvedValueOnce(ok<LocalGitBranches>(null));
  const page = render(); await flushPromises(); expect(page.get('[role="alert"]').text()).not.toContain('private');
  await page.get('.branch-retry').trigger('click'); await flushPromises();
  if (failure) api.resources.mockRejectedValueOnce(failure); else api.resources.mockResolvedValueOnce(ok<BranchResources>(null));
  page.getComponent(BranchContextMenu).vm.$emit('select', 'create'); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false); expect(page.get('[role="alert"]').text()).toBeTruthy();
});
it('handles unborn, detached and other-worktree states and language changes', async () => {
  const api = mock(); api.list.mockResolvedValueOnce(ok({ ...data, hasCommits: false, branches: [] }));
  const page = render(); await flushPromises(); expect(page.text()).toContain('primeiro commit');
  api.list.mockResolvedValueOnce(ok({ ...data, isDetached: true, branches: [{ ...data.branches[1]!, isCheckedOut: true }] })); await refreshResources();
  expect(page.text()).toContain(useLanguageStore().t('gitDetached')); expect(page.text()).toContain('outra worktree');
  useLanguageStore().setLanguage('en'); await flushPromises(); expect(page.get('.branch-select').text()).toContain('main');
});
it.each(['list', 'resources'].flatMap(stage => [false, true].map(failed => ({ stage, failed }))))('aborts stale $stage results when changing context (failed=$failed)', async ({ stage, failed }) => {
  const api = mock(); const pending = deferred<CustomResponse<LocalGitBranches> & CustomResponse<BranchResources>>();
  if (stage === 'list') api.list.mockReturnValueOnce(pending.promise); else api.resources.mockReturnValueOnce(pending.promise);
  const page = render(stage === 'resources'); await flushPromises(); await page.setProps({ repositoryId: 3, workspaceId: 0 }); await flushPromises();
  const signal = stage === 'list' ? api.list.mock.calls[0]![2]! : api.resources.mock.calls[0]![2]!; expect(signal.aborted).toBe(true);
  if (failed) pending.reject(new Error('late')); else pending.resolve(ok(stage === 'list' ? data : resources) as CustomResponse<LocalGitBranches> & CustomResponse<BranchResources>);
  await flushPromises(); expect(page.find('[role="alert"]').exists()).toBe(false);
  page.unmount(); view = undefined;
});

it('opens remote configuration by right-clicking the remote name and keeps it scoped',async()=>{mock();const page=render(true);await flushPromises();await page.get('.remote-branch-group h4').trigger('contextmenu',{clientX:30,clientY:40});await flushPromises();await page.findAll('[role=menuitem]').find(button=>button.text()==='Editar remoto')!.trigger('click');await flushPromises();const dialog=page.getComponent(RemoteEditDialog);expect(dialog.props()).toMatchObject({repositoryId:2,workspaceId:1,remote:'origin'});dialog.vm.$emit('busy',true);await flushPromises();await page.get('.remote-branch-group h4').trigger('contextmenu');expect(page.find('[role=menu]').exists()).toBe(false);dialog.vm.$emit('busy',false);dialog.vm.$emit('uncertain');dialog.vm.$emit('changed','Saved');dialog.vm.$emit('close');await flushPromises();expect(page.findComponent(RemoteEditDialog).exists()).toBe(false);});
it('supports remote menu keyboard access and closes it on scope change',async()=>{mock();const page=render(true);await flushPromises();await page.get('.remote-branch-group h4').trigger('keydown',{key:'Enter'});expect(page.find('[role=menu]').exists()).toBe(false);await page.get('.remote-branch-group h4').trigger('keydown',{key:'F10',shiftKey:true});await flushPromises();expect(page.find('[role=menu]').exists()).toBe(true);await page.setProps({workspaceId:0});await flushPromises();expect(page.find('[role=menu]').exists()).toBe(false);});
it('routes the remote branch edit action to its parent remote configuration',async()=>{mock();const page=render(true);await flushPromises();page.getComponent(BranchContextMenu).vm.$emit('select','remoteEdit');await flushPromises();expect(page.getComponent(RemoteEditDialog).props('remote')).toBe('origin');});

it('opens a single remote-removal form for the configured remote rather than a remote branch',async()=>{mock();const page=render(true);await flushPromises();await page.get('.remote-branch-group h4').trigger('contextmenu');await flushPromises();await page.findAll('[role=menuitem]').find(b=>b.text()===useLanguageStore().t('remoteDelete'))!.trigger('click');await flushPromises();expect(page.getComponent(BranchActionDialog).props()).toMatchObject({operation:'remoteDelete',repositoryId:2,workspaceId:1,branch:{name:'origin',isRemote:false}});});

it('keeps only the last scheduled history navigation and cancels it on unmount', async () => {
  mock(); const page = render(); await flushPromises(); vi.useFakeTimers();
  await page.findAll('.branch-select')[0]!.trigger('click'); await page.findAll('.branch-select')[1]!.trigger('click');
  await vi.advanceTimersByTimeAsync(250); expect(useExplorerPreferences().historyNavigation[2]).toMatchObject({ branch: 'feature/other', revision: 1 });
  await page.findAll('.branch-select')[0]!.trigger('click'); page.unmount(); view = undefined;
  await vi.advanceTimersByTimeAsync(250); expect(useExplorerPreferences().historyNavigation[2]).toMatchObject({ branch: 'feature/other', revision: 1 });
});
it('cancels single-click navigation when double-click starts a checkout', async () => {
  mock(); const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(ok({ status: { changedFiles: 1 } } as RepositoryChanges));
  const page = render(); await flushPromises(); vi.useFakeTimers();
  const target = page.findAll('.branch-select')[1]!; await target.trigger('click'); await target.trigger('dblclick'); await flushPromises();
  await vi.advanceTimersByTimeAsync(250); expect(useExplorerPreferences().historyNavigation[2]).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(1); expect(page.getComponent(BranchActionDialog).props('checkoutPrompt')).toBe(true);
});
it.each(['current', 'worktree', 'busy'] as const)('does not start checkout for an unavailable branch (%s)', async reason => {
  const api = mock(); api.list.mockResolvedValueOnce(ok({ ...data, branches: [{ ...data.branches[1]!, isCurrent: reason === 'current', isCheckedOut: reason === 'worktree' }] }));
  const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges'); const page = render(); await flushPromises();
  if (reason === 'busy') { page.getComponent(BranchContextMenu).vm.$emit('select', 'create'); await flushPromises(); page.getComponent(BranchActionDialog).vm.$emit('busy', true); }
  page.get('.branch-select').element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await flushPromises(); expect(read).not.toHaveBeenCalled();
});
it.each(['incomplete', 'localized', 'unexpected'] as const)('handles status discovery failure before opening checkout (%s)', async failure => {
  mock(); const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges');
  if (failure === 'incomplete') read.mockResolvedValueOnce(ok<RepositoryChanges>(null));
  else read.mockRejectedValueOnce(failure === 'localized' ? new ApiError('Status unavailable') : new Error('private'));
  const page = render(); await flushPromises(); await page.findAll('.branch-select')[1]!.trigger('dblclick'); await flushPromises();
  expect(page.findComponent(BranchActionDialog).exists()).toBe(false); expect(page.get('[role=alert]').text()).toBeTruthy(); expect(page.text()).not.toContain('private');
  expect(useExplorerPreferences().historyNavigation[2]).toBeUndefined();
});
it.each([false, true])('ignores initial checkout status after a scope change (failed=%s)', async failed => {
  mock(); const pending = deferred<CustomResponse<RepositoryChanges>>(); const read = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockReturnValueOnce(pending.promise);
  const page = render(); await flushPromises(); await page.findAll('.branch-select')[1]!.trigger('dblclick'); await page.setProps({ repositoryId: 3 }); await flushPromises();
  expect(read.mock.calls[0]![2]!.aborted).toBe(true);
  if (failed) pending.reject(new Error('late private')); else pending.resolve(ok({ status: { changedFiles: 0 } } as RepositoryChanges));
  await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false); expect(page.find('[role=alert]').exists()).toBe(false);
});
it('filters remote groups by remote names and matching branches without unrelated groups', async () => {
  const api = mock(); api.resources.mockResolvedValue(ok({ ...resources, remotes: ['origin', 'backup'], branches: [...resources.branches, { name: 'backup/main', remote: 'backup', branch: 'main', sha: 'c'.repeat(40) }] }));
  const page = render(true); await flushPromises(); await page.setProps({ search: 'origin' });
  expect(page.findAll('.remote-branch-group h4').map(item => item.text())).toEqual(['origin']);
  await page.setProps({ search: 'feature' }); expect(page.findAll('.remote-branch-group h4').map(item => item.text())).toEqual(['origin']);
  await page.setProps({ search: 'missing' }); expect(page.findAll('.remote-branch-group')).toHaveLength(0);
});
it.each(['detached', 'unborn'] as const)('can recover a pending operation without branch items (%s)', async state => {
  const api = mock(); api.resources.mockResolvedValue(ok({ ...resources, currentBranch: state === 'unborn' ? 'new' : '', operationState: 'rebase', branches: [], remotes: [] }));
  const page = render(true); await flushPromises(); await page.get('.branch-recovery button').trigger('click'); await flushPromises();
  expect(page.getComponent(BranchActionDialog).props()).toMatchObject({ operation: 'continue', branch: { name: state === 'unborn' ? 'new' : 'repository', remote: '' } });
});

it('shows per-branch push and pull counts aligned separately from truncated names', async () => {
 const api = mock(); api.list.mockResolvedValueOnce(ok({ ...data, branches: [{ ...data.branches[0]!, ahead: 3, behind: 2 }, { ...data.branches[1]!, ahead: 0, behind: 0 }] }));
 const page = render(); await flushPromises(); const tracking = page.get('.branch-tracking'); expect(tracking.text()).toContain('3'); expect(tracking.text()).toContain('2');
 expect(tracking.find('[data-icon="arrow_upward"]').exists()).toBe(true); expect(tracking.find('[data-icon="arrow_downward"]').exists()).toBe(true); expect(page.findAll('.branch-tracking')).toHaveLength(1);
});
it('refreshes recovery state after an uncertain commit operation even when branch tips did not change', async () => {
 const api = mock(); const page = render(); await flushPromises(); expect(page.find('.branch-recovery').exists()).toBe(false);
 api.resources.mockResolvedValueOnce(ok({ ...resources, operationState: 'rebase' })); await refreshResources();
 expect(page.find('.branch-recovery').exists()).toBe(true); expect(api.list).toHaveBeenCalledTimes(2);
});

it('uses the fresh local branch in menus after an external checkout even when resource metadata still has the old branch', async () => {
 const api = mock(); const page = render(); await flushPromises();
 page.getComponent(BranchContextMenu).vm.$emit('open'); await flushPromises();
 api.list.mockResolvedValueOnce(ok({ ...data, currentBranch: 'feature/other', branches: data.branches.map(branch => ({ ...branch, isCurrent: branch.name === 'feature/other' })) }));
 useExplorerStore().localVersions[2] = 1; await flushPromises();
 expect(page.findAllComponents(BranchContextMenu).every(menu => menu.props('currentBranch') === 'feature/other')).toBe(true);
});
