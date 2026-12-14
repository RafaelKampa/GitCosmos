<script setup lang="ts">
import { useLoadingScope } from '../../../shared/composables/use-loading-scope';
import CosmicProgressSpinner from '../../../shared/components/cosmic-loading/CosmicProgressSpinner.vue';
import { computed, onUnmounted, ref, watch } from 'vue';
import GitIcon from '../../../shared/components/git-icon/GitIcon.vue';
import ContextPopup from '../../../shared/components/context-popup/ContextPopup.vue';
import StashSaveDialog from '../stash-save-dialog/StashSaveDialog.vue';
import { RepositoryStashApiService } from '../../../core/repositories/repository-stash-api.service';
import type { GitStash } from '../../../core/repositories/models/repository-stash.model';
import { useLanguageStore } from '../../../core/i18n/language.store';
import { useExplorerPreferences } from '../../../core/preferences/explorer-preferences.store';
import { ApiError } from '../../../core/api/api-error';
const props = defineProps<{ repositoryId: number; workspaceId: number; disabled: boolean }>();
const emit = defineEmits<{ busy: [value: boolean]; changed: [] }>();
const i18n = useLanguageStore(); const preferences = useExplorerPreferences(); const api = new RepositoryStashApiService(() => i18n.language, i18n.t);
const anchor = ref<HTMLButtonElement>(); const open = ref(false); const snapshot = ref(false); const loading = ref(false); const error = ref(''); const entries = ref<GitStash[]>([]); const position = ref({ x: 0, y: 0 }); let controller: AbortController | undefined;
const busy = computed(() => open.value || snapshot.value); watch(busy, value => emit('busy', value));
async function toggle() {
  if (props.disabled) return; if (open.value) { close(); return; }
  const rect = anchor.value!.getBoundingClientRect(); position.value = { x: rect.left, y: rect.bottom + 4 }; open.value = true; loading.value = true; error.value = ''; entries.value = [];
  const current = new AbortController(); controller = current;
  try { const response = await api.read(props.repositoryId, props.workspaceId, current.signal); if (current.signal.aborted) return; if (!response.result) throw new Error(); entries.value = response.result.entries; }
  catch (cause) { if (!current.signal.aborted) error.value = cause instanceof ApiError ? cause.message : i18n.t('stashReadError'); }
  finally { if (!current.signal.aborted) loading.value = false; }
}
function close() { controller?.abort(); loading.value = false; open.value = false; }
function saveSnapshot() { close(); snapshot.value = true; }
function select(entry: GitStash) {
  preferences.historyNavigation[props.repositoryId] = { branch: '', sha: entry.sha, stash: true, revision: (preferences.historyNavigation[props.repositoryId]?.revision ?? 0) + 1 };
  preferences.repositoryTabs[props.repositoryId] = 'history'; close();
}
function saved() { snapshot.value = false; emit('changed'); }
function reset() { close(); snapshot.value = false; error.value = ''; }
watch([() => props.repositoryId, () => props.workspaceId], reset);
onUnmounted(() => { controller?.abort(); emit('busy', false); });
useLoadingScope(() => loading.value, { label: 'loadingOperation', repositoryId: () => props.repositoryId });
</script>
<template>
  <button ref="anchor" class="git-action stash-action" type="button" :disabled="disabled" aria-haspopup="menu" :aria-expanded="open" @click="toggle" @keydown.down.prevent="toggle"><GitIcon kind="stash" /><span>{{ i18n.git('Stash') }}</span></button>
  <ContextPopup v-if="open" :x="position.x" :y="position.y" :label="i18n.git('Stash')" @close="close">
    <small class="recent-stashes">{{ i18n.t('stashRecent') }}</small><p v-if="loading" role="status" class="cosmic-loading-section"><CosmicProgressSpinner variant="planet" size="md" /> {{ i18n.t('stashLoading') }}</p><p v-else-if="error" role="alert">{{ error }}</p><p v-else-if="!entries.length">{{ i18n.t('stashEmpty') }}</p>
    <button v-for="entry in entries" :key="entry.sha + entry.reference" class="recent-stash" role="menuitem" :title="entry.message + ' · ' + entry.reference" @click="select(entry)">{{ entry.reference }} · {{ entry.message }}</button>
    <hr /><button class="snapshot-action" role="menuitem" @click="saveSnapshot">{{ i18n.t('snapshotSave') }}…</button>
  </ContextPopup>
  <StashSaveDialog v-if="snapshot" snapshot :repository-id="repositoryId" :workspace-id="workspaceId" :initial-paths="[]" area="working" @close="snapshot = false" @saved="saved" @uncertain="emit('changed')" />
</template>
<style scoped>
.git-action { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .35rem; width: 4.5rem; height: 4.5rem; padding: .4rem; border: 1px solid var(--gc-border); border-radius: .4rem; background: var(--gc-surface); color: var(--gc-text); font-size: .78rem; }
.git-action::after { content: ''; position: absolute; right: .35rem; bottom: .65rem; border: .2rem solid transparent; border-top-color: var(--gc-text-muted); }
.git-action :deep(.git-icon) { width: 1.8rem; height: 1.8rem; }
.git-action:hover:not(:disabled) { background: var(--gc-surface-raised); }
.recent-stashes, p { display: block; padding: .35rem .6rem; margin: 0; color: var(--gc-text-muted); }
.recent-stash { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
[role='alert'] { color: var(--gc-danger); }
</style>
