<script setup lang="ts">
import { useLanguageStore } from '../../../core/i18n/language.store';
import Select from 'primevue/select';
const i18n = useLanguageStore();
const languages = [{ label:'Português (BR)', value:'pt-BR' }, { label:'Español', value:'es' }, { label:'English', value:'en' }];
</script>

<template>
  <Select class="language-switcher" :model-value="i18n.language" :options="languages" option-label="label" option-value="value" :aria-label="i18n.t('language')" @update:model-value="i18n.setLanguage" />
</template>
<style scoped>
.language-switcher { min-width:8.75rem; }
@media (max-width:600px) { .language-switcher { min-width:0; width:7.2rem; font-size:.75rem; } }
</style>
