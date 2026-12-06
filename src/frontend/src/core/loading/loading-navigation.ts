import { nextTick } from 'vue';
import type { Router, RouteLocationNormalized } from 'vue-router';
import { useLoadingStore } from './loading.store';
export function installLoadingNavigation(router: Router) {
  const loading = useLoadingStore(); const tokens = new Map<RouteLocationNormalized, string>();
  const before = router.beforeEach(to => { tokens.set(to, loading.begin({ label: 'loadingOperation', blocking: true })); });
  async function finish(to: RouteLocationNormalized) { await nextTick(); const id = tokens.get(to); if (id) { loading.finish(id); tokens.delete(to); } }
  const after = router.afterEach(to => { void finish(to); });
  const error = router.onError((_cause, to) => { void finish(to); });
  return () => { before(); after(); error(); for (const id of tokens.values()) loading.finish(id); tokens.clear(); };
}
