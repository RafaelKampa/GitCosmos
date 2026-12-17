import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import RepositoryStashes from './RepositoryStashes.vue';
import { RepositoryStashApiService } from '../../../core/repositories/repository-stash-api.service';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import CommitContextMenu from '../commit-context-menu/CommitContextMenu.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import stashIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-stashes-cosmic-violet.svg';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const entry = { reference: 'stash@{0}', sha: 'a'.repeat(40), message: "On main: seleção 'nova'", createdAt: '2026-11-28T12:30:00-03:00' };
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function mock() { return vi.spyOn(RepositoryStashApiService.prototype, 'read').mockResolvedValue(ok({ entries: [entry], hasMore: false })); }
it('retains stash rows and the context menu while checking an unchanged list in the background', async () => { const api = mock(); const page = render(); await flushPromises(); const row = page.get('.stash-entry').element; await page.get('.stash-entry').trigger('contextmenu'); await flushPromises(); let resolve!: (value: never) => void; api.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.get('.stash-entry').element).toBe(row); expect(page.findComponent(CommitContextMenu).exists()).toBe(true); expect(page.attributes('aria-busy')).toBe('false'); resolve(ok({ entries: [entry], hasMore: false }) as never); await flushPromises(); expect(page.get('.stash-entry').element).toBe(row); });
it('preserves known stashes on background failure and updates a renamed stash without removing the row', async () => { const api = mock(); const page = render(); await flushPromises(); const row = page.get('.stash-entry').element; api.mockRejectedValueOnce(new ApiError('Background failed')); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.get('.stash-entry').element).toBe(row); api.mockResolvedValueOnce(ok({ entries: [{ ...entry, message: 'Renamed' }], hasMore: false })); useExplorerStore().localVersions[2] = 2; await flushPromises(); expect(page.get('.stash-entry').element).toBe(row); expect(page.get('.stash-entry').text()).toContain('Renamed'); });
it('does not cancel an initial stash read for a background notification', async () => { const api = mock(); let resolve!: (value: never) => void; api.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const page = render(); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(1); resolve(ok({ entries: [entry], hasMore: false }) as never); await flushPromises(); expect(page.findAll('.stash-entry')).toHaveLength(1); });
it('offers stash controls by right click or keyboard and starts an apply review on double-click', async () => { mock(); const page = render(); await flushPromises(); const button = page.get('.stash-entry'); await button.trigger('keydown', { key: 'Enter' }); expect(page.findComponent(CommitContextMenu).exists()).toBe(false); await button.trigger('contextmenu', { clientX: 12, clientY: 34 }); expect(page.getComponent(CommitContextMenu).props()).toMatchObject({ repositoryId: 2, workspaceId: 1, apply: false, x: 12, y: 34, commit: { sha: entry.sha, stashReference: entry.reference } }); page.getComponent(CommitContextMenu).vm.$emit('close'); await flushPromises(); await button.trigger('keydown', { key: 'F10', shiftKey: true }); expect(page.findComponent(CommitContextMenu).exists()).toBe(true); await button.trigger('dblclick'); expect(page.getComponent(CommitContextMenu).props('apply')).toBe(true); });
it('reloads native stashes when the local watcher reports a change', async () => { const api = mock(); render(); await flushPromises(); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(2); });
it('filters stashes by message, reference or SHA from the repository search without another input', async () => {
  const api = mock(); const page = render(); await flushPromises(); expect(page.find('input').exists()).toBe(false);
  for (const search of [' NOVA ', 'stash@{0}', 'aaaa']) { await page.setProps({ search }); expect(page.findAll('.stash-entry')).toHaveLength(1); }
  await page.setProps({ search: 'missing' }); expect(page.findAll('.stash-entry')).toHaveLength(0); expect(page.text()).toContain('Nenhum resultado'); await page.setProps({ search: '' }); expect(page.findAll('.stash-entry')).toHaveLength(1); expect(api).toHaveBeenCalledTimes(1);
});
function render() { const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] }); view = mount(RepositoryStashes, { props: { repositoryId: 2, workspaceId: 1 }, global: { plugins: [router], stubs: { CommitContextMenu: true } } }); return view; }
it('shows native references, SHA/date tooltips and an explicit list limit', async () => {
  mock().mockResolvedValue(ok({ entries: [entry, { ...entry, reference: 'stash@{1}' }], hasMore: true })); const page = render(); expect(page.find('[role=status]').exists()).toBe(true); await flushPromises(); expect(page.findAll('.stash-entry')).toHaveLength(2); expect(page.get('.stash-entry .stash-icon').attributes('src')).toBe(stashIcon); expect(page.get('.stash-entry').attributes('title')).toContain(entry.sha); expect(page.text()).toContain('500');
});
it('navigates to the stash SHA in history without a dialog or changing commit filters', async () => {
  mock(); const page = render(); await flushPromises(); const prefs = useExplorerPreferences(); prefs.historyFilters[2] = { branch: 'main', search: 'saved' };
  const files = vi.spyOn(RepositoryStashApiService.prototype, 'files'); await page.get('.stash-entry').trigger('click'); await flushPromises();
  expect(prefs.repositoryTabs[2]).toBe('history'); expect(prefs.historyNavigation[2]).toEqual({ branch: '', sha: entry.sha, revision: 1, stash: true }); expect(prefs.historyFilters[2]).toEqual({ branch: 'main', search: 'saved' }); expect(page.get('.stash-entry').attributes('aria-pressed')).toBe('true'); expect(page.vm.$router.currentRoute.value.path).toBe('/workspaces/1/repositories/2'); expect(files).not.toHaveBeenCalled(); expect(page.find('[role=dialog]').exists()).toBe(false);
  await page.get('.stash-entry').trigger('click'); expect(prefs.historyNavigation[2]!.revision).toBe(2);
  prefs.historyNavigation[2] = { branch: 'main', sha: entry.sha, revision: 3 }; await flushPromises(); expect(page.get('.stash-entry').attributes('aria-pressed')).toBe('false');
  await page.setProps({ workspaceId: 0 }); await flushPromises(); await page.get('.stash-entry').trigger('click'); await flushPromises(); expect(page.vm.$router.currentRoute.value.path).toBe('/repositories/2');
});
it('refreshes this repository after stash writes, repository updates, scope changes and language changes', async () => {
  const api = mock(); const page = render(); await flushPromises(); const prefs = useExplorerPreferences(); prefs.stashVersions[3] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(1); prefs.stashVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(2); expect(prefs.repositoryVersions[2]).toBeUndefined(); prefs.repositoryVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(3); prefs.resourceVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(4);
  await page.setProps({ repositoryId: 3, workspaceId: 0 }); await flushPromises(); expect(api).toHaveBeenLastCalledWith(3, 0, expect.any(AbortSignal)); useLanguageStore().setLanguage('en'); await flushPromises(); expect(api).toHaveBeenCalledTimes(6); expect(page.find('.stash-list-refresh').exists()).toBe(false);
});
it('shows an empty native list explicitly', async () => { mock().mockResolvedValueOnce(ok({ entries: [], hasMore: false })); const page = render(); await flushPromises(); expect(page.findAll('.stash-entry')).toHaveLength(0); expect(page.text()).toContain('Nenhum stash neste repositório.'); });
it.each(['localized', 'private', 'incomplete'] as const)('reports %s failures and supports explicit retry', async type => {
  const api = mock(); if (type === 'incomplete') api.mockResolvedValueOnce(ok(null)); else api.mockRejectedValueOnce(type === 'localized' ? new ApiError('Localized failure') : new Error('private'));
  const page = render(); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(true); expect(page.text()).not.toContain('private'); if (type === 'localized') expect(page.get('[role=alert]').text()).toBe('Localized failure'); await page.get('.stash-retry').trigger('click'); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(false);
});
it.each([true, false])('aborts a pending read and ignores late results (error=%s)', async failed => {
  const api = mock(); let resolve!: (value: never) => void; let reject!: (error: Error) => void; api.mockReturnValueOnce(new Promise<never>((done, fail) => { resolve = done; reject = fail; })); const page = render(); await flushPromises(); const signal = api.mock.calls[0]![2]!; page.unmount(); view = undefined; expect(signal.aborted).toBe(true); if (failed) reject(new Error('private')); else resolve(ok(null) as never); await flushPromises();
});
it('ignores a stale failed read after a scope change', async () => {
  const api = mock(); let reject!: (error: Error) => void; api.mockReturnValueOnce(new Promise<never>((_, fail) => { reject = fail; })); const page = render(); await flushPromises(); await page.setProps({ workspaceId: 0 }); await flushPromises(); reject(new Error('private')); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(false);
});
it('uses current language for HTTP requests', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(ok({ entries: [entry], hasMore: false })))); vi.stubGlobal('fetch', fetch); render(); await flushPromises(); expect(fetch).toHaveBeenCalledWith(expect.stringContaining('GetStashes'), expect.objectContaining({ headers: { 'Accept-Language': 'pt-BR' } })); useLanguageStore().setLanguage('es'); await flushPromises(); expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('GetStashes'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
});
