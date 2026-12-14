<script setup lang="ts">
import {onMounted,onUnmounted,ref} from 'vue';
import Button from '../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicLoadingStatus from '../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import InputText from 'primevue/inputtext';
import {useSettingsSession} from './settings-session';
const props=withDefaults(defineProps<{section?:'identity'|'tools'|'all'}>(),{section:'all'});
const session=useSettingsSession();
import {useNavigationTabs} from '../../core/preferences/navigation-tabs.store';
const tabs=useNavigationTabs();
import {ApplicationSettingsApiService,type DesktopTools} from '../../core/settings/application-settings-api.service';
import {useLanguageStore,type TranslationKey} from '../../core/i18n/language.store';
const i18n=useLanguageStore(),api=new ApplicationSettingsApiService(()=>i18n.language,i18n.t);
const identity=ref({name:'',email:''}),tools=ref<Record<string,{path:string;args:string}>>({diff:{path:'',args:'["{left}","{right}"]'},merge:{path:'',args:'["{left}","{right}","{base}","{result}"]'},shell:{path:'',args:'[]'}});
let originalIdentity='',originalTools='';
const busy=ref(false),loaded=ref(false),error=ref(''),message=ref('');let controller:AbortController|undefined;
async function load(){
 controller?.abort();const current=new AbortController();controller=current;
 busy.value=true;loaded.value=false;error.value='';message.value='';
 try{
  const result=(await api.getSettings(current.signal)).result;
  if(current.signal.aborted)return;
  if(!result?.identity||typeof result.identity.name!=='string'||typeof result.identity.email!=='string'||!result.tools||typeof result.tools!=='object'||Array.isArray(result.tools))throw new Error(i18n.t('m8Error'));
  const nextTools={diff:{path:'',args:'["{left}","{right}"]'},merge:{path:'',args:'["{left}","{right}","{base}","{result}"]'},shell:{path:'',args:'[]'}};
  for(const kind of ['diff','merge','shell'] as const){
   const tool=result.tools[kind];if(tool==null)continue;
   if(typeof tool.path!=='string'||!Array.isArray(tool.arguments)||tool.arguments.some(argument=>typeof argument!=='string'))throw new Error(i18n.t('m8Error'));
   nextTools[kind]={path:tool.path,args:JSON.stringify(tool.arguments)};
  }
  identity.value={name:result.identity.name,email:result.identity.email};tools.value=nextTools;originalIdentity=JSON.stringify(identity.value);originalTools=JSON.stringify(tools.value);loaded.value=true;
 }catch(cause){if(!current.signal.aborted)error.value=cause instanceof Error&&cause.message?cause.message:i18n.t('m8Error');}
 finally{if(controller===current)busy.value=false;}
}
async function save(kind:'identity'|'tools'){
 busy.value=true;error.value='';message.value='';controller=new AbortController();
 try{if(kind==='identity')await api.saveIdentity(identity.value,controller.signal);else{
  const payload=Object.fromEntries(Object.entries(tools.value).map(([key,tool])=>{let args:unknown;try{args=JSON.parse(tool.args);}catch{throw new Error(i18n.t('m8Error'));}if(!Array.isArray(args)||args.some(arg=>typeof arg!=='string'))throw new Error(i18n.t('m8Error'));return[key,tool.path?{path:tool.path,arguments:args}:null];})) as unknown as DesktopTools;await api.saveTools(payload,controller.signal);
 }message.value=i18n.t('m8Saved');}catch(cause){if(!controller.signal.aborted)error.value=cause instanceof Error&&cause.message?cause.message:i18n.t('m8Error');}finally{busy.value=false;}
}
function validateTools(){try{for(const tool of Object.values(tools.value)){const args:unknown=JSON.parse(tool.args);if(!Array.isArray(args)||args.some(arg=>typeof arg!=='string'))throw new Error();}}catch{throw new Error(i18n.t('m8Error'));}}
const unregister=session?.register({ready:()=>loaded.value,validate:()=>{if(props.section!=='identity')validateTools();if(props.section!=='tools'&&JSON.stringify(identity.value)!==originalIdentity&&(!identity.value.name.trim()||!/^\S+@\S+\.\S+$/.test(identity.value.email)))throw new Error(i18n.t('m8Error'));},save:async()=>{const kind=props.section==='identity'?'identity':'tools';if(JSON.stringify(kind==='identity'?identity.value:tools.value)===(kind==='identity'?originalIdentity:originalTools))return;await save(kind);if(error.value)throw new Error(error.value);originalIdentity=JSON.stringify(identity.value);originalTools=JSON.stringify(tools.value);},discard:()=>{identity.value=JSON.parse(originalIdentity);tools.value=JSON.parse(originalTools);error.value='';message.value='';}});
onMounted(load);onUnmounted(()=>{controller?.abort();unregister?.();});
</script>
<template><section class="desktop-settings"><section v-if="!session" class="settings-section-card navigation-tab-settings"><h2>{{ i18n.t('m8NavigationTabs') }}</h2><label><input v-model="tabs.showTabs" type="checkbox" data-testid="show-navigation-tabs"/>{{ i18n.t('m8ShowTabs') }}</label><label><input v-model="tabs.showRestore" type="checkbox" :disabled="!tabs.showTabs" data-testid="show-restore-tab"/>{{ i18n.t('m8ShowRestore') }}</label></section><CosmicLoadingStatus :active="busy" compact/><p v-if="error" role="alert">{{ error }} <Button v-if="!loaded" :label="i18n.t('diffRetry')" @click="load"/></p><p v-if="message" role="status">{{ message }}</p><form v-if="section!=='tools'" class="settings-section-card" @submit.prevent="!session && save('identity')"><h2>{{ i18n.t('m8GlobalIdentity') }}</h2><p>{{ i18n.t('m8GlobalWarning') }}</p><label>{{ i18n.t('m8Name') }}<InputText v-model="identity.name" name="git-author-name" required maxlength="200" :disabled="busy||!loaded"/></label><label>{{ i18n.t('m8Email') }}<InputText v-model="identity.email" name="git-author-email" type="email" required maxlength="254" :disabled="busy||!loaded"/></label><Button v-if="!session" type="submit" cosmic-icon="continue" :loading="busy" :disabled="busy||!loaded" :label="i18n.t('m8Save')"/></form><form v-if="section!=='identity'" class="settings-section-card" @submit.prevent="!session && save('tools')"><h2>{{ i18n.t('m8Tools') }}</h2><fieldset v-for="kind in (['diff','merge','shell'] as const)" :key="kind" :disabled="busy||!loaded"><legend>{{ i18n.t(({diff:'m8DiffTool',merge:'m8MergeTool',shell:'m8ShellTool'} as const)[kind] as TranslationKey) }}</legend><label>{{ i18n.t('m8ToolPath') }}<InputText v-model="tools[kind]!.path" maxlength="2000"/></label><label>{{ i18n.t('m8ToolArguments') }}<InputText v-model="tools[kind]!.args" maxlength="10000"/></label></fieldset><Button v-if="!session" type="submit" :loading="busy" :disabled="busy||!loaded" :label="i18n.t('m8Save')"/></form></section></template>
<style scoped>.desktop-settings{display:grid;gap:1rem}.settings-section-card{padding:1rem;border:1px solid var(--gc-border);border-radius:.6rem;background:var(--gc-surface)}h2{font-size:1rem}label{display:grid;gap:.3rem;margin-bottom:.6rem}fieldset{border:1px solid var(--gc-border);margin-bottom:.75rem}input{max-width:100%}.navigation-tab-settings label{display:flex;align-items:center;gap:.5rem}</style>
