import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {mount,flushPromises} from '@vue/test-utils';
import {ref} from 'vue';
import {settingsSessionKey} from './settings-session';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
import {createPinia,setActivePinia} from 'pinia';
import Settings from './TranslationSettings.vue';
import Dialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import {useLanguageStore} from '../../core/i18n/language.store';
import {gitTerminology} from '../../core/i18n/git-terminology';
import PrimeVue from 'primevue/config';
import Select from 'primevue/select';
import LanguageSwitcher from '../../shared/components/language-switcher/LanguageSwitcher.vue';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});afterEach(()=>vi.restoreAllMocks());
const global={stubs:{LanguageSwitcher:true,Dialog:{props:{visible:Boolean,header:String,closable:Boolean,closeOnEscape:Boolean,size:Number,icon:String},emits:['update:visible'],template:'<div v-if="visible" role="dialog"><slot/><footer><slot name="footer"/></footer></div>'},CosmicButton:{props:['label'],emits:['click'],template:'<button @click="$emit(\'click\')">{{ label }}</button>'}}};
it('edits the page draft without applying translations until the global save',async()=>{
 const draft=ref(useUserPreferences().snapshot());const page=mount(Settings,{global:{...global,provide:{[settingsSessionKey as symbol]:{draft,busy:ref(false),register:()=>()=>{}}}}});
 try{expect((page.get('input').element as HTMLInputElement).checked).toBe(false);await page.get('input').setValue(true);expect(draft.value.translateGitTerms).toBe(true);expect(useLanguageStore().translateGitTerms).toBe(false);}finally{page.unmount();}
});
it('defaults to standard terms and saves changes immediately without reloading',async()=>{
 const page=mount(Settings,{global});try{expect((page.get('input').element as HTMLInputElement).checked).toBe(false);await page.get('input').setValue(true);expect(useLanguageStore().translateGitTerms).toBe(true);expect(localStorage.getItem('gitcosmos.translateGitTerms')).toBe('true');await page.get('input').setValue(false);expect(useLanguageStore().git('Merge')).toBe('Merge');}finally{page.unmount();}
});
it.each(['pt-BR','en','es'])('shows the complete glossary and closes the help dialog in %s',async language=>{
 const i18n=useLanguageStore();i18n.setLanguage(language);i18n.setTranslateGitTerms(true);const page=mount(Settings,{global});
 try{
  expect(page.get('h2').text()).toBe(({ 'pt-BR':'Preferências de Idioma',en:'Language preferences',es:'Preferencias de idioma' } as Record<string,string>)[language]);expect(page.find('[role=dialog]').exists()).toBe(false);
  await page.get('.translation-help-open').trigger('click');expect(page.get('.translation-help-open').attributes('aria-expanded')).toBe('true');
  expect(page.getComponent(Dialog).props()).toMatchObject({visible:true,closable:false,closeOnEscape:true,icon:'help',size:840});
  for(const term of gitTerminology){expect(page.get('tbody').text()).toContain(term.en);expect(page.get('tbody').text()).toContain(term.pt);expect(page.get('tbody').text()).toContain(term.es);}
  expect(page.findAll('footer button')).toHaveLength(1);await page.get('footer button').trigger('click');expect(page.find('[role=dialog]').exists()).toBe(false);
  await page.get('.translation-help-open').trigger('click');page.getComponent(Dialog).vm.$emit('update:visible',false);await flushPromises();expect(page.find('[role=dialog]').exists()).toBe(false);
 }finally{page.unmount();}
});
it('warns about browser storage failures while still applying the preference',async()=>{
 const page=mount(Settings,{global});try{vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('blocked');});await page.get('input').setValue(true);expect(page.get('[role=alert]').text()).toBe(useLanguageStore().t('m8StorageError'));expect(useLanguageStore().translateGitTerms).toBe(true);}finally{page.unmount();}
});

it('places the PrimeVue language selector above Git terminology and applies the selected language',async()=>{
 const page=mount(Settings,{global:{...global,plugins:[PrimeVue],stubs:{...global.stubs,LanguageSwitcher:false}}});
 try{
  const language=page.get('.translation-language');
  expect(language.text()).toContain(useLanguageStore().t('language'));
  expect(language.element.nextElementSibling).toBe(page.get('.translation-toggle').element);
  const select=page.getComponent(LanguageSwitcher).getComponent(Select);
  select.vm.$emit('update:modelValue','es');await flushPromises();
  expect(useLanguageStore().language).toBe('es');
  expect(localStorage.getItem('gitcosmos.language')).toBe('es');
  expect(page.get('.translation-description').text()).toBe(useLanguageStore().t('translationSettingsDescription'));
 }finally{page.unmount();}
});
