import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import GitHubLoginDialog from './GitHubLoginDialog.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { GitHubLoginApiService, type GitHubLogin } from '../../../core/profiles/github-login-api.service';
import { ApiError } from '../../../core/api/api-error';
const account = { id: 7, name: 'Work', provider: 'github', serverUrl: 'https://github.com', username: 'user', revision: 'rev', connected: false };
const grant = (): GitHubLogin => ({ sessionId: 'session', userCode: 'ABCD-EFGH', verificationUri: 'https://github.com/login/device', interval: 5, expiresAt: new Date(Date.now() + 900_000).toISOString() });
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.useFakeTimers(); vi.spyOn(GitHubLoginApiService.prototype, 'begin').mockResolvedValue(ok(grant())); vi.spyOn(GitHubLoginApiService.prototype, 'cancel').mockResolvedValue(ok(true)); });
afterEach(() => { page?.unmount(); page = undefined; vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const button = { props: ['label', 'disabled', 'loading', 'as'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ label }}</button>' };
function render(reconnect = false) { return page = mount(GitHubLoginDialog, { props: { account: reconnect ? account : undefined }, global: { stubs: { Dialog: { props: ['visible'], emits: ['update:visible'], template: '<section><slot/></section>' }, CosmicButton: button, CosmicLoadingStatus: true } } }); }
async function start() { await page!.get('form').trigger('submit'); await flushPromises(); }
async function click(label: string) { await page!.findAll('button').find(item => item.text() === label)!.trigger('click'); await flushPromises(); }
it('shows the code and fixed verification link, follows the interval and emits only account metadata on success', async () => {
  const poll = vi.spyOn(GitHubLoginApiService.prototype, 'poll').mockResolvedValueOnce(ok({ state: 'pending', interval: 10, account: null })).mockResolvedValue(ok({ state: 'completed', interval: 10, account }));
  const clipboard = vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboard } });
  render(); await start(); expect(page!.get('code').text()).toBe('ABCD-EFGH'); expect(page!.find('[href="https://github.com/login/device"]').attributes('rel')).toBe('noopener noreferrer');
  await click('Copiar código'); expect(clipboard).toHaveBeenCalledWith('ABCD-EFGH'); expect(page!.text()).toContain('Código copiado.');
  await vi.advanceTimersByTimeAsync(4999); expect(poll).not.toHaveBeenCalled(); await vi.advanceTimersByTimeAsync(1); expect(poll).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(10_000); expect(page!.emitted('saved')).toEqual([[account]]); expect(page!.emitted('close')).toHaveLength(1); expect(GitHubLoginApiService.prototype.cancel).not.toHaveBeenCalled();
});
it('passes the reviewed account when reconnecting and cancels the session when closed', async () => {
  render(true); expect(page!.text()).toContain('user'); await start(); expect(GitHubLoginApiService.prototype.begin).toHaveBeenCalledWith('Work', account, expect.any(AbortSignal));
  page!.getComponent(Dialog).vm.$emit('update:visible', false); await flushPromises(); expect(GitHubLoginApiService.prototype.cancel).toHaveBeenCalledWith('session'); expect(page!.emitted('close')).toHaveLength(1); await vi.advanceTimersByTimeAsync(60_000); expect(page!.emitted('saved')).toBeUndefined();
});
it('blocks empty names and duplicate requests while allowing cancellation during begin', async () => {
  const pending = deferred<ReturnType<typeof ok<GitHubLogin>>>(); const begin = vi.spyOn(GitHubLoginApiService.prototype, 'begin').mockReturnValue(pending.promise); render();
  await page!.get('input').setValue('  '); await start(); expect(begin).not.toHaveBeenCalled(); await page!.get('input').setValue('Work'); await start(); await start(); expect(begin).toHaveBeenCalledTimes(1);
  await click('Cancelar'); const signal = begin.mock.calls[0]![2]!; expect(signal.aborted).toBe(true); pending.resolve(ok(grant())); await flushPromises(); expect(GitHubLoginApiService.prototype.cancel).toHaveBeenCalledWith('session'); expect(page!.emitted('saved')).toBeUndefined();
});
it.each([new ApiError('Localized'), new Error('private-diagnostic'), null, 'unsafe'])('preserves a failed begin without exposing technical data: %s', async cause => {
  const begin = vi.spyOn(GitHubLoginApiService.prototype, 'begin'); if (cause instanceof Error) begin.mockRejectedValue(cause); else begin.mockResolvedValue(ok(cause ? { ...grant(), verificationUri: 'https://evil.example' } : null));
  render(); await start(); expect(page!.get('[role=alert]').text()).not.toContain('private-diagnostic'); expect(page!.find('code').exists()).toBe(false);
});
it.each(['error', 'null', 'missingAccount'] as const)('stops polling on %s and requires an explicit new code', async kind => {
  const poll = vi.spyOn(GitHubLoginApiService.prototype, 'poll'); if (kind === 'error') poll.mockRejectedValue(new ApiError('Denied')); else poll.mockResolvedValue(ok(kind === 'null' ? null : { state: 'completed', interval: 5, account: null }));
  render(); await start(); await vi.advanceTimersByTimeAsync(5000); expect(page!.find('[role=alert]').exists()).toBe(true); await vi.advanceTimersByTimeAsync(10_000); expect(poll).toHaveBeenCalledTimes(1);
  await start(); expect(GitHubLoginApiService.prototype.begin).toHaveBeenCalledTimes(2); expect(GitHubLoginApiService.prototype.cancel).toHaveBeenCalledWith('session');
});
it('expires locally without sending an overdue poll and permits cancellation even if cleanup fails', async () => {
  vi.spyOn(GitHubLoginApiService.prototype, 'begin').mockResolvedValue(ok({ ...grant(), expiresAt: new Date(Date.now() + 1000).toISOString() })); vi.spyOn(GitHubLoginApiService.prototype, 'cancel').mockRejectedValue(new Error('offline')); const poll = vi.spyOn(GitHubLoginApiService.prototype, 'poll');
  render(); await start(); await vi.advanceTimersByTimeAsync(5000); expect(page!.get('[role=alert]').text()).toContain('expirou'); expect(poll).not.toHaveBeenCalled(); await click('Cancelar'); expect(page!.emitted('close')).toHaveLength(1);
});
it('can explicitly reconcile a lost final response using the same session without restarting login', async () => {
  const poll = vi.spyOn(GitHubLoginApiService.prototype, 'poll').mockRejectedValueOnce(new ApiError('Offline')).mockResolvedValue(ok({ state: 'completed', interval: 5, account }));
  render(); await start(); await vi.advanceTimersByTimeAsync(5000); await click('Conferir resultado'); expect(poll).toHaveBeenCalledTimes(2); expect(GitHubLoginApiService.prototype.begin).toHaveBeenCalledTimes(1); expect(page!.emitted('saved')).toEqual([[account]]);
});
it.each([false, true])('ignores a late poll after unmounting (failure=%s)', async failed => {
  const pending = deferred<Awaited<ReturnType<GitHubLoginApiService['poll']>>>(); const poll = vi.spyOn(GitHubLoginApiService.prototype, 'poll').mockReturnValue(pending.promise); render(); await start(); await vi.advanceTimersByTimeAsync(5000);
  const view = page!; page!.unmount(); page = undefined; expect(poll.mock.calls[0]![1]!.aborted).toBe(true); if (failed) pending.reject(new Error('late')); else pending.resolve(ok({ state: 'completed', interval: 5, account })); await flushPromises(); expect(view.emitted('saved')).toBeUndefined();
});
it.each(['failure', 'lateFailure', 'lateSuccess'])('ignores late clipboard completion and provides manual copy on failure (%s)', async kind => {
  const late = kind !== 'failure';
  const pending = deferred<void>(); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockReturnValue(pending.promise) } }); render(); await start(); await click('Copiar código');
  if (late) { page!.unmount(); page = undefined; } if (kind === 'lateSuccess') pending.resolve(); else pending.reject(new Error('denied')); await flushPromises(); if (!late) expect(page!.get('[role=alert]').text()).toContain('manualmente');
});
it('ignores late begin failures after leaving before a session is created', async () => {
  const pending = deferred<ReturnType<typeof ok<GitHubLogin>>>(); vi.spyOn(GitHubLoginApiService.prototype, 'begin').mockReturnValue(pending.promise); render(); await start(); page!.unmount(); page = undefined; pending.reject(new Error('late')); await flushPromises(); expect(GitHubLoginApiService.prototype.cancel).not.toHaveBeenCalled();
});
it('uses the localized HTTP transport without sending tokens or Git mutation headers to the browser', async () => {
  vi.restoreAllMocks(); const fetch = vi.fn().mockImplementation(async (path: string) => new Response(JSON.stringify(ok(path.endsWith('/Begin') ? grant() : { state: 'completed', interval: 5, account })))); vi.stubGlobal('fetch', fetch);
  render(); await start(); await vi.advanceTimersByTimeAsync(5000); expect(page!.emitted('saved')).toEqual([[account]]);
  expect(fetch.mock.calls[0]![1].headers).toEqual({ 'Accept-Language': 'pt-BR', 'Content-Type': 'application/json' }); expect(fetch.mock.calls[1]![1].body).toBe(JSON.stringify({ sessionId: 'session' }));
});
