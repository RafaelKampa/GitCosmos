<script setup lang="ts">
import searchIcon from '../../assets/icons/actions/cosmic-violet/git-search-cosmic-violet.svg';
import { useLanguageStore } from '../../../core/i18n/language.store';
defineProps<{ modelValue: string; context: string }>();
defineEmits<{ 'update:modelValue': [value: string] }>();
const i18n = useLanguageStore();
</script>
<template>
  <div class="compact-search"><img :src="searchIcon" alt="" aria-hidden="true" /><input class="compact-search-input" type="search" :value="modelValue" :placeholder="i18n.t('quickSearch')" :aria-label="i18n.t('quickSearch') + ': ' + context" autocomplete="off" @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)" /></div>
</template>
<style scoped>
.compact-search { position: relative; min-width: 0; }
.compact-search img { position: absolute; pointer-events: none; left: .45rem; top: 50%; transform: translateY(-50%); width: 1rem; height: 1rem; }
.compact-search input.compact-search-input[type='search'] { width: 100%; min-width: 0; height: 1.9rem; padding: .2rem .45rem .2rem 1.8rem; font-size: .8rem; line-height: 1.2; }
.compact-search input::placeholder { font-style: italic; color: var(--gc-text-muted); }
</style>
