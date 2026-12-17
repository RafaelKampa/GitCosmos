import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import RepositoryDetails from './RepositoryDetails.vue';
import statisticsIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-statistics-cosmic-violet.svg';
import FileChangesList from '../file-changes-list/FileChangesList.vue';
import DiffViewer from '../diff-viewer/DiffViewer.vue';
import LineStaging from '../line-staging/LineStaging.vue';
import LocalFileMenu from '../local-file-menu/LocalFileMenu.vue';
import { RepositoryLinesApiService } from '../../../core/repositories/repository-lines-api.service';
import RepositoryHistory from '../repository-history/RepositoryHistory.vue';
import RepositoryToolbar from '../repository-toolbar/RepositoryToolbar.vue';
import RepositoryCommitForm from '../repository-commit-form/RepositoryCommitForm.vue';
import ConflictResolver from '../conflict-resolver/ConflictResolver.vue';
import RepositoryRecovery from '../repository-recovery/RepositoryRecovery.vue';
import GitContextSettingsDialog from '../../profiles/profile-context-settings/GitContextSettingsDialog.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { RepositoryEditApiService } from '../../../core/repositories/repository-edit-api.service';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { RepositoryChangesApiService } from '../../../core/repositories/repository-changes-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import type { CustomResponse } from '../../../shared/models/custom-response.model';
import type { RepositoryChanges, FileDiff, DiffSelection } from '../../../core/repositories/models/repository-changes.model';

const changes: CustomResponse<RepositoryChanges> = { success: true, errors: [], messages: [], result: { id: 2, name: 'Repo', localPath: 'C:/repo',
  status: { branch: 'main', isDetached: false, hasCommits: true, changedFiles: 1, modified: 1, added: 0, deleted: 0, renamed: 0, untracked: 0, conflicted: 0, staged: 1, unstaged: 1 },
  files: [{ path: 'file.txt', originalPath: null, indexStatus: 'M', workTreeStatus: 'M', isUntracked: false, isConflicted: false, isSubmodule: false }],
} };
const selected: DiffSelection = { path: 'file.txt', area: 'working' };
const patch: CustomResponse<FileDiff> = { success: true, errors: [], messages: [], result: { ...selected, kind: 'text', patch: '@@ -1 +1 @@\n-old\n+new\n' } };
function deferred<T>() {
  let resolve!: (value: T) => void; let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

describe('repository details', () => {
  let wrapper: VueWrapper | undefined;
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); useExplorerPreferences().repositoryTabs[2] = 'changes'; vi.spyOn(RepositoryLinesApiService.prototype, 'read').mockImplementation(async file => ({ success: true, errors: [], messages: [], result: { diff: { path: file.path, area: file.area, kind: 'text', patch: patch.result!.patch }, token: 'snapshot', canSelect: true, reason: '' } })); });
  afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.unstubAllGlobals(); });
  function render(extra: {embedded?:boolean;selectedFile?:DiffSelection} = {}) {
    wrapper = mount(RepositoryDetails, { props: { workspaceId: 1, repositoryId: 2,...extra }, global: { plugins: [PrimeVue], stubs: { GitContextSettingsDialog: true,
      RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
      Button: { props: ['label', 'disabled'], template: '<button :disabled="disabled">{{ label }}</button>' },
      RepositoryHistory: true,
      RepositoryToolbar: { name: 'RepositoryToolbar', props: ['repositoryId', 'workspaceId', 'disabled', 'ahead', 'behind'], template: '<button :disabled="disabled" />' },
      RepositoryRecovery: true,
      ConflictResolver: true,
      LocalFileMenu: true,
    } } });
    return wrapper;
  }

  it('passes current tracking counts to the toolbar and clears them after refreshing the repository',async()=>{
    const load=vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockResolvedValueOnce({...changes,result:{...changes.result!,status:{...changes.result!.status,ahead:4,behind:2}}}).mockResolvedValue({...changes,result:{...changes.result!,status:{...changes.result!.status,ahead:0,behind:0}}});
    const page=render();await flushPromises();expect(page.getComponent(RepositoryToolbar).props()).toMatchObject({ahead:4,behind:2});
    useExplorerPreferences().repositoryVersions[2]=1;await flushPromises();expect(load).toHaveBeenCalledTimes(2);expect(page.getComponent(RepositoryToolbar).props()).toMatchObject({ahead:0,behind:0});
  });

  it('preserves the mounted commit draft after a manual fetch refresh and locks editing while the toolbar is busy', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const page = render(); await flushPromises(); const form = page.getComponent(RepositoryCommitForm); const element = form.get('form').element; await form.get('input:not([type="checkbox"])').setValue('Keep draft');
    page.getComponent(RepositoryToolbar).vm.$emit('busy', true); await flushPromises(); expect(page.getComponent(FileChangesList).props('disabled')).toBe(true); page.getComponent(RepositoryToolbar).vm.$emit('busy', false); useExplorerPreferences().resourceVersions[2] = 1; await flushPromises();
    expect(page.getComponent(RepositoryCommitForm).get('form').element).toBe(element); expect(form.get<HTMLInputElement>('input:not([type="checkbox"])').element.value).toBe('Keep draft');
  });
  it.each([true, false])('reloads resource metadata during an initial load or after an unavailable snapshot (loading=%s)', async loading => {
    const pending = deferred<typeof changes>(); const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges'); if (loading) api.mockReturnValueOnce(pending.promise); else api.mockRejectedValueOnce(new Error('private')); api.mockResolvedValue(changes);
    const page = render(); await flushPromises(); useExplorerPreferences().resourceVersions[2] = 1; await flushPromises(); expect(page.get('h1').text()).toBe('Repo'); if (loading) { pending.resolve(changes); await flushPromises(); }
  });
  async function select(page: VueWrapper, selection = selected) {
    page.getComponent(FileChangesList).vm.$emit('select', selection); await flushPromises();
  }
  it('resizes the embedded diff separately for each workspace without changing the standalone panel',async()=>{
    vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockResolvedValue(changes);const page=render({embedded:true});await flushPromises();await page.get('.changes-height-resize').trigger('keydown',{key:'End'});expect(page.get('.repository-workbench').attributes('style')).toContain('--embedded-diff-height: 85%');await page.setProps({workspaceId:2});await flushPromises();expect(page.get('.repository-workbench').attributes('style')).toContain('--embedded-diff-height: 60%');
  });
  it('embeds the existing diff and staging workflow and queues a move while the repository is loading',async()=>{
    const pending=deferred<typeof changes>();vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockReturnValueOnce(pending.promise).mockResolvedValue(changes);
    const diff=vi.spyOn(RepositoryChangesApiService.prototype,'getDiff').mockResolvedValue(patch);
    const prepare=vi.spyOn(RepositoryEditApiService.prototype,'prepare').mockResolvedValue({success:true,result:{token:'a'.repeat(64),operation:'stage',paths:['file.txt'],fileCount:1,head:'head',amend:false,published:false,pushDestination:null},errors:[],messages:[]});
    vi.spyOn(RepositoryEditApiService.prototype,'execute').mockResolvedValue({success:true,result:{operation:'stage',head:'head',committed:false,pushAttempted:false,pushSucceeded:false,warning:null},errors:[],messages:[]});
    useExplorerPreferences().repositoryTabs[2]='history';const page=render({embedded:true,selectedFile:selected});page.getComponent(RepositoryDetails).vm.move({operation:'stage',paths:['file.txt']});pending.resolve(changes);await flushPromises();
    expect(prepare).toHaveBeenCalledWith(expect.objectContaining({operation:'stage',paths:['file.txt'],workspaceId:1,repositoryId:2}),expect.any(AbortSignal));expect(diff).toHaveBeenCalled();expect(page.findComponent(RepositoryToolbar).exists()).toBe(false);expect(page.findComponent(RepositoryHistory).exists()).toBe(false);
    await page.setProps({selectedFile:{path:'file.txt',area:'staged'}});await flushPromises();expect(diff).toHaveBeenLastCalledWith(1,2,{path:'file.txt',area:'staged'},expect.any(AbortSignal));
  });
  it('refreshes the local file list without replacing the commit draft or current diff selection', async () => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch); const page = render(); await flushPromises(); await select(page); const form = page.getComponent(RepositoryCommitForm); await form.get('input:not([type=checkbox])').setValue('Keep draft');
    useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(2); expect(page.getComponent(FileChangesList).props('selected')).toEqual(selected); expect(form.get<HTMLInputElement>('input:not([type=checkbox])').element.value).toBe('Keep draft');
    api.mockResolvedValueOnce({ ...changes, result: { ...changes.result!, files: [] } }); useExplorerStore().localVersions[2] = 2; await flushPromises(); expect(page.getComponent(FileChangesList).props('selected')).toBeNull();
  });
  it('keeps the same list, diff and selected lines when the periodic check finds no actual change', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const readDiff = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch); const page = render(); await flushPromises(); await select(page); const files = page.getComponent(FileChangesList).props('files'); const diff = page.getComponent(LineStaging).props('diff'); const staging = page.getComponent(LineStaging).vm.$; const read = vi.mocked(RepositoryLinesApiService.prototype.read); const previousReads = read.mock.calls.length;
    useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.getComponent(FileChangesList).props('files')).toBe(files); expect(page.getComponent(LineStaging).props('diff')).toBe(diff); expect(page.getComponent(LineStaging).vm.$).toBe(staging); expect(read.mock.calls.length).toBe(previousReads); expect(readDiff).toHaveBeenCalledTimes(2);
  });
  it('updates a genuinely edited diff even when the number and paths of changed files stay identical', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch); const page = render(); await flushPromises(); await select(page); api.mockResolvedValueOnce({ ...patch, result: { ...patch.result!, patch: '@@ -1 +1 @@\n-old\n+changed again' } }); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.getComponent(LineStaging).props('diff').patch).toContain('changed again'); expect(page.getComponent(FileChangesList).props('selected')).toEqual(selected);
  });
  it.each([true, false])('discards a background diff for a file that is no longer selected (failure=%s)', async failed => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch); const page = render(); await flushPromises(); await select(page); const pending = deferred<typeof patch>(); api.mockReturnValueOnce(pending.promise); useExplorerStore().localVersions[2] = 1; await flushPromises(); await select(page, { path: 'another.cs', area: 'working' }); if (failed) pending.reject(new Error('old')); else pending.resolve({ ...patch, result: { ...patch.result!, patch: 'obsolete' } }); await flushPromises(); expect(page.getComponent(FileChangesList).props('selected')?.path).toBe('another.cs'); expect(page.getComponent(LineStaging).props('diff').patch).not.toBe('obsolete');
  });
  it.each([new ApiError('Diff unavailable'), new Error('private'), null])('preserves the current diff when its background read fails: %s', async cause => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch); const page = render(); await flushPromises(); await select(page); const before = page.getComponent(LineStaging).props('diff'); if (cause) api.mockRejectedValueOnce(cause); else api.mockResolvedValueOnce({ ...patch, result: null }); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.getComponent(LineStaging).props('diff')).toBe(before); expect(page.get('[role=alert]').text()).not.toContain('private');
  });
  it('defers file checks while a file context menu is open and applies pending checks on close', async () => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const page = render(); await flushPromises(); page.getComponent(FileChangesList).vm.$emit('context', { path: 'file.txt', area: 'working', paths: ['file.txt'], all: ['file.txt'], x: 1, y: 2 }); await flushPromises(); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(1); page.getComponent(LocalFileMenu).vm.$emit('close'); await flushPromises(); expect(api).toHaveBeenCalledTimes(2);
  });
  it('defers applying a file list if an operation starts while the read is pending', async () => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const page = render(); await flushPromises(); const pending = deferred<typeof changes>(); api.mockReturnValueOnce(pending.promise); useExplorerStore().localVersions[2] = 1; await flushPromises(); page.getComponent(RepositoryToolbar).vm.$emit('busy', true); pending.resolve({ ...changes, result: { ...changes.result!, files: [] } }); await flushPromises(); expect(page.getComponent(FileChangesList).props('files')).toHaveLength(1); page.getComponent(RepositoryToolbar).vm.$emit('busy', false); await flushPromises(); expect(api).toHaveBeenCalledTimes(3);
  });
  it('defers applying a diff if an operation starts while the read is pending', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch); const page = render(); await flushPromises(); await select(page); const pending = deferred<typeof patch>(); api.mockReturnValueOnce(pending.promise); useExplorerStore().localVersions[2] = 1; await flushPromises(); page.getComponent(RepositoryToolbar).vm.$emit('busy', true); pending.resolve({ ...patch, result: { ...patch.result!, patch: 'obsolete' } }); await flushPromises(); expect(page.getComponent(LineStaging).props('diff').patch).not.toBe('obsolete'); page.getComponent(RepositoryToolbar).vm.$emit('busy', false); await flushPromises(); expect(api.mock.calls.length).toBeGreaterThan(2);
  });
  it.each([new ApiError('Localized'), new Error('private'), null])('preserves local files when a watcher refresh fails: %s', async cause => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const page = render(); await flushPromises(); if (cause) api.mockRejectedValueOnce(cause); else api.mockResolvedValueOnce({ ...changes, result: null }); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(page.get('h1').text()).toBe('Repo'); expect(page.get('[role=alert]').text()).not.toContain('private');
  });
  it('defers local notifications until a mutation finishes and ignores an old scoped refresh', async () => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const page = render(); await flushPromises(); page.getComponent(RepositoryToolbar).vm.$emit('busy', true); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(1); page.getComponent(RepositoryToolbar).vm.$emit('busy', false); await flushPromises(); expect(api).toHaveBeenCalledTimes(2);
    const pending = deferred<typeof changes>(); api.mockReturnValueOnce(pending.promise); useExplorerStore().localVersions[2] = 2; await flushPromises(); const signal = api.mock.calls.at(-1)![2]!; await page.setProps({ repositoryId: 3 }); pending.resolve(changes); await flushPromises(); expect(signal.aborted).toBe(true);
  });
  it.each([true, false])('defers notifications during loading or an unavailable snapshot (loading=%s)', async loading => {
    const pending = deferred<typeof changes>(); const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges'); if (loading) api.mockReturnValueOnce(pending.promise); else api.mockRejectedValueOnce(new Error('unavailable')); api.mockResolvedValue(changes); const page = render(); await flushPromises(); useExplorerStore().localVersions[2] = 1; await flushPromises(); expect(api).toHaveBeenCalledTimes(1);
    if (loading) pending.resolve(changes); else await page.get('.page-error-retry').trigger('click'); await flushPromises(); expect(page.get('h1').text()).toBe('Repo'); expect(api.mock.calls.length).toBeGreaterThan(1);
  });
  it('ignores a failed old background refresh after leaving the repository', async () => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes); const page = render(); await flushPromises(); const pending = deferred<typeof changes>(); api.mockReturnValueOnce(pending.promise); useExplorerStore().localVersions[2] = 1; await flushPromises(); page.unmount(); wrapper = undefined; pending.reject(new Error('late')); await flushPromises(); expect(api.mock.calls.at(-1)![2]!.aborted).toBe(true);
  });

  it('keeps headings, metrics and navigation visible and preserves history when changing language', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const page = render(); await flushPromises();
    expect(page.get('h1').text()).toBe('Repo');
    expect(page.get('.repository-path').text()).toBe('C:/repo');
    const statistics=page.get('.context-page-actions .statistics-link');
    expect(statistics.attributes('href')).toBe('/workspaces/1/repositories/2/statistics');
    expect(statistics.attributes('aria-label')).toBe(useLanguageStore().t('s10Title'));
    expect(statistics.attributes('title')).toBe(useLanguageStore().t('s10Title'));
    expect(statistics.text()).toBe('');expect(statistics.get('img').attributes('src')).toBe(statisticsIcon);
    expect(page.find('.context-page-actions .context-settings-trigger').exists()).toBe(true);
    expect(page.findComponent(GitContextSettingsDialog).exists()).toBe(false);
    await page.get('.context-settings-trigger').trigger('click'); await flushPromises();
    expect(page.getComponent(GitContextSettingsDialog).props()).toMatchObject({ kind: 'repository', repositoryId: 2, workspaceId: 1, visible: true });
    expect(page.findAll('.repository-metrics .metric-tile')).toHaveLength(3);
    expect(page.getComponent(RepositoryToolbar).props()).toMatchObject({ repositoryId: 2, workspaceId: 1, disabled: false });
    expect(page.get('.repository-tabs button[aria-pressed="true"]').text()).toBe('Alterações locais');
    await page.findAll('.repository-tabs button')[0]!.trigger('click'); await flushPromises();
    expect(page.findAll('.repository-tabs button').map(button => button.text())).toEqual(['Histórico', 'Alterações locais']);
    expect(page.find('.repository-metrics').exists()).toBe(true);
    expect(page.getComponent(RepositoryHistory).props()).toEqual({ workspaceId: 1, repositoryId: 2 });
    expect(page.findComponent(FileChangesList).exists()).toBe(false);
    useLanguageStore().setLanguage('en'); await flushPromises(); expect(page.get('.repository-tabs button[aria-pressed="true"]').text()).toBe('History');
    await page.setProps({ repositoryId: 3, workspaceId: 0 }); await flushPromises();
    expect(page.get('.statistics-link').attributes('href')).toBe('/repositories/3/statistics'); expect(page.get('.repository-tabs button[aria-pressed="true"]').text()).toBe('History');
    expect(page.getComponent(RepositoryToolbar).props()).toMatchObject({ repositoryId: 3, workspaceId: 0, disabled: false });
    await page.findAll('.repository-tabs button')[1]!.trigger('click'); await flushPromises();
    expect(page.findComponent(FileChangesList).exists()).toBe(true);
  });

  it.each([undefined, 'branches', 'remotes', 'invalid'])('defaults to history for an unset or old tab value %s', async value => {
    if (value === undefined) delete useExplorerPreferences().repositoryTabs[2]; else useExplorerPreferences().repositoryTabs[2] = value;
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const page = render(); await flushPromises();
    expect(page.get('.repository-tabs button[aria-pressed="true"]').text()).toBe('Histórico');
    expect(page.findComponent(RepositoryHistory).exists()).toBe(true); expect(page.findComponent(FileChangesList).exists()).toBe(false);
    expect(page.find('.empty-panel').exists()).toBe(false);
  });

  it('places a single commit form below both the file trees and the selected diff', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch);
    const page = render(); await flushPromises();
    const workbench = page.get('.repository-workbench');
    expect(workbench.get('.repository-commit-panel').element.previousElementSibling?.getAttribute('role')).toBe('separator');
    expect(workbench.findAll(':scope > .resize-handle')).toHaveLength(2);
    expect(workbench.get('.repository-commit-panel').findAll('form')).toHaveLength(1);
    await select(page);
    expect(page.getComponent(DiffViewer).props('diff')).toEqual(patch.result);
    expect(page.get('.file-diff-panel').find('form').exists()).toBe(false);
    expect(page.find('.diff-and-commit').exists()).toBe(false);
    expect(page.get('.repository-path').text()).toBe('C:/repo');
    expect(page.find('.repository-metrics').exists()).toBe(true);
    expect(page.find('.repository-tabs').exists()).toBe(true);
    await page.get('.changes-width-resize').trigger('keydown', { key: 'ArrowRight' });
    expect(workbench.attributes('style')).toContain('--changes-width: 32%');
    await page.get('.changes-height-resize').trigger('keydown', { key: 'End' });
    expect(workbench.attributes('style')).toContain('--changes-height: 2400px');
  });
  it('opens the resolver for conflicts, preserves commit drafts and refreshes status after resolution', async () => {
    const conflicted = { ...changes, result: { ...changes.result!, status: { ...changes.result!.status, conflicted: 1 }, files: [{ ...changes.result!.files[0]!, isConflicted: true }] } };
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValueOnce(conflicted).mockResolvedValue(changes);
    const diff = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff'); const refresh = vi.spyOn(useExplorerStore(), 'refreshStatus').mockResolvedValue();
    const page = render(); await flushPromises(); const form = page.getComponent(RepositoryCommitForm); await form.get('input:not([type="checkbox"])').setValue('Saved draft');
    await select(page); expect(diff).not.toHaveBeenCalled(); const resolver = page.getComponent(ConflictResolver); expect(resolver.props()).toEqual({ repositoryId: 2, workspaceId: 1, path: 'file.txt' });
    resolver.vm.$emit('busy', true); await flushPromises(); expect(page.getComponent(FileChangesList).props('disabled')).toBe(true);
    resolver.vm.$emit('resolved'); await flushPromises(); expect(api).toHaveBeenCalledTimes(2); expect(refresh).toHaveBeenCalledTimes(1); expect(page.findComponent(ConflictResolver).exists()).toBe(false); expect(page.getComponent(RepositoryCommitForm).get<HTMLInputElement>('input:not([type="checkbox"])').element.value).toBe('Saved draft');
    const recovery = page.getComponent(RepositoryRecovery); recovery.vm.$emit('busy', true); await flushPromises(); expect(page.getComponent(FileChangesList).props('disabled')).toBe(true);
    recovery.vm.$emit('changed'); await flushPromises(); expect(api).toHaveBeenCalledTimes(3);
  });

  it('refreshes the active repository and history when a branch operation invalidates its state', async () => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const page = render(); await flushPromises();
    useExplorerPreferences().repositoryTabs[2] = 'history'; await flushPromises();
    api.mockResolvedValueOnce({ ...changes, result: { ...changes.result!, status: { ...changes.result!.status, branch: 'feature/new' } } });
    useExplorerPreferences().repositoryVersions[2] = 1; await flushPromises();
    expect(api).toHaveBeenCalledTimes(2); expect(api).toHaveBeenLastCalledWith(1, 2, expect.any(AbortSignal));
    expect(page.text()).toContain('feature/new'); expect(page.getComponent(RepositoryHistory).props('repositoryId')).toBe(2);
  });

  it('opens the linked repository, loads a selected diff and resets selection on refresh', async () => {
    const pending = deferred<typeof changes>();
    const list = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockReturnValueOnce(pending.promise).mockResolvedValue(changes);
    const diff = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch);
    const page = render();
    expect(page.get('[role="status"]').text()).toContain('Consultando');
    expect(page.get('.repository-heading button').attributes('disabled')).toBeDefined();
    expect(page.get('.statistics-link').attributes('href')).toBe('/workspaces/1/repositories/2/statistics');
    pending.resolve(changes); await flushPromises();
    expect(page.get('h1').text()).toBe('Repo'); expect(page.text()).toContain('main');
    expect(page.text()).toContain('Selecione um arquivo'); expect(diff).not.toHaveBeenCalled();
    await select(page, { ...selected, area: 'staged' });
    expect(diff).toHaveBeenLastCalledWith(1, 2, { path: 'file.txt', area: 'staged' }, expect.any(AbortSignal));
    expect(page.get('.file-diff-heading').text()).toContain('Preparadas');
    expect(page.getComponent(DiffViewer).props('diff')).toEqual(patch.result);
    useExplorerPreferences().resourceVersions[2] = 1; await flushPromises();
    expect(list).toHaveBeenCalledTimes(2); expect(page.findComponent(DiffViewer).exists()).toBe(false);
  });

  it('shows clean, unborn and detached repository states', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue({ ...changes, result: { ...changes.result!, files: [], status: { ...changes.result!.status, hasCommits: false, isDetached: true } } });
    const page = render(); await flushPromises();
    expect(page.text()).toContain('HEAD destacado'); expect(page.text()).toContain('ainda não possui commits');
    expect(page.get('.repository-clean').text()).toContain('Nenhuma alteração local');
    expect(page.getComponent(FileChangesList).props('files')).toEqual([]);
  });

  it('forwards stage selections to the commit form and locks navigation while an operation is active', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const prepare = vi.spyOn(RepositoryEditApiService.prototype, 'prepare').mockResolvedValue({ success: true, result: null, errors: [], messages: [] });
    const page = render(); await flushPromises();
    page.getComponent(FileChangesList).vm.$emit('move', { operation: 'stage', paths: ['file.txt'] }); await flushPromises();
    expect(prepare).toHaveBeenCalledWith(expect.objectContaining({ operation: 'stage', paths: ['file.txt'] }), expect.any(AbortSignal));
    page.getComponent(RepositoryCommitForm).vm.$emit('busy', true); await flushPromises();
    expect(page.get('.repository-heading button').attributes('disabled')).toBeDefined();
    expect(page.getComponent(FileChangesList).props('disabled')).toBe(true);
    expect(page.findAll('.repository-tabs button').every(button => button.attributes('disabled') !== undefined)).toBe(true);
  });

  it.each([false,true])('keeps the saved commit SHA visible after refresh, including a failed push: %s', async pushSucceeded => {
    vi.spyOn(RepositoryChangesApiService.prototype,'getChanges').mockResolvedValue(changes);
    const page=render();await flushPromises();const form=page.getComponent(RepositoryCommitForm);
    expect(page.find('.saved-commit').exists()).toBe(false);
    form.vm.$emit('changed',{operation:'commit',head:'a'.repeat(40),committed:true,pushAttempted:true,pushSucceeded,warning:pushSucceeded?null:'Push rejected'},'Completed');await flushPromises();
    expect(page.get('.saved-commit code').text()).toBe('a'.repeat(40));
    if(!pushSucceeded)expect(page.get('.edit-warning').text()).toBe('Push rejected');
    form.vm.$emit('changed',{operation:'stage',head:'',committed:false,pushAttempted:false,pushSucceeded:false,warning:null},'');await flushPromises();
    expect(page.get('.saved-commit code').text()).toBe('a'.repeat(40));
    await page.setProps({repositoryId:3});await flushPromises();expect(page.find('.saved-commit').exists()).toBe(false);
  });
  it.each(['success', 'warning', 'api', 'network', 'incomplete', 'aborted'] as const)('refreshes after edits without losing the mounted commit form: %s', async outcome => {
    const pending = deferred<typeof changes>();
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValueOnce(changes).mockReturnValueOnce(pending.promise).mockResolvedValue(changes);
    const page = render(); await flushPromises(); const form = page.getComponent(RepositoryCommitForm);
    const formElement = form.get('form').element;
    await form.get('input:not([type="checkbox"])').setValue('Draft commit message');
    await form.get('textarea').setValue('Draft commit description');
    await form.get('input[type="checkbox"]').setValue(true);
    form.vm.$emit('changed', { operation: 'stage', head: 'sha', committed: false, pushAttempted: false, pushSucceeded: false, warning: outcome === 'warning' ? 'Push failed; commit saved' : null }, 'Completed'); await flushPromises();
    expect(page.get('.repository-heading button').attributes('disabled')).toBeDefined();
    if (outcome === 'aborted') { await page.setProps({ repositoryId: 3 }); await flushPromises(); pending.resolve(changes); }
    else if (outcome === 'api') pending.reject(new ApiError('Refresh failed'));
    else if (outcome === 'network') pending.reject(new Error('private'));
    else pending.resolve(outcome === 'incomplete' ? { ...changes, result: null } : changes);
    await flushPromises(); expect(api).toHaveBeenCalledTimes(outcome === 'aborted' ? 3 : 2);
    if (outcome !== 'aborted') {
      const refreshedForm = page.getComponent(RepositoryCommitForm);
      expect(refreshedForm.get('form').element).toBe(formElement);
      expect(refreshedForm.get<HTMLInputElement>('input:not([type="checkbox"])').element.value).toBe('Draft commit message');
      expect(refreshedForm.get<HTMLTextAreaElement>('textarea').element.value).toBe('Draft commit description');
      expect(refreshedForm.get<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(true);
    }
    if (outcome === 'warning' || outcome === 'api' || outcome === 'network' || outcome === 'incomplete') expect(page.get('.edit-warning').text()).toBeTruthy();
    else if (outcome === 'success') expect(page.text()).toContain('Completed');
    expect(page.get('.repository-heading button').attributes('disabled')).toBeUndefined();
  });

  it.each([new ApiError('Vínculo não encontrado'), new Error('private'), null])('shows list failures and retries: %s', async cause => {
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges');
    if (cause) api.mockRejectedValueOnce(cause); else api.mockResolvedValueOnce({ ...changes, result: null });
    api.mockResolvedValue(changes);
    const page = render(); await flushPromises();
    expect(page.get('[role="alert"]').text()).toBe(cause instanceof ApiError ? cause.message : 'Não foi possível consultar as alterações do repositório.');
    await page.get('.page-error-retry').trigger('click'); await flushPromises();
    expect(page.find('[role="alert"]').exists()).toBe(false);
  });

  it.each([new ApiError('Arquivo mudou'), new Error('private'), null])('preserves selection after a diff error and allows retry: %s', async cause => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff');
    if (cause) api.mockRejectedValueOnce(cause); else api.mockResolvedValueOnce({ ...patch, result: null });
    api.mockResolvedValue(patch);
    const page = render(); await flushPromises(); await select(page);
    expect(page.get('[role="alert"]').text()).toBe(cause instanceof ApiError ? cause.message : 'Não foi possível consultar as alterações do repositório.');
    expect(page.get('.file-diff-heading').text()).toContain('file.txt');
    expect(page.get('.file-diff-heading').text()).toContain('Não preparadas');
    await page.get('.diff-feedback button').trigger('click'); await flushPromises();
    expect(page.find('[role="alert"]').exists()).toBe(false);
    expect(page.findComponent(DiffViewer).exists()).toBe(true);
  });

  it('refreshes partial staging without unmounting the commit draft and blocks concurrent form actions', async () => {
    const lists = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockResolvedValue(patch);
    const refresh = vi.spyOn(useExplorerStore(), 'refreshStatus').mockResolvedValue();
    const page = render(); await flushPromises(); await select(page);
    const form = page.getComponent(RepositoryCommitForm); await form.get('input:not([type="checkbox"])').setValue('Keep draft');
    const editor = page.getComponent(LineStaging); editor.vm.$emit('busy', true); await flushPromises();
    expect(form.props('disabled')).toBe(true); expect(page.getComponent(FileChangesList).props('disabled')).toBe(true);
    editor.vm.$emit('busy', false); await flushPromises(); expect(form.props('disabled')).toBe(false);
    editor.vm.$emit('changed'); await flushPromises();
    expect(lists).toHaveBeenCalledTimes(2); expect(refresh).toHaveBeenCalledTimes(1); expect(form.get<HTMLInputElement>('input:not([type="checkbox"])').element.value).toBe('Keep draft');
    expect(page.text()).toContain('Estado dos arquivos atualizado'); expect(page.findComponent(LineStaging).exists()).toBe(false);
  });

  it.each([
    { untracked: true, operation: 'stage' as const },
    { untracked: false, operation: 'stage' as const },
    { untracked: false, operation: 'unstage' as const },
  ])('integrates a scoped file context menu and its multi-selection (untracked=$untracked, operation=$operation)', async ({ untracked, operation }) => {
    const base = changes.result!.files[0]!;
    const selectedFiles = ['other', 'file.txt'].map(path => ({ ...base, path, indexStatus: untracked ? '.' : 'M', workTreeStatus: untracked ? '?' : 'M', isUntracked: untracked }));
    const lists = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue({ ...changes, result: { ...changes.result!, files: [{ ...base, path: 'unselected' }, ...selectedFiles] } });
    const prepare = vi.spyOn(RepositoryEditApiService.prototype, 'prepare').mockResolvedValue({ success: true, errors: [], messages: [], result: { token: 'review-token', operation, paths: ['file.txt', 'other'], fileCount: 2, head: 'sha', amend: false, published: false, pushDestination: null } });
    const execute = vi.spyOn(RepositoryEditApiService.prototype, 'execute').mockResolvedValue({ success: true, errors: [], messages: ['Moved'], result: { operation, head: 'sha', committed: false, pushAttempted: false, pushSucceeded: false, warning: null } });
    const page = render(); await flushPromises(); const context = { path: 'file.txt', area: operation === 'stage' ? 'working' : 'staged', paths: ['file.txt', 'other'], all: ['file.txt', 'other', 'unselected'], x: 20, y: 40 };
    const form = page.getComponent(RepositoryCommitForm); const formElement = form.get('form').element;
    await form.get('input:not([type="checkbox"])').setValue('Keep menu draft');
    page.getComponent(FileChangesList).vm.$emit('context', context); await flushPromises(); const menu = page.getComponent(LocalFileMenu); expect(menu.props('context')).toEqual(context); expect(menu.props('untracked')).toBe(untracked);
    menu.vm.$emit('busy', true); await flushPromises(); expect(page.getComponent(RepositoryCommitForm).props('disabled')).toBe(true);
    menu.vm.$emit('busy', false); await flushPromises();
    menu.vm.$emit('move', { operation, paths: context.paths }); await flushPromises();
    const request = { repositoryId: 2, workspaceId: 1, operation, paths: ['file.txt', 'other'], subject: '', description: '', amend: false, push: false };
    expect(prepare).toHaveBeenCalledExactlyOnceWith(request, expect.any(AbortSignal));
    expect(execute).toHaveBeenCalledExactlyOnceWith(request, 'review-token', expect.any(AbortSignal));
    expect(lists).toHaveBeenCalledTimes(2);
    expect(page.getComponent(RepositoryCommitForm).get('form').element).toBe(formElement);
    expect(form.get<HTMLInputElement>('input:not([type="checkbox"])').element.value).toBe('Keep menu draft');
    menu.vm.$emit('close'); await flushPromises(); expect(page.findComponent(LocalFileMenu).exists()).toBe(false);
  });

  it('cancels a stale diff when a different file is selected', async () => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const stale = deferred<typeof patch>();
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockReturnValueOnce(stale.promise).mockResolvedValue(patch);
    const page = render(); await flushPromises();
    await select(page);
    expect(page.get('.file-diff-panel[aria-busy="true"]').text()).toContain('Carregando diferenças');
    await select(page, { path: 'other', area: 'staged' });
    expect(api.mock.calls[0]![3]!.aborted).toBe(true);
    stale.resolve({ ...patch, result: { ...patch.result!, patch: '+stale' } }); await flushPromises();
    expect(page.text()).not.toContain('+stale');
  });

  it('uses the selected language in actual HTTP requests and reloads on language change', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(url.includes('GetDiff') ? patch : changes)));
    vi.stubGlobal('fetch', fetchMock); useLanguageStore().setLanguage('es');
    const page = render(); await flushPromises(); await select(page);
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('GetDiff'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
    useLanguageStore().setLanguage('en'); await flushPromises();
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('GetChanges'), expect.objectContaining({ headers: { 'Accept-Language': 'en' } }));
    expect(page.findComponent(DiffViewer).exists()).toBe(false);
  });

  it.each([true, false])('ignores stale list completion after changing repository: success=%s', async success => {
    const stale = deferred<typeof changes>();
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockReturnValueOnce(stale.promise).mockResolvedValue(changes);
    const page = render(); await page.setProps({ workspaceId: 3, repositoryId: 4 }); await flushPromises();
    expect(api.mock.calls[0]![2]!.aborted).toBe(true); expect(api).toHaveBeenLastCalledWith(3, 4, expect.any(AbortSignal));
    if (success) stale.resolve({ ...changes, result: { ...changes.result!, name: 'stale' } }); else stale.reject(new Error('cancelled'));
    await flushPromises(); expect(page.get('h1').text()).toBe('Repo');
  });

  it.each([true, false])('aborts pending diffs when leaving the repository: success=%s', async success => {
    vi.spyOn(RepositoryChangesApiService.prototype, 'getChanges').mockResolvedValue(changes);
    const pending = deferred<typeof patch>();
    const api = vi.spyOn(RepositoryChangesApiService.prototype, 'getDiff').mockReturnValue(pending.promise);
    const page = render(); await flushPromises(); await select(page);
    page.unmount(); wrapper = undefined;
    expect(api.mock.calls[0]![3]!.aborted).toBe(true);
    if (success) pending.resolve(patch); else pending.reject(new Error('cancelled'));
    await flushPromises();
  });
});
