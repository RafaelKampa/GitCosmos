<script setup lang="ts">
import {onMounted,onUnmounted} from 'vue';
import {useRoute} from 'vue-router';
import {useApplicationSettings} from '../../core/preferences/application-settings.store';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useOperationStore} from '../../core/operations/operation.store';
import {useBatchOperationStore} from '../../core/repositories/batch-operation.store';
import {useLoadingStore} from '../../core/loading/loading.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import {RepositoryBranchApiService} from '../../core/repositories/repository-branch-api.service';
import {BatchOperationService} from '../../core/repositories/batch-operation.service';
const route=useRoute(),settings=useApplicationSettings(),explorer=useExplorerStore(),operations=useOperationStore(),batch=useBatchOperationStore(),loading=useLoadingStore(),i18n=useLanguageStore();
const service=new BatchOperationService(new RepositoryBranchApiService(()=>i18n.language,i18n.t),i18n.t),attempts=new Map<string,number>();
const jobs=new Map<string,string>();
let timer:ReturnType<typeof setInterval>|undefined,active=false,disposed=false;const controller=new AbortController();
async function tick(){
 for(const [id,key] of jobs){const job=operations.executions.find(item=>item.id===id);if(job?.finishedAt){if(job.items.every(item=>item.state==='success'))attempts.set(key,Date.now());jobs.delete(id);}}
 if(active||disposed||document.visibilityState!=='visible'||operations.active.length||batch.busy||loading.operations.some(item=>item.mutation))return;
 active=true;try{
 const workspaceId=Number(route.params.workspaceId||route.params.id)||0;
 for(const repo of explorer.index.repositories.filter(repo=>!workspaceId||repo.workspaceIds.includes(workspaceId))){
  if(disposed||document.visibilityState!=='visible')break;
  const interval=settings.resolve({repositoryId:repo.id,workspaceId}).autoFetchMinutes;if(interval<=0)continue;
  const key=workspaceId+':'+repo.id+':'+interval,previous=attempts.get(key);if(previous===undefined){attempts.set(key,Date.now());continue;}if(Date.now()-previous<interval*60000)continue;
  attempts.set(key,Infinity);
  try{const reviewed=await service.prepare({...repo,workspaceId},'fetch','',controller.signal);if(disposed||document.visibilityState!=='visible'||(Number(route.params.workspaceId||route.params.id)||0)!==workspaceId||operations.active.length||batch.busy||loading.operations.some(item=>item.mutation))break;
   if(reviewed.state==='ready'&&reviewed.request&&reviewed.plan){const id=crypto.randomUUID();await operations.submit({id,parallelism:1,items:[{execution:{request:reviewed.request,token:reviewed.plan.token},profileId:reviewed.profileId??null}]});jobs.set(id,key);break;}
  }catch(cause){operations.error=cause instanceof Error?cause.message:i18n.t('m8Error');/* Do not retry failed automatic attempts. */}
 }
 }finally{active=false;}
}
onMounted(()=>{timer=setInterval(()=>void tick(),30000);});onUnmounted(()=>{disposed=true;controller.abort();clearInterval(timer);});
defineExpose({tick});
</script>
<template><span hidden /></template>
