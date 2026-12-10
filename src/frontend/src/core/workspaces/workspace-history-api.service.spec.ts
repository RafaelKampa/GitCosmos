import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {WorkspaceHistoryApiService} from './workspace-history-api.service';
beforeEach(()=>setActivePinia(createPinia()));afterEach(()=>vi.unstubAllGlobals());
it('reads and persists preferences and requests only visible batch identities in the selected workspace',async()=>{
  const fetcher=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{batches:[]},errors:[],messages:[]}),{status:200}));vi.stubGlobal('fetch',fetcher);
  const api=new WorkspaceHistoryApiService(()=> 'es',()=> 'error');const signal=new AbortController().signal;
  await api.getPreferences(signal);expect(fetcher.mock.calls[0]![0]).toBe('/api/WorkspaceHistory/GetPreferences');
  await api.savePreferences({minutes:60,similarityPercent:0},signal);expect(JSON.parse(fetcher.mock.calls[1]![1].body)).toEqual({minutes:60,similarityPercent:0});
  const identities=[{repositoryId:2,sha:'a'.repeat(40)}];await api.getBatches(5,identities,signal);
  expect(fetcher.mock.calls[2]![0]).toBe('/api/WorkspaceHistory/GetBatches');expect(JSON.parse(fetcher.mock.calls[2]![1].body)).toEqual({workspaceId:5,commits:identities});expect(fetcher.mock.calls[2]![1].headers['Accept-Language']).toBe('es');
});
