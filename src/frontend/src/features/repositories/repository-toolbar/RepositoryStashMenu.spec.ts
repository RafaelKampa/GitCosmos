import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import RepositoryStashMenu from './RepositoryStashMenu.vue';
import StashSaveDialog from '../stash-save-dialog/StashSaveDialog.vue';
import ContextPopup from '../../../shared/components/context-popup/ContextPopup.vue';
import { RepositoryStashApiService } from '../../../core/repositories/repository-stash-api.service';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const entry = { reference: 'stash@{0}', sha: 'a'.repeat(40), message: 'On main: My Snapshot', createdAt: '2026-11-28T10:00:00Z' };
const result = { entries: [entry], hasMore: false }; const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { page?.unmount(); page = undefined; vi.unstubAllGlobals(); });
function mock() { return vi.spyOn(RepositoryStashApiService.prototype, 'read').mockResolvedValue(ok(result)); }
function render() { page = mount(RepositoryStashMenu, { props: { repositoryId: 2, workspaceId: 1, disabled: false }, global: { stubs: { StashSaveDialog: true, ContextPopup: { template: '<div role="menu"><slot /></div>' } } } }); return page; }
async function open(view: VueWrapper) { await view.get('.stash-action').trigger('click'); await flushPromises(); }
it('loads recent native stashes only when opened and selects their SHA in history', async () => {
  const api = mock(); const view = render(); expect(api).not.toHaveBeenCalled(); await open(view); expect(api).toHaveBeenCalledWith(2, 1, expect.any(AbortSignal)); expect(view.get('.recent-stash').text()).toContain(entry.message);
  await view.get('.recent-stash').trigger('click'); expect(useExplorerPreferences().historyNavigation[2]).toMatchObject({ sha: entry.sha, stash: true, revision: 1 }); expect(useExplorerPreferences().repositoryTabs[2]).toBe('history'); expect(view.find('[role=menu]').exists()).toBe(false);
  await open(view); await view.get('.recent-stash').trigger('click'); expect(useExplorerPreferences().historyNavigation[2]!.revision).toBe(2);
});
it('opens the Snapshot configuration and propagates successful and uncertain writes', async () => {
  mock(); const view = render(); await open(view); await view.get('.snapshot-action').trigger('click'); const dialog = view.getComponent(StashSaveDialog);
  expect(dialog.props()).toMatchObject({ snapshot: true, repositoryId: 2, workspaceId: 1, area: 'working', initialPaths: [] }); expect(view.find('[role=menu]').exists()).toBe(false);
  dialog.vm.$emit('uncertain'); expect(view.emitted('changed')).toHaveLength(1); dialog.vm.$emit('saved'); await flushPromises(); expect(view.findComponent(StashSaveDialog).exists()).toBe(false); expect(view.emitted('changed')).toHaveLength(2); expect(view.emitted('busy')!.at(-1)).toEqual([false]);
  await open(view); await view.get('.snapshot-action').trigger('click'); view.getComponent(StashSaveDialog).vm.$emit('close'); await flushPromises(); expect(view.findComponent(StashSaveDialog).exists()).toBe(false);
});
it('shows an empty list while still allowing a Snapshot and dismisses the menu', async () => {
  mock().mockResolvedValueOnce(ok({ entries: [], hasMore: false })); const view = render(); await open(view); expect(view.text()).toContain('Nenhum stash'); expect(view.get('.snapshot-action').text()).toContain('Salvar Snapshot'); view.getComponent(ContextPopup).vm.$emit('close'); await flushPromises(); expect(view.find('[role=menu]').exists()).toBe(false);
});
it.each([new ApiError('Localized failure'), new Error('private'), null])('reports stash discovery failure without hiding the Snapshot action: %s', async cause => {
  const api = mock(); if (cause) api.mockRejectedValueOnce(cause); else api.mockResolvedValueOnce(ok(null)); const view = render(); await open(view); expect(view.get('[role=alert]').text()).not.toContain('private'); expect(view.find('.snapshot-action').exists()).toBe(true);
});
it('blocks disabled discovery and toggles a pending menu closed without reloading it', async () => {
  const api = mock(); const view = render(); await view.setProps({ disabled: true }); view.get('.stash-action').element.dispatchEvent(new Event('click')); await flushPromises(); expect(api).not.toHaveBeenCalled(); await view.setProps({ disabled: false });
  await open(view); await open(view); expect(view.find('[role=menu]').exists()).toBe(false); expect(api).toHaveBeenCalledTimes(1);
});
it.each([true, false])('aborts discovery and ignores late results on scope change (failure=%s)', async failed => {
  const api = mock(); let resolve!: (value: ReturnType<typeof ok<typeof result>>) => void; let reject!: (cause: Error) => void;
  api.mockReturnValueOnce(new Promise((done, fail) => { resolve = done; reject = fail; })); const view = render(); await open(view); expect(view.find('[role=status]').exists()).toBe(true);
  await view.setProps({ repositoryId: 3, workspaceId: 0 }); expect(api.mock.calls[0]![2]!.aborted).toBe(true); if (failed) reject(new Error('late private')); else resolve(ok(result)); await flushPromises(); expect(view.find('[role=menu]').exists()).toBe(false); expect(view.find('[role=alert]').exists()).toBe(false);
});
it('aborts a pending read and clears the busy state on unmount', async () => {
  const api = mock(); let resolve!: (value: ReturnType<typeof ok<typeof result>>) => void; api.mockReturnValueOnce(new Promise(done => { resolve = done; })); const view = render(); await open(view); view.unmount(); page = undefined; resolve(ok(result)); await flushPromises(); expect(api.mock.calls[0]![2]!.aborted).toBe(true); expect(view.emitted('busy')!.at(-1)).toEqual([false]);
});
it('uses the current language for the stash request and menu labels', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok(result)))); vi.stubGlobal('fetch', fetchMock); useLanguageStore().setLanguage('es'); const view = render(); await open(view);
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('GetStashes?repositoryId=2&workspaceId=1'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } })); expect(view.get('.snapshot-action').text()).toContain('Guardar Snapshot');
});
