<script setup lang="ts">
import { computed,onUnmounted,ref } from 'vue';
import type { RepositoryChanges,DiffSelection } from '../../../core/repositories/models/repository-changes.model';
import type { MoveFilesRequest } from '../../../core/repositories/models/repository-edit.model';
import type { LocalFileContext } from '../../../core/repositories/models/local-files.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useLoadingStore } from '../../../core/loading/loading.store';
import { useWorkspaceLayout } from '../../../core/preferences/workspace-layout.store';
import FileChangesList from '../../repositories/file-changes-list/FileChangesList.vue';
import RepositoryDetails from '../../repositories/repository-details/RepositoryDetails.vue';
import ResizeHandle from '../../../shared/components/resize-handle/ResizeHandle.vue';
const props=defineProps<{workspaceId:number;repositoryId:number;name:string;changes?:RepositoryChanges}>();
const emit=defineEmits<{busy:[value:boolean];filesChanged:[value:RepositoryChanges]}>();
const i18n=useLanguageStore(),layout=useWorkspaceLayout(),loading=useLoadingStore();
const initialized=ref(false),busy=ref(false),selected=ref<DiffSelection>();
const embedded=ref<InstanceType<typeof RepositoryDetails>>();
const key=computed(()=>`workspace:${props.workspaceId}:repository:${props.repositoryId}`);
const width=computed({get:()=>layout.get(key.value+':width',30,20,70),set:value=>layout.set(key.value+':width',value,20,70)});
const height=computed({get:()=>layout.get(key.value+':height',600,250,2400),set:value=>layout.set(key.value+':height',value,250,2400)});
function toggle(event:Event){if((event.target as HTMLDetailsElement).open)initialized.value=true;}
function move(value:MoveFilesRequest){embedded.value?.move(value);}
function context(value:LocalFileContext){embedded.value?.openFileMenu(value);}
function setBusy(value:boolean){busy.value=value;emit('busy',value);}
onUnmounted(()=>emit('busy',false));
</script>
<template><details class="workspace-repository-changes" @toggle="toggle"><summary><strong>{{ name }}</strong> · {{ changes?.files.length??0 }}<span v-if="changes?.status.conflicted"> · {{ i18n.t('wbConflict') }}</span></summary>
  <template v-if="initialized"><div class="workspace-repository-workbench" :style="{height:height+'px',gridTemplateColumns:'minmax(0,'+width+'%) 8px minmax(0,1fr)'}">
    <FileChangesList v-if="changes" :files="changes.files" :selected="selected??null" :layout-key="key" :disabled="busy||loading.repositoryBusy(repositoryId)" @select="selected=$event" @move="move" @context="context" /><aside v-else>{{ i18n.t('changesLoading') }}</aside>
    <ResizeHandle v-model="width" axis="x" percent :min="20" :max="70" :label="i18n.t('resizeChangesWidth')+': '+name" />
    <RepositoryDetails ref="embedded" embedded :repository-id="repositoryId" :workspace-id="workspaceId" :selected-file="selected" @busy="setBusy" @files-changed="emit('filesChanged',$event)" />
  </div><ResizeHandle v-model="height" axis="y" :min="250" :max="2400" :label="i18n.t('resizeChangesHeight')+': '+name" /></template>
</details></template>
<style scoped>.workspace-repository-changes{border:1px solid var(--gc-border);border-radius:.5rem;background:var(--gc-surface);margin-bottom:.8rem;min-width:0}.workspace-repository-changes>summary{cursor:pointer;padding:.65rem .8rem;background:var(--gc-surface-raised)}.workspace-repository-workbench{display:grid;min-width:0;min-height:0;padding:.4rem;overflow:hidden}.workspace-repository-workbench>*{min-width:0;min-height:0}.workspace-repository-workbench :deep(.file-changes-list){height:100%}</style>
