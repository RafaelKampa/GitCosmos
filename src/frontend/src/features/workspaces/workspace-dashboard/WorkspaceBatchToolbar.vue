<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Menu from 'primevue/menu';
import BatchOperationDialog from '../../repositories/batch-operation-dialog/BatchOperationDialog.vue';
import CosmicActionIcon from '../../../shared/components/cosmic-loading/CosmicActionIcon.vue';
import GitCommitCount from '../../../shared/components/git-commit-count/GitCommitCount.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useRepositoryOrder } from '../../../core/preferences/repository-order.store';
import { useBatchOperationStore } from '../../../core/repositories/batch-operation.store';
import type { BatchOperation } from '../../../core/repositories/batch-operation.service';
import type { CatalogRepository } from '../../../core/catalog/catalog.model';
const emit=defineEmits<{local:[]}>();
const props=defineProps<{workspaceId:number;repositories:readonly CatalogRepository[];loading:boolean}>();
const i18n=useLanguageStore(),preferences=useExplorerPreferences(),order=useRepositoryOrder(),batch=useBatchOperationStore();
const kinds=['fetch','pull','push','checkout'] as const;
const commitCounts=computed(()=>({
  pull:props.repositories.reduce((total,repo)=>total+Math.max(0,repo.status?.behind??0),0),
  push:props.repositories.reduce((total,repo)=>total+Math.max(0,repo.status?.ahead??0),0),
}));
const scopeKey=computed(()=>'workspace:'+props.workspaceId);
const ordered=computed(()=>{
  const alphabetical=[...props.repositories].sort((a,b)=>a.name.localeCompare(b.name,i18n.language));
  const byId=new Map(alphabetical.map(repo=>[repo.id,repo]));
  return order.ordered(scopeKey.value,alphabetical.map(repo=>repo.id)).map(id=>byId.get(id)!);
});
const selected=computed(()=>ordered.value.filter(repo=>preferences.selected[scopeKey.value]?.includes(repo.id)).map(repo=>repo.id));
const hasReview=computed(()=>batch.rows.length>0&&batch.rows.every(row=>row.workspaceId===props.workspaceId));
const dialogOpen=ref(false),operation=ref<BatchOperation>('fetch'),initialSelection=ref<number[]>([]);
const menu=ref<InstanceType<typeof Menu>>(),menuOpen=ref(false),menuOperation=ref<BatchOperation>('fetch');
const menuId=computed(()=>'workspace-batch-options-'+props.workspaceId);
function label(kind:BatchOperation){return i18n.git(kind==='checkout'?'Checkout':kind[0]!.toUpperCase()+kind.slice(1))+' '+i18n.t('batchAll');}
function selectedLabel(kind:BatchOperation){return i18n.t(({fetch:'batchFetchSelected',pull:'batchPullSelected',push:'batchPushSelected',checkout:'batchCheckoutSelected'} as const)[kind]);}
function openBatch(kind:BatchOperation,all:boolean){
  if(props.loading)return;
  const ids=all?ordered.value.map(repo=>repo.id):selected.value;
  if(!ids.length)return;
  operation.value=kind;initialSelection.value=[...ids];dialogOpen.value=true;
}
function selectedMenu(kind:BatchOperation,event:Event){
  if(props.loading||(kind!=='fetch'&&!selected.value.length))return;
  menuOperation.value=kind;menu.value?.toggle(event);
}
const menuItems=computed(()=>[
  ...(selected.value.length?[{label:selectedLabel(menuOperation.value),command:()=>openBatch(menuOperation.value,false)}]:[]),
  ...(menuOperation.value==='fetch'?[{label:i18n.t('refreshLocalOnly'),command:()=>{if(!props.loading)emit('local');}}]:[]),
]);
watch([()=>props.loading,selected,()=>props.workspaceId],()=>menu.value?.hide());
</script>
<template>
  <div class="workspace-batch-toolbar" role="group" :aria-label="i18n.t('wbOperations')">
    <div v-for="kind in kinds" :key="kind" class="workspace-batch-action" :data-operation="kind">
      <button class="workspace-git-action batch-all-action" type="button" :disabled="loading||!repositories.length" @click="openBatch(kind,true)"><CosmicActionIcon :icon="kind==='checkout'?'branch':kind" /><span>{{ label(kind) }}</span><GitCommitCount v-if="kind==='pull'||kind==='push'" :count="commitCounts[kind]" :operation="kind" /></button>
      <button v-if="kind==='fetch'||selected.length" class="batch-selected-toggle" type="button" :disabled="loading" :aria-label="kind==='fetch'?label(kind)+' · '+i18n.t('fetchOptions'):selectedLabel(kind)" :aria-controls="menuId" aria-haspopup="menu" :aria-expanded="menuOpen&&menuOperation===kind" @click="selectedMenu(kind,$event)" @keydown.down.prevent="selectedMenu(kind,$event)"><CosmicActionIcon icon="chevron-down" /></button>
    </div>
    <button v-if="hasReview" class="workspace-git-action workspace-batch-review" type="button" :aria-busy="batch.busy" :aria-label="i18n.t('batchResults')+(batch.busy?' · '+i18n.t('loadingOperation'):'')" :title="i18n.t('batchResults')+(batch.busy?' · '+i18n.t('loadingOperation'):'')" @click="dialogOpen=true"><CosmicActionIcon icon="orbit" /><span>{{ i18n.t('batchResults') }}</span></button>
    <Menu :id="menuId" ref="menu" :model="menuItems" popup @show="menuOpen=true" @hide="menuOpen=false" />
    <BatchOperationDialog v-if="dialogOpen" :key="workspaceId" :operation="operation" :repositories="ordered" :workspace-id="workspaceId" :initial-selection="initialSelection" @close="dialogOpen=false" />
  </div>
</template>
<style scoped>
.workspace-batch-toolbar{display:flex;flex-wrap:wrap;gap:.45rem;align-items:stretch;min-width:0}.workspace-batch-action{display:flex;align-items:stretch;gap:.1rem}.workspace-git-action{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.35rem;box-sizing:border-box;flex:0 0 var(--workspace-action-size,5.5rem);width:var(--workspace-action-size,5.5rem);min-width:var(--workspace-action-size,5.5rem);height:var(--workspace-action-size,5.5rem);padding:.4rem;border:1px solid var(--gc-border);border-radius:.4rem;background:var(--gc-surface);color:var(--gc-text);font-size:.78rem;cursor:pointer;--gc-action-icon-size:1.8rem}.workspace-git-action>span{display:flex;align-items:center;justify-content:center;width:100%;min-width:0;min-height:2.4em;line-height:1.2;text-align:center;overflow-wrap:anywhere}.batch-selected-toggle{box-sizing:border-box;flex-shrink:0;display:grid;place-items:center;width:1.75rem;padding:.25rem;border:1px solid var(--gc-border);border-radius:.3rem;background:var(--gc-surface);cursor:pointer}.workspace-git-action:hover:not(:disabled),.batch-selected-toggle:hover:not(:disabled){background:var(--gc-surface-raised)}button:disabled{opacity:.58;cursor:not-allowed}button:focus-visible{outline:2px solid var(--gc-violet);outline-offset:2px}
</style>
