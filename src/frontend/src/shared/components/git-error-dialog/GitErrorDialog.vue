<script setup lang="ts">
import CosmicActionIcon from '../cosmic-loading/CosmicActionIcon.vue';
import CosmicActionIndicator from '../cosmic-loading/CosmicActionIndicator.vue';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import Dialog from '../cosmic-dialog/CosmicDialog.vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { gitOperationErrorEvent, type GitOperationErrorDetail } from '../../../core/api/git-operation-error';
import CosmicDialogInfo from '../cosmic-dialog/CosmicDialogInfo.vue';
import { redactCommand } from '../cosmic-dialog/git-command-preview';

const i18n = useLanguageStore();
const visible = ref(false);
const message = ref('');
const detail = ref<GitOperationErrorDetail>();
const copied = ref('');
const copying = ref(false);
const context = computed(() => [
  { label: i18n.t('repositoryActions'), value: detail.value?.operation },
  { label: i18n.t('cosmicRepository'), value: detail.value?.repository },
  { label: i18n.t('gitBranch'), value: detail.value?.branch },
  { label: i18n.t('cosmicExitCode'), value: detail.value?.exitCode === undefined ? undefined : String(detail.value.exitCode) },
].filter((item): item is { label: string; value: string } => item.value !== undefined && item.value !== ''));
async function copy() {
  if (copying.value) return;
  copying.value = true; const text = message.value;
  try { await navigator.clipboard.writeText(text); if (message.value === text && visible.value) copied.value = i18n.t('cosmicCopied'); }
  catch { if (message.value === text && visible.value) copied.value = i18n.t('cosmicCopyFailed'); }
  finally { copying.value = false; }
}

function receive(event: Event) {
  const incoming = (event as CustomEvent<GitOperationErrorDetail>).detail;
  if (!incoming?.message) return;
  detail.value = incoming;
  copied.value = '';
  message.value = redactCommand(incoming.message);
  visible.value = true;
}

function close() {
  visible.value = false;
  message.value = '';
}

function updateVisible(value: boolean) {
  visible.value = value;
  if (!value) message.value = '';
}

onMounted(() => window.addEventListener(gitOperationErrorEvent, receive));
onUnmounted(() => window.removeEventListener(gitOperationErrorEvent, receive));
</script>

<template>
  <Dialog :breadcrumb="'GitCosmos / ' + i18n.t('gitErrorTitle')" icon="error" :size="720" v-model:visible="visible" modal closable :close-on-escape="true" :dismissable-mask="false"
    :header="i18n.t('gitErrorTitle')" class="git-error-dialog" data-cosmic-loading-exempt
    @update:visible="updateVisible">
    <div class="git-error-content">
      <div class="git-error-details">
        <p>{{ i18n.t('gitErrorDescription') }}</p>
        <CosmicDialogInfo v-if="context.length" :items="context" />
        <textarea :value="message" readonly spellcheck="false" :aria-label="i18n.t('gitErrorDetails')" />
        <button type="button" class="git-error-copy" :disabled="copying" :aria-busy="copying" @click="copy"><CosmicActionIndicator :loading="copying" icon="copy" />{{ i18n.t('cosmicCopy') }}</button><span role="status">{{ copied }}</span>
      </div>
    </div>
    <template #footer>
      <button type="button" class="git-error-close" @click="close"><CosmicActionIcon icon="close" tone="white" />{{ i18n.t('gitErrorClose') }}</button>
    </template>
  </Dialog>
</template>

<style scoped>
.git-error-content { min-width: 0; }
.git-error-details { min-width: 0; display: grid; gap: .65rem; }
.git-error-details p { margin: 0; color: var(--gc-text-muted); }
.git-error-details textarea { box-sizing: border-box; width: 100%; min-height: 11.75rem; max-height: min(55vh, 32rem); resize: vertical; overflow: auto; white-space: pre; color: var(--gc-text); background: var(--gc-bg); border: 1px solid var(--gc-primary); border-radius: .2rem; padding: .4rem; font: .8rem/1.35 ui-monospace, Consolas, monospace; }
.git-error-close { min-width: 4.5rem; padding: .45rem .8rem; color: var(--gc-text); background: var(--gc-surface); border: 1px solid var(--gc-border); border-radius: .3rem; cursor: pointer; }
.git-error-close:hover { border-color: var(--gc-violet); background: var(--gc-selection-bg); }
.git-error-close:focus-visible { outline: 2px solid var(--gc-violet); outline-offset: 2px; }
</style>
