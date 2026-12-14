import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {useUserPreferences} from './user-preferences.store';
import {ApplicationSettingsApiService} from './application-settings-api.service';
import {useApplicationSettings} from '../preferences/application-settings.store';
import {useLanguageStore} from '../i18n/language.store';
const ok=<T,>(result:T)=>({success:true,result,errors:[],messages:[]});
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
it('restores database values rather than stale browser preferences and keeps snapshots isolated',async()=>{
 const store=useUserPreferences(),value={...store.snapshot(),translateGitTerms:true,autoExpandGroups:['tags','submodules'],scopes:{global:{avatars:false}},showTabs:false};
 const get=vi.spyOn(ApplicationSettingsApiService.prototype,'getPreferences').mockResolvedValue(ok(value));await store.load();await store.load();expect(get).toHaveBeenCalledTimes(1);expect(store.loaded).toBe(true);expect(useApplicationSettings().global.avatars).toBe(false);expect(useLanguageStore().translateGitTerms).toBe(true);expect(store.autoExpandGroups).toEqual(['tags','submodules']);
 const snapshot=store.snapshot();snapshot.autoExpandGroups.push('remotes');expect(store.autoExpandGroups).toEqual(['tags','submodules']);
 setActivePinia(createPinia());const fresh=useUserPreferences();await fresh.load();expect(fresh.autoExpandGroups).toEqual(['tags','submodules']);
});
it('retains legacy local preferences until an explicit first save',async()=>{
 useApplicationSettings().set('avatars',false);const store=useUserPreferences();vi.spyOn(ApplicationSettingsApiService.prototype,'getPreferences').mockResolvedValue(ok(null));await store.load();expect(store.snapshot().scopes.global?.avatars).toBe(false);
 const value=store.snapshot(),save=vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockResolvedValue(ok(true));await store.save(value);expect(save).toHaveBeenCalledWith(value,undefined);expect(store.loaded).toBe(true);
});
it('deduplicates startup loading, reports errors and retries malformed or failed responses',async()=>{
 const store=useUserPreferences();let finish!:(value:ReturnType<typeof ok<null>>)=>void;const load=vi.spyOn(ApplicationSettingsApiService.prototype,'getPreferences').mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));const first=store.load(),second=store.load();expect(load).toHaveBeenCalledTimes(1);finish(ok(null));await Promise.all([first,second]);
 setActivePinia(createPinia());const fresh=useUserPreferences();load.mockResolvedValueOnce(ok({scopes:{}} as never)).mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce(ok(null));await fresh.load();expect(fresh.error).toBeTruthy();await fresh.load();expect(fresh.loaded).toBe(false);await fresh.load();expect(fresh.error).toBe('');expect(fresh.loaded).toBe(true);
});
it('does not apply rejected saves',async()=>{
 const store=useUserPreferences();vi.spyOn(ApplicationSettingsApiService.prototype,'savePreferences').mockResolvedValue({...ok(false),success:false});await expect(store.save({...store.snapshot(),showTabs:false})).rejects.toThrow();expect(store.snapshot().showTabs).toBe(true);
});
it.each([
 {scopes:null,autoExpandGroups:[],notificationTargets:[],showTabs:true},
 {scopes:{},autoExpandGroups:null,notificationTargets:[],showTabs:true},
 {scopes:{},autoExpandGroups:[],notificationTargets:null,showTabs:true},
 {scopes:{},autoExpandGroups:[],notificationTargets:[],showTabs:null},
])('does not apply malformed persisted preferences %s',async value=>{
 const store=useUserPreferences();vi.spyOn(ApplicationSettingsApiService.prototype,'getPreferences').mockResolvedValue(ok(value as never));await store.load();expect(store.loaded).toBe(false);expect(store.error).toBeTruthy();expect(store.snapshot().showTabs).toBe(true);
});
