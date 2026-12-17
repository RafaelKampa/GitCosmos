<script setup lang="ts">
import BranchCreationOptions from '../../../shared/components/branch-creation-options/BranchCreationOptions.vue';
import {useExplorerStore} from '../../../core/catalog/explorer.store';
import {useApplicationSettings} from '../../../core/preferences/application-settings.store';
import { computed,onUnmounted,ref,watch } from 'vue';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Textarea from 'primevue/textarea';
import { useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useOperationStore } from '../../../core/operations/operation.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { useRepositoryOrder } from '../../../core/preferences/repository-order.store';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { WorkspaceBatchService,type WorkspaceOperation,type WorkspaceBatchInput,type WorkspaceReview } from '../../../core/workspaces/workspace-batch.service';
import type { WorkspaceSource } from '../../../core/workspaces/workspace-activity.store';
import { ApiError } from '../../../core/api/api-error';
import { RepositoryStashApiService } from '../../../core/repositories/repository-stash-api.service';
import { RepositoryBranchApiService } from '../../../core/repositories/repository-branch-api.service';
const emit=defineEmits<{history:[]}>();
const props=defineProps<{workspaceId:number;repositories:readonly WorkspaceSource[];historyOpen?:boolean}>();
const i18n=useLanguageStore(),operations=useOperationStore(),preferences=useExplorerPreferences(),order=useRepositoryOrder(),loading=useLoadingStore();
const service=new WorkspaceBatchService(()=>i18n.language,i18n.t);
const appearance=useExplorerAppearance();
const stashApi=new RepositoryStashApiService(()=>i18n.language,i18n.t),branchApi=new RepositoryBranchApiService(()=>i18n.language,i18n.t);
const choices=ref<Record<number,{label:string;value:string}[]>>({});const destinations=ref<Record<number,string>>({});const discovering=ref<Record<number,boolean>>({});
const discovery=new Map<number,AbortController>();
const commitTemplate=useApplicationSettings().resolve(props).commitTemplate.split(/\r?\n/);
const explorer=useExplorerStore();
const newBranch=ref(''),checkoutAfterCreate=ref(true),creationAction=ref<'noCheckout'|'stash'|'discard'>('stash');
const creationHasChanges=computed(()=>props.repositories.some(repo=>{const status=explorer.index.repositories.find(item=>item.id===repo.id)?.status;return !status||status.changedFiles>0;}));
const kind=ref<WorkspaceOperation>('commit'),scope=ref('all'),message=ref(commitTemplate.shift()??''),description=ref(commitTemplate.join('\n')),reference=ref(''),tag=ref('');
const drafts=ref<Record<number,Partial<WorkspaceBatchInput>>>({});const reviews=ref<WorkspaceReview[]>([]);const reviewing=ref(false);const submitting=ref(false);const executionId=ref('');const error=ref('');
const key=computed(()=>'workspace:'+props.workspaceId);preferences.scope(key.value);
const targets=computed(()=>order.ordered(key.value,props.repositories.map(repo=>repo.id)).map(id=>props.repositories.find(repo=>repo.id===id)!).filter(repo=>scope.value==='all'||preferences.selected[key.value]?.includes(repo.id)).map(repo=>({...repo,name:appearance.name(repo.id,repo.name)})));
const discoveringTargets=computed(()=>targets.value.some(repo=>discovering.value[repo.id]));
const options=computed(()=>(['commit','stash','stashApply','merge','rebase','tag','create'] as const).map(value=>({value,label:i18n.t(({commit:'wbCommit',stash:'wbStash',stashApply:'wbApply',merge:'wbMerge',rebase:'wbRebase',tag:'wbTag',create:'wbCreateBranch'} as const)[value])})));
const current=computed(()=>operations.executions.find(item=>item.id===executionId.value));
const readyItems=computed(()=>reviews.value.flatMap(row=>row.item&&!row.error?[row.item]:[]));
const locked=computed(()=>reviewing.value||submitting.value||!!executionId.value||reviews.value.length>0);
let controller:AbortController|undefined;
function draft(id:number){return drafts.value[id]??(drafts.value[id]={mergeOption:useApplicationSettings().resolve({repositoryId:id,workspaceId:props.workspaceId}).noFastForward?'noFastForward':'default'});}
async function discover(repo:WorkspaceSource,event:Event){
  if(!(event.target as HTMLDetailsElement).open||!['stashApply','merge','rebase','tag','create'].includes(kind.value))return;
  discovery.get(repo.id)?.abort();const controller=new AbortController();discovery.set(repo.id,controller);discovering.value[repo.id]=true;
  try{
    if(kind.value==='stashApply'){
      const value=(await stashApi.read(repo.id,props.workspaceId,controller.signal)).result;if(!value)throw new Error();
      if(!controller.signal.aborted)choices.value[repo.id]=value.entries.map(entry=>({label:entry.message+' · '+entry.reference,value:entry.sha}));
    }else{
      const value=(await branchApi.getBranches(repo.id,props.workspaceId,controller.signal)).result;if(!value)throw new Error();
      if(!controller.signal.aborted){choices.value[repo.id]=value.branches.map(branch=>({label:branch.name,value:branch.name}));destinations.value[repo.id]=value.currentBranch;}
    }
  }catch(cause){if(!controller.signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('branchError');}
  finally{if(discovery.get(repo.id)===controller){discovering.value[repo.id]=false;discovery.delete(repo.id);}}
}
async function review(){
  if(locked.value||discoveringTargets.value||!targets.value.length||kind.value==='create'&&!newBranch.value.trim())return;if(targets.value.length>100){error.value=i18n.t('wbLimit');return;}controller=new AbortController();const signal=controller.signal;reviewing.value=true;error.value='';const next:WorkspaceReview[]=[];
  for(const repo of targets.value){if(signal.aborted)break;
    const input:WorkspaceBatchInput={repositoryId:repo.id,workspaceId:props.workspaceId,name:repo.name,operation:kind.value,message:message.value,description:description.value,reference:reference.value,newBranch:newBranch.value,checkoutAfterCreate:checkoutAfterCreate.value,localChangesAction:creationAction.value,tag:tag.value,remote:'origin',publish:false,drop:false,mergeOption:'default',...draft(repo.id)};
    try{if(loading.repositoryBusy(repo.id))throw new ApiError(i18n.t('loadingConflict'));next.push(await service.prepare(input,signal));}
    catch(cause){if(!signal.aborted)next.push({input,error:cause instanceof ApiError?cause.message:i18n.t('branchError'),commands:[],target:''});}
  }
  if(!signal.aborted){reviews.value=next;reviewing.value=false;}
}
async function execute(){
  const items=readyItems.value;if(reviewing.value||executionId.value||submitting.value||!items.length)return;
  const id=crypto.randomUUID(),workspace=props.workspaceId;executionId.value=id;submitting.value=true;error.value='';preferences.operationsOpen=true;
  try{await operations.submit({id,parallelism:1,items});}
  catch(cause){
    if(executionId.value===id){
      if(cause instanceof ApiError&&[400,401,403,404,409,413,422,429].includes(cause.status??0)){
        executionId.value='';reviews.value=[];error.value=cause.message;
      }else{error.value=(cause instanceof ApiError?cause.message:i18n.t('networkError'))+' '+i18n.t('opsUnknown');}
    }
    await operations.refresh();
  }
  finally{if(props.workspaceId===workspace&&(executionId.value===id||!executionId.value))submitting.value=false;}
}
function discard(){if(submitting.value||executionId.value&&!current.value?.finishedAt)return;controller?.abort();reviewing.value=false;reviews.value=[];executionId.value='';error.value='';}
watch(()=>props.workspaceId,()=>{controller?.abort();for(const value of discovery.values())value.abort();discovery.clear();choices.value={};destinations.value={};discovering.value={};reviews.value=[];drafts.value={};executionId.value='';reviewing.value=false;submitting.value=false;error.value='';preferences.scope(key.value);});
watch(kind,()=>{for(const value of discovery.values())value.abort();discovery.clear();choices.value={};destinations.value={};discovering.value={};drafts.value={};});
onUnmounted(()=>{controller?.abort();for(const value of discovery.values())value.abort();});
</script>
<template>
  <details class="workspace-batch" :aria-label="i18n.t('wbOperations')" :aria-busy="reviewing||submitting">
    <summary class="workspace-batch-heading"><h2>{{ i18n.t('wbOperations') }}</h2></summary><p class="muted">{{ i18n.t('wbPolicy') }}</p>
    <CosmicLoadingStatus :active="reviewing||submitting" compact />
    <div class="batch-fields">
      <label>{{ i18n.t('wbOperation') }}<Select v-model="kind" :aria-label="i18n.t('wbOperation')" :options="options" option-label="label" option-value="value" :disabled="locked" /></label>
      <label>{{ i18n.t('wbScope') }}<Select v-model="scope" :aria-label="i18n.t('wbScope')" :options="[{value:'all',label:i18n.t('batchAll')},{value:'selected',label:i18n.t('wbSelected')}]" option-label="label" option-value="value" :disabled="locked" /></label>
      <label v-if="['merge','rebase','tag'].includes(kind)">{{ i18n.t('wbReference') }}<InputText v-model="reference" :disabled="locked" /></label>
      <label v-if="kind==='create'">{{ i18n.t('branchCreateReference') }}<InputText class="batch-branch-reference" v-model="reference" :placeholder="i18n.t('branchCreateCurrent')" :disabled="locked" maxlength="255"/></label>
      <label v-if="kind==='create'">{{ i18n.t('branchNewName') }}<InputText class="batch-new-branch-name" v-model="newBranch" :disabled="locked" maxlength="255" required/></label>
      <label v-if="kind==='tag'">{{ i18n.t('wbTagName') }}<InputText v-model="tag" :disabled="locked" /></label>
    </div>
    <template v-if="kind==='create'"><label class="check"><input class="batch-checkout-after-create" type="checkbox" v-model="checkoutAfterCreate" :disabled="locked"/>{{ i18n.t('actionCheckoutAfter') }}</label><BranchCreationOptions v-if="checkoutAfterCreate&&creationHasChanges" v-model="creationAction" :disabled="locked"/></template>
    <section v-if="['commit','stash','tag'].includes(kind)" class="batch-shared-editor">
      <label>{{ i18n.t('commitMessage') }}<InputText v-model="message" class="batch-shared-message" maxlength="200" :spellcheck="useApplicationSettings().resolve(props).spellcheck" :disabled="locked" /></label>
      <label v-if="kind==='commit'||kind==='tag'">{{ i18n.t('editDescription') }}<Textarea v-model="description" class="batch-shared-description" rows="3" :disabled="locked" /></label>
    </section>
    <fieldset v-if="scope==='selected'"><legend>{{ i18n.t('wbSelected') }}</legend><label v-for="repo in repositories" :key="repo.id" class="check"><input type="checkbox" :checked="preferences.selected[key]?.includes(repo.id)" :disabled="locked" @change="preferences.toggleSelection(key,repo.id)" />{{ appearance.name(repo.id,repo.name) }}</label></fieldset>
    <p>{{ targets.length }} · {{ i18n.t('wbOrdered') }}</p><p v-if="kind==='stashApply'">{{ i18n.t('wbSelectStash') }}</p>
    <details v-for="(repo,index) in targets" :key="repo.id" class="batch-repository" @toggle="discover(repo,$event)"><summary>{{ index+1 }}. {{ repo.name }}</summary>
      <CosmicLoadingStatus :active="!!discovering[repo.id]" compact /><p v-if="destinations[repo.id]">{{ i18n.t('wbTarget') }}: <strong>{{ destinations[repo.id] }}</strong></p>
      <label v-if="['commit','stash','tag'].includes(kind)">{{ i18n.t('wbMessage') }}<InputText v-model="draft(repo.id).message" class="batch-individual-message" maxlength="200" :placeholder="message" :disabled="locked" /></label>
      <label v-if="kind==='commit'||kind==='tag'">{{ i18n.t('editDescription') }}<Textarea v-model="draft(repo.id).description" class="batch-individual-description" :placeholder="description" rows="3" :disabled="locked" /></label>
      <label v-if="['merge','rebase','tag','stashApply'].includes(kind)">{{ i18n.t('wbReference') }}<Select v-model="draft(repo.id).reference" :aria-label="i18n.t('wbReference')+': '+repo.name" :options="choices[repo.id]??[]" option-label="label" option-value="value" :editable="kind!=='stashApply'" :placeholder="reference" :disabled="locked||discovering[repo.id]" /></label>
      <label v-if="kind==='tag'">{{ i18n.t('wbTagName') }}<InputText class="batch-individual-tag" v-model="draft(repo.id).tag" :placeholder="tag" :disabled="locked" /></label>
      <label v-if="kind==='merge'">{{ i18n.t('wbStrategy') }}<Select v-model="draft(repo.id).mergeOption" :aria-label="i18n.t('wbStrategy')+': '+repo.name" :options="[{value:'default',label:i18n.t('mergeDefault')},{value:'noFastForward',label:i18n.t('mergeNoFastForward')},{value:'fastForwardOnly',label:i18n.t('mergeFastForwardOnly')},{value:'squash',label:'Squash'}]" option-label="label" option-value="value" :disabled="locked" /></label>
      <template v-if="kind==='tag'"><label class="check"><input v-model="draft(repo.id).publish" type="checkbox" :disabled="locked" />{{ i18n.t('wbPublish') }}</label><label v-if="draft(repo.id).publish">{{ i18n.t('wbRemote') }}<InputText class="batch-individual-remote" v-model="draft(repo.id).remote" placeholder="origin" :disabled="locked" /></label></template>
      <label v-if="kind==='stashApply'" class="check"><input v-model="draft(repo.id).drop" type="checkbox" :disabled="locked" />{{ i18n.t('stashDropAfterApply') }}</label>
    </details>
    <p v-if="error" role="alert">{{ error }}</p>
    <ol v-if="reviews.length" class="batch-review"><li v-for="row in reviews" :key="row.input.repositoryId"><strong>{{ appearance.name(row.input.repositoryId,row.input.name) }}</strong> · {{ row.target }}
      <p v-if="row.error" role="alert">{{ row.error }}</p><p v-else>{{ i18n.t(row.canMerge===false?'wbConflict':'batchReady') }}</p>
      <p v-if="row.input.operation==='rebase'&&row.published" class="review-warning">{{ i18n.t('branchPublishedWarning') }}</p>
      <details v-if="row.paths?.length"><summary>{{ i18n.t('changesFiles') }}</summary><pre>{{ row.paths.join('\n') }}</pre></details>
      <details v-if="row.commands.length"><summary>{{ i18n.t('wbCommands') }}</summary><pre>{{ row.commands.join('\n') }}</pre></details>
    </li></ol>
    <p v-if="reviews.length&&!executionId&&reviews.some(row=>!row.item||row.error)" class="batch-partial-review" role="status">{{ i18n.t('batchPartialReview') }}</p>
    <div class="batch-controls">
      <Button v-if="!locked" cosmic-icon="search" :label="i18n.t('wbReview')" :disabled="!targets.length||discoveringTargets||kind==='create'&&!newBranch.trim()" @click="review" />
      <Button v-if="reviews.length&&!executionId" cosmic-icon="continue" :label="i18n.t('wbExecute')" :disabled="submitting||!readyItems.length" @click="execute" />
      <Button v-if="reviews.length||reviewing" severity="secondary" cosmic-icon="abort" :label="i18n.t('wbDiscard')" :disabled="submitting||!!executionId&&!current?.finishedAt" @click="discard" />
      <Button severity="secondary" cosmic-icon="orbit" class="workspace-operation-history-open" :aria-expanded="!!historyOpen" aria-controls="operations-drawer" :label="i18n.t('wOperationHistory')" @click="emit('history')" />
    </div>
    <p v-if="executionId" role="status">{{ i18n.t('wbExecution') }}: <code>{{ executionId }}</code></p>
  </details>
</template>
<style scoped>
.workspace-batch{padding:1rem;border:1px solid var(--gc-border);border-radius:.5rem;background:var(--gc-surface);margin-block:1rem}.batch-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:.6rem}label{display:flex;flex-direction:column;gap:.3rem;margin-block:.35rem}.check{flex-direction:row;align-items:center}.batch-repository{border-bottom:1px solid var(--gc-border);padding:.5rem}.batch-controls{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}[role=alert]{color:var(--gc-danger)}.muted{color:var(--gc-text-muted);font-size:.8rem}
.workspace-batch-heading{cursor:pointer}.workspace-batch-heading h2{display:inline;font-size:1rem}.batch-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.batch-shared-editor{display:grid;gap:.4rem}.batch-shared-editor :deep(input),.batch-shared-editor :deep(textarea){width:100%}.batch-controls>*{flex:1}@media(max-width:650px){.batch-fields{grid-template-columns:minmax(0,1fr)}}
</style>
