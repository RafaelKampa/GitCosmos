import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import AccountConnectionHelpDialog from './AccountConnectionHelpDialog.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { page?.unmount(); page = undefined; vi.unstubAllGlobals(); });
function render() {
  return page = mount(AccountConnectionHelpDialog, { props: { id: 'account-help' }, global: { stubs: {
    Dialog: {
      props: { visible: Boolean, header: String, closable: Boolean, closeOnEscape: Boolean, icon: String, size: Number },
      emits: ['update:visible'],
      template: '<section v-if="visible" role="dialog" :aria-label="header"><h2>{{ header }}</h2><slot/><footer><slot name="footer"/></footer></section>',
    },
    CosmicButton: { props: ['label'], emits: ['click'], template: '<button @click="$emit(\'click\')">{{ label }}</button>' },
  } } });
}
it.each(['pt-BR', 'es', 'en'] as const)('explains every supported provider, profiles and SSH in %s without requesting credentials', language => {
  const i18n = useLanguageStore(); i18n.setLanguage(language); const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const view = render();
  expect(view.getComponent(Dialog).props()).toMatchObject({ visible: true, header: i18n.t('accountHelpTitle'), icon: 'help', closable: false, closeOnEscape: true, size: 840 });
  expect(view.get('[role="dialog"]').attributes('aria-label')).toBe(i18n.t('accountHelpTitle'));
  expect(view.get('h2').text()).toBe(i18n.t('accountHelpTitle'));
  expect(view.findAll('details')).toHaveLength(11); expect(view.findAll('summary').every(item => item.text().length > 0)).toBe(true);
  for (const title of ['accountHelpProfiles', 'accountHelpGitHubBrowser', 'accountHelpGitHubPat', 'accountHelpEnterprise', 'accountHelpAzure', 'accountHelpGitLab', 'accountHelpGitea', 'accountHelpBitbucketCloud', 'accountHelpBitbucketServer', 'accountHelpSsh', 'accountHelpTroubleshoot'] as const) expect(view.text()).toContain(i18n.t(title));
  for (const hint of ['https://dev.azure.com/', 'gitlab-server', 'read_api', 'gitea', 'read:user:bitbucket', 'bitbucket-server', '.pub', 'ssh_config', '401/403']) expect(view.text()).toContain(hint);
  expect(view.find('input').exists()).toBe(false); expect(view.find('textarea').exists()).toBe(false); expect(fetch).not.toHaveBeenCalled();
});
it('links to official HTTPS documentation in isolated tabs and exposes only the close action', async () => {
  const view = render(); const links = view.findAll('a'); expect(links).toHaveLength(9);
  for (const link of links) { expect(link.attributes('href')).toMatch(/^https:\/\//); expect(link.attributes('target')).toBe('_blank'); expect(link.attributes('rel')).toBe('noopener noreferrer'); }
  expect(view.findAll('button')).toHaveLength(1); await view.get('.account-help-close').trigger('click'); expect(view.emitted('close')).toHaveLength(1);
  view.getComponent(Dialog).vm.$emit('update:visible', false); expect(view.emitted('close')).toHaveLength(2);
});
it('updates the content when the selected language changes while help stays open', async () => {
  const view = render(); const i18n = useLanguageStore(); expect(view.get('h2').text()).toBe('Como conectar contas Git e SSH'); i18n.setLanguage('en'); await view.vm.$nextTick(); expect(view.getComponent(Dialog).props('header')).toBe('Connecting Git accounts and SSH'); expect(view.get('h2').text()).toBe('Connecting Git accounts and SSH'); expect(view.get('[role="dialog"]').attributes('aria-label')).toBe('Connecting Git accounts and SSH'); expect(view.text()).toContain('Accounts, profiles and workspace priority');
});
