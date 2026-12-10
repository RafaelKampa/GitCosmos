import {computed,ref} from 'vue';
import {defineStore} from 'pinia';
import {RepositoryBranchApiService} from '../repositories/repository-branch-api.service';
import {useLanguageStore} from '../i18n/language.store';
import {ApiError} from '../api/api-error';
import type {WorkspaceSource} from './workspace-activity.store';

export const useWorkspaceBranches=defineStore('workspace-branches',()=>{
  const i18n=useLanguageStore(),api=new RepositoryBranchApiService(()=>i18n.language,i18n.t);
  const names=ref<string[]>([]),busy=ref(false),error=ref('');
  let request:AbortController|undefined;
  function stop(){request?.abort();request=undefined;busy.value=false;}
  async function load(sources:readonly WorkspaceSource[],workspaceId:number){
    stop();const current=new AbortController();request=current;names.value=[];error.value='';busy.value=true;
    const results:string[][]=[];let next=0;
    async function worker(){
      while(next<sources.length&&!current.signal.aborted){
        const source=sources[next++]!;
        const result=(await api.getBranches(source.id,workspaceId,current.signal)).result;
        if(!result)throw new ApiError(i18n.t('historyError'));
        results.push(result.branches.map(branch=>branch.name));
      }
    }
    try{
      await Promise.all(Array.from({length:Math.min(3,sources.length)},worker));
      if(!current.signal.aborted)names.value=[...new Set(results[0]??[])].filter(name=>results.every(branches=>branches.includes(name))).sort();
    }catch(cause){if(!current.signal.aborted){error.value=cause instanceof ApiError?cause.message:i18n.t('historyError');current.abort();}}
    finally{if(request===current){request=undefined;busy.value=false;}}
  }
  const choices=computed(()=>[{label:i18n.t('whAllBranches'),value:''},...names.value.map(name=>({label:name,value:name}))]);
  return{names,busy,error,choices,load,stop};
});
