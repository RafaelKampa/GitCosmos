import { defineStore } from 'pinia';
import { ref } from 'vue';

const storageKey = 'gitcosmos.repositoryOrder';
function uniqueIds(ids: readonly number[]) { return [...new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0))]; }
export function movedRepositoryIds(ids: readonly number[], visibleIds: readonly number[], source: number, target: number): number[] | null {
  const all = uniqueIds(ids); const visible = all.filter(id => visibleIds.includes(id));
  const from = visible.indexOf(source); const to = visible.indexOf(target);
  if (from < 0 || to < 0 || from === to) return null;
  visible.splice(to, 0, visible.splice(from, 1)[0]!);
  let index = 0;
  return all.map(id => visibleIds.includes(id) ? visible[index++]! : id);
}
function savedOrders(): Record<string, number[]> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, number[]] => Array.isArray(entry[1])).map(([key, ids]) => [key, uniqueIds(ids)]));
  } catch { return {}; }
}

export const useRepositoryOrder = defineStore('repository-order', () => {
  const orders = ref(savedOrders());
  function ordered(key: string, ids: readonly number[]): number[] {
    const available = uniqueIds(ids); const saved = orders.value[key] ?? [];
    return [...saved.filter(id => available.includes(id)), ...available.filter(id => !saved.includes(id))];
  }
  function save(key: string, ids: readonly number[]) {
    orders.value[key] = uniqueIds(ids);
    try { localStorage.setItem(storageKey, JSON.stringify(orders.value)); } catch { /* Keep the session order when browser storage is unavailable. */ }
  }
  // Move only visible slots. Hidden repositories retain their positions, and
  // reviewed/running batches retain their own immutable sequence of rows.
  function move(key: string, ids: readonly number[], visibleIds: readonly number[], source: number, target: number): boolean {
    const next = movedRepositoryIds(ids, visibleIds, source, target);
    if (!next) return false;
    save(key, next);
    return true;
  }
  return { ordered, move, save };
});
