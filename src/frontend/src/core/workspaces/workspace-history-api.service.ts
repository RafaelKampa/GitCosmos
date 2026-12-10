import { ApiBaseService } from '../api/api-base-service';
import type { GitCommit } from '../repositories/models/repository-history.model';
export interface WorkspaceCommitBatch { batchCommitId:string; inferred:boolean; members:{repositoryId:number;commit:GitCommit}[]; }
export interface WorkspaceBatchPreferences { minutes:number;similarityPercent:number; }
export class WorkspaceHistoryApiService extends ApiBaseService {
  getBatches(workspaceId:number,commits:readonly {repositoryId:number;sha:string}[],signal?:AbortSignal) {
    return this.post<{batches:WorkspaceCommitBatch[]}>('/api/WorkspaceHistory/GetBatches',{workspaceId,commits},signal,null);
  }
  getPreferences(signal?:AbortSignal) { return this.get<WorkspaceBatchPreferences>('/api/WorkspaceHistory/GetPreferences',signal); }
  savePreferences(preferences:WorkspaceBatchPreferences,signal?:AbortSignal) { return this.post<WorkspaceBatchPreferences>('/api/WorkspaceHistory/SavePreferences',preferences,signal); }
}
