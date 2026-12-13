import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {nextTick} from 'vue';
import {useNavigationTabs,tabPath} from './navigation-tabs.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
it('restores supported routes only and separates closing a tab from deleting a repository',async()=>{
 localStorage.setItem('gitcosmos.tabs',JSON.stringify(['/repositories/2','/settings','https://example.com','/settings',42]));const s=useNavigationTabs();expect(s.paths).toEqual(['/repositories/2','/settings']);s.open('/workspaces/3');s.open('/settings');s.open('javascript:bad');expect(s.close('/settings')).toBe('/workspaces/3');expect(s.restore()).toBe('/settings');expect(s.restore()).toBeUndefined();await nextTick();expect(JSON.parse(localStorage.getItem('gitcosmos.tabs')!)).toEqual(s.paths);
});
it.each(['null','{}','bad'])('handles invalid stored tabs %s',value=>{localStorage.setItem('gitcosmos.tabs',value);const s=useNavigationTabs();expect(s.paths).toEqual([]);s.open('/');expect(s.close('/')).toBe('/');});
it('bounds tabs, tolerates unavailable storage and validates all supported routes',async()=>{
 const s=useNavigationTabs();for(let id=1;id<25;id++)s.open('/repositories/'+id);expect(s.paths).toHaveLength(20);vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error();});s.open('/workspaces');await nextTick();expect(s.paths.at(-1)).toBe('/workspaces');for(const path of ['/','/settings','/repositories','/workspaces','/workspaces/1/repositories/2'])expect(tabPath(path)).toBe(true);expect(tabPath('//external')).toBe(false);
});
