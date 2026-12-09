import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { GitSshApiService } from '../../../core/profiles/git-ssh-api.service';
import { ApiError } from '../../../core/api/api-error';
import SshKeySettings from './SshKeySettings.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
const key = { name: 'work', privateKeyPath: 'C:/keys/work', publicKey: 'ssh-ed25519 public-fixture' }; const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.spyOn(GitSshApiService.prototype, 'getStatus').mockResolvedValue(ok({ keys: [key], agentAvailable: true })); });
afterEach(() => { page?.unmount(); page = undefined; vi.restoreAllMocks(); });
const button = { props: ['label', 'disabled', 'loading'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ label }}</button>' };
function render() { return page = mount(SshKeySettings, { global: { stubs: { CosmicButton: button, Dialog: { props: ['visible'], template: '<div v-if="visible"><slot/></div>' } } } }); }
function click(text: string) { return page!.findAll('button').find(item => item.text() === text)!.trigger('click'); }
it('displays only public material and copies the key and path separately', async () => {
  const clipboard = vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboard } }); render(); await flushPromises();
  expect(page!.text()).toContain(key.privateKeyPath); expect((page!.get('textarea').element as HTMLTextAreaElement).value).toBe(key.publicKey);
  await click('Copiar chave pública'); await flushPromises(); expect(clipboard).toHaveBeenLastCalledWith(key.publicKey); await click('Copiar caminho da chave'); await flushPromises(); expect(clipboard).toHaveBeenLastCalledWith(key.privateKeyPath);
});
it('generates only after explicit unencrypted-key consent and refreshes the list', async () => {
  const generate = vi.spyOn(GitSshApiService.prototype, 'generate').mockResolvedValue(ok(key)); render(); await flushPromises(); await click('Gerar chave Ed25519'); const form = page!.get('form');
  await form.findAll('input')[0]!.setValue('work'); await form.findAll('input')[1]!.setValue('comment'); expect(form.findAll('button').at(-1)!.attributes('disabled')).toBeDefined();
  await form.get('input[type=checkbox]').setValue(true); await form.trigger('submit'); await flushPromises(); expect(generate).toHaveBeenCalledWith('work', 'comment', true, expect.any(AbortSignal)); expect(page!.find('form').exists()).toBe(false);
});
it.each([new ApiError('Localized'), new Error('private-fixture'), null])('preserves failed generation without exposing private diagnostics', async cause => {
  const generate = vi.spyOn(GitSshApiService.prototype, 'generate'); if (cause) generate.mockRejectedValue(cause); else generate.mockResolvedValue(ok(null));
  render(); await flushPromises(); await click('Gerar chave Ed25519'); await page!.get('form').trigger('submit'); await flushPromises(); expect(page!.text()).not.toContain('private-fixture'); expect(page!.find('form').exists()).toBe(true);
});
it('reports a missing agent and aborts outstanding requests when unmounted', async () => {
  const load = vi.spyOn(GitSshApiService.prototype, 'getStatus').mockResolvedValue(ok({ keys: [], agentAvailable: false })); render(); await flushPromises(); expect(page!.text()).toContain('Agente SSH indisponível'); const signal = load.mock.calls[0]![0]!; page!.unmount(); page = undefined; expect(signal.aborted).toBe(true);
});
it('can dismiss generation by Cancel or the dialog close request without writing keys', async () => {
  const generate = vi.spyOn(GitSshApiService.prototype, 'generate'); render(); await flushPromises();
  await click('Gerar chave Ed25519'); await click('Cancelar'); expect(page!.find('form').exists()).toBe(false);
  await click('Gerar chave Ed25519'); page!.getComponent(Dialog).vm.$emit('update:visible', false); await flushPromises(); expect(page!.find('form').exists()).toBe(false); expect(generate).not.toHaveBeenCalled();
});
it.each([false, true])('does not accept late generation results after leaving settings (failure=%s)', async failed => {
  let resolve!: (value: ReturnType<typeof ok<typeof key>>) => void; let reject!: (cause: Error) => void;
  const generate = vi.spyOn(GitSshApiService.prototype, 'generate').mockReturnValue(new Promise((yes, no) => { resolve = yes; reject = no; }));
  render(); await flushPromises(); await click('Gerar chave Ed25519'); await page!.get('form').trigger('submit'); await page!.get('form').trigger('submit'); page!.getComponent(Dialog).vm.$emit('update:visible', false); await flushPromises();
  expect(generate).toHaveBeenCalledTimes(1); expect(page!.find('form').exists()).toBe(true); page!.unmount(); page = undefined;
  if (failed) reject(new Error('late')); else resolve(ok(key)); await flushPromises();
});
it('ignores late discovery and allows retrying an empty response through the HTTP client', async () => {
  let resolve!: (value: Awaited<ReturnType<GitSshApiService['getStatus']>>) => void;
  vi.spyOn(GitSshApiService.prototype, 'getStatus').mockReturnValue(new Promise(yes => { resolve = yes; })); render(); page!.unmount(); page = undefined; resolve(ok(null)); await flushPromises();
  vi.restoreAllMocks(); const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ok(null)))); vi.stubGlobal('fetch', fetch);
  try { render(); await flushPromises(); await click('Tentar novamente'); await flushPromises(); expect(fetch).toHaveBeenCalledTimes(2); expect(fetch.mock.calls[0]![0]).toBe('/api/GitSsh/Get'); }
  finally { vi.unstubAllGlobals(); }
});
