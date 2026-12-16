import {ApiBaseService} from '../api/api-base-service';
export interface ApplicationSession{instanceId:string;token:string;canShutdown:boolean}
export class ApplicationSessionApiService extends ApiBaseService{
 getSession(signal?:AbortSignal){return this.get<ApplicationSession>('/api/ApplicationSession/Get',signal);}
 shutdown(session:ApplicationSession,signal?:AbortSignal){return this.post<boolean>('/api/ApplicationSession/Shutdown',{instanceId:session.instanceId,token:session.token},signal);}
}
