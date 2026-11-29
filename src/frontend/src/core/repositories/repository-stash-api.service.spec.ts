import { afterEach, expect, it, vi } from 'vitest';
import { RepositoryStashApiService } from './repository-stash-api.service';
afterEach(() => vi.unstubAllGlobals());
it('reads native stash entries and their snapshots with scope, encoded SHA and current language', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, result: [], errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch); const api = new RepositoryStashApiService(() => 'es', () => 'error'); const controller = new AbortController();
  await api.read(2, 1, controller.signal); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryStash/GetStashes?repositoryId=2&workspaceId=1', expect.objectContaining({ signal: expect.any(AbortSignal), headers: { 'Accept-Language': 'es' } }));
  await api.files(3, 0, 'a & b', controller.signal); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryStash/GetFiles?repositoryId=3&workspaceId=0&sha=a+%26+b', expect.objectContaining({ signal: expect.any(AbortSignal) }));
});
