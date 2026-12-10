<script setup lang="ts">
import { computed,onMounted,onUnmounted,ref,watch } from 'vue';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useWorkspaceActivity,type WorkspaceSource,type WorkspaceHistoryRow } from '../../../core/workspaces/workspace-activity.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';



import RepositoryHistory from '../../repositories/repository-history/RepositoryHistory.vue';


import CommitContextMenu from '../../repositories/commit-context-menu/CommitContextMenu.vue';
import WorkspaceBatchPanel from './WorkspaceBatchPanel.vue';
import WorkspaceChangesPanel from './WorkspaceChangesPanel.vue';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import OperationHistoryList from '../../operations/OperationHistoryList.vue';

import WorkspaceHistoryView from './WorkspaceHistoryView.vue';
import { WorkspaceHistoryApiService,type WorkspaceCommitBatch } from '../../../core/workspaces/workspace-history-api.service';
import { branchLabels } from '../../../core/workspaces/workspace-history-presentation';
const props=defineProps<{workspaceId:number;repositories:readonly WorkspaceSource[];mode:'history'|'changes'}>();
const i18n=useLanguageStore(),activity=useWorkspaceActivity(),explorer=useExplorerStore(),preferences=useExplorerPreferences();
const appearance=useExplorerAppearance();
const historyApi=new WorkspaceHistoryApiService(()=>i18n.language,i18n.t);
const batches=ref<WorkspaceCommitBatch[]>([]),batchError=ref(''),indexing=ref(false);
let batchRequest:AbortController|undefined;
const repository=ref(0),search=ref(''),branch=ref('');const filters=ref({branch:'',search:''});
const selected=ref<WorkspaceHistoryRow>();
const menu=ref<{row:WorkspaceHistoryRow;x:number;y:number}>();
const busyRepositories=ref<Record<number,boolean>>({});const editing=computed(()=>Object.values(busyRepositories.value).some(Boolean));const pendingRefresh=new Set<number>();
const sources=computed(()=>props.repositories.filter(repo=>!repository.value||repo.id===repository.value).map(repo=>({...repo,name:appearance.name(repo.id,repo.name)})));
const rows=computed(()=>activity.rows.filter(row=>sources.value.some(repo=>repo.id===row.repositoryId)).map(row=>({...row,name:appearance.name(row.repositoryId,row.name)})));
const choices=computed(()=>[{id:0,name:i18n.t('wbAllRepositories')},...props.repositories.map(repo=>({...repo,name:appearance.name(repo.id,repo.name)}))]);
const branchChoices=computed(()=>[{label:i18n.t('whAllBranches'),value:''},...[...new Set(rows.value.flatMap(branchLabels))].sort().map(value=>({label:value,value}))]);
async function refreshBatches(){
  if(props.mode!=='history')return;
  batchRequest?.abort();const request=new AbortController();batchRequest=request;indexing.value=true;
  try{const result=(await historyApi.getBatches(props.workspaceId,rows.value.map(row=>({repositoryId:row.repositoryId,sha:row.commit.sha})),request.signal)).result;if(!request.signal.aborted){batches.value=result?.batches??[];batchError.value='';}}
  catch(cause){if(!request.signal.aborted)batchError.value=cause instanceof Error?cause.message:i18n.t('historyError');}
  finally{if(batchRequest===request)indexing.value=false;}
}
async function load(append=false){if(props.mode!=='history'){batchRequest?.abort();indexing.value=false;}await activity.load(sources.value,props.workspaceId,props.mode,filters.value,append);void refreshBatches();}
function apply(){activity.reset();selected.value=undefined;filters.value={branch:branch.value.trim(),search:search.value.trim()};void load();}
function commitContext(row:WorkspaceHistoryRow,event:MouseEvent|KeyboardEvent){
  if(event instanceof KeyboardEvent&&event.key!=='ContextMenu'&&!(event.key==='F10'&&event.shiftKey))return;
  event.preventDefault();selected.value=row;const rect=(event.currentTarget as HTMLElement).getBoundingClientRect();menu.value={row,x:event instanceof MouseEvent?event.clientX:rect.left,y:event instanceof MouseEvent?event.clientY:rect.bottom};
}
function refreshSource(id:number){const source=sources.value.find(repo=>repo.id===id);if(!source)return;
  if(editing.value||menu.value){pendingRefresh.add(id);return;}
  if(props.mode==='changes')void activity.readChanges(source,props.workspaceId);else void activity.read(source,props.workspaceId,filters.value).then(refreshBatches);
}
onMounted(()=>{activity.reset();void load();});
watch([()=>props.workspaceId,()=>props.mode,()=>i18n.language,repository],()=>{batchRequest?.abort();batches.value=[];batchError.value='';activity.reset();selected.value=undefined;busyRepositories.value={};void load();});
watch(()=>props.repositories.map(repo=>repo.id).join(','),()=>{activity.reset();selected.value=undefined;busyRepositories.value={};void load();});
watch(()=>sources.value.map(repo=>(explorer.localVersions[repo.id]??0)+':'+(preferences.resourceVersions[repo.id]??0)+':'+(preferences.stashVersions[repo.id]??0)),(versions,previous)=>{
  for(const [index,source] of sources.value.entries())if(versions[index]!==previous[index])refreshSource(source.id);
});
watch([editing,menu],([busy,open])=>{if(!busy&&!open){const ids=[...pendingRefresh];pendingRefresh.clear();for(const id of ids)refreshSource(id);}});
onUnmounted(()=>{activity.stop();batchRequest?.abort();});
</script>
<template>
  <section class="workspace-activity">
    <WorkspaceBatchPanel :workspace-id="workspaceId" :repositories="repositories" />
    <form class="activity-filters" @submit.prevent="apply">
      <label>{{ i18n.t('wbRepository') }}<Select v-model="repository" :aria-label="i18n.t('wbRepository')" :options="choices" option-label="name" option-value="id" /></label>
      <template v-if="mode==='history'"><label>{{ i18n.t('wbReference') }}<Select v-model="branch" class="history-branch-filter" editable :options="branchChoices" option-label="label" option-value="value" :aria-label="i18n.t('wbReference')" /></label><label>{{ i18n.t('wbSearch') }}<InputText v-model="search" /></label><Button type="submit" cosmic-icon="search" :label="i18n.t('wbFilter')" :disabled="activity.busy" /></template>
    </form>
    <CosmicLoadingStatus :active="activity.busy" compact />
    <div v-for="repo in sources.filter(source=>activity.errors[source.id])" :key="repo.id" role="alert">{{ repo.name }}: {{ activity.errors[repo.id] }} <Button severity="secondary" :label="i18n.t('diffRetry')" @click="load()" /></div>
    <template v-if="mode==='history'">
      <h2>{{ i18n.t('whTitle') }}</h2><p class="activity-note">{{ i18n.t('whDescription') }}</p>
      <CosmicLoadingStatus :active="indexing" label="whBatchIndex" compact />
      <p v-if="batchError" role="alert">{{ batchError }} <Button :label="i18n.t('diffRetry')" @click="refreshBatches" /></p>
      <WorkspaceHistoryView :workspace-id="workspaceId" :rows="rows" :repositories="sources" :batches="batches" :selected="selected" @select="selected=$event" @context="commitContext" />
      <p v-if="!rows.length&&!activity.busy">{{ i18n.t('historyEmpty') }}</p>
      <Button v-if="activity.more" severity="secondary" cosmic-icon="next" :label="i18n.t('historyMore')" :disabled="activity.busy" @click="load(true)" />
      <RepositoryHistory v-if="selected" :key="selected.repositoryId" :workspace-id="workspaceId" :repository-id="selected.repositoryId" :inspect-sha="selected.commit.sha" />
      <CommitContextMenu v-if="menu" :key="menu.row.repositoryId+menu.row.commit.sha" :workspace-id="workspaceId" :repository-id="menu.row.repositoryId" :commit="menu.row.commit" :x="menu.x" :y="menu.y" @close="menu=undefined" />
    </template>
    <div v-else class="workspace-changes"><WorkspaceChangesPanel v-for="repo in sources" :key="repo.id" :repository-id="repo.id" :workspace-id="workspaceId" :name="repo.name" :changes="activity.changes[repo.id]" @busy="busyRepositories[repo.id]=$event" @files-changed="activity.changes[$event.id]=$event" /></div>
    <details class="workspace-operation-history"><summary>{{ i18n.t('operations') }}</summary><OperationHistoryList :workspace-id="workspaceId" /></details>
  </section>
</template>
<style scoped>
.activity-filters{display:flex;gap:.6rem;align-items:end;flex-wrap:wrap;margin-block:1rem}.activity-filters label{display:flex;flex-direction:column;gap:.3rem;min-width:12rem}.activity-note{color:var(--gc-text-muted);font-size:.8rem}.workspace-changes{display:grid;grid-template-columns:minmax(0,1fr);gap:.6rem}.workspace-files{max-height:85vh;overflow:auto}.workspace-files details{border:1px solid var(--gc-border);margin-bottom:.5rem;border-radius:.4rem;background:var(--gc-surface)}.workspace-files :deep(.file-changes-list){height:24rem}.workspace-files summary{padding:.5rem}.repository-choice{background:transparent;color:var(--gc-text);border:0;font:inherit;font-weight:bold;cursor:pointer}[role=alert]{color:var(--gc-danger)}@media(max-width:900px){.workspace-changes{grid-template-columns:minmax(0,1fr)}}
</style>
