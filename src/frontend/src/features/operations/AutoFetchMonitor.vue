<script setup lang="ts">
import {onUnmounted,watch} from 'vue';
import {useRoute} from 'vue-router';
import {useApplicationSettings} from '../../core/preferences/application-settings.store';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useOperationStore} from '../../core/operations/operation.store';
import {useBatchOperationStore} from '../../core/repositories/batch-operation.store';
import {useLoadingStore} from '../../core/loading/loading.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import {RepositoryBranchApiService} from '../../core/repositories/repository-branch-api.service';
import {BatchOperationService} from '../../core/repositories/batch-operation.service';
import type {QueueItem} from '../../core/operations/operation.model';
const route=useRoute(),settings=useApplicationSettings(),preferences=useUserPreferences(),explorer=useExplorerStore(),operations=useOperationStore(),batch=useBatchOperationStore(),loading=useLoadingStore(),i18n=useLanguageStore();
const service=new BatchOperationService(new RepositoryBranchApiService(()=>i18n.language,i18n.t),i18n.t);
const controller=new AbortController();let started=false;
function available(){return !controller.signal.aborted&&document.visibilityState==='visible'&&!operations.active.length&&!batch.busy&&!loading.operations.some(item=>item.mutation);}
async function startup(){
 const items:QueueItem[]=[];
 const currentWorkspace=Number(route.params.workspaceId||route.params.id)||0;
 for(const repo of [...explorer.index.repositories]){
  if(!available())break;
  const workspaceId=repo.workspaceIds.includes(currentWorkspace)?currentWorkspace:repo.workspaceIds.length===1?repo.workspaceIds[0]!:0;
  if(!settings.resolve({repositoryId:repo.id,workspaceId}).fetchOnStartup)continue;
  try{
   const row=await service.prepare({...repo,workspaceId},'fetch','',controller.signal);
   if(!available())return;
   if(row.state==='ready'&&row.request&&row.plan)items.push({execution:{request:row.request,token:row.plan.token},profileId:row.profileId??null});
  }catch(cause){if(!controller.signal.aborted)operations.error=cause instanceof Error?cause.message:i18n.t('m8Error');}
 }
 if(!items.length||!available())return;
 try{await operations.submit({id:crypto.randomUUID(),parallelism:1,items});}
 catch(cause){if(!controller.signal.aborted)operations.error=cause instanceof Error?cause.message:i18n.t('m8Error');}
}
watch([()=>preferences.loaded,()=>explorer.loading],()=>{
 if(started||!preferences.loaded||explorer.loading)return;
 started=true;void startup();
},{immediate:true});
onUnmounted(()=>controller.abort());
</script>
<template><span hidden /></template>
