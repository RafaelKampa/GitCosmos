<script setup lang="ts">
import {computed,onUnmounted,ref,watch} from 'vue';
import {RouterLink} from 'vue-router';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import Loading from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useExplorerAppearance} from '../../core/preferences/explorer-appearance.store';
import {StatisticsApiService,type StatisticsResult} from '../../core/statistics/statistics-api.service';
import {ApiError} from '../../core/api/api-error';
import StatisticsSummary from './StatisticsSummary.vue';
import RepositoryTreemap from './RepositoryTreemap.vue';
const props=withDefaults(defineProps<{repositoryId?:number;workspaceId?:number}>(),{repositoryId:0,workspaceId:0});
const i18n=useLanguageStore(),explorer=useExplorerStore(),appearance=useExplorerAppearance(),api=new StatisticsApiService(()=>i18n.language,i18n.t);
const today=new Date(),from=ref(new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()-11,1)).toISOString().slice(0,10)),to=ref(today.toISOString().slice(0,10));
const treeReference=ref('HEAD');
const reference=ref('HEAD'),author=ref(''),repository=ref(props.repositoryId),result=ref<StatisticsResult>(),busy=ref(false),error=ref(''),cancelled=ref(false),view=ref<'statistics'|'treemap'>('statistics');
const sources=computed(()=>explorer.index.repositories.filter(repo=>props.repositoryId?repo.id===props.repositoryId:repo.workspaceIds.includes(props.workspaceId)));
const repositoryOptions=computed(()=>[...(!props.repositoryId?[{value:0,label:i18n.t('s10AllRepositories')}]:[]),...sources.value.map(repo=>({value:repo.id,label:appearance.name(repo.id,repo.name)}))]);
const authorOptions=ref<{value:string;label:string}[]>([]);
const allAuthors=computed(()=>[{value:'',label:i18n.t('s10AllAuthors')},...authorOptions.value]);
const back=computed(()=>props.repositoryId?(props.workspaceId?`/workspaces/${props.workspaceId}/repositories/${props.repositoryId}`:`/repositories/${props.repositoryId}`):`/workspaces/${props.workspaceId}`);
let request:AbortController|undefined;
async function load(){
 request?.abort();const current=new AbortController();request=current;treeReference.value=reference.value;busy.value=true;error.value='';cancelled.value=false;result.value=undefined;
 try{const response=await api.getStatistics({repositoryId:repository.value,workspaceId:props.workspaceId,from:from.value,to:to.value,reference:reference.value,author:author.value},current.signal);if(!current.signal.aborted){if(!response.result)throw new Error();result.value=response.result;if(!author.value)authorOptions.value=response.result.contributors.map(item=>({value:item.key,label:item.name+' · '+item.email}));}}
 catch(cause){if(!current.signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('s10Error');}finally{if(!current.signal.aborted)busy.value=false;}
}
function cancel(){request?.abort();busy.value=false;cancelled.value=true;}
watch([()=>props.repositoryId,()=>props.workspaceId,()=>i18n.language],()=>{repository.value=props.repositoryId;author.value='';authorOptions.value=[];view.value='statistics';void load();},{immediate:true});
watch(repository,()=>{author.value='';authorOptions.value=[];result.value=undefined;request?.abort();busy.value=false;},{flush:'sync'});
onUnmounted(()=>request?.abort());
</script>
<template><section class="statistics-page"><RouterLink :to="back">{{ i18n.t('changesBack') }}</RouterLink><h1>{{ i18n.t('s10Title') }}</h1><p>{{ i18n.t('s10Description') }}</p>
 <form class="statistics-filters" @submit.prevent="load"><label>{{ i18n.t('repositoriesMetric') }}<Select v-model="repository" :options="repositoryOptions" option-label="label" option-value="value" :aria-label="i18n.t('repositoriesMetric')" :disabled="busy"/></label><label>{{ i18n.t('s10Reference') }}<InputText v-model="reference" maxlength="255" required :disabled="busy"/></label><label>{{ i18n.t('s10From') }}<input v-model="from" type="date" required :max="to" :disabled="busy"/></label><label>{{ i18n.t('s10To') }}<input v-model="to" type="date" required :min="from" :disabled="busy"/></label><label>{{ i18n.t('s10Author') }}<Select v-model="author" :options="allAuthors" option-label="label" option-value="value" :aria-label="i18n.t('s10Author')" :placeholder="i18n.t('s10AllAuthors')" :disabled="busy"/></label><Button type="submit" :disabled="busy" :label="i18n.t('s10Apply')"/><Button v-if="busy" severity="secondary" :label="i18n.t('editCancel')" @click="cancel"/></form>
 <nav class="statistics-tabs" :aria-label="i18n.t('s10Title')"><button type="button" :aria-pressed="view==='statistics'" @click="view='statistics'">{{ i18n.t('s10Statistics') }}</button><button type="button" :aria-pressed="view==='treemap'" @click="view='treemap'">{{ i18n.t('s10Treemap') }}</button></nav>
 <template v-if="view==='statistics'"><Loading :active="busy" compact/><p v-if="error" role="alert">{{ error }} <Button severity="secondary" :label="i18n.t('diffRetry')" @click="load"/></p><p v-if="cancelled" role="status">{{ i18n.t('s10Cancelled') }}</p><StatisticsSummary v-if="result" :result="result"/></template>
 <template v-else><p>{{ i18n.t('s10TreeScope') }}</p><RepositoryTreemap v-if="repository>0" :repository-id="repository" :workspace-id="workspaceId" :reference="treeReference"/><p v-else role="status">{{ i18n.t('s10ChooseRepository') }}</p></template>
 </section></template>
<style scoped>.statistics-page{display:grid;gap:1rem;min-width:0}.statistics-page h1,.statistics-page p{margin:0}.statistics-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));align-items:end;gap:.75rem;padding:1rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface)}.statistics-filters>label{display:grid;gap:.4rem;min-width:0;max-width:100%}.statistics-filters :deep(.p-select),.statistics-filters :deep(.p-inputtext),.statistics-filters input[type=date]{width:100%;min-width:0;max-width:100%;box-sizing:border-box}.statistics-filters :deep(.p-select-label){min-width:0;overflow:hidden;text-overflow:ellipsis}.statistics-filters>button{justify-self:start;max-width:100%}.statistics-tabs{display:flex;gap:.5rem}.statistics-tabs button{padding:.65rem 1rem;border:1px solid var(--gc-border);border-radius:.4rem;color:var(--gc-text);background:var(--gc-surface);cursor:pointer}.statistics-tabs button[aria-pressed=true]{border-color:var(--gc-violet);background:var(--gc-selection-bg)}[role=alert]{color:var(--gc-danger)}</style>
