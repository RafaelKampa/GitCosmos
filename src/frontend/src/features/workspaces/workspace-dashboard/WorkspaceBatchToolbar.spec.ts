import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {flushPromises,mount,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Toolbar from './WorkspaceBatchToolbar.vue';
import Menu from 'primevue/menu';
import {useExplorerPreferences} from '../../../core/preferences/explorer-preferences.store';
import {useRepositoryOrder} from '../../../core/preferences/repository-order.store';
import {useBatchOperationStore} from '../../../core/repositories/batch-operation.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
import type {CatalogRepository} from '../../../core/catalog/catalog.model';
import type {BatchOperation} from '../../../core/repositories/batch-operation.service';
const repositories:CatalogRepository[]=[{id:1,name:'Zulu',localPath:'C:/one',workspaceIds:[5],state:'clean',status:null,error:null},{id:2,name:'Alpha',localPath:'C:/two',workspaceIds:[5],state:'clean',status:null,error:null}];
let view:VueWrapper|undefined,target:HTMLDivElement;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());target=document.createElement('div');document.body.appendChild(target);});
afterEach(()=>{view?.unmount();view=undefined;target.remove();vi.restoreAllMocks();});
function render(realTransitions=false){view=mount(Toolbar,{attachTo:target,props:{workspaceId:5,repositories,loading:false},global:{plugins:[PrimeVue],stubs:{transition:!realTransitions,BatchOperationDialog:{name:'BatchOperationDialog',props:['operation','repositories','workspaceId','initialSelection'],emits:['close'],template:'<div class="batch-dialog-probe" />'}}}});return view;}
function dialog(){return view!.getComponent({name:'BatchOperationDialog'});}
it('translates batch labels while preserving reviewed operation identifiers and repository scope',async()=>{
 const i18n=useLanguageStore();i18n.setTranslateGitTerms(true);const page=render();expect(page.get('[data-operation=pull] .batch-all-action').text()).toContain('Atualizar');expect(page.get('[data-operation=push] .batch-all-action').text()).toContain('Enviar');
 await page.get('[data-operation=pull] .batch-all-action').trigger('click');expect(dialog().props()).toMatchObject({operation:'pull',workspaceId:5,initialSelection:[2,1]});
});
it('sums commits across all repositories independently of selection and refreshes totals',async()=>{
 const status={branch:'main',isDetached:false,hasCommits:true,changedFiles:0,modified:0,added:0,deleted:0,renamed:0,untracked:0,conflicted:0,staged:0,unstaged:0};
 const page=render();expect(page.find('.git-commit-count').exists()).toBe(false);
 useExplorerPreferences().selected['workspace:5']=[1];
 await page.setProps({repositories:[{...repositories[0]!,status:{...status,ahead:2,behind:3}},{...repositories[1]!,status:{...status,ahead:4,behind:5}},{...repositories[0]!,id:3,status:null},{...repositories[0]!,id:4,status:{...status,ahead:null}}]});
 expect(page.get('[data-operation=pull] .git-commit-count').text()).toBe('8');expect(page.get('[data-operation=push] .git-commit-count').text()).toBe('6');
 expect(page.find('[data-operation=fetch] .git-commit-count').exists()).toBe(false);expect(page.find('[data-operation=checkout] .git-commit-count').exists()).toBe(false);
 await page.setProps({repositories:[]});expect(page.find('.git-commit-count').exists()).toBe(false);
});
async function menuItem(){await flushPromises();const link=document.body.querySelector<HTMLAnchorElement>('[role="menuitem"] a');expect(link).not.toBeNull();link!.click();await flushPromises();await vi.waitFor(()=>expect(document.body.querySelector('[role=menu]')).toBeNull());}
it.each(['fetch','pull','push','checkout'] as const)('opens %s for all repositories in execution order without requiring a selection',async kind=>{
 const page=render();expect(page.findAll('.batch-selected-toggle')).toHaveLength(1);expect(page.find('[data-operation=fetch] .batch-selected-toggle').exists()).toBe(true);await page.get(`[data-operation="${kind}"] .batch-all-action`).trigger('click');expect(dialog().props()).toMatchObject({operation:kind,workspaceId:5,initialSelection:[2,1]});dialog().vm.$emit('close');await flushPromises();expect(page.find('.batch-dialog-probe').exists()).toBe(false);
 useRepositoryOrder().save('workspace:5',[1,2]);await page.vm.$nextTick();await page.get(`[data-operation="${kind}"] .batch-all-action`).trigger('click');expect(dialog().props('initialSelection')).toEqual([1,2]);
});
it('shows selected-only menus for each operation, excludes stale IDs and preserves all as the primary action',async()=>{
 // Mount Portal's Teleport before interaction so the real transition emits show/hide.
 const preferences=useExplorerPreferences();preferences.selected['workspace:5']=[1,999];const page=render(true);await flushPromises();expect(page.findAll('.batch-selected-toggle')).toHaveLength(4);
 for(const [index,kind]of (['fetch','pull','push','checkout'] as const).entries()){
  const toggle=page.get(`[data-operation="${kind}"] .batch-selected-toggle`);if(kind==='checkout')expect(page.get('[data-operation=checkout] .batch-all-action [data-cosmic-icon]').attributes('data-cosmic-icon')).toBe('checkout');await toggle.trigger(index===0?'keydown':'click',index===0?{key:'ArrowDown'}:{});await vi.waitFor(()=>expect(toggle.attributes('aria-expanded')).toBe('true'));expect(page.getComponent(Menu).emitted('show')).toHaveLength(index+1);expect(page.findAll('.batch-selected-toggle').filter(button=>button.attributes('aria-expanded')==='true')).toHaveLength(1);expect(document.body.textContent).toContain(kind[0]!.toUpperCase()+kind.slice(1)+' selecionados');await menuItem();expect(toggle.attributes('aria-expanded')).toBe('false');expect(dialog().props()).toMatchObject({operation:kind,workspaceId:5,initialSelection:[1]});dialog().vm.$emit('close');await flushPromises();
 }
 await page.get('[data-operation="fetch"] .batch-all-action').trigger('click');expect(dialog().props('initialSelection')).toEqual([2,1]);
});
it('hides an open menu when the selection or loading changes and ignores late clicks with no valid targets',async()=>{
 const preferences=useExplorerPreferences();preferences.selected['workspace:5']=[1];const page=render();await page.get('.batch-selected-toggle').trigger('click');await flushPromises();preferences.selected['workspace:5']=[];await flushPromises();expect(page.findAll('.batch-selected-toggle')).toHaveLength(1);expect(page.find('[data-operation=pull] .batch-selected-toggle').exists()).toBe(false);expect(document.body.querySelector('[role=menu]')).toBeNull();
 const commands=page.vm as unknown as {openBatch:(kind:BatchOperation,all:boolean)=>void;selectedMenu:(kind:BatchOperation,event:Event)=>void};commands.openBatch('fetch',false);commands.selectedMenu('pull',new Event('click'));expect(page.find('.batch-dialog-probe').exists()).toBe(false);
 preferences.selected['workspace:5']=[1];await flushPromises();await page.get('.batch-selected-toggle').trigger('click');await flushPromises();await page.setProps({loading:true});await flushPromises();expect(document.body.querySelector('[role=menu]')).toBeNull();expect(page.findAll('.batch-all-action').every(button=>button.attributes('disabled')!==undefined)).toBe(true);commands.openBatch('fetch',true);commands.selectedMenu('fetch',new Event('click'));expect(page.find('.batch-dialog-probe').exists()).toBe(false);
 await page.setProps({loading:false,repositories:[]});commands.openBatch('fetch',true);expect(page.find('.batch-dialog-probe').exists()).toBe(false);expect(page.get('.batch-all-action').attributes('disabled')).toBeDefined();
});
it('keeps review access scoped to the workspace and reopens existing results without resetting them',async()=>{
 const batch=useBatchOperationStore(),page=render();batch.rows=[{id:1,name:'Zulu',workspaceId:6,state:'invalid',message:'Review error'}];await flushPromises();expect(page.find('.workspace-batch-review').exists()).toBe(false);batch.rows[0]!.workspaceId=5;batch.phase='reviewing';await flushPromises();expect(page.get('.workspace-batch-review').attributes('aria-busy')).toBe('true');expect(page.get('.workspace-batch-review').attributes('aria-label')).toContain(useLanguageStore().t('loadingOperation'));await page.get('.workspace-batch-review').trigger('click');expect(batch.rows[0]!.message).toBe('Review error');dialog().vm.$emit('close');await flushPromises();await page.setProps({workspaceId:6});expect(page.find('.workspace-batch-review').exists()).toBe(false);
});
it.each([['pt-BR','Fetch Todos','selecionados'],['en','Fetch All','selected'],['es','Fetch Todos','seleccionados']] as const)('translates action and selected-only labels in %s',async(language,all,selected)=>{
 useLanguageStore().setLanguage(language);useExplorerPreferences().selected['workspace:5']=[1];const page=render();expect(page.get('[data-operation="fetch"] .batch-all-action').text()).toBe(all);expect(page.get('[data-operation=fetch] .batch-selected-toggle').attributes('aria-label')).toBe(all+' · '+useLanguageStore().t('fetchOptions'));for(const kind of ['fetch','pull','push','checkout'] as const){
  const expected=kind[0]!.toUpperCase()+kind.slice(1)+' '+selected;
  const toggle=page.get(`[data-operation="${kind}"] .batch-selected-toggle`);
  if(kind!=='fetch')expect(toggle.attributes('aria-label')).toBe(expected);
  await toggle.trigger('click');await flushPromises();
  expect(document.body.querySelector('[role=menuitem] a')?.textContent?.trim()).toBe(expected);
  page.getComponent(Menu).vm.hide();await flushPromises();
 }
});

it('keeps local refresh inside Fetch options without a selection, repository target or Git submission',async()=>{
 const page=render();await page.setProps({repositories:[]});await page.get('[data-operation=fetch] .batch-selected-toggle').trigger('click');await flushPromises();const links=[...document.body.querySelectorAll<HTMLAnchorElement>('[role=menuitem] a')];expect(links.map(link=>link.textContent?.trim())).toEqual([useLanguageStore().t('refreshLocalOnly')]);links[0]!.click();await flushPromises();expect(page.emitted('local')).toHaveLength(1);expect(page.find('.batch-dialog-probe').exists()).toBe(false);expect(useBatchOperationStore().rows).toEqual([]);
 const local=(page.getComponent(Menu).props('model') as {label:string;command:()=>void}[]).find(item=>item.label===useLanguageStore().t('refreshLocalOnly'))!;await page.setProps({loading:true});local.command();expect(page.emitted('local')).toHaveLength(1);
});
it('keeps selected-only and local refresh as separate Fetch options',async()=>{
 useExplorerPreferences().selected['workspace:5']=[1];const page=render();await page.get('[data-operation=fetch] .batch-selected-toggle').trigger('click');await flushPromises();const links=[...document.body.querySelectorAll<HTMLAnchorElement>('[role=menuitem] a')];expect(links.map(link=>link.textContent?.trim())).toEqual([useLanguageStore().t('batchFetchSelected'),useLanguageStore().t('refreshLocalOnly')]);links[1]!.click();await flushPromises();expect(page.emitted('local')).toHaveLength(1);expect(page.find('.batch-dialog-probe').exists()).toBe(false);
});
