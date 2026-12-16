import {ApiBaseService} from '../api/api-base-service';
export interface GitInstallation{path:string;version:string;available:boolean}
export interface GitInstallationSettings{selectedPath:string;active:GitInstallation;installations:GitInstallation[];restartRequired:boolean}
export class GitInstallationApiService extends ApiBaseService{
 getSettings(signal?:AbortSignal){return this.get<GitInstallationSettings>('/api/GitInstallation/Get',signal);}
 validate(path:string,signal?:AbortSignal){return this.post<GitInstallation>('/api/GitInstallation/Validate',{path},signal);}
 save(path:string,signal?:AbortSignal){return this.post<boolean>('/api/GitInstallation/Save',{path},signal);}
}
