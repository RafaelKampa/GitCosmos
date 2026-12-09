<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useAccountNotifications } from '../../../core/profiles/account-notifications.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
const notifications = useAccountNotifications(); const i18n = useLanguageStore();
onMounted(notifications.start); onUnmounted(notifications.stop);
</script>
<template><aside v-if="notifications.notices.length" class="account-notices" :aria-label="i18n.t('accountNotifications')"><article v-for="notice in notifications.notices" :key="notice.id" role="status"><strong>{{ notice.name }}</strong><p>{{ i18n.t(notice.restored ? 'accountConnectionRestored' : 'accountConnectionFailed') }}</p><CosmicButton severity="secondary" :label="i18n.t('profileSettingsHelpClose')" @click="notifications.dismiss(notice.id)" /></article></aside></template>
<style scoped>.account-notices { position:fixed; right:1rem; bottom:3rem; z-index:1000; width:min(24rem,calc(100vw - 2rem)); max-height:50vh; overflow:auto; }.account-notices article { padding:1rem; border:1px solid var(--gc-border); border-radius:.6rem; margin-top:.5rem; background:var(--gc-surface-raised); color:var(--gc-text); }</style>
