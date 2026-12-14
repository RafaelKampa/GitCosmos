<script setup lang="ts">
import {useLanguageStore} from '../../../core/i18n/language.store';
defineProps<{count?:number|null;operation:'pull'|'push'}>();
const i18n=useLanguageStore();
</script>
<template><small v-if="count != null && count > 0" class="git-commit-count" :aria-label="i18n.t(operation==='pull'?'gitPullCommitCount':'gitPushCommitCount')+': '+count" :title="i18n.t(operation==='pull'?'gitPullCommitCount':'gitPushCommitCount')+': '+count">{{ count }}</small></template>
<style scoped>
.git-commit-count{position:absolute;top:-.45rem;right:-.35rem;display:grid;place-items:center;min-width:1.3rem;height:1.3rem;padding:0 .25rem;box-sizing:border-box;border-radius:999px;background:var(--gc-nebula-orange);color:var(--gc-white);font-size:.7rem;font-weight:600;line-height:1;pointer-events:none}
</style>
