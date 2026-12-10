import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {createPinia,setActivePinia} from 'pinia';
import {nextTick} from 'vue';
import {useWorkspaceLayout} from './workspace-layout.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
it('bounds and persists independent workspace and repository sizes',async()=>{
  const store=useWorkspaceLayout(),key='workspace:5:repository:1:width';expect(store.get(key,30,20,70)).toBe(30);store.set(key,90,20,70);store.set('workspace:5:repository:2:width',40,20,70);store.set('workspace:6:history',100,200,2000);store.set(key,NaN,20,70);await nextTick();
  expect(store.get(key,30,20,70)).toBe(70);expect(store.get('workspace:5:repository:2:width',30,20,70)).toBe(40);expect(store.get('workspace:6:history',520,200,2000)).toBe(200);setActivePinia(createPinia());expect(useWorkspaceLayout().get(key,30,20,70)).toBe(70);
});
it.each(['[]','null','bad','42','{"workspace:1:history":300,"invalid":30,"workspace:1:bad":-5,"workspace:1:infinity":9999,"workspace:1:huge":1e999,"workspace:1:string":"bad"}'])('loads only valid persisted sizes (%s)',value=>{
  localStorage.setItem('gitcosmos.workspacePanels',value);const store=useWorkspaceLayout();expect(store.get('workspace:1:history',520,200,2000)).toBe(value.startsWith('{')?300:520);expect(store.get('invalid',30,20,70)).toBe(30);
});
it('continues to resize when storage rejects writes',async()=>{
  const store=useWorkspaceLayout();vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('unavailable');});store.set('workspace:1:history',800,200,2000);await nextTick();expect(store.get('workspace:1:history',520,200,2000)).toBe(800);
});
