<script setup lang="ts">
import {computed} from 'vue';
import {useContextPreferences} from '../../composables/use-context-preferences';
const props=defineProps<{text:string}>();const settings=useContextPreferences();
const parts=computed(()=>{
 const {issuePattern,issueUrl}=settings.value;if(!issuePattern||!issueUrl.includes('{id}'))return[{text:props.text,url:''}];
 let base:URL;try{base=new URL(issueUrl.replace('{id}','1'));if(!['https:','http:'].includes(base.protocol))return[{text:props.text,url:''}];}catch{return[{text:props.text,url:''}];}
 const escaped=issuePattern.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const regex=new RegExp(escaped+'([0-9]+)','g');let start=0;const result:Array<{text:string;url:string}>=[];
 for(const match of props.text.matchAll(regex)){result.push({text:props.text.slice(start,match.index),url:''},{text:match[0],url:issueUrl.replaceAll('{id}',encodeURIComponent(match[1]!))});start=match.index+match[0].length;}
 result.push({text:props.text.slice(start),url:''});return result;
});
</script>
<template><span><template v-for="(part,index) in parts" :key="index"><a v-if="part.url" :href="part.url" target="_blank" rel="noopener noreferrer" @click.stop>{{ part.text }}</a><template v-else>{{ part.text }}</template></template></span></template>
