import {createPinia,setActivePinia} from 'pinia';
import {useApplicationSettings} from '../preferences/application-settings.store';
import { afterEach, expect, it, vi } from 'vitest';
import { RepositoryHistoryApiService } from './repository-history-api.service';
afterEach(() => {vi.unstubAllGlobals();setActivePinia(undefined);});

it('encodes scoped history, snapshots, commit identifiers and literal paths with cancellation and language', async () => {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: true, result: {}, errors: [], messages: [] })));
  vi.stubGlobal('fetch', fetchMock);
  const api = new RepositoryHistoryApiService(() => 'es', () => 'error');
  const source = new AbortController();
  await api.getHistory(0, 2, 0, null, source.signal);
  await api.getHistory(1, 2, 1, 'abc');
  await api.getCommit(1, 2, 'sha');
  await api.getDiff(0, 2, 'sha', '[a] ç&?#.txt');
  await api.getHistory(1, 2, 0, null, source.signal, { branch: 'feature/ç&', search: 'fix [a] #' });
  await api.getHistory(1, 2, 0, null, source.signal, { branch: '', search: '' });
  expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
    '/api/RepositoryHistory/GetHistory?workspaceId=0&repositoryId=2&page=0&pageSize=50',
    '/api/RepositoryHistory/GetHistory?workspaceId=1&repositoryId=2&page=1&pageSize=50&snapshot=abc',
    '/api/RepositoryHistory/GetCommit?workspaceId=1&repositoryId=2&sha=sha',
    '/api/RepositoryHistory/GetDiff?workspaceId=0&repositoryId=2&sha=sha&path=%5Ba%5D+%C3%A7%26%3F%23.txt',
    '/api/RepositoryHistory/GetHistory?workspaceId=1&repositoryId=2&page=0&pageSize=50&branch=feature%2F%C3%A7%26&search=fix+%5Ba%5D+%23',
    '/api/RepositoryHistory/GetHistory?workspaceId=1&repositoryId=2&page=0&pageSize=50'
  ]);
  expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  source.abort(); expect((fetchMock.mock.calls[0]![1] as RequestInit).signal!.aborted).toBe(true);
});

it('sends the effective context history ordering without changing other filters',async()=>{
 setActivePinia(createPinia());localStorage.clear();const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{},errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);const settings=useApplicationSettings();settings.set('historyOrder','date',{workspaceId:3});const api=new RepositoryHistoryApiService(()=>'en',()=>'error');await api.getHistory(3,1,0,null);expect(fetch.mock.calls[0]![0]).toContain('order=date');await api.getHistory(0,1,0,null);expect(fetch.mock.calls[1]![0]).not.toContain('order=');
});
it('uses first-parent mode for the effective context and keeps branch and pagination scope',async()=>{
 setActivePinia(createPinia());localStorage.clear();const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{},errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);const settings=useApplicationSettings();settings.set('firstParent',true,{workspaceId:3});const api=new RepositoryHistoryApiService(()=>'en',()=>'error');await api.getHistory(3,1,1,'snapshot',undefined,{branch:'main',search:'fix'});const url=new URL(fetch.mock.calls[0]![0],'http://localhost');expect(url.searchParams.get('order')).toBe('firstParent');expect(url.searchParams.get('snapshot')).toBe('snapshot');expect(url.searchParams.get('branch')).toBe('main');expect(url.searchParams.get('search')).toBe('fix');await api.getHistory(0,1,0,null);expect(fetch.mock.calls[1]![0]).not.toContain('firstParent');
});
