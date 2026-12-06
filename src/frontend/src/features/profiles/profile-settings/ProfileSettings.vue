<script setup lang="ts">
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { ref,onMounted,onUnmounted } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { GitProfileApiService } from '../../../core/profiles/git-profile-api.service';
import type { GitProfile } from '../../../core/profiles/git-profile.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { ApiError } from '../../../core/api/api-error';
import ProfileEditor from '../profile-editor/ProfileEditor.vue';
import ProfileScopePanel from '../profile-scope-panel/ProfileScopePanel.vue';
const i18n=useLanguageStore();const explorer=useExplorerStore();const api=new GitProfileApiService(()=>i18n.language,i18n.t);const profiles=ref<GitProfile[]>([]);const error=ref('');const loading=ref(false);const busy=ref(false);const edit=ref<GitProfile|null>();const deleting=ref<GitProfile>();const scope=ref('workspace');const target=ref(0);let controller:AbortController|undefined;
async function load(){controller?.abort();const signal=(controller=new AbortController()).signal;loading.value=true;error.value='';try{const result=await api.getAll(signal);if(!signal.aborted){if(!Array.isArray(result.result))throw new Error();profiles.value=result.result;}}catch(cause){if(!signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('profilesError');}finally{if(!signal.aborted)loading.value=false;}}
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
    <section class="profile-settings-card profile-create-card" :aria-label="i18n.t('profileCreateSection')">
      <div>
        <h3>{{ i18n.t('profileCreateSection') }}</h3>
        <p>{{ i18n.t('profileCreateHelp') }}</p>
      </div>
      <button type="button" :disabled="loading || busy" @click="edit = null">{{ i18n.t('profileCreate') }}</button>
    </section>
    <section class="profile-settings-card" :aria-label="i18n.t('profileListSection')">
      <header class="profile-settings-card-heading">
        <h3>{{ i18n.t('profileListSection') }}</h3>
        <div>
          <button type="button" :disabled="busy" @click="load">{{ i18n.t('diffRetry') }}</button>
        </div>
      </header>
      <p v-if="!loading && !profiles.length">{{ i18n.t('profilesEmpty') }}</p>
      <ul v-else>
        <li v-for="profile in profiles" :key="profile.id">
          <span><strong>{{ profile.name }}</strong> · {{ profile.authorName }} &lt;{{ profile.authorEmail }}&gt;</span>
          <span class="profile-row-actions">
            <button type="button" :disabled="busy" @click="edit = profile">{{ i18n.t('profileEdit') }}</button>
            <button type="button" :disabled="busy" @click="deleting = profile">{{ i18n.t('profileDelete') }}</button>
          </span>
        </li>
      </ul>
    </section>
    <section class="profile-settings-card" :aria-label="i18n.t('profileBindingSection')">
      <h3>{{ i18n.t('profileBindingSection') }}</h3>
      <select v-model="scope" class="profile-target-kind" :aria-label="i18n.t('profileBindings')" @change="target = 0">
        <option value="workspace">{{ i18n.t('workspaces') }}</option>
        <option value="repository">{{ i18n.t('repositoriesMetric') }}</option>
      </select>
      <select v-model.number="target" class="profile-target" :aria-label="i18n.t('profileTarget')">
        <option :value="0">{{ i18n.t('profileSelectTarget') }}</option>
        <option v-for="item in scope === 'workspace' ? explorer.index.workspaces : explorer.index.repositories" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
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
.profile-settings-card-heading, .profile-settings-card-heading > div { display: flex; align-items: center; justify-content: space-between; gap: .6rem; flex-wrap: wrap; }
.profile-create-card { display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; }
.profile-create-card p { margin:.35rem 0 0; color:var(--gc-text-muted); }
.profile-settings-card ul { width: 100%; margin: 0; padding-left: 1.25rem; }
.profile-settings-card li { display: flex; align-items: center; justify-content: space-between; gap: .6rem; flex-wrap: wrap; margin-block: .5rem; }
.profile-row-actions { display: flex; gap: .35rem; }
button, select { padding: .4rem .6rem; background: var(--gc-surface); color: var(--gc-text); border: 1px solid var(--gc-border); border-radius: .3rem; }
[role=alert] { color: var(--gc-danger); }
</style>
