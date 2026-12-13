import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import Dialog from 'primevue/dialog';
import GitContextSettingsDialog from './GitContextSettingsDialog.vue';
import ProfileScopePanel from '../profile-scope-panel/ProfileScopePanel.vue';
import RepositoryRemoveDialog from '../../repositories/repository-remove-dialog/RepositoryRemoveDialog.vue';
import ContextRenameCard from './ContextRenameCard.vue';
import InputText from 'primevue/inputtext';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import PreferenceSettings from '../../settings/PreferenceSettings.vue';
import { useApplicationSettings } from '../../../core/preferences/application-settings.store';

vi.mock('primevue/dialog', () => ({ default: {
  name: 'Dialog', props: ['visible', 'header', 'closable'], emits: ['update:visible'],
  template: '<div v-if="visible" v-bind="$attrs" role="dialog" :aria-label="header"><slot /><slot name="footer" /><button v-if="closable" class="request-close" @click="$emit(\'update:visible\', false)">close</button></div>',
} }));

describe('Git context settings dialog', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
  function render(kind: 'repository' | 'workspace', repositoryId = 0, workspaceId = 0, attachTo?: HTMLElement) {
    return mount(GitContextSettingsDialog, { attachTo, props: { visible: true, kind, repositoryId, workspaceId, contextName: 'GitCosmos' }, global: { plugins: [PrimeVue], stubs: { ProfileScopePanel: true, RepositoryRemoveDialog: true } } });
  }

  it.each([
    ['repository', 8, 3, 'Configurações do repositório'],
    ['workspace', 0, 3, 'Configurações do workspace'],
  ] as const)('shows the profile settings card for %s scope', (kind, repositoryId, workspaceId, header) => {
    const page = render(kind, repositoryId, workspaceId);
    expect(page.get('[role="dialog"]').attributes('aria-label')).toBe(header);
    expect(page.get('.settings-section-card h2').text()).toBe('Perfil Git');
    expect(page.get('.settings-help').attributes('aria-label')).toBe('Ajuda sobre perfis Git');
    expect(page.getComponent(ProfileScopePanel).props()).toMatchObject({ repositoryId, workspaceId });
    expect(page.find('.repository-remove-open').exists()).toBe(kind === 'repository');
  });

  it('opens the shared registration removal confirmation and restores settings on cancel', async () => {
    const page = render('repository', 8, 3);
    try {
      await page.get('.repository-remove-open').trigger('click');
      expect(page.getComponent(RepositoryRemoveDialog).props()).toMatchObject({ repositoryId: 8, workspaceId: 3, name: 'GitCosmos' });
      page.getComponent(RepositoryRemoveDialog).vm.$emit('close'); await flushPromises();
      expect(page.findComponent(RepositoryRemoveDialog).exists()).toBe(false); expect(page.find('.repository-remove-open').exists()).toBe(true);
      await page.get('.repository-remove-open').trigger('click');
      page.getComponent(RepositoryRemoveDialog).vm.$emit('removed'); await flushPromises();
      expect(page.emitted('changed')).toHaveLength(1); expect(page.emitted('close')).toHaveLength(1);
    } finally { page.unmount(); }
  });
  it.each(['repository', 'workspace'] as const)('writes preferences only to the %s selected by the dialog kind', async kind => {
    const page = render(kind, 8, 3);
    try {
      const settings = page.getComponent(PreferenceSettings), store = useApplicationSettings();
      await settings.get('input[type="checkbox"]').setValue(true);
      expect(store.has('diffSigns', { repositoryId: 8 })).toBe(kind === 'repository');
      expect(store.has('diffSigns', { workspaceId: 3 })).toBe(kind === 'workspace');
      expect(store.global.diffSigns).toBe(false);
    } finally { page.unmount(); }
  });

  it('closes on dialog request and keeps settings changes in the dialog', async () => {
    const page = render('workspace', 0, 3);
    page.getComponent(ProfileScopePanel).vm.$emit('changed');
    expect(page.emitted('changed')).toHaveLength(1);
    await page.get('.request-close').trigger('click');
    expect(page.emitted('close')).toHaveLength(1);
  });

  it('forwards a saved repository alias without closing the settings dialog', async () => {
    const page = render('repository', 8, 3);
    try {
      const rename = page.getComponent(ContextRenameCard);
      expect(rename.props()).toMatchObject({ kind: 'repository', repositoryId: 8, workspaceId: 3, contextName: 'GitCosmos' });
      rename.getComponent(InputText).vm.$emit('update:modelValue', ' Renamed repository ');
      await rename.get('form').trigger('submit');
      expect(useExplorerAppearance().name(8, 'GitCosmos')).toBe('Renamed repository');
      expect(page.emitted('changed')).toEqual([[]]);
      expect(page.emitted('close')).toBeUndefined();
      expect(page.get('[role="dialog"]').attributes('aria-label')).toBe('Configurações do repositório');
      expect(rename.get('[role="status"]').text()).toContain('Nome atualizado');
    } finally { page.unmount(); }
  });

  it('opens a separate help dialog with the profile explanation and only a close action', async () => {
    const page = render('repository', 8, 3, document.body);
    try {
      await page.get('.settings-help').trigger('click');
      await flushPromises();
      expect(page.get('.settings-help').attributes('aria-expanded')).toBe('true');
      const copy = document.body.querySelector<HTMLElement>('.profile-help-copy');
      expect(copy).not.toBeNull();
      expect(copy?.textContent).toContain('Perfil A');
      const helpDialog = page.findAllComponents(Dialog).find(dialog => dialog.props('header') === 'Sobre os perfis Git');
      expect(helpDialog?.props('closable')).toBe(false);
      helpDialog?.vm.$emit('update:visible', false);
      await flushPromises();
      expect(page.get('.settings-help').attributes('aria-expanded')).toBe('false');
      await page.get('.settings-help').trigger('click');
      await flushPromises();
      const close = document.body.querySelector<HTMLButtonElement>('.profile-help-close');
      expect(close?.textContent).toBe('Fechar');
      close?.click();
      await flushPromises();
      expect(page.get('.settings-help').attributes('aria-expanded')).toBe('false');
      expect(document.body.querySelector('.profile-help-copy')).toBeNull();
      expect(document.body.querySelector('.profile-help-close')).toBeNull();
    } finally {
      page.unmount();
    }
  });
});
