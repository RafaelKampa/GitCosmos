<script setup lang="ts">
import {useLanguageStore} from '../../core/i18n/language.store';
import {sidebarGroups} from '../../core/settings/user-preferences.store';
import TranslationSettings from './TranslationSettings.vue';
import PreferenceSettings from './PreferenceSettings.vue';
import {useSettingsSession} from './settings-session';
const session=useSettingsSession()!,i18n=useLanguageStore();
const labels={branches:'repositoryBranchesTab',remotes:'repositoryRemotesTab',tags:'repositoryTags',stashes:'repositoryStashes',submodules:'repositorySubmodules'} as const;
</script>
<template><section class="user-preference-settings settings-panel"><h2>{{ i18n.t('userPreferencesTitle') }}</h2><TranslationSettings/><PreferenceSettings only-history/>
 <section class="settings-section-card"><h2>{{ i18n.t('sidebarAutoExpandTitle') }}</h2><p>{{ i18n.t('sidebarAutoExpandHelp') }}</p><label v-for="group in sidebarGroups" :key="group" class="user-check"><input v-model="session.draft.value.autoExpandGroups" type="checkbox" :value="group"/><span>{{ i18n.t(labels[group]) }}</span></label></section>
 <section class="settings-section-card"><h2>{{ i18n.t('m8NavigationTabs') }}</h2><label class="user-check"><input v-model="session.draft.value.showTabs" type="checkbox" data-testid="show-navigation-tabs"/><span>{{ i18n.t('m8ShowTabs') }}</span></label><label class="user-check"><input v-model="session.draft.value.showRestore" type="checkbox" :disabled="!session.draft.value.showTabs" data-testid="show-restore-tab"/><span>{{ i18n.t('m8ShowRestore') }}</span></label></section>
 </section></template>
<style scoped>.user-preference-settings{display:grid;gap:1rem;padding:1.5rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface)}h2{margin:0}.settings-section-card{padding:1rem;border:1px solid var(--gc-border);border-radius:.6rem}.user-preference-settings .user-check{display:flex;flex-direction:row;align-items:center;gap:.45rem;width:fit-content;max-width:100%;margin:.6rem 0}.user-check input{margin:0;flex:0 0 1rem}p{color:var(--gc-text-muted);font-size:.85rem}</style>
