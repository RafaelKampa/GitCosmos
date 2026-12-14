import {defineStore} from 'pinia';
import {ref} from 'vue';
import {ApplicationSettingsApiService,type UserPreferences} from './application-settings-api.service';
import {useApplicationSettings} from '../preferences/application-settings.store';
import {useNavigationTabs} from '../preferences/navigation-tabs.store';
import {useLanguageStore} from '../i18n/language.store';
import {useAccountNotifications} from '../profiles/account-notifications.store';
export const sidebarGroups=['branches','remotes','tags','stashes','submodules'] as const;
export const useUserPreferences=defineStore('user-preferences',()=>{
 const autoExpandGroups=ref<string[]>(['branches']),loaded=ref(false),error=ref('');
 const i18n=useLanguageStore(),settings=useApplicationSettings(),tabs=useNavigationTabs(),notifications=useAccountNotifications();
 const api=new ApplicationSettingsApiService(()=>i18n.language,i18n.t);
 function snapshot():UserPreferences{return JSON.parse(JSON.stringify({scopes:settings.scopes,translateGitTerms:i18n.translateGitTerms,showTabs:tabs.showTabs,showRestore:tabs.showRestore,autoExpandGroups:autoExpandGroups.value,notificationMinutes:notifications.minutes,notificationTargets:notifications.targets}));}
 function apply(value:UserPreferences){settings.scopes=JSON.parse(JSON.stringify(value.scopes));i18n.setTranslateGitTerms(value.translateGitTerms);tabs.showTabs=value.showTabs;tabs.showRestore=value.showRestore;autoExpandGroups.value=[...value.autoExpandGroups];notifications.minutes=value.notificationMinutes;notifications.targets=[...value.notificationTargets];}
 let pending:Promise<void>|undefined;
 async function load(){
  if(loaded.value)return;if(pending)return pending;
  pending=(async()=>{error.value='';try{const value=(await api.getPreferences()).result;if(value){if(!value.scopes||!Array.isArray(value.autoExpandGroups)||!Array.isArray(value.notificationTargets)||typeof value.showTabs!=='boolean')throw new Error(i18n.t('m8Error'));apply(value);}loaded.value=true;}catch{error.value=i18n.t('m8Error');}finally{pending=undefined;}})();return pending;
 }
 async function save(value:UserPreferences,signal?:AbortSignal){const result=await api.savePreferences(value,signal);if(!result.success)throw new Error(i18n.t('m8Error'));apply(value);loaded.value=true;}
 return{autoExpandGroups,loaded,error,snapshot,apply,load,save};
});
