<script setup lang="ts">
import { explorerColors, useExplorerAppearance } from '../../../core/preferences/explorer-appearance.store';
import { useLanguageStore } from '../../../core/i18n/language.store';
defineProps<{ itemKey: string }>(); const appearance = useExplorerAppearance(); const i18n = useLanguageStore();
const labels = { red: 'colorred', orange: 'colororange', yellow: 'coloryellow', green: 'colorgreen', blue: 'colorblue', violet: 'colorviolet', neutral: 'colorneutral' } as const;
</script>
<template><div class="explorer-color-picker" role="group" :aria-label="i18n.t('explorerColor')"><button v-for="(token, value) in explorerColors" :key="value" type="button" :style="{ '--item-color': 'var(' + token + ')' }" :aria-label="i18n.t('explorerColor') + ': ' + i18n.t(labels[value])" :aria-pressed="appearance.colors[itemKey] === value" @click="appearance.setColor(itemKey, value)" /><button type="button" :aria-label="i18n.t('explorerColorReset')" @click="appearance.setColor(itemKey, '')">×</button></div></template>
<style scoped>
.explorer-color-picker { display: flex; gap: .4rem; padding: .5rem; }
.explorer-color-picker button { display: grid; place-items: center; box-sizing: border-box; width: 1rem; height: 1rem; min-width: 1rem; padding: 0; border-radius: 50%; border: 1px solid var(--gc-border); background: var(--item-color, var(--gc-surface)); color: var(--gc-text); font-size: .875rem; line-height: 1; }
.explorer-color-picker button[aria-pressed='true'] { outline: 2px solid var(--gc-text); outline-offset: 2px; }
</style>
