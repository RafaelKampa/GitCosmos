<script setup lang="ts">
import QuickOpen from '../quick-open/QuickOpen.vue';
import ApplicationExit from './ApplicationExit.vue';
import settingsIcon from '../../shared/assets/icons/actions/git-settings-cosmic-violet.svg';
import MaterialIcon from '../../shared/components/material-icon/MaterialIcon.vue';
import { RouterLink } from 'vue-router';
import LanguageSwitcher from '../../shared/components/language-switcher/LanguageSwitcher.vue';
import ThemeSwitcher from '../../shared/components/theme-switcher/ThemeSwitcher.vue';
import { useLanguageStore } from '../../core/i18n/language.store';
import { useExplorerPreferences } from '../../core/preferences/explorer-preferences.store';
import logo from '../../shared/assets/branding/Logo_GitCosmos.png';
const i18n = useLanguageStore(); const preferences = useExplorerPreferences();
</script>
<template>
<header class="app-header">
<div class="app-brand">
<button type="button" class="icon-action explorer-toggle" :aria-label="i18n.t('toggleExplorer')" :aria-expanded="!preferences.collapsed" aria-controls="explorer-sidebar" @click="preferences.collapsed = !preferences.collapsed"><MaterialIcon name="menu" /></button>
<RouterLink to="/" :aria-label="i18n.t('missionControl')">
<img :src="logo" class="brand-logo" alt="GitCosmos" width="2172" height="724" />
</RouterLink>
</div>
<div class="header-controls">
<QuickOpen />
<LanguageSwitcher />
<ThemeSwitcher />
<RouterLink class="icon-action settings-link" to="/settings" :aria-label="i18n.t('settings')" :title="i18n.t('settings')"><img :src="settingsIcon" alt="" aria-hidden="true" width="24" height="24"/></RouterLink>
<ApplicationExit />
</div>
</header>
</template>
