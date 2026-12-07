<script setup lang="ts">
import CosmicActionIndicator from '../../../shared/components/cosmic-loading/CosmicActionIndicator.vue';
import { computed, ref } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import InputText from 'primevue/inputtext';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import type { WorkspaceResponse } from '../../../core/workspaces/models/responses/workspace-response.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerStore } from '../../../core/catalog/explorer.store';

const props = defineProps<{ workspace: WorkspaceResponse; mode: 'rename' | 'delete'; busy: boolean; error: string }>();
const emit = defineEmits<{ rename: [name: string]; delete: [removeRepositories: boolean]; cancel: [] }>();
const i18n = useLanguageStore();
const name = ref(props.workspace.name);
const explorer = useExplorerStore(); const removeRepositories = ref(false);
const catalogKnown = computed(() => explorer.index.workspaces.some(workspace => workspace.id === props.workspace.id));
const repositories = computed(() => explorer.index.repositories.filter(repository => repository.workspaceIds.includes(props.workspace.id)));
const affectedWorkspaces = computed(() => explorer.index.workspaces.filter(workspace => workspace.id !== props.workspace.id && repositories.value.some(repository => repository.workspaceIds.includes(workspace.id))));
function submit() {
  if (props.busy || removeRepositories.value && !catalogKnown.value) return;
  if (props.mode === 'rename') emit('rename', name.value.trim());
  else emit('delete', removeRepositories.value);
}
</script>

<template>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('workspaces')" :icon="mode === 'delete' ? 'warning' : 'orbit-planet'" :visible="true" modal :closable="!busy" :close-on-escape="!busy" :dismissable-mask="false"
    :header="i18n.t(mode === 'rename' ? 'renameWorkspace' : 'deleteWorkspace')"
    class="workspace-action-dialog"
    @update:visible="emit('cancel')">
    <form :aria-busy="busy" @submit.prevent="submit">
      <template v-if="mode === 'rename'">
        <label for="rename-workspace-name">{{ i18n.t('workspaceName') }}</label>
        <InputText id="rename-workspace-name" v-model="name" required maxlength="100" :disabled="busy"
          autofocus autocomplete="off" aria-describedby="rename-workspace-help" />
        <small id="rename-workspace-help">{{ i18n.t('workspaceNameHelp') }}</small>
      </template>
      <template v-else>
        <p>{{ i18n.t('workspaceDeleteConfirmation') }}</p>
        <p class="workspace-delete-name"><strong>{{ workspace.name }}</strong></p>
        <p v-if="!removeRepositories">{{ i18n.t('workspaceDeleteHint') }}</p>
        <label class="workspace-remove-option"><input v-model="removeRepositories" type="checkbox" :disabled="busy || !catalogKnown" />{{ i18n.t('workspaceRemoveRepositoriesOption') }}</label>
        <p v-if="!catalogKnown" role="status">{{ i18n.t('workspaceRemoveCatalogUnavailable') }}</p>
        <section v-if="removeRepositories" class="workspace-removal-impact">
          <p>{{ i18n.t('workspaceRemoveRepositoriesWarning') }}</p>
          <h3>{{ i18n.t('workspaceRemoveRepositoriesList') }}</h3>
          <ul class="workspace-removed-repositories"><li v-for="repository in repositories" :key="repository.id">{{ repository.name }}</li></ul>
          <template v-if="affectedWorkspaces.length">
            <h3>{{ i18n.t('repositoryAffectedWorkspaces') }}</h3>
            <ul class="workspace-affected-workspaces"><li v-for="workspace in affectedWorkspaces" :key="workspace.id">{{ workspace.name }}</li></ul>
          </template>
        </section>
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="workspace-dialog-actions">
        <Button cosmic-icon="close" type="button" :label="i18n.t('cancel')" severity="secondary" :disabled="busy"
          :autofocus="mode === 'delete'" @click="emit('cancel')" />
        <Button cosmic-icon="save" :loading="busy" v-if="mode === 'rename'" type="submit" :label="i18n.t('saveWorkspace')" :disabled="busy" />
        <button v-else type="submit" class="workspace-danger-action" :disabled="busy || removeRepositories && !catalogKnown" :aria-busy="busy"><CosmicActionIndicator :loading="busy" icon="delete" on-primary />{{ i18n.t('deleteWorkspace') }}</button>
      </div>
    </form>
  </Dialog>
</template>
<style scoped>
.workspace-action-dialog .workspace-remove-option { display:flex; align-items:flex-start; gap:.5rem; }
.workspace-remove-option input { flex:0 0 auto; margin-top:.25rem; }
.workspace-removal-impact { padding:.75rem; border:1px solid var(--gc-warning); border-radius:.65rem; background:var(--gc-surface); }
.workspace-removal-impact h3 { margin:.65rem 0 .3rem; font-size:.95rem; }
.workspace-removal-impact ul { margin:0; padding-left:1.25rem; max-height:10rem; overflow-y:auto; }
.workspace-removal-impact li { overflow-wrap:anywhere; }
</style>
