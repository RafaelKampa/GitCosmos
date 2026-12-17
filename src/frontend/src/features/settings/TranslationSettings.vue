<script setup lang="ts">
import LanguageSwitcher from '../../shared/components/language-switcher/LanguageSwitcher.vue';
import {computed,ref,useId} from 'vue';
import Dialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import {useLanguageStore} from '../../core/i18n/language.store';
import {gitTerminology} from '../../core/i18n/git-terminology';
import helpIcon from '../../shared/assets/icons/actions/cosmic-violet/git-help-cosmic-violet.svg';
import {useSettingsSession} from './settings-session';
const i18n=useLanguageStore(),helpOpen=ref(false),helpId=useId();
const session=useSettingsSession();
const enabled=computed({get:()=>session?session.draft.value.translateGitTerms:i18n.translateGitTerms,set:value=>{if(session)session.draft.value.translateGitTerms=value;else i18n.setTranslateGitTerms(value);}});
</script>
<template>
 <section class="translation-settings settings-panel">
  <header><h2>{{ i18n.t('translationSettingsTitle') }}</h2><button class="translation-help-open" type="button" :title="i18n.t('translationHelpTitle')" :aria-label="i18n.t('translationHelpTitle')" aria-haspopup="dialog" :aria-expanded="helpOpen" :aria-controls="helpId" @click="helpOpen=true"><img :src="helpIcon" alt="" aria-hidden="true"/></button></header>
  <label class="translation-language"><span>{{ i18n.t('language') }}</span><LanguageSwitcher /></label>
  <label class="translation-toggle"><input v-model="enabled" type="checkbox"/><span>{{ i18n.t('translationGitTerms') }}</span></label>
  <p class="translation-description">{{ i18n.t('translationSettingsDescription') }}</p>
  <p v-if="i18n.translationStorageError" role="alert">{{ i18n.t('m8StorageError') }}</p>
  <Dialog v-if="helpOpen" :id="helpId" visible :header="i18n.t('translationHelpTitle')" icon="help" :size="840" :closable="false" :close-on-escape="true" @update:visible="helpOpen=false">
   <p>{{ i18n.t('translationHelpDescription') }}</p>
   <div class="translation-table"><table><thead><tr><th scope="col">Git (English)</th><th scope="col">Português (Brasil)</th><th scope="col">Español</th></tr></thead><tbody><template v-for="term in gitTerminology" :key="term.en"><tr><th scope="row">{{ term.en }}</th><td lang="pt-BR">{{ term.pt }}</td><td lang="es">{{ term.es }}</td></tr><tr v-if="'plural' in term"><th scope="row">{{ term.plural.en }}</th><td lang="pt-BR">{{ term.plural.pt }}</td><td lang="es">{{ term.plural.es }}</td></tr></template></tbody></table></div>
   <template #footer><Button severity="secondary" :label="i18n.t('profileSettingsHelpClose')" @click="helpOpen=false"/></template>
  </Dialog>
 </section>
</template>
<style scoped>
.translation-settings{padding:1.5rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface)}header{display:flex;align-items:center;justify-content:flex-start;gap:.75rem}h2{margin:0}.translation-settings .translation-toggle{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:.45rem;width:fit-content;max-width:100%;margin-top:.85rem;cursor:pointer}.translation-settings .translation-language{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;align-self:flex-start;gap:.75rem;width:fit-content;max-width:100%;margin:1rem 0 0;padding:0}.translation-language :deep(.language-switcher){flex:0 0 auto;min-width:13rem;width:13rem}.translation-description{margin:.45rem 0 0}.translation-settings .translation-toggle{margin-bottom:0}.translation-toggle input{width:1rem;height:1rem;margin:0;flex:0 0 1rem}.translation-help-open{display:inline-flex;align-items:center;justify-content:center;width:2.25rem;height:2.25rem;padding:.35rem;border:1px solid var(--gc-border);border-radius:.35rem;background:var(--gc-surface-raised);cursor:pointer}.translation-help-open img{width:1.4rem;height:1.4rem}.translation-help-open:focus-visible{outline:2px solid var(--gc-violet);outline-offset:2px}p{color:var(--gc-text-muted);font-size:.85rem}.translation-table{overflow:auto}table{border-collapse:collapse;width:100%;text-align:left;font-size:.85rem}th,td{padding:.5rem .75rem;border-bottom:1px solid var(--gc-border)}[role=alert]{color:var(--gc-danger)}
</style>
