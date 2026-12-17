import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {flushPromises,mount,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import History from './WorkspaceOperationHistory.vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import ResizeHandle from '../../../shared/components/resize-handle/ResizeHandle.vue';
import {useWorkspaceLayout} from '../../../core/preferences/workspace-layout.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
import {useOperationStore} from '../../../core/operations/operation.store';
import openDialogIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-open-dialog-cosmic-violet.svg';
let view:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{view?.unmount();view=undefined;vi.restoreAllMocks();});
function render(){view=mount(History,{props:{workspaceId:5},global:{plugins:[PrimeVue],stubs:{OperationHistoryList:{name:'OperationHistoryList',props:['workspaceId'],template:'<div class="operation-list-probe" :data-workspace="workspaceId" />'},CosmicDialog:{name:'CosmicDialog',props:{header:String,extended:Boolean,visible:Boolean,icon:String},emits:['update:visible'],template:'<section role="dialog"><h2>{{header}}</h2><slot/><footer><slot name="footer"/></footer></section>'}}}});return view;}
function pointer(target:EventTarget,type:string,clientY:number){const event=new Event(type);Object.assign(event,{button:0,pointerId:1,clientX:0,clientY});target.dispatchEvent(event);}
it('supports global history with its own persisted height independently of a workspace',async()=>{
 const page=render();await page.setProps({workspaceId:undefined});expect(page.get('.operation-list-probe').attributes('data-workspace')).toBeUndefined();
 await page.getComponent(ResizeHandle).trigger('keydown',{key:'ArrowUp'});expect(useWorkspaceLayout().get('workspace:0:operation-history',360,200,1600)).toBe(376);
 await page.setProps({workspaceId:5});expect(page.get('.workspace-operation-history-content').attributes('style')).toContain('360px');
});
it('starts in one scoped inline panel and resizes from the upper divider with persisted workspace dimensions',async()=>{
 const page=render(),handle=page.getComponent(ResizeHandle);expect(page.find('[role=dialog]').exists()).toBe(false);expect(page.findAll('.operation-list-probe')).toHaveLength(1);expect(page.get('.operation-list-probe').attributes('data-workspace')).toBe('5');expect(page.get('.workspace-operation-history').element.firstElementChild).toBe(handle.element);expect(handle.props('reverse')).toBe(true);
 pointer(handle.element,'pointerdown',200);pointer(window,'pointermove',100);pointer(window,'pointerup',100);await page.vm.$nextTick();expect(page.get('.workspace-operation-history-content').attributes('style')).toContain('460px');expect(useWorkspaceLayout().get('workspace:5:operation-history',360,200,1600)).toBe(460);await handle.trigger('keydown',{key:'ArrowUp'});expect(handle.attributes('aria-valuenow')).toBe('476');await handle.trigger('keydown',{key:'End'});expect(page.get('.workspace-operation-history-content').attributes('style')).toContain('1600px');await flushPromises();expect(JSON.parse(localStorage.getItem('gitcosmos.workspacePanels')!)['workspace:5:operation-history']).toBe(1600);
 await page.setProps({workspaceId:6});expect(page.get('.workspace-operation-history-content').attributes('style')).toContain('360px');expect(page.get('.operation-list-probe').attributes('data-workspace')).toBe('6');await page.setProps({workspaceId:5});expect(page.get('.workspace-operation-history-content').attributes('style')).toContain('1600px');
});
it('moves the history to a Cosmic Extended dialog without leaving an inline duplicate or modifying execution state',async()=>{
 const operations=useOperationStore();operations.executions=[{id:'persisted',revision:1,state:'running',createdAt:'now',finishedAt:null,parallelism:1,items:[]}];const snapshot=operations.executions;const page=render();expect(page.get('.operation-history-detach img').attributes('src')).toBe(openDialogIcon);await page.get('.operation-history-detach').trigger('click');expect(page.find('.workspace-operation-history').exists()).toBe(false);expect(page.findAll('.operation-list-probe')).toHaveLength(1);expect(page.getComponent(CosmicDialog).props()).toMatchObject({visible:true,extended:true,icon:'orbit',header:'Histórico de operações'});expect(operations.executions).toBe(snapshot);
 page.getComponent(CosmicDialog).vm.$emit('update:visible',false);expect(page.emitted('close')).toHaveLength(1);await page.get('footer button').trigger('click');expect(page.emitted('close')).toHaveLength(2);
});
it('closes the inline panel without cancelling or restarting any operation',async()=>{
 const operations=useOperationStore(),control=vi.spyOn(operations,'control').mockResolvedValue();const page=render();await page.get('.operation-history-close').trigger('click');expect(page.emitted('close')).toHaveLength(1);expect(control).not.toHaveBeenCalled();
});
it.each([['pt-BR','Histórico de operações'],['en','Operation history'],['es','Historial de operaciones']] as const)('translates history and its accessible controls in %s',async(language,title)=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);const page=render();expect(page.get('h2').text()).toBe(title);expect(page.get('[role=separator]').attributes('aria-label')).toBe(i18n.t('wResizeOperationHistory'));expect(page.get('.operation-history-detach').attributes('aria-label')).toBe(i18n.t('wOperationHistoryDialog'));await page.get('.operation-history-detach').trigger('click');expect(page.getComponent(CosmicDialog).props('header')).toBe(title);
});
