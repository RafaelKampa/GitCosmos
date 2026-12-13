import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import HorizontalScroll from '../../../shared/components/horizontal-scroll/HorizontalScroll.vue';
import RepositoryHistory from './RepositoryHistory.vue';
import DiffViewer from '../diff-viewer/DiffViewer.vue';
import { RepositoryHistoryApiService } from '../../../core/repositories/repository-history-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import CommitContextMenu from '../commit-context-menu/CommitContextMenu.vue';
import HistoryFilters from './HistoryFilters.vue';
import CommitFileMenu from '../commit-file-menu/CommitFileMenu.vue';
import { CommitExplorerApiService } from '../../../core/repositories/commit-explorer-api.service';
import type { CustomResponse } from '../../../shared/models/custom-response.model';
import type { GitCommit, HistoryPage, CommitDetails, CommitDiff } from '../../../core/repositories/models/repository-history.model';

const commit: GitCommit = { sha: 'a'.repeat(40), parents: ['b'.repeat(40)], author: 'Author', email: 'test@example.invalid', authoredAt: '2026-11-22T12:00:00Z', subject: '<script>subject</script>', refs: 'refs/heads/main, tag: refs/tags/v1, refs/remotes/origin/main', message: '<img src=x onerror=alert(1)>\nBody' };
const ok = <T,>(result: T): CustomResponse<T> => ({ success: true, result, errors: [], messages: [] });
const page: HistoryPage = { commits: [commit], snapshot: 's', hasMore: false };
const details: CommitDetails = { commit, files: [{ path: 'new.txt', originalPath: 'old.txt', status: 'R100' }, { path: 'binary.dat', originalPath: null, status: 'A' }] };
const patch: CommitDiff = { path: 'new.txt', area: 'working', kind: 'text', patch: '@@ -1 +1 @@\n-old\n+new' };
function deferred<T>() {
  let resolve!: (value: T) => void; let reject!: (reason: Error) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
let wrapper: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.unstubAllGlobals(); });
function render() { wrapper = mount(RepositoryHistory, { props: { workspaceId: 1, repositoryId: 2 }, global: { stubs: { CommitContextMenu: true } } }); return wrapper; }
function mock() {
  const list = vi.spyOn(RepositoryHistoryApiService.prototype, 'getHistory').mockResolvedValue(ok(page));
  const detail = vi.spyOn(RepositoryHistoryApiService.prototype, 'getCommit').mockResolvedValue(ok(details));
  const diff = vi.spyOn(RepositoryHistoryApiService.prototype, 'getDiff').mockResolvedValue(ok(patch));
  return { list, detail, diff };
}
it('locates HEAD, filters the active branch and reloads when the configured order changes',async()=>{
 const api=mock(),view=render();await flushPromises();
 const controls=view.findAll('.history-view-controls button');
 await controls[0]!.trigger('click');expect(api.detail).not.toHaveBeenCalled();
 await controls[1]!.trigger('click');expect(api.list).toHaveBeenCalledTimes(1);
 const repo={id:2,name:'Repo',localPath:'C:/repo',workspaceIds:[1],state:'clean' as const,status:null,error:null};
 useExplorerStore().index.repositories=[repo];await controls[1]!.trigger('click');expect(api.list).toHaveBeenCalledTimes(1);
 useExplorerStore().index.repositories=[{...repo,status:{branch:'main',isDetached:false,hasCommits:true,changedFiles:0,added:0,modified:0,deleted:0,renamed:0,untracked:0,conflicted:0,staged:0,unstaged:0}}];
 api.list.mockResolvedValue(ok({...page,commits:[{...commit,refs:'HEAD -> refs/heads/main'}]}));
 await controls[1]!.trigger('click');await flushPromises();
 expect(view.getComponent(HistoryFilters).props('branch')).toBe('main');
 expect(api.list).toHaveBeenLastCalledWith(1,2,0,null,expect.any(AbortSignal),{branch:'main',search:''});
 await controls[0]!.trigger('click');await flushPromises();expect(view.get('.history-row.selected').attributes('data-sha')).toBe(commit.sha);
 const calls=api.list.mock.calls.length;useApplicationSettings().set('historyOrder','date',{repositoryId:2});await flushPromises();expect(api.list).toHaveBeenCalledTimes(calls+1);
});
it('collapses merge lanes and toggles details, tags and stashes without changing Git history',async()=>{
 const api=mock(),merge={...commit,sha:'merge',parents:['main','side']},stash={...commit,sha:'stash',refs:'stash@{0}',stashReference:'stash@{0}'};
 api.list.mockResolvedValue(ok({...page,commits:[merge,{...commit,sha:'side',refs:'',parents:['root']},{...commit,sha:'main',parents:['root']},{...commit,sha:'root',refs:'',parents:[]},stash]}));
 const view=render();await flushPromises();await view.findAll('.history-view-controls button')[2]!.trigger('click');expect(view.get('.merge-toggle').attributes('aria-expanded')).toBe('false');
 const boxes=view.findAll('.history-view-controls input');
 const detailsPanel=view.get<HTMLElement>('.commit-details');
 expect(detailsPanel.element.style.display).not.toBe('none');
 await boxes[0]!.setValue(true);
 expect((boxes[0]!.element as HTMLInputElement).checked).toBe(true);
 expect(detailsPanel.element.style.display).toBe('none');
 await boxes[0]!.setValue(false);
 expect((boxes[0]!.element as HTMLInputElement).checked).toBe(false);
 expect(detailsPanel.element.style.display).not.toBe('none');
 await boxes[1]!.setValue(true);expect(view.find('.tag').exists()).toBe(false);await boxes[1]!.setValue(false);
 await view.get('[data-sha="stash"]').trigger('dblclick');await flushPromises();expect(view.getComponent(CommitContextMenu).props('apply')).toBe(true);view.getComponent(CommitContextMenu).vm.$emit('close');await flushPromises();
 await boxes[2]!.setValue(true);expect(view.find('[data-sha="stash"]').exists()).toBe(false);await boxes[2]!.setValue(false);expect(view.find('[data-sha="stash"]').exists()).toBe(true);
 await view.get('[data-sha="merge"]').trigger('dblclick');expect(view.findComponent(CommitContextMenu).exists()).toBe(false);expect(api.list).toHaveBeenCalledTimes(1);
});
it('retries a failed first page from the list retry control',async()=>{
 const api=mock();api.list.mockRejectedValueOnce(new ApiError('Unavailable'));const view=render();await flushPromises();
 await view.get('.history-list .history-retry').trigger('click');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(false);expect(view.find('.history-row').exists()).toBe(true);
});
it('inspects a workspace commit directly without requesting or drawing another history graph',async()=>{
  const api=mock();wrapper=mount(RepositoryHistory,{props:{workspaceId:5,repositoryId:2,inspectSha:commit.sha},global:{stubs:{CommitContextMenu:true}}});const view=wrapper;await flushPromises();
  expect(api.detail).toHaveBeenCalledWith(5,2,commit.sha,expect.any(AbortSignal));expect(api.list).not.toHaveBeenCalled();expect(view.findComponent(HistoryFilters).exists()).toBe(false);expect(view.find('.history-list').exists()).toBe(false);expect(view.findAll('.commit-detail-tabs button')).toHaveLength(3);
  await view.setProps({inspectSha:'c'.repeat(40)});await flushPromises();expect(api.detail).toHaveBeenLastCalledWith(5,2,'c'.repeat(40),expect.any(AbortSignal));
  useExplorerPreferences().resourceVersions[2]=1;await flushPromises();expect(api.list).not.toHaveBeenCalled();
  useExplorerStore().localVersions[2]=1;useExplorerPreferences().historyNavigation[2]={branch:'main',sha:commit.sha,revision:1};useExplorerPreferences().stashVersions[2]=1;await flushPromises();expect(api.list).not.toHaveBeenCalled();expect(view.find('.commit-details').exists()).toBe(true);
});
it('selects the target commit before opening its menu by mouse or keyboard and starts stash apply on double-click', async () => { mock(); const view = render(); await flushPromises(); const row = view.get('.history-row'); await row.trigger('keydown', { key: 'Enter' }); expect(view.findComponent(CommitContextMenu).exists()).toBe(false); await row.trigger('contextmenu', { clientX: 10, clientY: 20 }); await flushPromises(); expect(view.getComponent(CommitContextMenu).props()).toMatchObject({ commit, repositoryId: 2, workspaceId: 1, apply: false, x: 10, y: 20 }); expect(view.get('.history-row').classes()).toContain('selected'); view.getComponent(CommitContextMenu).vm.$emit('close'); await flushPromises(); await row.trigger('keydown', { key: 'ContextMenu' }); expect(view.findComponent(CommitContextMenu).exists()).toBe(true); });
it('keeps the selected commit and explicit filters after a local filesystem notification', async () => {
  const api = mock(); const view = render(); await flushPromises(); useExplorerStore().localVersions[2] = 1; await flushPromises(); await view.get('.commit-choice').trigger('click'); await flushPromises(); useExplorerStore().localVersions[2] = 2; await flushPromises(); expect(api.list).toHaveBeenCalledTimes(3); expect(view.get('.history-row.selected').attributes('data-sha')).toBe(commit.sha); expect(useExplorerPreferences().historyFilters[2]).toBeUndefined(); expect(view.find('.history-toolbar').exists()).toBe(false);
});
it('offers a retry only after a history error without restoring the removed refresh toolbar', async () => {
  const api = mock(); api.list.mockRejectedValueOnce(new ApiError('History unavailable')); const view = render(); await flushPromises(); expect(view.get('[role=alert]').text()).toBe('History unavailable'); await view.get('.history-retry').trigger('click'); await flushPromises(); expect(api.list).toHaveBeenCalledTimes(2); expect(view.find('.history-retry').exists()).toBe(false); expect(view.find('.history-toolbar').exists()).toBe(false);
});

it('focuses a stash in the graph and reuses commit details and file accordions without opening a dialog', async () => {
  const api = mock(); const stash = { ...commit, sha: 'c'.repeat(40), refs: 'stash@{1}', stashReference: 'stash@{1}', subject: 'Saved changes', parents: [commit.sha] };
  api.list.mockResolvedValue(ok({ ...page, commits: [stash, commit] })); api.detail.mockResolvedValue(ok({ ...details, commit: stash, files: [{ path: 'new.vue', originalPath: null, status: 'A', sourceSha: 'd'.repeat(40) }] }));
  const view = render(); await flushPromises(); const prefs = useExplorerPreferences(); prefs.historyNavigation[2] = { branch: '', sha: stash.sha, revision: 1, stash: true }; await flushPromises();
  expect(view.get('.history-row.selected').attributes('data-sha')).toBe(stash.sha); expect(view.get('.stash').text()).toBe('stash@{1}'); expect(view.get('.history-row .commit-graph circle').attributes('r')).toBe('3'); expect(view.find('.history-row .merge-toggle').exists()).toBe(false);
  expect(api.detail).toHaveBeenLastCalledWith(1, 2, stash.sha, expect.any(AbortSignal)); expect(view.get('.commit-subject').text()).toBe('Saved changes'); expect(view.find('[role=dialog]').exists()).toBe(false);
  await view.get('.commit-file-toggle').trigger('click'); await flushPromises(); expect(api.diff).toHaveBeenLastCalledWith(1, 2, stash.sha, 'new.vue', expect.any(AbortSignal));
  const calls = api.list.mock.calls.length; prefs.stashVersions[2] = 1; await flushPromises(); expect(api.list).toHaveBeenCalledTimes(calls + 1); expect(prefs.historyFilters[2]).toBeUndefined();
});

it('keeps the workspace file separator usable in Changes and File Tree with an independent workspace details height', async () => {
  const api = mock();
  vi.spyOn(CommitExplorerApiService.prototype, 'tree').mockResolvedValue(ok([{ path: 'new.txt', mode: '100644', sha: commit.sha }]));
  vi.spyOn(CommitExplorerApiService.prototype, 'file').mockResolvedValue(ok({ path: 'new.txt', kind: 'text', text: 'snapshot code', base64: '', fullPath: 'C:/repo/new.txt' }));
  wrapper = mount(RepositoryHistory, { props: { workspaceId: 5, repositoryId: 2, inspectSha: commit.sha }, global: { stubs: { CommitContextMenu: true } } });
  const view = wrapper; await flushPromises();
  expect(view.findAll('.history-workbench > .resize-handle')).toHaveLength(1);
  await view.get('.history-workbench > .resize-handle').trigger('keydown',{key:'End'});
  expect(view.get('.commit-details').attributes('style')).toContain('height: 2400px');
  await view.findAll('.commit-detail-tabs button')[1]!.trigger('click'); await flushPromises();
  expect(api.diff).toHaveBeenLastCalledWith(5, 2, commit.sha, 'new.txt', expect.any(AbortSignal));
  expect(view.getComponent(DiffViewer).props('diff')).toEqual(patch);
  const browser = view.get('.commit-file-browser');
  expect([...browser.element.children].map(child => child.className)).toEqual([
    'commit-snapshot-tree', expect.stringContaining('commit-tree-resize'), 'commit-snapshot-content'
  ]);
  await view.get('.commit-tree-resize').trigger('keydown', { key: 'End' });
  expect(browser.attributes('style')).toContain('--commit-tree-width: 70%');
  await view.findAll('.commit-detail-tabs button')[2]!.trigger('click'); await flushPromises();
  expect(view.get('.snapshot-code').text()).toBe('snapshot code');
  await view.get('.commit-tree-resize').trigger('keydown', { key: 'Home' });
  expect(view.get('.commit-file-browser').attributes('style')).toContain('--commit-tree-width: 15%');
  expect(view.findAll('.history-workbench > .resize-handle')).toHaveLength(1);
  expect(api.list).not.toHaveBeenCalled();
});

it('offers Commit, Changes and File Tree for the selected commit and can reveal a changed file in its complete tree', async () => {
  const api = mock();
  const tree = vi.spyOn(CommitExplorerApiService.prototype, 'tree').mockResolvedValue(ok([{ path: 'new.txt', mode: '100644', sha: commit.sha }, { path: 'unchanged.txt', mode: '100644', sha: commit.sha }]));
  vi.spyOn(CommitExplorerApiService.prototype, 'file').mockResolvedValue(ok({ path: 'new.txt', kind: 'text', text: 'snapshot code', base64: '', fullPath: 'C:/repo/new.txt' }));
  const view = render(); await flushPromises(); await view.get('.commit-choice').trigger('click'); await flushPromises();
  expect(view.findAll('.commit-detail-tabs button').map(button => button.text())).toEqual(['Commit', 'Changes', 'File Tree']);
  expect(view.find('.commit-large-avatar').exists()).toBe(true);
  await view.findAll('.commit-detail-tabs button')[1]!.trigger('click'); await flushPromises();
  expect(view.findAll('.commit-tree-select')).toHaveLength(2); expect(tree).not.toHaveBeenCalled();
  view.findAllComponents(CommitFileMenu)[0]!.vm.$emit('showTree', 'new.txt'); await flushPromises();
  expect(view.get('.commit-detail-tabs button[aria-pressed="true"]').text()).toBe('File Tree');
  expect(view.get('[data-path="unchanged.txt"]').text()).toContain('unchanged.txt');
  expect(view.get('.snapshot-code').text()).toBe('snapshot code'); expect(api.list).toHaveBeenCalledTimes(1);
  await view.findAll('.commit-detail-tabs button')[0]!.trigger('click'); expect(view.find('.commit-message').exists()).toBe(true);
});

it('resizes the graph and commit details without changing selected commits or loading history again', async () => {
  const api = mock(); const view = render(); await flushPromises();
  const handles = view.findAll('.history-workbench > .resize-handle');
  expect(handles).toHaveLength(2);
  await handles[0]!.trigger('keydown', { key: 'End' });
  expect(view.get('.history-list').attributes('style')).toContain('height: 2000px');
  await handles[1]!.trigger('keydown', { key: 'End' });
  expect(view.get('.commit-details').attributes('style')).toContain('height: 2400px');
  expect(api.list).toHaveBeenCalledTimes(1);
});

it('moves selection to a branch tip while retaining all commits and any explicitly applied filters', async () => {
  const api = mock(); const other = { ...commit, sha: 'b'.repeat(40), parents: [] };
  api.list.mockResolvedValueOnce(ok({ ...page, commits: [other, commit] }));
  useExplorerPreferences().historyNavigation[2] = { branch: 'main', sha: commit.sha, revision: 1 };
  const view = render(); await flushPromises();
  expect(api.list).toHaveBeenLastCalledWith(1, 2, 0, null, expect.any(AbortSignal));
  expect(view.findAll('.commit-choice')).toHaveLength(2); expect(view.get('.history-row.selected').attributes('data-sha')).toBe(commit.sha);
  expect(view.getComponent(HistoryFilters).props()).toMatchObject({ branch: '', search: '' }); expect(view.text()).toContain('Todos os commits');
  useExplorerPreferences().historyNavigation[2] = { branch: 'other', sha: other.sha, revision: 2 }; await flushPromises();
  expect(api.list).toHaveBeenCalledTimes(1); expect(view.get('.history-row.selected').attributes('data-sha')).toBe(other.sha);
  view.getComponent(HistoryFilters).vm.$emit('apply', { branch: 'main', search: 'fix' }); await flushPromises();
  expect(api.list).toHaveBeenLastCalledWith(1, 2, 0, null, expect.any(AbortSignal), { branch: 'main', search: 'fix' });
  const calls = api.list.mock.calls.length; useExplorerPreferences().historyNavigation[2] = { branch: 'other', sha: commit.sha, revision: 3 }; await flushPromises();
  expect(api.list).toHaveBeenCalledTimes(calls); expect(view.getComponent(HistoryFilters).props()).toMatchObject({ branch: 'main', search: 'fix' });
  useLanguageStore().setLanguage('en'); await flushPromises(); expect(view.getComponent(HistoryFilters).props('search')).toBe('fix');
  view.getComponent(HistoryFilters).vm.$emit('apply', { branch: '', search: '' }); await flushPromises(); expect(view.find('.commit-sha').exists()).toBe(false);
});
it('loads additional unfiltered pages to reveal a branch tip without removing newer commits', async () => {
  const api = mock(); const other = { ...commit, sha: 'b'.repeat(40), parents: [] };
  api.list.mockResolvedValueOnce(ok({ ...page, commits: [other], hasMore: true })).mockResolvedValueOnce(ok(page));
  useExplorerPreferences().historyNavigation[2] = { branch: 'feature', sha: commit.sha, revision: 1 };
  const view = render(); await flushPromises(); expect(api.list).toHaveBeenLastCalledWith(1, 2, 1, 's', expect.any(AbortSignal));
  expect(view.findAll('.commit-choice')).toHaveLength(2); expect(view.get('.history-row.selected').attributes('data-sha')).toBe(commit.sha);
});
it('preserves filters when a tip is outside their results and ignores invalid navigation identifiers', async () => {
  const api = mock(); const other = { ...commit, sha: 'b'.repeat(40), parents: [] };
  api.list.mockResolvedValue(ok({ ...page, commits: [other] }));
  useExplorerPreferences().historyFilters[2] = { branch: 'other', search: '' }; useExplorerPreferences().historyNavigation[2] = { branch: 'main', sha: commit.sha, revision: 1 };
  const view = render(); await flushPromises(); expect(view.text()).toContain('filtros foram preservados'); expect(view.getComponent(HistoryFilters).props('branch')).toBe('other');
  const calls = api.detail.mock.calls.length; useExplorerPreferences().historyNavigation[2] = { branch: 'bad', sha: 'invalid', revision: 2 }; await flushPromises(); expect(api.detail).toHaveBeenCalledTimes(calls);
});
it('reveals a branch tip inside a folded merge without reloading or changing the filter', async () => {
  const api = mock(); const merge = { ...commit, sha: 'c'.repeat(40), parents: [commit.sha, 'b'.repeat(40)] };
  api.list.mockResolvedValue(ok({ ...page, commits: [merge, { ...commit, sha: 'b'.repeat(40), refs: '', parents: ['d'.repeat(40)] }, { ...commit, refs: '', parents: ['d'.repeat(40)] }, { ...commit, sha: 'd'.repeat(40), refs: '', parents: [] }] }));
  const view = render(); await flushPromises(); await view.get('.merge-toggle').trigger('click'); await flushPromises(); expect(view.findAll('.commit-choice')).toHaveLength(3);
  useExplorerPreferences().historyNavigation[2] = { branch: 'feature', sha: 'b'.repeat(40), revision: 1 }; await flushPromises();
  expect(view.findAll('.commit-choice')).toHaveLength(4); expect(view.get('.history-row.selected').attributes('data-sha')).toBe('b'.repeat(40)); expect(api.list).toHaveBeenCalledTimes(1);
});
it('waits for a pending list before focusing and cancels an obsolete selection when another commit is chosen', async () => {
  const api = mock(); const listing = deferred<CustomResponse<HistoryPage>>(); const selecting = deferred<CustomResponse<CommitDetails>>();
  api.list.mockReturnValueOnce(listing.promise); api.detail.mockReturnValueOnce(selecting.promise);
  const view = render(); await flushPromises(); useExplorerPreferences().historyNavigation[2] = { branch: 'main', sha: commit.sha, revision: 1 }; await flushPromises();
  listing.resolve(ok({ ...page, commits: [commit, { ...commit, sha: 'b'.repeat(40) }] })); await flushPromises();
  await view.findAll('.commit-choice')[1]!.trigger('click'); await flushPromises();
  selecting.resolve(ok(details)); await flushPromises(); expect(view.get('.history-row.selected').attributes('data-sha')).toBe('b'.repeat(40));
});
it('cancels obsolete history searches and leaves no selected commit for empty results', async () => {
  const api = mock(); const pending = deferred<CustomResponse<HistoryPage>>(); api.list.mockReturnValueOnce(pending.promise).mockResolvedValue(ok({ ...page, commits: [] }));
  const view = render(); await flushPromises();
  view.getComponent(HistoryFilters).vm.$emit('apply', { branch: '', search: 'missing' }); await flushPromises();
  expect(api.list.mock.calls[0]![4]!.aborted).toBe(true);
  pending.resolve(ok(page)); await flushPromises(); expect(view.findAll('.commit-choice')).toHaveLength(0); expect(api.detail).not.toHaveBeenCalled();
  await view.setProps({ repositoryId: 3, workspaceId: 0 }); await flushPromises();
  expect(view.getComponent(HistoryFilters).props()).toMatchObject({ branch: '', search: '' });
});

it('loads pages, preserves graph edges, displays commit details and selects committed file diffs safely', async () => {
  const api = mock(); const pending = deferred<CustomResponse<HistoryPage>>();
  api.list.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(ok({ ...page, commits: [{ ...commit, sha: 'b'.repeat(40), parents: [], refs: '' }] }));
  const view = render(); await nextTick();
  expect(view.get('[role="status"]').text()).toBe('Consultando histórico…');
  expect(view.text()).not.toContain('Nenhum commit disponível');
  expect(view.find('.history-refresh').exists()).toBe(false); expect(view.text()).not.toContain('Histórico local de todas as referências.');
  expect(api.list).toHaveBeenCalledWith(1, 2, 0, null, expect.any(AbortSignal));
  pending.resolve(ok({ ...page, hasMore: true })); await flushPromises();
  expect(view.get('.reference-pill.remote').text()).toBe('origin/main');
  expect(view.get('.reference-pill.remote').attributes('title')).toContain('refs/remotes/origin/main');
  expect(view.get('.commit-author').text()).toContain('Author');
  expect(view.get('.commit-short-sha').text()).toBe('aaaaaaaa');
  expect(view.get('time').text()).toContain('2026');
  expect(view.find('script').exists()).toBe(false);
  await view.get('.history-more').trigger('click'); await flushPromises();
  expect(api.list).toHaveBeenLastCalledWith(1, 2, 1, 's', expect.any(AbortSignal));
  expect(view.findAll('.commit-choice')).toHaveLength(2); expect(view.findAll('svg path').length).toBeGreaterThan(0);
  const detailsPending = deferred<CustomResponse<CommitDetails>>(); api.detail.mockReturnValueOnce(detailsPending.promise);
  await view.get('.commit-choice').trigger('click'); expect(view.get('.commit-details [role="status"]').text()).toContain('histórico');
  detailsPending.resolve(ok(details)); await flushPromises();
  expect(view.get('.commit-message').text()).toContain('<img'); expect(view.find('.commit-message img').exists()).toBe(false);
  expect(view.get('.commit-comparison').text()).toContain('primeiro pai');
  expect(view.get('.commit-sha').text()).toBe(commit.sha);
  expect(view.get('.commit-files').text()).toContain('old.txt →');
  const diffPending = deferred<CustomResponse<CommitDiff>>(); api.diff.mockReturnValueOnce(diffPending.promise);
  await view.get('.commit-files .commit-file-toggle').trigger('click'); expect(view.get('.commit-details [role="status"]').text()).toContain('diferenças');
  diffPending.resolve(ok(patch)); await flushPromises();
  expect(api.diff).toHaveBeenLastCalledWith(1, 2, commit.sha, 'new.txt', expect.any(AbortSignal));
  expect(view.getComponent(DiffViewer).props('diff')).toEqual(patch);
  useExplorerPreferences().resourceVersions[2] = (useExplorerPreferences().resourceVersions[2] ?? 0) + 1; await flushPromises();
  expect(view.find('.commit-sha').exists()).toBe(false);
});

it('shows empty repositories, root comparisons and commits without changed files', async () => {
  const api = mock(); api.list.mockResolvedValueOnce(ok({ ...page, commits: [] }));
  api.detail.mockResolvedValueOnce(ok({ commit: { ...commit, parents: [] }, files: [] }));
  const view = render(); await flushPromises(); expect(view.text()).toContain('Nenhum commit');
  useExplorerPreferences().resourceVersions[2] = (useExplorerPreferences().resourceVersions[2] ?? 0) + 1; await flushPromises();
  await view.get('.commit-choice').trigger('click'); await flushPromises();
  expect(view.text()).toContain('árvore vazia'); expect(view.text()).toContain('Nenhum arquivo alterado');
});

it.each(['list', 'detail', 'diff'] as const)('handles API, network and incomplete responses and retry for %s', async target => {
  const api = mock();
  const method = target === 'list' ? api.list : target === 'detail' ? api.detail : api.diff;
  method.mockRejectedValueOnce(new ApiError('Localized failure'));
  method.mockRejectedValueOnce(new Error('private'));
  method.mockResolvedValueOnce({ success: true, result: null, errors: [], messages: [] });
  const view = render(); await flushPromises();
  if (target !== 'list') { await view.get('.commit-choice').trigger('click'); await flushPromises(); }
  if (target === 'diff') { await view.get('.commit-files .commit-file-toggle').trigger('click'); await flushPromises(); }
  const retry = target === 'list' ? '.history-retry' : target === 'detail' ? '.commit-retry' : '.commit-diff-retry';
  expect(view.get('[role="alert"]').text()).toBe('Localized failure');
  for (let attempt = 0; attempt < 3; attempt++) {
    await view.get(retry).trigger('click'); await flushPromises();
    if (attempt < 2) expect(view.get('[role="alert"]').text()).toBe('Não foi possível consultar o histórico do repositório.');
  }
  expect(view.find('[role="alert"]').exists()).toBe(false);
});

it('keeps loaded commits when loading another page fails and blocks duplicate requests', async () => {
  const api = mock(); const pending = deferred<CustomResponse<HistoryPage>>();
  api.list.mockResolvedValueOnce(ok({ ...page, hasMore: true })).mockReturnValueOnce(pending.promise);
  const view = render(); await flushPromises();
  const button = view.get('.history-more').element;
  button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  button.dispatchEvent(new MouseEvent('click', { bubbles: true })); await flushPromises();
  expect(api.list).toHaveBeenCalledTimes(2);
  pending.reject(new ApiError('References changed')); await flushPromises();
  expect(view.findAll('.commit-choice')).toHaveLength(1);
  expect(view.get('[role="alert"]').text()).toBe('References changed');
  useExplorerPreferences().resourceVersions[2] = (useExplorerPreferences().resourceVersions[2] ?? 0) + 1; await flushPromises();
  expect(api.list).toHaveBeenLastCalledWith(1, 2, 0, null, expect.any(AbortSignal));
});

it.each([true, false])('aborts stale history on context changes and ignores late completion (success=%s)', async success => {
  const api = mock(); const pending = deferred<CustomResponse<HistoryPage>>();
  api.list.mockReturnValueOnce(pending.promise).mockResolvedValue(ok({ ...page, commits: [] }));
  const view = render(); await view.setProps({ workspaceId: 0, repositoryId: 3 }); await flushPromises();
  expect(api.list.mock.calls[0]![4]!.aborted).toBe(true);
  if (success) pending.resolve(ok(page)); else pending.reject(new Error('cancelled'));
  await flushPromises(); expect(view.find('.commit-choice').exists()).toBe(false);
});

it.each(['list', 'detail', 'diff'] as const)('aborts %s on unmount and ignores late success and failure', async target => {
  for (const success of [true, false]) {
    const api = mock(); const pending = deferred<CustomResponse<HistoryPage & CommitDetails & CommitDiff>>();
    const method = target === 'list' ? api.list : target === 'detail' ? api.detail : api.diff;
    // The pending response deliberately outlives this component; its shape is never consumed.
    method.mockReturnValueOnce(pending.promise);
    const view = render(); await flushPromises();
    if (target !== 'list') { await view.get('.commit-choice').trigger('click'); await flushPromises(); }
    if (target === 'diff') { await view.get('.commit-files .commit-file-toggle').trigger('click'); await flushPromises(); }
    const call = method.mock.calls[0]!;
    view.unmount(); wrapper = undefined;
    expect((call[call.length - 1] as AbortSignal).aborted).toBe(true);
    if (success) pending.resolve(ok({ ...page, ...details, ...patch })); else pending.reject(new Error('cancelled'));
    await flushPromises();
    vi.restoreAllMocks();
  }
});

it('aborts previous commit and file selections and ignores their late responses', async () => {
  const api = mock(); const pending = deferred<CustomResponse<CommitDetails>>();
  api.detail.mockReturnValueOnce(pending.promise);
  const view = render(); await flushPromises();
  await view.get('.commit-choice').trigger('click'); await view.get('.commit-choice').trigger('click'); await flushPromises();
  expect(api.detail.mock.calls[0]![3]!.aborted).toBe(true);
  pending.resolve(ok({ ...details, files: [] })); await flushPromises();
  expect(view.findAll('.commit-files .commit-file-toggle')).toHaveLength(2);
  const pendingDiff = deferred<CustomResponse<CommitDiff>>(); api.diff.mockReturnValueOnce(pendingDiff.promise);
  await view.get('.commit-files .commit-file-toggle').trigger('click');
  await view.findAll('.commit-files .commit-file-toggle')[1]!.trigger('click'); await flushPromises();
  expect(api.diff.mock.calls[0]![4]!.aborted).toBe(true);
  pendingDiff.resolve(ok({ ...patch, kind: 'binary' })); await flushPromises();
  expect(view.getComponent(DiffViewer).props('diff').kind).toBe('text');
});

it('uses the current language through HTTP and reloads history after a language change', async () => {
  const fetchMock = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(ok(url.includes('GetHistory') ? page : url.includes('GetCommit') ? details : patch))));
  vi.stubGlobal('fetch', fetchMock);
  useLanguageStore().setLanguage('es'); const view = render(); await flushPromises();
  await view.get('.commit-choice').trigger('click'); await flushPromises();
  await view.get('.commit-files .commit-file-toggle').trigger('click'); await flushPromises();
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('GetDiff'), expect.objectContaining({ headers: { 'Accept-Language': 'es' } }));
  useLanguageStore().setLanguage('en'); await flushPromises();
  expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('GetHistory'), expect.objectContaining({ headers: { 'Accept-Language': 'en' } }));
  expect(view.findComponent(DiffViewer).exists()).toBe(false);
});

it('opens the diff immediately below its file and allows only one expanded file', async () => {
  const api = mock(); const view = render(); await flushPromises();
  await view.get('.commit-choice').trigger('click'); await flushPromises();
  const toggles = view.findAll('.commit-file-toggle');
  expect(toggles.every(toggle => toggle.attributes('aria-expanded') === 'false')).toBe(true);
  await toggles[0]!.trigger('click'); await flushPromises();
  expect(toggles[0]!.attributes('aria-expanded')).toBe('true');
  expect(view.findAll('.commit-file-diff')).toHaveLength(1);
  const firstRow = toggles[0]!.element.closest('.commit-file-row');
  expect(firstRow?.querySelector('.file-options')).not.toBeNull();
  expect(view.get('.commit-file-diff').element.previousElementSibling).toBe(firstRow);
  expect(view.get('.commit-file-diff').element.parentElement).toBe(firstRow!.parentElement);
  expect(view.get('.commit-file-diff').attributes('id')).toBe(toggles[0]!.attributes('aria-controls'));
  expect(view.get('.commit-file-diff').attributes('aria-labelledby')).toBe(toggles[0]!.attributes('id'));
  await toggles[1]!.trigger('click'); await flushPromises();
  expect(toggles[0]!.attributes('aria-expanded')).toBe('false');
  expect(toggles[1]!.attributes('aria-expanded')).toBe('true');
  expect(view.findAll('.commit-file-diff')).toHaveLength(1);
  const secondRow = toggles[1]!.element.closest('.commit-file-row');
  expect(view.get('.commit-file-diff').element.previousElementSibling).toBe(secondRow);
  expect(view.get('.commit-file-diff').attributes('aria-labelledby')).toBe(toggles[1]!.attributes('id'));
  await toggles[1]!.trigger('click'); await flushPromises();
  expect(view.find('.commit-file-diff').exists()).toBe(false);
  expect(api.diff).toHaveBeenCalledTimes(2);
  await toggles[0]!.trigger('click'); await flushPromises();
  expect(api.diff).toHaveBeenCalledTimes(3);
});

it('uses green plus, red minus and yellow modified badges in committed file accordions', async () => {
  const api = mock();
  api.detail.mockResolvedValue(ok({ ...details, files: [
    { path: 'added.txt', originalPath: null, status: 'A' },
    { path: 'removed.txt', originalPath: null, status: 'D' },
    { path: 'modified.txt', originalPath: null, status: 'M' },
  ] }));
  const view = render(); await flushPromises(); await view.get('.commit-choice').trigger('click'); await flushPromises();
  expect(view.get('.commit-files .file-status.added').text()).toBe('+');
  expect(view.get('.commit-files .file-status.deleted').text()).toBe('−');
  expect(view.get('.commit-files .file-status.modified').text()).toBe('M');
});

it.each([true, false])('cancels a pending diff when closing its accordion and ignores late completion (success=%s)', async success => {
  const api = mock(); const pending = deferred<CustomResponse<CommitDiff>>(); api.diff.mockReturnValueOnce(pending.promise);
  const view = render(); await flushPromises(); await view.get('.commit-choice').trigger('click'); await flushPromises();
  const toggle = view.get('.commit-file-toggle');
  await toggle.trigger('click');
  expect(view.get('.commit-file-diff').attributes('aria-busy')).toBe('true');
  await toggle.trigger('click');
  expect(api.diff.mock.calls[0]![4]!.aborted).toBe(true);
  if (success) pending.resolve(ok(patch)); else pending.reject(new Error('cancelled'));
  await flushPromises();
  expect(view.find('.commit-file-diff').exists()).toBe(false);
  expect(view.findComponent(DiffViewer).exists()).toBe(false);
  expect(view.find('[role="alert"]').exists()).toBe(false);
});

it('places references below the subject and renders round merge controls with colored lanes', async () => {
  const api = mock();
  const merge = { ...commit, sha: 'merge', subject: 'Merge feature', parents: ['main', 'side'] };
  api.list.mockResolvedValue(ok({ ...page, commits: [merge, { ...commit, sha: 'side', refs: '', parents: ['root'] }, { ...commit, sha: 'main', refs: '', parents: ['root'] }, { ...commit, sha: 'root', refs: '', parents: [] }] }));
  const view = render(); await flushPromises();
  const summary = view.get('.commit-summary');
  const strips = summary.findAllComponents(HorizontalScroll);
  expect(strips).toHaveLength(2);
  expect(strips[0]!.find('.commit-choice').exists()).toBe(true);
  expect(strips[1]!.find('.reference-pill').exists()).toBe(true);
  const svg = view.get('svg.commit-graph');
  expect(svg.attributes('viewBox')).toBeUndefined();
  expect(svg.attributes('preserveAspectRatio')).toBeUndefined();
  expect(svg.attributes('height')).toBe('56');
  expect(svg.get('circle').attributes('r')).toBe('7');
  expect(svg.findAll('path')[0]!.attributes('stroke')).not.toBe(svg.findAll('path')[1]!.attributes('stroke'));
  expect(view.findAll('svg.commit-graph')[1]!.get('circle').attributes('fill')).toBe(view.findAll('svg.commit-graph')[1]!.get('circle').attributes('stroke'));
  const toggle = view.get('.merge-toggle');
  expect(toggle.attributes('aria-expanded')).toBe('true');
  await view.findAll('.commit-choice')[1]!.trigger('click'); await flushPromises();
  await toggle.trigger('click'); await flushPromises();
  expect(toggle.attributes('aria-expanded')).toBe('false');
  expect(view.findAll('.commit-choice')).toHaveLength(3);
  expect(api.detail).toHaveBeenLastCalledWith(1, 2, 'merge', expect.any(AbortSignal));
  await toggle.trigger('click'); await flushPromises();
  expect(view.findAll('.commit-choice')).toHaveLength(4);
  expect(toggle.attributes('aria-expanded')).toBe('true');
  await toggle.trigger('click'); await flushPromises();
  useExplorerPreferences().resourceVersions[2] = (useExplorerPreferences().resourceVersions[2] ?? 0) + 1; await flushPromises();
  expect(view.get('.merge-toggle').attributes('aria-expanded')).toBe('true');
  expect(view.findAll('.commit-choice')).toHaveLength(4);
});

it('applies existing merge folds to newly loaded pages without additional Git queries', async () => {
  const api = mock();
  const merge = { ...commit, sha: 'merge', parents: ['main', 'side'] };
  api.list.mockResolvedValueOnce(ok({ ...page, hasMore: true, commits: [merge] }))
    .mockResolvedValueOnce(ok({ ...page, commits: [{ ...commit, sha: 'side', parents: ['root'] }, { ...commit, sha: 'main', parents: ['root'] }, { ...commit, sha: 'root', parents: [] }] }));
  const view = render(); await flushPromises();
  await view.get('.merge-toggle').trigger('click');
  await view.get('.history-more').trigger('click'); await flushPromises();
  expect(view.findAll('.commit-choice')).toHaveLength(3);
  expect(api.list).toHaveBeenCalledTimes(2); expect(api.detail).not.toHaveBeenCalled();
  await view.get('.merge-toggle').trigger('click'); await flushPromises();
  expect(view.findAll('.commit-choice')).toHaveLength(4);
});
