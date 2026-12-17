<script setup lang="ts">
import {useId} from 'vue';
import {useLanguageStore} from '../../../core/i18n/language.store';
defineProps<{modelValue:'noCheckout'|'stash'|'discard';disabled?:boolean;individual?:boolean}>();
const emit=defineEmits<{'update:modelValue':[value:'noCheckout'|'stash'|'discard']}>();
const i18n=useLanguageStore(),group=useId();
const options=[{value:'noCheckout',label:'branchCreateNoCheckout'},{value:'stash',label:'branchCreateStash'},{value:'discard',label:'branchCreateDiscard'}] as const;
</script>
<template>
 <fieldset class="branch-creation-options" :disabled="disabled"><legend>{{ i18n.t(individual?'branchLocalChanges':'branchCreateDirtyTitle') }}</legend>
  <label v-for="option in options" :key="option.value"><input type="radio" :name="group" :value="option.value" :checked="modelValue===option.value" @change="emit('update:modelValue',option.value)"/><span>{{ i18n.t(option.label) }}</span></label>
  <p v-if="modelValue==='discard'" role="alert">{{ i18n.t('branchCheckoutDiscardWarning') }}</p>
 </fieldset>
</template>
<style scoped>
.branch-creation-options{border:1px solid var(--gc-border);border-radius:.5rem;padding:.75rem;margin:.5rem 0;min-width:0}.branch-creation-options label{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:.3rem;max-width:100%;width:100%;text-align:left;margin:.45rem 0;cursor:pointer}.branch-creation-options input[type='radio']{width:1rem;height:1rem;flex:0 0 1rem;padding:0;margin:0;accent-color:var(--gc-violet)}legend{color:var(--gc-text-muted);font-size:.85rem}p{font-size:.8rem;color:var(--gc-danger);margin:.6rem 0 0}
</style>
