import { afterEach, expect, it, vi } from 'vitest';
import { RepositoryConsoleApiService } from './repository-console-api.service';
afterEach(() => vi.unstubAllGlobals());
it('encodes registered submodule paths and keeps editor discovery separate from consoles', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, result: [], errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch); const api = new RepositoryConsoleApiService(() => 'en', () => 'Error'); const signal = new AbortController().signal;
  await api.tools(2, 1, signal, 'libs/my module', true); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryConsole/GetTools?repositoryId=2&workspaceId=1&submodulePath=libs%2Fmy%20module&tool=editors', expect.anything());
  await api.reveal(2, 1, signal, 'libs/my module'); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryConsole/Reveal', expect.objectContaining({ body: JSON.stringify({ repositoryId: 2, workspaceId: 1, tool: '', submodulePath: 'libs/my module' }) }));
});
it('discovers and opens an installed console using repository scope and the current language', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, result: true, errors: [], messages: [] }))); vi.stubGlobal('fetch', fetch); const api = new RepositoryConsoleApiService(() => 'es', () => 'Error');
  await api.tools(2, 1); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryConsole/GetTools?repositoryId=2&workspaceId=1', expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  const request = { repositoryId: 2, workspaceId: 1, tool: 'gitbash' }; await api.open(request); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryConsole/Open', expect.objectContaining({ body: JSON.stringify(request), method: 'POST' }));
  const source = new AbortController(); await api.reveal(2, 1, source.signal); expect(fetch).toHaveBeenLastCalledWith('/api/RepositoryConsole/Reveal', expect.objectContaining({ body: JSON.stringify({ repositoryId: 2, workspaceId: 1, tool: '' }), method: 'POST' })); await api.reveal(2, 0);
});
