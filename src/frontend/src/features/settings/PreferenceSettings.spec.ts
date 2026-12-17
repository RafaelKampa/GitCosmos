import {beforeEach,it,expect} from 'vitest';
import {mount,flushPromises} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import InputText from 'primevue/inputtext';import InputNumber from 'primevue/inputnumber';import Select from 'primevue/select';import Textarea from 'primevue/textarea';
import Settings from './PreferenceSettings.vue';
import {useApplicationSettings} from '../../core/preferences/application-settings.store';
import {ref} from 'vue';
import {settingsSessionKey} from './settings-session';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it('separates history settings and edits only the pending global draft inside the settings page',async()=>{
 const draft=ref(useUserPreferences().snapshot());const page=mount(Settings,{props:{onlyHistory:true},global:{plugins:[PrimeVue],provide:{[settingsSessionKey as symbol]:{draft,busy:ref(false),register:()=>()=>{}}}}});
 try{
  expect(page.findAll('.settings-section-card')).toHaveLength(1);await page.get('#pref-avatars').setValue(false);expect(draft.value.scopes.global?.avatars).toBe(false);expect(useApplicationSettings().global.avatars).toBe(true);
  page.getComponent(Select).vm.$emit('update:modelValue','date');await flushPromises();expect(draft.value.scopes.global?.historyOrder).toBe('date');
  await page.setProps({onlyHistory:false,excludeHistory:true});expect(page.find('#pref-avatars').exists()).toBe(false);expect(page.findAll('.settings-section-card')).toHaveLength(5);
 }finally{page.unmount();}
});
it('edits each preference type in the workspace context and returns overridden fields to inheritance',async()=>{
 const s=useApplicationSettings(),page=mount(Settings,{props:{repositoryId:2,workspaceId:5},global:{plugins:[PrimeVue]}});
 try{expect(page.findAll('.settings-section-card')).toHaveLength(6);
 for(const input of page.findAllComponents(InputText)){input.vm.$emit('update:modelValue','custom');}for(const input of page.findAllComponents(InputNumber)){input.vm.$emit('update:modelValue',null);}page.findAllComponents(InputNumber)[0]!.vm.$emit('update:modelValue',16);
 page.getComponent(Textarea).vm.$emit('update:modelValue','Subject\nBody');page.findAllComponents(Select)[0]!.vm.$emit('update:modelValue','date');page.findAllComponents(Select)[1]!.vm.$emit('update:modelValue','gitbash');
 await page.get('input[type=checkbox]').setValue(true);await flushPromises();expect(s.resolve({workspaceId:5}).commitTemplate).toBe('Subject\nBody');expect(s.resolve({workspaceId:5}).historyOrder).toBe('date');expect(s.global.historyOrder).toBe('topological');
 for(const button of page.findAll('small button'))await button.trigger('click');expect(Object.keys(s.scopes['workspace:5']!)).toHaveLength(0);
 s.storageError=true;await page.vm.$nextTick();expect(page.find('[role=alert]').exists()).toBe(true);
 await page.setProps({workspaceId:undefined});page.getComponent(InputText).vm.$emit('update:modelValue','repo');await flushPromises();expect(s.source('discoveryFolder',{repositoryId:2})).toBe('repository');
 }finally{page.unmount();}
});

it('offers a startup-only fetch preference and saves it in the global draft',async()=>{const draft=ref(useUserPreferences().snapshot());const page=mount(Settings,{global:{plugins:[PrimeVue],provide:{[settingsSessionKey as symbol]:{draft,busy:ref(false),register:()=>()=>{}}}}});try{expect(page.find('#pref-autoFetchMinutes').exists()).toBe(false);await page.get('#pref-fetchOnStartup').setValue(true);expect(draft.value.scopes.global?.fetchOnStartup).toBe(true);expect(useApplicationSettings().global.fetchOnStartup).toBe(false);expect(page.text()).toContain('Não há repetição por intervalo');}finally{page.unmount();}});
