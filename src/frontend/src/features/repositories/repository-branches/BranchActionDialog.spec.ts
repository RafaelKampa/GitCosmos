import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import PullOptions from '../../../shared/components/pull-options/PullOptions.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import BranchActionDialog from './BranchActionDialog.vue';
import PushMergeDialog from './PushMergeDialog.vue';
import RebaseCommitPreview from './RebaseCommitPreview.vue';
import {useExplorerStore} from '../../../core/catalog/explorer.store';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import { LocalFolderApiService } from '../../../core/file-system/local-folder-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { gitOperationErrorEvent } from '../../../core/api/git-operation-error';
import { ApiError } from '../../../core/api/api-error';
import { cosmicActionIconUrl } from '../../../shared/components/cosmic-loading/cosmic-action-icons';

it('updates the reset icon contrast when switching between ordinary and destructive modes', async () => {
  mock(); const page = render('commitReset'); await flushPromises();
  const action = page.get('.branch-review');
  expect(action.classes()).not.toContain('danger-action');
  expect(action.get('img').attributes('src')).toBe(cosmicActionIconUrl('reset', 'white'));
  await page.get('.commit-reset-mode').setValue('hard');
  expect(action.classes()).toContain('danger-action');
  expect(action.get('img').attributes('src')).toBe(cosmicActionIconUrl('reset'));
  await page.get('.commit-reset-mode').setValue('soft');
  expect(action.classes()).not.toContain('danger-action');
  expect(action.get('img').attributes('src')).toBe(cosmicActionIconUrl('reset', 'white'));
});
import type { BranchItem, BranchOperation, BranchResources, RepositoryBranchPlan, CommitActionContext } from '../../../core/repositories/models/repository-branch.model';
import type { CustomResponse } from '../../../shared/models/custom-response.model';
const branch: BranchItem = { name: 'feature', sha: 'a'.repeat(40), upstream: 'refs/remotes/origin/feature', isCurrent: false, isCheckedOut: false, isRemote: false, remote: '', sourceBranch: 'feature' };
const remoteBranch: BranchItem = { ...branch, name: 'origin/feature', isRemote: true, remote: 'origin' };
const resources: BranchResources = { currentBranch: 'main', operationState: '', remotes: ['origin', 'backup'], branches: [{ name: 'origin/feature', remote: 'origin', branch: 'feature', sha: branch.sha }] };
const plan: RepositoryBranchPlan = { token: 'token', operation: 'create', name: 'feature', newName: 'new', sha: branch.sha, head: 'b'.repeat(40), stateToken: 'state', currentBranch: 'main', target: 'main', commits: [{ sha: 'b'.repeat(40), subject: 'First' }, { sha: 'c'.repeat(40), subject: 'Second' }] };
const ok = <T,>(result: T | null): CustomResponse<T> => ({ success: true, result, messages: ['Completed'], errors: [] });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; }); return { promise, resolve, reject }; }
let view: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function render(operation: BranchOperation = 'create', item = branch, options = resources, context?: CommitActionContext, checkoutPrompt = false) { view = mount(BranchActionDialog, { props: { repositoryId: 2, workspaceId: 1, branch: item, operation, resources: options, context, checkoutPrompt }, global: { plugins:[PrimeVue], stubs: { RebaseCommitPreview: true, PushMergeDialog: true, Dialog: { props: ['visible', 'closable'], emits: ['update:visible'], template: '<div class="actions-dialog"><slot /></div>' } } } }); return view; }
function mock() { vi.spyOn(RepositoryBranchApiService.prototype, 'getCommitContext').mockResolvedValue(ok<CommitActionContext>(null)); return { prepare: vi.spyOn(RepositoryBranchApiService.prototype, 'prepare').mockImplementation(async request => ok({ ...plan, operation: request.operation, name: request.name, newName: request.newName })), execute: vi.spyOn(RepositoryBranchApiService.prototype, 'execute').mockResolvedValue(ok('done')), branches: vi.spyOn(RepositoryBranchApiService.prototype, 'getBranches').mockResolvedValue(ok({ currentBranch: 'main', hasCommits: true, isDetached: false, branches: [branch, { ...branch, name: 'main' }] })) }; }
async function submit(page: VueWrapper) { await page.get('form').trigger('submit'); await flushPromises(); }
it.each(['ffOnly','merge','rebase'] as const)('opens Pull options before any mutation and executes the selected %s strategy',async strategy=>{
 const api=mock(),page=render('pull',remoteBranch);await flushPromises();expect(api.prepare).not.toHaveBeenCalled();expect(api.execute).not.toHaveBeenCalled();
 const options=page.getComponent(PullOptions);options.vm.$emit('update:strategy',strategy);await page.get('.pull-stash-check input').setValue(true);await submit(page);
 expect(api.execute).toHaveBeenCalledOnce();expect(api.execute.mock.calls[0]![0]).toMatchObject({operation:'pull',name:'origin/feature',remote:'origin',remoteBranch:'feature',isRemote:true,autoStash:true,pullStrategy:strategy});
 expect(page.emitted('close')).toHaveLength(1);
});
it('updates Pull remote and branch together without silently pulling the old source',async()=>{
 const api=mock(),page=render('pull',remoteBranch,{...resources,branches:[...resources.branches,{name:'backup/other',remote:'backup',branch:'other',sha:branch.sha}]});await flushPromises();
 page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','backup');await flushPromises();expect(page.findAllComponents(Select)[1]!.props('modelValue')).toBe('other');await submit(page);
 expect(api.execute.mock.calls[0]![0]).toMatchObject({name:'backup/other',remote:'backup',remoteBranch:'other',autoStash:false,pullStrategy:'ffOnly'});
});
it('does not execute Pull when review fails and keeps the Git error available',async()=>{
 const api=mock(),page=render('pull',remoteBranch);api.prepare.mockRejectedValueOnce(new ApiError('local changes would be overwritten'));await submit(page);expect(api.execute).not.toHaveBeenCalled();expect(page.get('[role=alert]').text()).toContain('would be overwritten');
});
it('keeps the initial remote source selectable and blocks a remote with no known branches',async()=>{
 const api=mock(),page=render('pull',remoteBranch,{...resources,branches:[]});await flushPromises();expect(page.findAllComponents(Select)[1]!.props('options')).toEqual([{value:'feature',label:'origin/feature'}]);
 page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','backup');await flushPromises();expect(page.findAllComponents(Select)[1]!.props('modelValue')).toBe('');expect(page.get('.branch-review').attributes('disabled')).toBeDefined();await submit(page);expect(api.prepare).not.toHaveBeenCalled();expect(api.execute).not.toHaveBeenCalled();
});
it.each(['remoteDelete', 'create', 'commitCreate', 'rename', 'delete', 'deleteRemote', 'worktree', 'tag', 'commitTag', 'setUpstream', 'unsetUpstream', 'rebase', 'commitRebase', 'commitCheckout', 'commitCherryPick', 'commitRevert', 'commitReset', 'commitReword', 'commitEdit', 'commitSquash', 'commitFixup', 'commitDrop', 'addSubmodule', 'stashApply', 'stashRename', 'stashDelete'] as const)('executes %s from a single form without another confirmation', async operation => {
 const api = mock(); const page = render(operation); await flushPromises();
 if(page.find('.branch-new-name').exists()) await page.get('.branch-new-name').setValue('new');
 if(operation === 'addSubmodule') { await page.get('.group-url').setValue('https://example.com/repo.git'); await page.get('.group-submodule-path').setValue('libs/repo'); }
 if(operation === 'worktree') await page.get('.branch-destination').setValue('C:/worktree');
 const pending = deferred<CustomResponse<string>>(); api.execute.mockReturnValueOnce(pending.promise);
 await submit(page); expect(api.execute).toHaveBeenCalledTimes(1); expect(page.find('.branch-confirm').exists()).toBe(false); expect(page.find('form').exists()).toBe(true);
 expect(page.find('img[src$="GitCosmos-favicon.svg"]').exists()).toBe(false); expect(page.find('.operation-identity').exists()).toBe(true);
 pending.resolve(ok('done')); await flushPromises(); expect(page.emitted('changed')).toEqual([['Completed']]); expect(page.emitted('close')).toHaveLength(1);
});
it.each(['fetch','checkout','checkoutRemote'] as const)('runs %s without opening a window and only shows errors when necessary', async operation => {
 const api=mock(); const pending=deferred<CustomResponse<string>>(); api.execute.mockReturnValueOnce(pending.promise); const page=render(operation,operation==='checkoutRemote'?remoteBranch:branch); await flushPromises(); expect(page.findComponent(Dialog).exists()).toBe(false); pending.reject(new ApiError('Falha localizada')); await flushPromises(); expect(page.get('[role=alert]').text()).toBe('Falha localizada'); expect(page.find('.branch-confirm').exists()).toBe(false); expect(api.execute).toHaveBeenCalledTimes(1); await submit(page); expect(page.emitted('changed')).toHaveLength(1);
});
it.each(['create','commitCreate'] as const)('supports creating %s with or without checkout',async operation=>{const api=mock(); const page=render(operation); await page.get('.branch-new-name').setValue('feature/new'); await page.get('.branch-checkout-after').setValue(false); await submit(page); expect(api.execute.mock.calls[0]![0]).toMatchObject({checkoutAfterCreate:false,newName:'feature/new'});});
it('prefills rename, restricts counterpart deletion to tracked branches and sends the explicit choice',async()=>{const api=mock(); const page=render('rename'); expect(page.get<HTMLInputElement>('.branch-new-name').element.value).toBe('feature'); page.unmount(); const second=render('delete'); await second.get('.branch-delete-remote').setValue(true); await submit(second); expect(api.execute.mock.calls[0]![0]).toMatchObject({deleteRemoteCounterpart:true}); second.unmount(); const third=render('delete',{...branch,upstream:null}); expect(third.get('.branch-delete-remote').attributes('disabled')).toBeDefined();});
it('sends autostash only for normal rebase',async()=>{const api=mock();const page=render('rebase');await page.get('.rebase-autostash').setValue(true);await submit(page);expect(api.execute.mock.calls[0]![0]).toMatchObject({autoStash:true});});
it.each(['interactiveRebase','commitInteractiveRebase'] as const)('loads and edits %s in the same window before executing once',async operation=>{
 const api=mock();const page=render(operation);await flushPromises();expect(api.execute).not.toHaveBeenCalled();expect(page.find('.branch-confirm').exists()).toBe(false);
 await page.get('.rebase-update-refs').setValue(true); await page.get('.rebase-backup').setValue(true); await page.findAll('.rebase-steps select')[1]!.setValue('fixup');
 const buttons=page.findAll('.rebase-steps tbody tr')[0]!.findAll('button'); expect(buttons[0]!.attributes('disabled')).toBeDefined(); await buttons[1]!.trigger('click'); await page.findAll('.rebase-steps tbody tr')[1]!.findAll('button')[0]!.trigger('click');
 await page.findAll('.rebase-commit-select')[1]!.trigger('click');expect(page.getComponent(RebaseCommitPreview).props('sha')).toBe('c'.repeat(40));
 await submit(page);expect(api.prepare).toHaveBeenCalledTimes(2);expect(api.execute.mock.calls[0]![0]).toMatchObject({updateRefs:true,backupBranch:true,steps:[{sha:'b'.repeat(40),action:'pick'},{sha:'c'.repeat(40),action:'fixup'}]});
});
it('refreshes stale interactive commits without executing or silently replaying the changed plan',async()=>{const api=mock();const page=render('interactiveRebase');await flushPromises();api.prepare.mockResolvedValueOnce(ok({...plan,stateToken:'changed',commits:[{sha:branch.sha,subject:'Changed'}]}));await submit(page);expect(api.execute).not.toHaveBeenCalled();expect(page.get('[role=alert]').text()).toBeTruthy();expect(page.get('.rebase-commit-select').text()).toContain('Changed');});
it.each([new ApiError('Localized'),new Error('private'),null])('reports unavailable interactive discovery and permits a manual retry: %s',async failure=>{const api=mock();if(failure)api.prepare.mockRejectedValueOnce(failure);else api.prepare.mockResolvedValueOnce(ok<RepositoryBranchPlan>(null));const page=render('interactiveRebase');await flushPromises();expect(page.get('[role=alert]').text()).not.toContain('private');expect(page.get('.branch-review').attributes('disabled')).toBeDefined();await page.findAll('button').find(button=>button.text()===useLanguageStore().t('diffRetry'))!.trigger('click');await flushPromises();expect(page.findAll('.rebase-commit-select')).toHaveLength(2);});
it.each([true,false,null] as const)('reports cherry-pick preview %s without writing',async canMerge=>{const api=mock();api.prepare.mockResolvedValueOnce(ok({...plan,canMerge}));const page=render('commitCherryPick');await flushPromises();expect(page.get('.cherry-status').classes('cherry-clean')).toBe(canMerge===true);expect(api.execute).not.toHaveBeenCalled();await page.get('.cherry-commit').setValue(false);await page.get('.cherry-origin').setValue(true);await submit(page);expect(api.execute.mock.calls[0]![0]).toMatchObject({noCommit:true,appendOrigin:true});});
it('refreshes cherry preview for mainline changes and keeps failures unknown',async()=>{const api=mock();api.prepare.mockRejectedValueOnce(new Error());const context:CommitActionContext={sha:branch.sha,head:branch.sha,currentBranch:'main',isAncestor:true,parents:[branch.sha,'b'.repeat(40)],stashReference:null};const page=render('commitCherryPick',branch,resources,context);await flushPromises();expect(page.get('.cherry-status').text()).toContain('Não foi possível');await page.get('.commit-mainline').setValue('2');await flushPromises();expect(api.prepare.mock.calls.at(-1)![0].destination).toBe('2');});
it('configures annotated publication and recursive submodules',async()=>{const api=mock();const page=render('tag');await page.get('.branch-new-name').setValue('v1');await page.get('.tag-publish').setValue(true);await page.get('.branch-remote').setValue('backup');await submit(page);expect(api.execute.mock.calls[0]![0]).toMatchObject({annotatedTag:true,publishTag:true,remote:'backup'});page.unmount();const second=render('addSubmodule');await second.get('.group-url').setValue('https://example.com/r');await second.get('.group-submodule-path').setValue('libs/r');await second.get('.submodule-fetch-nested').setValue(true);await submit(second);expect(api.execute.mock.calls[1]![0]).toMatchObject({fetchNested:true});});
it('blocks tag publication without a remote',async()=>{mock();const page=render('tag',branch,{...resources,remotes:[]});await page.get('.branch-new-name').setValue('v1');await page.get('.tag-publish').setValue(true);expect(page.get('.branch-review').attributes('disabled')).toBeDefined();});
it.each(['selected','cancelled','failed','missing'] as const)('handles the native worktree folder picker: %s',async state=>{mock();const select=vi.spyOn(LocalFolderApiService.prototype,'selectFolder');if(state==='failed')select.mockRejectedValue(new ApiError('Picker failed'));else select.mockResolvedValue(ok(state==='missing'?null:{cancelled:state==='cancelled',localPath:'C:/Repos'}));const page=render('worktree');await flushPromises();await page.get('.branch-new-name').setValue('feature/new');await page.get('.folder-destination button').trigger('click');await flushPromises();expect(page.get<HTMLInputElement>('.branch-destination').element.value).toBe(state==='selected'?'C:/Repos/feature-new':'');if(state==='failed')expect(page.get('[role=alert]').text()).toBe('Picker failed');});
it('loads worktree origins and uses the selected local branch',async()=>{const api=mock();const page=render('worktree',remoteBranch);await flushPromises();await page.get('.worktree-source').setValue('main');await page.get('.branch-new-name').setValue('new');await submit(page);expect(api.execute.mock.calls[0]![0]).toMatchObject({name:'main',newName:'new',isRemote:false});});
it('shows discovery errors for worktrees and retains the original source',async()=>{const api=mock();api.branches.mockRejectedValueOnce(new ApiError('Branch list failed'));const page=render('worktree');await flushPromises();expect(page.get('[role=alert]').text()).toBe('Branch list failed');expect(page.get('.worktree-source').text()).toContain('feature');});
it.each(['prepare','execute'] as const)('keeps single-form input after %s failure, never retries automatically',async target=>{const api=mock();api[target].mockRejectedValueOnce(new ApiError('Localized'));const page=render();await page.get('.branch-new-name').setValue('new');await submit(page);expect(page.get('[role=alert]').text()).toBe('Localized');expect(page.get<HTMLInputElement>('.branch-new-name').element.value).toBe('new');expect(api[target]).toHaveBeenCalledTimes(1);await submit(page);expect(page.emitted('changed')).toHaveLength(1);});
it.each(['prepare','execute'] as const)('rejects missing %s results without false success',async target=>{const api=mock();api[target].mockResolvedValueOnce(ok(null) as never);const page=render();await page.get('.branch-new-name').setValue('new');await submit(page);expect(page.get('[role=alert]').text()).toBeTruthy();expect(page.emitted('changed')).toBeUndefined();});
it('blocks duplicate sends and closing while writing',async()=>{const api=mock();const pending=deferred<CustomResponse<string>>();api.execute.mockReturnValueOnce(pending.promise);const page=render();await page.get('.branch-new-name').setValue('new');await submit(page);await submit(page);page.getComponent(Dialog).vm.$emit('update:visible',false);expect(page.emitted('close')).toBeUndefined();expect(api.execute).toHaveBeenCalledTimes(1);pending.resolve(ok('done'));await flushPromises();expect(page.emitted('close')).toHaveLength(1);});
it.each(['prepare','execute','interactive','preview','branches','folder'] as const)('cancels pending %s and ignores late completions',async stage=>{const api=mock();const pending=deferred<CustomResponse<any>>();if(stage==='branches')api.branches.mockReturnValueOnce(pending.promise);else if(stage==='folder')vi.spyOn(LocalFolderApiService.prototype,'selectFolder').mockReturnValueOnce(pending.promise);else api[stage==='execute'?'execute':'prepare'].mockReturnValueOnce(pending.promise);const page=render(stage==='interactive'?'interactiveRebase':stage==='preview'?'commitCherryPick':stage==='branches'||stage==='folder'?'worktree':'create');if(stage==='prepare'||stage==='execute'){await page.get('.branch-new-name').setValue('new');await submit(page);}else if(stage==='folder'){await flushPromises();await page.get('.folder-destination button').trigger('click');}page.unmount();view=undefined;pending.resolve(ok({...plan,localPath:'C:/Repos',cancelled:false}));await flushPromises();expect(page.emitted('changed')).toBeUndefined();});
it.each(['addRemote','updateSubmodules','fastForward','continue','abort'] as const)('retains review for the unchanged operation %s',async operation=>{const api=mock();const page=render(operation);await submit(page);expect(api.execute).not.toHaveBeenCalled();await page.get('.branch-confirm').trigger('click');await flushPromises();expect(api.execute).toHaveBeenCalledTimes(1);});
it('opens only an external pull-request link instead of executing Git',async()=>{const api=mock();api.prepare.mockResolvedValueOnce(ok({...plan,url:'https://example.com/pr'}));const page=render('pullRequest');await submit(page);expect(page.get('a').attributes('rel')).toContain('noopener');expect(page.find('.branch-confirm').exists()).toBe(false);expect(api.execute).not.toHaveBeenCalled();});
it.each(['push','merge'] as const)('delegates %s to its single-form implementation',async operation=>{mock();const page=render(operation);const child=page.getComponent(PushMergeDialog);child.vm.$emit('busy',true);child.vm.$emit('uncertain');child.vm.$emit('changed','Done');child.vm.$emit('close');expect(page.emitted('busy')).toEqual([[true]]);expect(page.emitted('uncertain')).toHaveLength(1);expect(page.emitted('changed')).toEqual([['Done']]);expect(page.emitted('close')).toHaveLength(1);});
it.each(['pt-BR','es','en'] as const)('uses the selected language %s for execution',async language=>{const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify(ok(plan))));vi.stubGlobal('fetch',fetchMock);useLanguageStore().setLanguage(language);const page=render();await page.get('.branch-new-name').setValue('new');await submit(page);expect(fetchMock).toHaveBeenLastCalledWith('/api/RepositoryBranch/Execute',expect.objectContaining({headers:{'Accept-Language':language,'Content-Type':'application/json', 'X-GitCosmos-Execution-ID': expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)}}));});

it.each(['prepare','execute'] as const)('shows errors for unchanged review operations at %s without automatic retries',async stage=>{const api=mock();const page=render('addRemote');if(stage==='prepare')api.prepare.mockRejectedValueOnce(new ApiError('Failed'));await submit(page);if(stage==='execute'){api.execute.mockRejectedValueOnce(new ApiError('Failed'));await page.get('.branch-confirm').trigger('click');await flushPromises();}expect(page.get('[role=alert]').text()).toBe('Failed');expect(page.emitted('changed')).toBeUndefined();});
it.each(['prepare','execute'] as const)('rejects an incomplete direct %s response',async stage=>{const api=mock();api[stage].mockResolvedValueOnce(ok(null) as never);const page=render('checkout');await flushPromises();expect(page.findComponent(Dialog).exists()).toBe(true);expect(page.find('[role=alert]').exists()).toBe(true);expect(page.emitted('changed')).toBeUndefined();});
it('allows cancelling an idle form without preparing or executing Git',async()=>{const api=mock();const page=render('rename');await page.get('.branch-dialog-controls button').trigger('click');expect(page.emitted('close')).toHaveLength(1);expect(api.prepare).not.toHaveBeenCalled();expect(api.execute).not.toHaveBeenCalled();});
it('preserves the origin when worktree branch discovery returns no data',async()=>{const api=mock();api.branches.mockResolvedValueOnce(ok(null) as never);const page=render('worktree');await flushPromises();expect(page.get('.worktree-source').text()).toBe('feature');});
it('keeps interactive edits after a rejected execution for manual inspection',async()=>{const api=mock();const page=render('interactiveRebase');await flushPromises();await page.findAll('.rebase-steps select')[1]!.setValue('drop');api.execute.mockRejectedValueOnce(new ApiError('Rebase failed'));await submit(page);expect(page.get('[role=alert]').text()).toBe('Rebase failed');expect(page.findAll<HTMLSelectElement>('.rebase-steps select')[1]!.element.value).toBe('drop');expect(api.execute).toHaveBeenCalledTimes(1);});
it.each(['interactiveRebase','commitCherryPick','worktree'] as const)('ignores a late failed discovery for %s',async operation=>{const api=mock();const pending=deferred<CustomResponse<RepositoryBranchPlan>>();if(operation==='worktree')api.branches.mockReturnValueOnce(pending.promise as never);else api.prepare.mockReturnValueOnce(pending.promise);const page=render(operation);page.unmount();view=undefined;pending.reject(new ApiError('late'));await flushPromises();expect(page.emitted('changed')).toBeUndefined();});
it('retains busy state and avoids duplicate folder selection',async()=>{mock();const pending=deferred<Awaited<ReturnType<LocalFolderApiService['selectFolder']>>>();const pick=vi.spyOn(LocalFolderApiService.prototype,'selectFolder').mockReturnValueOnce(pending.promise);const page=render('worktree');await flushPromises();await page.get('.folder-destination button').trigger('click');await page.get('.folder-destination button').trigger('click');page.getComponent(Dialog).vm.$emit('update:visible',false);expect(pick).toHaveBeenCalledTimes(1);expect(page.emitted('close')).toBeUndefined();pending.resolve({success:true,result:{localPath:null,cancelled:true},messages:[],errors:[]});await flushPromises();});

it('captures the remote name and URL before review and executes those exact values', async () => {
  const api = mock(); const page = render('addRemote');
  await page.get('.group-remote-name').setValue(' backup-two ');
  await page.get('.group-url').setValue(' https://example.com/team/repo.git ');
  await submit(page);
  expect(page.get('.branch-dialog').text()).toContain('https://example.com/team/repo.git');
  expect(api.execute).not.toHaveBeenCalled();
  await page.get('.branch-confirm').trigger('click'); await flushPromises();
  expect(api.execute).toHaveBeenCalledWith(expect.objectContaining({ operation: 'addRemote', name: 'backup-two', url: 'https://example.com/team/repo.git' }), 'token', expect.any(AbortSignal));
});
it.each([false, true])('captures the source, destination and remote of a pull request (remote=%s)', async isRemote => {
  const api = mock(); api.prepare.mockResolvedValueOnce(ok({ ...plan, url: null }));
  const page = render('pullRequest', isRemote ? remoteBranch : branch);
  if (!isRemote) { await page.get('.branch-remote-name').setValue('feature/source'); await page.get('.branch-remote').setValue('backup'); }
  await page.get('.branch-base').setValue('release'); await submit(page);
  expect(api.prepare.mock.calls[0]![0]).toMatchObject({ baseBranch: 'release', remoteBranch: isRemote ? branch.sourceBranch : 'feature/source', remote: isRemote ? 'origin' : 'backup' });
  expect(page.find('.branch-pr-link').exists()).toBe(false); expect(api.execute).not.toHaveBeenCalled();
});
it.each(['tag', 'commitTag', 'commitReword', 'stashRename'] as const)('sends the entered message for %s without an additional review', async operation => {
  const api = mock(); const page = render(operation);
  if (operation === 'stashRename') {
    expect(page.text()).not.toContain('Branch:');
    expect(page.get('.stash-rename-description').text()).toBe('Configure a operação e execute pelo botão abaixo.');
    expect(page.get('.commit-action-message').attributes('rows')).toBe('1');
    expect(page.get('.commit-action-message').element.parentElement?.textContent).toBe('Mensagem:');
  }
  if (page.find('.branch-new-name').exists()) await page.get('.branch-new-name').setValue('v2');
  await page.get('.commit-action-message').setValue('A specific message'); await submit(page);
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation, message: 'A specific message' });
  expect(page.find('.branch-confirm').exists()).toBe(false);
});
it.each(['soft', 'mixed', 'hard'])('sends the explicitly selected reset mode %s and the confirmation SHA', async mode => {
  const api = mock(); const page = render('commitReset');
  expect(page.find('.commit-target-confirmation').exists()).toBe(false); expect(page.get('.reset-branch').text()).toContain('main'); expect(page.get('.reset-target').text()).toContain(branch.sha.slice(0, 7));
  await page.get('.commit-reset-mode').setValue(mode);
  await submit(page); expect(api.execute.mock.calls[0]![0]).toMatchObject({ destination: mode, confirmation: branch.sha });
});
it('deletes a stash after one explicit confirmation without requiring its name to be typed', async () => {
  const api = mock(); const context: CommitActionContext = { sha: branch.sha, head: branch.sha, currentBranch: 'main', isAncestor: false, parents: [], stashReference: 'stash@{3}', subject: 'Saved work' };
  const page = render('stashDelete', branch, resources, context);
  expect(page.find('.commit-target-confirmation').exists()).toBe(false); expect(page.text()).toContain('stash@{3}'); expect(page.text()).toContain('Saved work');
  await submit(page); expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation: 'stashDelete' });
});
it('can delete the selected stash from the apply dialog while preserving it by default', async () => {
  const api = mock(); const context: CommitActionContext = { sha: branch.sha, head: branch.sha, currentBranch: 'main', isAncestor: false, parents: [], stashReference: 'stash@{1}', subject: 'Snapshot' };
  const page = render('stashApply', branch, resources, context); expect(page.text()).toContain('stash@{1}'); expect(page.text()).toContain('Snapshot'); expect(page.get<HTMLInputElement>('.stash-drop-after-apply').element.checked).toBe(false);
  await flushPromises(); await page.get('.stash-drop-after-apply').setValue(true); await submit(page);
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation: 'stashApply', dropStashAfterApply: true }); expect(page.find('.branch-confirm').exists()).toBe(false); expect(page.emitted('close')).toHaveLength(1);
});
it('closes the stash apply dialog after Git reports an error', async () => {
  const api = mock(); const context: CommitActionContext = { sha: branch.sha, head: branch.sha, currentBranch: 'main', isAncestor: false, parents: [], stashReference: 'stash@{1}', subject: 'Snapshot' };
  api.execute.mockRejectedValueOnce(new ApiError('could not restore untracked files from stash'));
  const page = render('stashApply', branch, resources, context); await flushPromises(); await submit(page);
  expect(page.get('[role="alert"]').text()).toContain('could not restore untracked files from stash');
  expect(page.emitted('changed')).toBeUndefined(); expect(page.emitted('close')).toHaveLength(1);
});
it('lays out the checkout target and local-change choices in the Fork-style compact form', () => {
  const page = render('checkout', branch, resources, undefined, true);
  const target = page.get('.checkout-target'); expect(target.text()).toContain('Trocar para:'); expect(target.text()).toContain(branch.name); expect(target.find('img[data-git-icon="branch"]').exists()).toBe(true);
  const choices = page.get('.checkout-local-changes'); expect(choices.get('.checkout-local-label').text()).toBe('Alterações locais:');
  expect(choices.find('fieldset').attributes('aria-label')).toBe('Alterações locais');
  expect(choices.findAll('input[type="radio"]')).toHaveLength(3);
  expect(choices.find('input[value="keep"]')!.element.nextElementSibling?.textContent).toBe('Manter as alterações locais');
  expect(choices.find('input[value="stash"]')!.element.nextElementSibling?.textContent).toBe('Guardar e reaplicar as alterações');
  expect(choices.find('input[value="discard"]')!.element.nextElementSibling?.textContent).toBe('Descartar as alterações locais');
});
it.each(['keep', 'stash', 'discard'] as const)('submits the chosen dirty-worktree action for checkout: %s', async localChangesAction => {
  const api = mock(); const page = render('checkout', branch, resources, undefined, true);
  await page.get(`input[value="${localChangesAction}"]`).setValue(localChangesAction); await submit(page);
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation: 'checkout', localChangesAction }); expect(page.find('.branch-confirm').exists()).toBe(false);
});
it.each(['keep', 'stash', 'discard'] as const)('submits the chosen dirty-worktree action for remote checkout: %s', async localChangesAction => {
  const api = mock(); const page = render('checkoutRemote', remoteBranch, resources, undefined, true);
  await page.get(`input[value="${localChangesAction}"]`).setValue(localChangesAction); await submit(page);
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation: 'checkoutRemote', name: 'origin/feature', newName: 'feature', isRemote: true, localChangesAction });
  expect(page.find('.branch-confirm').exists()).toBe(false);
});
it.each(['setUpstream', 'fastForward'] as const)('sends the chosen upstream for %s and displays its resolved SHA when reviewed', async operation => {
  const api = mock(); api.prepare.mockImplementationOnce(async request => ok({ ...plan, operation, name: request.name, target: 'refs/remotes/origin/feature', targetSha: branch.sha }));
  const page = render(operation); await page.get('.branch-upstream').setValue('refs/remotes/origin/feature'); await submit(page);
  if (operation === 'fastForward') { expect(page.get('.branch-dialog').text()).toContain(branch.sha); await page.get('.branch-confirm').trigger('click'); await flushPromises(); }
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ upstream: 'refs/remotes/origin/feature' });
});
it('requires the explicit remote branch name in the remote deletion request', async () => {
  const api = mock(); const page = render('deleteRemote', remoteBranch);
  await page.get('.branch-delete-confirmation').setValue('origin/feature'); await submit(page);
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ name: 'origin/feature', isRemote: true, confirmation: 'origin/feature' });
});
it('sends the mainline selected when reverting a merge commit', async () => {
  const api = mock(); const context: CommitActionContext = { sha: branch.sha, head: branch.sha, currentBranch: 'main', isAncestor: true, parents: [branch.sha, 'b'.repeat(40)], stashReference: null };
  const page = render('commitRevert', branch, resources, context);
  await flushPromises(); await page.get('.commit-mainline').setValue('2'); await flushPromises(); await submit(page);
  expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation: 'commitRevert', destination: '2' });
});
it('warns about published commits in the interactive editor before any mutation', async () => {
  const api = mock(); api.prepare.mockResolvedValueOnce(ok({ ...plan, published: true }));
  const page = render('interactiveRebase'); await flushPromises();
  expect(page.get('.branch-warning').text()).toBe(useLanguageStore().t('branchPublishedWarning')); expect(api.execute).not.toHaveBeenCalled();
});
it('handles an empty interactive commit list without enabling execution', async () => {
  const api = mock(); api.prepare.mockResolvedValueOnce(ok({ ...plan, commits: undefined }));
  const page = render('interactiveRebase'); await flushPromises();
  expect(page.findAll('.rebase-commit-select')).toHaveLength(0); expect(page.findComponent(RebaseCommitPreview).exists()).toBe(false);
  expect(page.get('.branch-review').attributes('disabled')).toBeDefined(); expect(api.execute).not.toHaveBeenCalled();
});
it('clears a stale interactive list that no longer has replayable commits', async () => {
  const api = mock(); const page = render('interactiveRebase'); await flushPromises();
  api.prepare.mockResolvedValueOnce(ok({ ...plan, stateToken: 'changed', commits: undefined })); await submit(page);
  expect(page.findAll('.rebase-commit-select')).toHaveLength(0); expect(page.findComponent(RebaseCommitPreview).exists()).toBe(false);
  expect(page.get('[role=alert]').text()).toBe(useLanguageStore().t('branchStale')); expect(api.execute).not.toHaveBeenCalled();
});
it('supports a reviewed operation with no commit list or current branch', async () => {
  const api = mock(); api.prepare.mockResolvedValueOnce(ok({ ...plan, commits: undefined, currentBranch: '', target: '', newName: '' }));
  const page = render('addRemote', branch, { ...resources, currentBranch: '' });
  await page.get('.group-remote-name').setValue('backup'); await page.get('.group-url').setValue('https://example.com/repo.git'); await submit(page);
  expect(page.findAll('.rebase-commit-select')).toHaveLength(0); expect(api.execute).not.toHaveBeenCalled();
});
it.each([null, 'C:/Repos/'])('composes a worktree destination before a name is supplied (parent=%s)', async localPath => {
  mock(); vi.spyOn(LocalFolderApiService.prototype, 'selectFolder').mockResolvedValueOnce(ok({ cancelled: false, localPath }));
  const page = render('worktree'); await flushPromises(); await page.get('.folder-destination button').trigger('click'); await flushPromises();
  expect(page.get<HTMLInputElement>('.branch-destination').element.value).toBe(localPath ? 'C:/Repos/worktree' : '');
});
it('uses the chosen language for the native folder picker HTTP request', async () => {
  mock(); const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok({ localPath: 'C:/Repos', cancelled: false }))));
  vi.stubGlobal('fetch', fetchMock); useLanguageStore().setLanguage('es'); const page = render('worktree'); await flushPromises();
  await page.get('.branch-new-name').setValue('new'); await page.get('.folder-destination button').trigger('click'); await flushPromises();
  expect(fetchMock).toHaveBeenCalledWith('/api/LocalFolder/SelectFolder', expect.objectContaining({ headers: { 'Accept-Language': 'es', 'Content-Type': 'application/json' } }));
  expect(page.get<HTMLInputElement>('.branch-destination').element.value).toBe('C:/Repos/new');
});
it('rejects an incomplete confirmation response and returns to the editable remote form', async () => {
  const api = mock(); const page = render('addRemote'); await page.get('.group-remote-name').setValue('backup'); await page.get('.group-url').setValue('https://example.com/repo.git'); await submit(page);
  api.execute.mockResolvedValueOnce(ok<string>(null)); await page.get('.branch-confirm').trigger('click'); await flushPromises();
  expect(page.find('[role=alert]').exists()).toBe(true); expect(page.get<HTMLInputElement>('.group-remote-name').element.value).toBe('backup');
  expect(page.emitted('uncertain')).toHaveLength(1); expect(page.emitted('changed')).toBeUndefined();
});
it('blocks duplicate confirmation events before the disabled state is rendered', async () => {
  const api = mock(); const pending = deferred<CustomResponse<string>>(); api.execute.mockReturnValueOnce(pending.promise);
  const page = render('updateSubmodules'); await submit(page); const button = page.get('.branch-confirm').element;
  button.dispatchEvent(new MouseEvent('click', { bubbles: true })); button.dispatchEvent(new MouseEvent('click', { bubbles: true })); await flushPromises();
  expect(api.execute).toHaveBeenCalledTimes(1); pending.resolve(ok('done')); await flushPromises(); expect(page.emitted('changed')).toHaveLength(1);
});
it.each([false, true])('cancels a pending confirmation and ignores its late outcome (failed=%s)', async failed => {
  const api = mock(); const pending = deferred<CustomResponse<string>>(); api.execute.mockReturnValueOnce(pending.promise);
  const page = render('updateSubmodules'); await submit(page); await page.get('.branch-confirm').trigger('click');
  const signal = api.execute.mock.calls[0]![2]!; page.unmount(); view = undefined; expect(signal.aborted).toBe(true);
  if (failed) pending.reject(new ApiError('late')); else pending.resolve(ok('done')); await flushPromises();
  expect(page.emitted('changed')).toBeUndefined(); expect(page.emitted('uncertain')).toBeUndefined();
});

it('shows stash origin and the active destination without inferring a missing origin', async () => {
  mock(); const context={sha:branch.sha,head:'b'.repeat(40),currentBranch:'develop',sourceBranch:'feature/source',isAncestor:false,parents:[],stashReference:'stash@{2}',subject:'Saved work'};
  vi.spyOn(RepositoryBranchApiService.prototype,'getCommitContext').mockResolvedValue(ok(context));
  const page=render('stashApply',branch,resources,context); await flushPromises();
  expect(page.get('.cosmic-branch-flow').text()).toContain('feature/source'); expect(page.get('.cosmic-branch-flow').text()).toContain('develop'); expect(page.get('.cosmic-dialog-info').text()).toContain('Saved work');
  page.unmount(); vi.spyOn(RepositoryBranchApiService.prototype,'getCommitContext').mockResolvedValue(ok({...context,sourceBranch:null,currentBranch:''})); const detached=render('stashApply',branch,{...resources,currentBranch:''},{...context,sourceBranch:null,currentBranch:''}); await flushPromises(); expect(detached.get('.cosmic-branch-flow').text()).toContain('Desconhecida'); expect(detached.get('.cosmic-branch-flow').text()).toContain('HEAD destacado');
});
it('offers revert without committing and sends the explicit selection', async () => {
  const api=mock(); const page=render('commitRevert'); await flushPromises(); expect(page.get<HTMLInputElement>('.revert-commit').element.checked).toBe(true); await page.get('.revert-commit').setValue(false); await submit(page); expect(api.execute.mock.calls[0]![0]).toMatchObject({operation:'commitRevert',noCommit:true});
});
it.each([true, false, null] as const)('shows the revert target and honest conflict preview %s', async canMerge => {
  const api = mock(); api.prepare.mockResolvedValueOnce(ok({ ...plan, canMerge }));
  const page = render('commitRevert', branch, resources, { sha: branch.sha, head: branch.sha, currentBranch: 'main', isAncestor: true, parents: [], stashReference: null, subject: 'Selected change' }); await flushPromises();
  expect(page.text()).not.toContain('Branch:'); expect(page.text()).toContain('Reverter mudanças de commit individual'); expect(page.get('.revert-target').text()).toContain('Selected change');
  expect(page.get('.revert-status').classes('cherry-clean')).toBe(canMerge === true); expect(page.find('.revert-status [data-icon="check_circle_outline"]').exists()).toBe(canMerge === true);
  expect(api.execute).not.toHaveBeenCalled(); await submit(page); expect(api.execute.mock.calls[0]![0]).toMatchObject({ operation: 'commitRevert', noCommit: false });
});
it('reviews all selected submodule update options and supports isolated initialization', async () => {
  const api=mock(); const page=render('updateSubmodules'); await page.get('.submodule-init').setValue(false); await page.get('.submodule-remote').setValue(true); await page.get('.submodule-recursive').setValue(true); await submit(page); expect(api.execute).not.toHaveBeenCalled(); await page.get('.branch-confirm').trigger('click'); await flushPromises(); expect(api.execute.mock.calls[0]![0]).toMatchObject({initializeSubmodules:false,submoduleRemote:true,fetchNested:true});
  page.unmount(); const init=render('initSubmodules'); await init.get('.submodule-recursive').setValue(true); await submit(init); await init.get('.branch-confirm').trigger('click'); await flushPromises(); expect(api.execute.mock.calls[1]![0]).toMatchObject({operation:'initSubmodules',fetchNested:true});
});
it('defaults interactive backup on and requires confirmation of published history', async () => {
  const api=mock(); api.prepare.mockResolvedValue(ok({...plan,published:true})); const page=render('interactiveRebase'); await flushPromises(); expect(page.get<HTMLInputElement>('.rebase-backup').element.checked).toBe(true); expect(page.get('.branch-review').attributes('disabled')).toBeDefined(); const confirmation=page.findAll('input[type=checkbox]').find(input=>input.element.parentElement?.textContent?.includes('Confirmo')); await confirmation!.setValue(true); await submit(page); expect(api.execute).toHaveBeenCalledTimes(1);
});

it.each(['prepare', 'execute'] as const)('reports a stash %s failure globally before closing its form', async stage => {
  const api = mock(); const listener = vi.fn(); window.addEventListener(gitOperationErrorEvent, listener);
  api[stage].mockRejectedValueOnce(new ApiError('Local paths overlap', 409));
  try { const page = render('stashApply'); await flushPromises(); await submit(page);
    expect(listener).toHaveBeenCalledTimes(1); expect((listener.mock.calls[0]![0] as CustomEvent).detail.message).toBe('Local paths overlap'); expect(page.emitted('close')).toHaveLength(1);
    if (stage === 'prepare') expect(api.execute).not.toHaveBeenCalled();
  } finally { window.removeEventListener(gitOperationErrorEvent, listener); }
});
it.each(['git_operation_failed', 'git_authentication', 'git_authentication_partial'])('does not duplicate the HTTP error flow for stash %s', async code => {
  const api = mock(); const listener = vi.fn(); window.addEventListener(gitOperationErrorEvent, listener); api.execute.mockRejectedValueOnce(new ApiError('Known failure', 500, undefined, code));
  try { const page = render('stashApply'); await flushPromises(); await submit(page); expect(listener).not.toHaveBeenCalled(); expect(page.emitted('close')).toHaveLength(1); }
  finally { window.removeEventListener(gitOperationErrorEvent, listener); }
});

it.each(['create','commitCreate'] as const)('offers stash by default and sends an exclusive local-change policy for %s',async operation=>{
 const api=mock(),page=render(operation);await flushPromises();
 await page.get('.branch-new-name').setValue('feature/new');
 expect(page.get('.branch-creation-options legend').text()).toBe(useLanguageStore().t('branchLocalChanges'));
 expect(page.get<HTMLInputElement>('.branch-creation-options input[value=stash]').element.checked).toBe(true);
 await page.get('.branch-creation-options input[value=discard]').setValue(true);expect(page.find('.branch-creation-options [role=alert]').exists()).toBe(true);
 await submit(page);expect(api.execute.mock.calls[0]![0]).toMatchObject({checkoutAfterCreate:true,localChangesAction:'discard',newName:'feature/new'});
});

it('hides creation policies only when the repository is known to be clean',async()=>{
 mock();const page=render('create');const explorer=useExplorerStore();
 explorer.index={workspaces:[],repositories:[{id:2,name:'Repo',localPath:'C:/repo',workspaceIds:[],state:'clean',status:{changedFiles:0} as never,error:null}]};
 const repositoryId=(page.props() as {repositoryId:number}).repositoryId;explorer.index={...explorer.index,repositories:explorer.index.repositories.map(repo=>({...repo,id:repositoryId}))};await flushPromises();
 expect(page.find('.branch-creation-options').exists()).toBe(false);
 explorer.index={...explorer.index,repositories:explorer.index.repositories.map(repo=>({...repo,status:{changedFiles:1} as never}))};await flushPromises();
 expect(page.find('.branch-creation-options').exists()).toBe(true);
});
