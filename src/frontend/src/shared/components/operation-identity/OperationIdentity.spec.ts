import { afterEach, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import OperationIdentity from './OperationIdentity.vue';
afterEach(() => vi.unstubAllEnvs());
it.each(['/', '/gitcosmos/'])('uses a public browser URL for the symbol with base %s', base => {
  vi.stubEnv('BASE_URL', base);
  const page = mount(OperationIdentity, { props: { description: 'Operation description' } });
  expect(page.get('img').attributes()).toMatchObject({ src: base + 'GitCosmos-favicon.svg', alt: 'GitCosmos' });
  expect(page.text()).toContain('Operation description');
  page.unmount();
});
