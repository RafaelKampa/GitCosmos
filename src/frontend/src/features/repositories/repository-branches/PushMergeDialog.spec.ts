import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import PushMergeDialog from './PushMergeDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useApplicationSettings } from '../../../core/preferences/application-settings.store';
import { ApiError } from '../../../core/api/api-error';
import type { BranchItem, BranchResources, RepositoryBranchPlan } from '../../../core/repositories/models/repository-branch.model';
const sha = 'a'.repeat(40); const branch: BranchItem = { name: 'feature', sha, upstream: 'refs/remotes/origin/feature', isCurrent: false, isCheckedOut: false, isRemote: false, remote: 'origin', sourceBranch: 'feature' };
const resources: BranchResources = { currentBranch: 'main', operationState: '', remotes: ['origin', 'backup'], branches: [{ name: 'origin/feature', remote: 'origin', branch: 'feature', sha }, { name: 'origin/server-main', remote: 'origin', branch: 'server-main', sha }] };
const plan: RepositoryBranchPlan = { token: 'token', operation: 'merge', name: 'feature', newName: '', sha, canMerge: true };
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: ['Done'] });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (cause: Error) => void; const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; }); return { promise, resolve, reject }; }
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { page?.unmount(); page = undefined; vi.unstubAllGlobals(); });
function mock() { return { branches: vi.spyOn(RepositoryBranchApiService.prototype, 'getBranches').mockResolvedValue(ok({ currentBranch: 'main', isDetached: false, hasCommits: true, branches: [branch, { ...branch, name: 'main', upstream: null, isCurrent: true }] })), prepare: vi.spyOn(RepositoryBranchApiService.prototype, 'prepare').mockResolvedValue(ok(plan)), execute: vi.spyOn(RepositoryBranchApiService.prototype, 'execute').mockResolvedValue(ok('done')) }; }
function render(operation: 'push' | 'merge' = 'push', options = resources, item = branch) { page = mount(PushMergeDialog, { props: { repositoryId: 2, workspaceId: 1, operation, branch: item, resources: options }, global: { stubs: { Dialog: { template: '<div role="dialog"><slot /></div>' } } } }); return page; }
async function submit(view: VueWrapper) { await view.get('form').trigger('submit'); await flushPromises(); }
it.each([true,false])('uses inherited no-fast-forward preference %s on the first preview and permits an explicit change',async noFastForward=>{
 const api=mock(),settings=useApplicationSettings();settings.set('noFastForward',true,{repositoryId:2});settings.set('noFastForward',noFastForward,{workspaceId:1});
 const view=render('merge');await flushPromises();const expected=noFastForward?'noFastForward':'default';
 expect(view.get<HTMLSelectElement>('.merge-option').element.value).toBe(expected);
 expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({mergeOption:expected}),expect.any(AbortSignal));
 await view.get('.merge-option').setValue('squash');await submit(view);
 expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({mergeOption:'squash'}),'token',expect.any(AbortSignal));
});
it('pushes the selected branch and destination with both options from the first form', async () => {
  const api = mock(); const view = render(); await flushPromises(); expect(api.prepare).not.toHaveBeenCalled(); expect(api.execute).not.toHaveBeenCalled(); expect(view.get('.operation-submit').text()).toBe('Push');
  await view.get('.push-source').setValue('main'); await view.get('.push-target').setValue(JSON.stringify(['origin', 'server-main'])); await view.get('.push-tags').setValue(true); await view.get('.push-force').setValue(true);
  expect(view.text()).toContain('reescrever'); await submit(view); expect(api.execute).toHaveBeenCalledWith({ repositoryId: 2, workspaceId: 1, operation: 'push', name: 'main', newName: '', remote: 'origin', remoteBranch: 'server-main', pushAllTags: true, forcePush: true }, 'token', expect.any(AbortSignal));
  expect(view.emitted('changed')).toEqual([['Done']]); expect(view.emitted('close')).toHaveLength(1); expect(view.find('.branch-confirm').exists()).toBe(false);
});
it('selects a renamed upstream destination and keeps Force and tags off by default', async () => {
  const api = mock(); api.branches.mockResolvedValueOnce(ok({ currentBranch: 'main', isDetached: false, hasCommits: true, branches: [{ ...branch, upstream: 'refs/remotes/origin/server-main' }] })); const view = render(); await flushPromises();
  expect((view.get('.push-target').element as HTMLSelectElement).value).toBe(JSON.stringify(['origin', 'server-main'])); await submit(view);
  expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({ forcePush: false, pushAllTags: false, remoteBranch: 'server-main' }), expect.any(AbortSignal));
});
it('handles a repository without remotes or available local branches without inventing a push destination', async () => {
  const api = mock(); api.branches.mockResolvedValueOnce(ok({ currentBranch: '', isDetached: true, hasCommits: true, branches: [] })); const view = render('push', { ...resources, remotes: [], branches: [] }, { ...branch, upstream: null }); await flushPromises();
  expect(view.get('.operation-submit').attributes('disabled')).toBeDefined(); await submit(view); expect(api.execute).not.toHaveBeenCalled(); expect(view.find('[role=alert]').exists()).toBe(true);
});
it.each([true, false, null] as const)('previews merge status %s without writing and executes the chosen mode with one click', async canMerge => {
  const api = mock(); api.prepare.mockResolvedValue(ok({ ...plan, canMerge })); const view = render('merge'); await flushPromises(); expect(api.execute).not.toHaveBeenCalled(); expect(view.get('.merge-status').classes('clean')).toBe(canMerge === true); expect(view.get('.merge-status').classes('conflicts')).toBe(canMerge === false);
  expect(view.text()).toContain('feature'); expect(view.text()).toContain('main'); await view.get('.merge-option').setValue('noFastForward'); await submit(view);
  expect(api.prepare).toHaveBeenCalledTimes(2); expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({ operation: 'merge', name: 'feature', mergeOption: 'noFastForward' }), 'token', expect.any(AbortSignal)); expect(view.emitted('close')).toHaveLength(1);
});
it.each([new ApiError('Unavailable'), new Error('private'), null])('never claims a clean merge when preview fails: %s', async cause => {
  const api = mock(); if (cause) api.prepare.mockRejectedValueOnce(cause); else api.prepare.mockResolvedValueOnce(ok(null)); const view = render('merge'); await flushPromises(); expect(view.get('.merge-status').text()).toContain('Não foi possível verificar'); expect(view.text()).not.toContain('private');
});
it.each([new ApiError('Discovery error'), new Error('private'), null])('reports branch discovery failure %s without an automatic mutation', async cause => {
  const api = mock(); if (cause) api.branches.mockRejectedValueOnce(cause); else api.branches.mockResolvedValueOnce(ok(null)); const view = render(); await flushPromises(); expect(view.get('[role=alert]').text()).not.toContain('private'); expect(api.execute).not.toHaveBeenCalled();
});
it.each(['prepare', 'execute'] as const)('retains form choices after an incomplete %s result without automatically retrying', async target => {
  const api = mock(); const view = render(); await flushPromises(); api[target].mockResolvedValueOnce(ok(null) as never); await view.get('.push-tags').setValue(true); await submit(view);
  expect(view.find('[role=alert]').exists()).toBe(true); expect((view.get('.push-tags').element as HTMLInputElement).checked).toBe(true); expect(api.execute).toHaveBeenCalledTimes(target === 'prepare' ? 0 : 1); expect(view.emitted('uncertain')?.length ?? 0).toBe(target === 'execute' ? 1 : 0);
});
it('blocks duplicate submissions and closing while Git executes, then exposes a localized error', async () => {
  const api = mock(); const pending = deferred<ReturnType<typeof ok<string>>>(); api.execute.mockReturnValueOnce(pending.promise); const view = render(); await flushPromises(); await submit(view); await submit(view); view.getComponent(Dialog).vm.$emit('update:visible', false); await flushPromises();
  expect(view.emitted('close')).toBeUndefined(); expect(api.execute).toHaveBeenCalledTimes(1); pending.reject(new ApiError('Remote changed')); await flushPromises(); expect(view.get('[role=alert]').text()).toBe('Remote changed'); expect(view.emitted('uncertain')).toHaveLength(1); await view.get('.operation-cancel').trigger('click'); expect(view.emitted('close')).toHaveLength(1);
});
it.each(['branches', 'prepare', 'execute'] as const)('cancels pending %s on scope change and ignores its late success', async target => {
  const api = mock(); const pending = deferred<never>(); if (target === 'branches') api.branches.mockReturnValueOnce(pending.promise); const view = render(); await flushPromises();
  if (target !== 'branches') { api[target].mockReturnValueOnce(pending.promise); await submit(view); }
  const signal = api[target].mock.calls.at(-1)!.at(-1) as AbortSignal; await view.setProps({ repositoryId: 3, workspaceId: 0 }); pending.resolve(ok(target === 'branches' ? { branches: [branch] } : target === 'prepare' ? plan : 'done') as never); await flushPromises(); expect(signal.aborted).toBe(true); expect(view.emitted('changed')).toBeUndefined(); expect(view.find('[role=alert]').exists()).toBe(false);
});
it.each(['branches', 'prepare', 'execute'] as const)('ignores a late %s failure after unmount', async target => {
  const api = mock(); const pending = deferred<never>(); if (target === 'branches') api.branches.mockReturnValueOnce(pending.promise); const view = render(); await flushPromises();
  if (target !== 'branches') { api[target].mockReturnValueOnce(pending.promise); await submit(view); } const signal = api[target].mock.calls.at(-1)!.at(-1) as AbortSignal;
  view.unmount(); page = undefined; pending.reject(new Error('late private')); await flushPromises(); expect(signal.aborted).toBe(true); expect(view.emitted('changed')).toBeUndefined(); expect(view.emitted('uncertain')).toBeUndefined();
});
it('ignores merge previews after unmount and propagates busy state while checking', async () => {
  const api = mock(); const pending = deferred<ReturnType<typeof ok<RepositoryBranchPlan>>>(); api.prepare.mockReturnValueOnce(pending.promise); const view = render('merge'); await flushPromises(); expect(view.get('.merge-status').text()).toContain('Verificando'); await submit(view); expect(api.execute).not.toHaveBeenCalled(); view.unmount(); page = undefined; pending.resolve(ok(plan)); await flushPromises(); expect(view.emitted('busy')!.at(-1)).toEqual([false]);
});
it('uses the live language callback for HTTP discovery and translates its form', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok({ branches: [branch] })))); vi.stubGlobal('fetch', fetch); useLanguageStore().setLanguage('es'); const view = render(); await flushPromises();
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining('GetBranches'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } })); expect(view.text()).toContain('Enviar todas las tags');
});

it('defaults to the current local branch and its tracked remote, while allowing another source', async () => {
  const api=mock(); api.branches.mockResolvedValueOnce(ok({currentBranch:'main',isDetached:false,hasCommits:true,branches:[branch,{...branch,name:'main',isCurrent:false,upstream:'refs/remotes/origin/server-main'}]}));
  const view=render(); await flushPromises(); expect(view.get<HTMLSelectElement>('.push-source').element.value).toBe('main'); expect(view.get<HTMLSelectElement>('.push-target').element.value).toBe(JSON.stringify(['origin','server-main']));
  await view.get('.push-source').setValue('feature'); expect(view.get<HTMLSelectElement>('.push-target').element.value).toBe(JSON.stringify(['origin','feature']));
});

it('shows conflict status before merge and closes its form after a Git conflict diagnostic', async () => {
 const api = mock(); api.prepare.mockResolvedValue(ok({ ...plan, canMerge: false })); const view = render('merge'); await flushPromises();
 expect(view.get('.merge-status').classes()).toContain('conflicts'); expect(view.get('.merge-status [data-icon]').attributes('data-icon')).toBe('warning');
 expect(view.find('.cosmic-dialog-footer .primary').exists()).toBe(true); api.execute.mockRejectedValueOnce(new ApiError('CONFLICT: content', 500, undefined, 'git_operation_failed')); await submit(view);
 expect(view.emitted('close')).toHaveLength(1); expect(view.emitted('uncertain')).toHaveLength(1); expect(view.emitted('changed')).toBeUndefined();
});
