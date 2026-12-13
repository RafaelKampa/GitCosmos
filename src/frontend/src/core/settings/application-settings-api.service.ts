import {ApiBaseService} from '../api/api-base-service';
export interface ConfiguredTool{path:string;arguments:string[];}
export interface DesktopTools{diff:ConfiguredTool|null;merge:ConfiguredTool|null;shell:ConfiguredTool|null;}
export interface DesktopSettings{identity:{name:string;email:string};tools:DesktopTools;}
export class ApplicationSettingsApiService extends ApiBaseService{
 getSettings(signal?:AbortSignal){return this.get<DesktopSettings>('/api/ApplicationSettings/Get',signal);}
 saveIdentity(value:DesktopSettings['identity'],signal?:AbortSignal){return this.post<boolean>('/api/ApplicationSettings/SaveIdentity',value,signal);}
 saveTools(value:DesktopTools,signal?:AbortSignal){return this.post<boolean>('/api/ApplicationSettings/SaveTools',value,signal);}
}
