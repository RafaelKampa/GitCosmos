import { ApiBaseService } from '../api/api-base-service';
import type { RepositoryConsoleTool, RepositoryConsoleRequest } from './models/repository-console.model';
export class RepositoryConsoleApiService extends ApiBaseService {
  reveal(repositoryId: number, workspaceId: number, signal?: AbortSignal, submodulePath?: string) { return this.post<boolean>('/api/RepositoryConsole/Reveal', { repositoryId, workspaceId, tool: '', ...(submodulePath ? { submodulePath } : {}) }, signal); }
  tools(repositoryId: number, workspaceId: number, signal?: AbortSignal, submodulePath?: string, editors = false) { return this.get<RepositoryConsoleTool[]>(`/api/RepositoryConsole/GetTools?repositoryId=${repositoryId}&workspaceId=${workspaceId}` + (submodulePath ? '&submodulePath=' + encodeURIComponent(submodulePath) : '') + (editors ? '&tool=editors' : ''), signal); }
  open(request: RepositoryConsoleRequest, signal?: AbortSignal) { return this.post<boolean>('/api/RepositoryConsole/Open', request, signal); }
}
