import { ApiBaseService } from '../api/api-base-service';
import type { SidebarResources } from './models/repository-branch.model';
import type { CommitActionContext } from './models/repository-branch.model';
import type { CommitFile } from './models/repository-history.model';
import type { LocalGitBranches, RepositoryBranchPlan, RepositoryBranchRequest, BranchResources } from './models/repository-branch.model';

export class RepositoryBranchApiService extends ApiBaseService {
  getCommitContext(repositoryId: number, workspaceId: number, sha: string, signal?: AbortSignal) { return this.get<CommitActionContext>(`/api/RepositoryBranch/GetCommitContext?repositoryId=${repositoryId}&workspaceId=${workspaceId}&sha=${sha}`, signal); }
  getComparison(repositoryId: number, workspaceId: number, sha: string, signal?: AbortSignal) { return this.get<CommitFile[]>(`/api/RepositoryBranch/GetComparison?repositoryId=${repositoryId}&workspaceId=${workspaceId}&sha=${sha}`, signal); }
  getPatch(repositoryId: number, workspaceId: number, sha: string, local: boolean, path: string, signal?: AbortSignal) { const query = new URLSearchParams({ repositoryId: String(repositoryId), workspaceId: String(workspaceId), sha, local: String(local), path }); return this.get<string>('/api/RepositoryBranch/GetPatch?' + query, signal); }
  getSidebar(repositoryId: number, workspaceId: number, signal?: AbortSignal) { return this.get<SidebarResources>(`/api/RepositoryBranch/GetSidebar?repositoryId=${repositoryId}&workspaceId=${workspaceId}`, signal); }
  getResources(repositoryId: number, workspaceId: number, signal?: AbortSignal) { return this.get<BranchResources>(`/api/RepositoryBranch/GetResources?repositoryId=${repositoryId}&workspaceId=${workspaceId}`, signal); }
  getBranches(repositoryId: number, workspaceId: number, signal?: AbortSignal) {
    return this.get<LocalGitBranches>(`/api/RepositoryBranch/GetBranches?repositoryId=${repositoryId}&workspaceId=${workspaceId}`, signal);
  }
  prepare(request: RepositoryBranchRequest, signal?: AbortSignal) { return this.post<RepositoryBranchPlan>('/api/RepositoryBranch/Prepare', request, signal); }
  execute(request: RepositoryBranchRequest, token: string, signal?: AbortSignal) { return this.post<string>('/api/RepositoryBranch/Execute', { request, token }, signal, null); }
}
