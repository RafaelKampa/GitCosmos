import { afterEach, expect, it, vi } from 'vitest';
import { GitAccountApiService, type GitAccount } from './git-account-api.service';
import { GitSshApiService } from './git-ssh-api.service';
const account: GitAccount = { id: 2, name: 'Work', provider: 'github', serverUrl: 'https://github.com', username: 'user', revision: 'revision', connected: true };
afterEach(() => { vi.unstubAllGlobals(); });
it('sends secrets only in the save body and keeps the remaining routes credential-free', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(JSON.stringify({ success: true, result: true, errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch);
  const api = new GitAccountApiService(() => 'en', () => 'error'); const signal = new AbortController().signal;
  await api.getAll(signal); await api.save({ ...account, token: 'private-fixture' }, signal); await api.test(2, signal); await api.repositories(2, 3, signal); await api.disconnect(account, signal); await api.remove(account, signal); await api.connectionStatus(2, signal);
  expect(fetch.mock.calls.map(call => call[0])).toEqual(['/api/GitAccount/GetAll', '/api/GitAccount/Save', '/api/GitAccount/Test?id=2', '/api/GitAccount/Repositories?id=2&page=3', '/api/GitAccount/Disconnect?id=2&revision=revision', '/api/GitAccount/Delete?id=2&revision=revision', '/api/GitAccount/ConnectionStatus?id=2']);
  expect(fetch.mock.calls[1]![1]!.body).toContain('private-fixture'); expect(fetch.mock.calls.every(call => !String(call[0]).includes('private-fixture'))).toBe(true);
});
it('lists public SSH metadata and requires explicit consent in the generation request', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(JSON.stringify({ success: true, result: {}, errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch);
  const api = new GitSshApiService(() => 'en', () => 'error'); await api.getStatus(); await api.generate('work', 'comment', true);
  expect(fetch.mock.calls[0]![0]).toBe('/api/GitSsh/Get'); expect(JSON.parse(String(fetch.mock.calls[1]![1]!.body))).toEqual({ name: 'work', comment: 'comment', confirmUnencrypted: true });
});
