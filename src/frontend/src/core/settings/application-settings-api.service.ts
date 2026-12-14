import {ApiBaseService} from '../api/api-base-service';
import type {ApplicationSettings} from '../preferences/application-settings.store';
export interface UserPreferences{scopes:Record<string,Partial<ApplicationSettings>>;translateGitTerms:boolean;showTabs:boolean;showRestore:boolean;autoExpandGroups:string[];notificationMinutes:number;notificationTargets:{id:number;name:string}[];}
export interface ConfiguredTool{path:string;arguments:string[];}
export interface DesktopTools{diff:ConfiguredTool|null;merge:ConfiguredTool|null;shell:ConfiguredTool|null;}
export interface DesktopSettings{identity:{name:string;email:string};tools:DesktopTools;}
export class ApplicationSettingsApiService extends ApiBaseService{
 getPreferences(signal?:AbortSignal){return this.get<UserPreferences|null>('/api/ApplicationSettings/GetPreferences',signal);}
 savePreferences(value:UserPreferences,signal?:AbortSignal){return this.post<boolean>('/api/ApplicationSettings/SavePreferences',value,signal);}
 getSettings(signal?:AbortSignal){return this.get<DesktopSettings>('/api/ApplicationSettings/Get',signal);}
 saveIdentity(value:DesktopSettings['identity'],signal?:AbortSignal){return this.post<boolean>('/api/ApplicationSettings/SaveIdentity',value,signal);}
 saveTools(value:DesktopTools,signal?:AbortSignal){return this.post<boolean>('/api/ApplicationSettings/SaveTools',value,signal);}
}
