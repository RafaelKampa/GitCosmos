<script setup lang="ts">
import {useLanguageStore} from '../../core/i18n/language.store';
import logo from '../../shared/assets/branding/Logo_GitCosmos.png';
const i18n=useLanguageStore();
</script>
<template><main class="application-stopped" tabindex="-1" role="status"><img :src="logo" alt="GitCosmos" width="260"/><h1>{{ i18n.t('appExitDone') }}</h1><p>{{ i18n.t('appExitClose') }}</p></main></template>
<style scoped>.application-stopped{min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;padding:2rem;text-align:center;background:var(--gc-bg);color:var(--gc-text)}img{max-width:100%;height:auto}p{color:var(--gc-text-muted)}</style>
