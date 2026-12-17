import {useApplicationSettings} from '../preferences/application-settings.store';
import { RepositoryBranchApiService } from '../repositories/repository-branch-api.service';
import { RepositoryEditApiService } from '../repositories/repository-edit-api.service';
import { LocalFilesApiService } from '../repositories/local-files-api.service';
import { RepositoryChangesApiService } from '../repositories/repository-changes-api.service';
import { profileHeaders } from '../profiles/profile-transport';
import type { QueueItem } from '../operations/operation.model';
import type { TranslationKey } from '../i18n/language.store';
import type { RepositoryBranchRequest } from '../repositories/models/repository-branch.model';
import { ApiError } from '../api/api-error';

export type WorkspaceOperation = 'commit'|'stash'|'stashApply'|'merge'|'rebase'|'tag'|'create';
export interface WorkspaceBatchInput {
  repositoryId:number; name:string; workspaceId:number; operation:WorkspaceOperation;
  message:string; description?:string; reference:string; tag:string; remote:string; publish:boolean; drop:boolean;
  newBranch?:string;checkoutAfterCreate?:boolean;localChangesAction?:'noCheckout'|'stash'|'discard';
  mergeOption:'default'|'noFastForward'|'fastForwardOnly'|'squash';
}
export interface WorkspaceReview { input:WorkspaceBatchInput; item?:QueueItem; error:string; commands:string[]; paths?:readonly string[]; published?:boolean; canMerge?:boolean|null; target:string; }

export class WorkspaceBatchService {
  private branch:RepositoryBranchApiService; private edit:RepositoryEditApiService;
  private files:LocalFilesApiService; private changes:RepositoryChangesApiService;
  constructor(language:()=>string,private t:(key:TranslationKey)=>string) {
    this.branch=new RepositoryBranchApiService(language,t);this.edit=new RepositoryEditApiService(language,t);
    this.files=new LocalFilesApiService(language,t);this.changes=new RepositoryChangesApiService(language,t);
  }
  private alternative(path:string,body:unknown) {
    const value=profileHeaders(path,JSON.stringify(body))['X-GitCosmos-Profile'];return value==='machine'?0:value?Number(value):null;
  }
  async prepare(input:WorkspaceBatchInput,signal:AbortSignal):Promise<WorkspaceReview> {
    const result:WorkspaceReview={input:{...input},error:'',commands:[],target:''};
    const scope={repositoryId:input.repositoryId,workspaceId:input.workspaceId};
    if(input.operation==='commit') {
      const request={...scope,operation:'commit' as const,paths:[],subject:input.message.split('\n')[0]!,description:input.description??input.message.split('\n').slice(1).join('\n'),amend:false,push:useApplicationSettings().resolve(input).publishAfterCommit,...(useApplicationSettings().resolve(input).signedOff?{signedOff:true}:{})};
      const plan=(await this.edit.prepare(request,signal)).result;if(!plan)throw new ApiError(this.t('editError'));
      result.item={commit:{request,token:plan.token},profileId:this.alternative('/api/RepositoryEdit/Execute',{request})};result.commands=[...plan.commands??[]];result.target=plan.head;
    } else if(input.operation==='stash') {
      const changes=(await this.changes.getChanges(input.workspaceId,input.repositoryId,signal)).result;
      if(!changes?.files.length)throw new ApiError(this.t('changesClean'));
      const request={...scope,action:'stash',area:'working' as const,paths:changes.files.map(file=>file.path),stashMessage:input.message};
      const plan=(await this.files.prepare(request,signal)).result;if(!plan)throw new ApiError(this.t('branchError'));
      result.item={stash:{...request,token:plan.token},profileId:this.alternative('/api/LocalFiles/Execute',request)};result.paths=plan.paths;
    } else {
      const resources=(await this.branch.getResources(input.repositoryId,input.workspaceId,signal)).result;
      if(!resources)throw new ApiError(this.t('branchError'));
      const name=input.reference.trim()||(input.operation==='create'?resources.currentBranch:'');const remote=resources.branches.find(branch=>branch.name===name);
      const request:RepositoryBranchRequest={...scope,operation:input.operation,name,newName:'',expectedCurrentBranch:resources.currentBranch,...(remote?{isRemote:true,remote:remote.remote}:{})};
      if(/^(?:[a-f\d]{40}|[a-f\d]{64})$/i.test(name)&&input.operation==='tag')request.operation='commitTag';
      if(input.operation==='create')Object.assign(request,{newName:input.newBranch?.trim()??'',checkoutAfterCreate:input.checkoutAfterCreate??true,localChangesAction:input.localChangesAction??'stash',...(useApplicationSettings().resolve(input).updateSubmodulesAfterCheckout?{updateSubmodulesAfterCheckout:true}:{})});
      if(input.operation==='tag')Object.assign(request,{newName:input.tag.trim(),message:input.message+(input.description?'\n\n'+input.description:''),annotatedTag:true,publishTag:input.publish,remote:input.remote});
      if(input.operation==='stashApply')Object.assign(request,{dropStashAfterApply:input.drop});
      if(input.operation==='merge')request.mergeOption=input.mergeOption;
      const plan=(await this.branch.prepare(request,signal)).result;if(!plan)throw new ApiError(this.t('branchError'));
      result.item={execution:{request,token:plan.token},profileId:this.alternative('/api/RepositoryBranch/Execute',{request})};result.commands=[...plan.commands??[]];result.canMerge=plan.canMerge;result.target=input.operation==='create'?request.newName:resources.currentBranch;result.published=plan.published;
    }
    return result;
  }
}
