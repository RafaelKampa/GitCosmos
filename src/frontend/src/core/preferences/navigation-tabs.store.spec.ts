import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {nextTick} from 'vue';
import {useNavigationTabs,tabPath} from './navigation-tabs.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
it.each([
 ['left',['/settings','/repositories']],['right',['/','/settings']],['others',['/settings']],['all',[]],
] as const)('closes %s tabs in visual order without changing repository registrations',async(action,remaining)=>{
 const tabs=useNavigationTabs();for(const path of ['/','/settings','/repositories'])tabs.open(path);
 tabs.closeMany('/settings',action);expect(tabs.paths).toEqual(remaining);await nextTick();expect(JSON.parse(localStorage.getItem('gitcosmos.tabs')!)).toEqual(remaining);
 expect(tabs.closed).toEqual(['/','/settings','/repositories'].filter(path=>!remaining.some(item=>item===path)));
 const before=[...tabs.paths];expect(tabs.closeMany('/repositories/999','all')).toBeUndefined();expect(tabs.paths).toEqual(before);
});
it('defaults to visible tabs with restore hidden and persists changes across sessions',async()=>{
 const tabs=useNavigationTabs();expect(tabs.showTabs).toBe(true);expect(tabs.showRestore).toBe(false);
 tabs.showTabs=false;tabs.showRestore=true;await nextTick();
 setActivePinia(createPinia());const restored=useNavigationTabs();expect(restored.showTabs).toBe(false);expect(restored.showRestore).toBe(true);
});
it('keeps tab preferences usable when browser storage cannot be read or written',async()=>{
 vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error('blocked');});
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('blocked');});
 const tabs=useNavigationTabs();expect(tabs.showTabs).toBe(true);expect(tabs.showRestore).toBe(false);
 tabs.showTabs=false;tabs.showRestore=true;await nextTick();expect(tabs.showTabs).toBe(false);expect(tabs.showRestore).toBe(true);
});
it('restores supported routes only and separates closing a tab from deleting a repository',async()=>{
 localStorage.setItem('gitcosmos.tabs',JSON.stringify(['/repositories/2','/settings','https://example.com','/settings',42]));const s=useNavigationTabs();expect(s.paths).toEqual(['/repositories/2','/settings']);s.open('/workspaces/3');s.open('/settings');s.open('javascript:bad');expect(s.close('/settings')).toBe('/workspaces/3');expect(s.restore()).toBe('/settings');expect(s.restore()).toBeUndefined();await nextTick();expect(JSON.parse(localStorage.getItem('gitcosmos.tabs')!)).toEqual(s.paths);
});
it.each(['null','{}','bad'])('handles invalid stored tabs %s',value=>{localStorage.setItem('gitcosmos.tabs',value);const s=useNavigationTabs();expect(s.paths).toEqual([]);s.open('/');expect(s.close('/')).toBe('/');});
it('bounds tabs, tolerates unavailable storage and validates all supported routes',async()=>{
 const s=useNavigationTabs();for(let id=1;id<25;id++)s.open('/repositories/'+id);expect(s.paths).toHaveLength(20);vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error();});s.open('/workspaces');await nextTick();expect(s.paths.at(-1)).toBe('/workspaces');for(const path of ['/','/settings','/repositories','/workspaces','/workspaces/1/repositories/2'])expect(tabPath(path)).toBe(true);expect(tabPath('//external')).toBe(false);
});
