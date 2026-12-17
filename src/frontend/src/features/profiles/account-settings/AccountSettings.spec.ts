import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { GitAccountApiService, type GitAccount } from '../../../core/profiles/git-account-api.service';
import { GitProfileApiService } from '../../../core/profiles/git-profile-api.service';
import { ApiError } from '../../../core/api/api-error';
import AccountSettings from './AccountSettings.vue';
import ProfileEditor from '../profile-editor/ProfileEditor.vue';
import GitHubLoginDialog from './GitHubLoginDialog.vue';
import AccountConnectionHelpDialog from './AccountConnectionHelpDialog.vue';
import helpIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-help-cosmic-violet.svg';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import RepositoryCloneForm from '../../workspaces/repository-clone-form/RepositoryCloneForm.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import {ref} from 'vue';
import {settingsSessionKey} from '../../settings/settings-session';
import {useUserPreferences} from '../../../core/settings/user-preferences.store';
import {useAccountNotifications} from '../../../core/profiles/account-notifications.store';
const account: GitAccount = { id: 1, name: 'Work', provider: 'github', serverUrl: 'https://github.com', username: 'user', revision: 'revision', connected: true };
const ok = <T,>(result: T | null) => ({ success: true, result, errors: [], messages: [] });
let page: VueWrapper | undefined;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); vi.spyOn(GitAccountApiService.prototype, 'getAll').mockResolvedValue(ok([account])); });
afterEach(() => { page?.unmount(); page = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const dialog = { props: ['visible', 'header'], template: '<section v-if="visible" :data-header="header"><slot/><footer><slot name="footer"/></footer></section>' };
const button = { props: ['label', 'disabled', 'loading'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\', $event)">{{ label }}<slot/></button>' };
const select = { props: ['modelValue', 'options', 'optionLabel', 'optionValue'], emits: ['update:modelValue', 'change'], template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', optionValue ? Number($event.target.value) : $event.target.value); $emit(\'change\')"><option v-for="option in options" :key="optionValue ? option[optionValue] : option" :value="optionValue ? option[optionValue] : option">{{ optionLabel ? option[optionLabel] : option }}</option></select>' };
it('keeps account notification settings in the page draft until saving',async()=>{
 const draft=ref(useUserPreferences().snapshot());page=mount(AccountSettings,{global:{provide:{[settingsSessionKey as symbol]:{draft,busy:ref(false),register:()=>()=>{}}},stubs:{Dialog:dialog,CosmicButton:button,Select:{...select,name:'Select'},CosmicLoadingStatus:true,ProfileEditor:true,RepositoryCloneForm:true,GitHubLoginDialog:true,AccountConnectionHelpDialog:true}}});
 await flushPromises();await page.get('.account-notifications input').setValue(true);expect(draft.value.notificationTargets).toEqual([{id:account.id,name:account.name}]);expect(useAccountNotifications().targets).toEqual([]);await page.get('.account-notifications input').setValue(false);expect(draft.value.notificationTargets).toEqual([]);
 page.getComponent({name:'Select'}).vm.$emit('update:modelValue',60);await page.vm.$nextTick();expect(draft.value.notificationMinutes).toBe(60);expect(useAccountNotifications().minutes).toBe(15);
});
function render() { return page = mount(AccountSettings, { global: { stubs: { Dialog: dialog, CosmicButton: button, Select: select, CosmicLoadingStatus: true, ProfileEditor: true, RepositoryCloneForm: true, GitHubLoginDialog: true, AccountConnectionHelpDialog: true } } }); }
function click(text: string) { const found = page!.findAll('button').find(item => item.text() === text); expect(found).toBeDefined(); return found!.trigger('click'); }
it('groups account actions at the top, separates stored credentials from notifications and uses Fetch for refresh',async()=>{const load=vi.spyOn(GitAccountApiService.prototype,'getAll');render();await flushPromises();const card=page!.get('.account-identity-card');const heading=card.get('.account-card-heading');expect(heading.get('strong').text()).toBe(account.name);expect(heading.findAll('button')).toHaveLength(7);expect(heading.text()).toContain('Reconectar pelo navegador');const notification=card.get('.account-notifications');expect(notification.get('input').attributes('type')).toBe('checkbox');expect(notification.get('span').text()).toBe('Notificações de conexão');expect(notification.text()).not.toContain('Credencial armazenada');expect(card.get('.account-credential-status').text()).toBe('Credencial armazenada');const interval=page!.get('.account-notification-interval');expect(interval.get('.account-interval-select').attributes('aria-label')).toBe('Intervalo de verificação (minutos)');expect(page!.get('.account-notification-settings').get('.account-notification-help').text()).toContain('Opcional');const refresh=page!.get('.account-refresh');expect(refresh.attributes('cosmic-icon')).toBe('fetch');expect(refresh.attributes('aria-label')).toBe('Atualizar lista');await refresh.trigger('click');await flushPromises();expect(load).toHaveBeenCalledTimes(2);});
it('assigns the supplied account/profile icons while preserving accessible action names',async()=>{render();await flushPromises();for(const [label,icon] of [['Entrar com GitHub','login'],['Adicionar / atualizar conta','profile-add'],['Editar perfil','profile-edit'],['Cadastrar novo perfil','profile-add'],['Testar conexão','profile-check'],['Desconectar','logout'],['Remover conta','profile-remove'],['Reconectar pelo navegador','login']]){const action=page!.get(`[aria-label="${label}"]`);expect(action.attributes('title')).toBe(label);expect(action.attributes('cosmic-icon')).toBe(icon);}});
it('opens account connection help from the existing Cosmic question icon and closes without mutating accounts', async () => {
  const load = vi.spyOn(GitAccountApiService.prototype, 'getAll'); const save = vi.spyOn(GitAccountApiService.prototype, 'save'); render(); await flushPromises();
  const help = page!.get('.account-connection-help-open'); expect(help.attributes('aria-label')).toBe('Como conectar contas Git e SSH'); expect(help.attributes('aria-haspopup')).toBe('dialog'); expect(help.get('img').attributes('src')).toBe(helpIcon); expect(help.attributes('aria-expanded')).toBe('false');
  await help.trigger('click'); expect(help.attributes('aria-expanded')).toBe('true'); const view = page!.getComponent(AccountConnectionHelpDialog); expect(view.props('id')).toBe(help.attributes('aria-controls'));
  view.vm.$emit('close'); await flushPromises(); expect(page!.findComponent(AccountConnectionHelpDialog).exists()).toBe(false); expect(load).toHaveBeenCalledTimes(1); expect(save).not.toHaveBeenCalled();
});
it('keeps connection guidance available after the account lookup fails', async () => {
  vi.spyOn(GitAccountApiService.prototype, 'getAll').mockRejectedValue(new ApiError('Offline')); render(); await flushPromises(); expect(page!.get('[role=alert]').text()).toBe('Offline'); await page!.get('.account-connection-help-open').trigger('click'); expect(page!.findComponent(AccountConnectionHelpDialog).exists()).toBe(true);
});
it('opens browser sign-in, refreshes accounts after success and reconnects the explicitly selected account', async () => {
  const load = vi.spyOn(GitAccountApiService.prototype, 'getAll'); render(); await flushPromises(); await click('Entrar com GitHub'); expect(page!.getComponent(GitHubLoginDialog).props('account')).toBeUndefined();
  page!.getComponent(GitHubLoginDialog).vm.$emit('saved', account); await flushPromises(); expect(load).toHaveBeenCalledTimes(2); page!.getComponent(GitHubLoginDialog).vm.$emit('close'); await flushPromises();
  await click('Reconectar pelo navegador'); expect(page!.getComponent(GitHubLoginDialog).props('account')).toEqual(account); page!.getComponent(GitHubLoginDialog).vm.$emit('close'); await flushPromises(); expect(page!.findComponent(GitHubLoginDialog).exists()).toBe(false);
});
it.each([{ ...account, provider: 'azure' }, { ...account, serverUrl: 'https://enterprise.example' }])('does not offer GitHub.com OAuth for another provider or server', async other => {
  vi.spyOn(GitAccountApiService.prototype, 'getAll').mockResolvedValue(ok([other])); render(); await flushPromises(); expect(page!.text()).not.toContain('Reconectar pelo navegador');
});
it('lists metadata, verifies an account and disconnects only after explicit confirmation', async () => {
  const test = vi.spyOn(GitAccountApiService.prototype, 'test').mockResolvedValue(ok(true)); const disconnect = vi.spyOn(GitAccountApiService.prototype, 'disconnect').mockResolvedValue(ok(true));
  render(); await flushPromises(); expect(page!.text()).toContain('user'); await click('Testar conexão'); await flushPromises(); expect(test).toHaveBeenCalledWith(1, expect.any(AbortSignal));
  await click('Desconectar'); expect(disconnect).not.toHaveBeenCalled(); const confirm = page!.findAll('button').filter(item => item.text() === 'Desconectar').at(-1)!; await confirm.trigger('click'); await flushPromises(); expect(disconnect).toHaveBeenCalledWith(account, expect.any(AbortSignal));
});
it('keeps tokens in the form only and clears the editor after saving', async () => {
  const save = vi.spyOn(GitAccountApiService.prototype, 'save').mockResolvedValue(ok(account)); render(); await flushPromises(); await click('Adicionar / atualizar conta');
  const inputs = page!.findAll('form input'); await inputs[0]!.setValue('Work'); await inputs[1]!.setValue('https://github.com'); await inputs[2]!.setValue('user'); await inputs[3]!.setValue('private-fixture');
  await page!.get('form').trigger('submit'); await flushPromises(); expect(save).toHaveBeenCalledWith(expect.objectContaining({ token: 'private-fixture', username: 'user' }), expect.any(AbortSignal)); expect(page!.find('input[type=password]').exists()).toBe(false); expect(localStorage.length).toBe(0);
});
it('edits metadata without returning a saved secret and provides defaults when switching provider', async () => {
  render(); await flushPromises(); await click('Editar perfil'); expect((page!.get('input[type=password]').element as HTMLInputElement).value).toBe('');
  await page!.get('form select').setValue('azure'); expect((page!.get('input[type=url]').element as HTMLInputElement).value).toBe('https://dev.azure.com/');
  await page!.get('form select').setValue('gitea'); expect((page!.get('input[type=url]').element as HTMLInputElement).value).toBe(''); await click('Cancelar'); expect(page!.find('form').exists()).toBe(false);
});
it('browses repository pages, filters names, copies URLs and prepares cloning only with an account profile', async () => {
  const repository = { name: 'user/repo', cloneUrl: 'https://github.com/user/repo.git', webUrl: '' };
  const list = vi.spyOn(GitAccountApiService.prototype, 'repositories').mockResolvedValue(ok({ items: [repository], page: 1, hasMore: true }));
  const clipboard = vi.fn().mockResolvedValue(undefined); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: clipboard } });
  vi.spyOn(GitProfileApiService.prototype, 'getAll').mockResolvedValue(ok([{ id: 7, name: 'P', authorName: 'Author', authorEmail: 'a@example.com', authentication: 'https', host: 'github.com', username: 'user', sshKeyPath: '', revision: '', gitAccountId: 1 }]));
  render(); await flushPromises(); await click('Repositórios'); await flushPromises(); expect(page!.text()).toContain(repository.name); await click('Copiar URL de clone'); await flushPromises(); expect(clipboard).toHaveBeenCalledWith(repository.cloneUrl);
  await click('Próxima'); await flushPromises(); expect(list).toHaveBeenLastCalledWith(1, 2, expect.any(AbortSignal));
  await page!.get('input[type=search]').setValue('missing'); expect(page!.text()).not.toContain(repository.name); await page!.get('input[type=search]').setValue('repo');
  await click('Clonar'); await flushPromises(); expect(page!.findComponent({ name: 'RepositoryCloneForm' }).exists()).toBe(true);
});
it('creates an account-linked profile draft without inventing commit identity', async () => {
  render(); await flushPromises(); await click('Cadastrar novo perfil'); const profile = page!.getComponent(ProfileEditor).props('profile'); expect(profile).toMatchObject({ gitAccountId: 1, authentication: 'https', username: 'user', authorName: '', authorEmail: '' });
});
it.each([new ApiError('Localized'), new Error('private-fixture')])('shows errors without exposing unexpected diagnostics', async cause => {
  vi.spyOn(GitAccountApiService.prototype, 'getAll').mockRejectedValue(cause); render(); await flushPromises(); expect(page!.get('[role=alert]').text()).not.toContain('private-fixture');
});
it('aborts metadata queries when leaving settings', async () => {
  const pending = new Promise<ReturnType<typeof ok<GitAccount[]>>>(() => {}); const load = vi.spyOn(GitAccountApiService.prototype, 'getAll').mockReturnValue(pending);
  render(); const signal = load.mock.calls[0]![0]!; page!.unmount(); page = undefined; expect(signal.aborted).toBe(true);
});
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (cause: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function visibleDialog(header: string) { return page!.findAllComponents(Dialog).find(item => item.props('visible') && item.props('header') === header)!; }
it('removes only after confirmation and allows cancelling through either control', async () => {
  const remove = vi.spyOn(GitAccountApiService.prototype, 'remove').mockResolvedValue(ok(true)); render(); await flushPromises();
  await click('Remover conta'); await visibleDialog('Remover conta').findAll('button')[0]!.trigger('click'); expect(remove).not.toHaveBeenCalled();
  await click('Remover conta'); visibleDialog('Remover conta').vm.$emit('update:visible', false); await flushPromises(); expect(remove).not.toHaveBeenCalled();
  await click('Remover conta'); await visibleDialog('Remover conta').findAll('button').at(-1)!.trigger('click'); await flushPromises(); expect(remove).toHaveBeenCalledWith(account, expect.any(AbortSignal));
});
it('persists notification preferences and handles a disconnected account', async () => {
  vi.spyOn(GitAccountApiService.prototype, 'getAll').mockResolvedValue(ok([{ ...account, connected: false }])); render(); await flushPromises();
  await page!.get('article input[type=checkbox]').setValue(true); await page!.get('.account-settings select').setValue('60');
  expect(JSON.parse(localStorage.getItem('gitcosmos.accountNotifications')!)).toMatchObject({ targets: [{ id: 1, name: 'Work' }] });
  expect(page!.findAll('button').find(item => item.text() === 'Testar conexão')!.attributes('disabled')).toBeDefined();
});
it.each(['close', 'saved'])('clears the account-linked profile editor after %s', async event => {
  render(); await flushPromises(); await click('Cadastrar novo perfil'); page!.getComponent(ProfileEditor).vm.$emit(event); await flushPromises(); expect(page!.findComponent(ProfileEditor).exists()).toBe(false);
});
it('pages back, blocks closing a running clone and refreshes the catalog after cloning', async () => {
  const repository = { name: 'user/repo', cloneUrl: 'https://github.com/user/repo.git', webUrl: '' };
  const list = vi.spyOn(GitAccountApiService.prototype, 'repositories').mockResolvedValue(ok({ items: [repository], page: 2, hasMore: false }));
  vi.spyOn(GitProfileApiService.prototype, 'getAll').mockResolvedValue(ok([{ id: 7, gitAccountId: 1, name: 'Work' } as never]));
  const refresh = vi.spyOn(useExplorerStore(), 'refresh').mockResolvedValue(); render(); await flushPromises(); await click('Repositórios'); await flushPromises();
  await click('Anterior'); await flushPromises(); expect(list).toHaveBeenLastCalledWith(1, 1, expect.any(AbortSignal));
  await click('Clonar'); await flushPromises(); const clone = page!.getComponent(RepositoryCloneForm); clone.vm.$emit('busy', true); await flushPromises();
  visibleDialog('Confirmar clonagem').vm.$emit('update:visible', false); await flushPromises(); expect(page!.findComponent(RepositoryCloneForm).exists()).toBe(true);
  clone.vm.$emit('changed'); expect(refresh).toHaveBeenCalled(); clone.vm.$emit('busy', false); await flushPromises();
  visibleDialog('Confirmar clonagem').vm.$emit('update:visible', false); await flushPromises(); expect(page!.findComponent(RepositoryCloneForm).exists()).toBe(false);
  visibleDialog('Repositórios').vm.$emit('update:visible', false); await flushPromises(); expect(page!.find('input[type=search]').exists()).toBe(false);
});
it('requires an account profile before showing the clone form', async () => {
  vi.spyOn(GitAccountApiService.prototype, 'repositories').mockResolvedValue(ok({ items: [{ name: 'Repo', cloneUrl: 'https://github.com/user/repo.git', webUrl: '' }], page: 1, hasMore: false }));
  vi.spyOn(GitProfileApiService.prototype, 'getAll').mockResolvedValue(ok(null)); render(); await flushPromises(); await click('Repositórios'); await flushPromises(); await click('Clonar'); await flushPromises(); expect(page!.findComponent(RepositoryCloneForm).exists()).toBe(false); expect(visibleDialog('Confirmar clonagem').text()).toContain('perfil');
});
it.each(['load', 'save', 'test', 'repositories'] as const)('reports missing %s results without claiming success', async operation => {
  if (operation === 'load') vi.spyOn(GitAccountApiService.prototype, 'getAll').mockResolvedValue(ok(null));
  else vi.spyOn(GitAccountApiService.prototype, operation).mockResolvedValue(ok(null) as never);
  render(); await flushPromises();
  if (operation === 'save') { await click('Adicionar / atualizar conta'); await page!.get('form').trigger('submit'); }
  if (operation === 'test') await click('Testar conexão');
  if (operation === 'repositories') await click('Repositórios');
  await flushPromises(); expect(page!.find('[role=alert]').exists()).toBe(true);
});
it.each([false, true])('ignores a late save and prevents duplicate saves or dialog closure while busy (failure=%s)', async failed => {
  const pending = deferred<ReturnType<typeof ok<GitAccount>>>(); const save = vi.spyOn(GitAccountApiService.prototype, 'save').mockReturnValue(pending.promise);
  render(); await flushPromises(); await click('Adicionar / atualizar conta'); await page!.get('input[type=password]').setValue('transient-fixture'); const form = page!.get('form'); await form.trigger('submit'); await form.trigger('submit');
  visibleDialog('Adicionar / atualizar conta').vm.$emit('update:visible', false); await flushPromises(); expect(page!.find('form').exists()).toBe(true); expect(save).toHaveBeenCalledTimes(1);
  const signal = save.mock.calls[0]![1]!; page!.unmount(); page = undefined; expect(signal.aborted).toBe(true); if (failed) pending.reject(new Error('late')); else pending.resolve(ok(account)); await flushPromises();
});
it.each([false, true])('ignores late account lookup responses after unmount (failure=%s)', async failed => {
  const pending = deferred<ReturnType<typeof ok<GitAccount[]>>>(); vi.spyOn(GitAccountApiService.prototype, 'getAll').mockReturnValue(pending.promise); render(); page!.unmount(); page = undefined;
  if (failed) pending.reject(new Error('late')); else pending.resolve(ok([account])); await flushPromises();
});
it.each(['test', 'repositories'] as const)('ignores late %s results after leaving settings', async operation => {
  const pending = deferred<ReturnType<typeof ok<never>>>(); vi.spyOn(GitAccountApiService.prototype, operation).mockReturnValue(pending.promise as never); render(); await flushPromises(); await click(operation === 'test' ? 'Testar conexão' : 'Repositórios'); page!.unmount(); page = undefined; pending.resolve(ok(null)); await flushPromises();
});
it('loads accounts through the localized client and can close an unsaved account editor', async () => {
  vi.restoreAllMocks(); const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok([])))); vi.stubGlobal('fetch', fetch); render(); await flushPromises(); expect(fetch).toHaveBeenCalledWith('/api/GitAccount/GetAll', expect.objectContaining({ headers: expect.objectContaining({ 'Accept-Language': 'pt-BR' }) }));
  await click('Atualizar lista'); await flushPromises(); await click('Adicionar / atualizar conta'); visibleDialog('Adicionar / atualizar conta').vm.$emit('update:visible', false); await flushPromises(); expect(page!.find('form').exists()).toBe(false);
});
