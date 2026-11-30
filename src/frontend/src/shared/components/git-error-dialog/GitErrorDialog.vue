<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import Dialog from 'primevue/dialog';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { gitOperationErrorEvent, type GitOperationErrorDetail } from '../../../core/api/git-operation-error';
import warningIcon from '../../assets/icons/actions/git-warning-cosmic-violet.svg';

const i18n = useLanguageStore();
const visible = ref(false);
const message = ref('');

function receive(event: Event) {
  const detail = (event as CustomEvent<GitOperationErrorDetail>).detail;
  if (!detail?.message) return;
  message.value = detail.message;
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
  <Dialog v-model:visible="visible" modal closable :close-on-escape="true" :dismissable-mask="false"
    :header="i18n.t('gitErrorTitle')" :style="{ width: 'min(48rem, 96vw)' }" class="git-error-dialog"
    @update:visible="updateVisible">
    <div class="git-error-content">
      <img :src="warningIcon" alt="" width="56" height="56" />
      <div class="git-error-details">
        <p>{{ i18n.t('gitErrorDescription') }}</p>
        <textarea :value="message" readonly spellcheck="false" :aria-label="i18n.t('gitErrorDetails')" />
      </div>
    </div>
    <template #footer>
      <button type="button" class="git-error-close" @click="close">{{ i18n.t('gitErrorClose') }}</button>
    </template>
  </Dialog>
</template>

<style scoped>
:global(.git-error-dialog .p-dialog-content) { padding: .25rem 1.25rem 1rem !important; }
:global(.git-error-dialog .p-dialog-content::before) { display: none !important; }
:global(.git-error-dialog .p-dialog-footer) { padding: .5rem 1.25rem 1.25rem; }
.git-error-content { display: grid; grid-template-columns: 3.5rem minmax(0, 1fr); align-items: start; gap: 1rem; }
.git-error-content > img { width: 3.5rem; height: 3.5rem; object-fit: contain; }
.git-error-details { min-width: 0; display: grid; gap: .65rem; }
.git-error-details p { margin: 0; color: var(--gc-text-muted); }
.git-error-details textarea { box-sizing: border-box; width: 100%; min-height: 11.75rem; max-height: min(55vh, 32rem); resize: vertical; overflow: auto; white-space: pre; color: var(--gc-text); background: var(--gc-bg); border: 1px solid var(--gc-primary); border-radius: .2rem; padding: .4rem; font: .8rem/1.35 ui-monospace, Consolas, monospace; }
.git-error-close { min-width: 4.5rem; padding: .45rem .8rem; color: var(--gc-text); background: var(--gc-surface); border: 1px solid var(--gc-border); border-radius: .3rem; cursor: pointer; }
.git-error-close:hover { border-color: var(--gc-violet); background: var(--gc-selection-bg); }
.git-error-close:focus-visible { outline: 2px solid var(--gc-violet); outline-offset: 2px; }
@media (max-width: 560px) { .git-error-content { grid-template-columns: 2.75rem minmax(0, 1fr); gap: .65rem; } .git-error-content > img { width: 2.75rem; height: 2.75rem; } }
</style>
