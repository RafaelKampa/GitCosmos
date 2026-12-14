import { afterEach,beforeEach, describe, expect, it,vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { normalizeLanguage, useLanguageStore } from './language.store';
import pt from './translations/pt-BR/app';
import es from './translations/es/app';
import en from './translations/en/app';

describe('languages', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
  afterEach(()=>vi.restoreAllMocks());
  it('keeps standard Git terms by default, translates labels on demand and persists the preference',()=>{
    const store=useLanguageStore();expect(store.translateGitTerms).toBe(false);expect(store.git('Fetch')).toBe('Fetch');
    store.setTranslateGitTerms(true);expect(store.git('Fetch')).toBe('Buscar');expect(store.t('batchPullSelected')).toBe('Atualizar selecionados');
    store.setLanguage('es');expect(store.git('Push')).toBe('Enviar');
    setActivePinia(createPinia());const restored=useLanguageStore();expect(restored.translateGitTerms).toBe(true);expect(restored.git('Merge')).toBe('Fusionar');
    restored.setLanguage('en');expect(restored.git('Merge')).toBe('Merge');restored.setTranslateGitTerms(false);expect(localStorage.getItem('gitcosmos.translateGitTerms')).toBe('false');
  });
  it('falls back to standard terminology if the preference cannot be read',()=>{
    vi.spyOn(Storage.prototype,'getItem').mockImplementation(key=>{if(key==='gitcosmos.translateGitTerms')throw new Error('blocked');return null;});expect(useLanguageStore().translateGitTerms).toBe(false);
  });
  it('keeps translation usable for the session when saving is unavailable',()=>{
    const store=useLanguageStore();const save=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('blocked');});store.setTranslateGitTerms(true);expect(store.translationStorageError).toBe(true);expect(store.git('Push')).toBe('Enviar');save.mockRestore();store.setTranslateGitTerms(false);expect(store.translationStorageError).toBe(false);
  });
  it.each([[null, 'pt-BR'], ['', 'pt-BR'], ['fr', 'pt-BR'], ['PT-br', 'pt-BR'], ['ES-py', 'es'], ['EN-us', 'en']])('normalizes %s', (input, expected) => {
    expect(normalizeLanguage(input)).toBe(expected);
  });
  it('defaults to Portuguese and persists the selected language', () => {
    const store = useLanguageStore();
    expect(store.language).toBe('pt-BR');
    expect(store.t('retry')).toBe('Verificar conexão');
    store.setLanguage('es');
    expect(store.t('retry')).toBe('Verificar conexión');
    expect(localStorage.getItem('gitcosmos.language')).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    setActivePinia(createPinia());
    expect(useLanguageStore().language).toBe('es');
  });
  it('provides the same translation keys in all three languages', () => {
    const store = useLanguageStore();
    const values: string[] = [];
    for (const catalog of [pt, es, en]) {
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(pt).sort());
      for (const value of Object.values(catalog)) expect(value.trim().length).toBeGreaterThan(0);
    }
    for (const language of ['pt-BR', 'es', 'en']) {
      store.setLanguage(language);
      values.push(store.t('title'));
      expect(store.t('networkError')).toBeTruthy();
    }
    expect(new Set(values).size).toBe(3);
  });
});
