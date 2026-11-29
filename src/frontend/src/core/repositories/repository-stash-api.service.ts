import { ApiBaseService } from '../api/api-base-service';
import type { GitStashList, GitStashFile } from './models/repository-stash.model';
export class RepositoryStashApiService extends ApiBaseService {
  read(repositoryId: number, workspaceId: number, signal?: AbortSignal) { return this.get<GitStashList>('/api/RepositoryStash/GetStashes?' + new URLSearchParams({ repositoryId: String(repositoryId), workspaceId: String(workspaceId) }), signal); }
  files(repositoryId: number, workspaceId: number, sha: string, signal?: AbortSignal) { return this.get<GitStashFile[]>('/api/RepositoryStash/GetFiles?' + new URLSearchParams({ repositoryId: String(repositoryId), workspaceId: String(workspaceId), sha }), signal); }
}
