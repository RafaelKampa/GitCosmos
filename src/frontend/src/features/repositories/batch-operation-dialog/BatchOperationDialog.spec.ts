import { beforeEach, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import BatchOperationDialog from './BatchOperationDialog.vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
it.each(['fetch','pull','push','checkout'] as const)('prepares a reusable %s dialog while keeping execution disabled', async operation => {
  const view = mount(BatchOperationDialog, { props: { operation, repositories: [{id:1,name:'Repo',localPath:'C:/repo'}], initialSelection: [1] }, global: { stubs: { CosmicDialog: { props:['header'], template:'<section><h2>{{header}}</h2><slot/><slot name="footer"/></section>' } } } });
  expect(view.text()).toContain('roadmap'); expect(view.findAll('button').at(-1)!.attributes('disabled')).toBeDefined(); expect(view.get<HTMLInputElement>('input[type=checkbox]').element.checked).toBe(true);
  await view.get('input[type=checkbox]').setValue(false); if (operation === 'checkout') await view.get('input:not([type=checkbox])').setValue('develop');
  await view.findAll('button')[0]!.trigger('click'); expect(view.emitted('close')).toHaveLength(1);
  view.getComponent(CosmicDialog).vm.$emit('update:visible', false); expect(view.emitted('close')).toHaveLength(2); view.unmount();
  const empty = mount(BatchOperationDialog, { props: { operation, repositories: [] }, global: { stubs: { CosmicDialog: { template:'<section><slot/><slot name="footer"/></section>' } } } }); expect(empty.find('input[type=checkbox]').exists()).toBe(false); empty.unmount();
});
