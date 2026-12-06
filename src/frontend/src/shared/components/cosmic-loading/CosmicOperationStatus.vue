<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { ExecutionApiService } from '../../../core/loading/execution-api.service';
import CosmicProgressSpinner from './CosmicProgressSpinner.vue';
const loading = useLoadingStore(); const i18n = useLanguageStore(); const explorer = useExplorerStore(); const preferences = useExplorerPreferences();
const api = new ExecutionApiService(() => i18n.language, i18n.t); const checking = ref(false);
const unknown = ref(false);
const pending = computed(() => loading.operations.filter(item => item.uncertain));
let controller: AbortController | undefined; let timer: ReturnType<typeof setInterval> | undefined;
async function reconcile() {
  if (checking.value || !pending.value.length) return;
  checking.value = true; controller = new AbortController(); const signal = controller.signal;
  try {
    for (const operation of [...pending.value]) {
      if (signal.aborted) return;
      try {
      const response = await api.getStatus(operation.id, signal);
      if (signal.aborted) return;
      if (response.result && (response.result.id !== operation.id || !['completed', 'failed', 'cancelled'].includes(response.result.state))) continue;
      if (operation.repositoryId) {
        await explorer.refreshRepository(operation.repositoryId, true);
        if (signal.aborted || explorer.error) continue;
        preferences.resourceVersions[operation.repositoryId] = (preferences.resourceVersions[operation.repositoryId] ?? 0) + 1;
      } else { await explorer.refresh(); if (signal.aborted || explorer.error) continue; }
      if (!response.result) unknown.value = true;
      await nextTick(); if (signal.aborted) return;
      loading.finish(operation.id);
      } catch { /* A failed query must not prevent reconciliation of another execution. */ }
    }
  }
  finally { checking.value = false; }
}
watch(() => pending.value.map(item => item.id).join(','), () => {
  if (!pending.value.length) { clearInterval(timer); timer = undefined; return; }
  if (timer === undefined) timer = setInterval(reconcile, 5000);
  void reconcile();
}, { immediate: true });
onMounted(() => { window.addEventListener('online', reconcile); window.addEventListener('focus', reconcile); });
onUnmounted(() => { controller?.abort(); clearInterval(timer); window.removeEventListener('online', reconcile); window.removeEventListener('focus', reconcile); });
</script>
<template><Teleport to="body"><aside v-if="pending.length || unknown" class="cosmic-operation-status" role="status" aria-live="polite" data-cosmic-loading-exempt><span>{{ i18n.t(pending.length ? 'loadingUncertain' : 'loadingUnknown') }}<template v-if="pending.length"> ({{ pending.length }})</template></span><button v-if="pending.length" type="button" :disabled="checking" @click="reconcile"><CosmicProgressSpinner v-if="checking" variant="ring" size="xs" />{{ i18n.t('loadingReconcile') }}</button><button v-else type="button" @click="unknown = false">{{ i18n.t('loadingDismiss') }}</button></aside></Teleport></template>
<style scoped>.cosmic-operation-status { position: fixed; bottom: 32px; right: 16px; z-index: var(--cosmic-loading-status-z-index); max-width: min(560px, calc(100vw - 32px)); padding: 12px; display: flex; gap: 12px; align-items: center; background: var(--gc-surface-raised); color: var(--gc-text); border: 1px solid var(--gc-warning); border-radius: 8px; }button { display: inline-flex; gap: 8px; align-items: center; background: var(--gc-surface); color: var(--gc-text); border: 1px solid var(--gc-border); padding: 8px; }</style>
