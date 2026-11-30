import { ApiBaseService } from '../api/api-base-service';
export class RepositoryInitializationApiService extends ApiBaseService {
 initialize(request:{localPath:string;branch:string;workspaceId:number},signal?:AbortSignal){return this.post<number>('/api/RepositoryInitialization/Initialize',request,signal,null);}
}
