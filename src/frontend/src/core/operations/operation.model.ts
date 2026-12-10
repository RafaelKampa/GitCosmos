import type { RepositoryBranchRequest } from '../repositories/models/repository-branch.model';
import type { RepositoryEditRequest } from '../repositories/models/repository-edit.model';
import type { LocalFilesRequest } from '../repositories/models/local-files.model';
export type OperationState = 'queued'|'running'|'stopping'|'paused'|'done'|'failed'|'cancelled'|'interrupted';
export interface OperationItem { position:number; repositoryId:number; workspaceId:number; name:string; operation:string; state:'queued'|'running'|'success'|'failed'|'cancelled'|'uncertain'; profile:string; code:string; startedAt:string|null; finishedAt:string|null; diagnostic?:string; resultSha?:string|null; }
export interface OperationSnapshot { id:string; revision:number; state:OperationState; createdAt:string; finishedAt:string|null; parallelism:number; items:OperationItem[]; }
export interface QueueItem { execution?:{request:RepositoryBranchRequest;token:string}; commit?:{request:RepositoryEditRequest;token:string}; stash?:LocalFilesRequest; profileId:number|null; }
export interface QueueOperation { id:string; parallelism:number; items:QueueItem[]; }
export interface BenchmarkReport { repositoryId:number; measuredAt:string; level:string; measurements:{name:string;milliseconds:number}[]; }
