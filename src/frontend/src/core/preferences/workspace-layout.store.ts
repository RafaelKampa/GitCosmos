import { defineStore } from 'pinia';
import { ref,watch } from 'vue';
function read():Record<string,number>{
  try{const value:unknown=JSON.parse(localStorage.getItem('gitcosmos.workspacePanels')??'{}');if(!value||typeof value!=='object'||Array.isArray(value))return{};return Object.fromEntries(Object.entries(value).filter(([key,size])=>/^workspace:\d+:/.test(key)&&typeof size==='number'&&Number.isFinite(size)&&size>0&&size<=2400));}catch{return{};}
}
export const useWorkspaceLayout=defineStore('workspace-layout',()=>{
  const sizes=ref(read());
  function get(key:string,fallback:number,min:number,max:number){return Math.min(max,Math.max(min,sizes.value[key]??fallback));}
  function set(key:string,value:number,min:number,max:number){if(Number.isFinite(value))sizes.value[key]=Math.min(max,Math.max(min,value));}
  watch(sizes,value=>{try{localStorage.setItem('gitcosmos.workspacePanels',JSON.stringify(value));}catch{/* Keep resizing available without storage. */}},{deep:true});
  return{sizes,get,set};
});
