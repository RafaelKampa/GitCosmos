import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
export const explorerColors = { red: '--gc-explorer-red', orange: '--gc-heading-h1', yellow: '--gc-warning', green: '--gc-success', blue: '--gc-primary', violet: '--gc-violet', neutral: '--gc-explorer-neutral' } as const;
export type ExplorerColor = keyof typeof explorerColors;
function read(key: string): Record<string, string> { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([id, name]) => /^(repository|workspace):\d+$/.test(id) && typeof name === 'string' && name.trim().length > 0 && name.length <= 100)) : {}; } catch { return {}; } }
export const useExplorerAppearance = defineStore('explorer-appearance', () => {
  const names = ref(read('gitcosmos.repositoryAliases')); const colors = ref(read('gitcosmos.explorerColors'));
  function name(id: number, fallback: string) { return names.value['repository:' + id] ?? fallback; }
  function color(key: string) { const value = colors.value[key]; return value && Object.hasOwn(explorerColors, value) ? `var(${explorerColors[value as ExplorerColor]})` : undefined; }
  function style(key: string) { return { color: color(key), '--gc-change-color': color(key) ?? 'var(--gc-heading-h1)' }; }
  function setColor(key: string, value: ExplorerColor | '') { if (value) colors.value[key] = value; else delete colors.value[key]; }
  watch(names, value => localStorage.setItem('gitcosmos.repositoryAliases', JSON.stringify(value)), { deep: true }); watch(colors, value => localStorage.setItem('gitcosmos.explorerColors', JSON.stringify(value)), { deep: true });
  return { names, colors, name, color, style, setColor };
});
