import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {nextTick} from 'vue';
import {useApplicationSettings,settingDefaults} from './application-settings.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
it('resolves explicit workspace values before repository and global defaults, including false',async()=>{
 const s=useApplicationSettings(),scope={repositoryId:2,workspaceId:3};expect(s.resolve(scope)).toEqual(settingDefaults);
 s.set('syntax',false);s.set('syntax',true,{repositoryId:2});s.set('syntax',false,{workspaceId:3});
 expect(s.resolve(scope).syntax).toBe(false);expect(s.source('syntax',scope)).toBe('workspace');expect(s.has('syntax',scope)).toBe(true);
 s.inherit('syntax',scope);expect(s.resolve(scope).syntax).toBe(true);expect(s.source('syntax',scope)).toBe('repository');s.inherit('syntax',{repositoryId:2});expect(s.resolve(scope).syntax).toBe(false);expect(s.source('syntax',scope)).toBe('global');expect(s.resolve().syntax).toBe(false);s.inherit('syntax',{});s.inherit('syntax',{workspaceId:99});expect(s.resolve().syntax).toBe(true);
 await nextTick();expect(JSON.parse(localStorage.getItem('gitcosmos.settings')!).global).toEqual({});
});
it('loads supported keys and ignores malformed scopes and incompatible values',()=>{
 localStorage.setItem('gitcosmos.settings',JSON.stringify({global:{diffSize:15,syntax:'bad',unknown:true},'workspace:1':{syntax:false},other:{syntax:true},'repository:1':[], 'workspace:2':null}));
 const s=useApplicationSettings();expect(s.resolve({workspaceId:1}).syntax).toBe(false);expect(s.global.diffSize).toBe(15);expect(s.global.syntax).toBe(true);expect(s.scopes.other).toBeUndefined();
});
it.each(['null','[]','42','broken'])('handles invalid saved preferences %s',value=>{localStorage.setItem('gitcosmos.settings',value);expect(useApplicationSettings().global).toEqual(settingDefaults);});
it('rejects invalid numeric and typed values and keeps session settings on storage failure',async()=>{
 const s=useApplicationSettings();s.set('diffSize',9);s.set('diffSize',25);s.set('tabWidth',NaN);s.set('syntax','false' as never);expect(s.global).toEqual(settingDefaults);
 const storage=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('full');});s.set('diffSize',20);await nextTick();expect(s.storageError).toBe(true);expect(s.global.diffSize).toBe(20);storage.mockRestore();s.set('tabWidth',8);await nextTick();expect(s.storageError).toBe(false);
});
