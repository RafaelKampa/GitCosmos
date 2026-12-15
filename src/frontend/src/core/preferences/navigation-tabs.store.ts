import {ref,watch} from 'vue';
import {defineStore} from 'pinia';
export type TabCloseAction='left'|'right'|'others'|'all';
export function tabPath(path:string){return /^(\/|\/settings|\/repositories|\/workspaces|\/repositories\/\d+(?:\/statistics)?|\/workspaces\/\d+(?:\/statistics)?|\/workspaces\/\d+\/repositories\/\d+(?:\/statistics)?)$/.test(path);}
export const useNavigationTabs=defineStore('navigation-tabs',()=>{
 function preference(key:string,fallback:boolean){try{const value=localStorage.getItem(key);return value===null?fallback:value==='true';}catch{return fallback;}}
 const showTabs=ref(preference('gitcosmos.showTabs',true)),showRestore=ref(preference('gitcosmos.showRestoreTab',false));
 watch([showTabs,showRestore],([tabs,restore])=>{try{localStorage.setItem('gitcosmos.showTabs',String(tabs));localStorage.setItem('gitcosmos.showRestoreTab',String(restore));}catch{/* Keep preferences for this session when storage is unavailable. */}});
 function read():string[]{try{const value:unknown=JSON.parse(localStorage.getItem('gitcosmos.tabs')??'[]');return Array.isArray(value)?[...new Set(value.filter((path):path is string=>typeof path==='string'&&tabPath(path)))].slice(-20):[];}catch{return[];}}
 const paths=ref(read()),closed=ref<string[]>([]);
 function open(path:string){if(tabPath(path)&&!paths.value.includes(path))paths.value=[...paths.value,path].slice(-20);}
 function close(path:string){closed.value=[...closed.value,path].slice(-20);paths.value=paths.value.filter(item=>item!==path);return paths.value.at(-1)??'/';}
 function restore(){const path=closed.value.pop();if(path)open(path);return path;}
 function closeMany(path:string,action:TabCloseAction){
  const index=paths.value.indexOf(path);if(index<0)return;
  const removed=paths.value.filter((item,position)=>action==='all'||(action==='left'?position<index:action==='right'?position>index:item!==path));
  closed.value=[...closed.value,...removed].slice(-20);paths.value=paths.value.filter(item=>!removed.includes(item));
  return paths.value.at(-1);
 }
 watch(paths,value=>{try{localStorage.setItem('gitcosmos.tabs',JSON.stringify(value));}catch{/* Preserve session tabs when storage is unavailable. */}});
 return{paths,closed,open,close,restore,showTabs,showRestore,closeMany};
});
