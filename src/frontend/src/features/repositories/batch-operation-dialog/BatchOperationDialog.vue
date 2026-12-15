<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicDialogFooter from '../../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import CosmicRepositoryList from '../../../shared/components/cosmic-dialog/CosmicRepositoryList.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useBatchOperationStore } from '../../../core/repositories/batch-operation.store';
import type { BatchOperation } from '../../../core/repositories/batch-operation.service';
import Select from 'primevue/select';
import PullOptions from '../../../shared/components/pull-options/PullOptions.vue';
const props = withDefaults(defineProps<{ operation: BatchOperation; repositories: readonly { id: number; name: string; localPath?: string }[]; workspaceId?: number; initialSelection?: readonly number[] }>(), { workspaceId: 0 });
const emit = defineEmits<{ close: [] }>();
const i18n = useLanguageStore(); const batch = useBatchOperationStore(); const selected = ref([...(props.initialSelection ?? [])]); const branch = ref('');
const titles = { fetch: 'cosmicBatchFetch', pull: 'cosmicBatchPull', push: 'cosmicBatchPush', checkout: 'cosmicBatchCheckout' } as const;
const title = computed(() => i18n.t(titles[batch.rows.length ? batch.operation : props.operation]));
const pullStrategy=ref<'ffOnly'|'merge'|'rebase'>('ffOnly'),autoStash=ref(false);
const dialogIcon = computed(() => ({ fetch: 'fetch', pull: 'pull', push: 'push', checkout: 'branch' } as const)[batch.rows.length ? batch.operation : props.operation]);
const states = { pending: 'batchPending', reviewing: 'batchReviewing', ready: 'batchReady', skipped: 'batchSkipped', invalid: 'batchInvalid', running: 'loadingOperation', success: 'batchSuccess', failed: 'batchFailed', uncertain: 'loadingUncertainShort',cancelled:'opsCancelledState' } as const;
const canReview = computed(() => selected.value.some(id => props.repositories.some(repo => repo.id === id)) && (props.operation !== 'checkout' || !!branch.value.trim()));
const parallelismOptions=computed(()=>Array.from({length:Math.max(1,new Set(props.repositories.map(repo=>repo.id)).size)},(_,index)=>index+1));
watch(parallelismOptions,options=>{batch.parallelism=Math.max(1,Math.min(batch.parallelism,options.length));},{immediate:true});
async function review() { const repositories=props.repositories.filter(repo => selected.value.includes(repo.id)).map(repo => ({ ...repo, workspaceId: props.workspaceId }));if(props.operation==='pull')await batch.review(repositories,props.operation,branch.value,{pullStrategy:pullStrategy.value,autoStash:autoStash.value});else await batch.review(repositories,props.operation,branch.value); }
function close() { batch.visible = false; emit('close'); }
function discard() { batch.reset(); close(); }
</script>
<template>
  <CosmicDialog visible :header="title" :icon="dialogIcon" :size="840" @update:visible="close">
    <template v-if="!batch.rows.length">
      <CosmicRepositoryList v-model="selected" :items="repositories" :label="i18n.t('cosmicBatchRepositories')" />
      <label v-if="operation === 'checkout'" class="batch-branch">{{ i18n.t('cosmicTargetBranch') }}<input v-model="branch" maxlength="255" /></label>
      <PullOptions v-if="operation==='pull'" v-model:strategy="pullStrategy" v-model:auto-stash="autoStash"/>
      <p>{{ i18n.t('batchPolicy') }}</p>
      <label class="batch-parallelism">{{ i18n.t('opsParallelism') }}<Select v-model="batch.parallelism" :options="parallelismOptions" :aria-label="i18n.t('opsParallelism')" /></label>
      <small v-if="batch.parallelism>1" class="batch-parallelism-warning" role="note">{{ i18n.t('batchParallelismWarning') }}</small>
    </template>
    <template v-else>
      <p>{{ i18n.t('batchPolicy') }}</p>
      <p v-if="batch.operation === 'checkout'">{{ i18n.t('cosmicTargetBranch') }}: <strong>{{ batch.branch }}</strong></p>
      <p role="status" aria-live="polite">{{ batch.completed }} / {{ batch.rows.length }} · {{ i18n.t(batch.busy ? 'loadingOperation' : batch.phase === 'paused' ? 'batchPaused' : 'batchResults') }}</p>
      <p v-if="batch.stopRequested && batch.busy">{{ i18n.t('batchStopping') }}</p>
      <p v-if="!batch.busy&&batch.rows.some(row=>row.state==='invalid'||row.state==='skipped')" class="batch-partial-review">{{ i18n.t('batchPartialReview') }}</p>
      <ul class="batch-results" :aria-busy="batch.busy">
        <li v-for="row in batch.rows" :key="row.id" :data-state="row.state">
          <div class="batch-row-heading"><strong>{{ row.name }}</strong><span><CosmicProgressSpinner v-if="row.state === 'running' || row.state === 'reviewing' || row.refreshing" variant="ring" size="xs" />{{ i18n.t(row.refreshing ? 'loadingOperation' : states[row.state]) }}</span></div>
          <small v-if="row.localPath">{{ row.localPath }}</small>
          <p v-if="row.plan">{{ row.plan.currentBranch || '—' }} → {{ row.request?.remote ? row.request.remote + (row.request.remoteBranch ? '/' + row.request.remoteBranch : '') : row.request?.name }}</p>
          <details v-if="row.plan?.commands?.length"><summary>{{ i18n.t('cosmicGitCommand') }}</summary><pre>{{ row.plan.commands.join('\n') }}</pre></details>
          <p v-if="row.message" class="batch-message">{{ row.message }}</p>
          <CosmicButton v-if="row.state === 'uncertain'" severity="secondary" cosmic-icon="fetch" :label="i18n.t('batchAcknowledge')" :disabled="batch.busy || batch.hasUnconfirmed(row.id)" @click="batch.acknowledge(row.id)" />
        </li>
      </ul>
      <p v-if="batch.rows.some(row => row.state === 'failed' || row.state === 'uncertain')">{{ i18n.t('batchNoRetry') }}</p>
    </template>
    <template #footer><CosmicDialogFooter>
      <CosmicButton severity="secondary" cosmic-icon="close" :label="i18n.t('batchClose')" @click="close" />
      <CosmicButton v-if="batch.busy" severity="secondary" cosmic-icon="abort" :label="i18n.t('batchStop')" :disabled="batch.stopRequested" @click="batch.stop" />
      <template v-else-if="batch.rows.length">
        <CosmicButton v-if="!batch.rows.some(row => row.state === 'uncertain')" class="batch-discard" severity="secondary" cosmic-icon="close" :label="i18n.t('batchDiscard')" @click="discard" />
        <CosmicButton v-if="!batch.rows.some(row => row.state === 'uncertain')" severity="secondary" cosmic-icon="add" :label="i18n.t('batchNew')" @click="batch.reset" />
        <CosmicButton v-if="batch.ready.length" class="batch-run" :cosmic-icon="batch.operation === 'checkout' ? 'branch' : batch.operation" :label="i18n.t(batch.phase === 'paused' ? 'batchContinue' : 'batchExecute') + ' (' + batch.ready.length + ')'" :disabled="batch.rows.some(row => row.state === 'uncertain')" @click="batch.run" />
      </template>
      <CosmicButton v-else class="batch-review" cosmic-icon="search" :label="i18n.t('batchReview')" :disabled="!canReview" @click="review" />
    </CosmicDialogFooter></template>
  </CosmicDialog>
</template>
<style scoped>
.batch-results { list-style:none; padding:0; display:grid; gap:.65rem; }
.batch-results li { border:1px solid var(--gc-border); border-radius:.6rem; padding:.75rem; background:var(--gc-surface); min-width:0; }
.batch-row-heading { display:flex; justify-content:space-between; gap:1rem; }.batch-row-heading span { display:inline-flex; align-items:center; gap:.4rem; }
small { display:block; color:var(--gc-text-muted); overflow-wrap:anywhere; } p { margin:.5rem 0; }
[data-state='success'] .batch-row-heading span { color:var(--gc-success); }
[data-state='invalid'] .batch-row-heading span, [data-state='failed'] .batch-row-heading span { color:var(--gc-danger); }
[data-state='uncertain'] .batch-row-heading span { color:var(--gc-warning); }
pre { white-space:pre-wrap; overflow-wrap:anywhere; }.batch-message { white-space:pre-wrap; overflow-wrap:anywhere; }
.batch-branch { display:grid; gap:.4rem; }
</style>
