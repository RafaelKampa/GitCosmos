import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import StashSaveDialog from './StashSaveDialog.vue';
import { RepositoryChangesApiService } from '../../../core/repositories/repository-changes-api.service';
import { LocalFilesApiService } from '../../../core/repositories/local-files-api.service';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const file = (path: string, staged = false) => ({ path, originalPath: null, indexStatus: staged ? 'M' : '.', workTreeStatus: staged ? '.' : '?', isUntracked: !staged, isSubmodule: false, isConflicted: false });
const snapshot = { id: 2, name: 'Repo', localPath: 'C:/repo', status: { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 2, modified: 1, added: 0, deleted: 0, renamed: 0, untracked: 1, conflicted: 0, staged: 1, unstaged: 1 }, files: [file('a.cs', true), file('new.vue')] };
let view: VueWrapper | undefined; let mountHost: HTMLDivElement | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { view?.unmount(); view = undefined; mountHost?.remove(); mountHost = undefined; vi.unstubAllGlobals(); });
function mock() { return { changes: vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(ok(snapshot)), prepare: vi.spyOn(LocalFilesApiService.prototype, 'prepare').mockResolvedValue(ok({ token: 'review', paths: ['a.cs'], action: 'stash', preview: 'a.cs' })), execute: vi.spyOn(LocalFilesApiService.prototype, 'execute').mockResolvedValue(ok(true)) }; }
function render(attachTo?: HTMLElement, saveSnapshot = false) { view = mount(StashSaveDialog, { attachTo, props: { repositoryId: 2, workspaceId: 1, initialPaths: ['a.cs', 'missing'], area: 'staged', snapshot: saveSnapshot }, global: { stubs: { Dialog: { name: 'Dialog', template: '<div><slot /></div>' } } } }); return view; }
async function save(page: VueWrapper) { await page.get('form').trigger('submit'); await flushPromises(); }
it.each([false, true])('saves a Snapshot of every tracked change and optionally new files (include=%s)', async includeUntracked => {
  const api = mock(); const page = render(undefined, true); await flushPromises();
  expect(page.text()).toContain('mantendo os arquivos e o Stage atuais'); expect(page.find('.stash-candidate-files').exists()).toBe(false); expect(page.find('.stash-selection-toolbar').exists()).toBe(false);
  await page.get('.snapshot-include').setValue(includeUntracked); await page.get('.stash-message').setValue('  My Snapshot  '); await save(page);
  const request = { repositoryId: 2, workspaceId: 1, paths: includeUntracked ? ['a.cs', 'new.vue'] : ['a.cs'], area: 'staged', action: 'snapshot', stashMessage: 'My Snapshot', includeUntracked };
  expect(api.prepare).toHaveBeenCalledWith(request, expect.any(AbortSignal)); expect(api.execute).toHaveBeenCalledWith({ ...request, token: 'review' }, expect.any(AbortSignal)); expect(page.emitted('saved')).toHaveLength(1); expect(useExplorerPreferences().stashVersions[2]).toBe(1);
});
it('ignores an untracked-only working tree until new files are included and resets that option on scope changes', async () => {
  const api = mock(); api.changes.mockResolvedValue(ok({ ...snapshot, files: [file('new.vue')] })); const page = render(undefined, true); await flushPromises();
  expect(page.get('.stash-save').attributes('disabled')).toBeDefined(); await save(page); expect(api.prepare).not.toHaveBeenCalled(); await page.get('.snapshot-include').setValue(true);
  expect(page.get('.stash-save').attributes('disabled')).toBeUndefined(); await page.setProps({ repositoryId: 3 }); await flushPromises(); expect((page.get('.snapshot-include').element as HTMLInputElement).checked).toBe(false);
});
it.each(['conflict', 'submodule'] as const)('does not silently omit an unsupported %s from a Snapshot', async state => {
  const api = mock(); api.changes.mockResolvedValueOnce(ok({ ...snapshot, files: [{ ...file('unsupported', true), isConflicted: state === 'conflict', isSubmodule: state === 'submodule' }] }));
  const page = render(undefined, true); await flushPromises(); expect(page.text()).toContain('Resolva os conflitos e alterações em submódulos'); expect(page.get('.stash-save').attributes('disabled')).toBeDefined(); await save(page); expect(api.prepare).not.toHaveBeenCalled();
});
it('includes a tracked rename in the complete Snapshot', async () => {
  const api = mock(); api.changes.mockResolvedValueOnce(ok({ ...snapshot, files: [{ ...file('renamed.cs', true), originalPath: 'old.cs' }] })); const page = render(undefined, true); await flushPromises(); await save(page);
  expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({ action: 'snapshot', paths: ['renamed.cs'] }), expect.any(AbortSignal));
});
it('refreshes an uncertain Snapshot instead of automatically executing it twice', async () => {
  const api = mock(); api.execute.mockRejectedValueOnce(new ApiError('Changed externally')); const page = render(undefined, true); await flushPromises(); await save(page);
  expect(page.emitted('uncertain')).toHaveLength(1); expect(page.get('.snapshot-include').attributes('disabled')).toBeDefined(); await save(page); expect(api.execute).toHaveBeenCalledTimes(1);
  await page.get('.snapshot-reload').trigger('click'); await flushPromises(); await save(page); expect(page.emitted('saved')).toHaveLength(1);
});
it('offers both areas, filters unsupported paths and saves checked files with the optional name and exact review token', async () => {
  const api = mock(); api.changes.mockResolvedValue(ok({ ...snapshot, files: [...snapshot.files, { ...file('conflict'), isConflicted: true }, { ...file('submodule'), isSubmodule: true }, { ...file('renamed'), originalPath: 'old' }] })); const page = render(); await flushPromises();
  expect(page.findAll('input[type=checkbox]')).toHaveLength(2); expect((page.get('[aria-label="a.cs"]').element as HTMLInputElement).checked).toBe(true); await page.get('[aria-label="new.vue"]').setValue(true); await page.get('.stash-message').setValue("  seleção 'nova'  "); await save(page);
  const request = { repositoryId: 2, workspaceId: 1, paths: ['a.cs', 'new.vue'], area: 'staged', action: 'stash', stashMessage: "seleção 'nova'" }; expect(api.prepare).toHaveBeenCalledWith(request, expect.any(AbortSignal)); expect(api.execute).toHaveBeenCalledWith({ ...request, token: 'review' }, expect.any(AbortSignal)); expect(page.emitted('saved')).toHaveLength(1); expect(useExplorerPreferences().stashVersions[2]).toBe(1); expect(useExplorerPreferences().repositoryVersions[2]).toBeUndefined();
});
it('allows clearing, selecting all, blank Git default and explicit cancellation', async () => {
  const api = mock(); const page = render(); await flushPromises(); await page.get('.stash-clear').trigger('click'); expect(page.get('.stash-save').attributes('disabled')).toBeDefined(); await save(page); expect(api.prepare).not.toHaveBeenCalled(); await page.get('.stash-select-all').trigger('click'); await save(page); expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({ stashMessage: '', paths: ['a.cs', 'new.vue'] }), expect.any(AbortSignal)); await page.get('.stash-cancel').trigger('click'); page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); expect(page.emitted('close')).toHaveLength(2);
});
it('shows the complete file path and status next to its checkbox and selects a long path through its label', async () => {
  const api = mock(); const path = 'GitCosmosSamples/frontend/components/' + 'LongFileName'.repeat(12) + '.vue';
  api.changes.mockResolvedValueOnce(ok({ ...snapshot, files: [file(path)] }));
  // jsdom emits checkbox change events from native label activation only for connected controls.
  mountHost = document.createElement('div'); document.body.appendChild(mountHost);
  const page = render(mountHost); await flushPromises();
  const row = page.get('.stash-candidate-files label');
  expect(row.get('.stash-file-path').text()).toBe(path); expect(row.get('.stash-file-path').attributes('title')).toBe(path);
  expect(row.get('.file-status').text()).toBe('+'); expect(row.get('.material-icon').attributes('data-icon')).toBe('description');
  expect(row.get('input').attributes('aria-label')).toBe(path);
  expect(page.get('.stash-save').attributes('disabled')).toBeDefined();
  (row.element as HTMLLabelElement).click(); await flushPromises();
  expect((row.get('input').element as HTMLInputElement).checked).toBe(true);
  expect(page.get('.stash-save').attributes('disabled')).toBeUndefined();
  (row.element as HTMLLabelElement).click(); await flushPromises();
  expect((row.get('input').element as HTMLInputElement).checked).toBe(false);
  expect(page.get('.stash-save').attributes('disabled')).toBeDefined();
  (row.element as HTMLLabelElement).click(); await flushPromises();
  await save(page); expect(api.prepare).toHaveBeenCalledTimes(1); expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({ paths: [path] }), expect.any(AbortSignal));
  expect(page.emitted('saved')).toHaveLength(1);
});
it.each(['noHead', 'conflict', 'empty', 'limit', 'message', 'longMessage'] as const)('blocks invalid stash state %s', async state => {
  const api = mock();
  api.changes.mockResolvedValue(ok({ ...snapshot, status: { ...snapshot.status, hasCommits: state !== 'noHead', conflicted: state === 'conflict' ? 1 : 0 }, files: state === 'empty' ? [] : state === 'limit' ? Array.from({ length: 501 }, (_, i) => file(`${i}.vue`, true)) : snapshot.files }));
  // Snapshot shares the save limit and includes tracked paths without rendering 501 checkbox rows.
  const page = render(undefined, state === 'limit'); await flushPromises();
  if (state === 'message' || state === 'longMessage') await page.get('.stash-message').setValue(state === 'message' ? 'invalid\u007fmessage' : 'x'.repeat(201));
  expect(page.get('.stash-save').attributes('disabled')).toBeDefined(); await save(page);
  expect(api.prepare).not.toHaveBeenCalled(); expect(api.execute).not.toHaveBeenCalled(); expect(page.emitted('saved')).toBeUndefined();
  expect(page.text()).toMatch(/commit|conflitos|limpa|500|mensagem/i);
});
it('accepts exactly 500 tracked paths at the shared save limit', async () => {
  const api = mock(); const files = Array.from({ length: 500 }, (_, i) => file(`${i}.vue`, true));
  api.changes.mockResolvedValueOnce(ok({ ...snapshot, files })); const page = render(undefined, true); await flushPromises();
  expect(page.get('.stash-save').attributes('disabled')).toBeUndefined(); await save(page);
  expect(api.prepare).toHaveBeenCalledWith(expect.objectContaining({ action: 'snapshot', paths: files.map(item => item.path) }), expect.any(AbortSignal));
  expect(api.execute).toHaveBeenCalledTimes(1); expect(page.emitted('saved')).toHaveLength(1);
});
it('preserves edited selection and message on refresh and resets for a different scope', async () => {
  const api = mock(); const page = render(); await flushPromises(); await page.get('[aria-label="new.vue"]').setValue(true); await page.get('.stash-message').setValue('draft'); await page.get('.stash-refresh').trigger('click'); await flushPromises(); expect((page.get('[aria-label="new.vue"]').element as HTMLInputElement).checked).toBe(true); expect((page.get('.stash-message').element as HTMLInputElement).value).toBe('draft'); await page.setProps({ repositoryId: 3, workspaceId: 0, initialPaths: ['new.vue'] }); await flushPromises(); expect(api.changes).toHaveBeenLastCalledWith(0, 3, expect.any(AbortSignal)); expect((page.get('.stash-message').element as HTMLInputElement).value).toBe(''); useLanguageStore().setLanguage('en'); await flushPromises(); expect(page.text()).toContain('Save stash');
});
it.each(['changes', 'prepare', 'execute'] as const)('reports localized %s failures and requires refresh after an uncertain execution', async target => {
  const api = mock(); api[target].mockRejectedValueOnce(new ApiError('Localized error')); const page = render(); await flushPromises(); if (target !== 'changes') await save(page); expect(page.text()).toContain('Localized error'); if (target === 'changes') expect(page.text()).not.toContain('Crie um commit');
  if (target === 'execute') { expect(page.emitted('uncertain')).toHaveLength(1); expect(useExplorerPreferences().stashVersions[2]).toBe(1); await save(page); expect(api.execute).toHaveBeenCalledTimes(1); await page.get('.stash-refresh').trigger('click'); await flushPromises(); await save(page); expect(page.emitted('saved')).toHaveLength(1); }
});
it.each(['changes', 'prepare', 'execute'] as const)('rejects incomplete %s results without exposing private errors', async target => {
  const api = mock(); api[target].mockResolvedValueOnce(ok(null) as never); const page = render(); await flushPromises(); if (target !== 'changes') await save(page); expect(page.find('[role=alert]').exists()).toBe(true); expect(page.text()).not.toContain('private');
});
it('uses a generic localized message for unexpected failures', async () => { const api = mock(); api.changes.mockRejectedValueOnce(new Error('private')); const page = render(); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(true); expect(page.text()).not.toContain('private'); });
it.each(['prepare', 'execute'] as const)('blocks duplicate writes, close, refresh and language reload during %s', async target => {
  const api = mock(); let resolve!: (value: never) => void; api[target].mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const page = render(); await flushPromises(); await save(page); await save(page); page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); page.get('.stash-refresh').element.dispatchEvent(new Event('click')); useLanguageStore().setLanguage('es'); await flushPromises(); expect(page.emitted('close')).toBeUndefined(); expect(api.changes).toHaveBeenCalledTimes(1); expect(api[target]).toHaveBeenCalledTimes(1); resolve((target === 'prepare' ? ok({ token: 'review' }) : ok(true)) as never); await flushPromises(); expect(page.emitted('saved')).toHaveLength(1);
});
it.each(['changes', 'prepare', 'execute'] as const)('aborts %s on unmount and ignores late success', async target => {
  const api = mock(); let resolve!: (value: never) => void; api[target].mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const page = render(); await flushPromises(); if (target !== 'changes') await save(page); const signal = api[target].mock.calls.at(-1)!.at(-1) as AbortSignal; page.unmount(); view = undefined; expect(signal.aborted).toBe(true); resolve(ok(target === 'changes' ? snapshot : target === 'prepare' ? { token: 'review' } : true) as never); await flushPromises(); expect(page.emitted('saved')).toBeUndefined();
});
it.each(['changes', 'prepare', 'execute'] as const)('ignores late %s failures after a scope change', async target => {
  const api = mock(); let reject!: (cause: Error) => void; api[target].mockReturnValueOnce(new Promise<never>((_, fail) => { reject = fail; })); const page = render(); await flushPromises(); if (target !== 'changes') await save(page); await page.setProps({ repositoryId: 3 }); await flushPromises(); reject(new Error('private')); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(false);
});
it('uses the live language callback for discovery and HTTP headers', async () => {
  mock().changes.mockRestore(); const fetch = vi.fn(async () => new Response(JSON.stringify(ok(snapshot)))); vi.stubGlobal('fetch', fetch); const page = render(); await flushPromises(); expect(fetch).toHaveBeenCalledWith(expect.stringContaining('workspaceId=1&repositoryId=2'), expect.objectContaining({ headers: { 'Accept-Language': 'pt-BR' } })); useLanguageStore().setLanguage('es'); await flushPromises(); expect(fetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ headers: { 'Accept-Language': 'es' } })); page.unmount(); view = undefined;
});
