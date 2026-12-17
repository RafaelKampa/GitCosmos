<script setup lang="ts">
import {useContextPreferences} from '../../shared/composables/use-context-preferences';
import AutoFetchMonitor from '../../features/operations/AutoFetchMonitor.vue';
import NavigationTabs from '../navigation-tabs/NavigationTabs.vue';
import {useUserPreferences} from '../../core/settings/user-preferences.store';
onMounted(()=>{void useUserPreferences().load();});
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import CosmicProgressSpinner from '../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { useLoadingStore } from '../../core/loading/loading.store';
import { useLoadingScope } from '../../shared/composables/use-loading-scope';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import AuthenticationRecovery from '../../features/profiles/authentication-recovery/AuthenticationRecovery.vue';
import AccountConnectionMonitor from '../../features/profiles/account-settings/AccountConnectionMonitor.vue';
import OperationMonitor from '../../features/operations/OperationMonitor.vue';
import AppHeader from '../app-header/AppHeader.vue';
import ExplorerSidebar from '../explorer-sidebar/ExplorerSidebar.vue';
import OperationsDrawer from '../operations-drawer/OperationsDrawer.vue';
import ResizeHandle from '../../shared/components/resize-handle/ResizeHandle.vue';
import { useExplorerStore } from '../../core/catalog/explorer.store';
import { useExplorerAppearance } from '../../core/preferences/explorer-appearance.store';
import { useRepositoryActions } from '../../core/repositories/repository-actions.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import { useLanguageStore } from '../../core/i18n/language.store';
const route = useRoute(); const explorer = useExplorerStore(); const preferences = useExplorerPreferences(); const i18n = useLanguageStore();
const display=useContextPreferences();
const appearance=useExplorerAppearance();
const breadcrumbWorkspace=computed(()=>{
  const repository=explorer.index.repositories.find(repo=>repo.id===Number(route.params.repositoryId));
  const id=Number(route.params.workspaceId || route.params.id || (repository?.workspaceIds.length===1 ? repository.workspaceIds[0] : 0));
  return explorer.index.workspaces.find(workspace=>workspace.id===id);
});
const context = computed(() => {
  const repositoryId = Number(route.params.repositoryId);
  if (repositoryId) {
    const repository=explorer.index.repositories.find(repo => repo.id === repositoryId);
    return repository ? appearance.name(repositoryId,repository.name) : i18n.t('changesTitle');
  }
  const workspaceId = Number(route.params.workspaceId || route.params.id);
  if (workspaceId) return explorer.index.workspaces.find(workspace => workspace.id === workspaceId)?.name ?? i18n.t('workspaces');
  if (route.path === '/repositories') return i18n.t('allRepositories');
  if (route.path === '/settings') return i18n.t('settings');
  if (route.path === '/workspaces') return i18n.t('manageWorkspaces');
  if (route.path === '/connection') return i18n.t('statusTitle');
  return i18n.t('missionControl');
});
watch([() => route.fullPath, () => i18n.language], () => { void explorer.refresh(); }, { immediate: true });
const actions = useRepositoryActions();
const loadingState = useLoadingStore(); const initialized = ref(false);
watch(() => explorer.loading, value => { if (!value) initialized.value = true; });
useLoadingScope(() => !initialized.value && explorer.loading, { label: 'loadingStartup', blocking: true });
onUnmounted(() => { actions.cancel(); explorer.cancel(); });
onMounted(explorer.startAutoRefresh);
</script>
<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': preferences.collapsed, 'no-change-indicators':!display.changeIndicators }" :style="{ '--explorer-width': preferences.sidebarWidth + 'px' }">
    <a class="skip-link" href="#app-content">{{ i18n.t('skipToContent') }}</a>
    <AppHeader />
<ExplorerSidebar :active-repository-id="Number(route.params.repositoryId)" />
    <ResizeHandle v-if="!preferences.collapsed" v-model="preferences.sidebarWidth" class="sidebar-resize" axis="x" :min="220" :max="380" :label="i18n.t('resizeSidebar')" />
    <main id="app-content" class="app-content" tabindex="-1">
      <nav class="breadcrumbs" :aria-label="i18n.t('breadcrumbs')">
<RouterLink to="/">{{ i18n.t('missionControl') }}</RouterLink>
<template v-if="route.params.repositoryId && breadcrumbWorkspace">
<span aria-hidden="true">/</span>
<RouterLink :to="'/workspaces/'+breadcrumbWorkspace.id">{{ breadcrumbWorkspace.name }}</RouterLink>
</template>
<template v-if="route.path !== '/'">
<span aria-hidden="true">/</span>
<span aria-current="page">{{ context }}</span>
</template>
</nav>
      <NavigationTabs />
      <RouterView v-slot="{ Component }">
<component :is="Component" @catalog-changed="explorer.refresh" />
</RouterView>
    </main>
    <OperationsDrawer :workspace-id="Number(route.params.workspaceId||route.params.id)||undefined" />
    <AuthenticationRecovery />
    <AccountConnectionMonitor />
    <OperationMonitor />
    <AutoFetchMonitor />
    <footer class="app-status-bar">
<span :class="{ offline: explorer.error }">
<CosmicProgressSpinner v-if="loadingState.operations.some(item => !item.uncertain)" variant="ring" size="xs" />
<span class="connection-dot" aria-hidden="true">
</span>{{ i18n.t(explorer.loading ? 'statusChecking' : explorer.error ? 'offline' : 'ready') }}</span>
<span>{{ explorer.index.repositories.length }} {{ i18n.t('repositoriesMetric') }} · {{ i18n.t('localMode') }}</span>
</footer>
  </div>
</template>
