import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {RepositoryAdvancedApiService} from './repository-advanced-api.service';
import {useLanguageStore} from '../i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.unstubAllGlobals());
it('preserves the reviewed request, token, cancellation and current language in domain HTTP calls',async()=>{
 const fetch=vi.fn().mockImplementation(async()=>new Response(JSON.stringify({success:true,result:{},errors:[],messages:[]})));vi.stubGlobal('fetch',fetch);const i18n=useLanguageStore();i18n.setLanguage('es');const api=new RepositoryAdvancedApiService(()=>i18n.language,i18n.t);const request={repositoryId:1,workspaceId:2,operation:'fetch',prune:true};const signal=new AbortController().signal;
 await api.read(request,signal);await api.prepare(request,signal);await api.execute(request,'review-token',signal);expect(fetch.mock.calls.map(call=>call[0])).toEqual(['/api/RepositoryAdvanced/Read','/api/RepositoryAdvanced/Prepare','/api/RepositoryAdvanced/Execute']);expect(JSON.parse(fetch.mock.calls[2]![1].body)).toEqual({request,token:'review-token'});expect(fetch.mock.calls[0]![1].headers['Accept-Language']).toBe('es');
});
