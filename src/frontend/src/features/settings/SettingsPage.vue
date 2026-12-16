<script setup lang="ts">
import {onMounted,onUnmounted,provide,ref,computed} from 'vue';
import DesktopSettings from './DesktopSettings.vue';
import GitInstallationSettings from './GitInstallationSettings.vue';
import UserPreferenceSettings from './UserPreferenceSettings.vue';
import PreferenceSettings from './PreferenceSettings.vue';
import ProfileSettings from '../profiles/profile-settings/ProfileSettings.vue';
import AccountSettings from '../profiles/account-settings/AccountSettings.vue';
import SshKeySettings from '../profiles/account-settings/SshKeySettings.vue';
import WorkspaceHistorySettings from './WorkspaceHistorySettings.vue';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
import {settingsSessionKey,type SettingsParticipant} from './settings-session';
import {useSnackbar} from '../../core/notifications/snackbar.store';
const snackbar=useSnackbar();
const i18n=useLanguageStore(),preferences=useUserPreferences();
const busy=ref(false),ready=ref(false),error=ref(''),saved=ref(false),draft=ref(preferences.snapshot());
let baseline=preferences.snapshot();const participants:SettingsParticipant[]=[];let controller:AbortController|undefined,disposed=false;
provide(settingsSessionKey,{busy,draft,register:participant=>{participants.push(participant);return()=>{const index=participants.indexOf(participant);if(index>=0)participants.splice(index,1);};}});
const disabled=computed(()=>busy.value||!ready.value);
async function load(){busy.value=true;error.value='';await preferences.load();if(disposed)return;error.value=preferences.error;if(!error.value){baseline=preferences.snapshot();draft.value=JSON.parse(JSON.stringify(baseline));ready.value=true;}busy.value=false;}
async function save(){
 if(disabled.value)return;busy.value=true;error.value='';saved.value=false;controller=new AbortController();
 try{
  if(participants.some(participant=>!participant.ready()))throw new Error(i18n.t('settingsNotReady'));
  for(const participant of participants)participant.validate();
  for(const participant of participants){await participant.save(controller.signal);if(controller.signal.aborted)return;}
  await preferences.save(JSON.parse(JSON.stringify(draft.value)),controller.signal);if(disposed)return;baseline=preferences.snapshot();draft.value=JSON.parse(JSON.stringify(baseline));saved.value=true;snackbar.show('success',i18n.t('settingsSavedNotice'));
 }catch(cause){if(!disposed){error.value=i18n.t('settingsSaveFailed')+' '+(cause instanceof Error?cause.message:i18n.t('m8Error'));snackbar.show('error',i18n.t('settingsSaveFailed'));}}
 finally{if(!disposed)busy.value=false;}
}
function discard(){if(disabled.value)return;for(const participant of participants)if(participant.ready())participant.discard();draft.value=JSON.parse(JSON.stringify(baseline));preferences.apply(baseline);saved.value=false;error.value='';snackbar.show('info',i18n.t('settingsDiscardedNotice'));}
onMounted(load);onUnmounted(()=>{disposed=true;controller?.abort();});
</script>
<template><section class="settings-page"><h1>{{ i18n.t('settings') }}</h1>
 <div class="settings-page-heading"><p class="page-description">{{ i18n.t('settingsDescription') }}</p><div class="global-settings-actions"><Button severity="secondary" :disabled="disabled" :label="i18n.t('settingsDiscard')" @click="discard"/><Button cosmic-icon="save" :loading="busy" :disabled="disabled" :label="i18n.t('m8Save')" @click="save"/></div></div>
 <p v-if="error" role="alert">{{ error }} <Button v-if="!ready" severity="secondary" :disabled="busy" :label="i18n.t('diffRetry')" @click="load"/></p><p v-if="saved" role="status">{{ i18n.t('m8Saved') }}</p>
 <fieldset :disabled="disabled" :inert="disabled?true:undefined" class="settings-content"><UserPreferenceSettings/><AccountSettings/><DesktopSettings section="identity"/><SshKeySettings/><ProfileSettings/><WorkspaceHistorySettings/><PreferenceSettings exclude-history/><DesktopSettings section="tools"/><GitInstallationSettings/></fieldset>
 <div class="global-settings-actions settings-page-footer"><Button severity="secondary" :disabled="disabled" :label="i18n.t('settingsDiscard')" @click="discard"/><Button cosmic-icon="save" :loading="busy" :disabled="disabled" :label="i18n.t('m8Save')" @click="save"/></div>
 </section></template>
<style scoped>.settings-page-heading{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}.global-settings-actions{display:flex;justify-content:flex-end;gap:.5rem}.settings-page-footer{margin-top:1.5rem}.settings-content{display:grid;gap:1rem;min-width:0;padding:0;margin:0;border:0}[role=alert]{color:var(--gc-danger)}</style>
