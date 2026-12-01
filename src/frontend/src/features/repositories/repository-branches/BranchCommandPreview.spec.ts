import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import BranchCommandPreview from './BranchCommandPreview.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
const request = { repositoryId: 1, workspaceId: 0, operation: 'stashApply' as const, name: 'a'.repeat(40), newName: '' };
function response(commands?: string[]) { return new Response(JSON.stringify({ success: true, errors: [], messages: [], result: { commands } })); }
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
async function open() { const details = view!.get('details'); (details.element as HTMLDetailsElement).open = true; await details.trigger('toggle'); await flushPromises(); }
it('prepares only when expanded and refreshes the preview when selected options or language change', async () => {
  const fetch = vi.fn().mockImplementation(() => response(['git stash apply --index abc'])); vi.stubGlobal('fetch', fetch);
  view = mount(BranchCommandPreview, { props: { request, plan: 'pick abc' } }); expect(fetch).not.toHaveBeenCalled(); await open(); expect(view.get('pre').text()).toContain('pick abc');
  await view.setProps({ request: { ...request, dropStashAfterApply: true } }); await flushPromises(); expect(JSON.parse(fetch.mock.calls.at(-1)![1].body).dropStashAfterApply).toBe(true);
  for (const language of ['pt-BR','es','en']) { useLanguageStore().setLanguage(language); await flushPromises(); expect(fetch.mock.calls.at(-1)![1].headers['Accept-Language']).toBe(language); }
  await view.setProps({ disabled: true }); expect(view.find('pre').exists()).toBe(false); await view.setProps({ disabled: false }); await flushPromises();
  const details = view.get('details'); (details.element as HTMLDetailsElement).open = false; await details.trigger('toggle'); const count = fetch.mock.calls.length; await view.setProps({ request: { ...request, name: 'b'.repeat(40) } }); await flushPromises(); expect(fetch).toHaveBeenCalledTimes(count);
});
it('shows localized errors and absence of direct Git commands without inventing a preview', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ success: false, errors: ['Plano indisponível'] }), { status: 409 })).mockImplementation(() => response()); vi.stubGlobal('fetch', fetch);
  view = mount(BranchCommandPreview, { props: { request } }); await open(); expect(fetch).toHaveBeenCalledTimes(1); expect(view.get('[role=alert]').text()).toBe('Plano indisponível');
  await view.get('details').trigger('toggle'); await flushPromises(); expect(fetch).toHaveBeenCalledTimes(1); expect(view.get('[role=alert]').text()).toBe('Plano indisponível');
  await view.setProps({ request: { ...request, newName: 'changed' } }); await flushPromises(); expect(view.text()).toContain('comando Git direto');
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, result: null }))); await view.setProps({ request: { ...request, newName: 'missing' } }); await flushPromises(); expect(view.find('[role=alert]').exists()).toBe(true);
});
it('ignores a late response after options change or unmount', async () => {
  let resolve!: (value: Response) => void; const late = new Promise<Response>(done => { resolve = done; }); const fetch = vi.fn().mockReturnValueOnce(late).mockImplementation(() => response(['git stash apply --index fresh'])); vi.stubGlobal('fetch', fetch);
  view = mount(BranchCommandPreview, { props: { request } }); const details = view.get('details'); (details.element as HTMLDetailsElement).open = true; await details.trigger('toggle');
  await view.setProps({ request: { ...request, newName: 'new' } }); await flushPromises(); resolve(response(['outdated'])); await flushPromises(); expect(view.get('pre').text()).toContain('fresh'); expect(view.text()).not.toContain('outdated');
  view.unmount(); view = undefined;
});
