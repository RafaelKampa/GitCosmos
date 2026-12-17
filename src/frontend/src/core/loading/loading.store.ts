import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { TranslationKey } from '../i18n/language.store';

export interface LoadingOperation { id: string; label: TranslationKey; repositoryId?: number; blocking?: boolean; uncertain?: boolean; mutation?: boolean; requestKey?: string }
export const useLoadingStore = defineStore('loading', () => {
  const operations = ref<LoadingOperation[]>([]);
  const blockers = computed(() => operations.value.filter(operation => operation.blocking && !operation.uncertain));
  const blocking = computed(() => blockers.value.length > 0);
  function begin(operation: Omit<LoadingOperation, 'id'>, id: string = crypto.randomUUID()): string {
    if (!operations.value.some(item => item.id === id)) operations.value.push({ ...operation, id });
    return id;
  }
  function finish(id: string) { operations.value = operations.value.filter(item => item.id !== id); }
  function uncertain(id: string) { const operation = operations.value.find(item => item.id === id); if (operation) operation.uncertain = true; }
  function repositoryBusy(id: number) { return operations.value.some(operation => operation.repositoryId === id && (operation.mutation === true || operation.uncertain === true)); }
  return { operations, blockers, blocking, begin, finish, uncertain, repositoryBusy };
});
