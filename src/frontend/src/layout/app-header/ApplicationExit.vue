<script setup lang="ts">
import {onUnmounted,ref} from 'vue';
import CosmicDialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import Footer from '../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import {ApplicationSessionApiService} from '../../core/application/application-session-api.service';
import {useApplicationSession} from '../../core/application/application-session.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import logout from '../../shared/assets/icons/actions/cosmic-violet/git-logout-cosmic-violet.svg';
const i18n=useLanguageStore(),state=useApplicationSession(),api=new ApplicationSessionApiService(()=>i18n.language,i18n.t);
const visible=ref(false),busy=ref(false),error=ref('');let controller:AbortController|undefined;
function open(){error.value='';visible.value=true;}
async function shutdown(){
 if(busy.value)return;busy.value=true;error.value='';const current=new AbortController();controller=current;
 try{
  const session=(await api.getSession(current.signal)).result;if(current.signal.aborted)return;
  if(!session||!session.canShutdown||typeof session.instanceId!=='string'||typeof session.token!=='string')throw new Error(i18n.t('appExitUnavailable'));
  const result=await api.shutdown(session,current.signal);if(current.signal.aborted)return;if(result.result!==true)throw new Error(i18n.t('appExitError'));
  state.stopped=true;
 }catch(cause){if(!current.signal.aborted)error.value=cause instanceof Error?cause.message:i18n.t('appExitError');}
 finally{if(!current.signal.aborted)busy.value=false;}
}
onUnmounted(()=>controller?.abort());
</script>
<template>
 <button type="button" class="icon-action application-exit" :title="i18n.t('appExit')" :aria-label="i18n.t('appExit')" @click="open"><img :src="logout" alt="" aria-hidden="true" width="24" height="24"/></button>
 <CosmicDialog :visible="visible" :header="i18n.t('appExit')" icon="warning" :description="i18n.t('appExitHelp')" :closable="!busy" @update:visible="visible=$event">
  <p v-if="error" role="alert">{{ error }}</p>
  <template #footer><Footer><Button severity="secondary" :disabled="busy" :label="i18n.t('cancel')" @click="visible=false"/><Button severity="danger" :loading="busy" :disabled="busy" :label="i18n.t('appExit')" @click="shutdown"/></Footer></template>
 </CosmicDialog>
</template>
<style scoped>[role=alert]{color:var(--gc-danger)}</style>
