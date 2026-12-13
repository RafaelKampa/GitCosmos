<script setup lang="ts">
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { ref,onUnmounted } from 'vue';
import CosmicDialogCommand from '../../../shared/components/cosmic-dialog/CosmicDialogCommand.vue';
import { gitCommand } from '../../../shared/components/cosmic-dialog/git-command-preview';
import FolderPathField from '../../../shared/components/folder-path-field/FolderPathField.vue';
import ProfileScopePanel from '../../profiles/profile-scope-panel/ProfileScopePanel.vue';
import { RepositoryInitializationApiService } from '../../../core/repositories/repository-initialization-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const props=defineProps<{workspaceId:number;disabled?:boolean}>();const emit=defineEmits<{changed:[];busy:[value:boolean]}>();const i18n=useLanguageStore();const api=new RepositoryInitializationApiService(()=>i18n.language,i18n.t);const path=ref('');const branch=ref(useApplicationSettings().resolve(props).mainBranch);const busy=ref(false);const selecting=ref(false);const error=ref('');const complete=ref(false);let controller:AbortController|undefined;
async function initialize(){if(busy.value||selecting.value||props.disabled||complete.value||!path.value.trim()||!branch.value.trim())return;busy.value=true;emit('busy',true);error.value='';complete.value=false;const signal=(controller=new AbortController()).signal;try{const result=await api.initialize({localPath:path.value.trim(),branch:branch.value.trim(),workspaceId:props.workspaceId},signal);if(!signal.aborted){if(!result.result)throw new Error();complete.value=true;emit('changed');}}catch(cause){if(!signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('initError');}finally{if(!signal.aborted){busy.value=false;emit('busy',false);}}}
onUnmounted(()=>controller?.abort());
useLoadingScope(() => busy.value || selecting.value, { label: 'loadingOperation' });
</script>
<template><form class="repository-initialize-form" @submit.prevent="initialize">
<CosmicLoadingStatus :active="busy" /><p>{{i18n.t('initHelp')}}</p><FolderPathField id="initialize-path" v-model="path" :label="i18n.t('repositoryPath')" :help="i18n.t('initHelp')" :disabled="busy||disabled" @busy="selecting=$event;emit('busy',$event)" @error="error=$event"/><label>{{i18n.t('initBranch')}}<input v-model="branch" class="init-branch" required maxlength="255" :disabled="busy||disabled"/></label><ProfileScopePanel :disabled="busy || disabled" :workspace-id="workspaceId"/><p v-if="error" role="alert">{{error}}</p><p v-if="complete" role="status">{{i18n.t('initSuccess')}}</p><CosmicDialogCommand v-if="path.trim() && branch.trim()" :command="gitCommand(['init', '--template=', '--initial-branch=' + branch.trim(), '--', path.trim()])" /><button type="submit" class="init-submit" :disabled="busy||selecting||disabled||!path.trim()||!branch.trim()||complete" :aria-busy="busy"><CosmicActionIndicator :loading="busy" icon="branch" on-primary />{{i18n.t('initializeRepository')}}</button></form></template>
<style scoped>form,label{display:grid;gap:.65rem}[role=alert]{color:var(--gc-danger)}button{padding:.4rem .65rem;background:var(--gc-surface-raised);color:var(--gc-text);border:1px solid var(--gc-border);border-radius:.3rem}</style>
