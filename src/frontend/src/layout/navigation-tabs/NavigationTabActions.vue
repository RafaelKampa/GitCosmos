<script setup lang="ts">
import {computed} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import {useNavigationTabs,type TabCloseAction} from '../../core/preferences/navigation-tabs.store';
import {useLanguageStore} from '../../core/i18n/language.store';
const props=defineProps<{path:string}>();const emit=defineEmits<{close:[]}>();
const tabs=useNavigationTabs(),i18n=useLanguageStore(),route=useRoute(),router=useRouter();
const index=computed(()=>tabs.paths.indexOf(props.path));
const actions=['left','right','others','all'] as const;
const labels={left:'tabsCloseLeft',right:'tabsCloseRight',others:'tabsCloseOthers',all:'tabsCloseAll'} as const;
function disabled(action:TabCloseAction){return index.value<0||(action==='left'?index.value===0:action==='right'?index.value===tabs.paths.length-1:action==='others'?tabs.paths.length<2:false);}
function close(action:TabCloseAction){
 if(disabled(action))return;
 const next=tabs.closeMany(props.path,action);
 if(next&&!tabs.paths.includes(route.path))void router.push(next);
 emit('close');
}
</script>
<template><hr/><div class="tab-menu-heading">{{ i18n.t('tabsActions') }}</div><button v-for="action in actions" :key="action" role="menuitem" :disabled="disabled(action)" :data-tab-action="action" @click="close(action)">{{ i18n.t(labels[action]) }}</button></template>
<style scoped>.tab-menu-heading{padding:.35rem .65rem;color:var(--gc-text-muted);font-size:.75rem}</style>
