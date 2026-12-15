<script setup lang="ts">
import {computed,onUnmounted,ref,watch} from 'vue';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import Footer from '../../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import Command from '../../../shared/components/cosmic-dialog/CosmicDialogCommand.vue';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import Loading from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import {useLoadingScope} from '../../../shared/composables/use-loading-scope';
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
import {ApiError} from '../../../core/api/api-error';
import {gitOperationErrorEvent} from '../../../core/api/git-operation-error';
import {useRepositoryActions} from '../../../core/repositories/repository-actions.store';
import {RepositoryAdvancedApiService,type AdvancedInfo,type AdvancedPlan,type AdvancedRequest,type AdvancedResult} from '../../../core/repositories/repository-advanced-api.service';
const props=defineProps<{repositoryId:number;workspaceId:number}>();
const emit=defineEmits<{close:[];busy:[value:boolean]}>();
const i18n=useLanguageStore(),actions=useRepositoryActions();
const api=new RepositoryAdvancedApiService(()=>i18n.language,i18n.t);
const kinds=['status','reflog','unreachable','flowInit','lfsTrack','lfsLocks','lfsFetch','lfsPull','lfsPrune','lfsUninstall','patch','bisectStart','bisectGood','bisectBad','bisectSkip','bisectReset','fetch','pull','checkout'] as const;
const kind=ref<typeof kinds[number]>('status');
const options=computed(()=>kinds.map(value=>({value,label:i18n.t(`a9_${value}`)})));
const values=ref({reference:'',good:'',production:'main',development:'develop',featurePrefix:'feature/',releasePrefix:'release/',hotfixPrefix:'hotfix/',pattern:'',patch:'',paths:[] as string[],staged:false,remote:'origin',allRemotes:false,prune:false,tags:'auto',pullStrategy:'ffOnly',autoStash:false,updateSubmodules:useApplicationSettings().resolve(props).updateSubmodulesAfterCheckout,confirm:false});
const busy=ref(false),error=ref(''),info=ref<AdvancedInfo>(),plan=ref<AdvancedPlan>(),result=ref<AdvancedResult>(),page=ref(0);
const readOnly=computed(()=>['status','reflog','unreachable','lfsLocks'].includes(kind.value));
const locked=computed(()=>busy.value||!!plan.value);
let controller:AbortController|undefined,reviewed:AdvancedRequest|undefined,disposed=false;
function request():AdvancedRequest{return{repositoryId:props.repositoryId,workspaceId:props.workspaceId,operation:kind.value,...values.value,paths:[...values.value.paths],page:page.value};}
async function run(execute=false){
 if(busy.value)return;
 const captured=execute?reviewed:request();if(!captured||execute&&!plan.value)return;
 controller=new AbortController();const signal=controller.signal;busy.value=true;error.value='';result.value=undefined;
 try{
  if(execute){
   const response=await api.execute(captured,plan.value!.token,signal);if(signal.aborted)return;
   if(!response.result)throw new ApiError(i18n.t('branchError'));result.value=response.result;plan.value=undefined;reviewed=undefined;
   const failed=response.result.steps.find(step=>!step.success);
   if(failed&&!response.result.authenticationRequired)window.dispatchEvent(new CustomEvent(gitOperationErrorEvent,{detail:{message:failed.output}}));
   await actions.invalidate(props.repositoryId);
  }else if(readOnly.value){const response=await api.read(captured,signal);if(!signal.aborted){if(!response.result)throw new ApiError(i18n.t('branchError'));info.value=response.result;}}
  else{const response=await api.prepare(captured,signal);if(!signal.aborted){if(!response.result)throw new ApiError(i18n.t('branchError'));plan.value=response.result;reviewed=captured;}}
 }catch(cause){if(!signal.aborted){error.value=cause instanceof ApiError?cause.message:i18n.t('branchError');if(execute){plan.value=undefined;reviewed=undefined;await actions.invalidate(props.repositoryId);}}}
 finally{
  if(execute){discard();if(signal.aborted&&!disposed){error.value=i18n.t('a9_partial');await actions.invalidate(props.repositoryId);}}
  if(!disposed)busy.value=false;
 }
}
function discard(){plan.value=undefined;reviewed=undefined;}
async function importPatch(event:Event){
 const file=(event.target as HTMLInputElement).files?.[0];if(!file)return;
 if(file.size>1_000_000){error.value=i18n.t('a9_patchSize');return;}
 try{const text=await file.text();if(!disposed)values.value.patch=text;}catch{if(!disposed)error.value=i18n.t('branchError');}
}
watch(kind,()=>{discard();info.value=undefined;result.value=undefined;error.value='';values.value.paths=[];values.value.confirm=false;values.value.allRemotes=false;values.value.autoStash=false;page.value=0;});
watch(busy,value=>emit('busy',value));
onUnmounted(()=>{disposed=true;controller?.abort();emit('busy',false);});
useLoadingScope(()=>busy.value,{label:'loadingOperation',repositoryId:()=>props.repositoryId});
</script>
<template>
 <Dialog :visible="true" extended icon="advanced" :header="i18n.t('a9_title')" :breadcrumb="'GitCosmos / '+i18n.t('repositoryActions')" :closable="!busy" @update:visible="emit('close')">
  <Loading :active="busy" />
  <div class="advanced-fields">
   <label>{{ i18n.t('wbOperation') }}<Select v-model="kind" :options="options" option-label="label" option-value="value" :disabled="locked" /></label>
   <template v-if="kind==='flowInit'">
    <label v-for="field in (['production','development','featurePrefix','releasePrefix','hotfixPrefix'] as const)" :key="field">{{ i18n.t(`a9_${field}`) }}<InputText v-model="values[field]" :disabled="locked" maxlength="255" /></label>
   </template>
   <label v-if="['pull','checkout','bisectStart'].includes(kind)">{{ i18n.t(kind==='bisectStart'?'a9_bad':'a9_reference') }}<InputText v-model="values.reference" :disabled="locked" maxlength="255" /></label>
   <label v-if="kind==='bisectStart'">{{ i18n.t('a9_good') }}<InputText v-model="values.good" :disabled="locked" maxlength="255" /></label>
   <label v-if="kind==='lfsTrack'">{{ i18n.t('a9_pattern') }}<InputText v-model="values.pattern" :disabled="locked" maxlength="255" placeholder="*.psd" /></label>
   <label v-if="['lfsFetch','lfsPull','lfsLocks','fetch','pull'].includes(kind)">{{ i18n.t('wbRemote') }}<InputText v-model="values.remote" :disabled="locked||kind==='fetch'&&values.allRemotes" maxlength="255" /></label>
   <template v-if="kind==='fetch'">
    <label class="check"><input v-model="values.allRemotes" type="checkbox" :disabled="locked" />{{ i18n.t('a9_allRemotes') }}</label>
    <label class="check"><input v-model="values.prune" type="checkbox" :disabled="locked" />Prune</label>
    <label>{{ i18n.git('Tags') }}<Select v-model="values.tags" :options="[{value:'auto',label:i18n.t('a9_auto')},{value:'all',label:i18n.t('batchAll')},{value:'none',label:i18n.t('a9_none')}]" option-label="label" option-value="value" :disabled="locked" /></label>
   </template>
   <label v-if="kind==='pull'">{{ i18n.t('a9_strategy') }}<Select v-model="values.pullStrategy" :options="[{value:'ffOnly',label:i18n.git('Fast-forward only')},{value:'merge',label:i18n.git('Merge')},{value:'rebase',label:i18n.git('Rebase')}]" option-label="label" option-value="value" :disabled="locked" /></label>
   <template v-if="kind==='pull'"><label class="check"><input v-model="values.autoStash" type="checkbox" :disabled="locked"/>{{ i18n.t('pullAutoStash') }}</label><small>{{ i18n.t('pullStashHelp') }}</small></template>
   <label v-if="kind==='checkout'" class="check"><input v-model="values.updateSubmodules" type="checkbox" :disabled="locked" />{{ i18n.t('a9_updateSubmodules') }}</label>
  </div>
  <section v-if="kind==='patch'" class="patch-editor">
   <label>{{ i18n.t('a9_patch') }}<input type="file" accept=".patch,.diff,text/plain" :disabled="locked" @change="importPatch" /></label>
   <Textarea v-model="values.patch" :aria-label="i18n.t('a9_patch')" rows="10" :disabled="locked" maxlength="1000000" />
   <label class="check"><input v-model="values.staged" type="checkbox" :disabled="locked" />{{ i18n.t('a9_staged') }}</label>
   <label>{{ i18n.t('a9_paths') }}<Textarea :model-value="values.paths.join('\n')" :disabled="locked" rows="3" @update:model-value="values.paths=($event??'').split('\n').map(path=>path.trim()).filter(Boolean)" /></label>
  </section>
  <p class="warning">{{ i18n.t('a9_warning') }}</p>
  <label v-if="['lfsPrune','lfsUninstall'].includes(kind)" class="check"><input v-model="values.confirm" type="checkbox" :disabled="locked" />{{ i18n.t('a9_confirm') }}</label>
  <p v-if="error" role="alert">{{ error }}</p>
  <section v-if="info" class="advanced-info">
   <p>Git Flow: {{ i18n.t(info.flowAvailable?'a9_available':'a9_missing') }} · Git LFS: {{ i18n.t(info.lfsAvailable?'a9_available':'a9_missing') }}</p>
   <p>HEAD: <code>{{ info.head }}</code></p><pre v-if="info.bisect">{{ info.bisect }}</pre><pre v-if="info.events">{{ info.events }}</pre>
   <div v-if="kind==='reflog'||kind==='unreachable'" class="advanced-pages"><Button :disabled="busy||page===0" :label="i18n.t('a9_previous')" @click="page--;run()" /><span>{{ page+1 }}</span><Button :disabled="busy||!info.hasMore" :label="i18n.t('a9_next')" @click="page++;run()" /></div>
  </section>
  <section v-if="plan" class="advanced-plan"><Command :command="plan.commands.join('\n')" /><pre v-if="plan.paths.length">{{ plan.paths.join('\n') }}</pre></section>
  <section v-if="result" class="advanced-results" role="status"><p>{{ i18n.t(result.success?'a9_completed':'a9_partial') }}</p><article v-for="(step,index) in result.steps" :key="index"><strong>{{ index+1 }} · {{ i18n.t(step.success?'a9_completed':'a9_failed') }}</strong><pre>{{ step.command + '\n' + step.output }}</pre></article></section>
  <Footer>
   <Button severity="secondary" :label="i18n.t('editCancel')" :disabled="busy" @click="emit('close')" />
   <Button v-if="busy" severity="secondary" :label="i18n.t('a9_cancel')" @click="controller?.abort()" />
   <Button v-else-if="plan" severity="secondary" :label="i18n.t('wbDiscard')" @click="discard" />
   <Button v-if="plan" cosmic-icon="continue" :label="i18n.t('a9_execute')" :loading="busy" :disabled="busy" @click="run(true)" />
   <Button v-else cosmic-icon="search" :label="i18n.t(readOnly?'a9_read':'a9_review')" :loading="busy" :disabled="busy||(['lfsPrune','lfsUninstall'].includes(kind)&&!values.confirm)" @click="run()" />
  </Footer>
 </Dialog>
</template>
<style scoped>
.advanced-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:.6rem}label{display:flex;flex-direction:column;gap:.3rem}.check{flex-direction:row;align-items:center;margin-block:.6rem}.warning{color:var(--gc-warning);font-size:.8rem}.patch-editor{margin-top:.7rem}.patch-editor textarea{width:100%;font-family:var(--gc-font-mono,monospace)}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:45vh;overflow:auto;background:var(--gc-surface);padding:.7rem}code{overflow-wrap:anywhere}[role=alert]{color:var(--gc-danger)}.advanced-pages{display:flex;align-items:center;gap:.7rem}
</style>
