import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {defineComponent} from 'vue';
import Panel from './WorkspaceChangesPanel.vue';
import {useWorkspaceLayout} from '../../../core/preferences/workspace-layout.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
const move=vi.fn(),menu=vi.fn();let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{page?.unmount();page=undefined;vi.clearAllMocks();});
function render(){
  return page=mount(Panel,{
    props:{workspaceId:5,repositoryId:1,name:'One'},
    global:{stubs:{
      FileChangesList:{name:'FileChangesList',props:['selected','files','disabled','layoutKey'],emits:['select','move','context'],template:'<aside class="files-probe" />'},
      RepositoryDetails:defineComponent({name:'RepositoryDetails',props:['selectedFile','repositoryId','workspaceId'],emits:['busy','filesChanged'],setup(){return{move,openFileMenu:menu};},template:'<section class="details-probe" />'})
    }}
  });
}
async function open(view:VueWrapper){(view.element as HTMLDetailsElement).open=true;await view.trigger('toggle');await flushPromises();}
it('mounts its own inspector only on expansion, retains it when collapsed and relays updates',async()=>{
  const view=render();expect(view.find('.details-probe').exists()).toBe(false);await open(view);expect(view.find('.details-probe').exists()).toBe(true);expect(view.text()).toContain(useLanguageStore().t('changesLoading'));
  const changes={id:1,name:'One',localPath:'C:/one',status:{conflicted:1},files:[]} as never;await view.setProps({changes});const files=view.getComponent({name:'FileChangesList'}),details=view.getComponent({name:'RepositoryDetails'});
  files.vm.$emit('select',{path:'a.txt',area:'working'});await flushPromises();expect(details.props('selectedFile')).toEqual({path:'a.txt',area:'working'});files.vm.$emit('move',{operation:'stage',paths:['a.txt']});expect(move).toHaveBeenCalledWith({operation:'stage',paths:['a.txt']});files.vm.$emit('context',{path:'a.txt'});expect(menu).toHaveBeenCalledWith({path:'a.txt'});
  details.vm.$emit('busy',true);details.vm.$emit('filesChanged',changes);await flushPromises();expect(files.props('disabled')).toBe(true);expect(view.emitted('filesChanged')).toEqual([[changes]]);
  (view.element as HTMLDetailsElement).open=false;await view.trigger('toggle');expect(view.find('.details-probe').exists()).toBe(true);
});
it('connects both panel resize handles to independent persisted dimensions',async()=>{
  const view=render();await open(view);await view.get('.workspace-repository-workbench > .resize-x').trigger('keydown',{key:'End'});await view.get('.resize-y').trigger('keydown',{key:'Home'});expect(view.get('.workspace-repository-workbench').attributes('style')).toContain('70%');expect(view.get('.workspace-repository-workbench').attributes('style')).toContain('250px');const layout=useWorkspaceLayout();expect(layout.get('workspace:5:repository:2:width',30,20,70)).toBe(30);
});
