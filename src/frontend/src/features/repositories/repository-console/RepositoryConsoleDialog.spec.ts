import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import RepositoryConsoleDialog from './RepositoryConsoleDialog.vue';
import { RepositoryConsoleApiService } from '../../../core/repositories/repository-console-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const tools = [{ id: 'powershell' as const, name: 'PowerShell' }, { id: 'gitbash' as const, name: 'Git Bash' }];
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); }); afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function mock() { return { tools: vi.spyOn(RepositoryConsoleApiService.prototype, 'tools').mockResolvedValue(ok(tools)), open: vi.spyOn(RepositoryConsoleApiService.prototype, 'open').mockResolvedValue(ok(true)) }; }
function render() { view = mount(RepositoryConsoleDialog, { props: { repositoryId: 2, workspaceId: 1 }, global: { stubs: { Dialog: { name: 'Dialog', template: '<div><slot /></div>' } } } }); return view; }
async function open(page: VueWrapper) { await page.get('form').trigger('submit'); await flushPromises(); }
it('discovers and opens consoles inside the selected submodule without changing the parent scope', async () => {
  const api = mock(); const page = render(); await flushPromises(); await page.setProps({ submodulePath: 'libs/module' }); await flushPromises(); expect(api.tools).toHaveBeenLastCalledWith(2, 1, expect.any(AbortSignal), 'libs/module'); await open(page);
  expect(api.open).toHaveBeenCalledWith({ repositoryId: 2, workspaceId: 1, tool: 'powershell', submodulePath: 'libs/module' }, expect.any(AbortSignal));
});
it('lists installed consoles and opens the selected one in the scoped repository', async () => {
  const api = mock(); const page = render(); expect(page.get('select').attributes('disabled')).toBeDefined(); await flushPromises(); expect(page.findAll('option').map(option => option.text())).toEqual(['PowerShell', 'Git Bash']); await page.get('select').setValue('gitbash'); await open(page); expect(api.open).toHaveBeenCalledWith({ repositoryId: 2, workspaceId: 1, tool: 'gitbash' }, expect.any(AbortSignal)); expect(page.emitted('close')).toHaveLength(1);
});
it('explains absent consoles and prevents opening an empty or invalid selection', async () => {
  const api = mock(); api.tools.mockResolvedValueOnce(ok([])); const page = render(); await open(page); await open(page); expect(api.open).not.toHaveBeenCalled(); expect(page.text()).toContain('Nenhuma ferramenta'); expect(page.get('.console-open').attributes('disabled')).toBeDefined();
});
it('supports closing and reloads tools for a changed scope or language', async () => {
  const api = mock(); const page = render(); await flushPromises(); page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); expect(page.emitted('close')).toHaveLength(1); await page.setProps({ repositoryId: 3, workspaceId: 0 }); await flushPromises(); expect(api.tools).toHaveBeenLastCalledWith(3, 0, expect.any(AbortSignal)); useLanguageStore().setLanguage('en'); await flushPromises(); expect(page.get('.console-open').text()).toBe('Open console');
});
it.each(['tools', 'open'] as const)('handles localized, private and incomplete %s failures and supports refresh', async stage => {
  const api = mock(); api[stage].mockRejectedValueOnce(new ApiError('Localized error')); const page = render(); await flushPromises(); if (stage === 'open') await open(page); expect(page.get('[role=alert]').text()).toBe('Localized error'); await page.get('.console-retry').trigger('click'); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(false);
  api[stage].mockResolvedValueOnce(ok(null) as never); if (stage === 'open') await open(page); else { await page.setProps({ repositoryId: 3 }); await flushPromises(); } expect(page.find('[role=alert]').exists()).toBe(true);
  api[stage].mockRejectedValueOnce(new Error('private')); if (stage === 'tools') { await page.get('.console-retry').trigger('click'); await flushPromises(); } else await open(page); expect(page.text()).not.toContain('private');
});
it('blocks duplicate opens, closing and language reload during a pending launch', async () => {
  const api = mock(); let resolve!: (value: never) => void; api.open.mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const page = render(); await flushPromises(); await open(page); await open(page); page.getComponent({ name: 'Dialog' }).vm.$emit('update:visible', false); useLanguageStore().setLanguage('es'); await flushPromises(); expect(page.emitted('close')).toBeUndefined(); expect(api.open).toHaveBeenCalledTimes(1); expect(api.tools).toHaveBeenCalledTimes(1); resolve(ok(true) as never); await flushPromises(); expect(page.emitted('close')).toHaveLength(1);
});
it.each(['tools', 'open'] as const)('cancels %s on unmount and ignores late success', async stage => {
  const api = mock(); let resolve!: (value: never) => void; api[stage].mockReturnValueOnce(new Promise<never>(done => { resolve = done; })); const page = render(); await flushPromises(); if (stage === 'open') await open(page); else await page.get('form').trigger('submit'); const signal = api[stage].mock.calls.at(-1)!.at(-1) as AbortSignal; page.unmount(); view = undefined; expect(signal.aborted).toBe(true); resolve(ok(stage === 'tools' ? tools : true) as never); await flushPromises(); expect(page.emitted('close')).toBeUndefined();
});
it.each(['tools', 'open'] as const)('ignores stale %s errors after a scope change', async stage => {
  const api = mock(); let reject!: (cause: Error) => void; api[stage].mockReturnValueOnce(new Promise<never>((_, fail) => { reject = fail; })); const page = render(); await flushPromises(); if (stage === 'open') await open(page); await page.setProps({ repositoryId: 3 }); await flushPromises(); reject(new Error('private')); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(false);
});
it('uses live language callbacks for console discovery', async () => {
  mock().tools.mockRestore(); const fetch = vi.fn(async () => new Response(JSON.stringify(ok(tools)))); vi.stubGlobal('fetch', fetch); render(); await flushPromises(); useLanguageStore().setLanguage('es'); await flushPromises(); expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('GetTools'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
});
