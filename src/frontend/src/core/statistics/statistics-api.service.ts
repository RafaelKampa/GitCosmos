import {ApiBaseService} from '../api/api-base-service';
export interface StatisticsScope{repositoryId:number;workspaceId:number;}
export interface StatisticsQuery extends StatisticsScope{from:string;to:string;reference:string;author:string;}
export interface StatisticsResult{totalCommits:number;sharedCommits:number;months:{month:string;commits:number}[];contributors:{key:string;name:string;email:string;commits:number;participation:number}[];repositories:{repositoryId:number;name:string;referenceSha:string;commits:number;error:string|null}[];}
export interface TreeItem{path:string;kind:'directory'|'file'|'symlink'|'submodule';bytes:number;files:number;}
export interface StatisticsTree{referenceSha:string;path:string;items:TreeItem[];bytes:number;files:number;}
export class StatisticsApiService extends ApiBaseService{
 getStatistics(query:StatisticsQuery,signal?:AbortSignal){return this.get<StatisticsResult>('/api/RepositoryStatistics/Get?'+new URLSearchParams(Object.entries(query).map(([key,value])=>[key,String(value)])),signal);}
 getTree(scope:StatisticsScope,reference:string,path:string,signal?:AbortSignal){return this.get<StatisticsTree>('/api/RepositoryStatistics/Tree?'+new URLSearchParams({repositoryId:String(scope.repositoryId),workspaceId:String(scope.workspaceId),reference,path}),signal);}
}
