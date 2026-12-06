import { afterEach, expect, it, vi } from 'vitest';
import { ExecutionApiService } from './execution-api.service';
afterEach(() => vi.unstubAllGlobals());
it('queries a receipt without tracking the query itself and forwards language and cancellation', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, result: null }))); vi.stubGlobal('fetch', fetch);
  const controller = new AbortController(); const api = new ExecutionApiService(() => 'es', key => key);
  expect((await api.getStatus('id with spaces', controller.signal)).result).toBeNull();
  expect(fetch).toHaveBeenCalledWith('/api/Execution/GetStatus?id=id%20with%20spaces', expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  controller.abort(); expect((fetch.mock.calls[0]![1].signal as AbortSignal).aborted).toBe(true);
});
it('supports queries without explicit cancellation', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, result: { id: 'receipt', state: 'running' } }))));
  expect((await new ExecutionApiService(() => 'en', key => key).getStatus('receipt')).result?.state).toBe('running');
});
