import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { GitAccountApiService } from '../../../core/profiles/git-account-api.service';
import AccountSelect from './AccountSelect.vue';
import Select from 'primevue/select';
import { ApiError } from '../../../core/api/api-error';
const account = { id: 2, name: 'Work', provider: 'github', serverUrl: 'https://github.com', username: 'user', revision: 'r', connected: true };
const selectStub = { props: ['modelValue', 'options', 'disabled', 'loading'], template: '<div />' };
let page: VueWrapper | undefined;
beforeEach(() => setActivePinia(createPinia())); afterEach(() => { page?.unmount(); page = undefined; vi.restoreAllMocks(); });
it('emits only the selected account metadata and supports clearing the association', async () => {
  vi.spyOn(GitAccountApiService.prototype, 'getAll').mockResolvedValue({ success: true, result: [account], messages: [], errors: [] });
  page = mount(AccountSelect, { global: { stubs: { Select: selectStub } } }); await flushPromises(); const select = page.getComponent(Select); select.vm.$emit('update:modelValue', 2); expect(page.emitted('selected')).toEqual([[account]]); select.vm.$emit('update:modelValue', null); expect(page.emitted('update:modelValue')).toEqual([[2], [null]]);
});
it('shows a recoverable loading error and cancels its request on unmount', async () => {
  const load = vi.spyOn(GitAccountApiService.prototype, 'getAll').mockRejectedValue(new Error('private'));
  page = mount(AccountSelect, { global: { stubs: { Select: selectStub } } }); await flushPromises(); expect(page.get('[role=alert]').text()).not.toContain('private'); const signal = load.mock.calls[0]![0]!; page.unmount(); page = undefined; expect(signal.aborted).toBe(true);
});
it('shows localized failures and treats an absent result as an empty list', async () => {
  const load = vi.spyOn(GitAccountApiService.prototype, 'getAll').mockRejectedValueOnce(new ApiError('Localized'));
  page = mount(AccountSelect, { props: { disabled: true }, global: { stubs: { Select: selectStub } } }); await flushPromises(); expect(page.get('[role=alert]').text()).toBe('Localized');
  page.unmount(); load.mockResolvedValue({ success: true, result: null, errors: [], messages: [] });
  page = mount(AccountSelect, { global: { stubs: { Select: selectStub } } }); await flushPromises(); expect(page.getComponent(Select).props('options')).toEqual([]);
});
it.each([false, true])('ignores account lookup completion after leaving the editor (failure=%s)', async failed => {
  let resolve!: (value: Awaited<ReturnType<GitAccountApiService['getAll']>>) => void; let reject!: (cause: Error) => void;
  vi.spyOn(GitAccountApiService.prototype, 'getAll').mockReturnValue(new Promise((yes, no) => { resolve = yes; reject = no; }));
  page = mount(AccountSelect, { global: { stubs: { Select: selectStub } } }); await page.vm.$nextTick(); expect(page.getComponent(Select).props('disabled')).toBe(true);
  const view = page; page.unmount(); page = undefined;
  if (failed) reject(new Error('late')); else resolve({ success: true, result: [account], errors: [], messages: [] });
  await flushPromises(); expect(view.emitted('selected')).toBeUndefined();
});
it('loads account options through the localized HTTP client', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, result: [account], errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch);
  try { page = mount(AccountSelect, { global: { stubs: { Select: selectStub } } }); await flushPromises(); expect(fetch).toHaveBeenCalledWith('/api/GitAccount/GetAll', expect.objectContaining({ headers: expect.objectContaining({ 'Accept-Language': 'pt-BR' }) })); expect(page.getComponent(Select).props('options')).toEqual([account]); }
  finally { vi.unstubAllGlobals(); }
});
