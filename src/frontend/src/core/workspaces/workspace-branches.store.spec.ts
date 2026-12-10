import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {useWorkspaceBranches} from './workspace-branches.store';
import {RepositoryBranchApiService} from '../repositories/repository-branch-api.service';
import {ApiError} from '../api/api-error';
import {useLanguageStore} from '../i18n/language.store';
const sources=[{id:1,name:'One'},{id:2,name:'Two'}];
function ok(names:string[]){return{success:true,result:{currentBranch:'main',isDetached:false,hasCommits:true,branches:names.map(name=>({name,sha:name,upstream:null,isCurrent:name==='main',isCheckedOut:false}))},errors:[],messages:[]};}
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('uses the current language and scope through the real branch service',async()=>{
 const transport=vi.fn().mockImplementation(async()=>new Response(JSON.stringify(ok(['main','develop']))));vi.stubGlobal('fetch',transport);
 const store=useWorkspaceBranches(),i18n=useLanguageStore();
 i18n.setLanguage('es');await store.load([sources[0]!],5);
 i18n.setLanguage('en');await store.load([sources[1]!],6);
 expect(transport).toHaveBeenCalledTimes(2);
 expect(transport.mock.calls[0]![0]).toBe('/api/RepositoryBranch/GetBranches?repositoryId=1&workspaceId=5');
 expect(transport.mock.calls[1]![0]).toBe('/api/RepositoryBranch/GetBranches?repositoryId=2&workspaceId=6');
 expect(new Headers(transport.mock.calls[0]![1].headers).get('Accept-Language')).toBe('es');
 expect(new Headers(transport.mock.calls[1]![1].headers).get('Accept-Language')).toBe('en');
 expect(store.names).toEqual(['develop','main']);expect(store.error).toBe('');expect(store.busy).toBe(false);
});
it('intersects actual branch names exactly across repositories, independently of loaded commits',async()=>{
 const api=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockImplementation(async id=>ok(id===1?['main','develop','Main','feature/one','main']:['main','develop','feature/two']));
 const store=useWorkspaceBranches();await store.load(sources,5);expect(store.names).toEqual(['develop','main']);expect(api).toHaveBeenCalledWith(1,5,expect.any(AbortSignal));expect(api).toHaveBeenCalledWith(2,5,expect.any(AbortSignal));
 await store.load([sources[0]!],5);expect(store.names).toEqual(['Main','develop','feature/one','main']);
});
it('does not offer a branch absent from any source, including empty repositories',async()=>{
 vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockImplementation(async id=>ok(id===1?['main']:[]));const store=useWorkspaceBranches();await store.load(sources,5);expect(store.names).toEqual([]);await store.load([],5);expect(store.choices).toHaveLength(1);expect(store.busy).toBe(false);
});
it.each(['pt-BR','en','es'] as const)('translates the all-branches option in %s',language=>{
 useLanguageStore().setLanguage(language);expect(useWorkspaceBranches().choices[0]).toEqual({label:useLanguageStore().t('whAllBranches'),value:''});
});
it.each([new ApiError('Unavailable'),new Error('private')])('reports a failed source without presenting a partial intersection',async cause=>{
 const api=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockRejectedValue(cause);const store=useWorkspaceBranches();await store.load(sources,5);expect(store.names).toEqual([]);expect(store.error).toBe(cause instanceof ApiError?'Unavailable':useLanguageStore().t('historyError'));expect(store.busy).toBe(false);api.mockResolvedValue(ok(['main']));await store.load(sources,5);expect(store.error).toBe('');expect(store.names).toEqual(['main']);
});
it('handles missing response data as a read failure',async()=>{
 vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockResolvedValue({...ok([]),result:null});const store=useWorkspaceBranches();await store.load(sources,5);expect(store.error).toBe(useLanguageStore().t('historyError'));
});
it('ignores cancelled responses after scope changes and limits concurrency to three',async()=>{
 const pending:Array<()=>void>=[];const api=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockImplementation(()=>new Promise(resolve=>pending.push(()=>resolve(ok(['old'])))));
 const store=useWorkspaceBranches(),old=store.load(Array.from({length:5},(_,id)=>({id,name:'Repo'})),5);expect(api).toHaveBeenCalledTimes(3);const signal=api.mock.calls[0]![2]!;
 api.mockResolvedValue(ok(['new']));await store.load([sources[0]!],6);expect(signal.aborted).toBe(true);pending.forEach(resolve=>resolve());await old;expect(store.names).toEqual(['new']);expect(store.busy).toBe(false);store.stop();
});
it('ignores failures arriving after cancellation',async()=>{
 let fail!:(reason:Error)=>void;
 vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockImplementation(()=>new Promise((_,reject)=>{fail=reject;}));
 const store=useWorkspaceBranches(),loading=store.load([sources[0]!],5);store.stop();fail(new Error('cancelled'));await loading;
 expect(store.error).toBe('');expect(store.names).toEqual([]);expect(store.busy).toBe(false);
});
it('fills worker slots until every repository has contributed to the intersection',async()=>{
 const api=vi.spyOn(RepositoryBranchApiService.prototype,'getBranches').mockResolvedValue(ok(['main']));const store=useWorkspaceBranches();
 await store.load(Array.from({length:7},(_,id)=>({id,name:'Repo'})),5);expect(api).toHaveBeenCalledTimes(7);expect(store.names).toEqual(['main']);
});
