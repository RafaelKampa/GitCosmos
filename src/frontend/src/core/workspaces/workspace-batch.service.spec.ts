import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {WorkspaceBatchService,type WorkspaceBatchInput} from './workspace-batch.service';
import {RepositoryEditApiService} from '../repositories/repository-edit-api.service';
import {RepositoryChangesApiService} from '../repositories/repository-changes-api.service';
import {RepositoryBranchApiService} from '../repositories/repository-branch-api.service';
import {LocalFilesApiService} from '../repositories/local-files-api.service';
import {useLanguageStore} from '../i18n/language.store';
import {useApplicationSettings} from '../preferences/application-settings.store';
import {ApiError} from '../api/api-error';
import {selectAlternative,clearAlternative} from '../profiles/profile-transport';
const ok=<T>(result:T)=>({success:true,result,messages:[],errors:[]});
const token='a'.repeat(64);
const input:WorkspaceBatchInput={repositoryId:1,workspaceId:2,name:'Repo',operation:'commit',message:'Subject\nBody',reference:'feature',tag:'v1',remote:'origin',publish:false,drop:false,mergeOption:'default'};
it.each(['stash','noCheckout','discard'] as const)('reviews branch creation from each current branch with policy %s',async localChangesAction=>{
 const f=fixture();const execute=vi.spyOn(RepositoryBranchApiService.prototype,'execute');
 const result=await f.service.prepare({...input,operation:'create',reference:'',newBranch:' feature/new ',checkoutAfterCreate:true,localChangesAction},f.signal);
 expect(f.branch.mock.calls[0]![0]).toMatchObject({operation:'create',name:'main',newName:'feature/new',expectedCurrentBranch:'main',checkoutAfterCreate:true,localChangesAction});
 expect(result.target).toBe('feature/new');expect(result.item?.execution?.request.newName).toBe('feature/new');expect(execute).not.toHaveBeenCalled();
 await f.service.prepare({...input,operation:'create',reference:'origin/feature',newBranch:'new',checkoutAfterCreate:false},f.signal);
 expect(f.branch.mock.calls[1]![0]).toMatchObject({name:'origin/feature',isRemote:true,remote:'origin',checkoutAfterCreate:false,localChangesAction:'stash'});
 await f.service.prepare({...input,operation:'create',reference:'feature'},f.signal);expect(f.branch.mock.calls[2]![0].newName).toBe('');
});
it('includes configured publication in the reviewed commit batch without executing it',async()=>{
 useApplicationSettings().set('publishAfterCommit',true,{workspaceId:2});const f=fixture();const reviewed=await f.service.prepare(input,f.signal);expect(f.edit.mock.calls[0]![0].push).toBe(true);expect(reviewed.item?.commit?.request.push).toBe(true);
});
it('includes signed-off and submodule settings in their applicable reviewed operations',async()=>{
 const settings=useApplicationSettings();settings.set('signedOff',true,{workspaceId:2});settings.set('updateSubmodulesAfterCheckout',true,{workspaceId:2});const f=fixture();
 const commit=await f.service.prepare(input,f.signal);expect(f.edit.mock.calls[0]![0].signedOff).toBe(true);expect(commit.item?.commit?.request.signedOff).toBe(true);
 const branch=await f.service.prepare({...input,operation:'create',reference:'',newBranch:'feature/submodules'},f.signal);
 expect(f.branch.mock.calls[0]![0]).toMatchObject({name:'main',newName:'feature/submodules',checkoutAfterCreate:true,updateSubmodulesAfterCheckout:true});
 expect(branch.item?.execution?.request.updateSubmodulesAfterCheckout).toBe(true);
});
it('preserves a blank non-creation reference for backend validation instead of substituting the current branch',async()=>{
 const f=fixture();f.branch.mockRejectedValueOnce(new ApiError('A merge source is required'));
 await expect(f.service.prepare({...input,operation:'merge',reference:'   '},f.signal)).rejects.toThrow('A merge source is required');
 expect(f.branch.mock.calls[0]![0]).toMatchObject({operation:'merge',name:'',expectedCurrentBranch:'main'});
 expect(f.edit).not.toHaveBeenCalled();expect(f.files).not.toHaveBeenCalled();
});
it('preserves separately edited descriptions in commit and annotated-tag plans',async()=>{
  const f=fixture();await f.service.prepare({...input,message:'Subject',description:'Explicit body'},f.signal);expect(f.edit.mock.calls[0]![0]).toMatchObject({subject:'Subject',description:'Explicit body'});
  await f.service.prepare({...input,operation:'tag',message:'Release',description:'Release notes'},f.signal);expect(f.branch.mock.calls[0]![0].message).toBe('Release\n\nRelease notes');
});
beforeEach(()=>{setActivePinia(createPinia());localStorage.clear();});afterEach(()=>{vi.restoreAllMocks();clearAlternative({repositoryId:1,workspaceId:2});});
function fixture(){
  const t=useLanguageStore().t;const service=new WorkspaceBatchService(()=>useLanguageStore().language,t);
  const edit=vi.spyOn(RepositoryEditApiService.prototype,'prepare').mockResolvedValue(ok({token,operation:'commit',paths:[],fileCount:1,head:'b'.repeat(40),amend:false,published:false,pushDestination:null,commands:['git commit']}));
  const resources=vi.spyOn(RepositoryBranchApiService.prototype,'getResources').mockResolvedValue(ok({currentBranch:'main',operationState:'',remotes:['origin'],branches:[{name:'origin/feature',sha:'a'.repeat(40),remote:'origin',branch:'feature'}]}));
  const branch=vi.spyOn(RepositoryBranchApiService.prototype,'prepare').mockResolvedValue(ok({token,operation:'merge',name:'feature',newName:'',sha:'c'.repeat(40),canMerge:false,commands:['git merge feature']}));
  const changes=vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockResolvedValue(ok({id:1,name:'Repo',localPath:'C:/repo',status:{} as never,files:[{path:'a.txt',originalPath:null,indexStatus:'M',workTreeStatus:'M',isUntracked:false,isConflicted:false,isSubmodule:false}]}));
  const files=vi.spyOn(LocalFilesApiService.prototype,'prepare').mockResolvedValue(ok({token,action:'stash',paths:['a.txt'],preview:'git stash push'}));
  return{service,edit,resources,branch,changes,files,signal:new AbortController().signal};
}
it('reviews staged content only and keeps the complete message without stage, amend or push side effects',async()=>{
  const f=fixture();selectAlternative({repositoryId:1,workspaceId:2},'7');const result=await f.service.prepare(input,f.signal);
  expect(result.item).toEqual({profileId:7,commit:{token,request:{repositoryId:1,workspaceId:2,operation:'commit',paths:[],subject:'Subject',description:'Body',amend:false,push:false}}});
  expect(result.commands).toEqual(['git commit']);expect(result.target).toBe('b'.repeat(40));expect(f.branch).not.toHaveBeenCalled();expect(f.changes).not.toHaveBeenCalled();expect(input.operation).toBe('commit');
});
it('reviews a named stash with staged and working paths and preserves an explicit machine profile',async()=>{
  const f=fixture();selectAlternative({repositoryId:1,workspaceId:2},'machine');const result=await f.service.prepare({...input,operation:'stash',message:'Named'},f.signal);
  expect(f.changes).toHaveBeenCalledWith(2,1,f.signal);expect(result.item).toEqual({profileId:0,stash:{repositoryId:1,workspaceId:2,action:'stash',area:'working',paths:['a.txt'],stashMessage:'Named',token}});expect(result.commands).toEqual([]);expect(result.paths).toEqual(['a.txt']);
});
it.each(['merge','rebase','tag','stashApply'] as const)('reviews %s with the workspace, current destination and immutable token',async operation=>{
  const f=fixture();const result=await f.service.prepare({...input,operation,publish:true,drop:true,mergeOption:'squash'},f.signal);
  expect(result.item?.profileId).toBeNull();expect(result.item?.execution?.token).toBe(token);expect(result.target).toBe('main');expect(result.canMerge).toBe(false);
  expect(f.branch.mock.calls[0]![0]).toMatchObject({repositoryId:1,workspaceId:2,operation,name:'feature',expectedCurrentBranch:'main'});
  if(operation==='tag')expect(f.branch.mock.calls[0]![0]).toMatchObject({annotatedTag:true,publishTag:true,remote:'origin',newName:'v1',message:input.message});
  if(operation==='stashApply')expect(f.branch.mock.calls[0]![0].dropStashAfterApply).toBe(true);
  if(operation==='merge')expect(f.branch.mock.calls[0]![0].mergeOption).toBe('squash');
});
it('recognizes remote branches and commits as explicit tag targets',async()=>{
  const f=fixture();await f.service.prepare({...input,operation:'merge',reference:'origin/feature'},f.signal);
  expect(f.branch.mock.calls[0]![0]).toMatchObject({isRemote:true,remote:'origin'});
  await f.service.prepare({...input,operation:'tag',reference:'f'.repeat(40)},f.signal);expect(f.branch.mock.calls[1]![0].operation).toBe('commitTag');
});
it.each(['edit','resources','branch','files'] as const)('does not submit a missing %s plan as ready work',async kind=>{
  const f=fixture();f[kind].mockResolvedValueOnce(ok(null) as never);
  const operation=kind==='edit'?'commit':kind==='files'?'stash':'merge';await expect(f.service.prepare({...input,operation},f.signal)).rejects.toThrow();
});
it('handles missing and empty changes without fabricating stash paths',async()=>{
  const f=fixture();f.changes.mockResolvedValueOnce(ok(null));await expect(f.service.prepare({...input,operation:'stash'},f.signal)).rejects.toThrow();
  f.changes.mockResolvedValueOnce(ok({id:1,name:'Repo',localPath:'C:/repo',status:{} as never,files:[]}));await expect(f.service.prepare({...input,operation:'stash'},f.signal)).rejects.toThrow();expect(f.files).not.toHaveBeenCalled();
});
it('supports plans without optional previews and does not require a commit description',async()=>{
  const f=fixture();f.edit.mockResolvedValueOnce(ok({token,operation:'commit',paths:[],fileCount:1,head:'head',amend:false,published:false,pushDestination:null}));
  expect((await f.service.prepare({...input,message:'Subject'},f.signal)).commands).toEqual([]);
  f.branch.mockResolvedValueOnce(ok({token,operation:'merge',name:'feature',newName:'',sha:'a'}));expect((await f.service.prepare({...input,operation:'merge'},f.signal)).commands).toEqual([]);
});
it('reports published history from the rebase plan for the review warning',async()=>{
  const f=fixture();f.branch.mockResolvedValueOnce(ok({token,operation:'rebase',name:'feature',newName:'',sha:'a',published:true}));
  const review=await f.service.prepare({...input,operation:'rebase'},f.signal);expect(review.published).toBe(true);expect(review.input.operation).toBe('rebase');
});
