import { ApiBaseService } from '../api/api-base-service';
import type { GitAccount } from './git-account-api.service';
export interface GitHubLogin { sessionId: string; userCode: string; verificationUri: string; expiresAt: string; interval: number; }
export interface GitHubLoginStatus { state: 'pending' | 'completed'; interval: number; account: GitAccount | null; }
export class GitHubLoginApiService extends ApiBaseService {
  begin(name: string, account?: GitAccount, signal?: AbortSignal) { return this.post<GitHubLogin>('/api/GitHubLogin/Begin', { name, accountId: account?.id ?? 0, revision: account?.revision ?? '' }, signal, 45_000); }
  poll(sessionId: string, signal?: AbortSignal) { return this.post<GitHubLoginStatus>('/api/GitHubLogin/Poll', { sessionId }, signal, 45_000); }
  cancel(sessionId: string) { return this.post<boolean>('/api/GitHubLogin/Cancel', { sessionId }); }
}
