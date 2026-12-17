<script setup lang="ts">
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { computed,ref,onMounted,onUnmounted } from 'vue';
import Select from 'primevue/select';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { GitProfileApiService } from '../../../core/profiles/git-profile-api.service';
import type { GitProfile } from '../../../core/profiles/git-profile.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { ApiError } from '../../../core/api/api-error';
import ProfileEditor from '../profile-editor/ProfileEditor.vue';
import ProfileScopePanel from '../profile-scope-panel/ProfileScopePanel.vue';
import AuthorAvatar from '../../../shared/components/author-avatar/AuthorAvatar.vue';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import fetchIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-fetch-cosmic-violet.svg';
import CosmicActionIcon from '../../../shared/components/cosmic-loading/CosmicActionIcon.vue';
const i18n=useLanguageStore();const explorer=useExplorerStore();const api=new GitProfileApiService(()=>i18n.language,i18n.t);const profiles=ref<GitProfile[]>([]);const error=ref('');const loading=ref(false);const busy=ref(false);const edit=ref<GitProfile|null>();const deleting=ref<GitProfile>();const scope=ref('workspace');const target=ref(0);let controller:AbortController|undefined;
async function load(){controller?.abort();const signal=(controller=new AbortController()).signal;loading.value=true;error.value='';try{const result=await api.getAll(signal);if(!signal.aborted){if(!Array.isArray(result.result))throw new Error();profiles.value=result.result;}}catch(cause){if(!signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('profilesError');}finally{if(!signal.aborted)loading.value=false;}}
const appearance=useExplorerAppearance();
const scopeOptions=computed(()=>[{value:'workspace',label:i18n.t('workspaces')},{value:'repository',label:i18n.t('repositoriesMetric')}]);
const targetOptions=computed(()=>[{id:0,name:i18n.t('profileSelectTarget')},...(scope.value==='workspace'?explorer.index.workspaces:explorer.index.repositories.map(repo=>({...repo,name:appearance.name(repo.id,repo.name)})))]);
async function remove(){if(busy.value||!deleting.value)return;busy.value=true;error.value='';const signal=(controller=new AbortController()).signal;try{const result=await api.remove(deleting.value.id,deleting.value.revision,signal);if(!signal.aborted){if(!result.result)throw new Error();deleting.value=undefined;busy.value=false;await load();}}catch(cause){if(!signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('profilesError');}finally{if(!signal.aborted)busy.value=false;}}
onMounted(load);onUnmounted(()=>controller?.abort());
useLoadingScope(() => loading.value || busy.value, { label: 'loadingOperation' });
</script>
<template>
  <section class="settings-panel profile-settings">
<CosmicLoadingStatus :active="loading || busy" compact />
    <h2>{{ i18n.t('profilesTitle') }}</h2>
    <p>{{ i18n.t('profilesSecurity') }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <section class="profile-settings-card" :aria-label="i18n.t('profileListSection')">
      <header class="profile-settings-card-heading">
        <h3>{{ i18n.t('profileListSection') }}</h3>
        <button class="profile-refresh" type="button" :aria-label="i18n.t('workspaceRefresh')" :title="i18n.t('workspaceRefresh')" :aria-busy="loading" :disabled="loading || busy" @click="load">
          <CosmicProgressSpinner v-if="loading" variant="ring" size="sm" />
          <img v-else :src="fetchIcon" alt="" aria-hidden="true" />
        </button>
      </header>
      <div class="profile-create-card">
        <button class="profile-icon-action" type="button" :aria-label="i18n.t('profileCreate')" :title="i18n.t('profileCreate')" :disabled="loading || busy" @click="edit = null"><CosmicActionIcon icon="profile-add" /></button>
        <p>{{ i18n.t('profileCreateHelp') }}</p>
      </div>
      <p v-if="!loading && !profiles.length">{{ i18n.t('profilesEmpty') }}</p>
      <ul v-else>
        <li v-for="profile in profiles" :key="profile.id">
          <span class="profile-identity"><AuthorAvatar :name="profile.authorName" :email="profile.authorEmail" /><span><strong>{{ profile.name }}</strong> · {{ profile.authorName }} &lt;{{ profile.authorEmail }}&gt;</span></span>
          <span class="profile-row-actions">
            <button class="profile-icon-action" type="button" :aria-label="i18n.t('profileEdit')" :title="i18n.t('profileEdit')" :disabled="busy" @click="edit = profile"><CosmicActionIcon icon="profile-edit" /></button>
            <button class="profile-icon-action" type="button" :aria-label="i18n.t('profileDelete')" :title="i18n.t('profileDelete')" :disabled="busy" @click="deleting = profile"><CosmicActionIcon icon="profile-remove" /></button>
          </span>
        </li>
      </ul>
      <footer class="profile-avatar-footer"><p class="profile-avatar-help">{{ i18n.t('profileGravatarHelp') }} <a href="https://gravatar.com/" target="_blank" rel="noopener noreferrer">{{ i18n.t('profileGravatarLink') }}</a></p></footer>
    </section>
    <section class="profile-settings-card" :aria-label="i18n.t('profileBindingSection')">
      <h3>{{ i18n.t('profileBindingSection') }}</h3>
      <Select v-model="scope" class="profile-target-kind" :aria-label="i18n.t('profileBindings')" :options="scopeOptions" option-label="label" option-value="value" @update:model-value="target = 0" />
      <Select v-model="target" class="profile-target" :aria-label="i18n.t('profileTarget')" :options="targetOptions" option-label="name" option-value="id" />
      <ProfileScopePanel v-if="target" :repository-id="scope === 'repository' ? target : 0" :workspace-id="scope === 'workspace' ? target : 0" />
    </section>
  </section>
  <ProfileEditor v-if="edit !== undefined" :profile="edit || undefined" @close="edit = undefined" @saved="load" />
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('profilesTitle')" icon="warning" :visible="!!deleting" modal :header="i18n.t('profileDelete')" :closable="!busy" class="workspace-action-dialog" @update:visible="!busy && (deleting = undefined)">
    <p>{{ deleting?.name }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <button type="button" :disabled="busy" @click="remove">{{ i18n.t('profileDelete') }}</button>
    <button type="button" :disabled="busy" @click="deleting = undefined">{{ i18n.t('editCancel') }}</button>
  </Dialog>
</template>

<style scoped>
.profile-settings-card { display: grid; gap: .8rem; width: 100%; padding: 1rem; border: 1px solid var(--gc-border); border-radius: .6rem; background: var(--gc-surface-raised); }
.profile-settings-card h3 { margin: 0; font-size: 1rem; }
.profile-settings-card-heading { display: flex; align-items: center; justify-content: space-between; gap: .6rem; }
.profile-create-card { display:flex; align-items:center; gap:.75rem; flex-wrap:wrap; padding-block:.5rem; border-bottom:1px solid var(--gc-border); }
.profile-create-card p { margin:0; color:var(--gc-text-muted); }
.profile-settings-card ul { width: 100%; margin: 0; padding-left: 1.25rem; }
.profile-settings-card li { display: flex; align-items: center; justify-content: space-between; gap: .6rem; flex-wrap: wrap; margin-block: .5rem; }
.profile-row-actions { display: flex; gap: .35rem; }
.profile-identity { display:flex; align-items:center; gap:.65rem; min-width:0; overflow-wrap:anywhere; }
.profile-identity :deep(.author-avatar) { width:40px; height:40px; flex-basis:40px; font-size:.9rem; }
.profile-avatar-footer { border-top:1px solid var(--gc-border); padding-top:.6rem; }
.profile-avatar-help { margin:0; color:var(--gc-text-muted); font-size:.7rem; line-height:1.4; }
button, select { padding: .4rem .6rem; background: var(--gc-surface); color: var(--gc-text); border: 1px solid var(--gc-border); border-radius: .3rem; }
.profile-refresh { display:inline-flex; align-items:center; justify-content:center; width:2.5rem; height:2.5rem; padding:.5rem; flex-shrink:0; }
.profile-refresh img { width:24px; height:24px; }
.profile-icon-action { display:inline-flex; align-items:center; justify-content:center; width:2.5rem; height:2.5rem; padding:.5rem; }
.profile-icon-action:hover:not(:disabled) { border-color:var(--gc-violet); background:var(--gc-surface-raised); }
.profile-refresh:hover:not(:disabled) { background:var(--gc-surface-raised); border-color:var(--gc-violet); }
[role=alert] { color: var(--gc-danger); }
</style>
