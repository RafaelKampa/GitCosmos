import { ApiBaseService } from '../api/api-base-service';
export interface GitAccount { id: number; name: string; provider: string; serverUrl: string; username: string; revision: string; connected: boolean; }
export interface SaveGitAccount { id: number; name: string; provider: string; serverUrl: string; username: string; revision: string; token: string; }
export interface HostedRepository { name: string; cloneUrl: string; webUrl: string; }
export interface HostedRepositoryPage { items: HostedRepository[]; page: number; hasMore: boolean; }
export class GitAccountApiService extends ApiBaseService {
  getAll(signal?: AbortSignal) { return this.get<GitAccount[]>('/api/GitAccount/GetAll', signal); }
  save(request: SaveGitAccount, signal?: AbortSignal) { return this.post<GitAccount>('/api/GitAccount/Save', request, signal, 45_000); }
  disconnect(account: GitAccount, signal?: AbortSignal) { return this.delete<boolean>('/api/GitAccount/Disconnect?' + new URLSearchParams({ id: String(account.id), revision: account.revision }), signal); }
  remove(account: GitAccount, signal?: AbortSignal) { return this.delete<boolean>('/api/GitAccount/Delete?' + new URLSearchParams({ id: String(account.id), revision: account.revision }), signal); }
  test(id: number, signal?: AbortSignal) { return this.post<boolean>('/api/GitAccount/Test?id=' + id, {}, signal, 45_000); }
  connectionStatus(id: number, signal?: AbortSignal) { return this.get<boolean>('/api/GitAccount/ConnectionStatus?id=' + id, signal, 45_000); }
  repositories(id: number, page: number, signal?: AbortSignal) { return this.get<HostedRepositoryPage>('/api/GitAccount/Repositories?' + new URLSearchParams({ id: String(id), page: String(page) }), signal, 45_000); }
}
