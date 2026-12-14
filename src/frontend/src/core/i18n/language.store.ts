import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import pt from './translations/pt-BR/app';
import es from './translations/es/app';
import en from './translations/en/app';
import {translateGitTerminology} from './git-terminology';

export type Language = 'pt-BR' | 'es' | 'en';
export type TranslationKey = keyof typeof pt;
const catalogs = { 'pt-BR': pt, es, en };

export function normalizeLanguage(value: string | null): Language {
  const language = (value ?? '').toLowerCase();
  if (language.startsWith('es')) return 'es';
  if (language.startsWith('en')) return 'en';
  return 'pt-BR';
}

export const useLanguageStore = defineStore('language', () => {
  function savedGitTranslation(){try{return localStorage.getItem('gitcosmos.translateGitTerms')==='true';}catch{return false;}}
  const translateGitTerms=ref(savedGitTranslation()),translationStorageError=ref(false);
  const language = ref<Language>(normalizeLanguage(localStorage.getItem('gitcosmos.language')));
  const messages = computed(() => catalogs[language.value]);
  function git(text:string):string{return translateGitTerminology(text,language.value,translateGitTerms.value);}
  function t(key: TranslationKey): string { return git(messages.value[key]); }
  function setTranslateGitTerms(enabled:boolean){
    translateGitTerms.value=enabled;translationStorageError.value=false;
    try{localStorage.setItem('gitcosmos.translateGitTerms',String(enabled));}catch{translationStorageError.value=true;}
  }
  function setLanguage(value: string): void {
    language.value = normalizeLanguage(value);
    localStorage.setItem('gitcosmos.language', language.value);
    document.documentElement.lang = language.value;
  }
  return { language, t, setLanguage,git,translateGitTerms,setTranslateGitTerms,translationStorageError };
});
