import { computed,ref } from 'vue';
import { defineStore } from 'pinia';
import { OperationApiService } from './operation-api.service';
import type { OperationSnapshot,QueueOperation,OperationItem } from './operation.model';
import { operationEvents } from './operation-events';
import { useLanguageStore } from '../i18n/language.store';
import { useLoadingStore } from '../loading/loading.store';
import { useRepositoryActions } from '../repositories/repository-actions.store';
import { ApiError } from '../api/api-error';
import { gitOperationErrorEvent } from '../api/git-operation-error';

export const useOperationStore=defineStore('operations',()=>{
  const i18n=useLanguageStore();const loading=useLoadingStore();const actions=useRepositoryActions();
  const api=new OperationApiService(()=>i18n.language,i18n.t);
  const executions=ref<OperationSnapshot[]>([]);const error=ref('');const connected=ref(false);const page=ref(1);const reading=ref(false);
  const active=computed(()=>executions.value.filter(item=>!item.finishedAt));
  const tokens=new Map<string,string>();const terminal=new Set<string>();let controller:AbortController|undefined;let events:ReturnType<typeof operationEvents>|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;let running=false;let dirty=false;
  function message(cause:unknown){return cause instanceof ApiError?cause.message:i18n.t('networkError');}
  function showDiagnostic(item:OperationItem){if(item.diagnostic)window.dispatchEvent(new CustomEvent(gitOperationErrorEvent,{detail:{message:item.diagnostic,repository:item.name,operation:item.operation}}));}
  function merge(snapshot:OperationSnapshot){
    const old=executions.value.find(item=>item.id===snapshot.id);if(old&&old.revision>=snapshot.revision)return;
    executions.value=[snapshot,...executions.value.filter(item=>item.id!==snapshot.id)].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,520);
    for(const item of snapshot.items){
      const key=snapshot.id+':'+item.position;const token=tokens.get(key);
      if(item.state==='running'&&!token)tokens.set(key,loading.begin({repositoryId:item.repositoryId,label:'loadingOperation',mutation:true},'queued:'+key));
      if(item.state!=='running'&&token){loading.finish(token);tokens.delete(key);}
      if(item.finishedAt&&!terminal.has(key)){
        terminal.add(key);
        // Only refresh known transitions, not every historical entry on startup.
        if(old?.items.some(previous=>previous.position===item.position&&!previous.finishedAt)){showDiagnostic(item);void actions.invalidate(item.repositoryId).catch(()=>{error.value=i18n.t('batchRefreshFailed');});}
      }
    }
  }
  async function refresh(){
    if(reading.value){dirty=true;return;}reading.value=true;
    const signal=controller?.signal;
    try{
      const response=await api.list(1,signal);if(signal?.aborted)return;if(!Array.isArray(response.result))throw new Error();
      for(const snapshot of response.result)merge(snapshot);
      if(page.value>1){const older=await api.list(page.value,signal);if(signal?.aborted)return;if(!Array.isArray(older.result))throw new Error();for(const snapshot of older.result)merge(snapshot);}
      // Active jobs may be outside the requested history page.
      for(const item of [...active.value]){const result=await api.detail(item.id,signal);if(!signal?.aborted&&result.result)merge(result.result);}
      error.value='';
    }catch(cause){if(!signal?.aborted)error.value=message(cause);}
    finally{reading.value=false;if(dirty&&running){dirty=false;void refresh();}}
  }
  async function submit(request:QueueOperation){
    error.value='';try{const result=await api.start(request);if(!result.result)throw new Error();merge(result.result);return result.result;}
    catch(cause){error.value=message(cause);throw cause;}
  }
  async function control(id:string,action:'stop'|'cancel'|'continue'){
    try{const result=await api.control(id,action);if(!result.result)throw new Error();merge(result.result);error.value='';}
    catch(cause){error.value=message(cause);}
  }
  function schedule(){clearTimeout(timer);if(running)timer=setTimeout(()=>{void tick();},connected.value?30000:5000);}
  async function connect(){const transport=createEvents();events=transport;try{await transport.start();}catch{if(running)connected.value=false;}if(!running)await transport.stop().catch(()=>{});}
  async function tick(){await refresh();if(running&&!connected.value){await events?.stop().catch(()=>{});if(running)await connect();}schedule();}
  function createEvents(){return operationEvents(()=>{if(running)void refresh();},value=>{if(running)connected.value=value;});}
  async function start(){if(running)return;running=true;controller=new AbortController();await refresh();if(!running)return;await connect();schedule();}
  function stop(){running=false;controller?.abort();clearTimeout(timer);void events?.stop().catch(()=>{});events=undefined;connected.value=false;for(const token of tokens.values())loading.finish(token);tokens.clear();}
  async function more(){page.value++;await refresh();}
  return {executions,active,error,connected,reading,page,merge,refresh,submit,control,start,stop,more,showDiagnostic};
});
