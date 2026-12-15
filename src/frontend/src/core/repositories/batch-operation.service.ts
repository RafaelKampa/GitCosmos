import { RepositoryBranchApiService } from './repository-branch-api.service';
import type { RepositoryBranchPlan, RepositoryBranchRequest } from './models/repository-branch.model';
import type { TranslationKey } from '../i18n/language.store';
import {useApplicationSettings} from '../preferences/application-settings.store';
import { ApiError } from '../api/api-error';
import { profileHeaders } from '../profiles/profile-transport';

export type BatchOperation = 'fetch' | 'pull' | 'push' | 'checkout';
export interface BatchPullOptions { pullStrategy:'ffOnly'|'merge'|'rebase'; autoStash:boolean; }
export interface BatchRepository { id: number; name: string; localPath?: string; workspaceId: number; }
export type BatchState = 'pending' | 'reviewing' | 'ready' | 'skipped' | 'invalid' | 'running' | 'success' | 'failed' | 'uncertain' | 'cancelled';
export interface BatchRow extends BatchRepository {
  state: BatchState; message: string; request?: RepositoryBranchRequest; plan?: RepositoryBranchPlan;
  profileId?:number|null; refreshed?: boolean; refreshing?: boolean;
}

// Each request retains the original repository/workspace scope. Existing APIs
// resolve profiles and revalidate tokens under the shared Git mutation lock.
export class BatchOperationService {
  constructor(private api: RepositoryBranchApiService, private t: (key: TranslationKey) => string) { }
  async prepare(repo: BatchRepository, operation: BatchOperation, branch: string, signal: AbortSignal, pullOptions?:BatchPullOptions): Promise<Partial<BatchRow>> {
    const resources = (await this.api.getResources(repo.id, repo.workspaceId, signal)).result;
    if (!resources) throw new ApiError(this.t('branchError'));
    if (resources.operationState) throw new ApiError(this.t('batchPendingOperation'));
    const request: RepositoryBranchRequest = { repositoryId: repo.id, workspaceId: repo.workspaceId, operation: 'fetch', name: '', newName: '' };
    if (operation === 'fetch') {
      if (!resources.remotes.length) return { state: 'skipped', message: this.t('batchNoRemote') };
      // Fetch All means all selected repositories, not prune or all remotes.
      request.remote = resources.remotes.includes('origin') ? 'origin' : resources.remotes[0]!;
      request.name = request.remote;
    } else {
      const local = (await this.api.getBranches(repo.id, repo.workspaceId, signal)).result;
      if (!local?.hasCommits || local.isDetached) throw new ApiError(this.t('batchNeedsBranch'));
      const current = local.branches.find(item => item.isCurrent);
      if (!current) throw new ApiError(this.t('batchNeedsBranch'));
      if (operation === 'checkout') {
        if (current.name === branch) return { state: 'skipped', message: this.t('batchAlreadyCurrent') };
        if (!local.branches.some(item => item.name === branch)) throw new ApiError(this.t('batchMissingBranch'));
        Object.assign(request, { ...(useApplicationSettings().resolve({repositoryId:repo.id,workspaceId:repo.workspaceId}).updateSubmodulesAfterCheckout?{updateSubmodulesAfterCheckout:true}:{}), operation: 'checkout', name: branch, localChangesAction: 'keep' });
      } else {
        const prefix = 'refs/remotes/';
        const upstream = current.upstream?.startsWith(prefix) ? current.upstream.slice(prefix.length) : '';
        const remote = [...resources.remotes].sort((a, b) => b.length - a.length).find(item => upstream.startsWith(item + '/'));
        if (!remote) throw new ApiError(this.t('batchNeedsUpstream'));
        Object.assign(request, { operation, name: operation === 'pull' ? upstream : current.name, isRemote: operation === 'pull', remote, remoteBranch: upstream.slice(remote.length + 1) });
        if(operation==='pull'&&pullOptions)Object.assign(request,pullOptions);
      }
    }
    const plan = (await this.api.prepare(request, signal)).result;
    if (!plan) throw new ApiError(this.t('branchError'));
    const alternative=profileHeaders('/api/RepositoryBranch/Execute',JSON.stringify({request}))['X-GitCosmos-Profile'];
    return { state: 'ready', message: '', request, profileId:alternative==='machine'?0:alternative?Number(alternative):null, plan: { ...plan, currentBranch: plan.currentBranch || resources.currentBranch } };
  }
  async execute(row: BatchRow, signal: AbortSignal) {
    if (!row.request || !row.plan) throw new ApiError(this.t('batchReviewRequired'));
    const result = await this.api.execute(row.request, row.plan.token, signal);
    if (typeof result.result !== 'string') throw new ApiError(this.t('loadingUnknown'));
  }
}
