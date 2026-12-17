<script setup lang="ts">
import { useOperationStore } from '../../core/operations/operation.store';
import { useLanguageStore } from '../../core/i18n/language.store';
import CosmicButton from '../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicProgressSpinner from '../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import type { TranslationKey } from '../../core/i18n/language.store';
import { computed } from 'vue';
import { useExplorerAppearance } from '../../core/preferences/explorer-appearance.store';
const props=defineProps<{workspaceId?:number}>();
const operations=useOperationStore();const i18n=useLanguageStore();
const appearance=useExplorerAppearance();
const executions=computed(()=>props.workspaceId===undefined?operations.executions:operations.executions.filter(execution=>execution.items.some(item=>item.workspaceId===props.workspaceId)));
const stateKeys:Record<string,TranslationKey>={queued:'opsQueued',running:'loadingOperation',stopping:'opsStopping',paused:'batchPaused',done:'batchResults',failed:'batchFailed',cancelled:'opsCancelledState',interrupted:'opsInterrupted',uncertain:'loadingUncertainShort',success:'batchSuccess'};
const codeKeys:Record<string,TranslationKey>={authentication:'opsAuthentication',review:'opsReview',unknown:'opsUnknown',interrupted:'opsUnknown',cancelled:'opsCancelled',failed:'opsReview'};
</script>
<template>
  <p class="operation-policy">{{ i18n.t('opsRetention') }}</p>
  <p role="status">{{ i18n.t(operations.connected?'opsLive':'opsPolling') }}</p>
  <p v-if="operations.error" role="alert">{{ operations.error }}</p>
  <CosmicButton severity="secondary" cosmic-icon="fetch" :label="i18n.t('workspaceRefresh')" :disabled="operations.reading" :loading="operations.reading" @click="operations.refresh" />
  <p v-if="!executions.length">{{ i18n.t('noOperations') }}</p>
  <article v-for="execution in executions" :key="execution.id" class="operation-history-entry">
    <header><strong>{{ i18n.t(stateKeys[execution.state]!) }}</strong><code>{{ execution.id }}</code></header>
    <small>{{ execution.createdAt }} · {{ i18n.t('opsParallelism') }}: {{ execution.parallelism }}</small>
    <p role="status"><CosmicProgressSpinner v-if="['queued','running','stopping'].includes(execution.state)" variant="ring" size="xs" /> {{ execution.items.filter(item=>item.finishedAt).length }} / {{ execution.items.length }}</p>
    <progress :value="execution.items.filter(item=>item.finishedAt).length" :max="execution.items.length" :aria-label="i18n.t('opsProgress')" />
    <ul><li v-for="item in execution.items" :key="item.position"><strong>{{ item.position }}. {{ appearance.name(item.repositoryId,item.name) }}</strong><code v-if="item.resultSha" class="operation-result-sha"> {{ item.resultSha }}</code> · {{ item.operation==='create'?i18n.t('wbCreateBranch'):item.operation }} · {{ i18n.t(stateKeys[item.state]!) }}<small>{{ i18n.t('opsProfile') }}: {{ item.profile }} · workspace {{ item.workspaceId || '—' }}</small><small v-if="item.startedAt">{{ item.startedAt }} → {{ item.finishedAt || '—' }}</small><p v-if="item.code">{{ i18n.t(codeKeys[item.state === 'cancelled' ? 'cancelled' : item.code]!) }}</p><CosmicButton v-if="item.diagnostic" severity="secondary" cosmic-icon="error" :label="i18n.t('gitErrorDetails')" @click="operations.showDiagnostic(item)" /></li></ul>
    <div class="operation-controls">
      <CosmicButton v-if="['queued','running'].includes(execution.state)" severity="secondary" cosmic-icon="abort" :label="i18n.t('opsStop')" @click="operations.control(execution.id,'stop')" />
      <CosmicButton v-if="!execution.finishedAt" severity="danger" cosmic-icon="abort" :label="i18n.t('opsCancel')" @click="operations.control(execution.id,'cancel')" />
      <CosmicButton v-if="execution.state==='paused'" cosmic-icon="continue" :label="i18n.t('batchContinue')" @click="operations.control(execution.id,'continue')" />
    </div>
  </article>
  <CosmicButton severity="secondary" cosmic-icon="next" :label="i18n.t('opsMore')" :disabled="operations.reading" @click="operations.more" />
</template>
<style scoped>
.operation-history-entry { padding:.8rem; margin-block:.6rem; border:1px solid var(--gc-border); border-radius:.5rem; background:var(--gc-surface); }
header,.operation-controls { display:flex; justify-content:space-between; gap:.5rem; flex-wrap:wrap; } small { display:block; color:var(--gc-text-muted); }code { overflow-wrap:anywhere; }ul { padding-left:1.3rem; }li { margin-block:.5rem; }progress { width:100%; accent-color:var(--gc-violet); }.operation-policy { color:var(--gc-text-muted); font-size:.8rem; }[role=alert] { color:var(--gc-danger); }
</style>
