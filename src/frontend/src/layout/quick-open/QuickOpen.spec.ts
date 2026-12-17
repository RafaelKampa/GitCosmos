import {beforeEach,it,expect,vi} from 'vitest';import {mount,flushPromises} from '@vue/test-utils';import {createPinia,setActivePinia} from 'pinia';import {createMemoryHistory,createRouter} from 'vue-router';import InputText from 'primevue/inputtext';import PrimeVue from 'primevue/config';
import QuickOpen from './QuickOpen.vue';import {useExplorerStore} from '../../core/catalog/explorer.store';import {useLanguageStore} from '../../core/i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it('searches repository/workspace/settings commands, navigates and opens creation modes',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/');const explorer=useExplorerStore();vi.spyOn(explorer,'refresh').mockResolvedValue();explorer.index={repositories:[{id:1,name:'Repo',localPath:'C:/repo',workspaceIds:[],state:'clean',status:null,error:null}],workspaces:[{id:2,name:'Team'}]};
 const page=mount(QuickOpen,{global:{plugins:[router,PrimeVue],stubs:{Dialog:{props:['visible'],template:'<section v-if="visible"><slot/></section>'},CatalogAddDialog:{name:'CatalogAddDialog',props:['initialMode'],emits:['close','changed'],template:'<div class="add-probe"/>'}}}});
 try{await page.get('.quick-open-trigger').trigger('click');expect(page.text()).toContain('Repo');expect(page.get('.quick-search input').attributes('placeholder')).toBe(useLanguageStore().t('m8QuickPlaceholder'));expect(page.find('.quick-search [data-cosmic-icon=search]').exists()).toBe(true);page.getComponent(InputText).vm.$emit('update:modelValue','missing');await flushPromises();expect(page.text()).toContain(useLanguageStore().t('m8NoResults'));page.getComponent(InputText).vm.$emit('update:modelValue','Repo');await flushPromises();await page.get('input').trigger('keydown',{key:'Enter'});await flushPromises();expect(router.currentRoute.value.path).toBe('/repositories/1');
 for(const [index,mode]of ['local','init','clone'].entries()){await page.get('.quick-open-trigger').trigger('click');await page.findAll('.quick-actions button')[index]!.trigger('click');expect(page.getComponent({name:'CatalogAddDialog'}).props('initialMode')).toBe(mode);page.getComponent({name:'CatalogAddDialog'}).vm.$emit('close');await flushPromises();}
 window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,cancelable:true}));await flushPromises();expect(page.find('input').exists()).toBe(true);window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}));
 }finally{page.unmount();}
});
it('runs searched catalog commands, refreshes changed registrations and handles dialog dismissal',async()=>{
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{template:'<div />'}}]});await router.push('/');
 const refresh=vi.spyOn(useExplorerStore(),'refresh').mockResolvedValue();
 const page=mount(QuickOpen,{global:{plugins:[router,PrimeVue],stubs:{Dialog:{props:['visible'],emits:['update:visible'],template:'<section v-if="visible"><button class="dismiss" @click="$emit(\'update:visible\',false)"/><slot/></section>'},CatalogAddDialog:{name:'CatalogAddDialog',props:['initialMode'],emits:['changed','close'],template:'<div/>'}}}});
 try{
  for(const [key,mode] of [['m8Open','local'],['m8Init','init'],['m8Clone','clone']] as const){
   await page.get('.quick-open-trigger').trigger('click');page.getComponent(InputText).vm.$emit('update:modelValue',useLanguageStore().t(key));await flushPromises();
   await page.get('li button').trigger('click');expect(page.getComponent({name:'CatalogAddDialog'}).props('initialMode')).toBe(mode);
   page.getComponent({name:'CatalogAddDialog'}).vm.$emit('changed');await flushPromises();
   page.getComponent({name:'CatalogAddDialog'}).vm.$emit('close');await flushPromises();
  }
  expect(refresh).toHaveBeenCalledTimes(3);
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'K',metaKey:true,cancelable:true}));await flushPromises();
  await page.get('.dismiss').trigger('click');expect(page.find('input').exists()).toBe(false);
 }finally{page.unmount();}
});
