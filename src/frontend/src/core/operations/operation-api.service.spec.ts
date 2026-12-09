import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {OperationApiService} from './operation-api.service';
import {useLanguageStore} from '../i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.unstubAllGlobals());
it('uses domain endpoints with language, immutable submission ID and explicit controls without native diagnostics',async()=>{
  const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:[],errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);
  const i18n=useLanguageStore();i18n.setLanguage('es');const api=new OperationApiService(()=>i18n.language,i18n.t);const signal=new AbortController().signal;
  const request={id:'client-id',parallelism:2,items:[]};await api.start(request,signal);await api.detail('client/id',signal);await api.list(undefined,signal);await api.list(2);await api.control('client-id','cancel',signal);await api.benchmark(4,5,'summary',signal);
  expect(fetch.mock.calls.map(call=>call[0])).toEqual(['/api/Operations/Start','/api/Operations/Get?id=client%2Fid','/api/Operations/List?page=1','/api/Operations/List?page=2','/api/Operations/Control','/api/Operations/Benchmark']);
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual(request);expect(JSON.parse(fetch.mock.calls[4]![1].body)).toEqual({id:'client-id',action:'cancel'});expect(JSON.parse(fetch.mock.calls[5]![1].body)).toEqual({repositoryId:4,workspaceId:5,level:'summary'});expect(fetch.mock.calls[0]![1].headers['Accept-Language']).toBe('es');
});
