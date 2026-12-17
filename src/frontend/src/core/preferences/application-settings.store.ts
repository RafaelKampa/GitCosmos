import {computed,ref,watch} from 'vue';
import {defineStore} from 'pinia';

export const settingDefaults={
  discoveryFolder:'',cloneFolder:'',diffFont:'Consolas',diffSize:13,tabWidth:4,diffSigns:false,syntax:true,
  historyOrder:'topological',changeIndicators:true,compactRefs:false,branchSpaces:false,avatars:true,
  updateSubmodulesAfterCheckout:false,publishAfterCommit:false,firstParent:false,subjectLength:72,columnGuide:true,spellcheck:true,commitTemplate:'',signedOff:false,issuePattern:'',issueUrl:'',
  mainBranch:'main',noFastForward:false,fetchOnStartup:false,autoFetchMinutes:0,defaultShell:'powershell',
};
export type ApplicationSettings=typeof settingDefaults;
export type SettingKey=keyof ApplicationSettings;
export type SettingsScope={repositoryId?:number;workspaceId?:number};
function read():Record<string,Partial<ApplicationSettings>>{
  try{
    const parsed:unknown=JSON.parse(localStorage.getItem('gitcosmos.settings')??'{}');
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return{};
    return Object.fromEntries(Object.entries(parsed).filter(([key,value])=>/^(global|repository:\d+|workspace:\d+)$/.test(key)&&value&&typeof value==='object'&&!Array.isArray(value)).map(([scope,value])=>[scope,Object.fromEntries(Object.entries(value).filter(([key,item])=>key in settingDefaults&&typeof item===typeof settingDefaults[key as SettingKey]))]));
  }catch{return{};}
}
export const useApplicationSettings=defineStore('application-settings',()=>{
  const scopes=ref(read());const storageError=ref(false);
  const global=computed(()=>({...settingDefaults,...scopes.value.global}));
  function scopeKey(scope:SettingsScope){return scope.workspaceId?`workspace:${scope.workspaceId}`:scope.repositoryId?`repository:${scope.repositoryId}`:'global';}
  function resolve(scope:SettingsScope={}):ApplicationSettings{
    return {...global.value,...(scope.repositoryId?scopes.value[`repository:${scope.repositoryId}`]:{}),...(scope.workspaceId?scopes.value[`workspace:${scope.workspaceId}`]:{})};
  }
  function source(key:SettingKey,scope:SettingsScope){
    if(scope.workspaceId&&scopes.value[`workspace:${scope.workspaceId}`]?.[key]!==undefined)return 'workspace';
    if(scope.repositoryId&&scopes.value[`repository:${scope.repositoryId}`]?.[key]!==undefined)return 'repository';
    return 'global';
  }
  function has(key:SettingKey,scope:SettingsScope){return scopes.value[scopeKey(scope)]?.[key]!==undefined;}
  function set<K extends SettingKey>(key:K,value:ApplicationSettings[K],scope:SettingsScope={}){
    if(typeof value!==typeof settingDefaults[key])return;
    const bounds:Partial<Record<SettingKey,[number,number]>>={diffSize:[10,24],tabWidth:[1,16],subjectLength:[20,200],autoFetchMinutes:[0,60]};
    if(typeof value==='number'&&(!Number.isFinite(value)||bounds[key]&&(value<bounds[key]![0]||value>bounds[key]![1])))return;
    const id=scopeKey(scope);scopes.value[id]={...scopes.value[id],[key]:value};
  }
  function inherit(key:SettingKey,scope:SettingsScope){delete scopes.value[scopeKey(scope)]?.[key];}
  watch(scopes,value=>{try{localStorage.setItem('gitcosmos.settings',JSON.stringify(value));storageError.value=false;}catch{storageError.value=true;}},{deep:true});
  return{scopes,global,storageError,resolve,source,has,set,inherit};
});
