<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import Select from 'primevue/select';
import { GitAccountApiService, type GitAccount } from '../../../core/profiles/git-account-api.service';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { ApiError } from '../../../core/api/api-error';
defineProps<{ modelValue?: number | null; disabled?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: number | null]; selected: [account: GitAccount | undefined] }>();
const i18n = useLanguageStore(); const api = new GitAccountApiService(() => i18n.language, i18n.t);
const accounts = ref<GitAccount[]>([]); const error = ref(''); const loading = ref(false); const controller = new AbortController();
onMounted(async () => { loading.value = true; try { const result = await api.getAll(controller.signal); if (!controller.signal.aborted) accounts.value = result.result ?? []; } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('profilesError'); } finally { loading.value = false; } });
onUnmounted(() => controller.abort());
function select(value: number | null) { emit('update:modelValue', value); emit('selected', accounts.value.find(account => account.id === value)); }
</script>
<template><label>{{ i18n.t('accountProfile') }}<Select :model-value="modelValue" :options="accounts" option-label="name" option-value="id" :show-clear="true" :disabled="disabled || loading" :loading="loading" :placeholder="i18n.t('accountLegacy')" @update:model-value="select" /></label><p v-if="error" role="alert">{{ error }}</p><p>{{ i18n.t('accountProfileHelp') }}</p></template>
