import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { GitAccountApiService, type GitAccount } from './git-account-api.service';
import { useLanguageStore } from '../i18n/language.store';
interface Target { id: number; name: string; }
interface Notice extends Target { restored: boolean; }
const key = 'gitcosmos.accountNotifications';
function read(): { targets: Target[]; minutes: number } {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as { targets?: Target[]; minutes?: number };
    return { targets: Array.isArray(saved.targets) ? saved.targets.filter(item => Number.isInteger(item?.id) && item.id > 0 && typeof item.name === 'string' && item.name.length <= 100).slice(0, 100) : [], minutes: saved.minutes && [5, 15, 60].includes(saved.minutes) ? saved.minutes : 15 };
  } catch { return { targets: [], minutes: 15 }; }
}
export const useAccountNotifications = defineStore('account-notifications', () => {
  const initial = read(); const targets = ref(initial.targets); const minutes = ref(initial.minutes); const notices = ref<Notice[]>([]);
  const i18n = useLanguageStore(); const api = new GitAccountApiService(() => i18n.language, i18n.t);
  const states = new Map<number, boolean>(); let controller: AbortController | undefined; let timer: ReturnType<typeof setTimeout> | undefined; let active = false;
  function enabled(id: number) { return targets.value.some(item => item.id === id); }
  function toggle(account: GitAccount, value: boolean) { targets.value = targets.value.filter(item => item.id !== account.id); if (value) targets.value.push({ id: account.id, name: account.name }); else { states.delete(account.id); dismiss(account.id); } }
  function dismiss(id: number) { notices.value = notices.value.filter(item => item.id !== id); }
  function schedule() { clearTimeout(timer); if (active && targets.value.length) timer = setTimeout(() => { void checkNow().finally(schedule); }, minutes.value * 60_000); }
  async function checkNow() {
    if (controller || document.visibilityState === 'hidden') return;
    const current = new AbortController(); controller = current;
    try {
      for (const target of [...targets.value]) {
        if (current.signal.aborted) break;
        let connected = false;
        try { connected = (await api.connectionStatus(target.id, current.signal)).result === true; } catch { /* Show a connection notice, never a Git mutation/retry or repository reload. */ }
        if (current.signal.aborted || !enabled(target.id)) continue;
        const previous = states.get(target.id); states.set(target.id, connected);
        if (previous !== connected && (!connected || previous === false)) { dismiss(target.id); notices.value.push({ ...target, restored: connected }); notices.value = notices.value.slice(-10); }
      }
    } finally { if (controller === current) controller = undefined; }
  }
  function start() { active = true; schedule(); }
  function stop() { active = false; clearTimeout(timer); controller?.abort(); controller = undefined; }
  watch([targets, minutes], () => { try { localStorage.setItem(key, JSON.stringify({ targets: targets.value, minutes: minutes.value })); } catch { /* Keep session preferences if browser storage is unavailable. */ } if (active) { controller?.abort(); controller = undefined; schedule(); } }, { deep: true });
  return { targets, minutes, notices, enabled, toggle, dismiss, checkNow, start, stop };
});
