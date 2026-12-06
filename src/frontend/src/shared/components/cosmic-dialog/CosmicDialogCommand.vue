<script setup lang="ts">
import CosmicActionIndicator from '../cosmic-loading/CosmicActionIndicator.vue';
import { computed, ref, watch } from 'vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { redactCommand } from './git-command-preview';
const props = defineProps<{ command: string; label?: string; expanded?: boolean; available?: boolean; busy?: boolean }>();
const emit = defineEmits<{ toggle: [open: boolean] }>();
const i18n = useLanguageStore(); const status = ref('');
const safe = computed(() => redactCommand(props.command));
const copying = ref(false);
watch(safe, () => { status.value = ''; });
async function copy() {
  if (copying.value || props.busy) return;
  copying.value = true; const command = safe.value;
  try { await navigator.clipboard.writeText(command); if (safe.value === command) status.value = i18n.t('cosmicCopied'); }
  catch { if (safe.value === command) status.value = i18n.t('cosmicCopyFailed'); }
  finally { copying.value = false; }
}
</script>
<template><details v-if="safe || available" class="cosmic-dialog-command" :open="expanded" @toggle="emit('toggle', ($event.target as HTMLDetailsElement).open)"><summary>{{ label || i18n.t('cosmicGitCommand') }}</summary><slot /><pre v-if="safe" tabindex="0">{{ safe }}</pre><button v-if="safe" type="button" :disabled="busy || copying" :aria-busy="copying" @click="copy"><CosmicActionIndicator :loading="copying" icon="copy" />{{ i18n.t('cosmicCopy') }}</button><span role="status">{{ status }}</span></details></template>
