<script setup lang="ts">
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import { useLanguageStore, type TranslationKey } from '../../../core/i18n/language.store';
defineProps<{ id?: string }>();
const emit = defineEmits<{ close: [] }>();
const i18n = useLanguageStore();
const sections: { title: TranslationKey; steps: TranslationKey[]; docs?: string }[] = [
  { title: 'accountHelpProfiles', steps: ['accountHelpProfiles1', 'accountHelpProfiles2', 'accountHelpProfiles3'] },
  { title: 'accountHelpGitHubBrowser', steps: ['accountHelpGitHubBrowser1', 'accountHelpGitHubBrowser2', 'accountHelpGitHubBrowser3'], docs: 'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow' },
  { title: 'accountHelpGitHubPat', steps: ['accountHelpGitHubPat1', 'accountHelpGitHubPat2', 'accountHelpGitHubPat3'], docs: 'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens' },
  { title: 'accountHelpEnterprise', steps: ['accountHelpEnterprise1', 'accountHelpEnterprise2'], docs: 'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens' },
  { title: 'accountHelpAzure', steps: ['accountHelpAzure1', 'accountHelpAzure2', 'accountHelpAzure3'], docs: 'https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate?view=azure-devops' },
  { title: 'accountHelpGitLab', steps: ['accountHelpGitLab1', 'accountHelpGitLab2', 'accountHelpGitLab3'], docs: 'https://docs.gitlab.com/user/profile/personal_access_tokens/' },
  { title: 'accountHelpGitea', steps: ['accountHelpGitea1', 'accountHelpGitea2'], docs: 'https://docs.gitea.com/development/api-usage/' },
  { title: 'accountHelpBitbucketCloud', steps: ['accountHelpBitbucketCloud1', 'accountHelpBitbucketCloud2', 'accountHelpBitbucketCloud3'], docs: 'https://support.atlassian.com/bitbucket-cloud/docs/create-an-api-token/' },
  { title: 'accountHelpBitbucketServer', steps: ['accountHelpBitbucketServer1', 'accountHelpBitbucketServer2'], docs: 'https://confluence.atlassian.com/bitbucketserver/http-access-tokens-939515499.html' },
  { title: 'accountHelpSsh', steps: ['accountHelpSsh1', 'accountHelpSsh2', 'accountHelpSsh3', 'accountHelpSsh4'], docs: 'https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement' },
  { title: 'accountHelpTroubleshoot', steps: ['accountHelpTroubleshoot1', 'accountHelpTroubleshoot2', 'accountHelpTroubleshoot3'] },
];
</script>
<template>
  <Dialog :id="id" visible :header="i18n.t('accountHelpTitle')" icon="help" :size="840" :closable="false" :close-on-escape="true" @update:visible="emit('close')">
    <div class="account-connection-help">
      <p>{{ i18n.t('accountHelpIntro') }}</p>
      <details v-for="section in sections" :key="section.title" class="account-help-section">
        <summary>{{ i18n.t(section.title) }}</summary>
        <ol><li v-for="step in section.steps" :key="step">{{ i18n.t(step) }}</li></ol>
        <a v-if="section.docs" :href="section.docs" target="_blank" rel="noopener noreferrer">{{ i18n.t('accountHelpDocs') }}</a>
      </details>
      <p class="account-help-security">{{ i18n.t('accountHelpSecurity') }}</p>
    </div>
    <template #footer><CosmicButton class="account-help-close" severity="secondary" :label="i18n.t('profileSettingsHelpClose')" @click="emit('close')" /></template>
  </Dialog>
</template>
<style scoped>
.account-connection-help { display:grid; gap:.75rem; min-width:0; overflow-wrap:anywhere; }
.account-connection-help > p { margin:0; }
.account-help-section { border:1px solid var(--gc-border); border-radius:.6rem; background:var(--gc-surface); padding:.8rem 1rem; }
.account-help-section summary { font-weight:600; cursor:pointer; }
.account-help-section summary:focus-visible { outline:2px solid var(--gc-primary); outline-offset:4px; }
.account-help-section ol { margin:.8rem 0; padding-left:1.3rem; }
.account-help-section li { line-height:1.55; margin-block:.45rem; }
.account-help-security { color:var(--gc-text-muted); line-height:1.5; }
</style>
