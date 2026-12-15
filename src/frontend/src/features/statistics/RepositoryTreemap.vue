<script setup lang="ts">
import {computed,onUnmounted,ref,watch} from 'vue';
import {StatisticsApiService,type StatisticsScope,type StatisticsTree,type TreeItem} from '../../core/statistics/statistics-api.service';
import {useLanguageStore} from '../../core/i18n/language.store';
import {ApiError} from '../../core/api/api-error';
import {treemapLayout} from './treemap-layout';
import TreemapFileInsights from './TreemapFileInsights.vue';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import InputText from 'primevue/inputtext';
import Loading from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
const props=defineProps<StatisticsScope&{reference:string}>();const i18n=useLanguageStore(),api=new StatisticsApiService(()=>i18n.language,i18n.t);
const cancelled=ref(false);
const tree=ref<StatisticsTree>(),path=ref(''),selected=ref(''),search=ref(''),busy=ref(false),error=ref(''),page=ref(0);let request:AbortController|undefined;
const filtered=computed(()=>tree.value?.items.filter(item=>item.path.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))??[]);
const rectangles=computed(()=>treemapLayout(filtered.value.slice(0,200)));
const rows=computed(()=>filtered.value.slice(page.value*50,(page.value+1)*50));
async function load(folder:string){
 request?.abort();const current=new AbortController();request=current;cancelled.value=false;busy.value=true;error.value='';tree.value=undefined;selected.value='';page.value=0;search.value='';path.value=folder;
 try{const response=await api.getTree(props,props.reference,folder,current.signal);if(!current.signal.aborted){if(!response.result)throw new Error();tree.value=response.result;}}
 catch(cause){if(!current.signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('s10Error');}finally{if(!current.signal.aborted)busy.value=false;}
}
function open(item:TreeItem){if(item.kind==='directory')void load(item.path);else if(item.kind!=='submodule')selected.value=item.path;}
function cancel(){request?.abort();busy.value=false;cancelled.value=true;}
watch([()=>props.repositoryId,()=>props.workspaceId,()=>props.reference,()=>i18n.language],()=>{void load('');},{immediate:true});watch(search,()=>{page.value=0;});onUnmounted(cancel);
</script>
<template><section class="repository-treemap" :aria-busy="busy"><h2>{{ i18n.t('s10Treemap') }}</h2><p>{{ i18n.t('s10TreemapHelp') }}</p>
 <form class="treemap-controls" @submit.prevent="load(path)"><label>{{ i18n.t('s10Folder') }}<InputText v-model="path" :disabled="busy" maxlength="4096"/></label><Button type="submit" severity="secondary" :disabled="busy" :label="i18n.t('s10OpenFolder')"/><Button severity="secondary" :disabled="busy||!tree?.path" :label="i18n.t('s10Up')" @click="load((tree?.path??'').split('/').slice(0,-1).join('/'))"/><Button v-if="busy" severity="secondary" :label="i18n.t('editCancel')" @click="cancel"/></form>
 <Loading :active="busy" compact/><p v-if="cancelled" role="status">{{ i18n.t('s10Cancelled') }}</p><p v-if="error" role="alert">{{ error }} <Button severity="secondary" :label="i18n.t('diffRetry')" @click="load(path)"/></p>
 <template v-if="tree"><p><code>{{ tree.referenceSha }}</code> · {{ tree.files }} {{ i18n.t('s10Files') }} · {{ tree.bytes.toLocaleString(i18n.language) }} B</p><label>{{ i18n.t('s10SearchFiles') }}<InputText v-model="search" maxlength="200"/></label><p v-if="!filtered.length" role="status">{{ i18n.t('s10NoFiles') }}</p><p v-if="filtered.length>200">{{ i18n.t('s10MapLimit') }}</p>
 <div v-if="rectangles.length" class="treemap" :aria-label="i18n.t('s10Treemap')"><button v-for="rect in rectangles" :key="rect.item.path" type="button" class="treemap-block" :class="'treemap-'+rect.item.kind" :style="{left:rect.x+'%',top:rect.y+'%',width:rect.width+'%',height:rect.height+'%'}" :aria-label="rect.item.path+' · '+rect.item.bytes+' B'" :title="rect.item.path+' · '+rect.item.bytes+' B'" :disabled="rect.item.kind==='submodule'" @click="open(rect.item)"><span>{{ rect.item.path.split('/').at(-1) }}</span><small>{{ rect.item.bytes.toLocaleString(i18n.language) }} B</small></button></div>
 <table><thead><tr><th scope="col">{{ i18n.t('s10Path') }}</th><th scope="col">{{ i18n.t('s10Bytes') }}</th><th scope="col">{{ i18n.t('s10Files') }}</th></tr></thead><tbody><tr v-for="item in rows" :key="item.path"><th scope="row"><button type="button" :disabled="item.kind==='submodule'" @click="open(item)">{{ item.path }}<span v-if="item.kind==='directory'">/</span><small v-if="item.kind==='submodule'"> · {{ i18n.t('s10Submodule') }}</small></button></th><td>{{ item.bytes.toLocaleString(i18n.language) }}</td><td>{{ item.files }}</td></tr></tbody></table>
 <nav v-if="filtered.length>50" :aria-label="i18n.t('s10Pages')"><Button severity="secondary" :disabled="page===0" :label="i18n.t('s10Previous')" @click="page--"/><span>{{ page+1 }}</span><Button severity="secondary" :disabled="(page+1)*50>=filtered.length" :label="i18n.t('s10Next')" @click="page++"/></nav>
 <TreemapFileInsights v-if="selected" :key="tree.referenceSha+selected" :repository-id="repositoryId" :workspace-id="workspaceId" :sha="tree.referenceSha" :path="selected"/></template></section></template>
<style scoped>.repository-treemap{display:grid;gap:1rem;min-width:0}.treemap-controls,nav{display:flex;gap:.5rem;align-items:end;flex-wrap:wrap}label{display:grid;gap:.4rem}.treemap{position:relative;height:28rem;border:1px solid var(--gc-border);border-radius:.5rem;overflow:hidden}.treemap-block{position:absolute;box-sizing:border-box;border:2px solid var(--gc-surface);background:var(--gc-selection-bg);color:var(--gc-text);display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;min-width:0;padding:.25rem;overflow-wrap:anywhere}.treemap-block span{max-width:100%;font-size:.8rem}.treemap-directory{background:color-mix(in srgb,var(--gc-primary) 25%,var(--gc-surface))}.treemap-block:focus-visible{outline:3px solid var(--gc-brand);outline-offset:-3px;z-index:1}.treemap-block:hover:not(:disabled){border-color:var(--gc-violet)}table{width:100%;text-align:left;border-collapse:collapse}th,td{padding:.5rem;border-bottom:1px solid var(--gc-border);overflow-wrap:anywhere}table button{background:transparent;border:0;color:var(--gc-primary);text-align:left;cursor:pointer}button:disabled{cursor:default}p,small{color:var(--gc-text-muted)}code{overflow-wrap:anywhere}[role=alert]{color:var(--gc-danger)}</style>
