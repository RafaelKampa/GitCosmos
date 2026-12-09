import { ApiBaseService } from '../api/api-base-service';
export interface GitSshKey { name: string; privateKeyPath: string; publicKey: string; }
export interface GitSshStatus { keys: GitSshKey[]; agentAvailable: boolean; }
export class GitSshApiService extends ApiBaseService {
  getStatus(signal?: AbortSignal) { return this.get<GitSshStatus>('/api/GitSsh/Get', signal); }
  generate(name: string, comment: string, confirmUnencrypted: boolean, signal?: AbortSignal) { return this.post<GitSshKey>('/api/GitSsh/Generate', { name, comment, confirmUnencrypted }, signal); }
}
