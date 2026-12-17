<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref} from 'vue';
import {useRouter} from 'vue-router';
import Dialog from '../../shared/components/cosmic-dialog/CosmicDialog.vue';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicActionIcon from '../../shared/components/cosmic-loading/CosmicActionIcon.vue';
import InputText from 'primevue/inputtext';
import CatalogAddDialog from '../../features/explorer/catalog-add-dialog/CatalogAddDialog.vue';
import {useExplorerStore} from '../../core/catalog/explorer.store';
import {useExplorerAppearance} from '../../core/preferences/explorer-appearance.store';
import {useLanguageStore} from '../../core/i18n/language.store';
const explorer=useExplorerStore(),appearance=useExplorerAppearance(),i18n=useLanguageStore(),router=useRouter();
const visible=ref(false),search=ref(''),adding=ref<'local'|'clone'|'init'>();
const entries=computed(()=>[
 ...explorer.index.workspaces.map(item=>({label:item.name,path:'/workspaces/'+item.id})),
 ...explorer.index.repositories.map(item=>({label:appearance.name(item.id,item.name),path:'/repositories/'+item.id})),
 {label:i18n.t('settings'),path:'/settings'},
 {label:i18n.t('m8Open'),path:'command:local'},{label:i18n.t('m8Init'),path:'command:init'},{label:i18n.t('m8Clone'),path:'command:clone'},
].filter(item=>item.label.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())).slice(0,30));
function keyboard(event:KeyboardEvent){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();visible.value=!visible.value;}}
function navigate(path:string){visible.value=false;if(path.startsWith('command:')){add(path.slice(8) as 'local'|'clone'|'init');return;}void router.push(path);}
function add(mode:'local'|'clone'|'init'){visible.value=false;adding.value=mode;}
onMounted(()=>window.addEventListener('keydown',keyboard));onUnmounted(()=>window.removeEventListener('keydown',keyboard));
</script>
<template><Button severity="secondary" cosmic-icon="search" class="quick-open-trigger" :aria-label="i18n.t('m8Quick')" :title="i18n.t('m8Quick')+' (Ctrl+K)'" @click="visible=true" /><Dialog :visible="visible" :header="i18n.t('m8Quick')" icon="search" :size="640" @update:visible="visible=$event"><div class="quick-search"><CosmicActionIcon icon="search"/><InputText v-model="search" :placeholder="i18n.t('m8QuickPlaceholder')" autofocus :aria-label="i18n.t('m8Quick')" @keydown.enter="entries[0]&&navigate(entries[0].path)" /></div><div class="quick-actions"><Button severity="secondary" :label="i18n.t('m8Open')" @click="add('local')"/><Button severity="secondary" :label="i18n.t('m8Init')" @click="add('init')"/><Button severity="secondary" :label="i18n.t('m8Clone')" @click="add('clone')"/></div><ul><li v-for="item in entries" :key="item.path"><button type="button" @click="navigate(item.path)">{{ item.label }}</button></li></ul><p v-if="!entries.length">{{ i18n.t('m8NoResults') }}</p></Dialog><CatalogAddDialog v-if="adding" :initial-mode="adding" @close="adding=undefined" @changed="explorer.refresh()" /></template>
<style scoped>.quick-search{position:relative;width:100%}.quick-search>.cosmic-action-icon{position:absolute;left:.8rem;top:50%;transform:translateY(-50%);pointer-events:none}.quick-search :deep(input.p-inputtext){box-sizing:border-box;width:100%;padding-left:2.65rem}.quick-actions{display:flex;flex-wrap:wrap;gap:.4rem;margin-block:.75rem}ul{list-style:none;padding:0;max-height:45dvh;overflow:auto}li button{width:100%;text-align:left;background:var(--gc-surface);color:var(--gc-text);border:1px solid var(--gc-border);padding:.5rem;cursor:pointer}li button:hover{background:var(--gc-selection-bg)}</style>
