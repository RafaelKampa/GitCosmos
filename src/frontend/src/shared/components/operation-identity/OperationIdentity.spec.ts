import { expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import OperationIdentity from './OperationIdentity.vue';
it('shows the operation description without adding a branding icon to the dialog', () => {
  const page=mount(OperationIdentity,{props:{description:'Operation description'}});
  expect(page.text()).toBe('Operation description'); expect(page.find('img').exists()).toBe(false); page.unmount();
});
