import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
export type GitGroup = 'branches' | 'remotes' | 'tags' | 'submodules';
export type GitSort = 'alphabetical' | 'reverse' | 'recent';
function read<T>(key: string, valid: (value: unknown) => value is T): Record<string, T> {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}'); if (!value || typeof value !== 'object' || Array.isArray(value)) return {}; return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => valid(entry[1]))); } catch { return {}; }
}
export const useGitGroups = defineStore('git-groups', () => {
  const sorts = ref(read('gitcosmos.groupSorts', (value): value is GitSort => ['alphabetical', 'reverse', 'recent'].includes(value as string)));
  const used = ref(read('gitcosmos.usedReferences', (value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0));
  const stale = ref<Record<number, string[]>>({});
  function sort(repositoryId: number, group: GitGroup): GitSort { return sorts.value[repositoryId + ':' + group] ?? 'alphabetical'; }
  function markUsed(repositoryId: number, reference: string) { used.value[repositoryId + ':' + reference] = Date.now(); }
  function order<T>(items: readonly T[], repositoryId: number, group: GitGroup, name: (item: T) => string, reference: (item: T) => string, language: string): T[] {
    const mode = sort(repositoryId, group);
    return [...items].sort((a, b) => (mode === 'recent' ? (used.value[repositoryId + ':' + reference(b)] ?? 0) - (used.value[repositoryId + ':' + reference(a)] ?? 0) : 0) || name(a).localeCompare(name(b), language) * (mode === 'reverse' ? -1 : 1));
  }
  watch(sorts, value => localStorage.setItem('gitcosmos.groupSorts', JSON.stringify(value)), { deep: true });
  watch(used, value => localStorage.setItem('gitcosmos.usedReferences', JSON.stringify(value)), { deep: true });
  return { sorts, used, stale, sort, markUsed, order };
});
