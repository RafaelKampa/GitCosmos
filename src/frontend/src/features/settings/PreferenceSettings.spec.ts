import {beforeEach,it,expect} from 'vitest';
import {mount,flushPromises} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import InputText from 'primevue/inputtext';import InputNumber from 'primevue/inputnumber';import Select from 'primevue/select';import Textarea from 'primevue/textarea';
import Settings from './PreferenceSettings.vue';
import {useApplicationSettings} from '../../core/preferences/application-settings.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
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
