<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import Dialog from '../../../shared/components/cosmic-dialog/CosmicDialog.vue';
import CosmicButton from '../../../shared/components/cosmic-loading/CosmicButton.vue';
import CosmicLoadingStatus from '../../../shared/components/cosmic-loading/CosmicLoadingStatus.vue';
import { GitHubLoginApiService, type GitHubLogin } from '../../../core/profiles/github-login-api.service';
import type { GitAccount } from '../../../core/profiles/git-account-api.service';
import { ApiError } from '../../../core/api/api-error';
import { useLanguageStore } from '../../../core/i18n/language.store';
const props = defineProps<{ account?: GitAccount }>();
const emit = defineEmits<{ close: []; saved: [account: GitAccount] }>();
const i18n = useLanguageStore(); const api = new GitHubLoginApiService(() => i18n.language, i18n.t);
const name = ref(props.account?.name ?? 'GitHub'); const session = ref<GitHubLogin>(); const busy = ref(false); const error = ref(''); const copyError = ref(''); const copied = ref(false);
const cancelLabel = computed(() => i18n.t('editCancel')); const beginLabel = computed(() => i18n.t(session.value ? 'githubLoginNewCode' : 'githubLogin'));
const checkLabel = computed(() => i18n.t('githubLoginCheck'));
let controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; let disposed = false;
function discard(id: string) { void api.cancel(id).catch(() => { /* Backend expiry also bounds abandoned sessions. */ }); }
function stop() { if (disposed) return; disposed = true; clearTimeout(timer); controller.abort(); if (session.value) discard(session.value.sessionId); }
function close() { stop(); emit('close'); }
function failure(cause: unknown) { error.value = cause instanceof ApiError ? cause.message : i18n.t('githubLoginError'); }
function schedule(interval: number) { timer = setTimeout(() => void poll(), Math.max(1, interval) * 1000); }
async function begin() {
  if (busy.value || disposed || !name.value.trim()) return;
  busy.value = true; error.value = ''; copyError.value = ''; copied.value = false; clearTimeout(timer);
  if (session.value) discard(session.value.sessionId); session.value = undefined; controller.abort(); controller = new AbortController();
  try {
    const response = await api.begin(name.value.trim(), props.account, controller.signal);
    if (disposed) { if (response.result) discard(response.result.sessionId); return; }
    if (!response.result || response.result.verificationUri !== 'https://github.com/login/device') throw new Error();
    session.value = response.result; schedule(response.result.interval);
  } catch (cause) { if (!disposed) failure(cause); } finally { if (!disposed) busy.value = false; }
}
async function poll() {
  if (disposed || busy.value || !session.value) return;
  error.value = '';
  if (Date.now() >= Date.parse(session.value.expiresAt)) { error.value = i18n.t('githubLoginExpired'); return; }
  busy.value = true;
  try {
    const response = await api.poll(session.value.sessionId, controller.signal); if (disposed) return;
    if (!response.result) throw new Error();
    if (response.result.state === 'completed') {
      if (!response.result.account) throw new Error();
      session.value = undefined; emit('saved', response.result.account); emit('close'); stop();
    } else schedule(response.result.interval);
  } catch (cause) { if (!disposed) failure(cause); } finally { if (!disposed) busy.value = false; }
}
async function copy() { try { await navigator.clipboard.writeText(session.value!.userCode); if (!disposed) copied.value = true; } catch { if (!disposed) copyError.value = i18n.t('githubLoginCopyError'); } }
onUnmounted(stop);
</script>
<template>
  <Dialog visible :header="i18n.t('githubLogin')" :description="i18n.t('githubLoginHelp')" icon="settings" :size="640" @update:visible="close">
    <form class="github-login-form" @submit.prevent="begin">
      <label>{{ i18n.t('profileName') }}<input v-model="name" required maxlength="100" :disabled="busy || !!session" /></label>
      <p v-if="account">{{ i18n.t('profileUsername') }}: <strong>{{ account.username }}</strong></p>
      <p>{{ i18n.t('githubLoginPermissions') }}</p>
      <CosmicLoadingStatus :active="busy || (!!session && !error)" compact :label="session ? 'githubLoginWaiting' : 'loadingOperation'" />
      <div v-if="session" class="github-device-code">
        <p>{{ i18n.t('githubLoginCode') }}</p><code tabindex="0">{{ session.userCode }}</code>
        <time :datetime="session.expiresAt">{{ i18n.t('githubLoginExpires') }} {{ new Date(session.expiresAt).toLocaleTimeString(i18n.language) }}</time>
        <div class="github-login-actions"><CosmicButton type="button" severity="secondary" :label="i18n.t(copied ? 'githubLoginCopied' : 'githubLoginCopy')" @click="copy" /><CosmicButton as="a" href="https://github.com/login/device" target="_blank" rel="noopener noreferrer" :label="i18n.t('githubLoginOpen')" /></div>
      </div>
      <p v-if="error" role="alert">{{ error }}</p><CosmicButton v-if="error && session" type="button" severity="secondary" :disabled="busy" :label="checkLabel" @click="poll" /><p v-if="copyError" role="alert">{{ copyError }}</p>
      <div class="github-login-actions github-login-footer"><CosmicButton type="button" severity="secondary" :label="cancelLabel" @click="close" /><CosmicButton v-if="!session || error" type="submit" :loading="busy" :disabled="busy || !name.trim()" :label="beginLabel" /></div>
    </form>
  </Dialog>
</template>
<style scoped>
.github-login-form,.github-login-form label,.github-device-code { display:grid; gap:.65rem; }
.github-device-code { padding:1rem; border:1px solid var(--gc-border); border-radius:.6rem; background:var(--gc-surface); }
.github-device-code code { font-size:1.6rem; font-weight:700; letter-spacing:.14em; user-select:all; }
.github-device-code time { color:var(--gc-text-muted); }
.github-login-actions { display:flex; flex-wrap:wrap; gap:.5rem; }.github-login-footer { justify-content:flex-end; margin-top:.5rem; }
[role=alert] { color:var(--gc-danger); }
</style>
