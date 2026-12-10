import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mount,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import Drawer from './OperationsDrawer.vue';
import {useExplorerPreferences} from '../../core/preferences/explorer-preferences.store';
import {useOperationStore} from '../../core/operations/operation.store';
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
afterEach(()=>{page?.unmount();vi.restoreAllMocks();});
function render(){page=mount(Drawer,{props:{workspaceId:5},global:{stubs:{WorkspaceOperationHistory:{name:'WorkspaceOperationHistory',props:['workspaceId'],emits:['close'],template:'<div class="shared-history-probe"><slot/><button @click="$emit(\'close\')"/></div>'},RepositoryBenchmark:{template:'<div class="benchmark-probe" />'}}}});return page;}
it('opens one shared history from the global state and closes without changing execution state',async()=>{
 const preferences=useExplorerPreferences(),operations=useOperationStore(),control=vi.spyOn(operations,'control').mockResolvedValue();
 const view=render();expect(view.find('#operations-drawer').exists()).toBe(false);
 preferences.operationsOpen=true;await view.vm.$nextTick();expect(view.findAll('.shared-history-probe')).toHaveLength(1);
 expect(view.getComponent({name:'WorkspaceOperationHistory'}).props('workspaceId')).toBe(5);expect(view.findAll('.benchmark-probe')).toHaveLength(1);
 await view.get('button').trigger('click');expect(preferences.operationsOpen).toBe(false);expect(view.find('#operations-drawer').exists()).toBe(false);expect(control).not.toHaveBeenCalled();
});
it('updates the route scope without leaving a workspace history mounted alongside global history',async()=>{
 useExplorerPreferences().operationsOpen=true;const view=render();
 await view.setProps({workspaceId:6});expect(view.getComponent({name:'WorkspaceOperationHistory'}).props('workspaceId')).toBe(6);
 await view.setProps({workspaceId:undefined});expect(view.getComponent({name:'WorkspaceOperationHistory'}).props('workspaceId')).toBeUndefined();expect(view.findAll('.shared-history-probe')).toHaveLength(1);
});
