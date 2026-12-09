<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { GitSshApiService, type GitSshStatus } from '../../../core/profiles/git-ssh-api.service';
import { ApiError } from '../../../core/api/api-error';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
const i18n = useLanguageStore(); const api = new GitSshApiService(() => i18n.language, i18n.t);
const status = ref<GitSshStatus>(); const busy = ref(false); const open = ref(false); const name = ref(''); const comment = ref(''); const confirm = ref(false); const error = ref(''); const notice = ref('');
const controller = new AbortController();
async function run(action: () => Promise<void>) { if (busy.value) return; busy.value = true; error.value = ''; notice.value = ''; try { await action(); } catch (cause) { if (!controller.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('profilesError'); } finally { if (!controller.signal.aborted) busy.value = false; } }
async function load() { const response = await api.getStatus(controller.signal); if (!controller.signal.aborted) status.value = response.result ?? undefined; }
async function generate() { await run(async () => { const result = await api.generate(name.value, comment.value, confirm.value, controller.signal); if (controller.signal.aborted) return; if (!result.result) throw new Error(); open.value = false; name.value = ''; comment.value = ''; confirm.value = false; await load(); }); }
async function copy(text: string) { await run(async () => { await navigator.clipboard.writeText(text); notice.value = i18n.t('accountCopied'); }); }
onMounted(() => void run(load)); onUnmounted(() => controller.abort()); useLoadingScope(() => busy.value, { label: 'loadingOperation' });
</script>
<template>
  <section class="settings-panel ssh-settings"><h2>{{ i18n.t('sshTitle') }}</h2><p>{{ i18n.t('sshProfileHelp') }}</p>
    <p v-if="status">{{ i18n.t(status.agentAvailable ? 'sshAgentReady' : 'sshAgentUnavailable') }}</p><p v-if="error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
    <div class="ssh-actions"><CosmicButton :label="i18n.t('sshGenerate')" :disabled="busy" cosmic-icon="add" @click="open = true" /><CosmicButton severity="secondary" :label="i18n.t('diffRetry')" :loading="busy" :disabled="busy" @click="run(load)" /></div>
    <article v-for="key in status?.keys" :key="key.privateKeyPath" class="ssh-key"><strong>{{ key.name }}</strong><code>{{ key.privateKeyPath }}</code><textarea :value="key.publicKey" readonly :aria-label="i18n.t('sshPublicKey')" rows="2" /><div class="ssh-actions"><CosmicButton severity="secondary" :label="i18n.t('sshCopyPublic')" :disabled="busy" @click="copy(key.publicKey)" /><CosmicButton severity="secondary" :label="i18n.t('sshCopyPath')" :disabled="busy" @click="copy(key.privateKeyPath)" /></div></article>
  </section>
  <Dialog :visible="open" :header="i18n.t('sshGenerate')" icon="settings" :size="640" :closable="!busy" @update:visible="!busy && (open = false)">
    <form class="ssh-form" @submit.prevent="generate"><label>{{ i18n.t('profileName') }}<input v-model="name" required maxlength="60" pattern="[a-zA-Z0-9][a-zA-Z0-9_-]{0,59}" :disabled="busy" /></label><label>{{ i18n.t('sshComment') }}<input v-model="comment" maxlength="200" :disabled="busy" /></label><label class="ssh-warning"><input v-model="confirm" type="checkbox" required :disabled="busy" />{{ i18n.t('sshUnencrypted') }}</label><p v-if="error" role="alert">{{ error }}</p><div class="ssh-actions"><CosmicButton type="button" severity="secondary" :label="i18n.t('editCancel')" :disabled="busy" @click="open = false" /><CosmicButton type="submit" :label="i18n.t('sshGenerate')" :loading="busy" :disabled="busy || !confirm" /></div></form>
  </Dialog>
</template>
<style scoped>
.ssh-key,.ssh-form,.ssh-form label { display:grid; gap:.5rem; }.ssh-key { border:1px solid var(--gc-border); border-radius:.6rem; padding:1rem; margin-block:.75rem; }.ssh-key code { overflow-wrap:anywhere; }.ssh-actions { display:flex; flex-wrap:wrap; gap:.5rem; }.ssh-form { gap:.8rem; }.ssh-form .ssh-warning { display:flex; align-items:start; }[role=alert] { color:var(--gc-danger); }
</style>
