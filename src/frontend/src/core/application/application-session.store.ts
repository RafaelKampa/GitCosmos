import {defineStore} from 'pinia';
import {ref} from 'vue';
export const useApplicationSession=defineStore('application-session',()=>{const stopped=ref(false);return{stopped};});
