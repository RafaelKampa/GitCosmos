import { ApiBaseService } from '../api/api-base-service';
import type { CatalogSnapshot, CatalogRepository, RepositoryUpdates } from './catalog.model';
import type { RepositoryImportResponse } from '../workspaces/models/responses/repository-import-response.model';
import type { RepositoryClonePlan, PreviewRepositoryCloneRequest, CloneWorkspaceRepositoryRequest } from '../workspaces/models/requests/repository-clone.model';
import type { WorkspaceRepositoryResponse } from '../workspaces/models/responses/workspace-repository-response.model';

export class CatalogApiService extends ApiBaseService {
  removeRepository(repositoryId: number, signal?: AbortSignal) { return this.delete<number>('/api/RepositoryCatalog/RemoveRepository?repositoryId=' + repositoryId, signal); }
  getExplorer(signal?: AbortSignal) { return this.get<CatalogSnapshot>('/api/RepositoryCatalog/GetExplorer', signal); }
  getOverview(signal?: AbortSignal) { return this.get<CatalogSnapshot>('/api/RepositoryCatalog/GetOverview', signal, null); }
  getStatus(repositoryId: number, signal?: AbortSignal) { return this.get<CatalogRepository>('/api/RepositoryCatalog/GetStatus?repositoryId=' + repositoryId, signal); }
  getUpdates(session: string, cursor: number, signal?: AbortSignal) { return this.get<RepositoryUpdates>('/api/RepositoryWatch/GetUpdates?session=' + encodeURIComponent(session) + '&cursor=' + cursor, signal); }
  addRepository(localPath: string, signal?: AbortSignal) { return this.post<RepositoryImportResponse>('/api/RepositoryCatalog/AddRepository', { localPath }, signal, null); }
  preview(request: PreviewRepositoryCloneRequest, signal?: AbortSignal) { return this.post<RepositoryClonePlan>('/api/RepositoryCatalog/Preview', request, signal); }
  clone(request: CloneWorkspaceRepositoryRequest, signal?: AbortSignal) { return this.post<WorkspaceRepositoryResponse>('/api/RepositoryCatalog/CloneRepository', request, signal, null); }
}
