<script setup lang="ts">
import { ref,onUnmounted } from 'vue';
import Select from 'primevue/select';
import CosmicButton from '../../shared/components/cosmic-loading/CosmicButton.vue';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useLanguageStore } from '../../core/i18n/language.store';
import { OperationApiService } from '../../core/operations/operation-api.service';
import type { BenchmarkReport } from '../../core/operations/operation.model';
import { ApiError } from '../../core/api/api-error';
const explorer=useExplorerStore();const i18n=useLanguageStore();const api=new OperationApiService(()=>i18n.language,i18n.t);
const repository=ref<number>();const level=ref('summary');const report=ref<BenchmarkReport>();const busy=ref(false);const error=ref('');const copied=ref(false);let controller:AbortController|undefined;
async function measure(){if(busy.value||!repository.value)return;controller=new AbortController();const signal=controller.signal;busy.value=true;error.value='';copied.value=false;report.value=undefined;try{const result=await api.benchmark(repository.value,0,level.value,signal);if(signal.aborted)return;if(!result.result)throw new Error();report.value=result.result;}catch(cause){if(!signal.aborted)error.value=cause instanceof ApiError?cause.message:i18n.t('networkError');}finally{if(!signal.aborted)busy.value=false;}}
async function copy(){if(!report.value)return;try{await navigator.clipboard.writeText(JSON.stringify(report.value,null,2));copied.value=true;}catch{error.value=i18n.t('networkError');}}
onUnmounted(()=>controller?.abort());
</script>
<template><details class="repository-benchmark"><summary>{{ i18n.t('opsBenchmark') }}</summary><p>{{ i18n.t('opsBenchmarkHelp') }}</p><div class="benchmark-controls"><Select v-model="repository" :options="[...explorer.index.repositories]" option-label="name" option-value="id" :aria-label="i18n.t('repositoriesMetric')" :disabled="busy" /><Select v-model="level" :options="[{label:i18n.t('opsSummary'),value:'summary'},{label:i18n.t('opsDetailed'),value:'detailed'}]" option-label="label" option-value="value" :aria-label="i18n.t('opsLevel')" :disabled="busy" /><CosmicButton cosmic-icon="search" :label="i18n.t('opsMeasure')" :disabled="busy||!repository" :loading="busy" @click="measure" /><CosmicButton v-if="busy" severity="secondary" cosmic-icon="abort" :label="i18n.t('opsCancelRead')" @click="controller?.abort(); busy=false" /></div><p v-if="error" role="alert">{{ error }}</p><pre v-if="report">{{ JSON.stringify(report,null,2) }}</pre><CosmicButton v-if="report" severity="secondary" cosmic-icon="copy" :label="i18n.t('opsCopyReport')" @click="copy" /><p v-if="copied" role="status">{{ i18n.t('opsReportCopied') }}</p></details></template>
<style scoped>.repository-benchmark{margin-block:1rem;padding:.65rem;border:1px solid var(--gc-border);border-radius:.4rem}.benchmark-controls{display:flex;gap:.5rem;flex-wrap:wrap}pre{white-space:pre-wrap;overflow-wrap:anywhere}[role=alert]{color:var(--gc-danger)}</style>
