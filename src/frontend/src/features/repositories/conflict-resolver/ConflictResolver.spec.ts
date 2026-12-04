import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ConflictMergeEditor from './ConflictMergeEditor.vue';
import ConflictResolver from './ConflictResolver.vue';
import { RepositoryConflictApiService } from '../../../core/repositories/repository-conflict-api.service';
import { ApiError } from '../../../core/api/api-error';
import { useLanguageStore } from '../../../core/i18n/language.store';
import type { RepositoryConflict } from '../../../core/repositories/models/repository-conflict.model';
const token = 'a'.repeat(64); const version = { kind: 'text' as const, text: 'code', sha: 'b'.repeat(40), mode: '100644' };
const conflict: RepositoryConflict = { path: 'file.txt', operation: 'merge', token, base: version, ours: version, theirs: version, working: { ...version, text: '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> branch' } };
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] }); let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function mock() { return { read: vi.spyOn(RepositoryConflictApiService.prototype, 'read').mockResolvedValue(ok(conflict)), prepare: vi.spyOn(RepositoryConflictApiService.prototype, 'prepare').mockResolvedValue(ok({ token: 'reviewed', path: 'file.txt', action: 'edit', removesFile: false, kind: 'text', text: 'resolved' })), resolve: vi.spyOn(RepositoryConflictApiService.prototype, 'resolve').mockResolvedValue(ok(true)), external: vi.spyOn(RepositoryConflictApiService.prototype, 'external').mockResolvedValue(ok(true)) }; }
function render() { view = mount(ConflictResolver, { props: { repositoryId: 2, workspaceId: 1, path: 'file.txt' }, global: { stubs: { Dialog: { name: 'Dialog', template: '<div class="dialog"><slot /></div>' } } } }); return view; }
async function review(page: VueWrapper) { if ((page.get('.conflict-action').element as HTMLSelectElement).value === 'edit') await page.get('.conflict-action').setValue('ours'); await page.get('.conflict-prepare').trigger('click'); }
it('resolves selected regions in one merge editor and stages the revalidated result', async () => {
  const api = mock(); const page = render(); await flushPromises(); expect(page.findAll('.conflict-versions section')).toHaveLength(2);
  expect(page.text()).not.toContain('<<<<<<<'); await page.get('.conflict-merge').trigger('click');
  const editor = page.getComponent(ConflictMergeEditor); await editor.findAll('.merge-pick')[0]!.trigger('click');
  expect(page.get('.merge-resolve').attributes('disabled')).toBeUndefined(); await page.get('.merge-resolve').trigger('click'); await flushPromises();
  expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({ action: 'edit', content: 'ours\n' }), expect.any(AbortSignal));
  expect(api.resolve).toHaveBeenCalledWith(expect.objectContaining({ action: 'edit', content: 'ours\n', token: 'reviewed' }), expect.any(AbortSignal)); expect(page.emitted('resolved')).toHaveLength(1);
});
it.each(['ours', 'theirs', 'delete', 'stage'] as const)('reviews %s including absent, binary and external resolutions', async action => {
  const api = mock(); api.read.mockResolvedValue(ok({ ...conflict, operation: 'rebase', base: { ...version, kind: 'absent', text: '' }, ours: { ...version, kind: 'binary', text: '' }, theirs: { ...version, kind: 'tooLarge', text: '' }, working: { ...version, kind: 'binary', text: '' } }));
  api.prepare.mockResolvedValue(ok({ token: 'reviewed', path: 'file.txt', action, removesFile: action === 'delete', kind: 'binary', text: '' })); const page = render(); await flushPromises(); expect(page.text()).toContain('Durante rebase'); expect(page.find('textarea').exists()).toBe(false);
  await page.get('select').setValue(action); await review(page); await flushPromises(); expect(api.prepare.mock.calls[0]![0].content).toBe('');
  expect(page.get('.dialog').text()).toContain(action === 'delete' ? 'remove o arquivo' : 'Resolução binária'); await page.get('.conflict-cancel').trigger('click'); expect(page.find('.dialog').exists()).toBe(false);
});
it('opens the working file externally and reloads only on explicit refresh', async () => {
  const api = mock(); const page = render(); await flushPromises(); await page.get('.conflict-external').trigger('click'); await flushPromises(); expect(api.external).toHaveBeenCalledWith({ repositoryId: 2, workspaceId: 1, path: 'file.txt' }, expect.any(AbortSignal)); expect(page.text()).toContain('Arquivo aberto');
  await page.get('.conflict-refresh').trigger('click'); await flushPromises(); expect(api.read).toHaveBeenCalledTimes(2);
  api.read.mockResolvedValueOnce(ok({ ...conflict, working: { ...version, kind: 'absent', text: '' } })); await page.get('.conflict-refresh').trigger('click'); await flushPromises(); expect(page.get('.conflict-external').attributes('disabled')).toBeDefined();
});
it.each(['read', 'prepare', 'resolve', 'external'] as const)('reports %s failures and prevents blind retry after an uncertain write', async target => {
  const api = mock(); api[target].mockRejectedValueOnce(new ApiError('Localized error')); const page = render(); await flushPromises();
  if (target === 'external') await page.get('.conflict-external').trigger('click');
  if (target === 'prepare' || target === 'resolve') { await review(page); await flushPromises(); if (target === 'resolve') await page.get('.conflict-confirm').trigger('click'); }
  await flushPromises(); expect(page.get('[role="alert"]').text()).toBe('Localized error');
  if (target === 'resolve') { expect(page.emitted('uncertain')).toHaveLength(1); expect(page.get('.conflict-prepare').attributes('disabled')).toBeDefined(); }
  await page.get('.conflict-refresh').trigger('click'); await flushPromises(); expect(page.find('[role="alert"]').exists()).toBe(false);
});
it.each(['read', 'prepare', 'resolve', 'external'] as const)('rejects incomplete %s responses', async target => {
  const api = mock(); api[target].mockResolvedValueOnce(ok(null)); const page = render(); await flushPromises();
  if (target === 'external') await page.get('.conflict-external').trigger('click');
  if (target === 'prepare' || target === 'resolve') { await review(page); await flushPromises(); if (target === 'resolve') await page.get('.conflict-confirm').trigger('click'); }
  await flushPromises(); expect(page.get('[role="alert"]').text()).toContain('resolução');
});
it.each(['read', 'prepare', 'resolve', 'external'].flatMap(stage => [false, true].map(failed => ({ stage: stage as 'read' | 'prepare' | 'resolve' | 'external', failed }))))('ignores late $stage results on a new file (failed=$failed)', async ({ stage, failed }) => {
  const api = mock(); let resolve!: (value: never) => void; let reject!: (cause: Error) => void;
  api[stage].mockReturnValueOnce(new Promise<never>((ok, fail) => { resolve = ok; reject = fail; })); const page = render(); await flushPromises();
  if (stage === 'external') await page.get('.conflict-external').trigger('click');
  if (stage === 'prepare' || stage === 'resolve') { await review(page); await flushPromises(); if (stage === 'resolve') await page.get('.conflict-confirm').trigger('click'); }
  await flushPromises(); await page.setProps({ path: 'another.txt' }); await flushPromises();
  if (failed) reject(new Error('late')); else resolve(ok(null) as never); await flushPromises(); expect(page.find('[role="alert"]').exists()).toBe(false); expect(page.emitted('resolved')).toBeUndefined();
});
it('blocks duplicate confirmations, closes review and reloads language through the real service', async () => {
  const api = mock(); let resolve!: (value: Awaited<ReturnType<RepositoryConflictApiService['resolve']>>) => void; api.resolve.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const page = render(); await flushPromises(); await review(page); await flushPromises(); page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); await flushPromises(); expect(page.find('.dialog').exists()).toBe(false);
  await review(page); await flushPromises(); const confirm = page.get('.conflict-confirm'); await confirm.trigger('click'); confirm.element.dispatchEvent(new Event('click', { bubbles: true })); await flushPromises(); expect(api.resolve).toHaveBeenCalledTimes(1); resolve(ok(true)); await flushPromises();
  api.read.mockRestore(); const fetch = vi.fn(async () => new Response(JSON.stringify(ok(conflict)))); vi.stubGlobal('fetch', fetch); useLanguageStore().setLanguage('es'); await flushPromises(); expect(fetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
});
it('prevents repeated review and native actions while preparation is running', async () => {
  const api = mock(); let resolve!: (value: Awaited<ReturnType<RepositoryConflictApiService['prepare']>>) => void;
  api.prepare.mockReturnValueOnce(new Promise(done => { resolve = done; })); const page = render(); await flushPromises();
  await page.get('.conflict-action').setValue('ours'); const review = page.get('.conflict-prepare'); await review.trigger('click'); await flushPromises();
  review.element.dispatchEvent(new Event('click', { bubbles: true })); page.get('.conflict-external').element.dispatchEvent(new Event('click', { bubbles: true }));
  await flushPromises(); expect(api.prepare).toHaveBeenCalledTimes(1); expect(api.external).not.toHaveBeenCalled();
  resolve(ok({ token: 'reviewed', path: 'file.txt', action: 'edit', removesFile: false, kind: 'text', text: 'resolved' })); await flushPromises(); expect(page.find('.dialog').exists()).toBe(true);
});
it('ignores stale confirm clicks after closing review and refuses retries until an uncertain result is refreshed', async () => {
  const api = mock(); const page = render(); await flushPromises(); await review(page); await flushPromises();
  const oldConfirm = page.get('.conflict-confirm').element; await page.get('.conflict-cancel').trigger('click'); oldConfirm.dispatchEvent(new Event('click', { bubbles: true })); await flushPromises(); expect(api.resolve).not.toHaveBeenCalled();
  api.resolve.mockRejectedValueOnce(new Error('private diagnostics')); await review(page); await flushPromises(); await page.get('.conflict-confirm').trigger('click'); await flushPromises();
  const count = api.prepare.mock.calls.length; page.get('.conflict-prepare').element.dispatchEvent(new Event('click', { bubbles: true })); await flushPromises(); expect(api.prepare).toHaveBeenCalledTimes(count); expect(page.get('[role="alert"]').text()).not.toContain('private');
});
it.each(['read', 'prepare', 'resolve', 'external'] as const)('cancels a pending %s action on unmount and ignores its completion', async stage => {
  const api = mock(); let reject!: (cause: Error) => void; api[stage].mockReturnValueOnce(new Promise<never>((_, fail) => { reject = fail; })); const page = render(); await flushPromises();
  if (stage === 'external') await page.get('.conflict-external').trigger('click');
  if (stage === 'prepare' || stage === 'resolve') { await review(page); await flushPromises(); if (stage === 'resolve') await page.get('.conflict-confirm').trigger('click'); }
  await flushPromises(); const signal = api[stage].mock.calls[0]!.at(-1) as AbortSignal; page.unmount(); view = undefined; expect(signal.aborted).toBe(true); reject(new Error('late')); await flushPromises();
});

it('uses the installed merge tool chosen by the user and resolves one whole side directly', async () => {
 const api = mock(); api.read.mockResolvedValueOnce(ok({ ...conflict, tools: [{ id: 'vscode', name: 'VS Code' }, { id: 'visualstudio', name: 'Visual Studio' }] }));
 const page = render(); await flushPromises(); await page.get('.conflict-tool').setValue('visualstudio'); await page.get('.conflict-external').trigger('click'); await flushPromises();
 expect(api.external).toHaveBeenCalledWith(expect.objectContaining({ tool: 'visualstudio' }), expect.any(AbortSignal));
 await page.findAll('.conflict-side input')[0]!.setValue(true); expect(page.find('.conflict-merge').exists()).toBe(false);
 await page.get('.conflict-prepare').trigger('click'); await flushPromises(); expect(api.resolve).toHaveBeenCalledWith(expect.objectContaining({ action: 'ours' }), expect.any(AbortSignal));
});
it('keeps unresolved edits local, cancels the editor and prevents saving an unresolved or blocked result', async () => {
 const api = mock(); const page = render(); await flushPromises(); await page.get('.conflict-merge').trigger('click');
 page.get('.merge-resolve').element.dispatchEvent(new Event('click', { bubbles: true })); await flushPromises(); expect(api.prepare).not.toHaveBeenCalled();
 await page.get('.merge-cancel').trigger('click'); expect(page.findComponent(ConflictMergeEditor).exists()).toBe(false);
 await page.get('.conflict-merge').trigger('click'); page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); await flushPromises(); expect(page.findComponent(ConflictMergeEditor).exists()).toBe(false);
 await page.findAll('.conflict-side input')[0]!.setValue(true); await page.findAll('.conflict-side input')[1]!.setValue(true); expect(page.find('.conflict-merge').exists()).toBe(true);
});
it('blocks duplicate saves and closing while the merge result is being prepared', async () => {
 const api = mock(); let finish!: (value: never) => void; api.prepare.mockReturnValueOnce(new Promise<never>(done => { finish = done; }));
 const page = render(); await flushPromises(); await page.get('.conflict-merge').trigger('click'); await page.getComponent(ConflictMergeEditor).findAll('.merge-pick')[0]!.trigger('click');
 const save = page.get('.merge-resolve'); await save.trigger('click'); save.element.dispatchEvent(new Event('click', { bubbles: true }));
 page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); await flushPromises(); expect(page.findComponent(ConflictMergeEditor).exists()).toBe(true); expect(api.prepare).toHaveBeenCalledTimes(1);
 finish(ok({ token: 'reviewed', path: 'file.txt', action: 'edit', removesFile: false, kind: 'text', text: 'ours' }) as never); await flushPromises(); expect(api.resolve).toHaveBeenCalledTimes(1);
});
it.each(['prepare', 'resolve'] as const)('keeps the editor draft visible after a %s failure and does not save an unresolved result', async stage => {
 const api = mock(); api[stage].mockRejectedValueOnce(new ApiError('Conflict state changed'));
 const page = render(); await flushPromises(); await page.get('.conflict-merge').trigger('click'); await page.getComponent(ConflictMergeEditor).findAll('.merge-pick')[0]!.trigger('click');
 await page.get('.merge-resolve').trigger('click'); await flushPromises(); expect(page.findComponent(ConflictMergeEditor).exists()).toBe(true); expect(page.text()).toContain('Conflict state changed');
 if (stage === 'prepare') expect(api.resolve).not.toHaveBeenCalled();
 else { page.get('.merge-resolve').element.dispatchEvent(new Event('click', { bubbles: true })); await flushPromises(); expect(api.resolve).toHaveBeenCalledTimes(1); }
});
