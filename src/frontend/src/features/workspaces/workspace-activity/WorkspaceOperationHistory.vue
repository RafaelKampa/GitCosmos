<script setup lang="ts">
import { computed, ref } from 'vue';
import OperationHistoryList from '../../operations/OperationHistoryList.vue';
import CosmicDialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicDialogFooter from '../../../shared/components/cosmic-dialog/CosmicDialogFooter.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import ResizeHandle from '../../../shared/components/resize-handle/ResizeHandle.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useWorkspaceLayout } from '../../../core/preferences/workspace-layout.store';
import openDialogIcon from '../../../shared/assets/icons/actions/cosmic-violet/git-open-dialog-cosmic-violet.svg';
const props=defineProps<{workspaceId?:number}>();
const emit=defineEmits<{close:[]}>();
const i18n=useLanguageStore(),layout=useWorkspaceLayout();
const detached=ref(false);
const panelKey=computed(()=>props.workspaceId?`workspace:${props.workspaceId}:operation-history`:'workspace:0:operation-history');
const height=computed({get:()=>layout.get(panelKey.value,360,200,1600),set:value=>layout.set(panelKey.value,value,200,1600)});
</script>
<template>
  <section v-if="!detached" class="workspace-operation-history" :aria-label="i18n.t('wOperationHistory')">
    <ResizeHandle v-model="height" axis="y" reverse :min="200" :max="1600" :label="i18n.t('wResizeOperationHistory')" />
    <header class="workspace-operation-history-heading"><h2>{{ i18n.t('wOperationHistory') }}</h2><div class="workspace-operation-history-actions"><button type="button" class="operation-history-detach" :aria-label="i18n.t('wOperationHistoryDialog')" :title="i18n.t('wOperationHistoryDialog')" @click="detached=true"><img :src="openDialogIcon" alt="" aria-hidden="true" /></button><CosmicButton severity="secondary" cosmic-icon="close" class="operation-history-close" :aria-label="i18n.t('gitErrorClose')" :title="i18n.t('gitErrorClose')" @click="emit('close')" /></div></header>
    <div class="workspace-operation-history-content" :style="{height:height+'px'}"><OperationHistoryList :workspace-id="workspaceId" /><slot /></div>
  </section>
  <CosmicDialog v-else visible extended icon="orbit" :header="i18n.t('wOperationHistory')" :breadcrumb="'GitCosmos / '+i18n.t('wbOperations')" @update:visible="emit('close')">
    <div class="workspace-operation-history-dialog"><OperationHistoryList :workspace-id="workspaceId" /><slot /></div>
    <template #footer><CosmicDialogFooter><CosmicButton severity="secondary" cosmic-icon="close" :label="i18n.t('gitErrorClose')" @click="emit('close')" /></CosmicDialogFooter></template>
  </CosmicDialog>
</template>
<style scoped>
.workspace-operation-history{border:1px solid var(--gc-border);border-radius:0;background:var(--gc-sidebar);overflow:hidden;z-index:3;min-width:0}.workspace-operation-history-heading{display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.6rem 1rem;border-bottom:1px solid var(--gc-border);background:var(--gc-surface-raised)}h2{margin:0;font-size:1rem}.workspace-operation-history-actions{display:flex;align-items:center;gap:.35rem}.operation-history-detach,.operation-history-close{display:grid;place-items:center;width:2.25rem;height:2.25rem;padding:.4rem;border:1px solid var(--gc-border);border-radius:.35rem;background:var(--gc-surface);cursor:pointer}.operation-history-detach img{width:1.25rem;height:1.25rem}.operation-history-detach:hover{background:var(--gc-selection-bg)}.operation-history-detach:focus-visible{outline:2px solid var(--gc-violet);outline-offset:2px}.workspace-operation-history-content{max-height:65dvh;overflow:auto;overscroll-behavior:contain;padding:.75rem 1rem}.workspace-operation-history-dialog{min-width:0;max-height:70dvh;overflow:auto;overscroll-behavior:contain}.workspace-operation-history :deep(.resize-y){width:100%;background:var(--gc-surface-raised)}
</style>
