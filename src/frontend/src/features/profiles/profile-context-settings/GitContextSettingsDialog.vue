<script setup lang="ts">
import { computed, ref } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import helpIcon from '../../../shared/assets/icons/actions/git-help-cosmic-violet.svg';
import ProfileScopePanel from '../profile-scope-panel/ProfileScopePanel.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';

const props = defineProps<{ visible: boolean; kind: 'repository' | 'workspace'; repositoryId?: number; workspaceId?: number; contextName: string }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const i18n = useLanguageStore();
const helpOpen = ref(false);
const title = computed(() => i18n.t(props.kind === 'workspace' ? 'workspaceSettings' : 'repositorySettings'));
</script>

<template>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('profilesTitle')" icon="settings" :size="640" :visible="visible" modal :header="title" :closable="true" class="context-settings-dialog workspace-action-dialog" @update:visible="emit('close')">
    <p class="context-settings-name">{{ contextName }}</p>
    <section class="settings-section-card" :aria-label="i18n.t('profileSettingsSection')">
      <header class="settings-section-heading">
        <h2>{{ i18n.t('profileSettingsSection') }}</h2>
        <button class="settings-help" type="button" :aria-label="i18n.t('profileSettingsHelpLabel')" :aria-expanded="helpOpen" @click="helpOpen = true">
          <img :src="helpIcon" alt="" aria-hidden="true" />
        </button>
      </header>
      <ProfileScopePanel :repository-id="repositoryId" :workspace-id="workspaceId" @changed="emit('changed')" />
    </section>
  </Dialog>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('profilesTitle')" icon="help" :size="640" :visible="helpOpen" modal :header="i18n.t('profileSettingsHelpTitle')" :closable="false" :close-on-escape="true" class="profile-help-dialog workspace-action-dialog" @update:visible="helpOpen = $event">
    <p class="profile-help-copy">{{ i18n.t('profileSettingsHelp') }}</p>
    <template #footer>
      <button type="button" class="profile-help-close" @click="helpOpen = false">{{ i18n.t('profileSettingsHelpClose') }}</button>
    </template>
  </Dialog>
</template>

<style scoped>
.context-settings-name { color: var(--gc-text-muted); margin: 0 0 1rem; overflow-wrap: anywhere; }
.settings-section-card { border: 1px solid var(--gc-border); border-radius: .65rem; background: var(--gc-surface); padding: 1rem; }
.settings-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: .75rem; }
.settings-section-heading h2 { margin: 0; font-size: 1rem; }
.settings-help { display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; padding: .2rem; border: 1px solid var(--gc-border); border-radius: 50%; background: var(--gc-surface-raised); cursor: help; }
.settings-help img { width: 1.25rem; height: 1.25rem; }
.profile-help-dialog { width: min(48rem, calc(100vw - 2rem)); }
.profile-help-copy { max-width: 44rem; white-space: pre-line; line-height: 1.6; }
.profile-help-close { padding: .45rem .8rem; border: 1px solid var(--gc-border); border-radius: .35rem; background: var(--gc-surface-raised); color: var(--gc-text); }
</style>
