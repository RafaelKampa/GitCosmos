<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useLanguageStore } from '../../../core/i18n/language.store';
import MaterialIcon from '../material-icon/MaterialIcon.vue';
const props = defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ local: [] }>();
const i18n = useLanguageStore(); const open = ref(false); const anchor = ref<HTMLButtonElement>(); const menu = ref<HTMLElement>();
const left = ref(0); const top = ref(0);
function close() { open.value = false; }
async function toggle() {
  if (props.disabled) return;
  if (open.value) { close(); return; }
  const rect = anchor.value!.getBoundingClientRect(); left.value = Math.max(8, Math.min(rect.right - 240, window.innerWidth - 248)); top.value = Math.min(rect.bottom + 4, window.innerHeight - 56);
  open.value = true; await nextTick(); menu.value?.querySelector<HTMLButtonElement>('button')?.focus();
}
function outside(event: Event) { if (!anchor.value?.contains(event.target as Node) && !menu.value?.contains(event.target as Node)) close(); }
function escape(event: KeyboardEvent) { if (event.key === 'Escape' && open.value) { close(); anchor.value?.focus(); } }
function select() { close(); anchor.value?.focus(); emit('local'); }
watch(() => props.disabled, value => { if (value) close(); });
onMounted(() => { document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape); window.addEventListener('resize', close); window.addEventListener('scroll', close, true); });
onUnmounted(() => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); });
</script>
<template>
  <button ref="anchor" class="fetch-options" type="button" :disabled="disabled" :aria-label="i18n.t('fetchOptions')" aria-haspopup="menu" :aria-expanded="open" @click="toggle" @keydown.down.prevent="toggle"><MaterialIcon name="expand_more" /></button>
  <Teleport to="body"><div v-if="open" ref="menu" class="fetch-options-menu" role="menu" :aria-label="i18n.t('fetchOptions')" :style="{ left: left + 'px', top: top + 'px' }"><button type="button" role="menuitem" @click="select">{{ i18n.t('refreshLocalOnly') }}</button></div></Teleport>
</template>
<style scoped>
.fetch-options { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; padding: .1rem; border: 1px solid var(--gc-border); border-radius: .25rem; background: var(--gc-surface); color: var(--gc-text); cursor: pointer; }
.fetch-options-menu { position: fixed; width: 240px; z-index: 1200; padding: .25rem; border: 1px solid var(--gc-border); border-radius: .4rem; background: var(--gc-surface); color: var(--gc-text); }
.fetch-options-menu button { display: block; width: 100%; padding: .5rem; border: 0; text-align: left; background: transparent; color: inherit; cursor: pointer; }
button:hover:not(:disabled) { background: var(--gc-surface-raised); }
button:focus-visible { outline: 2px solid var(--gc-violet); outline-offset: -2px; }
</style>
