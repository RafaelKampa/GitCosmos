<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref} from 'vue';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import Loading from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import {GitInstallationApiService,type GitInstallationSettings,type GitInstallation} from '../../core/settings/git-installation-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useSnackbar} from '../../core/notifications/snackbar.store';
const snackbar=useSnackbar();
const i18n=useLanguageStore(),api=new GitInstallationApiService(()=>i18n.language,i18n.t);
const data=ref<GitInstallationSettings>(),path=ref(''),validation=ref<GitInstallation>(),validatedInput=ref(''),busy=ref(false),error=ref(''),saved=ref(false);
const options=computed(()=>[{value:'',label:i18n.t('m11Automatic')},...(data.value?.installations??[]).map(item=>({value:item.path,label:item.path+' · '+(item.available?item.version:i18n.t('m11Unavailable'))}))]);
const canSave=computed(()=>!busy.value&&validation.value?.available&&validatedInput.value===path.value);
let controller:AbortController|undefined;
async function run(action:(signal:AbortSignal)=>Promise<void>,notifyErrors=false){controller?.abort();const current=new AbortController();controller=current;busy.value=true;error.value='';try{await action(current.signal);}catch(cause){if(!current.signal.aborted){error.value=cause instanceof Error?cause.message:i18n.t('m11Error');if(notifyErrors)snackbar.show('error',error.value);}}finally{if(controller===current)busy.value=false;}}
async function read(signal:AbortSignal){const result=(await api.getSettings(signal)).result;if(signal.aborted)return;if(!result||typeof result.selectedPath!=='string'||!result.active||!Array.isArray(result.installations))throw new Error(i18n.t('m11Error'));data.value=result;path.value=result.selectedPath;}
function load(){return run(read);}
function validate(){validation.value=undefined;saved.value=false;const candidate=path.value;return run(async signal=>{const result=(await api.validate(candidate,signal)).result;if(signal.aborted)return;if(!result)throw new Error(i18n.t('m11Error'));validation.value=result;validatedInput.value=candidate;if(!result.available)error.value=i18n.t('m11Invalid');});}
function save(){if(!canSave.value)return;return run(async signal=>{await api.save(path.value,signal);if(signal.aborted)return;saved.value=true;validation.value=undefined;await read(signal);if(!signal.aborted)snackbar.show('success',i18n.t('m11Restart'));},true);}
function discard(){path.value=data.value?.selectedPath??'';validation.value=undefined;error.value='';saved.value=false;snackbar.show('info',i18n.t('settingsDiscardedNotice'));}
onMounted(load);onUnmounted(()=>controller?.abort());
</script>
<template><section class="git-installation-settings settings-section-card"><h2>{{ i18n.t('m11GitTitle') }}</h2><p>{{ i18n.t('m11GitHelp') }}</p><Loading :active="busy" compact/><p v-if="error" role="alert">{{ error }} <Button v-if="!data" severity="secondary" :label="i18n.t('diffRetry')" @click="load"/></p><template v-if="data"><p>{{ i18n.t('m11Active') }}: <code>{{ data.active.available?data.active.path:i18n.t('m11Unavailable') }}</code> {{ data.active.version }}</p><label>{{ i18n.t('m11Detected') }}<Select v-model="path" :options="options" option-label="label" option-value="value" :aria-label="i18n.t('m11Detected')" :disabled="busy"/></label><label>{{ i18n.t('m11GitPath') }}<InputText v-model="path" maxlength="2000" :disabled="busy"/></label><p v-if="validation?.available" role="status">{{ validation.version }}</p><p v-if="saved||data.restartRequired" role="status">{{ i18n.t('m11Restart') }}</p><div class="git-installation-actions"><Button severity="secondary" :disabled="busy" :label="i18n.t('m11Validate')" @click="validate"/><Button severity="secondary" :disabled="busy" :label="i18n.t('settingsDiscard')" @click="discard"/><Button cosmic-icon="save" :disabled="!canSave" :label="i18n.t('m11SaveGit')" @click="save"/></div></template></section></template>
<style scoped>.settings-section-card{padding:1rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface);min-width:0}h2{font-size:1rem}label{display:grid;gap:.4rem;margin-bottom:.7rem}code{overflow-wrap:anywhere}p{color:var(--gc-text-muted)}[role=alert]{color:var(--gc-danger)}.git-installation-actions{display:flex;justify-content:flex-end;gap:.5rem;flex-wrap:wrap}:deep(.p-select){min-width:0;width:100%}:deep(.p-select-label){overflow:hidden;text-overflow:ellipsis}</style>
