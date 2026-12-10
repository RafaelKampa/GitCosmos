import { ref,computed } from 'vue';
import { defineStore } from 'pinia';
import { RepositoryHistoryApiService } from '../repositories/repository-history-api.service';
import { RepositoryChangesApiService } from '../repositories/repository-changes-api.service';
import type { GitCommit } from '../repositories/models/repository-history.model';
import type { RepositoryChanges } from '../repositories/models/repository-changes.model';
import { useLanguageStore } from '../i18n/language.store';
import { ApiError } from '../api/api-error';
import { sameSnapshot } from '../../shared/utils/same-snapshot';
export interface WorkspaceSource { id:number; name:string; }
export interface WorkspaceHistoryRow { repositoryId:number; name:string; commit:GitCommit; }
interface SourcePage { rows:WorkspaceHistoryRow[]; page:number; snapshot:string|null; more:boolean; }
export const useWorkspaceActivity=defineStore('workspace-activity',()=>{
  const i18n=useLanguageStore();const history=new RepositoryHistoryApiService(()=>i18n.language,i18n.t);const api=new RepositoryChangesApiService(()=>i18n.language,i18n.t);
  const pages=ref<Record<number,SourcePage>>({});const changes=ref<Record<number,RepositoryChanges>>({});const errors=ref<Record<number,string>>({});const busy=ref(false);
  const rows=computed(()=>Object.values(pages.value).flatMap(page=>page.rows).sort((a,b)=>Date.parse(b.commit.authoredAt)-Date.parse(a.commit.authoredAt)||a.repositoryId-b.repositoryId||a.commit.sha.localeCompare(b.commit.sha)));
  const more=computed(()=>Object.values(pages.value).some(page=>page.more));
  let generation=0;const requests=new Map<number,AbortController>();
  function stop(){generation++;for(const controller of requests.values())controller.abort();requests.clear();busy.value=false;}
  function reset(){stop();pages.value={};changes.value={};errors.value={};}
  async function read(source:WorkspaceSource,workspaceId:number,filters:{branch:string;search:string},append=false){
    requests.get(source.id)?.abort();const controller=new AbortController();requests.set(source.id,controller);const signal=controller.signal;
    const previous=pages.value[source.id];
    try {
      const result=(await history.getHistory(workspaceId,source.id,append?previous?.page??0:0,append?previous?.snapshot??null:null,signal,filters)).result;
      if(signal.aborted)return;if(!result)throw new ApiError(i18n.t('historyError'));
      if(!append&&previous?.snapshot===result.snapshot){delete errors.value[source.id];return;}
      const incoming=result.commits.map(commit=>({repositoryId:source.id,name:source.name,commit}));
      let last=result;let count=1;
      if(!append)while(count<(previous?.page??1)&&last.hasMore){
        const extra=(await history.getHistory(workspaceId,source.id,count,last.snapshot,signal,filters)).result;
        if(signal.aborted)return;if(!extra)throw new ApiError(i18n.t('historyError'));
        incoming.push(...extra.commits.map(commit=>({repositoryId:source.id,name:source.name,commit})));last=extra;count++;
      }
      const next={rows:append?[...previous?.rows??[],...incoming]:incoming,page:append?(previous?.page??0)+1:count,snapshot:last.snapshot,more:last.hasMore};
      if(!sameSnapshot(previous,next))pages.value[source.id]=next;delete errors.value[source.id];
    }catch(cause){if(!signal.aborted)errors.value[source.id]=cause instanceof ApiError?cause.message:i18n.t('historyError');}
    finally{if(requests.get(source.id)===controller)requests.delete(source.id);}
  }
  async function readChanges(source:WorkspaceSource,workspaceId:number){
    requests.get(source.id)?.abort();const controller=new AbortController();requests.set(source.id,controller);
    try{const result=(await api.getChanges(workspaceId,source.id,controller.signal)).result;if(controller.signal.aborted)return;if(!result)throw new ApiError(i18n.t('changesError'));
      if(!sameSnapshot(changes.value[source.id],result))changes.value[source.id]=result;delete errors.value[source.id];
    }catch(cause){if(!controller.signal.aborted)errors.value[source.id]=cause instanceof ApiError?cause.message:i18n.t('changesError');}
    finally{if(requests.get(source.id)===controller)requests.delete(source.id);}
  }
  async function load(sources:readonly WorkspaceSource[],workspaceId:number,mode:'history'|'changes',filters={branch:'',search:''},append=false){
    if(busy.value)return;busy.value=true;const version=generation;let position=0;
    // Bound read concurrency for large workspaces; each repository keeps its own snapshot.
    async function worker(){while(version===generation&&position<sources.length){const source=sources[position++]!;
      if(mode==='changes')await readChanges(source,workspaceId);else if(!append||pages.value[source.id]?.more)await read(source,workspaceId,filters,append);
    }}
    try{await Promise.all(Array.from({length:Math.min(3,sources.length)},worker));}finally{if(version===generation)busy.value=false;}
  }
  return {rows,changes,errors,busy,more,pages,load,read,readChanges,reset,stop};
});
