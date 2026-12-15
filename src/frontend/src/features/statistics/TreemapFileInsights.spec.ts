import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Insights from './TreemapFileInsights.vue';
import {CommitExplorerApiService} from '../../core/repositories/commit-explorer-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {ApiError} from '../../core/api/api-error';
import type {GitCommit} from '../../core/repositories/models/repository-history.model';
const sha='a'.repeat(40);const commit:GitCommit={sha,parents:[],author:'User',email:'user@example.com',authoredAt:'2026-01-01T00:00:00Z',subject:'Change',refs:'',message:'Change'};
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{page?.unmount();page=undefined;vi.restoreAllMocks();});
function render(){return page=mount(Insights,{props:{repositoryId:2,workspaceId:5,sha,path:'src/file.txt'},global:{plugins:[PrimeVue],stubs:{CosmicLoadingStatus:true}}});}
it('starts without automatically loading file contents or authorship',()=>{
 const history=vi.spyOn(CommitExplorerApiService.prototype,'history'),blame=vi.spyOn(CommitExplorerApiService.prototype,'blame');const view=render();expect(view.text()).toContain(useLanguageStore().t('s10ChooseFileAction'));expect(history).not.toHaveBeenCalled();expect(blame).not.toHaveBeenCalled();view.unmount();page=undefined;
});
it('loads paginated file history and line authorship on demand at the exact immutable revision',async()=>{
 const history=vi.spyOn(CommitExplorerApiService.prototype,'history').mockResolvedValue(ok(Array.from({length:51},(_,id)=>({...commit,sha:String(id).padStart(40,'0'),subject:'Change '+id}))));const blame=vi.spyOn(CommitExplorerApiService.prototype,'blame').mockResolvedValue(ok([{line:1,sha,author:'User',time:'2026-01-01',text:'one'},{line:2,sha,author:'Other',time:'2026-01-01',text:'two'},{line:3,sha,author:'User',time:'2026-01-01',text:'three'}]));const view=render();expect(history).not.toHaveBeenCalled();expect(blame).not.toHaveBeenCalled();await view.findAll('.insight-actions button')[0]!.trigger('click');await flushPromises();expect(history).toHaveBeenCalledWith({repositoryId:2,workspaceId:5,sha,path:'src/file.txt'},expect.any(AbortSignal));expect(view.findAll('tbody tr')).toHaveLength(50);await view.findAll('nav button')[1]!.trigger('click');expect(view.get('tbody').text()).toContain('Change 50');await view.findAll('nav button')[0]!.trigger('click');expect(view.get('tbody').text()).toContain('Change 0');
 await view.findAll('.insight-actions button')[1]!.trigger('click');await flushPromises();expect(view.findAll('tbody tr')).toHaveLength(2);expect(view.get('tbody').text()).toContain('66.67%');expect(blame).toHaveBeenCalledWith({repositoryId:2,workspaceId:5,sha,path:'src/file.txt'},expect.any(AbortSignal));await view.setProps({path:'other.txt'});expect(view.find('table').exists()).toBe(false);
});
it('paginates line authorship for large contributor lists',async()=>{
 vi.spyOn(CommitExplorerApiService.prototype,'blame').mockResolvedValue(ok(Array.from({length:51},(_,id)=>({line:id+1,sha,author:'Author '+id,time:'',text:'line'}))));const view=render();await view.findAll('.insight-actions button')[1]!.trigger('click');await flushPromises();expect(view.findAll('tbody tr')).toHaveLength(50);await view.findAll('nav button')[1]!.trigger('click');expect(view.get('tbody').text()).toContain('Author 50');await view.findAll('nav button')[0]!.trigger('click');expect(view.get('tbody').text()).toContain('Author 0');
});
it.each(['history','blame'] as const)('handles absent data and errors for %s',async kind=>{
 const api=vi.spyOn(CommitExplorerApiService.prototype,kind).mockResolvedValueOnce(ok(null as never)).mockRejectedValueOnce(new ApiError('Denied')).mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce(ok([]));const view=render();const action=view.findAll('.insight-actions button')[kind==='history'?0:1]!;
 for(let count=0;count<3;count++){await action.trigger('click');await flushPromises();expect(view.get('[role=alert]').text()).not.toContain('private');}await action.trigger('click');await flushPromises();expect(view.find('[role=alert]').exists()).toBe(false);expect(api).toHaveBeenCalledTimes(4);expect(view.text()).toContain(useLanguageStore().t('s10ChooseFileAction'));
});
it('cancels work when requested or unmounted and ignores late results in either view',async()=>{
 let complete!:(value:ReturnType<typeof ok<GitCommit[]>>)=>void,fail!:(cause:Error)=>void;const history=vi.spyOn(CommitExplorerApiService.prototype,'history').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));const blame=vi.spyOn(CommitExplorerApiService.prototype,'blame').mockImplementation(()=>new Promise((_,reject)=>{fail=reject;}));const view=render();await view.findAll('.insight-actions button')[0]!.trigger('click');const signal=history.mock.calls[0]![1]!;await view.findAll('.insight-actions button')[2]!.trigger('click');expect(signal.aborted).toBe(true);complete(ok([commit]));await flushPromises();expect(view.find('table').exists()).toBe(false);await view.findAll('.insight-actions button')[1]!.trigger('click');view.unmount();page=undefined;expect(blame.mock.calls[0]![1]!.aborted).toBe(true);fail(new Error('late'));await flushPromises();
});
it('ignores late blame data and cancelled history failures after the selected file changes',async()=>{
 let complete!:(value:ReturnType<typeof ok<{line:number;sha:string;author:string;time:string;text:string}[]>>)=>void,fail!:(cause:Error)=>void;vi.spyOn(CommitExplorerApiService.prototype,'blame').mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));vi.spyOn(CommitExplorerApiService.prototype,'history').mockImplementation(()=>new Promise((_,reject)=>{fail=reject;}));const view=render();await view.findAll('.insight-actions button')[1]!.trigger('click');await view.setProps({sha:'b'.repeat(40)});complete(ok([{line:1,sha,author:'User',time:'',text:'line'}]));await flushPromises();expect(view.find('table').exists()).toBe(false);await view.findAll('.insight-actions button')[0]!.trigger('click');useLanguageStore().setLanguage('es');await flushPromises();fail(new Error('late'));await flushPromises();expect(view.find('[role=alert]').exists()).toBe(false);
});
