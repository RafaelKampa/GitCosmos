import {defineStore} from 'pinia';
import {ref} from 'vue';
export type SnackbarTone='success'|'error'|'info';
export interface SnackbarNotice{id:number;tone:SnackbarTone;text:string}
export const useSnackbar=defineStore('snackbar',()=>{
 const notice=ref<SnackbarNotice>();let sequence=0;
 function show(tone:SnackbarTone,text:string){notice.value={id:++sequence,tone,text};}
 function dismiss(id?:number){if(notice.value?.id===id)notice.value=undefined;}
 return{notice,show,dismiss};
});
