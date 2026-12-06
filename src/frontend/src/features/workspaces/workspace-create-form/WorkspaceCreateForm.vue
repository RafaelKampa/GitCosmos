<script setup lang="ts">
import { ref } from 'vue';
import CosmicRepositoryList from '../../../shared/components/cosmic-dialog/CosmicRepositoryList.vue';
import { useExplorerStore } from '../../../core/catalog/explorer.store';
import Button from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import InputText from 'primevue/inputtext';
import { useLanguageStore } from '../../../core/i18n/language.store';

defineProps<{ disabled: boolean; busy?: boolean }>();
const emit = defineEmits<{ create: [name: string, repositoryIds?: number[]] }>();
const i18n = useLanguageStore();
const name = ref(''); const selected = ref<number[]>([]); const explorer = useExplorerStore();
</script>

<template>
  <form class="workspace-form" @submit.prevent="selected.length ? emit('create', name.trim(), [...selected]) : emit('create', name.trim())">
    <label for="workspace-name">{{ i18n.t('workspaceName') }}</label>
    <div class="workspace-form-controls">
      <InputText id="workspace-name" v-model="name" required maxlength="100" :disabled="disabled"
        autocomplete="off" aria-describedby="workspace-name-help" />
      <Button cosmic-icon="add" :loading="busy" type="submit" :label="i18n.t('createWorkspace')" :disabled="disabled" />
    </div>
    <CosmicRepositoryList v-if="explorer.index.repositories.length" v-model="selected" :items="explorer.index.repositories" :label="i18n.t('cosmicWorkspaceRepositories')" :disabled="disabled" />
    <small id="workspace-name-help">{{ i18n.t('workspaceNameHelp') }}</small>
  </form>
</template>

