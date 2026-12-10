<script setup lang="ts">
import { computed,ref,watch } from 'vue';
import Select from 'primevue/select';
import type { WorkspaceSource,WorkspaceHistoryRow } from '../../../core/workspaces/workspace-activity.store';
import type { WorkspaceCommitBatch } from '../../../core/workspaces/workspace-history-api.service';
import { historyRecords,repositoryColor,branchLabels,workspaceHistoryEdges } from '../../../core/workspaces/workspace-history-presentation';
import { useLanguageStore } from '../../../core/i18n/language.store';
import WorkspaceHistoryCommitRow from './WorkspaceHistoryCommitRow.vue';
import CosmicActionIcon from '../../../shared/components/cosmic-loading/CosmicActionIcon.vue';
import ResizeHandle from '../../../shared/components/resize-handle/ResizeHandle.vue';
import { useWorkspaceLayout } from '../../../core/preferences/workspace-layout.store';
const props=defineProps<{workspaceId:number;rows:readonly WorkspaceHistoryRow[];repositories:readonly WorkspaceSource[];batches:readonly WorkspaceCommitBatch[];selected?:WorkspaceHistoryRow}>();
const emit=defineEmits<{select:[row:WorkspaceHistoryRow];context:[row:WorkspaceHistoryRow,event:MouseEvent|KeyboardEvent]}>();
const i18n=useLanguageStore();
const layout=useWorkspaceLayout();
const height=computed({get:()=>layout.get(`workspace:${props.workspaceId}:history`,520,200,2000),set:value=>layout.set(`workspace:${props.workspaceId}:history`,value,200,2000)});
function laneWidth(id:number){return layout.get(`workspace:${props.workspaceId}:lane:${id}`,90,80,360);}
function resizeLane(id:number,value:number){layout.set(`workspace:${props.workspaceId}:lane:${id}`,value,80,360);}
const laneWidths=computed(()=>props.repositories.map(repo=>laneWidth(repo.id)));
type View='unified'|'parallel'|'grouped';
const storageKey=computed(()=>`gitcosmos.workspace-history-view.${props.workspaceId}`);
function savedView():View { const saved=localStorage.getItem(storageKey.value);return saved==='parallel'||saved==='grouped'?saved:'unified'; }
const view=ref<View>(savedView()),author=ref(''),page=ref(1),expanded=ref<Record<string,boolean>>({});
watch(()=>props.workspaceId,()=>{view.value=savedView();author.value='';page.value=1;expanded.value={};});
watch(view,value=>{localStorage.setItem(storageKey.value,value);page.value=1;});
watch(author,()=>page.value=1);
const available=computed(()=>{
  const members=new Map<string,WorkspaceHistoryRow>();
  for(const record of historyRecords(props.rows,props.batches,props.repositories))for(const member of record.members)members.set(key(member),member);
  return [...members.values()].sort((left,right)=>Date.parse(right.commit.authoredAt)-Date.parse(left.commit.authoredAt)||left.repositoryId-right.repositoryId||left.commit.sha.localeCompare(right.commit.sha));
});
const authors=computed(()=>[{label:i18n.t('whAllAuthors'),value:''},...[...new Set(available.value.map(row=>row.commit.author))].sort().map(name=>({label:name,value:name}))]);
const filtered=computed(()=>available.value.filter(row=>!author.value||row.commit.author===author.value));
const records=computed(()=>historyRecords(filtered.value,props.batches,props.repositories).map(record=>({...record,members:record.members.filter(row=>!author.value||row.commit.author===author.value)})));
const pageCount=computed(()=>Math.max(1,Math.ceil(records.value.length/50)));
watch(pageCount,count=>{if(page.value>count)page.value=count;});
const visible=computed(()=>records.value.slice((page.value-1)*50,page.value*50));
const groups=computed(()=>props.repositories.map(repo=>({...repo,rows:filtered.value.filter(row=>row.repositoryId===repo.id)})));
const graphWidth=computed(()=>view.value==='parallel'?Math.max(180,laneWidths.value.reduce((total,width)=>total+width,90)):Math.max(48,props.repositories.length*18+24));
const graph=computed(()=>workspaceHistoryEdges(visible.value,props.repositories,view.value==='parallel',expanded.value,laneWidths.value));
const batchLabels=computed(()=>new Map(props.batches.flatMap(batch=>batch.members.map(member=>[member.repositoryId+':'+member.commit.sha,batch.inferred?i18n.t('whInferredBatch'):i18n.t('whBatch')] as const))));
function key(row:WorkspaceHistoryRow){return row.repositoryId+':'+row.commit.sha;}
function selected(row:WorkspaceHistoryRow){return props.selected?.repositoryId===row.repositoryId&&props.selected.commit.sha===row.commit.sha;}
function color(id:number){return repositoryColor(id,props.repositories);}
function toggle(id:string){expanded.value[id]=!expanded.value[id];}
function isOpen(id:string){return expanded.value[id]??false;}
function time(timestamp:number){return new Date(timestamp).toLocaleString(i18n.language);}
const modes=computed(()=>[{value:'unified' as const,label:i18n.t('whUnified'),icon:'commit' as const},{value:'parallel' as const,label:i18n.t('whParallel'),icon:'branch' as const},{value:'grouped' as const,label:i18n.t('whGrouped'),icon:'folder' as const}]);
</script>
<template>
  <section class="workspace-history-view" :class="'history-view--'+view" :style="{'--workspace-history-height':height+'px'}">
    <div class="history-view-toolbar"><nav class="history-view-modes" :aria-label="i18n.t('whView')"><button v-for="mode in modes" :key="mode.value" type="button" :aria-pressed="view===mode.value" @click="view=mode.value"><CosmicActionIcon :icon="mode.icon" />{{ mode.label }}</button></nav><label class="history-author-filter">{{ i18n.t('whAuthor') }}<Select v-model="author" :options="authors" option-label="label" option-value="value" :aria-label="i18n.t('whAuthor')" /></label></div>
    <div class="history-legend"><span v-for="repo in repositories" :key="repo.id" :style="{'--repository-color':color(repo.id)}"><i />{{ repo.name }}</span></div>
    <div v-if="view==='grouped'" class="history-repository-groups">
      <details v-for="repo in groups" :key="repo.id" class="history-repository-group" :style="{'--repository-color':color(repo.id)}" :open="groups[0]?.id===repo.id">
        <summary><CosmicActionIcon icon="next" class="history-repository-chevron" /><CosmicActionIcon icon="folder" /><strong>{{ repo.name }}</strong><span>{{ repo.rows.length }} {{ i18n.t('whCommits') }}</span></summary>
        <WorkspaceHistoryCommitRow v-for="row in repo.rows" :key="key(row)" :row="row" :selected="selected(row)" :color="color(repo.id)" :batch-label="batchLabels.get(key(row))" @select="emit('select',$event)" @context="(row,event)=>emit('context',row,event)" />
        <p v-if="!repo.rows.length">{{ i18n.t('historyEmpty') }}</p>
      </details>
    </div>
    <div v-else class="workspace-history-list" :aria-label="i18n.t('historyCommits')">
      <div class="history-timeline" :style="{'--lane-count':repositories.length,'--graph-width':graphWidth+'px'}">
        <header class="history-table-heading"><div v-if="view==='parallel'" class="history-lane-headings" :style="{gridTemplateColumns:'90px '+laneWidths.map(width=>width+'px').join(' ')}"><span class="history-time-heading" /><span v-for="repo in repositories" :key="repo.id" :style="{'--repository-color':color(repo.id)}"><strong>{{ repo.name }}</strong><small>{{ [...new Set(filtered.filter(row=>row.repositoryId===repo.id).flatMap(branchLabels))].join(', ') }}</small><ResizeHandle :model-value="laneWidth(repo.id)" axis="x" :min="80" :max="360" :label="i18n.t('wResizeLane')+': '+repo.name" @update:model-value="resizeLane(repo.id,$event)" /></span></div><span v-else /><div class="history-column-labels"><span>{{ i18n.t('whMessageReferences') }}</span><span>{{ i18n.t('wbRepository') }}</span><span class="history-column-author">{{ i18n.t('historyAuthor') }}</span><span>{{ i18n.t('historyCommit') }}</span><span class="history-column-date">{{ i18n.t('historyDate') }}</span></div></header>
        <div class="history-records-body"><svg class="history-connections" :width="graphWidth" :height="graph.height" aria-hidden="true"><path v-for="(edge,index) in graph.edges" :key="index" :d="edge.path" :style="{color:edge.color}" /></svg>
        <div v-for="record in visible" :key="record.key" class="history-timeline-record" :class="{'history-batch-record':record.batchCommitId}">
          <div class="history-record-main">
            <div class="history-graph-cell">
              <time v-if="view==='parallel'" :datetime="new Date(record.timestamp).toISOString()">{{ new Date(record.timestamp).toLocaleDateString(i18n.language) }}<br />{{ new Date(record.timestamp).toLocaleTimeString(i18n.language,{hour:'2-digit',minute:'2-digit'}) }}</time>
              <template v-if="view==='parallel'"><div v-for="repo in repositories" :key="repo.id" class="history-lane" :style="{'--repository-color':color(repo.id),width:laneWidth(repo.id)+'px','--lane-center':laneWidth(repo.id)*.4+'px'}"><svg v-if="record.members.some(row=>row.repositoryId===repo.id)"  :width="laneWidth(repo.id)" height="72" aria-hidden="true"><circle :cx="laneWidth(repo.id)*.4" cy="36" r="6" /></svg></div><span v-if="record.batchCommitId" class="history-batch-connection" :style="{left:Math.min(...record.members.map(row=>graph.nodes.get(key(row))!.x))+'px',width:(Math.max(...record.members.map(row=>graph.nodes.get(key(row))!.x))-Math.min(...record.members.map(row=>graph.nodes.get(key(row))!.x)))+'px'}" /></template>
              <svg v-else :width="graphWidth" height="72" aria-hidden="true"><circle v-for="row in record.members" :key="key(row)" :cx="graph.nodes.get(key(row))!.x" cy="36" :r="record.batchCommitId?7:5" :style="{color:color(row.repositoryId)}" /></svg>
            </div>
            <button v-if="record.batchCommitId" type="button" class="history-batch-toggle" :aria-expanded="isOpen(record.key)" @click="toggle(record.key)"><CosmicActionIcon icon="stashes" /><span><strong>{{ record.subject }}</strong><small>{{ record.inferred?i18n.t('whInferredBatch'):i18n.t('whBatch') }} · {{ time(record.timestamp) }}</small></span><span class="batch-count">{{ record.members.length }} {{ i18n.t('whRepositories') }}</span><CosmicActionIcon :icon="isOpen(record.key)?'chevron-down':'next'" /></button>
            <WorkspaceHistoryCommitRow v-else :row="record.members[0]!" :selected="selected(record.members[0]!)" :color="color(record.members[0]!.repositoryId)" @select="emit('select',$event)" @context="(row,event)=>emit('context',row,event)" />
          </div>
          <div v-if="record.batchCommitId&&isOpen(record.key)" class="history-batch-members"><WorkspaceHistoryCommitRow v-for="row in record.members" :key="key(row)" :row="row" :selected="selected(row)" :color="color(row.repositoryId)" @select="emit('select',$event)" @context="(row,event)=>emit('context',row,event)" /></div>
        </div>
        </div>
      </div>
    </div>
    <ResizeHandle v-model="height" axis="y" :min="200" :max="2000" :label="i18n.t('resizeHistoryGraph')" />
    <footer class="history-view-footer"><span>{{ records.length }} {{ i18n.t('whRecords') }} · {{ filtered.length }} {{ i18n.t('whLoadedCommits') }} · {{ repositories.length }} {{ i18n.t('whRepositories') }}</span><nav v-if="view!=='grouped'" :aria-label="i18n.t('whPages')"><button type="button" :disabled="page===1" :aria-label="i18n.t('whPrevious')" @click="page--"><CosmicActionIcon icon="previous" /></button><span>{{ page }} / {{ pageCount }}</span><button type="button" :disabled="page===pageCount" :aria-label="i18n.t('whNext')" @click="page++"><CosmicActionIcon icon="next" /></button></nav></footer>
  </section>
</template>
<style scoped>
.workspace-history-view{min-width:0;margin-block:1rem}.history-view-toolbar{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}.history-view-modes{display:flex;gap:.5rem}.history-view-modes button,.history-view-footer button{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.6rem 1rem;border:1px solid var(--gc-border);border-radius:.45rem;background:var(--gc-surface);color:var(--gc-text);cursor:pointer}.history-view-modes button[aria-pressed=true]{background:var(--gc-selection-bg);border-color:var(--gc-violet)}.history-author-filter{display:flex;gap:.5rem;align-items:center;font-size:.8rem}.history-author-filter :deep(.p-select){min-width:12rem}
.history-legend{display:flex;gap:1.3rem;flex-wrap:wrap;margin-block:1rem;font-size:.8rem}.history-legend span{display:flex;gap:.4rem;align-items:center}.history-legend i{width:.65rem;height:.65rem;background:var(--repository-color);border-radius:50%}
.workspace-history-list{max-height:65vh;overflow:auto;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface)}.history-timeline{min-width:55rem}.history-view--parallel .history-timeline{min-width:calc(var(--graph-width) + 46rem)}.history-table-heading,.history-record-main{display:grid;grid-template-columns:var(--graph-width) minmax(0,1fr)}.history-table-heading{position:sticky;top:0;z-index:2;min-height:3rem;align-items:center;background:var(--gc-surface-raised);border-bottom:1px solid var(--gc-border);font-size:.8rem;color:var(--gc-text-muted)}.history-lane-headings{display:grid;grid-template-columns:90px repeat(var(--lane-count),90px);align-items:stretch;min-height:4rem}.history-lane-headings>span:not(:first-child){display:grid;gap:.2rem;align-content:center;text-align:center;border-inline:1px solid color-mix(in srgb,var(--repository-color) 30%,transparent);color:var(--repository-color);padding:.3rem;font-size:.7rem;overflow:hidden}.history-lane-headings small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.history-records-body{position:relative}.history-connections{position:absolute;top:0;left:0;pointer-events:none;z-index:1}.history-record-main{height:72px}
.history-graph-cell{position:relative;display:flex;align-items:stretch;min-height:72px}.history-graph-cell>time{width:90px;flex-shrink:0;text-align:center;align-self:center;font-size:.65rem;line-height:1.6;color:var(--gc-text-muted)}.history-lane{width:90px;flex-shrink:0;border-inline:1px solid color-mix(in srgb,var(--repository-color) 25%,transparent);background:color-mix(in srgb,var(--repository-color) 4%,var(--gc-surface));position:relative}.history-lane::before{content:'';position:absolute;left:36px;top:0;bottom:0;width:1px;background:color-mix(in srgb,var(--repository-color) 30%,transparent)}.history-lane svg{position:relative;color:var(--repository-color);z-index:1}svg path{stroke:currentColor;fill:none;stroke-width:1.5}svg circle{fill:currentColor}.batch-node{color:var(--gc-violet)}.batch-node circle{fill:var(--gc-selection-bg);stroke:var(--gc-violet)}.batch-node path{stroke:var(--gc-violet)}.history-batch-connection{position:absolute;top:35px;left:126px;right:54px;border-top:2px dashed var(--gc-violet);z-index:0}
.history-batch-toggle{display:flex;gap:.7rem;align-items:center;text-align:left;min-width:0;padding:.6rem 1rem;border:1px solid var(--gc-violet);border-radius:.45rem;background:var(--gc-selection-bg);color:var(--gc-text);cursor:pointer}.history-batch-toggle>span:first-of-type{display:grid;gap:.4rem;min-width:0}.history-batch-toggle strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.history-batch-toggle small{font-size:.72rem;color:var(--gc-text-muted)}.batch-count{margin-left:auto;white-space:nowrap;font-size:.75rem}.history-batch-members{margin-left:var(--graph-width);border-left:2px solid var(--gc-violet)}
.history-repository-group{border:1px solid var(--gc-border);border-radius:.5rem;overflow:hidden;margin-bottom:.65rem}.history-repository-group[open]{border-color:var(--repository-color)}.history-repository-group summary{display:flex;align-items:center;gap:.65rem;cursor:pointer;padding:.75rem 1rem;background:var(--gc-surface-raised);color:var(--repository-color)}.history-repository-group summary>span{margin-left:auto;color:var(--gc-text-muted);font-size:.8rem}.history-repository-group summary::before{content:'›';font-size:1.2rem}.history-repository-group[open] summary::before{transform:rotate(90deg)}.history-repository-group p{padding:.5rem 1rem;color:var(--gc-text-muted)}.history-repository-group{overflow:auto}
.history-view-footer{display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-top:.6rem;font-size:.75rem;color:var(--gc-text-muted)}.history-view-footer nav{display:flex;align-items:center;gap:.6rem}.history-view-footer button{padding:.3rem}.history-view-footer button:disabled{opacity:.45;cursor:default}
.history-column-labels{display:grid;grid-template-columns:minmax(14rem,2fr) minmax(8rem,1fr) minmax(9rem,1fr) 5rem 11rem;gap:.7rem;padding:.5rem 3.25rem .5rem .75rem}.history-timeline{min-width:calc(var(--graph-width) + 54rem)}.history-view--parallel .history-timeline{min-width:calc(var(--graph-width) + 54rem)}.history-repository-group summary::before{display:none}.history-repository-group[open] .history-repository-chevron{transform:rotate(90deg)}
@media(max-width:1200px){.history-column-labels{grid-template-columns:minmax(12rem,2fr) minmax(7rem,1fr) 5rem}.history-column-author,.history-column-date{display:none}.history-timeline,.history-view--parallel .history-timeline{min-width:calc(var(--graph-width) + 34rem)}}
.workspace-history-list,.history-repository-groups{height:var(--workspace-history-height);max-height:none;overflow:auto}.history-lane-headings>span{position:relative}.history-lane-headings :deep(.resize-x){position:absolute;right:0;top:0;bottom:0;height:100%}.history-lane::before{left:var(--lane-center)}
</style>
