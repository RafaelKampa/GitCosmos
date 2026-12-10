<script setup lang="ts">
import { useLanguageStore } from '../../core/i18n/language.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import WorkspaceOperationHistory from '../../features/workspaces/workspace-activity/WorkspaceOperationHistory.vue';
import RepositoryBenchmark from '../../features/operations/RepositoryBenchmark.vue';
const i18n = useLanguageStore(); const preferences = useExplorerPreferences();
defineProps<{workspaceId?:number}>();
</script>
<template>
<section v-if="preferences.operationsOpen" id="operations-drawer" class="operations-drawer" :aria-label="i18n.t('operations')">
<WorkspaceOperationHistory :key="workspaceId" :workspace-id="workspaceId" @close="preferences.operationsOpen=false"><RepositoryBenchmark /></WorkspaceOperationHistory>
</section>
</template>
