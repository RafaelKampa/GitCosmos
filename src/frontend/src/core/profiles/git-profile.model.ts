export interface GitProfile { id:number; name:string; authorName:string; authorEmail:string; authentication:'system'|'https'|'ssh'; host:string; username:string; sshKeyPath:string; revision:string; gitAccountId?:number|null; }
export interface ProfileScope { repositoryId:number; workspaceId:number; }
export interface EffectiveProfile { profileId:number|null; source:'machine'|'workspace'|'repository'; name:string; authorName:string; authorEmail:string; mode:string; fingerprint:string; gitAccountId?:number|null; accountName?:string; }
export interface BindProfile extends ProfileScope { mode:'inherit'|'machine'|'profile'; profileId:number|null; }
export interface AuthenticationNotice extends ProfileScope { profileName:string; message:string; partial:boolean; operations:string[]; }
