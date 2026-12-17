<script setup lang="ts">
import { computed,onMounted, onUnmounted, ref, useId } from 'vue';
import Select from 'primevue/select';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { GitAccountApiService, type GitAccount, type SaveGitAccount, type HostedRepositoryPage } from '../../../core/profiles/git-account-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
import { GitProfileApiService } from '../../../core/profiles/git-profile-api.service';
import type { GitProfile } from '../../../core/profiles/git-profile.model';
import ProfileEditor from '../profile-editor/ProfileEditor.vue';
import RepositoryCloneForm from '../../workspaces/repository-clone-form/RepositoryCloneForm.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useAccountNotifications } from '../../../core/profiles/account-notifications.store';
import GitHubLoginDialog from './GitHubLoginDialog.vue';
import AccountConnectionHelpDialog from './AccountConnectionHelpDialog.vue';
import {useSettingsSession} from '../../settings/settings-session';
const settingsSession=useSettingsSession();
import helpIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-help-cosmic-violet.svg';
const i18n = useLanguageStore();
const api = new GitAccountApiService(() => i18n.language, i18n.t);
const profileApi = new GitProfileApiService(() => i18n.language, i18n.t); const explorer = useExplorerStore();
const notifications = useAccountNotifications();
const notificationMinutes=computed({get:()=>settingsSession?settingsSession.draft.value.notificationMinutes:notifications.minutes,set:value=>{if(settingsSession)settingsSession.draft.value.notificationMinutes=value;else notifications.minutes=value;}});
function notificationEnabled(id:number){return settingsSession?settingsSession.draft.value.notificationTargets.some(target=>target.id===id):notifications.enabled(id);}
function toggleNotification(account:GitAccount,value:boolean){if(!settingsSession){notifications.toggle(account,value);return;}settingsSession.draft.value.notificationTargets=settingsSession.draft.value.notificationTargets.filter(target=>target.id!==account.id);if(value)settingsSession.draft.value.notificationTargets.push({id:account.id,name:account.name});}
const draftProfile = ref<GitProfile>(); const clone = ref<{ url: string; account: GitAccount }>(); const cloneProfiles = ref<GitProfile[]>([]); const cloneProfileId = ref<number>(); const cloning = ref(false);
const accounts = ref<GitAccount[]>([]); const form = ref<SaveGitAccount>(); const busy = ref(false); const error = ref(''); const notice = ref('');
const disconnecting = ref<GitAccount>(); const repositories = ref<HostedRepositoryPage>(); const browsing = ref<GitAccount>(); const query = ref('');
const deleting = ref(false);
const githubLogin = ref<{ account?: GitAccount }>();
const helpOpen = ref(false); const helpId = useId();
const providers = ['github', 'azure', 'github-enterprise', 'gitlab', 'gitlab-server', 'gitea', 'bitbucket', 'bitbucket-server'];
const controller = new AbortController();
function failure(cause: unknown) { error.value = cause instanceof ApiError ? cause.message : i18n.t('profilesError'); }
async function load() { const response = await api.getAll(controller.signal); if (!controller.signal.aborted) { if (!Array.isArray(response.result)) throw new Error(); accounts.value = response.result; } }
async function run(action: () => Promise<void>) {
  if (busy.value) return; busy.value = true; error.value = ''; notice.value = '';
  try { await action(); } catch (cause) { if (!controller.signal.aborted) failure(cause); } finally { if (!controller.signal.aborted) busy.value = false; }
}
function edit(account?: GitAccount) { error.value = ''; form.value = account ? { ...account, token: '' } : { id: 0, name: '', provider: 'github', serverUrl: 'https://github.com', username: '', revision: '', token: '' }; }
function providerChanged() { if (!form.value) return; form.value.serverUrl = ({ github: 'https://github.com', azure: 'https://dev.azure.com/', gitlab: 'https://gitlab.com', bitbucket: 'https://bitbucket.org' } as Record<string, string>)[form.value.provider] ?? ''; }
async function save() { await run(async () => { if (!form.value) return; const result = await api.save({ ...form.value }, controller.signal); if (controller.signal.aborted) return; if (!result.result) throw new Error(); form.value.token = ''; form.value = undefined; await load(); }); }
async function disconnect() { await run(async () => { if (!disconnecting.value) return; if (deleting.value) await api.remove(disconnecting.value, controller.signal); else await api.disconnect(disconnecting.value, controller.signal); disconnecting.value = undefined; await load(); }); }
async function test(account: GitAccount) { await run(async () => { const result = await api.test(account.id, controller.signal); if (!result.result) throw new Error(); if (!controller.signal.aborted) notice.value = i18n.t('accountVerified'); }); }
async function browse(account: GitAccount, page = 1) { await run(async () => { const result = await api.repositories(account.id, page, controller.signal); if (controller.signal.aborted) return; if (!result.result) throw new Error(); browsing.value = account; repositories.value = result.result; }); }
async function copy(address: string) { await run(async () => { await navigator.clipboard.writeText(address); notice.value = i18n.t('accountCopied'); }); }
function createProfile(account: GitAccount) { draftProfile.value = { id: 0, name: account.name, authorName: '', authorEmail: '', authentication: 'https', host: new URL(account.serverUrl).hostname, username: account.username, sshKeyPath: '', revision: '', gitAccountId: account.id }; }
async function startClone(account: GitAccount, url: string) { await run(async () => { const result = await profileApi.getAll(controller.signal); cloneProfiles.value = (result.result ?? []).filter(profile => profile.gitAccountId === account.id); cloneProfileId.value = cloneProfiles.value[0]?.id; clone.value = { url, account }; }); }
onMounted(() => void run(load));
onUnmounted(() => { controller.abort(); if (form.value) form.value.token = ''; });
useLoadingScope(() => busy.value, { label: 'loadingOperation' });
</script>
<template>
  <section class="settings-panel account-settings">
    <header class="account-settings-heading"><h2>{{ i18n.t('accountsTitle') }}</h2><button class="account-connection-help-open" type="button" :aria-label="i18n.t('accountHelpTitle')" :title="i18n.t('accountHelpTitle')" aria-haspopup="dialog" :aria-expanded="helpOpen" :aria-controls="helpId" @click="helpOpen = true"><img :src="helpIcon" alt="" aria-hidden="true" /></button></header><p>{{ i18n.t('accountsSecurity') }}</p>
    <div class="account-notification-settings"><label class="account-notification-interval"><span>{{ i18n.t('accountNotificationInterval') }}</span><Select v-model="notificationMinutes" :options="[5, 15, 60]" :aria-label="i18n.t('accountNotificationInterval')" class="account-interval-select" /></label><p class="account-notification-help">{{ i18n.t('accountNotificationHelp') }}</p></div>
    <CosmicLoadingStatus :active="busy" compact />
    <p v-if="error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
    <div class="account-actions"><CosmicButton class="account-profile-action" cosmic-icon="login" :aria-label="i18n.t('githubLogin')" :title="i18n.t('githubLogin')" :label="i18n.t('githubLogin')" :disabled="busy" @click="githubLogin = {}" /><CosmicButton class="account-profile-action" cosmic-icon="profile-add" :aria-label="i18n.t('accountAdd')" :title="i18n.t('accountAdd')" :label="i18n.t('accountAdd')" :disabled="busy" @click="edit()" /><CosmicButton class="account-profile-action account-refresh" cosmic-icon="fetch" :aria-label="i18n.t('workspaceRefresh')" :title="i18n.t('workspaceRefresh')" :label="i18n.t('workspaceRefresh')" :loading="busy" :disabled="busy" @click="run(load)" /></div>
    <p v-if="!busy && !accounts.length">{{ i18n.t('accountsEmpty') }}</p>
    <article v-for="account in accounts" :key="account.id" class="account-card account-identity-card">
      <header class="account-card-heading"><strong>{{ account.name }}</strong>
      <div class="account-actions"><CosmicButton class="account-profile-action" cosmic-icon="profile-edit" :aria-label="i18n.t('profileEdit')" :title="i18n.t('profileEdit')" :label="i18n.t('profileEdit')" severity="secondary" :disabled="busy" @click="edit(account)" /><CosmicButton class="account-profile-action" cosmic-icon="profile-add" :aria-label="i18n.t('profileCreate')" :title="i18n.t('profileCreate')" :label="i18n.t('profileCreate')" severity="secondary" :disabled="busy || !account.connected" @click="createProfile(account)" /><CosmicButton class="account-profile-action" cosmic-icon="profile-check" :aria-label="i18n.t('accountTest')" :title="i18n.t('accountTest')" :label="i18n.t('accountTest')" severity="secondary" :disabled="busy || !account.connected" @click="test(account)" /><CosmicButton :label="i18n.t('repositoriesMetric')" severity="secondary" :disabled="busy || !account.connected" @click="browse(account)" /><CosmicButton class="account-profile-action" cosmic-icon="logout" :aria-label="i18n.t('accountDisconnect')" :title="i18n.t('accountDisconnect')" :label="i18n.t('accountDisconnect')" severity="danger" :disabled="busy || !account.connected" @click="deleting = false; disconnecting = account" /><CosmicButton class="account-profile-action" cosmic-icon="profile-remove" :aria-label="i18n.t('accountRemove')" :title="i18n.t('accountRemove')" :label="i18n.t('accountRemove')" severity="danger" :disabled="busy" @click="deleting = true; disconnecting = account" /><CosmicButton v-if="account.provider === 'github' && account.serverUrl === 'https://github.com'" severity="secondary" class="account-profile-action" cosmic-icon="login" :aria-label="i18n.t('githubLoginReconnect')" :title="i18n.t('githubLoginReconnect')" :label="i18n.t('githubLoginReconnect')" :disabled="busy" @click="githubLogin = { account }" /></div>
      </header>
      <p class="account-metadata">{{ account.provider }} · {{ account.username }} · {{ account.serverUrl }}</p>
      <span class="account-credential-status">{{ i18n.t(account.connected ? 'accountConnected' : 'accountDisconnected') }}</span>
      <label class="account-notifications"><input type="checkbox" :checked="notificationEnabled(account.id)" :disabled="busy" @change="toggleNotification(account, ($event.target as HTMLInputElement).checked)" /><span>{{ i18n.t('accountNotifications') }}</span></label>
    </article>
  </section>
  <Dialog :visible="!!form" :header="i18n.t('accountAdd')" icon="settings" :size="640" :closable="!busy" @update:visible="!busy && (form = undefined)">
    <form v-if="form" class="account-form" @submit.prevent="save">
      <p>{{ i18n.t('accountTokenHelp') }}</p>
      <label>{{ i18n.t('profileName') }}<input v-model="form.name" required maxlength="100" :disabled="busy" /></label>
      <label>{{ i18n.t('accountProvider') }}<Select v-model="form.provider" :options="providers" :disabled="busy" @change="providerChanged" /></label>
      <label>{{ i18n.t('accountServer') }}<input v-model="form.serverUrl" type="url" required :disabled="busy" placeholder="https://dev.azure.com/organization" /></label>
      <label>{{ i18n.t('profileUsername') }}<input v-model="form.username" required maxlength="200" :disabled="busy" autocomplete="off" /></label>
      <label>{{ i18n.t('accountToken') }}<input v-model="form.token" type="password" :required="!form.id" maxlength="1200" :disabled="busy" autocomplete="new-password" /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="account-actions account-footer"><CosmicButton type="button" severity="secondary" :label="i18n.t('editCancel')" :disabled="busy" @click="form.token = ''; form = undefined" /><CosmicButton type="submit" :label="i18n.t('profileSave')" :loading="busy" :disabled="busy" cosmic-icon="save" /></div>
    </form>
  </Dialog>
  <Dialog :visible="!!disconnecting" :header="i18n.t(deleting ? 'accountRemove' : 'accountDisconnect')" icon="warning" :closable="!busy" @update:visible="!busy && (disconnecting = undefined)">
    <p>{{ i18n.t(deleting ? 'accountRemoveHelp' : 'accountDisconnectHelp') }}</p><p>{{ disconnecting?.name }}</p><p v-if="error" role="alert">{{ error }}</p>
    <template #footer><CosmicButton severity="secondary" :label="i18n.t('editCancel')" :disabled="busy" @click="disconnecting = undefined" /><CosmicButton severity="danger" :label="i18n.t(deleting ? 'accountRemove' : 'accountDisconnect')" :loading="busy" :disabled="busy" @click="disconnect" /></template>
  </Dialog>
  <Dialog :visible="!!browsing" :header="i18n.t('repositoriesMetric')" icon="settings" :size="840" :closable="!busy" @update:visible="!busy && (browsing = undefined)">
    <input v-model="query" type="search" :placeholder="i18n.t('accountSearch')" :aria-label="i18n.t('accountSearch')" />
    <p v-if="error" role="alert">{{ error }}</p><p>{{ i18n.t('accountCloneHelp') }}</p>
    <article v-for="repository in repositories?.items.filter(item => item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))" :key="repository.cloneUrl" class="account-card"><span>{{ repository.name }}</span><div class="account-actions"><CosmicButton severity="secondary" :label="i18n.t('accountCopyUrl')" :disabled="busy" @click="copy(repository.cloneUrl)" /><CosmicButton :label="i18n.t('accountClone')" :disabled="busy" @click="browsing && startClone(browsing, repository.cloneUrl)" /></div></article>
    <template #footer><CosmicButton severity="secondary" :label="i18n.t('accountPrevious')" :disabled="busy || !repositories || repositories.page <= 1" @click="browsing && repositories && browse(browsing, repositories.page - 1)" /><CosmicButton severity="secondary" :label="i18n.t('accountNext')" :disabled="busy || !repositories?.hasMore" @click="browsing && repositories && browse(browsing, repositories.page + 1)" /></template>
  </Dialog>
  <AccountConnectionHelpDialog v-if="helpOpen" :id="helpId" @close="helpOpen = false" />
  <GitHubLoginDialog v-if="githubLogin" :account="githubLogin.account" @close="githubLogin = undefined" @saved="run(load)" />
  <ProfileEditor v-if="draftProfile" :profile="draftProfile" @close="draftProfile = undefined" @saved="draftProfile = undefined" />
  <Dialog :visible="!!clone" :header="i18n.t('cloneConfirm')" icon="settings" :size="840" :closable="!cloning" @update:visible="!cloning && (clone = undefined)">
    <p>{{ clone?.account.name }}</p>
    <Select v-model="cloneProfileId" :options="cloneProfiles" option-label="name" option-value="id" :disabled="cloning" :placeholder="i18n.t('accountProfile')" :aria-label="i18n.t('accountProfile')" />
    <p v-if="!cloneProfiles.length">{{ i18n.t('accountNeedProfile') }}</p>
    <RepositoryCloneForm v-if="clone && cloneProfileId" :key="cloneProfileId + clone.url" :workspace-id="0" :disabled="false" :initial-remote-url="clone.url" :profile-id="cloneProfileId" @busy="cloning = $event" @changed="explorer.refresh()" />
  </Dialog>
</template>
<style scoped>
.account-profile-action { width:2.5rem; height:2.5rem; padding:.5rem; flex-shrink:0; }
.account-profile-action :deep(.p-button-label) { display:none; }
.account-settings-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
.account-settings-heading h2 { margin:0; }
.account-connection-help-open { display:inline-flex; align-items:center; justify-content:center; width:2.25rem; height:2.25rem; flex:0 0 auto; padding:.35rem; border:1px solid var(--gc-border); border-radius:.35rem; background:var(--gc-surface-raised); cursor:pointer; }
.account-connection-help-open img { width:1.4rem; height:1.4rem; }
.account-card { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.75rem; padding:1rem; border:1px solid var(--gc-border); border-radius:.6rem; background:var(--gc-surface); margin-block:.6rem; overflow-wrap:anywhere; }
.account-card p { margin:.3rem 0; color:var(--gc-text-muted); }
.account-identity-card { display:grid; grid-template-columns:minmax(0,1fr); justify-content:stretch; width:100%; min-height:10rem; align-content:start; gap:.4rem; margin-block:0; }
.account-card-heading { display:flex; width:100%; align-items:flex-start; justify-content:space-between; flex-wrap:wrap; gap:.6rem 1rem; min-width:0; }
.account-card-heading > strong { padding-top:.55rem; }
.account-card-heading .account-actions { margin-left:auto; justify-content:flex-end; }
.account-card .account-metadata { margin:0; }
.account-settings .account-notifications { display:flex; flex-direction:row; align-items:center; gap:.45rem; width:fit-content; max-width:100%; margin-top:.2rem; }
.account-notifications input { width:1rem; height:1rem; margin:0; flex:0 0 1rem; }
.account-notification-settings { width:100%; }
.account-settings .account-notification-interval { display:flex; flex-direction:row; align-items:center; gap:.65rem; width:fit-content; max-width:100%; flex-wrap:wrap; }
.account-interval-select { width:5.25rem; flex:0 0 5.25rem; }
.account-notification-help { margin:.35rem 0 0; font-size:.7rem; line-height:1.4; color:var(--gc-text-muted); }
.account-actions { display:flex; flex-wrap:wrap; gap:.5rem; }.account-footer { justify-content:flex-end; }
.account-form, .account-form label { display:grid; gap:.5rem; }.account-form { gap:.8rem; }
[role=alert] { color:var(--gc-danger); }
</style>
