import { beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { BatchOperationService } from './batch-operation.service';
import { RepositoryBranchApiService } from './repository-branch-api.service';
import { useLanguageStore } from '../i18n/language.store';
import {useApplicationSettings} from '../preferences/application-settings.store';
import type { BranchResources, LocalGitBranches } from './models/repository-branch.model';
import {selectAlternative,clearAlternative} from '../profiles/profile-transport';
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
const repo = { id: 2, workspaceId: 5, name: 'Repo' };
it.each(['ffOnly','merge','rebase'] as const)('captures %s and explicit stash for Pull without leaking them into Push',async pullStrategy=>{
 const f=setup(),options={pullStrategy,autoStash:true};const result=await f.service.prepare(repo,'pull','',f.signal,options);
 expect(result.request).toMatchObject({operation:'pull',name:'origin/main',workspaceId:5,repositoryId:2,...options});expect(f.execute).not.toHaveBeenCalled();
 const push=await f.service.prepare(repo,'push','',f.signal,options);expect(push.request).not.toHaveProperty('autoStash');expect(push.request).not.toHaveProperty('pullStrategy');
});
const resources: BranchResources = { currentBranch: 'main', operationState: '', remotes: ['backup', 'origin'], branches: [] };
const local: LocalGitBranches = { currentBranch: 'main', isDetached: false, hasCommits: true, branches: [{ name: 'main', sha: 'a'.repeat(40), upstream: 'refs/remotes/origin/main', isCurrent: true, isCheckedOut: false }, { name: 'feature', sha: 'b'.repeat(40), upstream: null, isCurrent: false, isCheckedOut: false }] };
beforeEach(() => { vi.restoreAllMocks(); localStorage.clear(); setActivePinia(createPinia()); });
function setup() {
  const i18n = useLanguageStore(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
  const remote = vi.spyOn(api, 'getResources').mockResolvedValue(ok(resources));
  const branches = vi.spyOn(api, 'getBranches').mockResolvedValue(ok(local));
  const prepare = vi.spyOn(api, 'prepare').mockImplementation(async r => ok({ ...r, token: 'token', sha: 'a'.repeat(40) }));
  const execute = vi.spyOn(api, 'execute').mockResolvedValue(ok('done'));
  return { service: new BatchOperationService(api, i18n.t), remote, branches, prepare, execute, signal: new AbortController().signal };
}
it.each(['fetch', 'pull', 'push', 'checkout'] as const)('prepares and executes %s with a reviewed token and original workspace scope', async kind => {
  const f = setup(); const result = await f.service.prepare(repo, kind, 'feature', f.signal);
  expect(result.state).toBe('ready'); expect(result.request).toMatchObject({ repositoryId: 2, workspaceId: 5, operation: kind, newName: '' });
  expect(result.plan?.currentBranch).toBe('main');
  expect(f.execute).not.toHaveBeenCalled(); expect(f.prepare.mock.calls[0]![1]).toBe(f.signal);
  await f.service.execute({ ...repo, state: 'ready', message: '', ...result }, f.signal);
  expect(f.execute).toHaveBeenCalledWith(result.request, 'token', f.signal);
  expect(result.request?.forcePush).toBeUndefined(); expect(result.request?.autoStash).toBeUndefined();
  if (kind === 'pull') expect(result.request).toMatchObject({ name: 'origin/main', isRemote: true, remote: 'origin', remoteBranch: 'main' });
  if (kind === 'push') expect(result.request).toMatchObject({ name: 'main', isRemote: false, remote: 'origin', remoteBranch: 'main' });
  if (kind === 'checkout') expect(result.request).toMatchObject({ name: 'feature', localChangesAction: 'keep' });
});
it('captures submodule updates in the reviewed workspace checkout only when explicitly enabled',async()=>{
 useApplicationSettings().set('updateSubmodulesAfterCheckout',true,{workspaceId:5});const f=setup();const row=await f.service.prepare(repo,'checkout','feature',f.signal);expect(row.request?.updateSubmodulesAfterCheckout).toBe(true);expect(f.execute).not.toHaveBeenCalled();
});
it('selects a configured fetch remote and explicitly skips repositories without remotes', async () => {
  const f = setup(); f.remote.mockResolvedValueOnce(ok({ ...resources, remotes: ['backup'] }));
  expect((await f.service.prepare(repo, 'fetch', '', f.signal)).request?.remote).toBe('backup');
  f.remote.mockResolvedValueOnce(ok({ ...resources, remotes: [] }));
  expect((await f.service.prepare(repo, 'fetch', '', f.signal)).state).toBe('skipped'); expect(f.prepare).toHaveBeenCalledTimes(1);
});
it('keeps the current branch returned by the backend plan when available', async () => {
  const f = setup(); f.prepare.mockResolvedValueOnce(ok({ operation: 'checkout', name: 'feature', newName: '', token: 'token', sha: 'a'.repeat(40), currentBranch: 'reviewed-origin' }));
  expect((await f.service.prepare(repo, 'checkout', 'feature', f.signal)).plan?.currentBranch).toBe('reviewed-origin');
});
it('uses the resource branch when a local checkout plan has an empty branch field', async () => {
  const f = setup(); f.prepare.mockResolvedValueOnce(ok({ operation: 'checkout', name: 'feature', newName: '', token: 'token', sha: 'a'.repeat(40), currentBranch: '' }));
  expect((await f.service.prepare(repo, 'checkout', 'feature', f.signal)).plan?.currentBranch).toBe('main');
  expect(f.execute).not.toHaveBeenCalled();
});
it('uses the longest matching remote name and preserves a branch containing slashes', async () => {
  const f = setup(); f.remote.mockResolvedValueOnce(ok({ ...resources, remotes: ['team', 'team/origin'] }));
  f.branches.mockResolvedValueOnce(ok({ ...local, branches: [{ ...local.branches[0]!, upstream: 'refs/remotes/team/origin/feature/x' }] }));
  expect((await f.service.prepare(repo, 'pull', '', f.signal)).request).toMatchObject({ name: 'team/origin/feature/x', remote: 'team/origin', remoteBranch: 'feature/x' });
});
it.each(['resources', 'pending', 'local', 'empty', 'detached', 'current', 'upstream', 'localUpstream', 'missing', 'plan'] as const)('rejects invalid preflight state %s without mutating', async state => {
  const f = setup();
  if (state === 'resources') f.remote.mockResolvedValueOnce(ok<BranchResources>(null));
  if (state === 'pending') f.remote.mockResolvedValueOnce(ok({ ...resources, operationState: 'rebase' }));
  if (state === 'local') f.branches.mockResolvedValueOnce(ok<LocalGitBranches>(null));
  if (state === 'empty') f.branches.mockResolvedValueOnce(ok({ ...local, hasCommits: false }));
  if (state === 'detached') f.branches.mockResolvedValueOnce(ok({ ...local, isDetached: true }));
  if (state === 'current') f.branches.mockResolvedValueOnce(ok({ ...local, branches: [] }));
  if (state === 'upstream' || state === 'localUpstream') f.branches.mockResolvedValueOnce(ok({ ...local, branches: [{ ...local.branches[0]!, upstream: state === 'upstream' ? null : 'refs/heads/other' }] }));
  if (state === 'plan') f.prepare.mockResolvedValueOnce(ok(null));
  await expect(f.service.prepare(repo, state === 'missing' ? 'checkout' : 'push', 'absent', f.signal)).rejects.toThrow(); expect(f.execute).not.toHaveBeenCalled();
});
it('skips checkout of the current branch and rejects execution without a complete plan or result', async () => {
  const f = setup(); expect((await f.service.prepare(repo, 'checkout', 'main', f.signal)).state).toBe('skipped'); expect(f.prepare).not.toHaveBeenCalled();
  const row = { ...repo, state: 'ready' as const, message: '' };
  await expect(f.service.execute(row, f.signal)).rejects.toThrow();
  await expect(f.service.execute({ ...row, request: { repositoryId: 2, workspaceId: 5, operation: 'fetch', name: 'origin', newName: '' } }, f.signal)).rejects.toThrow();
  const result = await f.service.prepare(repo, 'fetch', '', f.signal);
  f.execute.mockResolvedValueOnce(ok<string>(null)); await expect(f.service.execute({ ...row, ...result }, f.signal)).rejects.toThrow();
});
it.each(['machine','7'])('carries an explicitly reviewed %s profile alternative to the queued request',async alternative=>{
  const f=setup();const scope={repositoryId:2,workspaceId:5};selectAlternative(scope,alternative,['RepositoryBranch:fetch']);
  try{const result=await f.service.prepare(repo,'fetch','',f.signal);expect(result.profileId).toBe(alternative==='machine'?0:7);expect(f.execute).not.toHaveBeenCalled();}
  finally{clearAlternative(scope);}
});
