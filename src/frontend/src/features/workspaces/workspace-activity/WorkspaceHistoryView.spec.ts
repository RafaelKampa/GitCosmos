import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {flushPromises,mount,type VueWrapper} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import History from './WorkspaceHistoryView.vue';
import CommitRow from './WorkspaceHistoryCommitRow.vue';
import type {WorkspaceHistoryRow} from '../../../core/workspaces/workspace-activity.store';
import type {WorkspaceCommitBatch} from '../../../core/workspaces/workspace-history-api.service';
import {useLanguageStore} from '../../../core/i18n/language.store';
import {useWorkspaceLayout} from '../../../core/preferences/workspace-layout.store';
const repositories=[{id:1,name:'One'},{id:2,name:'Two'}];
const row=(id=1,sha='a',author='Author'):WorkspaceHistoryRow=>({repositoryId:id,name:id===1?'One':'Two',commit:{sha:sha.repeat(40),parents:[],subject:'Message '+sha,message:'Body',refs:'refs/heads/main',author,email:'a@example.invalid',authoredAt:'2026-12-09T12:00:00Z'}});
let page:VueWrapper|undefined;
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>{page?.unmount();page=undefined;vi.unstubAllGlobals();});
function render(rows=[row(),row(2,'b')],batches:WorkspaceCommitBatch[]=[]){page=mount(History,{props:{workspaceId:5,repositories,rows,batches},global:{plugins:[PrimeVue]}});return page;}
async function mode(value:string){await page!.findAll('.history-view-modes button').find(button=>button.text()===value)!.trigger('click');}
it('defaults to the unified view, opens repository-scoped commits and forwards keyboard and mouse context actions',async()=>{
  const view=render();await flushPromises();expect(view.get('.history-view-modes button[aria-pressed=true]').text()).toBe('Unificado');
  expect(view.getComponent(Select).props('placeholder')).toBe(useLanguageStore().t('whAllAuthors'));
  expect(view.get('.history-author-filter .p-select-label').text()).toBe(useLanguageStore().t('whAllAuthors'));
  await view.findAll('.workspace-commit')[1]!.trigger('click');expect(view.emitted('select')![0]).toEqual([row(2,'b')]);
  await view.get('.workspace-commit').trigger('contextmenu',{clientX:5});await view.get('.workspace-commit').trigger('keydown',{key:'F10',shiftKey:true});expect(view.emitted('context')).toHaveLength(2);
  await view.setProps({selected:row()});expect(view.get('.workspace-commit').attributes('aria-pressed')).toBe('true');expect(view.findAll('.history-legend span')).toHaveLength(2);
});
it('persists parallel lanes and restores the chosen view independently for each workspace',async()=>{
  const view=render();await mode('Paralelo');expect(view.findAll('.history-lane-headings strong').map(node=>node.text())).toEqual(['One','Two']);expect(localStorage.getItem('gitcosmos.workspace-history-view.5')).toBe('parallel');
  localStorage.setItem('gitcosmos.workspace-history-view.6','grouped');await view.setProps({workspaceId:6});expect(view.get('.history-view-modes button[aria-pressed=true]').text()).toBe('Agrupado');
  await view.setProps({workspaceId:5});expect(view.get('.history-view-modes button[aria-pressed=true]').text()).toBe('Paralelo');
});
it.each([true,false])('expands complete batch members, keeps the inferred provenance and allows inspecting each SHA (%s)',async inferred=>{
  const first=row(),second=row(2,'b');const batch={batchCommitId:'batch',inferred,members:[{repositoryId:1,commit:first.commit},{repositoryId:2,commit:second.commit}]};const view=render([first],[batch]);
  expect(view.findAll('.workspace-commit')).toHaveLength(0);expect(view.get('.history-batch-toggle').text()).toContain(inferred?'Lote inferido':'Commit em lote');
  expect(view.get('.history-batch-symbol').attributes('aria-hidden')).toBe('true');expect(view.get('.history-batch-symbol svg').attributes('viewBox')).toBe('0 0 24 24');expect(view.find('.history-batch-member-link').exists()).toBe(false);
  await view.get('.history-batch-toggle').trigger('click');expect(view.findAll('.workspace-commit')).toHaveLength(2);await view.findAll('.workspace-commit')[1]!.trigger('click');expect(view.emitted('select')![0]![0]).toEqual(second);
  const members=view.findAll('.history-batch-member');expect(members).toHaveLength(2);expect(members.map(member=>member.getComponent(CommitRow).props('row').repositoryId)).toEqual([1,2]);expect(members[0]!.attributes('style')).not.toBe(members[1]!.attributes('style'));expect(view.findAll('.history-batch-member-link')).toHaveLength(2);expect(view.get('.history-batch-member-link').attributes('aria-hidden')).toBe('true');
  await mode('Paralelo');expect(view.find('.history-batch-connection').exists()).toBe(true);expect(view.get('.history-batch-toggle').attributes('aria-expanded')).toBe('true');
  expect(view.find('.history-batch-member-link').exists()).toBe(false);
  await view.get('.history-batch-toggle').trigger('click');expect(view.find('.history-batch-members').exists()).toBe(false);
  await mode('Agrupado');expect(view.get('.history-repository-group').text()).toContain(inferred?'Lote inferido':'Commit em lote');
});
it('groups commits by repository, filters authors and renders empty repository groups explicitly',async()=>{
  const view=render([row(),row(2,'b','Other')]);await mode('Agrupado');expect(view.findAll('.history-repository-group')).toHaveLength(2);expect(view.get('.history-repository-group').attributes('open')).toBeDefined();
  view.getComponent(Select).vm.$emit('update:modelValue','Other');await flushPromises();expect(view.findAll('.workspace-commit')).toHaveLength(1);expect(view.text()).toContain(useLanguageStore().t('historyEmpty'));
  view.getComponent(Select).vm.$emit('update:modelValue','');await flushPromises();expect(view.findAll('.workspace-commit')).toHaveLength(2);
});
it('paginates loaded records and returns to page one if a refresh removes the current page',async()=>{
  const rows=Array.from({length:51},(_,index)=>({...row(),commit:{...row().commit,sha:index.toString(16).padStart(40,'0')}}));const view=render(rows);
  expect(view.findAll('.workspace-commit')).toHaveLength(50);await view.findAll('.history-view-footer button')[1]!.trigger('click');expect(view.findAll('.workspace-commit')).toHaveLength(1);
  await view.findAll('.history-view-footer button')[0]!.trigger('click');expect(view.findAll('.workspace-commit')).toHaveLength(50);await view.findAll('.history-view-footer button')[1]!.trigger('click');
  await view.setProps({rows:[]});expect(view.get('.history-view-footer nav').text()).toContain('1 / 1');expect(view.findAll('.workspace-commit')).toHaveLength(0);
  await view.setProps({rows});expect(view.get('.history-view-footer nav').text()).toContain('1 / 2');
});
it('copies the full SHA using the dedicated action without selecting the commit',async()=>{
  const copy=vi.fn().mockResolvedValue(undefined);vi.stubGlobal('navigator',{clipboard:{writeText:copy}});const view=render();await view.get('.history-copy').trigger('click');expect(copy).toHaveBeenCalledWith(row().commit.sha);expect(view.emitted('select')).toBeUndefined();expect(view.getComponent(CommitRow).get('.history-ref').text()).toContain('main');
});
it('renders real parent connections and forwards grouped and expanded-member context actions',async()=>{
  const first=row(),parent=row(1,'c');first.commit.parents=[parent.commit.sha];const second=row(2,'b');const batch={batchCommitId:'batch',inferred:false,members:[{repositoryId:1,commit:parent.commit},{repositoryId:2,commit:second.commit}]};const view=render([first,parent,second],[batch]);expect(view.findAll('.history-connections path')).toHaveLength(1);await view.get('.history-batch-toggle').trigger('click');await view.get('.history-batch-members .workspace-commit').trigger('contextmenu');await mode('Agrupado');await view.get('.workspace-commit').trigger('click');await view.get('.workspace-commit').trigger('contextmenu');expect(view.emitted('select')).toHaveLength(1);expect(view.emitted('context')).toHaveLength(2);
});
it('resizes the history and each parallel lane independently and persists their dimensions',async()=>{
  const view=render();await mode('Paralelo');const handles=view.findAll('.history-lane-headings .resize-x');expect(handles).toHaveLength(2);await handles[0]!.trigger('keydown',{key:'End'});expect(view.get('.history-lane-headings').attributes('style')).toContain('90px 360px 90px');expect(view.get('.history-connections').attributes('width')).toBe('540');
  await view.get('.workspace-history-view > .resize-y').trigger('keydown',{key:'End'});expect(view.attributes('style')).toContain('--workspace-history-height: 2000px');const layout=useWorkspaceLayout();expect(layout.get('workspace:5:lane:2',90,80,360)).toBe(90);await mode('Agrupado');expect(view.find('.history-repository-groups').exists()).toBe(true);expect(view.attributes('style')).toContain('2000px');
});
it.each(['en','es'] as const)('translates the views and author choices in %s',async language=>{
  const view=render();useLanguageStore().setLanguage(language);await flushPromises();expect(view.get('.history-view-modes button').text()).toBe(language==='en'?'Unified':'Unificado');expect(view.getComponent(Select).props('options')![0]!.label).toBe(language==='en'?'All authors':'Todos los autores');
});
