<script setup lang="ts">
import {computed} from 'vue';
import Select from 'primevue/select';
import {useLanguageStore} from '../../../core/i18n/language.store';
const strategy=defineModel<'ffOnly'|'merge'|'rebase'>('strategy',{required:true});
const autoStash=defineModel<boolean>('autoStash',{required:true});
defineProps<{disabled?:boolean}>();
const i18n=useLanguageStore();
const options=computed(()=>[{value:'ffOnly',label:i18n.t('pullFastForward')},{value:'merge',label:i18n.t('pullMerge')},{value:'rebase',label:i18n.t('pullRebase')}]);
</script>
<template><div class="pull-options"><label>{{ i18n.t('pullStrategy') }}<Select v-model="strategy" :options="options" option-label="label" option-value="value" :aria-label="i18n.t('pullStrategy')" :disabled="disabled"/></label><label class="pull-stash-check"><input v-model="autoStash" type="checkbox" :disabled="disabled"/>{{ i18n.t('pullAutoStash') }}</label><small>{{ i18n.t('pullLocalHelp') }}</small><small v-if="autoStash">{{ i18n.t('pullStashHelp') }}</small></div></template>
<style scoped>.pull-options{display:grid;gap:.5rem;min-width:0}.pull-options>label:first-child{display:grid;gap:.4rem;grid-template-columns:8rem minmax(0,1fr);align-items:center}.pull-options :deep(.p-select){min-width:0;width:100%}.pull-stash-check{display:flex;align-items:center;gap:.5rem}.pull-stash-check input{width:1rem;height:1rem;margin:0;flex-shrink:0}small{color:var(--gc-text-muted);font-size:.75rem}@media(max-width:560px){.pull-options>label:first-child{grid-template-columns:1fr}}</style>
