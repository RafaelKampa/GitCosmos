import { afterEach, expect, it, vi } from 'vitest';
import { GitHubLoginApiService } from './github-login-api.service';
import { requestLoading } from '../loading/request-loading';
afterEach(() => vi.unstubAllGlobals());
it('sends only login metadata and session identifiers and keeps polling out of global mutation overlays', async () => {
  const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: true, result: true, errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch);
  const api = new GitHubLoginApiService(() => 'en', () => 'error'); const signal = new AbortController().signal;
  await api.begin('Work', undefined, signal); await api.begin('Work', { id: 2, revision: 'revision' } as never, signal); await api.poll('session', signal); await api.cancel('session');
  expect(fetch.mock.calls.map(call => call[0])).toEqual(['/api/GitHubLogin/Begin', '/api/GitHubLogin/Begin', '/api/GitHubLogin/Poll', '/api/GitHubLogin/Cancel']);
  expect(JSON.parse(fetch.mock.calls[0]![1]!.body)).toEqual({ name: 'Work', accountId: 0, revision: '' }); expect(JSON.parse(fetch.mock.calls[1]![1]!.body).accountId).toBe(2);
  expect(JSON.parse(fetch.mock.calls[2]![1]!.body)).toEqual({ sessionId: 'session' });
  for (const path of ['Begin', 'Poll', 'Cancel']) expect(requestLoading('/api/GitHubLogin/' + path, { method: 'POST' }, () => 'label')).toBeUndefined();
  expect(fetch.mock.calls[2]![1]!.headers).toEqual({ 'Accept-Language': 'en', 'Content-Type': 'application/json' });
});
