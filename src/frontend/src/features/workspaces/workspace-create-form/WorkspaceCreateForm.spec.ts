import { beforeEach, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import WorkspaceCreateForm from './WorkspaceCreateForm.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import type { CatalogRepository } from '../../../core/catalog/catalog.model';
import { useLanguageStore } from '../../../core/i18n/language.store';

beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });

it('labels and constrains the input and emits the trimmed name', async () => {
  const wrapper = mount(WorkspaceCreateForm, { props: { disabled: false }, global: { plugins: [PrimeVue] } });
  expect(wrapper.get('label').attributes('for')).toBe(wrapper.get('input').attributes('id'));
  expect(wrapper.get('input').attributes('maxlength')).toBe('100');
  expect(wrapper.get('input').attributes('required')).toBeDefined();
  await wrapper.get('input').setValue('  Team  ');
  await wrapper.get('form').trigger('submit');
  expect(wrapper.emitted('create')).toEqual([['Team']]);
  await wrapper.setProps({ disabled: true });
  expect(wrapper.get('input').attributes('disabled')).toBeDefined();
  expect(wrapper.get('button').attributes('disabled')).toBeDefined();
  expect(wrapper.find('.cosmic-spinner-ring').exists()).toBe(false);
  await wrapper.setProps({ busy: true }); expect(wrapper.find('.cosmic-spinner-ring').exists()).toBe(true);
  await wrapper.setProps({ busy: false });
  useLanguageStore().setLanguage('en');
  await wrapper.vm.$nextTick();
  expect(wrapper.get('label').text()).toBe('Workspace name');
  wrapper.unmount();
});

it('includes selected catalog repositories in the workspace creation event', async () => {
  useExplorerStore().index.repositories = [{ id: 1, name: 'One', localPath: 'C:/one' }, { id: 2, name: 'Two', localPath: 'C:/two' }] as CatalogRepository[];
  const view = mount(WorkspaceCreateForm, { props: { disabled: false }, global: { plugins: [PrimeVue] } });
  await view.get('#workspace-name').setValue(' Team '); await view.findAll('input[type=checkbox]')[1]!.setValue(true); await view.get('form').trigger('submit');
  expect(view.emitted('create')).toEqual([['Team', [2]]]);
  await view.setProps({disabled:true}); expect(view.get('fieldset').attributes('disabled')).toBeDefined(); view.unmount();
});
