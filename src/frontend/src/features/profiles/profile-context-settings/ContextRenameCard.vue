<script setup lang="ts">
import { computed,onUnmounted,ref,watch } from 'vue';
import InputText from 'primevue/inputtext';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { WorkspaceApiService } from '../../../core/workspaces/workspace-api.service';
import { ApiError } from '../../../core/api/api-error';
const props=defineProps<{kind:'repository'|'workspace';repositoryId?:number;workspaceId?:number;contextName:string}>();
const emit=defineEmits<{changed:[]}>();
const appearance=useExplorerAppearance(),explorer=useExplorerStore(),i18n=useLanguageStore();
const api=new WorkspaceApiService(()=>i18n.language,i18n.t),name=ref(''),busy=ref(false),error=ref(''),saved=ref(false);
const title=computed(()=>i18n.t(props.kind==='repository'?'repositoryRename':'renameWorkspace'));
let request:AbortController|undefined;
watch(()=>[props.repositoryId,props.workspaceId,props.contextName,props.kind],()=>{name.value=props.kind==='repository'?appearance.name(props.repositoryId??0,props.contextName):props.contextName;saved.value=false;},{immediate:true});
async function save(){
  const value=name.value.trim();if(busy.value||!value||value.length>100)return;error.value='';saved.value=false;
  if(props.kind==='repository'){appearance.names['repository:'+props.repositoryId]=value;saved.value=true;emit('changed');return;}
  const current=new AbortController();request=current;busy.value=true;
  try{const result=(await api.updateWorkspace({id:props.workspaceId!,name:value},current.signal)).result;if(current.signal.aborted)return;if(!result)throw new Error();await explorer.refresh();if(!current.signal.aborted){saved.value=true;emit('changed');}}
  catch(cause){if(!current.signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('explorerActionError');}
  finally{if(!current.signal.aborted)busy.value=false;}
}
onUnmounted(()=>request?.abort());
</script>
<template><section class="context-rename-card" :aria-label="title"><h2>{{ title }}</h2><form @submit.prevent="save"><label>{{ i18n.t(kind==='repository'?'repositoryDisplayName':'workspaceName') }}<InputText v-model="name" required maxlength="100" :disabled="busy" /></label><Button type="submit" cosmic-icon="rename" :label="i18n.t('saveWorkspace')" :disabled="busy||!name.trim()" :loading="busy" /></form><p v-if="error" role="alert">{{ error }}</p><p v-if="saved" role="status">{{ i18n.t('wNameSaved') }}</p></section></template>
<style scoped>.context-rename-card{margin-top:1rem;padding:1rem;border:1px solid var(--gc-border);border-radius:.65rem;background:var(--gc-surface)}h2{font-size:1rem;margin:0 0 .75rem}form{display:flex;align-items:end;gap:.6rem;flex-wrap:wrap}label{display:grid;gap:.3rem;flex:1;min-width:12rem;font-size:.8rem}[role=alert]{color:var(--gc-danger)}</style>
