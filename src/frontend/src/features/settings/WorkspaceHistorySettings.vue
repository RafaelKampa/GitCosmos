<script setup lang="ts">
import { onMounted,onUnmounted,ref } from 'vue';
import Slider from 'primevue/slider';
import {useSettingsSession} from './settings-session';
const session=useSettingsSession();let original={minutes:5,similarityPercent:80};
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import { useLanguageStore } from '../../core/i18n/language.store';
import { WorkspaceHistoryApiService } from '../../core/workspaces/workspace-history-api.service';
const i18n=useLanguageStore(),api=new WorkspaceHistoryApiService(()=>i18n.language,i18n.t);
const minutes=ref(5),similarity=ref(80),busy=ref(false),ready=ref(false),error=ref(''),saved=ref(false);
let request:AbortController|undefined;
async function load(){request?.abort();const current=new AbortController();request=current;busy.value=true;error.value='';
  try{const result=(await api.getPreferences(current.signal)).result;if(!current.signal.aborted){if(!result)throw new Error(i18n.t('historyError'));minutes.value=result.minutes;similarity.value=result.similarityPercent;original={minutes:minutes.value,similarityPercent:similarity.value};ready.value=true;}}
  catch(cause){if(!current.signal.aborted)error.value=cause instanceof Error?cause.message:i18n.t('historyError');}
  finally{if(request===current)busy.value=false;}
}
async function save(){request?.abort();const current=new AbortController();request=current;busy.value=true;error.value='';saved.value=false;
  try{await api.savePreferences({minutes:minutes.value,similarityPercent:similarity.value},current.signal);if(!current.signal.aborted)saved.value=true;}
  catch(cause){if(!current.signal.aborted)error.value=cause instanceof Error?cause.message:i18n.t('historyError');}
  finally{if(request===current)busy.value=false;}
}
const unregister=session?.register({ready:()=>ready.value,validate:()=>{if(minutes.value<0||minutes.value>60||similarity.value<0||similarity.value>100)throw new Error(i18n.t('m8Error'));},save:async()=>{if(minutes.value===original.minutes&&similarity.value===original.similarityPercent)return;await save();if(error.value)throw new Error(error.value);original={minutes:minutes.value,similarityPercent:similarity.value};},discard:()=>{minutes.value=original.minutes;similarity.value=original.similarityPercent;error.value='';saved.value=false;}});
onMounted(load);onUnmounted(()=>{request?.abort();unregister?.();});
</script>
<template>
  <section class="workspace-history-settings surface-card" :aria-busy="busy"><h2>{{ i18n.t('whSettings') }}</h2><p>{{ i18n.t('whSettingsHelp') }}</p>
    <form @submit.prevent="!session && save()"><label id="batch-time-label" for="batch-time">{{ i18n.t('whWindow') }}: <strong>{{ minutes }} min</strong></label><Slider id="batch-time" v-model="minutes" :min="0" :max="60" :step="1" :disabled="busy||!ready" aria-labelledby="batch-time-label" />
      <label id="batch-similarity-label" for="batch-similarity">{{ i18n.t('whSimilarity') }}: <strong>{{ similarity }}%</strong></label><Slider id="batch-similarity" v-model="similarity" :min="0" :max="100" :step="1" :disabled="busy||!ready" aria-labelledby="batch-similarity-label" />
      <small>{{ i18n.t('whSettingsDetail') }}</small><p v-if="error" role="alert">{{ error }}</p><p v-if="saved" role="status">{{ i18n.t('whSaved') }}</p><div class="history-settings-actions"><Button v-if="!ready" type="button" :label="i18n.t('diffRetry')" :disabled="busy" @click="load" /><Button v-if="!session" type="submit" cosmic-icon="save" :label="i18n.t('whSave')" :disabled="busy||!ready" /></div>
    </form>
  </section>
</template>
<style scoped>
.workspace-history-settings{padding:1.5rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface);margin-top:1rem}.workspace-history-settings h2{margin-top:0}.workspace-history-settings p{color:var(--gc-text-muted);font-size:.85rem}.workspace-history-settings form{display:grid;gap:1rem}.workspace-history-settings label{display:flex;justify-content:space-between;font-size:.85rem}.workspace-history-settings :deep(.p-slider){margin-inline:.5rem}.workspace-history-settings small{color:var(--gc-text-muted);font-size:.75rem;line-height:1.5}.history-settings-actions{display:flex;justify-content:flex-end;gap:.5rem}.workspace-history-settings [role=alert]{color:var(--gc-danger)}
</style>
