<script setup lang="ts">
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import ProfileScopePanel from '../../profiles/profile-scope-panel/ProfileScopePanel.vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import BranchCommandPreview from './BranchCommandPreview.vue';
import OperationIdentity from '../../../shared/components/operation-identity/OperationIdentity.vue';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
import type { RepositoryBranchRequest } from '../../../core/repositories/models/repository-branch.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const props = defineProps<{ repositoryId: number; workspaceId: number; remote: string }>();
const emit = defineEmits<{ close: []; changed: [message: string]; uncertain: []; busy: [value: boolean] }>();
const i18n = useLanguageStore(); const api = new RepositoryBranchApiService(() => i18n.language, i18n.t);
const name = ref(props.remote); const url = ref(''); const originalUrl = ref('');
const loading = ref(false); const busy = ref(false); const error = ref(''); const connection = ref(''); let controller: AbortController | undefined;
const active = computed(() => busy.value || loading.value); watch(active, value => emit('busy', value));
const changed = computed(() => name.value.trim() !== props.remote || url.value.trim() !== originalUrl.value);
function failure(cause: unknown) { return cause instanceof ApiError ? cause.message : i18n.t('remoteError'); }
function request(operation: RepositoryBranchRequest['operation']): RepositoryBranchRequest { return { repositoryId: props.repositoryId, workspaceId: props.workspaceId, operation, name: props.remote, newName: name.value.trim(), url: url.value.trim(), accountId: '' }; }
async function load() {
 controller?.abort(); const signal = (controller = new AbortController()).signal; loading.value = true; error.value = '';
 try { const response = await api.prepare({ repositoryId: props.repositoryId, workspaceId: props.workspaceId, operation: 'remoteDetails', name: props.remote, newName: '' }, signal); if (!signal.aborted) { if (!response.result?.url) throw new Error(); url.value = originalUrl.value = response.result.url; } }
 catch(cause) { if (!signal.aborted) error.value = failure(cause); }
 finally { if (!signal.aborted) loading.value = false; }
}
async function run(test: boolean) {
 if(active.value || !test && (!name.value.trim() || !changed.value) || !url.value.trim() || !originalUrl.value) return;
 controller?.abort(); const signal = (controller = new AbortController()).signal; busy.value = true; error.value = ''; connection.value = ''; let executing = false;
 try { const value = request(test ? 'remoteTest' : 'remoteEdit'); const prepared = await api.prepare(value, signal); if (signal.aborted) return; if (!prepared.result) throw new Error();
   if(test) connection.value = i18n.t('remoteConnectionOk');
   else { executing = true; const result = await api.execute(value, prepared.result.token, signal); if (signal.aborted) return; if (!result.result) throw new Error(); emit('changed', result.messages.join(' ')); emit('close'); }
 } catch(cause) { if(!signal.aborted) { error.value = failure(cause); if(executing) emit('uncertain'); } }
 finally { if(!signal.aborted) busy.value = false; }
}
function close(){if(!active.value) emit('close');}
watch(url,()=>{connection.value='';});onMounted(load);onUnmounted(()=>controller?.abort());
useLoadingScope(() => loading.value || busy.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template><Dialog :breadcrumb="'GitCosmos / ' + i18n.t('repositoryActions')" icon="remotes" :size="640" visible modal :header="i18n.t('remoteEdit')" class="workspace-action-dialog remote-edit-dialog" :closable="!active" :close-on-escape="!active" @update:visible="close">
<CosmicLoadingStatus :active="busy" />
<OperationIdentity :description="i18n.t('remoteEditDescription')" /><p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="lg" /> {{ i18n.t('branchLoading') }}</p>
<form class="remote-edit-form" @submit.prevent="run(false)"><label>{{ i18n.t('branchRemote') }}<input v-model="name" class="remote-edit-name" maxlength="255" required :disabled="active" /></label><label>{{ i18n.t('remoteRepositoryUrl') }}<input v-model="url" class="remote-edit-url" maxlength="3000" required :disabled="active || !originalUrl" /></label>
<small>{{ i18n.t('remoteUrlHint') }}</small><ProfileScopePanel :repository-id="repositoryId" :workspace-id="workspaceId" :disabled="active" @changed="connection = ''" />
<button class="remote-test" type="button" :disabled="active || !url.trim() || !originalUrl" @click="run(true)" :aria-busy="busy"><CosmicActionIndicator :loading="busy" icon="remotes" />{{ i18n.t('remoteTest') }}</button><p v-if="connection" role="status" class="remote-connection-ok">{{ connection }}</p><p v-if="error" role="alert">{{ error }}</p><button v-if="error && !originalUrl" type="button" @click="load">{{ i18n.t('diffRetry') }}</button>
<BranchCommandPreview v-if="originalUrl" :request="request('remoteEdit')" :disabled="active" /><div class="remote-edit-controls"><button class="remote-edit-submit" type="submit" :disabled="active || !changed || !name.trim() || !url.trim() || !originalUrl" :aria-busy="busy"><CosmicActionIndicator :loading="busy" icon="save" on-primary />{{ i18n.t('remoteSave') }}</button><button type="button" :disabled="active" @click="close">{{ i18n.t('editCancel') }}</button></div></form>
</Dialog></template>
<style scoped>
.remote-edit-form { display: grid; gap: .75rem; margin-top: 1rem; }
label { display: grid; grid-template-columns: 8rem minmax(0,1fr); align-items: center; gap: .75rem; }
input, select { width: 100%; min-width: 0; } small { color: var(--gc-text-muted); }
button { color: var(--gc-text); background: var(--gc-surface-raised); border: 1px solid var(--gc-border); border-radius: .3rem; padding: .4rem .65rem; }
.remote-test { justify-self: start; color: var(--gc-primary); border: 0; background: transparent; }
.remote-edit-controls { display: flex; gap: .5rem; justify-content: flex-end; }
[role='alert'] { color: var(--gc-danger); } .remote-connection-ok { color: var(--gc-success); }
@media(max-width:560px) { label { grid-template-columns: 1fr; } }
</style>
