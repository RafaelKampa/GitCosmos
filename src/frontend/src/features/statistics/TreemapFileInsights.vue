<script setup lang="ts">
import {onUnmounted,ref,watch,computed} from 'vue';
import {CommitExplorerApiService} from '../../core/repositories/commit-explorer-api.service';
import type {CommitBlameLine} from '../../core/repositories/models/commit-explorer.model';
import type {GitCommit} from '../../core/repositories/models/repository-history.model';
import type {StatisticsScope} from '../../core/statistics/statistics-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {ApiError} from '../../core/api/api-error';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import Loading from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
const props=defineProps<StatisticsScope&{sha:string;path:string}>();const i18n=useLanguageStore(),api=new CommitExplorerApiService(()=>i18n.language,i18n.t);
const cancelled=ref(false);
const history=ref<GitCommit[]>([]),blame=ref<CommitBlameLine[]>([]),busy=ref(false),error=ref(''),mode=ref<'history'|'authors'>('history'),page=ref(0);
const authors=computed(()=>[...blame.value.reduce((all,line)=>all.set(line.author,(all.get(line.author)??0)+1),new Map<string,number>())].sort((a,b)=>b[1]-a[1]));
const authorRows=computed(()=>authors.value.slice(page.value*50,(page.value+1)*50));
const rowCount=computed(()=>mode.value==='history'?history.value.length:authors.value.length);
const rows=computed(()=>history.value.slice(page.value*50,(page.value+1)*50));
let request:AbortController|undefined;
async function load(kind:'history'|'authors'){
 request?.abort();const current=new AbortController();request=current;cancelled.value=false;mode.value=kind;page.value=0;busy.value=true;error.value='';history.value=[];blame.value=[];
 try{const file={repositoryId:props.repositoryId,workspaceId:props.workspaceId,sha:props.sha,path:props.path};if(kind==='history'){const result=await api.history(file,current.signal);if(!current.signal.aborted){if(!result.result)throw new Error();history.value=result.result;}}else{const result=await api.blame(file,current.signal);if(!current.signal.aborted){if(!result.result)throw new Error();blame.value=result.result;}}}
 catch(cause){if(!current.signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('s10Error');}finally{if(!current.signal.aborted)busy.value=false;}
}
function cancel(){request?.abort();busy.value=false;cancelled.value=true;}
watch([()=>props.repositoryId,()=>props.workspaceId,()=>props.sha,()=>props.path,()=>i18n.language],()=>{cancel();cancelled.value=false;error.value='';history.value=[];blame.value=[];page.value=0;});
onUnmounted(cancel);
</script>
<template><section class="treemap-file-insights"><h3>{{ path }}</h3><code>{{ sha }}</code><div class="insight-actions"><Button severity="secondary" :label="i18n.t('s10FileHistory')" @click="load('history')"/><Button severity="secondary" :label="i18n.t('s10FileAuthors')" @click="load('authors')"/><Button v-if="busy" severity="secondary" :label="i18n.t('editCancel')" @click="cancel"/></div><Loading :active="busy" compact/><p v-if="cancelled" role="status">{{ i18n.t('s10Cancelled') }}</p><p v-if="error" role="alert">{{ error }}</p>
 <table v-if="history.length"><caption>{{ i18n.t('s10FileHistoryHelp') }}</caption><thead><tr><th scope="col">{{ i18n.t('s10Commits') }}</th><th scope="col">{{ i18n.t('s10Author') }}</th><th scope="col">{{ i18n.t('s10Date') }}</th></tr></thead><tbody><tr v-for="commit in rows" :key="commit.sha"><td><code>{{ commit.sha }}</code><p>{{ commit.subject }}</p></td><td>{{ commit.author }}</td><td>{{ commit.authoredAt }}</td></tr></tbody></table>
 <nav v-if="rowCount>50" :aria-label="i18n.t('s10Pages')"><Button severity="secondary" :disabled="page===0" :label="i18n.t('s10Previous')" @click="page--"/><span>{{ page+1 }}</span><Button severity="secondary" :disabled="(page+1)*50>=rowCount" :label="i18n.t('s10Next')" @click="page++"/></nav>
 <table v-if="blame.length"><caption>{{ i18n.t('s10FileAuthorsHelp') }}</caption><thead><tr><th scope="col">{{ i18n.t('s10Author') }}</th><th scope="col">{{ i18n.t('s10Lines') }}</th><th scope="col">{{ i18n.t('s10Participation') }}</th></tr></thead><tbody><tr v-for="[name,lines] in authorRows" :key="name"><th scope="row">{{ name }}</th><td>{{ lines }}</td><td>{{ (100*lines/blame.length).toFixed(2) }}%</td></tr></tbody></table>
 <p v-if="!busy&&!error&&!history.length&&!blame.length">{{ i18n.t('s10ChooseFileAction') }}</p></section></template>
<style scoped>.treemap-file-insights{padding:1rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface);overflow-wrap:anywhere}.insight-actions,nav{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;margin-block:1rem}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:.5rem;border-bottom:1px solid var(--gc-border)}caption{text-align:left;color:var(--gc-text-muted)}code{font-size:.75rem}[role=alert]{color:var(--gc-danger)}</style>
