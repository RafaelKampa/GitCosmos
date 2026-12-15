import {beforeEach,it,expect} from 'vitest';
import {mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import Summary from './StatisticsSummary.vue';
import {useLanguageStore} from '../../core/i18n/language.store';
import {useExplorerAppearance} from '../../core/preferences/explorer-appearance.store';
import type {StatisticsResult} from '../../core/statistics/statistics-api.service';
const empty:StatisticsResult={totalCommits:0,sharedCommits:0,months:[],contributors:[],repositories:[]};
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it.each(['pt-BR','es','en'])('shows empty states and accessible metric headings in %s',language=>{
 useLanguageStore().setLanguage(language);const page=mount(Summary,{props:{result:empty}});try{expect(page.get('[role=status]').text()).toBe(useLanguageStore().t('s10Empty'));expect(page.findAll('dt')).toHaveLength(3);expect(page.findAll('table')).toHaveLength(3);}finally{page.unmount();}
});
it('renders UTC months, deduplication, repository aliases and partial errors, and paginates contributors',async()=>{
 useExplorerAppearance().names['repository:1']='Alias';const contributors=Array.from({length:51},(_,id)=>({key:String(id),name:'Author '+id,email:'a'+id+'@example.com',commits:1,participation:1.96}));const result={...empty,totalCommits:51,sharedCommits:2,months:[{month:'2026-01',commits:51},{month:'2026-02',commits:0}],contributors,repositories:[{repositoryId:1,name:'Raw',referenceSha:'a'.repeat(40),commits:51,error:null},{repositoryId:2,name:'Failed',referenceSha:'',commits:0,error:'Unavailable'}]};
 const page=mount(Summary,{props:{result},global:{stubs:{AuthorAvatar:true}}});try{expect(page.text()).toContain('Alias');expect(page.get('[role=alert]').text()).toBe('Unavailable');expect(page.findAll('.statistics-bar').map(bar=>(bar.element as HTMLElement).style.width)).toEqual(['70%','0%']);expect(page.findAll('tbody')[1]!.findAll('tr')).toHaveLength(50);await page.findAll('nav button')[1]!.trigger('click');expect(page.findAll('tbody')[1]!.text()).toContain('Author 50');await page.findAll('nav button')[0]!.trigger('click');expect(page.findAll('tbody')[1]!.text()).toContain('Author 0');await page.setProps({result:empty});expect(page.find('nav').exists()).toBe(false);}finally{page.unmount();}
});
