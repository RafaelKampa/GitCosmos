import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import CommitContextMenu from './CommitContextMenu.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CommitComparison from './CommitComparison.vue';
import BranchActionDialog from '../repository-branches/BranchActionDialog.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { useRepositoryActions } from '../../../core/repositories/repository-actions.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const sha = 'b'.repeat(40); const commit = { sha, parents: ['a'.repeat(40)], author: 'Author', email: 'author@example.invalid', authoredAt: '2026-11-28T10:00:00Z', subject: 'Subject', message: 'Subject\nBody', refs: '' };
const context = { sha, head: 'c'.repeat(40), currentBranch: 'main', isAncestor: true, parents: commit.parents, stashReference: null as string | null };
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] }); let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); useLanguageStore().setLanguage('en'); vi.spyOn(useRepositoryActions(), 'refreshLocal').mockResolvedValue(); Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true }); }); afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function mock() { return { context: vi.spyOn(RepositoryBranchApiService.prototype, 'getCommitContext').mockResolvedValue(ok(context)), patch: vi.spyOn(RepositoryBranchApiService.prototype, 'getPatch').mockResolvedValue(ok('diff --git\n+code')) }; }
function render(stash = false, apply = false) { view = mount(CommitContextMenu, { props: { repositoryId: 2, workspaceId: 1, commit: stash ? { ...commit, stashReference: 'stash@{0}' } : commit, x: 10, y: 20, apply }, global: { stubs: { ContextPopup: { emits: ['close'], template: '<div role="menu"><slot /></div>' }, BranchActionDialog: true, CommitComparison: true, Dialog: { template: '<div role="dialog"><slot /></div>' } } } }); return view; }
async function choose(text: string) { await view!.findAll('button').find(button => button.text() === text)!.trigger('click'); await flushPromises(); }
it.each([['Create branch', 'commitCreate'], ['New tag…', 'commitTag'], ['Checkout Commit…', 'commitCheckout'], ['Cherry-pick Commit…', 'commitCherryPick'], ['Revert Commit…', 'commitRevert'], ['Reset Current Branch to Here…', 'commitReset'], ['Interactively Rebase to Here…', 'commitInteractiveRebase'], ['Reword…', 'commitReword'], ['Edit…', 'commitEdit'], ['Squash into Parent…', 'commitSquash'], ['Fixup into Parent…', 'commitFixup'], ['Drop…', 'commitDrop']] as const)('reviews %s with its selected commit SHA', async (label, operation) => {
  mock(); const page = render(); await flushPromises(); if (page.find('details').exists()) (page.get('details').element as HTMLDetailsElement).open = true; await choose(label); expect(page.getComponent(BranchActionDialog).props()).toMatchObject({ operation, repositoryId: 2, workspaceId: 1, branch: { sha, name: sha }, context }); const dialog = page.getComponent(BranchActionDialog); dialog.vm.$emit('busy', true); dialog.vm.$emit('busy', false); dialog.vm.$emit('uncertain'); dialog.vm.$emit('changed', 'Done'); await flushPromises(); expect(page.emitted('close')).toBeDefined();
});
it('offers plain rebase only for a commit outside current branch ancestry and opens comparison', async () => { const api = mock(); api.context.mockResolvedValueOnce(ok({ ...context, isAncestor: false })); const page = render(); await flushPromises(); expect(page.find('details').exists()).toBe(false); expect(page.text()).toContain('Rebase Current Branch to Here'); await choose('Rebase Current Branch to Here…'); expect(page.getComponent(BranchActionDialog).props('operation')).toBe('commitRebase'); page.unmount(); render(); await flushPromises(); await choose('Compare to Local Changes'); expect(view!.getComponent(CommitComparison).props()).toMatchObject({ sha, repositoryId: 2, workspaceId: 1 }); view!.getComponent(CommitComparison).vm.$emit('close'); expect(view!.emitted('close')).toBeDefined(); });
it.each([['Apply Stash…', 'stashApply'], ['Rename…', 'stashRename'], ['Delete Stash…', 'stashDelete']] as const)('offers stash action %s without commit rewrite options', async (label, operation) => { const api = mock(); api.context.mockResolvedValueOnce(ok({ ...context, stashReference: 'stash@{0}' })); const page = render(true); await flushPromises(); expect(page.text()).not.toContain('Cherry-pick'); await choose(label); expect(page.getComponent(BranchActionDialog).props('operation')).toBe(operation); });
it('starts a stash application review after double-click, without applying or dropping automatically', async () => { const api = mock(); api.context.mockResolvedValueOnce(ok({ ...context, stashReference: 'stash@{0}' })); const page = render(true, true); await flushPromises(); expect(page.getComponent(BranchActionDialog).props('operation')).toBe('stashApply'); });
it('closes a completed stash action even before the busy-state update reaches its parent', async () => { mock(); const page = render(true, true); await flushPromises(); const action = page.getComponent(BranchActionDialog); action.vm.$emit('busy', true); action.vm.$emit('close'); expect(page.emitted('close')).toHaveLength(1); });
it('opens stash apply details immediately without waiting for commit-context discovery', async () => { const api = mock(); const page = render(true, true); await flushPromises(); expect(api.context).not.toHaveBeenCalled(); expect(page.getComponent(BranchActionDialog).props('context')).toMatchObject({ stashReference: 'stash@{0}', subject: 'Subject' }); });
it('keeps history menu operations enabled while commit context loads', async () => { const api = mock(); let resolve!: (value: never) => void; api.context.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const page = render(); await flushPromises(); expect(page.findAll('[role="menuitem"]').length).toBeGreaterThan(0); expect(page.findAll('[role="menuitem"]').every(button => button.attributes('disabled') === undefined)).toBe(true); resolve(ok(context) as never); await flushPromises(); });
it.each([true, false])('copies commit metadata or SHA without a Git operation (info=%s)', async info => { mock(); const page = render(); await flushPromises(); await choose(info ? 'Copy Commit Info' : 'Copy Commit SHA'); expect(navigator.clipboard.writeText).toHaveBeenCalledWith(info ? expect.stringContaining('Author <author@example.invalid>') : sha); expect(page.emitted('close')).toBeDefined(); });
it('reports clipboard failure', async () => { mock(); vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied')); const page = render(); await flushPromises(); await choose('Copy Commit SHA'); expect(page.get('[role=alert]').text()).not.toBe(''); });
it.each([false, true])('downloads a bounded UTF-8 patch and revokes its URL (stash=%s)', async stash => { const api = mock(); vi.stubGlobal('URL', class extends URL { static createObjectURL = vi.fn(() => 'blob:patch'); static revokeObjectURL = vi.fn(); }); const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { expect(this.download).toBe(sha.slice(0, 12) + '.patch'); expect(this.isConnected).toBe(true); }); const page = render(stash); await flushPromises(); await choose('Save as Patch…'); expect(api.patch).toHaveBeenCalledWith(2, 1, sha, false, '', expect.any(AbortSignal)); expect(click).toHaveBeenCalled(); expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:patch'); expect(page.emitted('close')).toBeDefined(); });
it.each([new ApiError('Localized'), new Error('private'), null])('supports retry after a context read error %s', async cause => { const api = mock(); if (cause) api.context.mockRejectedValueOnce(cause); else api.context.mockResolvedValueOnce(ok(null)); const page = render(); await flushPromises(); expect(page.get('[role=alert]').text()).not.toContain('private'); await page.get('[role=alert] button').trigger('click'); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(false); });
it.each([new ApiError('Patch failed'), new Error('private'), null])('reports patch errors %s', async cause => { const api = mock(); if (cause) api.patch.mockRejectedValueOnce(cause); else api.patch.mockResolvedValueOnce(ok(null)); const page = render(); await flushPromises(); await choose('Save as Patch…'); expect(page.get('[role=alert]').text()).not.toContain('private'); });
it.each([true, false])('ignores a late context read after cancellation (failure=%s)', async failed => { const api = mock(); let resolve!: (value: never) => void; let reject!: (error: Error) => void; api.context.mockReturnValueOnce(new Promise<never>((done, fail) => { resolve = done; reject = fail; })); const page = render(); page.get('button').element.dispatchEvent(new MouseEvent('click', { bubbles: true })); page.unmount(); view = undefined; if (failed) reject(new Error('late')); else resolve(ok(context) as never); await flushPromises(); expect(page.emitted('close')).toBeUndefined(); });

it('uses the active language through the real context HTTP service', async () => {
  mock().context.mockRestore(); useLanguageStore().setLanguage('es');
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok(context)))); vi.stubGlobal('fetch', fetch);
  render(); await flushPromises();
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining('GetCommitContext'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
});
it.each([false, true])('shows and closes the apply fallback while context is unavailable (viaDialog=%s)', async viaDialog => {
  const api = mock(); let resolve!: (value: never) => void;
  api.context.mockReturnValueOnce(new Promise<never>(done => { resolve = done; }));
  const page = render(false, true); expect(page.get('[role=dialog]').text()).toContain(useLanguageStore().t('branchLoading'));
  resolve(ok(null) as never); await flushPromises();
  expect(page.get('[role=alert]').text()).toContain(useLanguageStore().t('historyError'));
  if (viaDialog) page.getComponent(Dialog).vm.$emit('update:visible', false);
  else await page.get('[role=dialog] button').trigger('click');
  expect(page.emitted('close')).toHaveLength(1); expect(api.patch).not.toHaveBeenCalled();
});
it('blocks duplicate patch downloads and other operations before disabled controls render', async () => {
  const api = mock(); let resolve!: (value: never) => void; api.patch.mockReturnValueOnce(new Promise<never>(done => { resolve = done; }));
  vi.stubGlobal('URL', class extends URL { static createObjectURL = vi.fn(() => 'blob:patch'); static revokeObjectURL = vi.fn(); });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const page = render(); await flushPromises();
  const patch = page.findAll('button').find(button => button.text() === 'Save as Patch…')!.element;
  const create = page.findAll('button').find(button => button.text() === 'Create branch')!.element;
  patch.dispatchEvent(new MouseEvent('click', { bubbles: true })); patch.dispatchEvent(new MouseEvent('click', { bubbles: true })); create.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await flushPromises(); expect(api.patch).toHaveBeenCalledTimes(1); expect(page.findComponent(BranchActionDialog).exists()).toBe(false);
  resolve(ok('patch') as never); await flushPromises(); expect(page.emitted('close')).toHaveLength(1); expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:patch');
});
it.each([false, true])('ignores a patch response after unmount without starting a download (failed=%s)', async failed => {
  const api = mock(); let resolve!: (value: never) => void; let reject!: (cause: Error) => void;
  api.patch.mockReturnValueOnce(new Promise<never>((done, fail) => { resolve = done; reject = fail; }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const page = render(); await flushPromises(); await choose('Save as Patch…'); page.unmount(); view = undefined;
  if (failed) reject(new ApiError('late failure')); else resolve(ok('patch') as never);
  await flushPromises(); expect(click).not.toHaveBeenCalled(); expect(page.emitted('close')).toBeUndefined();
});
