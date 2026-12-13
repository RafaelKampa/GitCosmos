<script setup lang="ts">
import {watch} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import CosmicActionIcon from '../../shared/components/cosmic-loading/CosmicActionIcon.vue';
const route=useRoute(),router=useRouter(),tabs=useNavigationTabs(),explorer=useExplorerStore(),i18n=useLanguageStore();
watch(()=>route.path,path=>tabs.open(path),{immediate:true});
function label(path:string){const match=path.match(/repositories\/(\d+)$/);if(match)return explorer.index.repositories.find(repo=>repo.id===Number(match[1]))?.name??i18n.t('allRepositories');const workspace=path.match(/^\/workspaces\/(\d+)$/);if(workspace)return explorer.index.workspaces.find(item=>item.id===Number(workspace[1]))?.name??i18n.t('workspaces');return i18n.t(path==='/settings'?'settings':path==='/workspaces'?'workspaces':path==='/repositories'?'allRepositories':'missionControl');}
function close(path:string){const next=tabs.close(path);if(path===route.path)void router.push(next);}
function restore(){const path=tabs.restore();if(path)void router.push(path);}
</script>
<template><nav class="navigation-tabs" :aria-label="i18n.t('m8Title')"><span v-for="path in tabs.paths" :key="path" :class="{active:path===route.path}"><button type="button" :aria-current="path===route.path?'page':undefined" @click="router.push(path)">{{ label(path) }}</button><button type="button" :aria-label="i18n.t('m8CloseTab')+': '+label(path)" @click="close(path)"><CosmicActionIcon icon="close" /></button></span><button v-if="tabs.closed.length" type="button" @click="restore">{{ i18n.t('m8Restore') }}</button></nav></template>
<style scoped>.navigation-tabs{display:flex;gap:.3rem;overflow:auto;min-width:0;margin-bottom:.8rem}.navigation-tabs>span{display:flex;flex-shrink:0;border:1px solid var(--gc-border);border-radius:.35rem;background:var(--gc-surface)}.navigation-tabs>span.active{border-color:var(--gc-violet);background:var(--gc-selection-bg)}button{display:flex;align-items:center;gap:.3rem;background:transparent;color:var(--gc-text);border:0;padding:.35rem .5rem;cursor:pointer;--gc-action-icon-size:1rem}</style>
