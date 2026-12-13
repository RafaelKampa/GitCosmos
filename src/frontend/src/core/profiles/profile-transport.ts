import type { AuthenticationNotice,ProfileScope } from './git-profile.model';
const alternatives=new Map<string,{id:string;operations:string[];expires:number}>();
export const authenticationEvent='gitcosmos:authentication-required';
function key(scope:ProfileScope){return scope.repositoryId+':'+scope.workspaceId;}
export function selectAlternative(scope:ProfileScope,id:string,operations=['*']){alternatives.set(key(scope),{id,operations,expires:Date.now()+300_000});}
export function clearAlternative(scope:ProfileScope){alternatives.delete(key(scope));}
function payload(body?:BodyInit|null):Record<string,unknown>{try{let value=typeof body==='string'?JSON.parse(body):{};while(value?.request&&typeof value.request==='object')value=value.request;return value&&typeof value==='object'?value:{};}catch{return {};}}
function operationKey(path:string,body?:BodyInit|null){const parts=path.split('?')[0]!.split('/');const controller=parts[2]||'';const operation=String(payload(body).operation||(/(?:Preview|CloneRepository)$/.test(path)?'clone':/Initialize$/.test(path)?'init':parts[3]||''));return controller+':'+operation;}
export function profileScope(path:string,body?:BodyInit|null):ProfileScope {
 const url=new URL(path,'http://gitcosmos.local');let result={repositoryId:Number(url.searchParams.get('repositoryId')||0),workspaceId:Number(url.searchParams.get('workspaceId')||0)};
 function read(value:unknown):void{if(!value||typeof value!=='object')return;const object=value as Record<string,unknown>;if('repositoryId'in object||'workspaceId'in object){result={repositoryId:Number(object.repositoryId||0),workspaceId:Number(object.workspaceId||0)};return;}for(const item of Object.values(object))read(item);}
 read(payload(body));return result;
}
export function profileHeaders(path:string,body?:BodyInit|null):Record<string,string>{if(typeof payload(body).profileId==='number')return {};const target=key(profileScope(path,body));const entry=alternatives.get(target);if(entry&&entry.expires<Date.now()){alternatives.delete(target);return {};}return entry&&(entry.operations.includes('*')||entry.operations.includes(operationKey(path,body)))?{'X-GitCosmos-Profile':entry.id}:{};}
export function completeProfileAttempt(path:string,body?:BodyInit|null){if(/(?:Execute|CloneRepository|Initialize)$/.test(path)||payload(body).operation==='remoteTest')clearAlternative(profileScope(path,body));}
export function reportAuthentication(response:Response,message:string,partial:boolean,path:string,body?:BodyInit|null){
 const fallback=profileScope(path,body);const scope={repositoryId:Number(response.headers.get('X-GitCosmos-Repository')??fallback.repositoryId),workspaceId:Number(response.headers.get('X-GitCosmos-Workspace')??fallback.workspaceId)};
 let name=response.headers.get('X-GitCosmos-Profile-Name')||'machine';try{name=decodeURIComponent(name);}catch{/* A malformed optional display header does not hide the operation error. */}
 const detail:AuthenticationNotice={...scope,profileName:name,message,partial,operations:partial&&!path.includes('/RepositoryAdvanced/')?['RepositoryBranch:push','RepositoryBranch:tagPush']:[operationKey(path,body)]};window.dispatchEvent(new CustomEvent(authenticationEvent,{detail}));
}
