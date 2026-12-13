import {computed,inject,provide,type InjectionKey} from 'vue';
import {routeLocationKey} from 'vue-router';
import {getActivePinia} from 'pinia';
import {useApplicationSettings,settingDefaults,type SettingsScope} from '../../core/preferences/application-settings.store';
const preferenceContext:InjectionKey<SettingsScope>=Symbol('preference-context');
export function providePreferenceContext(scope:SettingsScope){provide(preferenceContext,scope);}
export function useContextPreferences(){
 const scope=inject(preferenceContext,undefined),route=inject(routeLocationKey,undefined),settings=getActivePinia()?useApplicationSettings():undefined;
 return computed(()=>settings?.resolve(scope??{repositoryId:Number(route?.params.repositoryId)||0,workspaceId:Number(route?.params.workspaceId||route?.params.id)||0})??settingDefaults);
}
