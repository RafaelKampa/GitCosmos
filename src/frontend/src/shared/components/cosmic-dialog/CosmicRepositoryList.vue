<script setup lang="ts">
defineProps<{ items: readonly { id: number; name: string; localPath?: string }[]; modelValue: readonly number[]; label: string; disabled?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>();
function toggle(ids: readonly number[], id: number, checked: boolean) { emit('update:modelValue', checked ? [...ids, id] : ids.filter(value => value !== id)); }
</script>
<template><fieldset class="cosmic-repository-list" :disabled="disabled"><legend>{{ label }}</legend><label v-for="item in items" :key="item.id"><input type="checkbox" :checked="modelValue.includes(item.id)" @change="toggle(modelValue, item.id, ($event.target as HTMLInputElement).checked)" /><span>{{ item.name }}<small v-if="item.localPath">{{ item.localPath }}</small></span></label><slot /></fieldset></template>
