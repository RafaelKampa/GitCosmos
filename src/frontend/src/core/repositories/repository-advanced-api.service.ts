import { ApiBaseService } from '../api/api-base-service';
export interface AdvancedRequest {
 repositoryId:number;workspaceId:number;operation:string;reference?:string;good?:string;production?:string;development?:string;
 featurePrefix?:string;releasePrefix?:string;hotfixPrefix?:string;pattern?:string;patch?:string;paths?:string[];staged?:boolean;
 remote?:string;allRemotes?:boolean;prune?:boolean;tags?:string;pullStrategy?:string;autoStash?:boolean;updateSubmodules?:boolean;confirm?:boolean;page?:number;
}
export interface AdvancedInfo {flowAvailable:boolean;lfsAvailable:boolean;head:string;bisect:string;events:string;hasMore:boolean}
export interface AdvancedPlan {token:string;commands:string[];paths:string[]}
export interface AdvancedResult {authenticationRequired?:boolean;warning?:string;steps:{command:string;success:boolean;output:string}[];success:boolean}
export class RepositoryAdvancedApiService extends ApiBaseService {
 read(request:AdvancedRequest,signal?:AbortSignal){return this.post<AdvancedInfo>('/api/RepositoryAdvanced/Read',request,signal,null);}
 prepare(request:AdvancedRequest,signal?:AbortSignal){return this.post<AdvancedPlan>('/api/RepositoryAdvanced/Prepare',request,signal,null);}
 execute(request:AdvancedRequest,token:string,signal?:AbortSignal){return this.post<AdvancedResult>('/api/RepositoryAdvanced/Execute',{request,token},signal,null);}
}
