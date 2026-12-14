import {inject,type InjectionKey,type Ref} from 'vue';
import type {UserPreferences} from '../../core/settings/application-settings-api.service';
export interface SettingsParticipant{ready:()=>boolean;validate:()=>void;save:(signal:AbortSignal)=>Promise<void>;discard:()=>void;}
export interface SettingsSession{busy:Ref<boolean>;draft:Ref<UserPreferences>;register:(participant:SettingsParticipant)=>()=>void;}
export const settingsSessionKey:InjectionKey<SettingsSession>=Symbol('settings-session');
export function useSettingsSession(){return inject(settingsSessionKey,null);}
