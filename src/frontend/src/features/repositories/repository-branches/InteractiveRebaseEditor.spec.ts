import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import InteractiveRebaseEditor from './InteractiveRebaseEditor.vue';
import RebaseCommitPreview from './RebaseCommitPreview.vue';
import ResizeHandle from '../../../shared/components/resize-handle/ResizeHandle.vue';
import type { RebaseStep } from '../../../core/repositories/models/repository-branch.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
const first = 'a'.repeat(40), second = 'b'.repeat(40);
type EditorWrapper = VueWrapper<InstanceType<typeof InteractiveRebaseEditor>>;
let view: EditorWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { view?.unmount(); view = undefined; vi.unstubAllGlobals(); });
function render() {
  view = mount(InteractiveRebaseEditor, { props: { modelValue: [{sha:first,action:'pick'},{sha:second,action:'pick'}], selected: first, repositoryId:1,workspaceId:0,disabled:false,commits:[{sha:first,subject:'First',author:'One',authoredAt:'2026-11-30'},{sha:second,subject:'Second',author:'Two',authoredAt:'2026-11-30'}], 'onUpdate:modelValue': (steps: RebaseStep[]) => view!.setProps({modelValue:steps}), 'onUpdate:selected': (sha: string) => view!.setProps({selected:sha}) }, global: { stubs: { RebaseCommitPreview: true, ResizeHandle: true } } }); return view;
}
it('preserves selection by SHA through buttons, keyboard and drag reordering', async () => {
  const page = render(); expect(page.findAll('option')).toHaveLength(12); expect(page.text()).toContain('One');
  await page.findAll('.rebase-commit-select')[1]!.trigger('click'); expect(page.getComponent(RebaseCommitPreview).props('sha')).toBe(second);
  await page.findAll('tbody tr')[0]!.findAll('button')[1]!.trigger('click'); expect(page.props('modelValue')[0].sha).toBe(second); expect(page.props('selected')).toBe(second);
  await page.findAll('tbody tr')[0]!.trigger('keydown', {key:'ArrowDown',altKey:true}); expect(page.props('modelValue')[0].sha).toBe(first);
  await page.findAll('tbody tr')[1]!.trigger('keydown', {key:'ArrowUp',altKey:true}); expect(page.props('modelValue')[0].sha).toBe(second);
  await page.findAll('tbody tr')[0]!.trigger('dragstart'); await page.findAll('tbody tr')[1]!.trigger('dragover'); await page.findAll('tbody tr')[1]!.trigger('drop'); await page.findAll('tbody tr')[0]!.trigger('dragend'); expect(page.props('modelValue')[0].sha).toBe(first);
  await page.setProps({ disabled:true }); const count=page.emitted('update:modelValue')!.length; await page.findAll('tbody tr')[0]!.trigger('keydown',{key:'ArrowDown',altKey:true}); expect(page.emitted('update:modelValue')).toHaveLength(count);
  page.getComponent(ResizeHandle).vm.$emit('update:modelValue',400); await flushPromises(); expect(page.get('.rebase-detail-panel').attributes('style')).toContain('380px');
  await page.setProps({selected:''}); expect(page.findComponent(RebaseCommitPreview).exists()).toBe(false);
});
it('loads the full message for reword, preserves edits and supports all individual actions', async () => {
  const fetch=vi.fn().mockImplementation(()=>new Response(JSON.stringify({success:true,result:{commit:{message:'Full message\n\nDescription'}}}))); vi.stubGlobal('fetch',fetch);
  const page=render();
  for (const language of ['pt-BR','es','en']) { useLanguageStore().setLanguage(language); await page.setProps({modelValue:[{sha:first,action:'pick'},{sha:second,action:'pick'}]}); await page.findAll('select')[0]!.setValue('reword'); await flushPromises(); expect(fetch.mock.calls.at(-1)![1].headers['Accept-Language']).toBe(language); expect(page.get<HTMLTextAreaElement>('textarea').element.value).toContain('Description'); }
  await page.get('textarea').setValue('Edited message'); expect(page.props('modelValue')[0].message).toBe('Edited message');
  await page.findAll('select')[0]!.setValue('pick'); const count=fetch.mock.calls.length; await page.findAll('select')[0]!.setValue('reword'); await flushPromises(); expect(fetch).toHaveBeenCalledTimes(count);
  for (const action of ['edit','squash','fixup','drop']) { await page.findAll('select')[1]!.setValue(action); expect(page.props('modelValue')[1].action).toBe(action); }
});
it('reports unavailable messages and ignores an aborted load', async () => {
  const fetch=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({success:true,result:null}))); vi.stubGlobal('fetch',fetch); const page=render();
  await page.findAll('select')[0]!.setValue('reword'); await flushPromises(); expect(page.find('[role=alert]').exists()).toBe(true);
  let resolve!: (value:Response)=>void; fetch.mockReturnValueOnce(new Promise<Response>(done=>{resolve=done;})); await page.findAll('select')[1]!.setValue('reword'); await page.findAll('select')[1]!.setValue('pick'); resolve(new Response(JSON.stringify({success:true,result:{commit:{message:'stale'}}}))); await flushPromises(); expect(page.props('modelValue')[1].message).toBeUndefined();
});
