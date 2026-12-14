<script setup lang="ts">
import DesktopSettings from './DesktopSettings.vue';
import TranslationSettings from './TranslationSettings.vue';
import PreferenceSettings from './PreferenceSettings.vue';
import ProfileSettings from '../profiles/profile-settings/ProfileSettings.vue';
import AccountSettings from '../profiles/account-settings/AccountSettings.vue';
import SshKeySettings from '../profiles/account-settings/SshKeySettings.vue';
import WorkspaceHistorySettings from './WorkspaceHistorySettings.vue';
import { useLanguageStore } from '../../core/i18n/language.store';
const i18n = useLanguageStore();
</script>
<template>
<section class="settings-page">
<h1>{{ i18n.t('settings') }}</h1>
<p class="page-description">{{ i18n.t('settingsDescription') }}</p>
<TranslationSettings />
<AccountSettings />
<SshKeySettings />
<ProfileSettings />
<WorkspaceHistorySettings />
<PreferenceSettings />
<DesktopSettings />
</section>
</template>
