import {beforeEach,it,expect} from 'vitest';import {createPinia,setActivePinia} from 'pinia';import {mount} from '@vue/test-utils';import {defineComponent,reactive} from 'vue';import {routeLocationKey} from 'vue-router';import {useContextPreferences,providePreferenceContext} from './use-context-preferences';import {useApplicationSettings} from '../../core/preferences/application-settings.store';
import {settingDefaults} from '../../core/preferences/application-settings.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
const Child=defineComponent({setup(){return{settings:useContextPreferences()};},template:'<span>{{settings.diffSize}}</span>'});
it('uses global defaults without a router and reactive route scopes when available',async()=>{
 const s=useApplicationSettings();s.set('diffSize',14);s.set('diffSize',16,{repositoryId:2});s.set('diffSize',18,{workspaceId:3});const global=mount(Child);expect(global.text()).toBe('14');global.unmount();
 const route=reactive({params:{repositoryId:'2',workspaceId:'3',id:''}});const page=mount(Child,{global:{provide:{[routeLocationKey as symbol]:route}}});try{expect(page.text()).toBe('18');route.params.workspaceId='';await page.vm.$nextTick();expect(page.text()).toBe('16');route.params.id='3';await page.vm.$nextTick();expect(page.text()).toBe('18');}finally{page.unmount();}
});
it('uses the embedded repository context instead of the outer workspace route',()=>{
 useApplicationSettings().set('diffSize',20,{repositoryId:2});const Parent=defineComponent({components:{Child},setup(){providePreferenceContext({repositoryId:2,workspaceId:3});},template:'<Child/>'});const page=mount(Parent);expect(page.text()).toBe('20');page.unmount();
});
it('provides defaults when rendered without Pinia or a router',()=>{
 setActivePinia(undefined);const page=mount(Child);try{expect(page.text()).toBe(String(settingDefaults.diffSize));}finally{page.unmount();}
});
