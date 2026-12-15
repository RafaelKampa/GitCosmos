import {afterEach,expect,it,vi} from 'vitest';
import {StatisticsApiService} from './statistics-api.service';
afterEach(()=>vi.unstubAllGlobals());
it('encodes scope, dates, reference, author and literal folder paths on read-only endpoints',async()=>{
 const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{},messages:[],errors:[]})));vi.stubGlobal('fetch',fetch);const controller=new AbortController(),api=new StatisticsApiService(()=>'es',()=>''),scope={repositoryId:2,workspaceId:5};
 await api.getStatistics({...scope,from:'2026-01-01',to:'2026-12-31',reference:'refs/heads/feature/a & b',author:'user+test@example.com'},controller.signal);await api.getTree(scope,'HEAD','folder/[literal] & ç',controller.signal);
 const stats=new URL(fetch.mock.calls[0]![0],'http://localhost');expect(stats.pathname).toBe('/api/RepositoryStatistics/Get');expect(stats.searchParams.get('reference')).toBe('refs/heads/feature/a & b');expect(stats.searchParams.get('author')).toBe('user+test@example.com');expect(stats.searchParams.get('workspaceId')).toBe('5');
 const tree=new URL(fetch.mock.calls[1]![0],'http://localhost');expect(tree.pathname).toBe('/api/RepositoryStatistics/Tree');expect(tree.searchParams.get('path')).toBe('folder/[literal] & ç');expect(fetch.mock.calls[1]![1].headers['Accept-Language']).toBe('es');expect(fetch.mock.calls[1]![1].method).toBeUndefined();controller.abort();expect(fetch.mock.calls[1]![1].signal.aborted).toBe(true);
});
