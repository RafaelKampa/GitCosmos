<script setup lang="ts">
import {computed} from 'vue';
import Select from 'primevue/select';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import Textarea from 'primevue/textarea';
import {useApplicationSettings,settingDefaults,type SettingKey,type SettingsScope} from '../../core/preferences/application-settings.store';
import {useLanguageStore,type TranslationKey} from '../../core/i18n/language.store';
import {useSettingsSession} from './settings-session';
const props=defineProps<SettingsScope&{onlyHistory?:boolean;excludeHistory?:boolean}>();const settings=useApplicationSettings(),i18n=useLanguageStore(),session=useSettingsSession();
const effective=computed(()=>session?{...settingDefaults,...session.draft.value.scopes.global}:settings.resolve(props));const scoped=computed(()=>!!(props.repositoryId||props.workspaceId));
const groups=[{title:'m8Folders',keys:['discoveryFolder','cloneFolder']},{title:'m8Diff',keys:['diffFont','diffSize','tabWidth','diffSigns','syntax']},{title:'m8History',keys:['historyOrder','firstParent','changeIndicators','compactRefs','branchSpaces','avatars']},{title:'m8Commit',keys:['subjectLength','columnGuide','spellcheck','commitTemplate','signedOff','publishAfterCommit']},{title:'m8Git',keys:['mainBranch','updateSubmodulesAfterCheckout','noFastForward','fetchOnStartup','defaultShell']},{title:'m8Issues',keys:['issuePattern','issueUrl']}] as const;
const label=(key:string)=>i18n.t(('m8_'+key) as TranslationKey);
const visibleGroups=computed(()=>groups.filter(group=>props.onlyHistory?group.title==='m8History':!props.excludeHistory||group.title!=='m8History'));
function update(key:SettingKey,value:unknown){if(value===null)return;if(session){session.draft.value.scopes.global={...session.draft.value.scopes.global,[key]:value};}else settings.set(key,value as never,props);}
</script>
<template>
 <div class="preference-settings">
  <template v-if="!session"><p>{{ i18n.t('m8Inheritance') }}</p><small>{{ i18n.t('m8FetchWarning') }}</small><p v-if="settings.storageError" role="alert">{{ i18n.t('m8StorageError') }}</p></template>
  <section v-for="group in visibleGroups" :key="group.title" class="settings-section-card">
   <h2>{{ i18n.t(group.title) }}</h2>
   <div v-for="key in group.keys" :key="key" class="preference-row">
    <label :for="'pref-'+key">{{ label(key) }}</label>
    <input v-if="typeof settingDefaults[key]==='boolean'" :id="'pref-'+key" type="checkbox" :checked="effective[key] as boolean" @change="update(key,($event.target as HTMLInputElement).checked)" />
    <InputNumber v-else-if="typeof settingDefaults[key]==='number'" :input-id="'pref-'+key" :model-value="effective[key] as number" :min="key==='subjectLength'?20:key==='diffSize'?10:1" :max="key==='subjectLength'?200:key==='diffSize'?24:16" :use-grouping="false" @update:model-value="update(key,$event)" />
    <Select v-else-if="key==='historyOrder'" :input-id="'pref-'+key" :model-value="effective[key]" :options="[{value:'topological',label:i18n.t('m8Topological')},{value:'date',label:i18n.t('m8Date')}]" option-label="label" option-value="value" @update:model-value="update(key,$event)" />
    <Select v-else-if="key==='defaultShell'" :input-id="'pref-'+key" :model-value="effective[key]" :options="['powershell','gitbash','vscode','configured']" @update:model-value="update(key,$event)" />
    <Textarea v-else-if="key==='commitTemplate'" :id="'pref-'+key" :model-value="effective[key]" rows="3" maxlength="10000" @update:model-value="update(key,$event)" />
    <InputText v-else :id="'pref-'+key" :model-value="effective[key] as string" :maxlength="key==='issueUrl'?2000:500" @update:model-value="update(key,$event)" />
    <small v-if="key==='fetchOnStartup'">{{ i18n.t('m8FetchWarning') }}</small>
    <small>{{ i18n.t(('m8Source_'+settings.source(key,props)) as TranslationKey) }} <button v-if="scoped&&settings.has(key,props)" type="button" @click="settings.inherit(key,props)">{{ i18n.t('m8Inherit') }}</button></small>
   </div>
  </section>
 </div>
</template>
<style scoped>
.preference-settings{display:grid;gap:1rem}.settings-section-card{border:1px solid var(--gc-border);border-radius:.65rem;padding:1rem;background:var(--gc-surface)}h2{font-size:1rem;margin:0 0 .8rem}.preference-row{display:grid;grid-template-columns:minmax(9rem,1fr) minmax(5rem,1fr);align-items:center;gap:.4rem .8rem;margin-block:.6rem}.preference-row small{grid-column:1/-1;color:var(--gc-text-muted)}.preference-row :deep(input),textarea{max-width:100%;min-width:0}button{color:var(--gc-primary);background:transparent;border:0;cursor:pointer}@media(max-width:600px){.preference-row{grid-template-columns:1fr}}
</style>
