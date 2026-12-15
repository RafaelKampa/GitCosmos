import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import RepositoryToolbar from './RepositoryToolbar.vue';
import RepositoryStashMenu from './RepositoryStashMenu.vue';
import RepositoryAdvancedDialog from '../repository-advanced/RepositoryAdvancedDialog.vue';
import FetchOptions from '../../../shared/components/fetch-options/FetchOptions.vue';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
import RepositoryConsoleDialog from '../repository-console/RepositoryConsoleDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const resources = { currentBranch: 'main', operationState: '', remotes: ['origin', 'backup'], branches: [{ name: 'origin/server-main', branch: 'server-main', remote: 'origin', sha: 'b'.repeat(40) }] };
const branches = { currentBranch: 'main', isDetached: false, hasCommits: true, branches: [{ name: 'main', sha: 'a'.repeat(40), upstream: 'refs/remotes/origin/server-main', isCurrent: true, isCheckedOut: true }] };
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function mock() { return { resources: vi.spyOn(RepositoryBranchApiService.prototype, 'getResources').mockResolvedValue(ok(resources)), branches: vi.spyOn(RepositoryBranchApiService.prototype, 'getBranches').mockResolvedValue(ok(branches)), refresh: vi.spyOn(useExplorerStore(), 'refreshRepository').mockResolvedValue() }; }
function render() { view = mount(RepositoryToolbar, { props: { repositoryId: 2, workspaceId: 1, disabled: false }, global: { stubs: { RepositoryAdvancedDialog:true,BranchActionDialog: true, RepositoryConsoleDialog: true } } }); return view; }
it('translates Git action labels reactively without changing operation identifiers',async()=>{
 mock();const page=render(),i18n=useLanguageStore();expect(page.get('.pull-action').text()).toContain('Pull');i18n.setTranslateGitTerms(true);await flushPromises();expect(page.get('.pull-action').text()).toContain('Atualizar');expect(page.get('.push-action').text()).toContain('Enviar');expect(page.get('.fetch-action').text()).toContain('Buscar');i18n.setLanguage('es');await flushPromises();expect(page.get('.pull-action').text()).toContain('Actualizar');i18n.setTranslateGitTerms(false);await flushPromises();expect(page.get('.pull-action').text()).toContain('Pull');
});
it('shows behind on Pull and ahead on Push and updates counts after status changes',async()=>{
 mock();const page=render();expect(page.find('.git-commit-count').exists()).toBe(false);
 await page.setProps({behind:2,ahead:3});expect(page.get('.pull-action .git-commit-count').text()).toBe('2');expect(page.get('.push-action .git-commit-count').text()).toBe('3');
 await page.setProps({behind:0,ahead:null});expect(page.find('.git-commit-count').exists()).toBe(false);
});
it('opens advanced operations in the original context and unlocks the toolbar after closing',async()=>{
 mock();const page=render();await page.get('.advanced-action').trigger('click');expect(page.getComponent(RepositoryAdvancedDialog).props()).toMatchObject({repositoryId:2,workspaceId:1});expect(page.get('.fetch-action').attributes('disabled')).toBeDefined();page.getComponent(RepositoryAdvancedDialog).vm.$emit('close');await flushPromises();expect(page.findComponent(RepositoryAdvancedDialog).exists()).toBe(false);expect(page.get('.fetch-action').attributes('disabled')).toBeUndefined();
});
it('locks other actions while the Stash menu is active and refreshes metadata after saving a Snapshot', async () => {
  const api = mock(); const page = render(); const stash = page.getComponent(RepositoryStashMenu);
  stash.vm.$emit('busy', true); await flushPromises(); expect(page.get('.push-action').attributes('disabled')).toBeDefined(); expect(page.emitted('busy')!.at(-1)).toEqual([true]);
  stash.vm.$emit('busy', false); stash.vm.$emit('changed'); await flushPromises(); expect(page.get('.push-action').attributes('disabled')).toBeUndefined(); expect(api.refresh).toHaveBeenCalledTimes(1); expect(useExplorerPreferences().resourceVersions[2]).toBe(1);
});
it('routes the Fetch dropdown to a scoped local-only refresh', async () => {
  mock(); const actions = useRepositoryActions(); const refresh = vi.spyOn(actions, 'refreshLocal').mockResolvedValue(); const fetch = vi.spyOn(actions, 'fetch').mockResolvedValue(); const page = render(); page.getComponent(FetchOptions).vm.$emit('local'); await flushPromises(); expect(refresh).toHaveBeenCalledWith(2); expect(fetch).not.toHaveBeenCalled(); await page.setProps({ disabled: true }); expect(page.getComponent(FetchOptions).props('disabled')).toBe(true);
});
it('offers square Git actions and a scoped console chooser while sharing fetch state with the sidebar', async () => {
  mock(); const actions = useRepositoryActions(); const fetch = vi.spyOn(actions, 'fetch').mockResolvedValue(); const page = render(); expect(page.findAll('.git-action span').map(item => item.text())).toEqual(['Fetch', 'Pull', 'Push', 'Avançado', 'Stash', 'Console']); expect(page.findAll('.git-icon').map(item => item.attributes('data-git-icon'))).toEqual(['fetch', 'pull', 'push', 'advanced', 'stash', 'console']); await page.get('.fetch-action').trigger('click'); expect(fetch).toHaveBeenCalledWith(2, 1);
  actions.busy[2] = true; await flushPromises(); expect(page.get('.push-action').attributes('disabled')).toBeDefined(); expect(page.emitted('busy')!.at(-1)).toEqual([true]); actions.busy[2] = false; actions.errors[2] = 'Fetch failed'; await flushPromises(); expect(page.get('[role=alert]').text()).toBe('Fetch failed');
  await page.get('.console-action').trigger('click'); expect(page.getComponent(RepositoryConsoleDialog).props()).toMatchObject({ repositoryId: 2, workspaceId: 1 }); page.getComponent(RepositoryConsoleDialog).vm.$emit('close'); await flushPromises(); expect(page.findComponent(RepositoryConsoleDialog).exists()).toBe(false);
});
it.each(['pull', 'push'] as const)('reviews %s using the actual current branch and upstream', async operation => {
  const api = mock(); const page = render(); await page.get(`.${operation}-action`).trigger('click'); await flushPromises(); const dialog = page.getComponent(BranchActionDialog); expect(dialog.props()).toMatchObject({ repositoryId: 2, workspaceId: 1, operation, branch: { name: operation === 'pull' ? 'origin/server-main' : 'main', isRemote: operation === 'pull', remote: 'origin', sourceBranch: 'server-main' } });
  dialog.vm.$emit('busy', true); dialog.vm.$emit('close'); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(true); dialog.vm.$emit('busy', false); dialog.vm.$emit('uncertain'); await flushPromises(); expect(useExplorerPreferences().resourceVersions[2]).toBe(1);
  expect(api.refresh).toHaveBeenCalledTimes(1); expect(api.refresh).toHaveBeenLastCalledWith(2, true);
  dialog.vm.$emit('changed', 'done'); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false); expect(useExplorerPreferences().resourceVersions[2]).toBe(2); expect(api.refresh).toHaveBeenCalledTimes(2); expect(api.refresh).toHaveBeenLastCalledWith(2, true);
});
it('permits push setup without upstream but explains why pull needs one', async () => {
  const api = mock(); api.branches.mockResolvedValue(ok({ ...branches, branches: [{ ...branches.branches[0]!, upstream: null }] })); const page = render(); await page.get('.pull-action').trigger('click'); await flushPromises(); expect(page.text()).toContain('upstream'); expect(page.findComponent(BranchActionDialog).exists()).toBe(false);
  await page.get('.push-action').trigger('click'); await flushPromises(); expect(page.getComponent(BranchActionDialog).props('branch')).toMatchObject({ remote: '', sourceBranch: 'main' }); page.getComponent(BranchActionDialog).vm.$emit('close'); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false);
});
it.each(['resources', 'branches', 'current', 'localized', 'private'] as const)('reports %s discovery failures without dispatching a Git action', async failure => {
  const api = mock(); if (failure === 'resources' || failure === 'branches') api[failure].mockResolvedValueOnce(ok(null) as never); else if (failure === 'current') api.branches.mockResolvedValueOnce(ok({ ...branches, branches: [] })); else api.resources.mockRejectedValueOnce(failure === 'localized' ? new ApiError('Localized failure') : new Error('private'));
  const page = render(); await page.get('.push-action').trigger('click'); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(true); expect(page.text()).not.toContain('private'); expect(page.findComponent(BranchActionDialog).exists()).toBe(false);
});
it('blocks disabled and duplicate discovery and resets action state on scope and language changes', async () => {
  const api = mock(); const page = render(); await page.setProps({ disabled: true }); page.get('.push-action').element.dispatchEvent(new Event('click')); await flushPromises(); expect(api.resources).not.toHaveBeenCalled(); await page.setProps({ disabled: false });
  let resolve!: (value: never) => void; api.resources.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); await page.get('.push-action').trigger('click'); page.get('.push-action').element.dispatchEvent(new Event('click')); await flushPromises(); expect(api.resources).toHaveBeenCalledTimes(1); resolve(ok(resources) as never); await flushPromises(); useLanguageStore().setLanguage('en'); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false);
});
it.each([true, false])('ignores late discoveries after scope changes (error=%s)', async failed => {
  const api = mock(); let resolve!: (value: never) => void; let reject!: (error: Error) => void; api.resources.mockReturnValueOnce(new Promise<never>((done, fail) => { resolve = done; reject = fail; })); const page = render(); await page.get('.push-action').trigger('click'); await page.setProps({ repositoryId: 3 }); const signal = api.resources.mock.calls[0]![2]!; expect(signal.aborted).toBe(true); if (failed) reject(new Error('private')); else resolve(ok(resources) as never); await flushPromises(); expect(page.findComponent(BranchActionDialog).exists()).toBe(false); expect(page.find('[role=alert]').exists()).toBe(false);
});
it('uses current language callbacks for HTTP discovery', async () => {
  mock().resources.mockRestore(); const fetch = vi.fn(async () => new Response(JSON.stringify(ok(resources)))); vi.stubGlobal('fetch', fetch); const page = render(); useLanguageStore().setLanguage('es'); await flushPromises(); await page.get('.push-action').trigger('click'); await flushPromises(); expect(fetch).toHaveBeenCalledWith(expect.stringContaining('GetResources'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
});
