import { ApiBaseService } from '../api/api-base-service';
import type { OperationSnapshot,QueueOperation,BenchmarkReport } from './operation.model';
export class OperationApiService extends ApiBaseService {
  start(request:QueueOperation,signal?:AbortSignal) { return this.post<OperationSnapshot>('/api/Operations/Start',request,signal); }
  detail(id:string,signal?:AbortSignal) { return this.getSnapshot(id,signal); }
  private getSnapshot(id:string,signal?:AbortSignal) { return super.get<OperationSnapshot>('/api/Operations/Get?id='+encodeURIComponent(id),signal); }
  list(page=1,signal?:AbortSignal) { return super.get<OperationSnapshot[]>('/api/Operations/List?page='+page,signal); }
  control(id:string,action:'stop'|'cancel'|'continue',signal?:AbortSignal) { return this.post<OperationSnapshot>('/api/Operations/Control',{id,action},signal); }
  benchmark(repositoryId:number,workspaceId:number,level:string,signal?:AbortSignal) { return this.post<BenchmarkReport>('/api/Operations/Benchmark',{repositoryId,workspaceId,level},signal,null); }
}
