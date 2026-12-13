import {ref,watch} from 'vue';
import {defineStore} from 'pinia';
export function tabPath(path:string){return /^(\/|\/settings|\/repositories|\/workspaces|\/repositories\/\d+|\/workspaces\/\d+|\/workspaces\/\d+\/repositories\/\d+)$/.test(path);}
export const useNavigationTabs=defineStore('navigation-tabs',()=>{
 function read():string[]{try{const value:unknown=JSON.parse(localStorage.getItem('gitcosmos.tabs')??'[]');return Array.isArray(value)?[...new Set(value.filter((path):path is string=>typeof path==='string'&&tabPath(path)))].slice(-20):[];}catch{return[];}}
 const paths=ref(read()),closed=ref<string[]>([]);
 function open(path:string){if(tabPath(path)&&!paths.value.includes(path))paths.value=[...paths.value,path].slice(-20);}
 function close(path:string){closed.value=[...closed.value,path].slice(-20);paths.value=paths.value.filter(item=>item!==path);return paths.value.at(-1)??'/';}
 function restore(){const path=closed.value.pop();if(path)open(path);return path;}
 watch(paths,value=>{try{localStorage.setItem('gitcosmos.tabs',JSON.stringify(value));}catch{/* Preserve session tabs when storage is unavailable. */}});
 return{paths,closed,open,close,restore};
});
