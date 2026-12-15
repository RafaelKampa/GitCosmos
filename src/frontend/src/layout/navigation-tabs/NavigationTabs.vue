<script setup lang="ts">
import {ref,watch} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useLanguageStore} from '../../core/i18n/language.store';
import CosmicActionIcon from '../../shared/components/cosmic-loading/CosmicActionIcon.vue';
import {useExplorerPreferences} from '../../core/preferences/explorer-preferences.store';
import {useExplorerAppearance} from '../../core/preferences/explorer-appearance.store';
import ContextPopup from '../../shared/components/context-popup/ContextPopup.vue';
import NavigationTabActions from './NavigationTabActions.vue';
const tabMenu=ref<{path:string;x:number;y:number}|null>(null);
const preferences=useExplorerPreferences(),appearance=useExplorerAppearance();
const route=useRoute(),router=useRouter(),tabs=useNavigationTabs(),explorer=useExplorerStore(),i18n=useLanguageStore();
watch(()=>route.path,path=>tabs.open(path),{immediate:true});
function entityLabel(path:string){const match=path.match(/repositories\/(\d+)(?:\/statistics)?$/);if(match)return explorer.index.repositories.find(repo=>repo.id===Number(match[1]))?.name??i18n.t('allRepositories');const workspace=path.match(/^\/workspaces\/(\d+)(?:\/statistics)?$/);if(workspace)return explorer.index.workspaces.find(item=>item.id===Number(workspace[1]))?.name??i18n.t('workspaces');return i18n.t(path==='/settings'?'settings':path==='/workspaces'?'workspaces':path==='/repositories'?'allRepositories':'missionControl');}
function label(path:string){return entityLabel(path)+(path.endsWith('/statistics')?' · '+i18n.t('s10Statistics'):'');}
function color(path:string){
 const repository=path.match(/repositories\/(\d+)(?:\/statistics)?$/);if(repository)return appearance.color('repository:'+repository[1]);
 const workspace=path.match(/^\/workspaces\/(\d+)(?:\/statistics)?$/);return workspace?appearance.color('workspace:'+workspace[1]):undefined;
}
function restore(){const path=tabs.restore();if(path)void router.push(path);}
function close(path:string){const next=tabs.close(path);if(path===route.path)void router.push(next);}
function context(path:string,event:MouseEvent|KeyboardEvent){
 if(event instanceof KeyboardEvent&&event.key!=='ContextMenu'&&!(event.key==='F10'&&event.shiftKey))return;
 const repository=path.match(/^(?:\/workspaces\/(\d+))?\/repositories\/(\d+)(?:\/statistics)?$/);
 const workspace=path.match(/^\/workspaces\/(\d+)(?:\/statistics)?$/);
 const repo=repository&&explorer.index.repositories.find(item=>item.id===Number(repository[2]));
 const team=workspace&&explorer.index.workspaces.find(item=>item.id===Number(workspace[1]));
 event.preventDefault();event.stopPropagation();
 const rect=(event.currentTarget as HTMLElement).getBoundingClientRect();
 const position={x:event instanceof MouseEvent?event.clientX:rect.left,y:event instanceof MouseEvent?event.clientY:rect.bottom};
 tabMenu.value=null;
 if(repo)preferences.openRepositoryContext({repositoryId:repo.id,workspaceId:Number(repository![1]??0),name:appearance.name(repo.id,repo.name),tabPath:path,...position});
 else if(team)preferences.openWorkspaceContext({workspaceId:team.id,name:team.name,tabPath:path,...position});
 else{preferences.repositoryContext=null;preferences.workspaceContext=null;tabMenu.value={path,...position};}
}
</script>
<template><nav v-if="tabs.showTabs" class="navigation-tabs" :aria-label="i18n.t('m8Title')"><span v-for="path in tabs.paths" :key="path" :class="{active:path===route.path}" @contextmenu="context(path,$event)"><button type="button" :style="{color:color(path)}" :aria-current="path===route.path?'page':undefined" @click="router.push(path)" @keydown="context(path,$event)">{{ label(path) }}</button><button type="button" :aria-label="i18n.t('m8CloseTab')+': '+label(path)" @click="close(path)"><CosmicActionIcon icon="close" /></button></span><button v-if="tabs.showRestore && tabs.closed.length" type="button" @click="restore">{{ i18n.t('m8Restore') }}</button></nav><ContextPopup v-if="tabMenu" :x="tabMenu.x" :y="tabMenu.y" :label="label(tabMenu.path)" @close="tabMenu=null"><NavigationTabActions :path="tabMenu.path" @close="tabMenu=null" /></ContextPopup></template>
<style scoped>.navigation-tabs{display:flex;gap:.3rem;overflow:auto;min-width:0;margin-bottom:.8rem}.navigation-tabs>span{display:flex;flex-shrink:0;border:1px solid var(--gc-border);border-radius:.35rem;background:var(--gc-surface)}.navigation-tabs>span.active{border-color:var(--gc-violet);background:var(--gc-selection-bg)}button{display:flex;align-items:center;gap:.3rem;background:transparent;color:var(--gc-text);border:0;padding:.35rem .5rem;cursor:pointer;--gc-action-icon-size:1rem}</style>
