import {beforeEach,expect,it} from 'vitest';
import {mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import PullOptions from './PullOptions.vue';
import {useLanguageStore} from '../../../core/i18n/language.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it.each(['pt-BR','en','es'] as const)('offers explicit strategies, explains local changes and preserves opt-in in %s',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);const view=mount(PullOptions,{props:{strategy:'ffOnly',autoStash:false},global:{plugins:[PrimeVue]}});
 try{const select=view.getComponent(Select);expect(select.props('options')!.map((x:{value:string})=>x.value)).toEqual(['ffOnly','merge','rebase']);expect(select.props('ariaLabel')).toBe(i18n.t('pullStrategy'));expect(view.get('small').text()).toBe(i18n.t('pullLocalHelp'));expect(view.findAll('small')).toHaveLength(1);
 select.vm.$emit('update:modelValue','rebase');await view.vm.$nextTick();expect(view.emitted('update:strategy')).toEqual([['rebase']]);await view.get('input').setValue(true);expect(view.emitted('update:autoStash')).toEqual([[true]]);await view.setProps({autoStash:true,disabled:true});expect(view.findAll('small')).toHaveLength(2);expect(view.get('input').attributes('disabled')).toBeDefined();expect(select.props('disabled')).toBe(true);
 }finally{view.unmount();}
});
