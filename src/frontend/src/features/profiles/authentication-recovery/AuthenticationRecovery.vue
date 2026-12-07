<script setup lang="ts">
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import { ref,onMounted,onUnmounted } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import OperationIdentity from '../../../shared/components/operation-identity/OperationIdentity.vue';
import ProfileEditor from '../profile-editor/ProfileEditor.vue';
import { GitProfileApiService } from '../../../core/profiles/git-profile-api.service';
import type { AuthenticationNotice,GitProfile } from '../../../core/profiles/git-profile.model';
import { authenticationEvent,selectAlternative } from '../../../core/profiles/profile-transport';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
const i18n=useLanguageStore();const api=new GitProfileApiService(()=>i18n.language,i18n.t);const notice=ref<AuthenticationNotice>();const queue:AuthenticationNotice[]=[];const profiles=ref<GitProfile[]>([]);const choice=ref('');const creating=ref(false);const loading=ref(false);const error=ref('');let controller:AbortController|undefined;
async function load(){controller?.abort();const signal=(controller=new AbortController()).signal;loading.value=true;error.value='';try{const result=await api.getAll(signal);if(!signal.aborted){if(!Array.isArray(result.result))throw new Error();profiles.value=result.result;}}catch(cause){if(!signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('profilesError');}finally{if(!signal.aborted)loading.value=false;}}
function receive(event:Event){const incoming=(event as CustomEvent<AuthenticationNotice>).detail;if(!incoming)return;if(notice.value){queue.push(incoming);return;}notice.value=incoming;choice.value='';void load();}
function close(){if(creating.value)return;controller?.abort();loading.value=false;notice.value=queue.shift();choice.value='';if(notice.value)void load();}
function choose(){if(!notice.value||!choice.value||loading.value)return;selectAlternative(notice.value,choice.value,notice.value.operations);close();}
async function created(profile:GitProfile){creating.value=false;await load();choice.value=String(profile.id);}
onMounted(()=>window.addEventListener(authenticationEvent,receive));onUnmounted(()=>{controller?.abort();window.removeEventListener(authenticationEvent,receive);});
useLoadingScope(() => loading.value, { label: 'loadingOperation' });
</script>
<template><Dialog data-cosmic-loading-exempt :breadcrumb="'GitCosmos / ' + i18n.t('profilesTitle')" icon="warning" :size="640" v-if="notice" :visible="!creating" modal :header="i18n.t('profileAccessDenied')" :closable="!creating" @update:visible="close" class="workspace-action-dialog">
<CosmicLoadingStatus :active="loading" /><OperationIdentity :description="i18n.t('profileRecoveryHelp')"/><p role="alert">{{notice.message}}</p><p>{{i18n.t('profileEffective')}}: <strong>{{notice.profileName==='machine'?i18n.t('remoteMachineAccount'):notice.profileName}}</strong></p><p v-if="notice.partial" class="profile-partial">{{i18n.t('profilePartialHelp')}}</p><p v-if="error" role="alert">{{error}} <button type="button" @click="load">{{i18n.t('diffRetry')}}</button></p><label>{{i18n.t('remoteAccount')}}<select v-model="choice" class="profile-recovery-choice" :disabled="loading"><option disabled value="">{{i18n.t('profileChoose')}}</option><option value="machine">{{i18n.t('remoteMachineAccount')}}</option><option v-for="profile in profiles" :key="profile.id" :value="String(profile.id)">{{profile.name}}</option></select></label><div class="profile-controls"><button type="button" class="profile-recovery-create" @click="creating=true">{{i18n.t('profileCreate')}}</button><button type="button" class="profile-recovery-choose" :disabled="loading||!choice" @click="choose">{{i18n.t('profileChooseReturn')}}</button><button type="button" @click="close">{{i18n.t('editCancel')}}</button></div></Dialog><ProfileEditor v-if="creating" @close="creating=false" @saved="created"/></template>
<style scoped>label{display:grid;gap:.4rem}.profile-controls{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}.profile-partial{color:var(--gc-warning)}button{padding:.4rem .65rem;background:var(--gc-surface-raised);color:var(--gc-text);border:1px solid var(--gc-border);border-radius:.3rem}</style>
