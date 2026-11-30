import { ApiBaseService } from '../api/api-base-service';
import type { GitProfile,ProfileScope,EffectiveProfile,BindProfile } from './git-profile.model';
export class GitProfileApiService extends ApiBaseService {
  getAll(signal?:AbortSignal){return this.get<GitProfile[]>('/api/GitProfile/GetAll',signal);}
  save(request:GitProfile,signal?:AbortSignal){return this.post<GitProfile>('/api/GitProfile/Save',request,signal);}
  remove(id:number,revision:string,signal?:AbortSignal){return this.delete<number>('/api/GitProfile/Delete?'+new URLSearchParams({id:String(id),revision}),signal);}
  effective(scope:ProfileScope,signal?:AbortSignal){return this.get<EffectiveProfile>('/api/GitProfile/GetEffective?'+new URLSearchParams({repositoryId:String(scope.repositoryId),workspaceId:String(scope.workspaceId)}),signal);}
  bind(request:BindProfile,signal?:AbortSignal){return this.put<boolean>('/api/GitProfile/Bind',request,signal);}
}
