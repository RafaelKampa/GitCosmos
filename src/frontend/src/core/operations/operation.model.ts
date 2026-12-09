import type { RepositoryBranchRequest } from '../repositories/models/repository-branch.model';
export type OperationState = 'queued'|'running'|'stopping'|'paused'|'done'|'failed'|'cancelled'|'interrupted';
export interface OperationItem { position:number; repositoryId:number; workspaceId:number; name:string; operation:string; state:'queued'|'running'|'success'|'failed'|'cancelled'|'uncertain'; profile:string; code:string; startedAt:string|null; finishedAt:string|null; diagnostic?:string; }
export interface OperationSnapshot { id:string; revision:number; state:OperationState; createdAt:string; finishedAt:string|null; parallelism:number; items:OperationItem[]; }
export interface QueueOperation { id:string; parallelism:number; items:{execution:{request:RepositoryBranchRequest;token:string};profileId:number|null}[]; }
export interface BenchmarkReport { repositoryId:number; measuredAt:string; level:string; measurements:{name:string;milliseconds:number}[]; }
