<script setup lang="ts">
import {watch,onUnmounted} from 'vue';
import {useSnackbar} from '../../../core/notifications/snackbar.store';
import {useLanguageStore} from '../../../core/i18n/language.store';
import MaterialIcon from '../material-icon/MaterialIcon.vue';
const snackbar=useSnackbar(),i18n=useLanguageStore();let timer:ReturnType<typeof setTimeout>|undefined;
watch(()=>snackbar.notice,notice=>{clearTimeout(timer);if(notice)timer=setTimeout(()=>snackbar.dismiss(notice.id),notice.tone==='error'?8000:5000);},{immediate:true});
onUnmounted(()=>clearTimeout(timer));
</script>
<template><Teleport to="body"><aside v-if="snackbar.notice" :key="snackbar.notice.id" class="cosmic-snackbar" :class="snackbar.notice.tone" :role="snackbar.notice.tone==='error'?'alert':'status'" aria-atomic="true" :data-notice-id="snackbar.notice.id"><MaterialIcon :name="({success:'check_circle',error:'error',info:'info'} as const)[snackbar.notice.tone]"/><p>{{ snackbar.notice.text }}</p><button type="button" class="icon-action" :title="i18n.t('gitErrorClose')" :aria-label="i18n.t('gitErrorClose')" @click="snackbar.dismiss(snackbar.notice?.id)"><MaterialIcon name="close"/></button></aside></Teleport></template>
<style scoped>.cosmic-snackbar{--snackbar-accent:var(--gc-success);position:fixed;inset-block-start:1rem;inset-inline-end:1rem;z-index:var(--gc-snackbar-z-index);display:flex;align-items:flex-start;gap:.75rem;width:min(25rem,calc(100vw - 2rem));max-height:50dvh;overflow:auto;padding:1rem;border:1px solid var(--gc-border);border-inline-start:4px solid var(--snackbar-accent);border-radius:.6rem;background:var(--gc-surface-raised);color:var(--gc-text);box-shadow:var(--gc-snackbar-shadow)}.error{--snackbar-accent:var(--gc-danger)}.info{--snackbar-accent:var(--gc-info)}.cosmic-snackbar>.material-icon{color:var(--snackbar-accent);margin-top:.2rem}p{flex:1;margin:0;overflow-wrap:anywhere}.icon-action{flex:none;width:1.75rem;height:1.75rem;padding:0}</style>
